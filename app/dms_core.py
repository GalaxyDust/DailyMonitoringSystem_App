"""Inti DMS: skema basis data, parser Excel tahan-geser-header, dan upsert idempoten.

Prinsip (lihat docs/laporan/DMS_TV_PerDivisi_dan_Integrasi_Excel_v1.md):
  * R-85  satu arah: aplikasi MEMBACA workbook, tidak pernah menulisnya.
  * R-83  kolom mengikuti kontrak kolom Excel; header dicari dari NAMA, bukan nomor baris.
  * R-86  sinkron per berkas divisi; satu berkas gagal tidak menahan divisi lain.
  * R-88  nol langkah tambahan bagi petugas: tidak ada upload.
  * R-89  kolom milik Excel baca-saja di aplikasi.
  * R-90  "belum diisi" dibedakan dari "belum tersinkron".
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import sqlite3
import unicodedata
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_db_env = os.environ.get("DMS_DB_PATH", "").strip()
if _db_env:
    # Jalur relatif dihitung dari root repo agar script lokal/produksi dapat
    # memakai database terpisah tanpa mengubah source code.
    DB_PATH = _db_env if os.path.isabs(_db_env) else os.path.join(ROOT, _db_env)
else:
    DB_PATH = os.path.join(ROOT, "app", "var", "dms.sqlite3")

DIVISI = [
    ("she", "SHE / SAFETY", "#B02F2F"),
    ("quality", "QUALITY", "#D7B32A"),
    ("produksi", "PRODUKSI / PRODUCTIVITY", "#A62E2E"),
    ("delivery", "DELIVERY", "#2E7D46"),
    ("teknik", "TECHNIC PERFORM", "#2A5CA0"),
]
DIVISI_KEYS = [d[0] for d in DIVISI]
# Bagian/departemen pemilik pegawai. Dipakai pada form QR dan master pegawai.
BAGIAN = ("PRODUKSI", "QUALITY", "SHE", "DELIVERY", "TEKNIK", "UMUM")

SCHEMA = """
CREATE TABLE IF NOT EXISTS sumber (
    sumber_id TEXT PRIMARY KEY, plant TEXT, line TEXT, divisi TEXT,
    path TEXT, sheet TEXT, status TEXT DEFAULT 'aktif',
    sinkron_terakhir TEXT, tambah INTEGER DEFAULT 0, ubah INTEGER DEFAULT 0,
    baris_terbaca INTEGER DEFAULT 0, pesan TEXT, sidik_file TEXT
);
CREATE TABLE IF NOT EXISTS kasus (
    kunci_baris TEXT PRIMARY KEY, sumber_id TEXT, plant TEXT, line TEXT, divisi TEXT,
    tanggal TEXT, shift TEXT, lbn TEXT, masalah TEXT, sebab TEXT, tindakan TEXT,
    pic TEXT, due TEXT, status TEXT, progress TEXT,
    sidik_isi TEXT, extras TEXT, baris_excel INTEGER,
    terhapus INTEGER DEFAULT 0, flagged TEXT, diubah_pada TEXT
);
CREATE INDEX IF NOT EXISTS ix_kasus_tanggal ON kasus(tanggal, divisi);
CREATE INDEX IF NOT EXISTS ix_kasus_sumber ON kasus(sumber_id);
-- Koreksi web untuk baris Excel. Baris asli tetap milik workbook (R-85);
-- koreksi ini hanya lapisan tampilan/laporan dan tidak pernah ditulis balik
-- ke Excel. Kunci mengikuti kunci_baris hasil ingest sehingga sync berikutnya
-- tidak menghapus koreksi pengguna.
CREATE TABLE IF NOT EXISTS kasus_override (
    kunci_baris TEXT PRIMARY KEY,
    plant TEXT,
    masalah TEXT, lbn TEXT, sebab TEXT, tindakan TEXT, pic TEXT,
    due TEXT, status TEXT, progress TEXT, extras TEXT,
    diubah_oleh TEXT, diubah_pada TEXT
);
CREATE INDEX IF NOT EXISTS ix_override_plant ON kasus_override(plant);
-- Ringkasan KPI proses yang dibaca dari blok atas workbook (mis. Yield RM,
-- Yield PM, OEE). Nilainya adalah nilai sel workbook apa adanya; TV hanya
-- menampilkan yang benar-benar ditemukan.
CREATE TABLE IF NOT EXISTS kpi_proses (
    plant TEXT, divisi TEXT, label TEXT,
    target REAL, real REAL, satuan TEXT, urutan INTEGER,
    sumber_id TEXT, diubah_pada TEXT,
    PRIMARY KEY (plant, divisi, label)
);
CREATE TABLE IF NOT EXISTS karantina (
    id INTEGER PRIMARY KEY AUTOINCREMENT, sumber_id TEXT, baris_excel INTEGER,
    alasan TEXT, data TEXT, dibuat_pada TEXT
);
CREATE TABLE IF NOT EXISTS ingest_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, sumber_id TEXT, mulai TEXT, selesai TEXT,
    tambah INTEGER, ubah INTEGER, karantina INTEGER, pesan TEXT
);
CREATE TABLE IF NOT EXISTS sesi (
    sesi_id TEXT PRIMARY KEY, plant TEXT, line TEXT, tanggal TEXT, shift TEXT,
    status TEXT DEFAULT 'DIBUKA', token TEXT, dibuka_pada TEXT, dikonfirmasi_pada TEXT,
    mode TEXT NOT NULL DEFAULT 'demo'
);
CREATE TABLE IF NOT EXISTS absensi (
    sesi_id TEXT, nama TEXT, bagian TEXT DEFAULT '', status TEXT DEFAULT 'hadir',
    diubah_pada TEXT, perangkat TEXT, PRIMARY KEY (sesi_id, nama)
);
CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT, waktu TEXT, pelaku TEXT, aksi TEXT, rinci TEXT
);
-- Indeks jalur panas. Hanya kolom dari CREATE di atas agar aman juga pada
-- DB lama yang belum menjalankan migrasi kolom tambahan (auth/tv_auth).
CREATE INDEX IF NOT EXISTS ix_kasus_plant_tanggal_shift
    ON kasus(plant, tanggal, shift, line, divisi);
CREATE INDEX IF NOT EXISTS ix_sesi_plant_tanggal
    ON sesi(plant, line, tanggal, shift, mode);
CREATE INDEX IF NOT EXISTS ix_sesi_token ON sesi(token);
CREATE INDEX IF NOT EXISTS ix_audit_waktu ON audit(waktu);
CREATE INDEX IF NOT EXISTS ix_karantina_sumber ON karantina(sumber_id);
CREATE INDEX IF NOT EXISTS ix_ingest_sumber_mulai ON ingest_log(sumber_id, mulai);
"""

# ------------------------------------------------------------------ utilitas


def connect():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    con = sqlite3.connect(DB_PATH, timeout=20)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    return con


def now():
    return dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def norm_text(v):
    if v is None:
        return ""
    s = unicodedata.normalize("NFKC", str(v))
    return re.sub(r"\s+", " ", s).strip()


def norm_nama(v):
    """Nama pegawai disimpan dan ditampilkan dalam huruf kapital."""
    return norm_text(v).upper()


def bagian_pegawai(con, plant, nama):
    """Bagian master untuk satu nama; kosong jika belum diisi."""
    try:
        row = con.execute(
            "SELECT bagian FROM pegawai WHERE plant=? AND UPPER(nama)=? "
            "AND COALESCE(bagian,'')<>'' LIMIT 1",
            (plant, norm_nama(nama)),
        ).fetchone()
    except sqlite3.OperationalError:
        return ""
    if row:
        return norm_nama(row["bagian"])
    # Data demo seluruhnya pegawai line produksi; mode produksi tetap kosong
    # sampai master pegawai atau form QR mengisi bagian yang sebenarnya.
    if mode_demo():
        return BAGIAN[0]
    return ""


def header_key(v):
    return norm_text(v).lower()


def sha(*parts):
    return hashlib.sha1("|".join(norm_text(p) for p in parts).encode("utf-8")).hexdigest()


BULAN = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "mei": 5, "jun": 6, "jul": 7,
    "aug": 8, "agu": 8, "ags": 8, "sep": 9, "oct": 10, "okt": 10, "nov": 11, "dec": 12, "des": 12,
}


def parse_date(v):
    """Terima datetime, serial Excel, atau teks (5+ format yang ditemukan di workbook)."""
    if v is None or v == "":
        return None
    if isinstance(v, (dt.datetime, dt.date)):
        return v.strftime("%Y-%m-%d")
    if isinstance(v, (int, float)) and 20000 < float(v) < 60000:
        return (dt.date(1899, 12, 30) + dt.timedelta(days=int(v))).strftime("%Y-%m-%d")
    s = norm_text(v)
    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})", s)
    if m:
        y, mo, d = map(int, m.groups())
        try:
            return dt.date(y, mo, d).strftime("%Y-%m-%d")
        except ValueError:
            return None
    m = re.match(r"^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{2,4})$", s)
    if m:
        d, mo, y = map(int, m.groups())
        if y < 100:
            y += 2000
        try:
            return dt.date(y, mo, d).strftime("%Y-%m-%d")
        except ValueError:
            return None
    m = re.match(r"^(\d{1,2})[ \-]([A-Za-z]{3,})[ \-](\d{2,4})$", s)
    if m:
        d, bn, y = m.groups()
        mo = BULAN.get(bn[:3].lower())
        y = int(y)
        if y < 100:
            y += 2000
        if mo:
            try:
                return dt.date(y, mo, int(d)).strftime("%Y-%m-%d")
            except ValueError:
                return None
    return None


def norm_status(v):
    s = norm_text(v).lower()
    if not s:
        return "OPEN"
    if any(k in s for k in ("close", "closed", "selesai", "done", "finish")):
        return "CLOSE"
    if any(k in s for k in ("progress", "on going", "ongoing", "proses", "wip")):
        return "PROGRESS"
    return "OPEN"


def norm_shift(v):
    s = norm_text(v)
    m = re.search(r"(\d)", s)
    return m.group(1) if m else (s or "1")


def norm_line(v):
    """'ws l02' / '2' / 'L09' -> bentuk kanonik; gabungan dipertahankan apa adanya."""
    s = norm_text(v).lower()
    m = re.fullmatch(r"(?:ws\s*)?l?0*(\d+)", s)
    if m:
        return "Line " + str(int(m.group(1)))
    return norm_text(v) or "-"


def roster_sesi(con, plant, line="*"):
    """Daftar nama untuk satu sesi absensi, tanpa mengarang pegawai production.

    Mode demo memakai nama contoh. Di luar demo, nama hanya berasal dari master
    ``pegawai`` pada plant dan line terkait. Jika master belum diisi, hasilnya
    kosong dan UI wajib menampilkan empty state.
    """
    if mode_demo():
        from seed_demo import NAMA_DEMO
        return [norm_nama(n) for n in NAMA_DEMO]
    try:
        # DB lama mungkin belum punya kolom aktif (CREATE TABLE IF NOT EXISTS
        # tidak menambah kolom). Filter aktif hanya bila kolomnya ada, agar
        # roster produksi tidak diam-diam kosong pada skema lama.
        kolom = {r["name"] for r in con.execute("PRAGMA table_info(pegawai)")}
        syarat = " AND aktif=1" if "aktif" in kolom else ""
        if line == "*":
            rows = con.execute(
                f"SELECT DISTINCT nama FROM pegawai WHERE plant=?{syarat} ORDER BY nama",
                (plant,),
            ).fetchall()
        else:
            rows = con.execute(
                f"SELECT DISTINCT nama FROM pegawai WHERE plant=?{syarat} "
                "AND line IN (?, '*') ORDER BY nama",
                (plant, line),
            ).fetchall()
    except sqlite3.OperationalError:
        return []
    return [norm_nama(r["nama"]) for r in rows]


def is_url(v):
    return "http://" in str(v).lower() or "https://" in str(v).lower() or "sharepoint" in str(v).lower()


# ------------------------------------------------------------------ koreksi web
#
# TV tetap baca-saja; dashboard dapat menampilkan koreksi web. Bila Admin/TL
# mengoreksi baris Excel, koreksi disimpan di ``kasus_override`` dan diterapkan
# saat membaca data.
# Dengan begitu:
#   * workbook tidak pernah ditulis (R-85);
#   * sync berikutnya tidak menghapus koreksi;
#   * koreksi dapat dikembalikan ke nilai Excel kapan saja.

OVERRIDE_FIELDS = (
    "masalah", "lbn", "sebab", "tindakan", "pic", "due", "status",
    "progress", "extras",
)


def peta_override(con, kunci_baris):
    """Ambil koreksi web untuk sekumpulan kunci_baris -> dict.

    KPI periode membaca seluruh riwayat satu divisi, jadi daftar kunci bisa
    melebihi batas variabel SQLite. Pecah per 400 kunci agar aman.
    """
    kunci = list(dict.fromkeys(k for k in (kunci_baris or []) if k))
    hasil = {}
    for i in range(0, len(kunci), 400):
        potong = kunci[i:i + 400]
        tanda = ",".join("?" * len(potong))
        for r in con.execute(
            f"SELECT * FROM kasus_override WHERE kunci_baris IN ({tanda})", potong
        ):
            hasil[r["kunci_baris"]] = dict(r)
    return hasil


def terapkan_override(row, override):
    """Timpa field baris dengan koreksi web bila ada; tandai barisnya."""
    if not override:
        return row
    for field in OVERRIDE_FIELDS:
        if override.get(field) is not None:
            row[field] = override[field]
    row["overridden"] = True
    row["override_oleh"] = override.get("diubah_oleh") or ""
    row["override_pada"] = override.get("diubah_pada") or ""
    return row


# ------------------------------------------------------------------ peta kolom

# Alias -> nama kolom kanonik. Dicocokkan dengan awalan supaya tahan terhadap
# judul panjang seperti "RootCause ( Min : 3 Why - Standart : 5 Why )".
ALIASES = [
    ("tanggal", ("date", "tanggal")),
    ("shift", ("shift",)),
    ("line", ("line",)),
    ("lbn", ("lbn name", "lbn")),
    ("area", ("location", "area")),
    # Category Problem harus dipetakan sebelum alias umum "category" agar
    # tidak tertukar dengan Category Safety.
    ("category_problem", ("category problem",)),
    ("kategori", ("category safety", "kategori safety", "category", "kategori")),
    ("prioritas", ("priority level", "priority")),
    ("masalah", ("problem statement", "problem", "masalah")),
    ("validasi", ("validasi hasil pengecekan qcp", "validasi")),
    ("dt_min", ("dt (min)", "dt(min)", "dt min")),
    ("sebab", ("rootcause", "root cause", "sebab")),
    ("tindakan", ("corrective or preventive action", "corrective", "action plan", "tindakan")),
    ("tindakan_detail", ("detail action plan", "action plan detail", "uraian tindakan")),
    ("due", ("due date", "due")),
    ("foto_before", ("picture before",)),
    ("foto_after", ("picture after",)),
    ("pic", ("pic",)),
    ("progress", ("progress",)),
    ("status", ("status",)),
    ("occurrence", ("occurrence or recurrence", "occurrence", "recurrence")),
    ("case_category", ("case category",)),
    ("running_day", ("running day",)),
    ("opl", ("opl/wi", "opl")),
    ("pm", ("pm",)),
    ("am", ("am",)),
    ("crmo", ("crmo",)),
    ("training", ("training",)),
    ("near_miss", ("near miss", "nearmiss")),
    ("jenis_paparan", ("jenis paparan", "paparan")),
    ("operator", ("nama operator", "operator")),
]


def _alias_cocok(key, alias):
    """Cocokkan nama header tanpa membuat PIC menangkap Picture Before.

    Alias boleh diikuti spasi atau tanda baca pembuka subjudul, tetapi tidak
    boleh menjadi awalan kata lain (pic != picture, pm != pmxxxx).
    """
    if not key or not alias:
        return False
    if key == alias:
        return True
    if not key.startswith(alias):
        return False
    return key[len(alias)] in " (/:_-."


def map_columns(header_row):
    """Kembalikan {kolom_kanonik: index} dari satu baris header apa pun."""
    keys = [header_key(c) for c in header_row]
    out = {}
    terpakai = set()
    for canon, aliases in ALIASES:
        for alias in aliases:
            for i, key in enumerate(keys):
                if i in terpakai or not _alias_cocok(key, alias):
                    continue
                out[canon] = i
                terpakai.add(i)
                break
            if canon in out:
                break
    return out


def map_columns_span(header_row, merge_ranges=()):
    """Peta kolom kanonik ke seluruh sel di bawah header gabungan.

    Workbook DMS menggabungkan header seperti ``Action Plan`` (N:O), sehingga
    nilai pada kolom lanjutan adalah bagian dari field yang sama, bukan kolom
    yang boleh diabaikan.
    """
    dasar = map_columns(header_row)
    spans = {kanon: [index] for kanon, index in dasar.items()}
    for awal, akhir in merge_ranges:
        for kanon, index in dasar.items():
            if index == awal - 1:
                spans[kanon] = list(range(awal - 1, akhir))
    return spans


def merged_header_ranges(wb, ws, baris_header):
    """Rentang header horizontal pada baris header dari worksheet read-only."""
    try:
        from openpyxl.utils.cell import range_boundaries

        root = ET.fromstring(wb._archive.read(ws._worksheet_path))
        ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        hasil = []
        for sel in root.findall(".//m:mergeCells/m:mergeCell", ns):
            min_col, min_row, max_col, max_row = range_boundaries(sel.attrib["ref"])
            if min_row == max_row == baris_header and max_col > min_col:
                hasil.append((min_col, max_col))
        return hasil
    except (AttributeError, KeyError, ET.ParseError):
        # Format/workbook lain tetap dapat dibaca sebagai kolom tunggal.
        return []


def find_header(ws, max_row=60):
    """Cari baris header berdasarkan NAMA kolom (header SHE 17, QC 19, Prod 24/25)."""
    for i, row in enumerate(ws.iter_rows(min_row=1, max_row=max_row, values_only=True), 1):
        keys = [header_key(c) for c in row]
        if "no" in keys and ("date" in keys or "tanggal" in keys):
            return i, list(row)
    return None, None


# ------------------------------------------------------------------ ingest


def pick_sheet(wb, hinted):
    if hinted and hinted in wb.sheetnames:
        return hinted
    for want in ("resume she", "resume qc", "resume prod", "resume delivery", "resume teknik"):
        for sn in wb.sheetnames:
            if sn.strip().lower() == want:
                return sn
    for sn in wb.sheetnames:
        if sn.strip().lower().startswith("resume"):
            return sn
    return wb.sheetnames[0]


PAPARAN_POLA = [
    ("Radiasi", r"radiasi|x[\s-]?ray|sinar\s*x"),
    # "panas" pada problem statement adalah penanda paparan panas. Jangan
    # membatasi ke frasa "paparan panas" karena workbook juga menulis
    # "terkena panas", "tersengat panas", "suhu panas", dan "permukaan panas".
    ("Panas", r"\bpanas\b|thermal|termal"),
    # "tersengat" saja tidak cukup: "tersengat panas" adalah panas, bukan
    # listrik. Kata eksplisit listrik/konslet tetap menjadi penanda utama.
    ("Listrik", r"listrik|elektri[kc]|konslet|konsleting|korsleting|"
                r"\bsetrum\b|tegangan|\btersengat(?!\s+panas)\b|"
                r"\bsengatan(?!\s+panas)\b"),
    ("Kimia", r"paparan\s+kimia|cairan\s+kimia|bahan\s+kimia|"
              r"\btinner\b|\basam\b|\bsoda\b"),
    ("Bising", r"paparan\s+bising|kebisingan|\bbising\b|ear\s*muff|\bnoise\b"),
    ("Debu", r"paparan\s+debu|\bdebu\b"),
    ("Asap", r"paparan\s+asap|\basap\b|\bsmoke\b"),
    ("Uap", r"paparan\s+uap|\buap\b|\bsteam\b"),
    ("Getaran", r"paparan\s+getaran|\bgetaran\b|\bvibrasi\b"),
    ("Ergonomi", r"\bergonomi\b"),
]

# Variasi penulisan yang benar-benar ditemukan di workbook: near miss,
# nearmiss, nearmis, near-miss, dan near meas. Typo tidak boleh membuat
# nilai near miss berubah menjadi "Tidak".
NEAR_MISS_POLA = re.compile(
    r"\bnear[\s_-]*m(?:i|ea)s{1,2}(?:e?s)?\b|"
    r"\b(?:hampir|nyaris)(?:\s+saja)?(?:\s+\w+){0,2}?\s+"
    r"(?:terjadi|kecelakaan|celaka|terpeleset|terpleset|terpeseleset|"
    r"tergelincir|terjepit|tersengat|terjatuh|jatuh|terbakar|terlindas|"
    r"tertabrak|terbentur|tersayat|terpotong|tertimpa|tertusuk|terkena|"
    r"kena|nyangkut|terbawa|mengenai|terkilir|patah|luka)\b",
    re.I,
)


OPERATOR_POLA = re.compile(
    r"\b(?:operator|opertor|opreator|oprator|oprt|opr|op|packer)\b\.?", re.I
)
BUKAN_OPERATOR_POLA = re.compile(
    r"\bnon[\s-]*operator\b|\bbukan\s+operator\b", re.I
)


def _klasifikasi_she(teks, teks_operator=None, teks_paparan=None):
    """Klasifikasi bantu dari teks SHE; tidak menggantikan kolom sumber.

    ``teks`` dipakai untuk near miss. ``teks_paparan`` khusus problem statement
    agar kata "panas"/"asap" pada uraian penyebab atau tindakan tidak menambah
    jenis paparan yang bukan kejadiannya. ``teks_operator`` dapat memuat LBN,
    area, dan teks kejadian agar kelompok operator/non-operator terbaca tanpa
    terbawa kata "operator" yang hanya muncul di action plan.
    """
    hasil = {"near_miss": "Ya" if NEAR_MISS_POLA.search(teks) else "Tidak"}

    teks_jenis = teks if teks_paparan is None else teks_paparan
    jenis = [nama for nama, pola in PAPARAN_POLA if re.search(pola, teks_jenis, re.I)]
    if jenis:
        hasil["jenis_paparan"] = ", ".join(jenis)
    elif re.search(r"\bpaparan\b|\bterpapar\b", teks_jenis, re.I):
        hasil["jenis_paparan"] = "Paparan tidak dirinci"

    teks_op = teks if teks_operator is None else teks_operator
    if BUKAN_OPERATOR_POLA.search(teks_op):
        hasil["operator"] = "Non-operator/umum"
    elif OPERATOR_POLA.search(teks_op):
        hasil["operator"] = "Operator"
    else:
        hasil["operator"] = "Non-operator/umum"
    return hasil


def read_rows(path, sheet_hint=None, divisi=None):
    """Baca satu berkas divisi -> (nama_sheet, baris_header, [dict], [karantina]).

    Header gabungan dibaca sebagai satu field. Dengan begitu detail pada kolom
    lanjutan (mis. Action Plan N:O) tidak hilang dan kolom Picture Before tidak
    lagi tertukar dengan PIC.
    """
    from openpyxl import load_workbook

    wb = load_workbook(path, read_only=True, data_only=True)
    try:
        sn = pick_sheet(wb, sheet_hint)
        ws = wb[sn]
        hrow, header = find_header(ws)
        if hrow is None:
            raise ValueError(f"baris header tidak ditemukan di sheet '{sn}'")
        cmap = map_columns_span(header, merged_header_ranges(wb, ws, hrow))
        if "tanggal" not in cmap or "masalah" not in cmap:
            raise ValueError(f"kolom wajib (tanggal/masalah) tidak ada di '{sn}'")
        rows, bad = [], []
        for ridx, row in enumerate(
            ws.iter_rows(min_row=hrow + 1, max_row=ws.max_row, values_only=True), hrow + 1
        ):
            if row is None or all(c is None or norm_text(c) == "" for c in row):
                continue

            def nilai(k):
                return [row[i] for i in cmap.get(k, ()) if i < len(row)]

            def g(k):
                for value in nilai(k):
                    if norm_text(value):
                        return value
                return None

            def gabung(k, pemisah=" | "):
                bagian = []
                for value in nilai(k):
                    teks = norm_text(value)
                    if teks and teks not in bagian:
                        bagian.append(teks)
                return pemisah.join(bagian)

            tgl = parse_date(g("tanggal"))
            masalah = gabung("masalah")
            if not tgl or not masalah:
                if norm_text(g("lbn")) or masalah:
                    bad.append((ridx, "tanggal atau masalah tidak terbaca",
                                json.dumps([norm_text(c) for c in row[:12]], ensure_ascii=False)))
                continue
            pic = norm_text(g("pic"))
            flags = []
            if is_url(pic):
                flags.append("PIC berupa tautan, bukan nama")
                pic = "(tautan SharePoint)"
            tindakan = gabung("tindakan", " — ")
            detail_tindakan = gabung("tindakan_detail")
            if detail_tindakan and detail_tindakan not in tindakan:
                tindakan = " — ".join(x for x in (tindakan, detail_tindakan) if x)
            progress = gabung("progress")
            extras = {
                k: norm_text(g(k))
                for k in ("area", "kategori", "category_problem", "prioritas", "validasi",
                          "dt_min", "occurrence", "case_category", "running_day", "opl",
                          "pm", "am", "crmo", "training", "near_miss", "jenis_paparan",
                          "operator")
                if g(k) is not None
            }
            if (divisi or "").lower() == "she" or "she" in sn.lower():
                sebab = gabung("sebab")
                teks_she = " ".join((masalah, sebab, progress))
                teks_operator = " ".join((
                    norm_text(g("lbn")), norm_text(g("area")),
                    norm_text(g("kategori")), norm_text(g("category_problem")),
                    masalah, sebab,
                ))
                klasifikasi = _klasifikasi_she(
                    teks_she, teks_operator=teks_operator, teks_paparan=masalah,
                )
                for kunci, nilai_klas in klasifikasi.items():
                    if not extras.get(kunci):
                        extras[kunci] = nilai_klas
            rec = {
                "tanggal": tgl,
                "shift": norm_shift(g("shift")),
                "line": norm_line(g("line")),
                "lbn": norm_text(g("lbn")) or "-",
                "masalah": masalah,
                "sebab": gabung("sebab"),
                "tindakan": tindakan,
                "pic": pic or "-",
                "due": parse_date(g("due")) or "",
                # Sebagian workbook SHE mengisi Status lewat kolom Progress.
                "status": norm_status(g("status") or g("progress")),
                "progress": progress,
                "extras": extras,
                "foto": bool(gabung("foto_before") or gabung("foto_after")),
                "baris_excel": ridx,
                "flagged": "; ".join(flags),
            }
            rows.append(rec)
        return sn, hrow, rows, bad
    finally:
        wb.close()


KPI_PROSES = {
    "produksi": (
        ("yield rm", "Yield RM", "persen"),
        ("yield pm", "Yield PM", "persen"),
        ("ofro", "OFRO", "persen"),
        ("oee", "OEE", "persen"),
        ("man power", "Man Power", "orang"),
    ),
    "quality": (
        ("defect filling", "Defect Filling", "persen"),
        ("defect de", "Defect DE", "persen"),
        ("ftr", "FTR", "persen"),
    ),
}


def _angka_kpi(nilai):
    """Angka dari sel KPI; formula error/teks kosong dianggap tidak ada."""
    if isinstance(nilai, bool) or nilai is None:
        return None
    if isinstance(nilai, (int, float)):
        return float(nilai)
    teks = norm_text(nilai).replace("%", "").replace(",", ".")
    if not re.fullmatch(r"-?\d+(?:\.\d+)?", teks):
        return None
    try:
        return float(teks)
    except ValueError:
        return None


def baca_kpi_proses(path, sheet_hint=None, divisi=None):
    """Baca blok KPI proses di bagian atas worksheet.

    Layout workbook DMS memakai header ``KPI | Line | Target | Real | ACH``.
    Parser mencari header tersebut, lalu mengambil nilai Target/Real pada baris
    label yang dikenal (Yield RM, Yield PM, OEE, Man Power, dst.). Tidak ada
    nilai yang dikarang: sel kosong/formula error tidak dimasukkan.
    """
    definisi = KPI_PROSES.get((divisi or "").lower())
    if not definisi:
        return []
    from openpyxl import load_workbook

    wb = load_workbook(path, read_only=True, data_only=True)
    try:
        if sheet_hint and sheet_hint in wb.sheetnames:
            sn = sheet_hint
        else:
            target = {"produksi": "Resume Prod", "quality": "Resume QC",
                      "she": "Resume SHE"}.get((divisi or "").lower())
            sn = next((x for x in wb.sheetnames
                       if x.strip().lower() == (target or "").lower()), None)
            sn = sn or pick_sheet(wb, sheet_hint)
        ws = wb[sn]
        baris = [list(r) for r in ws.iter_rows(
            min_row=1, max_row=min(ws.max_row, 30), values_only=True
        )]
    finally:
        wb.close()

    header_idx = None
    for i, row in enumerate(baris):
        keys = [header_key(c) for c in row]
        if keys.count("target") and keys.count("real"):
            header_idx = i
            break
    if header_idx is None:
        return []
    header = baris[header_idx]
    target_cols = [i for i, v in enumerate(header) if header_key(v) == "target"]
    real_cols = [i for i, v in enumerate(header) if header_key(v) == "real"]
    hasil = []
    sudah = set()
    for row in baris[header_idx + 1:]:
        for label_col, cell in enumerate(row):
            key = header_key(cell)
            if key in sudah or "factory" in key:
                continue
            cocok = next((d for d in definisi if d[0] == key), None)
            if not cocok:
                continue
            target_col = next((c for c in target_cols if label_col < c <= label_col + 8), None)
            if target_col is None:
                continue
            real_col = next((c for c in real_cols if target_col < c <= target_col + 6), None)
            target = _angka_kpi(row[target_col]) if target_col < len(row) else None
            real = (_angka_kpi(row[real_col]) if real_col is not None and real_col < len(row) else None)
            if target is None and real is None:
                continue
            sudah.add(key)
            hasil.append({
                "label": cocok[1],
                "target": target,
                "real": real,
                "satuan": cocok[2],
                "urutan": definisi.index(cocok),
            })
    hasil.sort(key=lambda x: x["urutan"])
    return hasil


def ambil_kpi_proses(con, plant, divisi):
    """Ringkasan KPI proses terakhir untuk plant/divisi."""
    rows = con.execute(
        "SELECT label,target,real,satuan,urutan,diubah_pada FROM kpi_proses "
        "WHERE plant=? AND divisi=? ORDER BY urutan, label",
        (plant, divisi),
    )
    return [dict(r) for r in rows]


def ingest_file(con, sumber_id, path=None, force=False):
    """Baca satu berkas lalu upsert idempoten. Tidak pernah menulis ke workbook."""
    cur = con.cursor()
    src = cur.execute("SELECT * FROM sumber WHERE sumber_id=?", (sumber_id,)).fetchone()
    if src is None:
        raise KeyError(f"sumber tidak terdaftar: {sumber_id}")
    path = path or src["path"]
    mulai = now()
    if not os.path.exists(path):
        msg = f"berkas tidak ditemukan: {path}"
        cur.execute("UPDATE sumber SET status=?, pesan=?, sinkron_terakhir=? WHERE sumber_id=?",
                    ("berkas hilang", msg, mulai, sumber_id))
        cur.execute("INSERT INTO ingest_log(sumber_id,mulai,selesai,tambah,ubah,karantina,pesan) "
                    "VALUES(?,?,?,?,?,?,?)", (sumber_id, mulai, now(), 0, 0, 0, msg))
        con.commit()
        return {"ok": False, "pesan": msg, "tambah": 0, "ubah": 0}

    sidik_file = sha(os.path.getmtime(path), os.path.getsize(path))
    if not force and src["sidik_file"] == sidik_file:
        return {"ok": True, "skip": True, "tambah": 0, "ubah": 0, "pesan": "tidak ada perubahan"}

    try:
        sheet, hrow, rows, bad = read_rows(path, src["sheet"], src["divisi"])
    except Exception as exc:  # satu berkas gagal tidak menahan divisi lain (R-86)
        msg = f"gagal baca: {exc}"
        cur.execute("UPDATE sumber SET status=?, pesan=?, sinkron_terakhir=? WHERE sumber_id=?",
                    ("gagal", msg, mulai, sumber_id))
        cur.execute("INSERT INTO ingest_log(sumber_id,mulai,selesai,tambah,ubah,karantina,pesan) "
                    "VALUES(?,?,?,?,?,?,?)", (sumber_id, mulai, now(), 0, 0, 0, msg))
        con.commit()
        return {"ok": False, "pesan": msg, "tambah": 0, "ubah": 0}

    # Ringkasan KPI proses (Yield RM, OEE, Man Power, ...) dibaca dari blok
    # header workbook yang sama. Bila tidak ada, nilai lama dihapus agar TV
    # tidak menampilkan angka dari versi berkas sebelumnya.
    try:
        kpi_proses = baca_kpi_proses(path, sheet, src["divisi"])
    except Exception:
        kpi_proses = []
    cur.execute("DELETE FROM kpi_proses WHERE plant=? AND divisi=?",
                (src["plant"], src["divisi"]))
    for urut, item in enumerate(kpi_proses):
        cur.execute(
            "INSERT INTO kpi_proses(plant,divisi,label,target,real,satuan,urutan,"
            "sumber_id,diubah_pada) VALUES(?,?,?,?,?,?,?,?,?)",
            (src["plant"], src["divisi"], item["label"], item["target"],
             item["real"], item["satuan"], urut, sumber_id, now()),
        )

    tambah = ubah = 0
    seen = set()
    # Kunci dasar tidak memuat area/root cause, sehingga beberapa kejadian
    # berbeda pada tanggal dan problem yang sama bisa saling menimpa. Pada
    # workbook nyata ini menghilangkan baris near miss yang kebetulan memiliki
    # tanggal/problem sama dengan baris lain. Satu baris terakhir tetap memakai
    # kunci dasar agar data lama tidak berubah identitas; baris lain pada grup
    # yang sama mendapat pembeda nomor baris Excel.
    grup_kunci = {}
    for r in rows:
        kunci_dasar = sha(src["plant"], src["divisi"], r["tanggal"], r["shift"],
                          r["line"], r["lbn"], r["masalah"])
        grup_kunci.setdefault(kunci_dasar, []).append(r)
    kunci_baris = {}
    for kunci_dasar, anggota in grup_kunci.items():
        pemilik_dasar = anggota[-1]
        for r in anggota:
            kunci_baris[r["baris_excel"]] = (
                kunci_dasar if r is pemilik_dasar
                else sha(kunci_dasar, "baris", r["baris_excel"])
            )
    for r in rows:
        kunci = kunci_baris[r["baris_excel"]]
        seen.add(kunci)
        extras = dict(r["extras"], foto=r["foto"])
        sidik = sha(*[r[k] for k in ("tanggal", "shift", "line", "lbn", "masalah", "sebab",
                                    "tindakan", "pic", "due", "status", "progress")],
                    json.dumps(extras, sort_keys=True, ensure_ascii=False))
        old = cur.execute("SELECT sidik_isi, terhapus FROM kasus WHERE kunci_baris=?",
                          (kunci,)).fetchone()
        if old and old["sidik_isi"] == sidik and not old["terhapus"]:
            continue
        vals = (sumber_id, src["plant"], src["line"], src["divisi"], r["tanggal"], r["shift"],
                r["lbn"], r["masalah"], r["sebab"], r["tindakan"], r["pic"], r["due"],
                r["status"], r["progress"], sidik,
                json.dumps(extras, ensure_ascii=False), r["baris_excel"], 0, r["flagged"], now())
        cur.execute(
            "INSERT INTO kasus(kunci_baris,sumber_id,plant,line,divisi,tanggal,shift,lbn,masalah,"
            "sebab,tindakan,pic,due,status,progress,sidik_isi,extras,baris_excel,terhapus,flagged,"
            "diubah_pada) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT(kunci_baris) DO UPDATE SET sumber_id=excluded.sumber_id,"
            "tanggal=excluded.tanggal,shift=excluded.shift,line=excluded.line,lbn=excluded.lbn,"
            "masalah=excluded.masalah,sebab=excluded.sebab,tindakan=excluded.tindakan,"
            "pic=excluded.pic,due=excluded.due,status=excluded.status,progress=excluded.progress,"
            "sidik_isi=excluded.sidik_isi,extras=excluded.extras,baris_excel=excluded.baris_excel,"
            "terhapus=0,flagged=excluded.flagged,diubah_pada=excluded.diubah_pada",
            (kunci,) + vals,
        )
        if old:
            ubah += 1
        else:
            tambah += 1

    # baris yang hilang dari Excel: tandai, jangan hapus (retensi >= 5 tahun)
    hilang = cur.execute(
        "SELECT kunci_baris FROM kasus WHERE sumber_id=? AND terhapus=0", (sumber_id,)
    ).fetchall()
    for row in hilang:
        if row["kunci_baris"] not in seen:
            cur.execute("UPDATE kasus SET terhapus=1, diubah_pada=? WHERE kunci_baris=?",
                        (now(), row["kunci_baris"]))

    cur.execute("DELETE FROM karantina WHERE sumber_id=?", (sumber_id,))
    for ridx, alasan, data in bad:
        cur.execute("INSERT INTO karantina(sumber_id,baris_excel,alasan,data,dibuat_pada) "
                    "VALUES(?,?,?,?,?)", (sumber_id, ridx, alasan, data, now()))

    cur.execute(
        "UPDATE sumber SET sheet=?, status='aktif', sinkron_terakhir=?, tambah=?, ubah=?, "
        "baris_terbaca=?, pesan=?, sidik_file=? WHERE sumber_id=?",
        (sheet, now(), tambah, ubah, len(rows),
         f"header baris {hrow} · {len(bad)} baris dikarantina", sidik_file, sumber_id),
    )
    cur.execute("INSERT INTO ingest_log(sumber_id,mulai,selesai,tambah,ubah,karantina,pesan) "
                "VALUES(?,?,?,?,?,?,?)",
                (sumber_id, mulai, now(), tambah, ubah, len(bad), f"sheet {sheet}, header {hrow}"))
    con.commit()
    if bad:
        import notifikasi
        contoh = bad[0]
        notifikasi.kirim_alert(
            "Karantina baru",
            f"{len(bad)} baris dari {sumber_id} tidak terbaca dan masuk karantina. "
            f"Contoh baris {contoh[0]}: {contoh[1]}",
            {"sumber_id": sumber_id, "karantina": len(bad),
             "baris_contoh": contoh[0], "alasan_contoh": contoh[1]},
            kunci=f"karantina-{sumber_id}",
        )
    return {"ok": True, "tambah": tambah, "ubah": ubah, "karantina": len(bad),
            "baris": len(rows), "sheet": sheet, "header": hrow}


# ------------------------------------------------------------------ query untuk TV


def mode_demo():
    # Definisi KANONIS mode demo — semua modul lain mendelegasikan ke sini.
    return os.environ.get("DMS_DEMO", "1") == "1"


def _manual_sebagai_kasus(con, divisi=None, plant=None, line=None, tanggal=None):
    """Baris manual/upload dalam bentuk kasus untuk TV.

    Mode demo memakai sumber dummy yang sama dengan dashboard agar seluruh alur
    dapat diperlihatkan. Mode production menggabungkan entri manual dan upload
    fallback, tetapi tidak pernah mengikutsertakan sisa baris demo.
    """
    if mode_demo():
        q = ("SELECT * FROM manual_kasus WHERE terhapus=0 "
             "AND (sumber='demo' OR sumber='manual' OR sumber LIKE 'upload:%')")
    else:
        q = ("SELECT * FROM manual_kasus WHERE terhapus=0 "
             "AND (sumber='manual' OR sumber LIKE 'upload:%')")
    a = []
    if divisi:
        q += " AND divisi=?"; a.append(divisi)
    if plant:
        q += " AND plant=?"; a.append(plant)
    if line and line != "*":
        q += " AND line=?"; a.append(line)
    if tanggal:
        q += " AND tanggal=?"; a.append(tanggal)
    try:
        rows = [dict(r) for r in con.execute(q, a)]
    except sqlite3.OperationalError:
        return []
    for row in rows:
        row["kunci_baris"] = f"manual:{row['id']}"
        row["sumber_id"] = row["sumber"]
        row["flagged"] = ""
        row["baris_excel"] = None
    return rows


def tanggal_tersedia(con, plant=None, line=None):
    """Tanggal yang memiliki data pada plant dan, bila diminta, line tertentu."""
    pilih_line = bool(line and line != "*")
    if mode_demo():
        q = ("SELECT DISTINCT tanggal FROM manual_kasus WHERE terhapus=0 "
             "AND (sumber='demo' OR sumber='manual' OR sumber LIKE 'upload:%')")
        a = []
        if plant:
            q += " AND plant=?"
            a.append(plant)
        if pilih_line:
            q += " AND line=?"
            a.append(line)
        q += " ORDER BY tanggal DESC LIMIT 400"
    else:
        # Tanggal yang hanya berasal dari kasus manual atau upload fallback juga
        # harus bisa dipilih; jangan sembunyikan karena workbook tidak memilikinya.
        q = ("SELECT tanggal FROM kasus WHERE terhapus=0 AND sumber_id NOT LIKE 'DEMO-%' "
             + ("AND plant=? " if plant else "")
             + ("AND line=? " if pilih_line else "")
             + "UNION SELECT tanggal FROM manual_kasus WHERE terhapus=0 "
             "AND (sumber='manual' OR sumber LIKE 'upload:%') "
             + ("AND plant=? " if plant else "")
             + ("AND line=? " if pilih_line else "")
             + "ORDER BY tanggal DESC LIMIT 400")
        a = ([plant] if plant else []) + ([line] if pilih_line else [])
        a = a * 2
    try:
        return [r["tanggal"] for r in con.execute(q, a)]
    except sqlite3.OperationalError:
        return []

def kpi_divisi(rows, target_completion=0.80):
    """KPI dihitung dari log kasus itu sendiri — tidak ada angka karangan."""
    total = len(rows)
    close = sum(1 for r in rows if r["status"] == "CLOSE")
    open_ = sum(1 for r in rows if r["status"] == "OPEN")
    prog = sum(1 for r in rows if r["status"] == "PROGRESS")
    today = dt.date.today().strftime("%Y-%m-%d")
    overdue = sum(1 for r in rows if r["status"] != "CLOSE" and r["due"] and r["due"] < today)
    comp = (close / total) if total else None
    dt_total = 0.0
    for r in rows:
        try:
            dt_total += float(str(json.loads(r["extras"] or "{}").get("dt_min", "0")).replace(",", "."))
        except (TypeError, ValueError):
            pass
    out = [
        {"item": "Kasus tercatat", "target": "—", "nilai": str(total), "st": 0},
        {"item": "Open / Progress", "target": "0", "nilai": f"{open_} / {prog}", "st": 1 if open_ else 0},
        {"item": "Close", "target": "—", "nilai": str(close), "st": 0},
        {"item": "PICA completion rate", "target": f"{target_completion:.2f}".replace(".", ","),
         "nilai": ("—" if comp is None else f"{comp:.2f}".replace(".", ",")),
         "st": 3 if comp is None else (0 if comp >= target_completion else 1)},
        {"item": "Lewat tenggat", "target": "0", "nilai": str(overdue), "st": 2 if overdue else 0},
    ]
    if dt_total:
        out.insert(1, {"item": "Total downtime (min)", "target": "0",
                       "nilai": f"{dt_total:.0f}", "st": 2 if dt_total else 0})
    return out


def ambil_divisi(con, divisi, tanggal, plant=None, line=None, limit=8):
    if mode_demo():
        rows = _manual_sebagai_kasus(con, divisi, plant, line, tanggal)
    else:
        q = "SELECT * FROM kasus WHERE divisi=? AND terhapus=0 AND sumber_id NOT LIKE 'DEMO-%'"
        a = [divisi]
        if tanggal:
            q += " AND tanggal=?"; a.append(tanggal)
        if plant:
            q += " AND plant=?"; a.append(plant)
        if line:
            q += " AND line=?"; a.append(line)
        rows = [dict(r) for r in con.execute(q, a)]
        # Koreksi web diterapkan sebelum sort/KPI agar TV membaca angka yang
        # sama dengan dashboard.
        overrides = peta_override(con, [r.get("kunci_baris") for r in rows])
        for r in rows:
            terapkan_override(r, overrides.get(r.get("kunci_baris")))
        # Dashboard dan TV harus menampilkan cakupan data yang sama. Excel tetap
        # sumber utama; manual dan upload fallback ikut terlihat dengan label
        # sumber masing-masing, tanpa pernah memasukkan baris demo.
        rows += _manual_sebagai_kasus(con, divisi, plant, line, tanggal)
    rows.sort(key=lambda r: ({"OPEN": 0, "PROGRESS": 1, "CLOSE": 2}.get(r["status"], 3),
                             r["due"] or "9999"))
    sq = "SELECT * FROM sumber WHERE divisi=?"
    sa = [divisi]
    if mode_demo():
        sq += " AND sumber_id LIKE 'DEMO-%'"
    else:
        sq += " AND sumber_id NOT LIKE 'DEMO-%'"
    if plant:
        sq += " AND plant=?"; sa.append(plant)
    if line and line != "*":
        sq += " AND (line=? OR line='*')"; sa.append(line)
    sumber = [dict(r) for r in con.execute(sq, sa)]
    return {"rows": rows[:limit], "semua": rows, "kpi": kpi_divisi(rows), "sumber": sumber}

def _agg(rows):
    total = len(rows)
    close = sum(1 for r in rows if r["status"] == "CLOSE")
    open_ = sum(1 for r in rows if r["status"] == "OPEN")
    today = dt.date.today().strftime("%Y-%m-%d")
    overdue = sum(1 for r in rows if r["status"] != "CLOSE" and r["due"] and r["due"] < today)
    dts = 0.0
    for r in rows:
        try:
            dts += float(str(json.loads(r["extras"] or "{}").get("dt_min", "0")).replace(",", "."))
        except (TypeError, ValueError):
            pass
    return {"total": total, "close": close, "open": open_, "overdue": overdue, "dt": dts,
            "comp": (close / total) if total else None}


def kpi_periode(con, divisi, tanggal, plant=None, line=None):
    """Grid KPI: S1 · S2 · S3 · Harian · Minggu · Bulan — semuanya dihitung dari log kasus."""
    if mode_demo():
        rows = _manual_sebagai_kasus(con, divisi, plant, line)
    else:
        q = ("SELECT kunci_baris,tanggal,shift,status,due,extras FROM kasus "
             "WHERE divisi=? AND terhapus=0 AND sumber_id NOT LIKE 'DEMO-%'")
        a = [divisi]
        if plant:
            q += " AND plant=?"; a.append(plant)
        if line and line != "*":
            q += " AND line=?"; a.append(line)
        rows = [dict(r) for r in con.execute(q, a)]
        overrides = peta_override(con, [r.get("kunci_baris") for r in rows])
        for r in rows:
            terapkan_override(r, overrides.get(r.get("kunci_baris")))
        rows += _manual_sebagai_kasus(con, divisi, plant, line)
    try:
        d0 = dt.date.fromisoformat(tanggal)
    except (TypeError, ValueError):
        return []
    iso = d0.isocalendar()
    minggu = [r for r in rows if r["tanggal"] and
              dt.date.fromisoformat(r["tanggal"]).isocalendar()[:2] == iso[:2]]
    bulan = [r for r in rows if (r["tanggal"] or "").startswith(tanggal[:7])]
    hari = [r for r in rows if r["tanggal"] == tanggal]
    grup = [[r for r in hari if r["shift"] == s] for s in ("1", "2", "3")] + [hari, minggu, bulan]
    ag = [_agg(g) for g in grup]

    def baris(item, target, key, fmt, status_fn):
        vals = []
        for x in ag:
            v = x[key]
            vals.append({"v": fmt(v), "st": status_fn(v, x)})
        return {"item": item, "target": target, "vals": vals}

    out = [
        baris("Kasus tercatat", "—", "total", lambda v: str(v), lambda v, x: 0),
        baris("Open", "0", "open", lambda v: str(v), lambda v, x: 1 if v else 0),
        baris("Close", "—", "close", lambda v: str(v), lambda v, x: 0),
        baris("PICA completion rate", "0,80", "comp",
              lambda v: "—" if v is None else f"{v:.2f}".replace(".", ","),
              lambda v, x: 3 if v is None else (0 if v >= 0.80 else 1)),
        baris("Lewat tenggat", "0", "overdue", lambda v: str(v), lambda v, x: 2 if v else 0),
    ]
    if divisi == "produksi":
        out.insert(1, baris("Downtime (min)", "0", "dt", lambda v: f"{v:.0f}",
                            lambda v, x: 2 if v else 0))
    return out

def tanggal_terpadat(con, plant=None):
    """Tanggal dengan kasus terbanyak — dipakai mode demo agar papan terisi representatif."""
    if mode_demo():
        q = ("SELECT tanggal, COUNT(*) c FROM manual_kasus WHERE terhapus=0 "
             "AND (sumber='demo' OR sumber='manual' OR sumber LIKE 'upload:%')" +
             (" AND plant=?" if plant else "") +
             " GROUP BY tanggal ORDER BY c DESC, tanggal DESC LIMIT 1")
    else:
        q = ("SELECT tanggal, COUNT(*) c FROM kasus WHERE terhapus=0 "
             "AND sumber_id NOT LIKE 'DEMO-%'" +
             (" AND plant=?" if plant else "") +
             " GROUP BY tanggal ORDER BY c DESC, tanggal DESC LIMIT 1")
    try:
        r = con.execute(q, [plant] if plant else []).fetchone()
    except sqlite3.OperationalError:
        return None
    return r["tanggal"] if r else None

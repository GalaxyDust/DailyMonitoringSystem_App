"""API dashboard fullstack DMS.

Semua endpoint di blueprint ini membutuhkan sesi login. Filter plant
ditegakkan di server, bukan hanya di React.
"""
from __future__ import annotations

import csv
import datetime as dt
import io
import json
import secrets

from flask import Blueprint, Response, jsonify, request

import dms_core as core
from auth import (
    PLANTS,
    ROLES_ADMIN,
    current_user,
    demo_aktif,
    plant_diizinkan,
    plants_untuk_user,
    require_auth,
    require_csrf,
    require_roles,
    tulis_audit,
)

try:
    from openpyxl import load_workbook
except ImportError:  # pragma: no cover
    load_workbook = None

import demo_data
import sync_service
import tv_auth
from upload_parser import parse_upload as _parse_upload


def init_dashboard(app) -> None:
    if demo_aktif():
        con = core.connect()
        demo_data.pastikan_hari_ini(con)
        con.close()
    app.register_blueprint(bp)


bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")
STATUS_ABSEN = ("hadir", "sakit", "izin", "alpa", "terlambat", "dinas luar", "belum pasti")


def _tanggal(nilai=None) -> str:
    try:
        return dt.date.fromisoformat(nilai or "").isoformat()
    except ValueError:
        return dt.date.today().isoformat()


def _plant_dari_request(nilai=None):
    user = current_user()
    plant = nilai or request.values.get("plant") or user["plant"]
    if plant not in PLANTS:
        return None, (jsonify({"ok": False, "pesan": "Plant tidak dikenal"}), 400)
    if not plant_diizinkan(plant):
        return None, (jsonify({"ok": False, "pesan": "Tidak boleh mengakses plant ini"}), 403)
    return plant, None


def _filter_dasar():
    plant, error = _plant_dari_request(request.args.get("plant"))
    if error:
        return None, error
    line = request.args.get("line", "*") or "*"
    shift = request.args.get("shift", "*") or "*"
    if shift not in {"*", "1", "2", "3"}:
        return None, (jsonify({"ok": False, "pesan": "Shift tidak valid"}), 400)
    con = core.connect()
    if demo_aktif():
        # Server demo dapat hidup melewati pergantian hari. Lengkapi tanggal
        # berjalan sebelum filter/dashboard membaca data, bukan hanya saat boot.
        demo_data.pastikan_hari_ini(con)
    line_valid = tv_auth.line_valid(con, plant, line)
    con.close()
    if not line_valid:
        return None, (jsonify({"ok": False, "pesan": "Line tidak terdaftar pada plant ini"}), 400)
    return {
        "plant": plant,
        "line": line,
        "tanggal": _tanggal(request.args.get("tanggal")),
        "shift": shift,
    }, None


def _where_kasus(plant, tanggal=None, line="*", divisi=None, shift="*", awal=None, akhir=None):
    q = " WHERE plant=? AND terhapus=0"
    args = [plant]
    if demo_aktif():
        q += " AND 1=0"  # data Excel asli tidak dicampur dengan data dummy
    else:
        q += " AND sumber_id NOT LIKE 'DEMO-%'"
    if tanggal:
        q += " AND tanggal=?"; args.append(tanggal)
    if awal and akhir:
        q += " AND tanggal BETWEEN ? AND ?"; args.extend([awal, akhir])
    if line != "*":
        q += " AND line=?"; args.append(line)
    if divisi:
        q += " AND divisi=?"; args.append(divisi)
    if shift != "*":
        q += " AND shift=?"; args.append(shift)
    return q, args


def _where_manual(plant, tanggal=None, line="*", divisi=None, shift="*", awal=None, akhir=None):
    q = " WHERE plant=? AND terhapus=0"
    args = [plant]
    if demo_aktif():
        # Data dummy dipisahkan dari Excel produksi, tetapi CRUD manual dan
        # upload tetap terlihat supaya prototipe benar-benar dapat dipakai.
        q += " AND (sumber='demo' OR sumber='manual' OR sumber LIKE 'upload:%')"
    else:
        q += " AND sumber<>'demo'"
    if tanggal:
        q += " AND tanggal=?"; args.append(tanggal)
    if awal and akhir:
        q += " AND tanggal BETWEEN ? AND ?"; args.extend([awal, akhir])
    if line != "*":
        q += " AND line=?"; args.append(line)
    if divisi:
        q += " AND divisi=?"; args.append(divisi)
    if shift != "*":
        q += " AND shift=?"; args.append(shift)
    return q, args


def _extras(nilai):
    if isinstance(nilai, dict):
        return nilai
    try:
        return json.loads(nilai or "{}")
    except (TypeError, json.JSONDecodeError):
        return {}


def _ambil_kasus(con, plant, tanggal=None, line="*", divisi=None, shift="*", awal=None, akhir=None):
    q, args = _where_kasus(plant, tanggal, line, divisi, shift, awal, akhir)
    rows = []
    for r in con.execute("SELECT * FROM kasus" + q, args):
        rows.append({
            "id": f"excel:{r['kunci_baris']}", "kunci": r["kunci_baris"], "sumber": "excel",
            # Baris Excel kini boleh dikoreksi dari web. Yang disimpan adalah
            # lapisan override, bukan perubahan pada workbook (R-85).
            "editable": True, "mode": "override", "overridden": False,
            "override_oleh": "", "override_pada": "",
            "plant": r["plant"], "line": r["line"], "divisi": r["divisi"],
            "tanggal": r["tanggal"], "shift": r["shift"], "lbn": r["lbn"],
            "masalah": r["masalah"], "sebab": r["sebab"], "tindakan": r["tindakan"],
            "pic": r["pic"], "due": r["due"], "status": r["status"],
            "progress": r["progress"], "extras": _extras(r["extras"]), "flag": r["flagged"],
        })
    overrides = core.peta_override(con, [r["kunci"] for r in rows])
    for row in rows:
        core.terapkan_override(row, overrides.get(row["kunci"]))
        # Nilai override.extras berbentuk JSON string; UI memakai objek.
        row["extras"] = _extras(row.get("extras"))
    q, args = _where_manual(plant, tanggal, line, divisi, shift, awal, akhir)
    for r in con.execute("SELECT * FROM manual_kasus" + q, args):
        rows.append({
            "id": f"manual:{r['id']}", "kunci": f"manual:{r['id']}", "sumber": r["sumber"],
            "editable": True, "mode": "manual", "overridden": False,
            "override_oleh": "", "override_pada": "",
            "plant": r["plant"], "line": r["line"], "divisi": r["divisi"],
            "tanggal": r["tanggal"], "shift": r["shift"], "lbn": r["lbn"],
            "masalah": r["masalah"], "sebab": r["sebab"], "tindakan": r["tindakan"],
            "pic": r["pic"], "due": r["due"], "status": r["status"],
            "progress": r["progress"], "extras": _extras(r["extras"]), "flag": "",
        })
    rows.sort(key=lambda r: ({"OPEN": 0, "PROGRESS": 1, "CLOSE": 2}.get(r["status"], 3), r["due"] or "9999"))
    return rows


def _ringkas(rows, acuan):
    total = len(rows)
    close = sum(r["status"] == "CLOSE" for r in rows)
    open_ = sum(r["status"] == "OPEN" for r in rows)
    progress = sum(r["status"] == "PROGRESS" for r in rows)
    overdue = sum(bool(r["due"] and r["due"] < acuan and r["status"] != "CLOSE") for r in rows)
    downtime = 0.0
    for r in rows:
        try:
            downtime += float(str(r["extras"].get("dt_min", 0)).replace(",", ".") or 0)
        except (TypeError, ValueError):
            pass
    return {
        "total": total, "open": open_, "progress": progress, "close": close,
        "completion": round(close / total, 4) if total else None,
        "overdue": overdue, "downtime": round(downtime),
    }


def _sumber(con, plant):
    # Satu definisi sumber dengan modul sinkronisasi agar dashboard dan TV
    # tidak pernah memilih kumpulan sumber yang berbeda.
    return sync_service.sumber_plant(con, plant)


def _status_pilar(con, plant, divisi, tanggal, rows):
    sumber = [s for s in _sumber(con, plant) if s["divisi"] == divisi]
    if not sumber:
        return "menunggu_berkas"
    if not any(s["sinkron_terakhir"] for s in sumber):
        return "belum_tersinkron"
    return "tersinkron" if rows else "belum_diisi"


def _shift_sesi(nilai):
    shift = str(nilai or "1")
    return shift if shift in {"1", "2", "3"} else "1"


def _sesi(con, plant, line, tanggal, shift="1"):
    """Satu sesi absensi = plant + line + tanggal + shift.

    Sesi tidak pernah dibuat untuk ``line='*'``: tampilan agregat boleh
    mencakup semua line dalam satu plant, tetapi absensi dan QR harus selalu
    terikat ke satu line nyata.
    """
    if line == "*":
        raise ValueError("Sesi absensi membutuhkan satu line spesifik")
    shift = _shift_sesi(shift)
    mode = "demo" if demo_aktif() else "produksi"
    row = con.execute(
        "SELECT * FROM sesi WHERE plant=? AND line=? AND tanggal=? AND shift=? "
        "AND mode=? ORDER BY dibuka_pada DESC LIMIT 1",
        (plant, line, tanggal, shift, mode),
    ).fetchone()
    if row:
        sesi = dict(row)
        # QR berlaku sepanjang hari tanggal sesi (lihat tv_auth.batas_qr);
        # baris lama yang expiry-nya masih jam shift lama dinormalkan.
        batas = tv_auth.expiry_qr(_tanggal(tanggal), shift)
        if sesi.get("qr_expires_at") != batas:
            con.execute("UPDATE sesi SET qr_expires_at=? WHERE sesi_id=?",
                        (batas, sesi["sesi_id"]))
            con.commit()
            sesi["qr_expires_at"] = batas
        # Halaman absensi menampilkan QR. Sesi lama tanpa kedaluwarsa, sudah
        # dicabut, atau lewat masa berlaku diputar sebelum dipakai kembali.
        if (sesi.get("qr_revoked_at") or not sesi.get("qr_expires_at")
                or sesi["qr_expires_at"] < core.now()) and tv_auth.qr_masih_buka(
                    _tanggal(tanggal), shift):
            con.execute(
                "UPDATE sesi SET token=?, qr_expires_at=?, qr_revoked_at=NULL "
                "WHERE sesi_id=?",
                (secrets.token_urlsafe(16), batas, sesi["sesi_id"]),
            )
            con.commit()
            sesi = dict(con.execute(
                "SELECT * FROM sesi WHERE sesi_id=?", (sesi["sesi_id"],)
            ).fetchone())
        return sesi
    sid = f"{mode[0].upper()}-{plant}-{line}-{tanggal}-{shift}".replace(" ", "")
    con.execute(
        "INSERT OR IGNORE INTO sesi(sesi_id,plant,line,tanggal,shift,status,token,"
        "dibuka_pada,qr_expires_at,mode) VALUES(?,?,?,?,?,'DIBUKA',?,?,?,?)",
        (sid, plant, line, tanggal, shift, secrets.token_urlsafe(16), core.now(),
         tv_auth.expiry_qr(tanggal, shift), mode),
    )
    for nama in core.roster_sesi(con, plant, line):
        con.execute(
            "INSERT OR IGNORE INTO absensi(sesi_id,nama,bagian,status,diubah_pada,perangkat) "
            "VALUES(?,?,?,'belum pasti',?,'auto')",
            (sid, nama, core.bagian_pegawai(con, plant, nama), core.now()),
        )
    con.commit()
    return dict(con.execute("SELECT * FROM sesi WHERE sesi_id=?", (sid,)).fetchone())


def _absensi_semua_line(con, plant, tanggal, shift="1"):
    """Agregat baca tanpa membuat sesi; tidak boleh dipakai untuk mutasi/QR."""
    mode = "demo" if demo_aktif() else "produksi"
    sesi = [dict(r) for r in con.execute(
        "SELECT * FROM sesi WHERE plant=? AND line<>'*' AND tanggal=? AND shift=? "
        "AND mode=? ORDER BY line", (plant, tanggal, shift, mode),
    )]
    hitung = {s: 0 for s in STATUS_ABSEN}
    for row in con.execute(
        "SELECT a.status FROM absensi a JOIN sesi s ON s.sesi_id=a.sesi_id "
        "WHERE s.plant=? AND s.line<>'*' AND s.tanggal=? AND s.shift=? AND s.mode=?",
        (plant, tanggal, shift, mode),
    ):
        if row["status"] in hitung:
            hitung[row["status"]] += 1
    return {
        "sesi": None, "nama": [], "hitung": hitung, "total": sum(hitung.values()),
        "shift": _shift_sesi(shift),
        "dikonfirmasi": bool(sesi) and all(s["dikonfirmasi_pada"] for s in sesi),
        "qr_aktif": False,
    }


def _absensi(con, plant, line, tanggal, shift="1", buat=True):
    """Baca absensi; ``buat=False`` tidak menimbulkan sesi dari halaman baca.

    Halaman absensi memang membuka/menyiapkan sesi. Ringkasan dan daftar lini
    hanya membaca, sehingga tidak diam-diam membuat sesi atau mengisi hadir.
    """
    if line == "*":
        return _absensi_semua_line(con, plant, tanggal, shift)
    mode = "demo" if demo_aktif() else "produksi"
    sesi = _sesi(con, plant, line, tanggal, shift) if buat else con.execute(
        "SELECT * FROM sesi WHERE plant=? AND line=? AND tanggal=? AND shift=? "
        "AND mode=? ORDER BY dibuka_pada DESC LIMIT 1",
        (plant, line, _tanggal(tanggal), _shift_sesi(shift), mode),
    ).fetchone()
    if not sesi:
        return {
            "sesi": None, "nama": [],
            "hitung": {s: 0 for s in STATUS_ABSEN}, "total": 0,
            "master_total": len(core.roster_sesi(con, plant, line)),
            "shift": _shift_sesi(shift), "dikonfirmasi": False, "qr_aktif": False,
        }
    sesi = dict(sesi)
    nama = [dict(r) for r in con.execute(
        "SELECT nama,bagian,status,diubah_pada,perangkat FROM absensi "
        "WHERE sesi_id=? ORDER BY rowid", (sesi["sesi_id"],),
    )]
    hitung = {s: sum(n["status"] == s for n in nama) for s in STATUS_ABSEN}
    return {
        "sesi": sesi, "nama": nama, "hitung": hitung, "total": len(nama),
        "master_total": len(nama), "shift": sesi["shift"],
        "dikonfirmasi": bool(sesi["dikonfirmasi_pada"]),
        "qr_aktif": tv_auth.qr_aktif(sesi),
    }


@bp.get("/ringkasan")
@require_auth
def ringkasan():
    f, error = _filter_dasar()
    if error:
        return error
    con = core.connect()
    rows = _ambil_kasus(con, f["plant"], f["tanggal"], f["line"], shift=f["shift"])
    kpi = _ringkas(rows, f["tanggal"])
    pilar = []
    for key, nama, warna in core.DIVISI:
        pr = [r for r in rows if r["divisi"] == key]
        pilar.append({
            "key": key, "nama": nama, "warna": warna, **_ringkas(pr, f["tanggal"]),
            "status": _status_pilar(con, f["plant"], key, f["tanggal"], pr),
        })
    akhir = dt.date.fromisoformat(f["tanggal"])
    awal = akhir - dt.timedelta(days=6)
    rentang = _ambil_kasus(con, f["plant"], line=f["line"], shift=f["shift"],
                           awal=awal.isoformat(), akhir=akhir.isoformat())
    tren = []
    for i in range(7):
        hari = awal + dt.timedelta(days=i)
        hr = [r for r in rentang if r["tanggal"] == hari.isoformat()]
        tren.append({"tanggal": hari.isoformat(), "label": hari.strftime("%d/%m"),
                     "total": len(hr), "close": sum(r["status"] == "CLOSE" for r in hr)})
    downtime_map = {}
    for r in rows:
        if r["divisi"] != "produksi":
            continue
        try:
            menit = float(str(r["extras"].get("dt_min", 0)).replace(",", ".") or 0)
        except (TypeError, ValueError):
            menit = 0
        downtime_map[r["line"]] = downtime_map.get(r["line"], 0) + menit
    # Tidak ada perbandingan atau agregasi lintas plant dalam respons.
    perbandingan = []
    sinkron = sync_service.status_plant(con, f["plant"])
    absensi = _absensi(con, f["plant"], f["line"], f["tanggal"], f["shift"], buat=False)
    con.close()
    return jsonify({
        "ok": True, "demo": demo_aktif(), "plant": f["plant"], "line": f["line"],
        "tanggal": f["tanggal"], "shift": f["shift"], "plants": plants_untuk_user(),
        "kpi": kpi, "pilar": pilar, "tren": tren,
        "downtime": [{"line": k, "menit": round(v)} for k, v in sorted(downtime_map.items())],
        "perbandingan": perbandingan,
        "absensi": {"hitung": absensi["hitung"], "total": absensi["total"],
                    "master_total": absensi.get("master_total", absensi["total"]),
                    "shift": absensi["shift"],
                    "dikonfirmasi": absensi["dikonfirmasi"]},
        "sinkron": sinkron,
    })


def _kpi_groups(rows, tanggal):
    """Kelompok S1, S2, S3, harian, mingguan, bulanan untuk tanggal acuan."""
    try:
        acuan = dt.date.fromisoformat(tanggal)
    except (TypeError, ValueError):
        return []
    awal_minggu = acuan - dt.timedelta(days=acuan.weekday())
    akhir_minggu = awal_minggu + dt.timedelta(days=6)

    def tanggal_baris(row):
        try:
            return dt.date.fromisoformat(row["tanggal"])
        except (TypeError, ValueError):
            return None

    hari = [r for r in rows if r["tanggal"] == tanggal]
    minggu = [r for r in rows if (d := tanggal_baris(r)) and awal_minggu <= d <= akhir_minggu]
    bulan = [r for r in rows if (r["tanggal"] or "").startswith(tanggal[:7])]
    return [[r for r in hari if r["shift"] == shift] for shift in ("1", "2", "3")] + [
        hari, minggu, bulan,
    ]


def _kpi_grid(rows, tanggal, divisi, proses=None):
    """Grid KPI ala papan DMS: Target | S1 | S2 | S3 | Harian | Minggu | Bulan.

    Target baris proses (yield, OEE, man power) dibaca dari blok KPI workbook
    melalui ``kpi_proses``. Realisasi proses adalah satu snapshot terakhir
    dari workbook (bukan histori per periode), jadi ia tampil di kolom
    Harian dengan status terhadap target bila arah "baik" labelnya diketahui;
    label tanpa arah memakai status 4 (snapshot). Nilai periode lain yang
    tidak tersedia tetap "—". PICA dan downtime dihitung dari log kasus.
    """
    grup = _kpi_groups(rows, tanggal)
    if not grup:
        return []
    agregat = [_ringkas(grup_rows, tanggal) for grup_rows in grup]

    def baris(item, target, key, fmt, status_fn):
        vals = []
        for a in agregat:
            if not a["total"]:
                vals.append({"v": "—", "st": 3})
            else:
                vals.append({"v": fmt(a[key]), "st": status_fn(a[key], a)})
        return {"item": item, "target": target, "vals": vals}

    peta_proses = {p["label"]: p for p in (proses or [])}

    def fmt_proses(nilai, satuan):
        if satuan == "persen":
            pct = nilai * 100 if abs(nilai) <= 1.5 else nilai
            return f"{pct:.1f}".replace(".", ",") + "%"
        return f"{nilai:g}".replace(".", ",")

    def target_proses(label, cadangan="—"):
        p = peta_proses.get(label)
        if not p or p.get("target") is None:
            return cadangan
        return fmt_proses(p["target"], p.get("satuan"))

    # Arah "baik" per label proses dari definisi KPI_PROSES workbook.
    ARAH_PROSES = {
        "Yield RM": "naik", "Yield PM": "naik", "OEE": "naik", "FTR": "naik",
        "OFRO": "turun", "Defect Filling": "turun", "Defect DE": "turun",
    }

    def proses_baris(item, target, label=None):
        vals = [{"v": "—", "st": 3} for _ in agregat]
        p = peta_proses.get(label or item)
        if p and p.get("real") is not None:
            real, tgt = p["real"], p.get("target")
            arah = ARAH_PROSES.get(label or item)
            if arah and tgt is not None:
                sesuai = real >= tgt if arah == "naik" else real <= tgt
                st = 0 if sesuai else 1
            else:
                st = 4  # snapshot workbook; arah target tidak ditentukan
            vals[3] = {"v": fmt_proses(real, p.get("satuan")), "st": st}
        return {"item": item, "target": target, "vals": vals}

    pica_nama = {
        "she": "PICA Safety – completion",
        "quality": "PICA Quality – completion",
        "produksi": "PICA Prod – completion",
        "delivery": "PICA Delivery – completion",
        "teknik": "PICA Teknik – completion",
    }
    pica = baris(
        pica_nama.get(divisi, "PICA completion rate"), "0,80", "completion",
        lambda v: "—" if v is None else f"{v:.2f}".replace(".", ","),
        lambda v, a: 3 if v is None else (0 if v >= 0.80 else 1),
    )

    if divisi == "she":
        return [
            proses_baris("KAK (kecelakaan kerja)", "Zero"),
            pica,
            proses_baris("KPI SHE INDEX", "—"),
        ]
    if divisi == "quality":
        return [
            proses_baris("Defect internal (packing)", target_proses("Defect Filling"), "Defect Filling"),
            proses_baris("Defect DE", target_proses("Defect DE"), "Defect DE"),
            pica,
            proses_baris("FTR %", target_proses("FTR"), "FTR"),
            proses_baris("KPI PQI INDEX", "—"),
        ]
    if divisi == "produksi":
        downtime = {
            "item": "Downtime (min)",
            "target": "0",
            "vals": [
                ({"v": "—", "st": 3} if not a["total"] else
                 {"v": str(a["downtime"]), "st": 2 if a["downtime"] else 0})
                for a in agregat
            ],
        }
        return [
            proses_baris("Yield RM E2E %", target_proses("Yield RM"), "Yield RM"),
            proses_baris("Yield PM %", target_proses("Yield PM"), "Yield PM"),
            proses_baris("OFR0 (AVG ≤ 10%)", target_proses("OFRO"), "OFRO"),
            proses_baris("OEE %", target_proses("OEE"), "OEE"),
            proses_baris("Man Power Standart", target_proses("Man Power"), "Man Power"),
            pica,
            downtime,
        ]
    return [pica]


@bp.get("/master-line")
@require_auth
def master_line():
    """Daftar line aktif dari master, tanpa membuat sesi/absensi."""
    plant, error = _plant_dari_request(request.args.get("plant"))
    if error:
        return error
    con = core.connect()
    lines = [r["nama"] for r in con.execute(
        "SELECT nama FROM lini WHERE plant=? AND aktif=1 ORDER BY urutan, nama", (plant,)
    )]
    con.close()
    return jsonify({"ok": True, "plant": plant, "lines": lines})


@bp.get("/tanggal-tersedia")
@require_auth
def tanggal_tersedia():
    """Tanggal berisi data untuk date picker; tidak membuat sesi/absensi."""
    plant, error = _plant_dari_request(request.args.get("plant"))
    if error:
        return error
    line = request.args.get("line", "*") or "*"
    con = core.connect()
    if not tv_auth.line_valid(con, plant, line):
        con.close()
        return jsonify({"ok": False, "pesan": "Line tidak terdaftar pada plant ini"}), 400
    tanggal = core.tanggal_tersedia(con, plant, line)
    con.close()
    return jsonify({"ok": True, "plant": plant, "line": line,
                    "terakhir": tanggal[0] if tanggal else None,
                    "tanggal": tanggal})


@bp.get("/lini")
@require_auth
def lini():
    """Ringkasan setiap lini pada plant sesi; tidak pernah lintas plant."""
    f, error = _filter_dasar()
    if error:
        return error
    con = core.connect()
    # Master line adalah sumber daftar lini. Lini tanpa kasus tetap tampil;
    # baris dengan line di luar master tidak diam-diam menjadi master baru.
    lines = sorted(
        {r["nama"] for r in con.execute(
            "SELECT nama FROM lini WHERE plant=? AND aktif=1", (f["plant"],),
        )},
        key=lambda nama: (int("".join(c for c in nama if c.isdigit()) or 0), nama),
    )
    sumber = _sumber(con, f["plant"])
    hasil = []
    for line in lines:
        rows_line = _ambil_kasus(con, f["plant"], f["tanggal"], line, shift=f["shift"])
        kpi = _ringkas(rows_line, f["tanggal"])
        absensi = _absensi(con, f["plant"], line, f["tanggal"], f["shift"], buat=False)
        pilar = []
        for key, nama, warna in core.DIVISI:
            pilar.append({
                "key": key,
                "nama": nama,
                "warna": warna,
                "total": sum(r["divisi"] == key for r in rows_line),
            })
        sumber_line = [s for s in sumber if s["line"] in ("*", line)]
        if not sumber_line:
            status_line = "menunggu_berkas"
        elif not any(s["sinkron_terakhir"] for s in sumber_line):
            status_line = "belum_tersinkron"
        else:
            status_line = "tersinkron" if rows_line else "belum_diisi"
        hasil.append({
            "line": line,
            "status": status_line,
            "kpi": kpi,
            "pilar": pilar,
            "absensi": {
                "hitung": absensi["hitung"],
                "total": absensi["total"],
                "master_total": absensi.get("master_total", absensi["total"]),
                "shift": absensi["shift"],
                "dikonfirmasi": absensi["dikonfirmasi"],
            },
            "sinkron_terakhir": max(
                [s["sinkron_terakhir"] or "" for s in sumber_line], default=""
            ),
        })
    con.close()
    return jsonify({
        "ok": True,
        "demo": demo_aktif(),
        "plant": f["plant"],
        "tanggal": f["tanggal"],
        "shift": f["shift"],
        "lines": hasil,
    })


@bp.get("/kpi")
@require_auth
def kpi():
    """KPI per pilar dengan periode S1/S2/S3/Harian/Minggu/Bulan."""
    f, error = _filter_dasar()
    if error:
        return error
    con = core.connect()
    # Grid hanya butuh hari/minggu/bulan dari tanggal acuan; batasi bacaan
    # ke rentang itu agar halaman tidak memindai seluruh histori kasus.
    acuan = dt.date.fromisoformat(f["tanggal"])
    awal_bulan = acuan.replace(day=1)
    akhir_bulan = (awal_bulan + dt.timedelta(days=32)).replace(day=1) - dt.timedelta(days=1)
    awal_minggu = acuan - dt.timedelta(days=acuan.weekday())
    akhir_minggu = awal_minggu + dt.timedelta(days=6)
    awal_rentang = min(awal_bulan, awal_minggu).isoformat()
    akhir_rentang = max(akhir_bulan, akhir_minggu).isoformat()
    hasil = []
    for key, nama, warna in core.DIVISI:
        rows = _ambil_kasus(con, f["plant"], line=f["line"], divisi=key, shift="*",
                            awal=awal_rentang, akhir=akhir_rentang)
        proses = core.ambil_kpi_proses(con, f["plant"], key)
        grid = _kpi_grid(rows, f["tanggal"], key, proses=proses)
        rows_tanggal = [r for r in rows if r["tanggal"] == f["tanggal"]]
        hasil.append({
            "key": key,
            "nama": nama,
            "warna": warna,
            "status": _status_pilar(con, f["plant"], key, f["tanggal"], rows_tanggal),
            "jumlah": len(rows_tanggal),
            "kpi": grid,
            "proses": proses,
        })
    con.close()
    return jsonify({
        "ok": True,
        "demo": demo_aktif(),
        "plant": f["plant"],
        "line": f["line"],
        "tanggal": f["tanggal"],
        "pilar": hasil,
    })


@bp.get("/kasus")
@require_auth
def daftar_kasus():
    f, error = _filter_dasar()
    if error:
        return error
    divisi = request.args.get("divisi", "")
    status = request.args.get("status", "")
    cari = request.args.get("q", "").strip().lower()
    page = max(1, request.args.get("page", 1, type=int))
    per_page = min(100, max(10, request.args.get("per_page", 25, type=int)))
    con = core.connect()
    rows = _ambil_kasus(con, f["plant"], f["tanggal"], f["line"],
                        divisi or None, f["shift"])
    con.close()
    if status:
        rows = [r for r in rows if r["status"] == status]
    if cari:
        rows = [r for r in rows if cari in " ".join(str(r.get(k, "")) for k in
                ("masalah", "sebab", "tindakan", "pic", "lbn", "line")).lower()]
    total = len(rows)
    mulai = (page - 1) * per_page
    return jsonify({
        "ok": True, "demo": demo_aktif(), "rows": rows[mulai:mulai + per_page],
        "total": total, "page": page, "per_page": per_page,
        "pages": max(1, (total + per_page - 1) // per_page),
    })


def _validasi_kasus(data):
    plant, error = _plant_dari_request(data.get("plant"))
    if error:
        return None, error
    divisi = data.get("divisi")
    if divisi not in core.DIVISI_KEYS:
        return None, (jsonify({"ok": False, "pesan": "Divisi tidak valid"}), 400)
    tanggal_mentah = core.norm_text(data.get("tanggal")) or dt.date.today().isoformat()
    try:
        tanggal = dt.date.fromisoformat(tanggal_mentah).isoformat()
    except ValueError:
        return None, (jsonify({
            "ok": False, "pesan": "Tanggal tidak valid; gunakan format YYYY-MM-DD",
        }), 400)
    masalah = core.norm_text(data.get("masalah"))
    if not masalah:
        return None, (jsonify({"ok": False, "pesan": "Problem wajib diisi"}), 400)
    line = core.norm_line(data.get("line") or "-")
    if line == "*":
        return None, (jsonify({
            "ok": False, "pesan": "Kasus manual harus memilih satu line",
        }), 400)
    shift = core.norm_shift(data.get("shift") or "1")
    if shift not in {"1", "2", "3"}:
        return None, (jsonify({"ok": False, "pesan": "Shift harus 1, 2, atau 3"}), 400)
    due_mentah = core.norm_text(data.get("due"))
    due = core.parse_date(due_mentah) if due_mentah else ""
    if due_mentah and not due:
        return None, (jsonify({"ok": False, "pesan": "Due date tidak valid"}), 400)
    return {
        "plant": plant, "divisi": divisi, "tanggal": tanggal, "masalah": masalah,
        "line": line,
        "shift": shift,
        "lbn": core.norm_text(data.get("lbn")) or "-",
        "sebab": core.norm_text(data.get("sebab")),
        "tindakan": core.norm_text(data.get("tindakan")),
        "pic": core.norm_text(data.get("pic")) or "-",
        "due": due,
        "status": core.norm_status(data.get("status")),
        "progress": core.norm_text(data.get("progress")),
        "extras": json.dumps({
            "kategori": core.norm_text(data.get("kategori")),
            "prioritas": core.norm_text(data.get("prioritas")),
            "dt_min": core.norm_text(data.get("dt_min")),
        }),
    }, None


@bp.post("/kasus")
@require_auth
@require_csrf
def tambah_kasus():
    data = request.get_json(silent=True) or {}
    nilai, error = _validasi_kasus(data)
    if error:
        return error
    con = core.connect()
    if not tv_auth.line_valid(con, nilai["plant"], nilai["line"]):
        con.close()
        return jsonify({"ok": False, "pesan": "Line tidak terdaftar pada plant ini"}), 400
    cur = con.execute(
        "INSERT INTO manual_kasus(plant,line,divisi,tanggal,shift,lbn,masalah,sebab,tindakan,"
        "pic,due,status,progress,extras,sumber,dibuat_oleh,diubah_pada) "
        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'manual',?,?)",
        (*[nilai[k] for k in ("plant", "line", "divisi", "tanggal", "shift", "lbn", "masalah",
                              "sebab", "tindakan", "pic", "due", "status", "progress", "extras")],
         current_user()["label"], core.now()),
    )
    tulis_audit(con, current_user()["label"], "tambah_kasus_manual",
                {"id": cur.lastrowid, "masalah": nilai["masalah"]}, nilai["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True, "id": cur.lastrowid}), 201


def _manual_milik_user(con, kasus_id):
    row = con.execute("SELECT * FROM manual_kasus WHERE id=? AND terhapus=0", (kasus_id,)).fetchone()
    if not row:
        return None, (jsonify({"ok": False, "pesan": "Data manual tidak ditemukan"}), 404)
    if not plant_diizinkan(row["plant"]):
        return None, (jsonify({"ok": False, "pesan": "Tidak boleh mengubah data plant ini"}), 403)
    return row, None


@bp.put("/kasus/<int:kasus_id>")
@require_auth
@require_csrf
def ubah_kasus(kasus_id):
    con = core.connect()
    row, error = _manual_milik_user(con, kasus_id)
    if error:
        con.close()
        return error
    nilai, error = _validasi_kasus({**dict(row), **(request.get_json(silent=True) or {})})
    if error:
        con.close()
        return error
    if not tv_auth.line_valid(con, nilai["plant"], nilai["line"]):
        con.close()
        return jsonify({"ok": False, "pesan": "Line tidak terdaftar pada plant ini"}), 400
    con.execute(
        "UPDATE manual_kasus SET line=?,divisi=?,tanggal=?,shift=?,lbn=?,masalah=?,sebab=?,"
        "tindakan=?,pic=?,due=?,status=?,progress=?,extras=?,diubah_pada=? WHERE id=?",
        (*[nilai[k] for k in ("line", "divisi", "tanggal", "shift", "lbn", "masalah", "sebab",
                              "tindakan", "pic", "due", "status", "progress", "extras")],
         core.now(), kasus_id),
    )
    tulis_audit(con, current_user()["label"], "ubah_kasus_manual", {"id": kasus_id}, row["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True})


@bp.delete("/kasus/<int:kasus_id>")
@require_auth
@require_csrf
def hapus_kasus(kasus_id):
    con = core.connect()
    row, error = _manual_milik_user(con, kasus_id)
    if error:
        con.close()
        return error
    con.execute("UPDATE manual_kasus SET terhapus=1,diubah_pada=? WHERE id=?", (core.now(), kasus_id))
    tulis_audit(con, current_user()["label"], "hapus_kasus_manual", {"id": kasus_id}, row["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True})


def _kasus_excel(con, kunci):
    row = con.execute(
        "SELECT * FROM kasus WHERE kunci_baris=? AND terhapus=0", (kunci,)
    ).fetchone()
    if not row:
        return None, (jsonify({"ok": False, "pesan": "Baris Excel tidak ditemukan"}), 404)
    if not plant_diizinkan(row["plant"]):
        return None, (jsonify({"ok": False, "pesan": "Tidak boleh mengubah data plant ini"}), 403)
    return row, None


def _nilai_override(row, data):
    """Validasi koreksi web; identitas baris tetap mengikuti Excel.

    Tanggal/pilar/line/shift sengaja tidak ikut diubah agar kunci baris tetap
    stabil dan koreksi tidak berpindah ke baris lain.
    """
    masalah = core.norm_text(data.get("masalah", row["masalah"]))
    if not masalah:
        return None, (jsonify({"ok": False, "pesan": "Problem wajib diisi"}), 400)
    due_mentah = core.norm_text(data.get("due", row["due"]))
    due = core.parse_date(due_mentah) if due_mentah else ""
    if due_mentah and not due:
        return None, (jsonify({"ok": False, "pesan": "Due date tidak valid"}), 400)
    extras = _extras(row["extras"])
    for key in ("kategori", "prioritas", "dt_min"):
        if key in data:
            extras[key] = core.norm_text(data.get(key))
    return {
        "masalah": masalah,
        "lbn": core.norm_text(data.get("lbn", row["lbn"])) or "-",
        "sebab": core.norm_text(data.get("sebab", row["sebab"])),
        "tindakan": core.norm_text(data.get("tindakan", row["tindakan"])),
        "pic": core.norm_text(data.get("pic", row["pic"])) or "-",
        "due": due,
        "status": core.norm_status(data.get("status", row["status"])),
        "progress": core.norm_text(data.get("progress", row["progress"])),
        "extras": json.dumps(extras),
    }, None


def _simpan_override(con, kunci, plant, nilai, label):
    con.execute(
        "INSERT INTO kasus_override(kunci_baris,plant,masalah,lbn,sebab,tindakan,pic,due,"
        "status,progress,extras,diubah_oleh,diubah_pada) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) "
        "ON CONFLICT(kunci_baris) DO UPDATE SET plant=excluded.plant,masalah=excluded.masalah,"
        "lbn=excluded.lbn,sebab=excluded.sebab,tindakan=excluded.tindakan,pic=excluded.pic,"
        "due=excluded.due,status=excluded.status,progress=excluded.progress,extras=excluded.extras,"
        "diubah_oleh=excluded.diubah_oleh,diubah_pada=excluded.diubah_pada",
        (kunci, plant, nilai["masalah"], nilai["lbn"], nilai["sebab"], nilai["tindakan"],
         nilai["pic"], nilai["due"], nilai["status"], nilai["progress"], nilai["extras"],
         label, core.now()),
    )


@bp.put("/kasus/excel/<path:kunci>")
@require_auth
@require_csrf
def ubah_kasus_excel(kunci):
    """Koreksi baris Excel dari web tanpa menulis balik ke workbook."""
    data = request.get_json(silent=True) or {}
    con = core.connect()
    row, error = _kasus_excel(con, kunci)
    if error:
        con.close()
        return error
    nilai, error = _nilai_override(row, data)
    if error:
        con.close()
        return error
    _simpan_override(con, kunci, row["plant"], nilai, current_user()["label"])
    tulis_audit(con, current_user()["label"], "ubah_kasus_excel",
                {"kunci": kunci, "masalah": nilai["masalah"]}, row["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True, "overridden": True})


@bp.delete("/kasus/excel/<path:kunci>")
@require_auth
@require_csrf
def reset_kasus_excel(kunci):
    """Kembalikan baris Excel ke nilai workbook aslinya."""
    con = core.connect()
    row, error = _kasus_excel(con, kunci)
    if error:
        con.close()
        return error
    con.execute("DELETE FROM kasus_override WHERE kunci_baris=?", (kunci,))
    tulis_audit(con, current_user()["label"], "reset_kasus_excel",
                {"kunci": kunci}, row["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True, "reset": True})


@bp.post("/kasus/status")
@require_auth
@require_csrf
def ubah_status_kasus():
    """Ubah status cepat dari tabel untuk baris manual maupun Excel."""
    data = request.get_json(silent=True) or {}
    ident = core.norm_text(data.get("id"))
    status = core.norm_text(data.get("status")).upper()
    if status not in {"OPEN", "PROGRESS", "CLOSE"}:
        return jsonify({"ok": False, "pesan": "Status tidak valid"}), 400
    con = core.connect()
    if ident.startswith("manual:"):
        try:
            kasus_id = int(ident.split(":", 1)[1])
        except ValueError:
            con.close()
            return jsonify({"ok": False, "pesan": "ID kasus tidak valid"}), 400
        row, error = _manual_milik_user(con, kasus_id)
        if error:
            con.close()
            return error
        con.execute("UPDATE manual_kasus SET status=?,diubah_pada=? WHERE id=?",
                    (status, core.now(), kasus_id))
        tulis_audit(con, current_user()["label"], "ubah_status_kasus_manual",
                    {"id": kasus_id, "status": status}, row["plant"])
        con.commit()
        con.close()
        return jsonify({"ok": True, "overridden": False})
    if ident.startswith("excel:"):
        kunci = ident.split(":", 1)[1]
        row, error = _kasus_excel(con, kunci)
        if error:
            con.close()
            return error
        lama = con.execute(
            "SELECT * FROM kasus_override WHERE kunci_baris=?", (kunci,)
        ).fetchone()
        nilai, error = _nilai_override(lama or row, {"status": status})
        if error:
            con.close()
            return error
        _simpan_override(con, kunci, row["plant"], nilai, current_user()["label"])
        tulis_audit(con, current_user()["label"], "ubah_status_kasus_excel",
                    {"kunci": kunci, "status": status}, row["plant"])
        con.commit()
        con.close()
        return jsonify({"ok": True, "overridden": True})
    con.close()
    return jsonify({"ok": False, "pesan": "ID kasus tidak valid"}), 400


def _bersihkan_batch_preview(con):
    """Batch pratinjau >24 jam yang tak pernah di-commit dibuang dari riwayat."""
    batas = (dt.datetime.now() - dt.timedelta(hours=24)).strftime("%Y-%m-%d %H:%M:%S")
    con.execute(
        "DELETE FROM upload_batch WHERE status='preview' AND dibuat_pada<?", (batas,)
    )


@bp.post("/upload/preview")
@require_auth
@require_csrf
def upload_preview():
    plant, error = _plant_dari_request(request.form.get("plant"))
    if error:
        return error
    divisi = request.form.get("divisi", "")
    if divisi not in core.DIVISI_KEYS:
        return jsonify({"ok": False, "pesan": "Divisi tidak valid"}), 400
    file = request.files.get("file")
    if not file:
        return jsonify({"ok": False, "pesan": "File belum dipilih"}), 400
    try:
        rows, errors = _parse_upload(file, divisi)
    except ValueError as exc:
        return jsonify({"ok": False, "pesan": str(exc)}), 400
    if len(rows) + len(errors) > 1000:
        return jsonify({
            "ok": False,
            "pesan": "Maksimal 1.000 baris per file, tidak termasuk header",
        }), 400
    con = core.connect()
    _bersihkan_batch_preview(con)
    valid = []
    for row in rows:
        if row["line"] == "*" or not tv_auth.line_valid(con, plant, row["line"]):
            errors.append({
                "baris": row.get("baris") or "—",
                "alasan": f"Line {row['line']} tidak terdaftar pada plant {plant}",
            })
            continue
        valid.append(row)
    # Dedup persis: baris yang isinya sama dengan data tersimpan (mis. file
    # yang sama diunggah ulang) atau dengan baris lain di file yang sama
    # ditolak, supaya upload cadangan tidak menggandakan data.
    kunci_kolom = ("divisi", "tanggal", "shift", "line", "lbn", "masalah",
                   "sebab", "tindakan", "pic", "due", "status", "progress")
    sudah_ada = {
        tuple(str(r[k] or "") for k in kunci_kolom)
        for r in con.execute(
            "SELECT divisi,tanggal,shift,line,lbn,masalah,sebab,tindakan,pic,due,status,progress "
            "FROM manual_kasus WHERE plant=? AND terhapus=0", (plant,),
        )
    }
    unik = []
    for row in valid:
        kunci = (divisi,) + tuple(str(row[k] or "") for k in kunci_kolom[1:])
        if kunci in sudah_ada:
            errors.append({
                "baris": row.get("baris") or "—",
                "alasan": "Duplikat persis dengan data yang sudah ada",
            })
            continue
        sudah_ada.add(kunci)
        unik.append(row)
    valid = unik
    errors.sort(key=lambda e: int(e["baris"]) if str(e.get("baris", "")).isdigit() else 10 ** 9)
    for row in valid:
        row.pop("baris", None)
    cur = con.execute(
        "INSERT INTO upload_batch(plant,divisi,nama_file,status,total,valid,invalid,"
        "dibuat_oleh,dibuat_pada,rinci) VALUES(?,?,?,'preview',?,?,?,?,?,?)",
        (plant, divisi, file.filename, len(valid) + len(errors), len(valid), len(errors),
         current_user()["label"], core.now(), json.dumps({"rows": valid, "errors": errors}, ensure_ascii=False)),
    )
    con.commit()
    batch_id = cur.lastrowid
    con.close()
    return jsonify({
        "ok": True, "batch_id": batch_id, "total": len(valid) + len(errors),
        "valid": len(valid), "invalid": len(errors),
        "preview": valid[:20], "preview_ditampilkan": min(20, len(valid)),
        "errors": errors[:100], "errors_ditampilkan": min(100, len(errors)),
    })


@bp.post("/upload/<int:batch_id>/commit")
@require_auth
@require_csrf
def upload_commit(batch_id):
    con = core.connect()
    batch = con.execute("SELECT * FROM upload_batch WHERE id=?", (batch_id,)).fetchone()
    if not batch or not plant_diizinkan(batch["plant"]):
        con.close()
        return jsonify({"ok": False, "pesan": "Batch tidak ditemukan"}), 404
    if batch["status"] != "preview":
        con.close()
        return jsonify({"ok": False, "pesan": "Batch sudah diproses"}), 409
    data = json.loads(batch["rinci"] or "{}")
    rows = data.get("rows", [])
    if not rows or batch["valid"] <= 0:
        con.close()
        return jsonify({"ok": False, "pesan": "Tidak ada baris valid untuk disimpan"}), 400
    if any(row.get("line") == "*" or not tv_auth.line_valid(con, batch["plant"], row.get("line"))
           for row in rows):
        con.close()
        return jsonify({
            "ok": False,
            "pesan": "Batch memuat line di luar master plant; buat pratinjau ulang",
        }), 400
    for row in rows:
        con.execute(
            "INSERT INTO manual_kasus(plant,line,divisi,tanggal,shift,lbn,masalah,sebab,tindakan,"
            "pic,due,status,progress,extras,sumber,dibuat_oleh,diubah_pada) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (batch["plant"], row["line"], batch["divisi"], row["tanggal"], row["shift"],
             row["lbn"], row["masalah"], row["sebab"], row["tindakan"], row["pic"], row["due"],
             row["status"], row["progress"], "{}", f"upload:{batch_id}",
             current_user()["label"], core.now()),
        )
    con.execute("UPDATE upload_batch SET status='committed' WHERE id=?", (batch_id,))
    tulis_audit(con, current_user()["label"], "commit_upload",
                {"batch": batch_id, "valid": batch["valid"], "file": batch["nama_file"]}, batch["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True, "jumlah": batch["valid"]})


@bp.post("/upload/<int:batch_id>/rollback")
@require_roles(*ROLES_ADMIN)
@require_csrf
def upload_rollback(batch_id):
    con = core.connect()
    batch = con.execute("SELECT * FROM upload_batch WHERE id=?", (batch_id,)).fetchone()
    if not batch or not plant_diizinkan(batch["plant"]):
        con.close()
        return jsonify({"ok": False, "pesan": "Batch tidak ditemukan"}), 404
    if batch["status"] != "committed":
        con.close()
        return jsonify({
            "ok": False, "pesan": "Hanya batch tersimpan yang dapat dibatalkan",
        }), 409
    con.execute("UPDATE manual_kasus SET terhapus=1,diubah_pada=? WHERE sumber=?",
                (core.now(), f"upload:{batch_id}"))
    con.execute("UPDATE upload_batch SET status='rolled_back' WHERE id=?", (batch_id,))
    tulis_audit(con, current_user()["label"], "rollback_upload", {"batch": batch_id}, batch["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True})


@bp.get("/upload")
@require_auth
def upload_list():
    plant, error = _plant_dari_request(request.args.get("plant"))
    if error:
        return error
    con = core.connect()
    _bersihkan_batch_preview(con)
    con.commit()
    rows = [dict(r) for r in con.execute(
        "SELECT id,plant,divisi,nama_file,status,total,valid,invalid,dibuat_oleh,dibuat_pada "
        "FROM upload_batch WHERE plant=? ORDER BY id DESC LIMIT 30", (plant,)
    )]
    con.close()
    return jsonify({"ok": True, "rows": rows})


@bp.get("/sumber")
@require_auth
def sumber():
    plant, error = _plant_dari_request(request.args.get("plant"))
    if error:
        return error
    con = core.connect()
    rows = _sumber(con, plant)
    ids = [r["sumber_id"] for r in rows]
    log, karantina = [], []
    if ids:
        mark = ",".join("?" * len(ids))
        log = [dict(r) for r in con.execute(
            f"SELECT * FROM ingest_log WHERE sumber_id IN ({mark}) ORDER BY id DESC LIMIT 20", ids
        )]
        karantina = [dict(r) for r in con.execute(
            f"SELECT * FROM karantina WHERE sumber_id IN ({mark}) ORDER BY id DESC LIMIT 20", ids
        )]
    ringkas = sync_service.status_plant(con, plant)
    con.close()
    return jsonify({
        "ok": True, "demo": demo_aktif(), "plant": plant, "sumber": rows,
        "log": log, "karantina": karantina, "ringkas": ringkas,
        "pengawas": sync_service.status_pengawas(),
    })


@bp.get("/status")
@require_auth
def status():
    """Status sinkronisasi ringan untuk chip topbar dan polling 20 dtk."""
    plant, error = _plant_dari_request(request.args.get("plant"))
    if error:
        return error
    con = core.connect()
    if demo_aktif():
        demo_data.pastikan_hari_ini(con)
    data = sync_service.status_plant(con, plant)
    con.close()
    return jsonify({"ok": True, "demo": demo_aktif(), "plant": plant, **data})


@bp.post("/sync")
@require_roles(*ROLES_ADMIN)
@require_csrf
def sync():
    """Sinkronkan plant dari dashboard; jalur dan hasilnya sama dengan TV."""
    data = request.get_json(silent=True) or {}
    plant, error = _plant_dari_request(data.get("plant"))
    if error:
        return error
    con = core.connect()
    try:
        hasil = sync_service.sync_plant(con, plant, data.get("sumber_id") or None)
    except KeyError as exc:
        con.close()
        return jsonify({"ok": False, "pesan": str(exc)}), 404
    tulis_audit(
        con, current_user()["label"], "sinkronisasi",
        {"jumlah": hasil["ringkas"]["jumlah"], "berhasil": hasil["ringkas"]["berhasil"],
         "gagal": hasil["ringkas"]["gagal"], "sumber_id": data.get("sumber_id") or "*"},
        plant,
    )
    con.commit()
    con.close()
    return jsonify({"ok": True, "demo": demo_aktif(), "plant": plant, **hasil})


@bp.get("/absensi")
@require_auth
def absensi():
    plant, error = _plant_dari_request(request.args.get("plant"))
    if error:
        return error
    line = request.args.get("line", "*")
    tanggal = _tanggal(request.args.get("tanggal"))
    shift = _shift_sesi(request.args.get("shift"))
    con = core.connect()
    if not tv_auth.line_valid(con, plant, line):
        con.close()
        return jsonify({"ok": False, "pesan": "Line tidak terdaftar pada plant ini"}), 400
    if line == "*":
        # Ringkasan agregat boleh, tetapi tidak membuat sesi/QR "semua line".
        lines = [r["nama"] for r in con.execute(
            "SELECT nama FROM lini WHERE plant=? AND aktif=1 ORDER BY urutan, nama",
            (plant,),
        )]
        con.close()
        return jsonify({
            "ok": True, "demo": demo_aktif(), "butuh_line": True,
            "plant": plant, "line": line, "tanggal": tanggal, "shift": shift,
            "line_tersedia": lines, "sesi": None, "nama": [],
            "hitung": {s: 0 for s in STATUS_ABSEN}, "total": 0,
            "dikonfirmasi": False,
        })
    data = _absensi(con, plant, line, tanggal, shift, buat=True)
    con.close()
    return jsonify({"ok": True, "demo": demo_aktif(), "butuh_line": False, **data})


@bp.post("/absensi/status")
@require_auth
@require_csrf
def absensi_status():
    data = request.get_json(silent=True) or {}
    plant, error = _plant_dari_request(data.get("plant"))
    if error:
        return error
    line = data.get("line", "*")
    tanggal = _tanggal(data.get("tanggal"))
    shift = _shift_sesi(data.get("shift"))
    status = data.get("status")
    nama = core.norm_nama(data.get("nama"))
    if status not in STATUS_ABSEN or not nama:
        return jsonify({"ok": False, "pesan": "Nama atau status tidak valid"}), 400
    con = core.connect()
    if line == "*" or not tv_auth.line_valid(con, plant, line):
        con.close()
        return jsonify({
            "ok": False,
            "pesan": "Absensi harus memilih satu line terdaftar, bukan semua line",
        }), 400
    sesi = _sesi(con, plant, line, tanggal, shift)
    if sesi["dikonfirmasi_pada"]:
        con.close()
        return jsonify({"ok": False, "pesan": "Absensi sudah dikonfirmasi; buka ulang sesi"}), 409
    cur = con.execute(
        "UPDATE absensi SET nama=?,status=?,diubah_pada=?,perangkat=? "
        "WHERE sesi_id=? AND UPPER(nama)=?",
        (nama, status, core.now(), current_user()["label"], sesi["sesi_id"], nama),
    )
    if not cur.rowcount:
        con.close()
        return jsonify({"ok": False, "pesan": "Nama tidak terdaftar pada sesi ini"}), 404
    tulis_audit(con, current_user()["label"], "absensi", {"nama": nama, "status": status}, plant)
    con.commit()
    con.close()
    return jsonify({"ok": True})


@bp.post("/absensi/konfirmasi")
@require_auth
@require_csrf
def absensi_konfirmasi():
    data = request.get_json(silent=True) or {}
    plant, error = _plant_dari_request(data.get("plant"))
    if error:
        return error
    line = data.get("line", "*")
    tanggal = _tanggal(data.get("tanggal"))
    shift = _shift_sesi(data.get("shift"))
    con = core.connect()
    if line == "*" or not tv_auth.line_valid(con, plant, line):
        con.close()
        return jsonify({
            "ok": False,
            "pesan": "Konfirmasi harus memilih satu line terdaftar, bukan semua line",
        }), 400
    sesi = _sesi(con, plant, line, tanggal, shift)
    if sesi["dikonfirmasi_pada"]:
        con.close()
        return jsonify({"ok": False, "pesan": "Sesi sudah dikonfirmasi"}), 409
    con.execute("UPDATE sesi SET status='DIKONFIRMASI',dikonfirmasi_pada=? WHERE sesi_id=?",
                (core.now(), sesi["sesi_id"]))
    con.execute("UPDATE absensi SET status='hadir' WHERE sesi_id=? AND status='belum pasti'",
                (sesi["sesi_id"],))
    tulis_audit(con, current_user()["label"], "konfirmasi_absensi", {"sesi": sesi["sesi_id"]}, plant)
    con.commit()
    con.close()
    return jsonify({"ok": True})


@bp.post("/absensi/buka")
@require_roles(*ROLES_ADMIN)
@require_csrf
def absensi_buka():
    data = request.get_json(silent=True) or {}
    plant, error = _plant_dari_request(data.get("plant"))
    if error:
        return error
    alasan = core.norm_text(data.get("alasan"))
    if len(alasan) < 5:
        return jsonify({"ok": False, "pesan": "Alasan minimal 5 karakter"}), 400
    line = data.get("line", "*")
    tanggal = _tanggal(data.get("tanggal"))
    shift = _shift_sesi(data.get("shift"))
    con = core.connect()
    if line == "*" or not tv_auth.line_valid(con, plant, line):
        con.close()
        return jsonify({
            "ok": False,
            "pesan": "Buka ulang harus memilih satu line terdaftar, bukan semua line",
        }), 400
    sesi = _sesi(con, plant, line, tanggal, shift)
    con.execute("UPDATE sesi SET status='DIBUKA',dikonfirmasi_pada=NULL WHERE sesi_id=?",
                (sesi["sesi_id"],))
    tulis_audit(con, current_user()["label"], "buka_ulang_sesi",
                {"sesi": sesi["sesi_id"], "alasan": alasan}, plant)
    con.commit()
    con.close()
    return jsonify({"ok": True})


@bp.get("/tv-tokens")
@require_roles(*ROLES_ADMIN)
def tv_tokens():
    plant = current_user()["plant"]
    lingkungan = tv_auth.token_demo(plant)
    if lingkungan and not tv_auth.validasi_token(lingkungan, sentuh=False):
        lingkungan = None
    return jsonify({
        "ok": True,
        "plant": plant,
        "token_lingkungan": lingkungan,
        "credentials": tv_auth.daftar(plant),
    })


@bp.post("/tv-tokens/rotasi")
@require_roles(*ROLES_ADMIN)
@require_csrf
def rotasi_tv_token():
    plant = current_user()["plant"]
    token = tv_auth.rotasi(plant, f"Token TV {plant}")
    con = core.connect()
    tulis_audit(con, current_user()["label"], "rotasi_token_tv", {}, plant)
    con.commit()
    con.close()
    return jsonify({
        "ok": True,
        "plant": plant,
        "token": token,
        "url": f"/tv?token={token}",
        "pesan": "Token baru hanya ditampilkan sekali. Pasang pada perangkat TV plant ini.",
    })


KATEGORI_AUDIT = {
    "login": ("login", "login_gagal", "logout"),
    "kasus": ("tambah_kasus_manual", "ubah_kasus_manual", "hapus_kasus_manual",
              "ubah_kasus_excel", "reset_kasus_excel",
              "ubah_status_kasus_manual", "ubah_status_kasus_excel"),
    "absensi": ("absensi", "konfirmasi_absensi", "buka_ulang_sesi"),
    "upload": ("commit_upload", "rollback_upload"),
    "sistem": ("sinkronisasi", "ganti_password", "rotasi_token_tv", "ubah_status_akun"),
}


def _plant_audit():
    """(user, plant, error) untuk endpoint audit: plant wajib plant sesi."""
    user = current_user()
    plant, error = _plant_dari_request(request.args.get("plant"))
    if error:
        return None, None, error
    if plant != user["plant"]:
        return None, None, (
            jsonify({"ok": False, "pesan": "Tidak boleh mengakses plant ini"}), 403)
    return user, plant, None


def _filter_audit(plant):
    """(where, args) filter audit; None bila kategori tidak valid."""
    q = (request.args.get("q") or "").strip().lower()
    kategori = (request.args.get("kategori") or "").strip().lower()
    if kategori and kategori not in KATEGORI_AUDIT:
        return None
    where = "(plant=? OR plant IS NULL)"
    args: list = [plant]
    if kategori:
        daftar_aksi = KATEGORI_AUDIT[kategori]
        where += f" AND aksi IN ({','.join('?' * len(daftar_aksi))})"
        args.extend(daftar_aksi)
    if q:
        where += (
            " AND (instr(lower(coalesce(pelaku,'')),?)>0"
            " OR instr(lower(coalesce(aksi,'')),?)>0"
            " OR instr(lower(coalesce(rinci,'')),?)>0"
            " OR instr(lower(coalesce(plant,'')),?)>0)"
        )
        args.extend([q] * 4)
    return where, args


@bp.get("/audit")
@require_roles(*ROLES_ADMIN)
def audit():
    """Audit trail plant sesi + login gagal berplant tak dikenal (admin saja).

    Mendukung pencarian teks dan filter kategori agar penelusuran tidak
    berhenti di 100 baris pertama.
    """
    user, plant, error = _plant_audit()
    if error:
        return error
    hasil = _filter_audit(plant)
    if hasil is None:
        return jsonify({"ok": False, "pesan": "Kategori audit tidak valid"}), 400
    where, args = hasil
    page = max(1, request.args.get("page", 1, type=int))
    per_page = min(100, max(10, request.args.get("per_page", 25, type=int)))

    con = core.connect()
    total = con.execute(f"SELECT COUNT(*) c FROM audit WHERE {where}", args).fetchone()["c"]
    rows = [dict(r) for r in con.execute(
        f"SELECT * FROM audit WHERE {where} ORDER BY id DESC LIMIT ? OFFSET ?",
        (*args, per_page, (page - 1) * per_page),
    )]
    con.close()
    return jsonify({
        "ok": True, "rows": rows, "total": total, "page": page,
        "pages": max(1, (total + per_page - 1) // per_page), "per_page": per_page,
    })


@bp.get("/audit/export")
@require_roles(*ROLES_ADMIN)
def audit_export():
    """Unduh audit sebagai CSV (maks 5000 baris terbaru) sesuai filter aktif."""
    user, plant, error = _plant_audit()
    if error:
        return error
    hasil = _filter_audit(plant)
    if hasil is None:
        return jsonify({"ok": False, "pesan": "Kategori audit tidak valid"}), 400
    where, args = hasil
    con = core.connect()
    rows = [dict(r) for r in con.execute(
        f"SELECT * FROM audit WHERE {where} ORDER BY id DESC LIMIT 5000", args)]
    con.close()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "waktu", "pelaku", "aksi", "rinci", "plant"])
    for r in rows:
        writer.writerow([r.get("id"), r.get("waktu"), r.get("pelaku"),
                         r.get("aksi"), r.get("rinci"), r.get("plant")])
    resp = Response("\ufeff" + buf.getvalue(), mimetype="text/csv")
    resp.headers["Content-Disposition"] = (
        f'attachment; filename="audit-{user["plant"].lower()}.csv"')
    return resp

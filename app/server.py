"""Server prototipe DMS: TV per divisi, absensi di awal, QR satu pintu, sinkron otomatis.

Jalankan dari root repo:
    python3 app/server.py            -> http://0.0.0.0:8000

Tidak ada tombol upload. Pengawas folder membaca berkas divisi saat petugas menyimpan (R-85, R-88).
"""
from __future__ import annotations

import datetime as dt
import io
import json
import logging
import logging.handlers
import os
import secrets
import threading
import time

from flask import Flask, jsonify, redirect, render_template, request, send_file, send_from_directory, session

import dms_core as core

APP = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, template_folder=os.path.join(APP, "templates"),
            static_folder=os.path.join(APP, "static"))
app.config["JSON_AS_ASCII"] = False
# Batas unggahan mengikuti petunjuk UI; API mengembalikan JSON, bukan HTML 413.
app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024

# Fullstack dashboard: autentikasi password bersama + API dashboard terproteksi.
from auth import (
    PLANTS, ROLES_ADMIN, current_user, init_auth, require_csrf, require_roles,
    tulis_audit,
)
from dashboard_api import init_dashboard
import demo_data
import notifikasi
import sync_service
import tv_auth

init_auth(app)
init_dashboard(app)
tv_auth.init_tv_auth()

LOCK = threading.Lock()
WATCH_STATUS = sync_service.STATUS_PENGAWAS

KOLOM = {
    "she": [("tanggal", "Tgl", 5), ("shift", "Shift", 4), ("lbn", "LBN", 8),
            ("x.area", "Area", 8), ("x.kategori", "Kat. Safety", 9),
            ("masalah", "Problem Statement", 19), ("sebab", "RootCause", 13),
            ("tindakan", "Action Plan", 13), ("pic", "PIC", 6), ("due", "Due", 5),
            ("umur", "Umur", 4), ("status", "Status", 6)],
    "quality": [("tanggal", "Tanggal", 5), ("shift", "Shift", 4), ("lbn", "LBN", 8),
                ("x.kategori", "Category", 8), ("x.prioritas", "Prioritas", 6),
                ("masalah", "Problem", 17), ("x.validasi", "Validasi QCP", 13),
                ("sebab", "Root Cause", 12), ("tindakan", "Action Plan", 12),
                ("pic", "PIC", 6), ("due", "Due", 5), ("status", "Status", 6)],
    "produksi": [("tanggal", "Date", 5), ("shift", "Shift", 4), ("lbn", "LBN", 8),
                 ("x.kategori", "Category", 8), ("x.prioritas", "Prioritas", 6),
                 ("masalah", "Problem", 17), ("x.dt_min", "DT (min)", 6),
                 ("sebab", "RootCause", 12), ("tindakan", "Corrective / Preventive", 13),
                 ("pic", "PIC", 6), ("due", "Due", 5), ("status", "Status", 6),
                 ("x.occurrence", "O / R", 4)],
    "delivery": [("tanggal", "Tgl", 6), ("shift", "Shift", 5), ("lbn", "PO", 10),
                 ("masalah", "Plan vs Real", 24), ("sebab", "Sebab", 18),
                 ("tindakan", "Tindakan", 18), ("pic", "PIC", 8), ("status", "Status", 8)],
    "teknik": [("tanggal", "Tgl", 6), ("shift", "Shift", 5), ("lbn", "Mesin", 10),
               ("masalah", "Temuan / Work Order", 24), ("sebab", "Sebab", 18),
               ("tindakan", "Tindakan", 18), ("pic", "PIC", 8), ("status", "Status", 8)],
}

DURASI = {"absensi": 30, "she": 25, "quality": 25, "produksi": 30,
          "delivery": 20, "teknik": 20, "ringkasan": 20}


# ------------------------------------------------------------------ pengawas folder


def pengawas_folder(interval=3, stabil=4):
    """Deteksi berkas berubah tanpa petugas melakukan apa pun.

    Debounce: tunggu mtime stabil supaya tidak membaca file yang sedang disimpan.
    Berkas kunci Excel (~$nama.xlsx) dilewati.
    """
    if core.mode_demo():
        # Mode demo tidak memantau berkas produksi; status pengawas tetap
        # dilaporkan nonaktif agar halaman Sinkronisasi jujur.
        while True:
            time.sleep(60)
    WATCH_STATUS["hidup"] = True
    jejak = {}
    kandidat = {}
    while True:
        try:
            con = core.connect()
            sumber = [dict(r) for r in con.execute("SELECT * FROM sumber WHERE status<>'berhenti'")]
            con.close()
            for s in sumber:
                p = s["path"]
                kunci = s["sumber_id"]
                if (not core.mode_demo()
                        and str(kunci).startswith("DEMO-")):
                    continue
                if not os.path.exists(p):
                    continue
                lock = os.path.join(os.path.dirname(p), "~$" + os.path.basename(p))
                sig = (os.path.getmtime(p), os.path.getsize(p))
                if jejak.get(kunci) is None:
                    jejak[kunci] = sig
                    continue
                if sig != jejak[kunci]:
                    kandidat[kunci] = (sig, time.time())
                    jejak[kunci] = sig
            for kunci, (sig, ts) in list(kandidat.items()):
                if time.time() - ts < stabil:
                    continue
                s = next((x for x in sumber if x["sumber_id"] == kunci), None)
                kandidat.pop(kunci, None)
                if s is None:
                    continue
                lock = os.path.join(os.path.dirname(s["path"]), "~$" + os.path.basename(s["path"]))
                if os.path.exists(lock):
                    kandidat[kunci] = (sig, time.time())  # masih dibuka Excel: tunggu
                    continue
                with LOCK:
                    con = core.connect()
                    r = core.ingest_file(con, kunci)
                    con.close()
                WATCH_STATUS["terakhir"] = core.now()
                WATCH_STATUS["perubahan"].insert(0, {
                    "sumber_id": kunci, "waktu": core.now(),
                    "tambah": r.get("tambah", 0), "ubah": r.get("ubah", 0),
                    "pesan": r.get("pesan", "tersinkron"),
                })
                del WATCH_STATUS["perubahan"][20:]
            WATCH_STATUS["putaran"] += 1
        except Exception as exc:  # pengawas tidak boleh mati karena satu berkas
            WATCH_STATUS["terakhir"] = f"galat: {exc}"
            notifikasi.kirim_alert(
                "Pengawas folder bermasalah",
                f"Putaran pengawas gagal: {exc}",
                {"galat": str(exc)}, kunci="pengawas")
        time.sleep(interval)


# ------------------------------------------------------------------ pembantu state


def sesi_aktif(con, plant, line="*", tanggal=None, shift="1"):
    """Sesi terikat plant + line + tanggal + shift; QR memiliki masa berlaku."""
    if line == "*":
        raise ValueError("Sesi absensi dan QR membutuhkan satu line spesifik")
    tanggal = tanggal or dt.date.today().strftime("%Y-%m-%d")
    shift = str(shift or "1")
    mode = "demo" if core.mode_demo() else "produksi"
    row = con.execute(
        "SELECT * FROM sesi WHERE plant=? AND line=? AND tanggal=? AND shift=? "
        "AND mode=? ORDER BY dibuka_pada DESC LIMIT 1",
        (plant, line, tanggal, shift, mode),
    ).fetchone()
    if row:
        sesi = dict(row)
        # QR berlaku sepanjang hari tanggal sesi (lihat tv_auth.batas_qr);
        # baris lama yang expiry-nya masih jam shift lama dinormalkan.
        batas = tv_auth.expiry_qr(tanggal, shift)
        if sesi.get("qr_expires_at") != batas:
            con.execute("UPDATE sesi SET qr_expires_at=? WHERE sesi_id=?",
                        (batas, sesi["sesi_id"]))
            con.commit()
            sesi["qr_expires_at"] = batas
        # Token lama dari versi sebelumnya tidak berlaku; token kedaluwarsa
        # diputar saat TV memuat state sehingga QR selalu yang terbaru.
        if (sesi.get("qr_revoked_at") or not sesi.get("qr_expires_at")
                or sesi["qr_expires_at"] < core.now()) and tv_auth.qr_masih_buka(tanggal, shift):
            token = secrets.token_urlsafe(16)
            con.execute(
                "UPDATE sesi SET token=?, qr_expires_at=?, qr_revoked_at=NULL "
                "WHERE sesi_id=?",
                (token, batas, sesi["sesi_id"]),
            )
            con.commit()
            sesi = dict(con.execute(
                "SELECT * FROM sesi WHERE sesi_id=?", (sesi["sesi_id"],)
            ).fetchone())
        return sesi
    sid = f"{mode[0].upper()}-{plant}-{line}-{tanggal}-{shift}".replace(" ", "")
    con.execute(
        "INSERT INTO sesi(sesi_id,plant,line,tanggal,shift,status,token,dibuka_pada,"
        "qr_expires_at,mode) VALUES(?,?,?,?,?,'DIBUKA',?,?,?,?)",
        (sid, plant, line, tanggal, shift, secrets.token_urlsafe(16), core.now(),
         tv_auth.expiry_qr(tanggal, shift), mode),
    )
    for nm in core.roster_sesi(con, plant, line):
        con.execute(
            "INSERT OR IGNORE INTO absensi(sesi_id,nama,bagian,status,diubah_pada,perangkat) "
            "VALUES(?,?,?,'belum pasti',?,'auto')",
            (sid, nm, core.bagian_pegawai(con, plant, nm), core.now()),
        )
    con.commit()
    return dict(con.execute("SELECT * FROM sesi WHERE sesi_id=?", (sid,)).fetchone())


def nilai_kolom(row, key, today):
    if key.startswith("x."):
        return json.loads(row.get("extras") or "{}").get(key[2:], "") or "—"
    if key == "umur":
        try:
            d0 = dt.date.fromisoformat(row["tanggal"])
            return str(max((today - d0).days, 0))
        except (ValueError, TypeError):
            return "—"
    if key in ("tanggal", "due") and row.get(key):
        try:
            d = dt.date.fromisoformat(row[key])
            return f"{d.day} {['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][d.month-1]}"
        except ValueError:
            return row[key]
    return row.get(key) or "—"


def bangun_halaman(con, plant, line, tanggal, today):
    halaman = []
    for key, nama, warna in core.DIVISI:
        info = core.ambil_divisi(con, key, tanggal, plant=plant,
                                 line=None if line == "*" else line)
        src = info["sumber"]
        terdaftar = bool(src)
        ada_data = bool(info["semua"])
        sinkron = max([s["sinkron_terakhir"] or "" for s in src], default="")
        if not terdaftar and not ada_data:
            status, pesan = "menunggu_berkas", "Berkas Excel divisi ini belum didaftarkan (R-86)"
        elif terdaftar and not sinkron and not ada_data:
            status, pesan = "belum_tersinkron", "Berkas terdaftar tetapi belum pernah tersinkron"
        elif not ada_data:
            status, pesan = "belum_diisi", f"Tidak ada baris bertanggal {tanggal} pada berkas ini"
        else:
            status = "tersinkron"
            pesan = ("" if terdaftar else
                     "Data berasal dari kasus manual/upload; workbook divisi belum didaftarkan")
        cols = KOLOM[key]
        baris = []
        # Kirim seluruh baris tanggal terpilih. TV membagi tampilan menjadi
        # halaman enam baris; payload tetap kecil karena sudah difilter tanggal.
        for r in info["semua"]:
            baris.append({
                "sel": [nilai_kolom(r, c[0], today) for c in cols],
                "status": r["status"],
                "flag": r["flagged"],
                "kunci": r["kunci_baris"],
                "sumber_id": r["sumber_id"],
                "sumber": r.get("sumber") or "excel",
                "overridden": bool(r.get("overridden")),
                "override_oleh": r.get("override_oleh") or "",
                "baris_excel": r["baris_excel"],
            })
        halaman.append({
            "key": key, "nama": nama, "warna": warna, "durasi": DURASI[key],
            "status": status, "pesan": pesan, "terdaftar": terdaftar,
            "sinkron_terakhir": sinkron,
            "jumlah": len(info["semua"]),
            "kpi": core.kpi_periode(con, key, tanggal, plant, line) if (terdaftar or ada_data) else [],
            "proses": core.ambil_kpi_proses(con, plant, key),
            "kolom": [{"nama": c[1], "bobot": c[2]} for c in cols],
            "baris": baris,
            "berkas": [{"id": s["sumber_id"], "path": os.path.basename(s["path"] or ""),
                        "sheet": s["sheet"], "status": s["status"],
                        "sinkron": s["sinkron_terakhir"], "pesan": s["pesan"]} for s in src],
        })
    return halaman


@app.route("/api/state")
def api_state():
    konteks = tv_auth.konteks_baca()
    if not konteks:
        return jsonify({
            "ok": False,
            "pesan": "Plant tidak ditentukan — isi parameter plant atau token TV",
        }), 401
    # Plant berasal dari token/sesi bila ada; tanpa kredensial, display TV
    # terbuka membaca plant dari parameter plant yang sah.
    plant = konteks["plant"]
    con = core.connect()
    line = request.args.get("line", "") or "*"
    if not tv_auth.line_valid(con, plant, line):
        con.close()
        return jsonify({"ok": False, "pesan": "Line tidak terdaftar pada plant ini"}), 400
    line_tersedia = [r["nama"] for r in con.execute(
        "SELECT nama FROM lini WHERE plant=? AND aktif=1 ORDER BY urutan, nama",
        (plant,),
    )]
    today = dt.date.today()
    # Sumber data ditentukan environment, bukan query string. Pada server demo,
    # `demo=0` tidak boleh membuat data dummy tampak seperti data Excel. Pada
    # production (DMS_DEMO=0), `demo=1` juga tidak memutar data/tanggal demo.
    demo = core.mode_demo()
    if demo:
        # TV tetap terisi setelah server demo melewati pergantian hari.
        demo_data.pastikan_hari_ini(con)
    tersedia = core.tanggal_tersedia(con, plant)
    minta = request.args.get("tanggal")
    if minta:
        tanggal = minta
    elif demo:
        hari_ini = today.strftime("%Y-%m-%d")
        # Data dummy kini selalu dilengkapi untuk hari berjalan. Pilih hari ini
        # agar TV dan dashboard menunjukkan tanggal yang sama; fallback ke
        # tanggal terpadat hanya untuk basis data demo lama.
        tanggal = hari_ini if hari_ini in tersedia else (
            core.tanggal_terpadat(con, plant) or (tersedia[0] if tersedia else hari_ini)
        )
    else:
        tanggal = today.strftime("%Y-%m-%d")
    konfirmasi_semua = False
    if line == "*":
        # Mode factory: tampilan semua lini tanpa sesi/QR tunggal (QR tetap
        # per lini). Absensi yang dikirim adalah agregat sesi semua lini
        # factory pada tanggal+shift yang sama, tanpa nama pegawai.
        s = None
        shift_tampil = str(request.args.get("shift", "1"))
        if shift_tampil not in {"1", "2", "3"}:
            shift_tampil = "1"
        mode_sesi = "demo" if demo else "produksi"
        ab = [dict(r) for r in con.execute(
            "SELECT a.status FROM absensi a JOIN sesi s ON s.sesi_id=a.sesi_id "
            "WHERE s.plant=? AND s.line<>'*' AND s.tanggal=? AND s.shift=? AND s.mode=?",
            (plant, tanggal, shift_tampil, mode_sesi),
        )]
        hit = {k: 0 for k in
               ("hadir", "sakit", "izin", "alpa", "terlambat", "dinas luar", "belum pasti")}
        for r in ab:
            if r["status"] in hit:
                hit[r["status"]] += 1
        sesi_semua = con.execute(
            "SELECT dikonfirmasi_pada FROM sesi WHERE plant=? AND line<>'*' "
            "AND tanggal=? AND shift=? AND mode=?",
            (plant, tanggal, shift_tampil, mode_sesi),
        ).fetchall()
        konfirmasi_semua = bool(sesi_semua) and all(
            r["dikonfirmasi_pada"] for r in sesi_semua
        )
    else:
        shift_minta = str(request.args.get("shift", "1"))
        if shift_minta not in {"1", "2", "3"}:
            con.close()
            return jsonify({"ok": False, "pesan": "Shift tidak valid"}), 400
        s = sesi_aktif(con, plant, line, tanggal, shift_minta)
        konfirmasi_semua = bool(s["dikonfirmasi_pada"])
        ab = [dict(r) for r in con.execute(
            "SELECT nama,status FROM absensi WHERE sesi_id=? ORDER BY rowid", (s["sesi_id"],))]
        hit = {k: sum(1 for a in ab if a["status"] == k) for k in
               ("hadir", "sakit", "izin", "alpa", "terlambat", "dinas luar", "belum pasti")}
    halaman = bangun_halaman(con, plant, line, tanggal, today)
    ring = []
    for h in halaman:
        k = {}
        for i in h["kpi"]:
            harian = i["vals"][3] if len(i["vals"]) > 3 else {"v": "—"}
            k[i["item"]] = harian["v"]
        ring.append({"key": h["key"], "nama": h["nama"], "warna": h["warna"],
                     "jumlah": h["jumlah"], "status": h["status"],
                     "open": k.get("Open", "—"),
                     "completion": k.get("PICA completion rate", "—"),
                     "lewat": k.get("Lewat tenggat", "—")})
    if demo:
        sumber_plant = {r["sumber_id"] for r in con.execute(
            "SELECT sumber_id FROM sumber WHERE plant=? "
            "AND sumber_id LIKE 'DEMO-%'", (plant,))}
    else:
        sumber_plant = {r["sumber_id"] for r in con.execute(
            "SELECT sumber_id FROM sumber WHERE plant=? "
            "AND sumber_id NOT LIKE 'DEMO-%'", (plant,))}
    status = sync_service.status_plant(con, plant)
    out = {
        "plant": plant, "line": line, "label_line": "Semua line" if line == "*" else line,
        "tanggal": tanggal,
        "hari_ini": today.strftime("%Y-%m-%d"),
        "demo": bool(demo),
        "revisi": status["revisi"],
        "sinkron": {k: v for k, v in status.items() if k != "revisi"},
        "tanggal_tersedia": tersedia[:30],
        "butuh_line": line == "*",
        "line_tersedia": line_tersedia,
        "sesi": s,
        "qr_aktif": bool(s and tv_auth.qr_aktif(s)),
        # Nama pegawai tidak pernah dikirim ke perangkat TV. Layar bersama
        # hanya memperoleh agregat; daftar nama ada di dashboard berlogin.
        "absensi": {"total": len(ab), "hitung": hit,
                    "dikonfirmasi": bool(konfirmasi_semua or (s and s["dikonfirmasi_pada"]))},
        "halaman": halaman, "ringkasan": ring,
        "durasi": DURASI,
        "pengawas": {
            **WATCH_STATUS,
            "perubahan": [p for p in WATCH_STATUS["perubahan"]
                          if p["sumber_id"] in sumber_plant],
        },
        "jam": dt.datetime.now().strftime("%H.%M"),
    }
    con.close()
    return jsonify(out)


def _json():
    return request.get_json(silent=True) or {}


def _status_absen(nilai):
    status = str(nilai or "hadir")
    if status not in {"hadir", "sakit", "izin", "alpa", "terlambat", "dinas luar", "belum pasti"}:
        return None
    return status


def _sesi_mutasi_tv(con, konteks, data):
    """Tentukan sesi TV yang boleh diubah.

    State TV membawa ``sesi_id`` yang sudah terikat plant/line/tanggal/shift.
    Dengan begitu layar tanggal terpilih tidak diam-diam mengubah sesi hari ini.
    Pemanggil lama tanpa sesi_id tetap memakai sesi berjalan sebagai kompatibilitas.
    """
    line = data.get("line", "*")
    if line == "*":
        return None, (jsonify({
            "ok": False, "pesan": "Absensi TV harus memilih satu line, bukan semua line",
        }), 400)
    if not tv_auth.line_valid(con, konteks["plant"], line):
        return None, (jsonify({
            "ok": False, "pesan": "Line tidak terdaftar pada plant ini",
        }), 400)
    mode = "demo" if core.mode_demo() else "produksi"
    sesi_id = str(data.get("sesi_id") or "").strip()
    if sesi_id:
        row = con.execute(
            "SELECT * FROM sesi WHERE sesi_id=? AND plant=? AND line=? AND mode=?",
            (sesi_id, konteks["plant"], line, mode),
        ).fetchone()
        if not row:
            return None, (jsonify({
                "ok": False, "pesan": "Sesi TV tidak ditemukan pada plant/line ini",
            }), 404)
        return dict(row), None
    # Panggilan TV lama tidak membawa sesi_id. Jangan ambil tanggal/shift dari
    # body: pengguna TV hanya boleh mengubah sesi berjalan yang sedang aktif.
    return sesi_aktif(con, konteks["plant"], line), None


@app.route("/api/absensi/nama")
def api_absensi_nama():
    """Typeahead nama untuk halaman QR.

    Halaman publik tidak pernah menerima seluruh daftar pegawai. Endpoint ini
    hanya menjawab setelah pengguna mengetik minimal dua huruf dan membatasi
    hasil maksimal delapan nama pada sesi yang tokennya sah.
    """
    q = core.norm_nama(request.args.get("q"))
    if len(q) < 2:
        return jsonify({"ok": True, "nama": []})
    con = core.connect()
    sesi, status_qr = tv_auth.cari_qr(con, request.args.get("token"))
    if status_qr == "kedaluwarsa":
        con.close()
        return jsonify({"ok": False, "pesan": "QR sudah kedaluwarsa"}), 410
    if not sesi:
        con.close()
        return jsonify({"ok": False, "pesan": "QR tidak dikenal"}), 404
    rows = con.execute(
        "SELECT nama,bagian FROM absensi WHERE sesi_id=? AND instr(nama, ?)>0 "
        "ORDER BY nama LIMIT 8",
        (sesi["sesi_id"], q),
    ).fetchall()
    hasil = [
        {"nama": core.norm_nama(r["nama"]),
         "bagian": core.norm_nama(r["bagian"]) or core.bagian_pegawai(con, sesi["plant"], r["nama"])}
        for r in rows
    ]
    con.close()
    return jsonify({"ok": True, "nama": hasil})


@app.route("/api/absensi", methods=["POST"])
def api_absensi():
    d = _json()
    con = core.connect()
    token = d.get("token") or d.get("qr_token")
    if token:
        s, status_qr = tv_auth.cari_qr(con, token)
        if status_qr == "kedaluwarsa":
            con.close()
            return jsonify({"ok": False, "pesan": "QR sudah kedaluwarsa"}), 410
        if not s:
            con.close()
            return jsonify({"ok": False, "pesan": "QR tidak dikenal"}), 404
        pelaku = "QR sesi"
    else:
        konteks = tv_auth.konteks_mutasi_tv()
        if not konteks:
            con.close()
            return jsonify({"ok": False, "pesan": "Kredensial TV diperlukan"}), 401
        s, galat = _sesi_mutasi_tv(con, konteks, d)
        if galat:
            con.close()
            return galat
        pelaku = "TV"
    if s["dikonfirmasi_pada"]:
        con.close()
        return jsonify({"ok": False, "pesan": "Absensi sudah dikonfirmasi; koreksi lewat Supervisor"}), 409
    status = _status_absen(d.get("status", "hadir"))
    nama = core.norm_nama(d.get("nama", ""))
    bagian_input = core.norm_nama(d.get("bagian", ""))
    if bagian_input and bagian_input not in core.BAGIAN:
        con.close()
        return jsonify({"ok": False, "pesan": "Bagian tidak valid"}), 400
    if not status or not nama:
        con.close()
        return jsonify({"ok": False, "pesan": "Nama atau status absensi tidak valid"}), 400
    ada = con.execute(
        "SELECT nama,bagian FROM absensi WHERE sesi_id=? AND UPPER(nama)=? "
        "ORDER BY rowid LIMIT 1", (s["sesi_id"], nama),
    ).fetchone()
    if not ada:
        con.close()
        return jsonify({"ok": False, "pesan": "Nama tidak terdaftar pada sesi ini"}), 404
    # Gunakan ejaan master dalam huruf kapital, bukan ketikan pengguna, agar audit konsisten.
    nama = core.norm_nama(ada["nama"])
    # Klien lama boleh tidak mengirim bagian; pertahankan bagian sesi/master
    # agar tidak menimpa departemen yang sudah benar dengan UMUM.
    bagian = (bagian_input or core.norm_nama(ada["bagian"])
              or core.bagian_pegawai(con, s["plant"], nama) or "UMUM")
    con.execute(
        "UPDATE absensi SET nama=?, bagian=?, status=?, diubah_pada=?, perangkat=? "
        "WHERE sesi_id=? AND UPPER(nama)=?",
        (nama, bagian, status, core.now(), d.get("perangkat", "tv"), s["sesi_id"], nama),
    )
    # Simpan bagian ke master agar sesi berikutnya tidak perlu ditanya lagi.
    con.execute(
        "UPDATE pegawai SET bagian=? WHERE plant=? AND UPPER(nama)=?",
        (bagian, s["plant"], nama),
    )
    tulis_audit(con, pelaku, "absensi", {"nama": nama, "bagian": bagian, "status": status}, s["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True, "plant": s["plant"], "line": s["line"]})


@app.route("/api/konfirmasi", methods=["POST"])
def api_konfirmasi():
    d = _json()
    con = core.connect()
    token = d.get("token") or d.get("qr_token")
    if token:
        s, status_qr = tv_auth.cari_qr(con, token)
        if status_qr == "kedaluwarsa":
            con.close()
            return jsonify({"ok": False, "pesan": "QR sudah kedaluwarsa"}), 410
        if not s:
            con.close()
            return jsonify({"ok": False, "pesan": "QR tidak dikenal"}), 404
        pelaku = "QR sesi"
    else:
        konteks = tv_auth.konteks_mutasi_tv()
        if not konteks:
            con.close()
            return jsonify({"ok": False, "pesan": "Kredensial TV diperlukan"}), 401
        s, galat = _sesi_mutasi_tv(con, konteks, d)
        if galat:
            con.close()
            return galat
        pelaku = "TV"
    if s["dikonfirmasi_pada"]:
        con.close()
        return jsonify({"ok": False, "pesan": "Sesi sudah dikonfirmasi"}), 409
    con.execute("UPDATE sesi SET status='DIKONFIRMASI', dikonfirmasi_pada=? WHERE sesi_id=?",
                (core.now(), s["sesi_id"]))
    con.execute("UPDATE absensi SET status='hadir' WHERE sesi_id=? AND status='belum pasti'",
                (s["sesi_id"],))
    tulis_audit(con, pelaku, "konfirmasi_absensi", s["sesi_id"], s["plant"])
    con.commit()
    con.close()
    return jsonify({"ok": True, "plant": s["plant"], "line": s["line"]})


@app.route("/api/buka", methods=["POST"])
@require_roles(*ROLES_ADMIN)
@require_csrf
def api_buka():
    """Supervisor/DH membuka ulang sesi plant-nya (alasan tercatat, R-81)."""
    d = request.get_json(silent=True) or {}
    plant = current_user()["plant"]
    line = d.get("line", "*")
    con = core.connect()
    if line == "*" or not tv_auth.line_valid(con, plant, line):
        con.close()
        return jsonify({
            "ok": False, "pesan": "Buka sesi harus memilih satu line terdaftar",
        }), 400
    s = sesi_aktif(con, plant, line)
    con.execute("UPDATE sesi SET status='DIBUKA', dikonfirmasi_pada=NULL WHERE sesi_id=?",
                (s["sesi_id"],))
    tulis_audit(con, current_user()["label"], "buka_ulang_sesi",
                d.get("alasan", "(tanpa alasan)"), plant)
    con.commit()
    con.close()
    return jsonify({"ok": True})


def _auth_sync():
    """Sinkron boleh dari token TV plant atau dashboard admin/PDCA + CSRF."""
    konteks = tv_auth.konteks_mutasi_tv()
    if konteks:
        return konteks["plant"], None
    user = current_user()
    if user:
        if user["role"] not in ROLES_ADMIN:
            return None, (jsonify({"ok": False, "pesan": "Akses role tidak diizinkan"}), 403)
        if request.headers.get("X-CSRF-Token") != session.get("dms_csrf"):
            return None, (jsonify({"ok": False, "pesan": "Token keamanan tidak valid"}), 403)
        return user["plant"], None
    return None, (jsonify({"ok": False, "pesan": "Autentikasi diperlukan"}), 401)


@app.route("/api/sync", methods=["POST"])
def api_sync():
    """Sinkron dari TV. Hasilnya identik dengan tombol sinkron dashboard."""
    plant, error = _auth_sync()
    if error:
        return error
    d = request.get_json(silent=True) or {}
    con = core.connect()
    try:
        with LOCK:
            hasil = sync_service.sync_plant(con, plant, d.get("sumber_id") or None)
    except KeyError as exc:
        con.close()
        return jsonify({"ok": False, "pesan": str(exc)}), 404
    pelaku = (current_user() or {}).get("label") or "TV"
    tulis_audit(
        con, pelaku, "sinkronisasi",
        {"jumlah": hasil["ringkas"]["jumlah"], "berhasil": hasil["ringkas"]["berhasil"],
         "gagal": hasil["ringkas"]["gagal"], "sumber_id": d.get("sumber_id") or "*",
         "asal": "tv"},
        plant,
    )
    con.commit()
    con.close()
    return jsonify({"ok": True, "plant": plant, "demo": sync_service.mode_demo(), **hasil})


@app.route("/api/admin")
@require_roles(*ROLES_ADMIN)
def api_admin():
    plant = current_user()["plant"]
    mode_demo = sync_service.mode_demo()  # helper kanonis (dms_core.mode_demo)
    # Panel admin adalah bagian dari ruang mode yang sedang aktif. Jangan
    # memperlihatkan jumlah/sumber Excel produksi saat server memakai dummy.
    tanpa_demo = (" AND sumber_id LIKE 'DEMO-%'" if mode_demo
                  else " AND sumber_id NOT LIKE 'DEMO-%'")
    tanpa_demo_s = (" AND s.sumber_id LIKE 'DEMO-%'" if mode_demo
                    else " AND s.sumber_id NOT LIKE 'DEMO-%'")
    con = core.connect()
    sumber_ids = [r["sumber_id"] for r in con.execute(
        f"SELECT sumber_id FROM sumber WHERE plant=?{tanpa_demo}", (plant,))]
    log = [dict(r) for r in con.execute(
        f"SELECT l.* FROM ingest_log l JOIN sumber s ON s.sumber_id=l.sumber_id "
        f"WHERE s.plant=?{tanpa_demo_s} ORDER BY l.id DESC LIMIT 25", (plant,))]
    kar = [dict(r) for r in con.execute(
        "SELECT k.* FROM karantina k JOIN sumber s ON s.sumber_id=k.sumber_id "
        f"WHERE s.plant=?{tanpa_demo_s} ORDER BY k.id DESC LIMIT 25", (plant,))]
    kar_total = con.execute(
        "SELECT COUNT(*) c FROM karantina k JOIN sumber s ON s.sumber_id=k.sumber_id "
        f"WHERE s.plant=?{tanpa_demo_s}", (plant,)).fetchone()["c"]
    out = {
        "sumber": [dict(r) for r in con.execute(
            f"SELECT * FROM sumber WHERE plant=?{tanpa_demo} ORDER BY plant, divisi", (plant,))],
        "log": log,
        "karantina": kar,
        "karantina_total": kar_total,
        "flagged": con.execute(
            f"SELECT COUNT(*) c FROM kasus WHERE plant=? AND flagged<>''{tanpa_demo}",
            (plant,)).fetchone()["c"],
        "kasus": con.execute(
            f"SELECT COUNT(*) c FROM kasus WHERE plant=? AND terhapus=0{tanpa_demo}",
            (plant,)).fetchone()["c"],
        "terhapus": con.execute(
            f"SELECT COUNT(*) c FROM kasus WHERE plant=? AND terhapus=1{tanpa_demo}",
            (plant,)).fetchone()["c"],
        "audit": [dict(r) for r in con.execute(
            "SELECT * FROM audit WHERE plant=? ORDER BY id DESC LIMIT 20", (plant,))],
        "pengawas": {
            **WATCH_STATUS,
            "perubahan": [p for p in WATCH_STATUS["perubahan"] if p["sumber_id"] in sumber_ids],
        },
    }
    con.close()
    return jsonify(out)


@app.route("/qr/<token>.png")
def qr(token):
    konteks = tv_auth.konteks_baca()
    if not konteks:
        return jsonify({
            "ok": False,
            "pesan": "Plant tidak ditentukan — isi parameter plant atau token TV",
        }), 401
    con = core.connect()
    sesi, status_qr = tv_auth.cari_qr(con, token)
    con.close()
    if status_qr == "kedaluwarsa":
        return jsonify({"ok": False, "pesan": "QR sudah kedaluwarsa"}), 410
    if not sesi:
        return jsonify({"ok": False, "pesan": "QR tidak dikenal"}), 404
    if sesi["plant"] != konteks["plant"]:
        return jsonify({"ok": False, "pesan": "QR bukan milik plant ini"}), 403
    import qrcode
    url = request.host_url.rstrip("/") + f"/s/{token}"
    img = qrcode.make(url, box_size=8, border=2)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return send_file(buf, mimetype="image/png")


@app.route("/s/<token>")
def landing_sesi(token):
    con = core.connect()
    sesi, status_qr = tv_auth.cari_qr(con, token)
    if status_qr == "kedaluwarsa":
        con.close()
        return render_template("sesi.html", sesi=None, token=token, kedaluwarsa=True), 410
    if not sesi:
        con.close()
        return render_template("sesi.html", sesi=None, token=token, kedaluwarsa=False), 404
    # Halaman QR publik sengaja tidak mengirim daftar nama. Ringkasan angka
    # cukup untuk memberi umpan balik, sedangkan daftar lengkap hanya ada di
    # dashboard setelah login role berwenang.
    hitung = {row["status"]: row["jumlah"] for row in con.execute(
        "SELECT status, COUNT(*) AS jumlah FROM absensi WHERE sesi_id=? "
        "GROUP BY status", (sesi["sesi_id"],)
    )}
    total = sum(hitung.values())
    con.close()
    # QR adalah capability absensi untuk satu sesi, bukan kredensial TV/dashboard.
    return render_template(
        "sesi.html", sesi=sesi, token=token, hitung=hitung, total=total,
        bagian=core.BAGIAN, kedaluwarsa=False,
    )


@app.route("/fonts/<path:name>")
def fonts(name):
    return send_from_directory(os.path.join(core.ROOT, "docs", "assets", "fonts"), name)


def _set_tv_cookie(resp, token):
    resp.set_cookie(
        tv_auth.TV_COOKIE,
        token,
        max_age=60 * 60 * 24 * 180,
        httponly=True,
        samesite="Lax",
        secure=os.environ.get("DMS_HTTPS", "0") == "1",
        path="/",
    )
    return resp


def _akses_tv(line="", error=None, plant=""):
    """Render halaman akses TV dengan pilihan plant yang konsisten."""
    return render_template(
        "tv_akses.html", line=line, error=error, plant=plant, plants=PLANTS,
    )


def _param_tv():
    params = {}
    if request.values.get("line"):
        params["line"] = request.values["line"]
    for key in ("plant", "demo", "tanggal", "shift"):
        if request.values.get(key):
            params[key] = request.values[key]
    from urllib.parse import urlencode
    return urlencode(params)


@app.route("/tv")
def tv():
    line = request.args.get("line", "")
    token = request.args.get("token", "").strip()
    if token and tv_auth.validasi_token(token, plant_hint=request.args.get("plant")):
        resp = redirect("/tv?" + _param_tv())
        return _set_tv_cookie(resp, token)
    # Token yang sudah habis/dicabut tidak lagi mengunci tampilan: halaman
    # TV adalah display baca dan terbuka tanpa token (plant dari ?plant=
    # atau sesi dashboard). Token yang sah tetap mengunci plant-nya lewat
    # cookie di atas; aksi mutasi TV tetap dilindungi konteks_mutasi_tv().

    # Sesi dashboard interaktif selalu menang atas cookie TV lama di browser
    # yang sama. Perangkat TV khusus tidak punya sesi dashboard dan memakai
    # kredensial TV-nya bila ada.
    user = current_user()
    if user:
        con = core.connect()
        # Default TV adalah factory-wide (semua lini); lini spesifik hanya
        # dari tautan detail lini.
        line = line or "*"
        if line != "*" and not tv_auth.line_valid(con, user["plant"], line):
            line = "*"
        con.close()
        cookie_token = request.cookies.get(tv_auth.TV_COOKIE, "")
        cookie_cred = tv_auth.validasi_token(cookie_token, sentuh=False)
        if cookie_cred and cookie_cred["plant"] == user["plant"]:
            return render_template(
                "tv.html", tv_token=cookie_token, tv_plant=user["plant"], tv_line=line
            )
        token = tv_auth.terbitkan(
            user["plant"], f"TV dari dashboard {user['label']}", jam=12
        )
        resp = redirect("/tv?" + _param_tv())
        return _set_tv_cookie(resp, token)

    konteks = tv_auth.konteks_baca()
    plant = konteks["plant"] if konteks else PLANTS[0]
    token_tv = (konteks or {}).get("token") or ""
    con = core.connect()
    if line and line != "*" and not tv_auth.line_valid(con, plant, line):
        line = "*"
    line = line or "*"
    con.close()
    return render_template(
        "tv.html", tv_token=token_tv, tv_plant=plant, tv_line=line
    )


@app.route("/api/tv/targets")
def api_tv_targets():
    """Daftar plant/line untuk pemilih di landing. Tidak memuat token/data kasus."""
    con = core.connect()
    hasil = []
    for plant in PLANTS:
        lines = [r["nama"] for r in con.execute(
            "SELECT nama FROM lini WHERE plant=? AND aktif=1 ORDER BY urutan, nama",
            (plant,),
        )]
        hasil.append({"plant": plant, "lines": lines})
    con.close()
    return jsonify({"ok": True, "plants": hasil})


@app.route("/tv/auth", methods=["POST"])
def tv_auth_masuk():
    # Landing React meminta mode JSON (Accept: application/json) agar error
    # tampil inline tanpa reload. Form native tanpa JS tetap menerima
    # halaman akses TV seperti sebelumnya; keduanya memakai validasi sama.
    mode_json = "application/json" in request.headers.get("Accept", "")
    token = request.form.get("token", "").strip()
    line = request.form.get("line", "")
    plant = request.form.get("plant", "").strip()

    def _gagal(pesan, kode):
        if mode_json:
            return jsonify({"ok": False, "pesan": pesan}), kode
        return _akses_tv(line=line or "*", plant=plant, error=pesan), kode

    kredensial = tv_auth.validasi_token(token, plant_hint=plant)
    if not kredensial:
        return _gagal("Token TV tidak valid atau sudah dicabut.", 401)
    if plant and plant != kredensial["plant"]:
        return _gagal(
            f"Token ini milik plant {kredensial['plant']}, bukan {plant}.", 403)
    if line and line != "*":
        con = core.connect()
        valid = tv_auth.line_valid(con, kredensial["plant"], line)
        con.close()
        if not valid:
            return _gagal(
                f"Line {line} tidak terdaftar pada plant {kredensial['plant']}.", 400)
    from urllib.parse import urlencode
    # "*" tetap dikirim agar pilihan "Semua line" di landing tidak berubah
    # menjadi line pertama; halaman absensi tetap meminta line spesifik.
    params = {"line": line} if line else {}
    tujuan = "/tv" + ("?" + urlencode(params) if params else "")
    if mode_json:
        resp = jsonify({"ok": True, "redirect": tujuan})
        return _set_tv_cookie(resp, token)
    return _set_tv_cookie(redirect(tujuan), token)


@app.route("/tv/keluar", methods=["POST"])
def tv_keluar():
    resp = redirect("/tv")
    resp.delete_cookie(tv_auth.TV_COOKIE, path="/")
    return resp


@app.route("/")
@app.route("/login")
@app.route("/dashboard")
@app.route("/dashboard/<path:_bagian>")
def dashboard_spa(_bagian=None):
    """React dashboard; TV tetap terpisah di /tv."""
    dist = os.path.join(core.ROOT, "dist")
    if os.path.exists(os.path.join(dist, "index.html")):
        return send_from_directory(dist, "index.html")
    return jsonify({"ok": True, "pesan": "Jalankan npm run dev untuk dashboard React", "tv": "/tv"})


@app.route("/assets/<path:name>")
def dashboard_assets(name):
    return send_from_directory(os.path.join(core.ROOT, "dist", "assets"), name)


BERKAS_PUBLIK_DIST = {"favicon.svg", "favicon-32x32.png", "icons.svg", "logo-192.png"}


@app.route("/<path:name>")
def dashboard_public_files(name):
    # Berkas publik build dilayani langsung. Navigasi browser ke URL yang
    # tidak dikenal tetap masuk SPA agar React menampilkan halaman 404 DMS,
    # bukan JSON mentah. Permintaan API tak dikenal tetap JSON 404.
    if name in BERKAS_PUBLIK_DIST:
        return send_from_directory(os.path.join(core.ROOT, "dist"), name)
    if request.accept_mimetypes.accept_html and not name.startswith(("api/", "assets/")):
        return dashboard_spa()
    return jsonify({"ok": False, "pesan": "Tidak ditemukan"}), 404


@app.route("/admin")
def admin():
    # Panel lama memakai API dashboard. Arahkan tamu ke alur login React dan
    # batasi role yang memang boleh membaca panel sinkronisasi.
    user = current_user()
    if not user:
        return redirect("/dashboard/sinkronisasi")
    if user["role"] not in ROLES_ADMIN:
        return redirect("/dashboard")
    return render_template("admin.html", csrf=session.get("dms_csrf", ""))


@app.errorhandler(413)
def unggahan_terlalu_besar(_error):
    if request.path.startswith("/api/"):
        return jsonify({"ok": False, "pesan": "Ukuran file maksimal 6 MB"}), 413
    return "Ukuran file maksimal 6 MB", 413


@app.after_request
def header_keamanan(resp):
    path = request.path
    if path == "/tv" or path.startswith(("/api/", "/s/", "/qr/", "/tv/")):
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["Pragma"] = "no-cache"
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "no-referrer")
    # Anti-clickjacking untuk semua permukaan (TV adalah layar papan,
    # tetap tidak boleh dibingkai halaman lain).
    resp.headers.setdefault("X-Frame-Options", "DENY")
    if os.environ.get("DMS_HTTPS", "0") == "1":
        resp.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    # CSP ketat untuk SPA React + API. Halaman legacy ber-script inline
    # (/tv, /s/, /admin, /fonts) dikecualikan agar tidak rusak; file hasil
    # build tidak memakai script/style inline maupun URL eksternal.
    if not path.startswith(("/tv", "/s/", "/qr/", "/admin", "/fonts/")):
        resp.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "font-src 'self' data:; connect-src 'self'; "
            "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
        )
    return resp


@app.route("/healthz")
@app.route("/api/health")
def healthz():
    # Sehat berarti proses hidup DAN database bisa dibuka/dibaca.
    try:
        con = core.connect()
        con.execute("SELECT 1").fetchone()
        con.close()
        db_ok = True
    except Exception:
        db_ok = False
    return jsonify({
        "ok": db_ok, "pengawas": WATCH_STATUS["hidup"], "db": db_ok,
    }), (200 if db_ok else 503)


def _konfigurasi_log() -> None:
    """Logging terpusat: level dari DMS_LOG_LEVEL (default INFO). Selalu ke
    console; bila DMS_LOG_FILE diisi, tambahan berkas dengan rotasi
    5 MB x 5. Tanpa env itu perilaku persis seperti sebelumnya.
    """
    nama = os.environ.get("DMS_LOG_LEVEL", "INFO").upper()
    level = getattr(logging, nama, logging.INFO)
    formatter = logging.Formatter(
        "%(asctime)s %(levelname)s %(name)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    handlers = [logging.StreamHandler()]
    path = os.environ.get("DMS_LOG_FILE", "").strip()
    if path:
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        handlers.append(logging.handlers.RotatingFileHandler(
            path, maxBytes=5 * 1024 * 1024, backupCount=5, encoding="utf-8"))
    for handler in handlers:
        handler.setFormatter(formatter)
    root = logging.getLogger()
    for handler in list(root.handlers):
        root.removeHandler(handler)
        try:
            handler.close()
        except Exception:
            pass
    root.setLevel(level)
    for handler in handlers:
        root.addHandler(handler)


_konfigurasi_log()


def mulai():
    t = threading.Thread(target=pengawas_folder, daemon=True, name="pengawas-excel")
    t.start()
    return t


mulai()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    app.run(host="0.0.0.0", port=port, debug=False, threaded=True, use_reloader=False)
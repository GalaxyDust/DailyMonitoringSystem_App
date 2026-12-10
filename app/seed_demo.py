"""Isi basis data prototipe dari daftar sumber, lalu siapkan satu sesi DMS.

Tidak mengubah berkas Excel sedikit pun (R-85). Jalankan dari root repo:
    python3 app/seed_demo.py
"""
from __future__ import annotations

import datetime as dt
import json
import os
import secrets
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dms_core as core

REG = os.path.join(core.ROOT, "app", "registry.json")

NAMA_DEMO = [
    "DHANI", "RANI", "SIGIT", "ASEP", "YANTI", "BUDI", "WAWAN",
    "RINA", "JOKO", "SARI", "AGUS", "DEWI", "BAGAS", "NITA",
    "FAJAR", "PUTRI", "RIZAL", "MAYA", "HENDRA", "LILIS", "YOGA",
    "TARI", "BAYU", "NISA", "IWAN", "RATNA", "DONI", "WULAN",
]
BAGIAN_DEMO = "PRODUKSI"


def daftarkan(con, ubah_path=None):
    cfg = json.load(open(REG, encoding="utf-8"))
    for s in cfg["sumber"]:
        path = s["path"]
        if ubah_path:
            path = os.path.join(ubah_path, os.path.basename(path))
        if not os.path.isabs(path):
            path = os.path.join(core.ROOT, path)
        con.execute(
            "INSERT INTO sumber(sumber_id,plant,line,divisi,path,sheet) VALUES(?,?,?,?,?,?) "
            "ON CONFLICT(sumber_id) DO UPDATE SET plant=excluded.plant,line=excluded.line,"
            "divisi=excluded.divisi,path=excluded.path,sheet=excluded.sheet",
            (s["sumber_id"], s["plant"], s["line"], s["divisi"], path, s.get("sheet")),
        )
    con.commit()
    return [s["sumber_id"] for s in cfg["sumber"]]


def sesi_baru(con, plant="Snack", line="Line 9"):
    """Sesi contoh hanya untuk prototipe; production memakai master pegawai."""
    if os.environ.get("DMS_DEMO", "1") != "1":
        return None
    tanggal = dt.date.today().strftime("%Y-%m-%d")
    sid = f"{plant}-{line}-{tanggal}-1".replace(" ", "")
    token = secrets.token_urlsafe(8)
    con.execute(
        "INSERT INTO sesi(sesi_id,plant,line,tanggal,shift,status,token,dibuka_pada,mode) "
        "VALUES(?,?,?,?,?,'DIBUKA',?,?, 'demo') ON CONFLICT(sesi_id) DO NOTHING",
        (sid, plant, line, tanggal, "1", token, core.now()),
    )
    for nm in NAMA_DEMO:
        con.execute(
            "INSERT INTO absensi(sesi_id,nama,bagian,status,diubah_pada,perangkat) "
            "VALUES(?,?,?,?, ?, ?) ON CONFLICT(sesi_id,nama) DO NOTHING",
            (sid, core.norm_nama(nm), BAGIAN_DEMO, "hadir", core.now(), "seed"),
        )
    con.commit()
    return sid


def main():
    con = core.connect()
    # Skema dashboard (manual_kasus, master line, dst.) harus tersedia di
    # kedua mode sebelum hitungan akhir, termasuk query tanggal produksi.
    import auth
    auth.init_schema(con)
    ids = daftarkan(con)
    print(f"{len(ids)} sumber terdaftar. Membaca (read-only)…\n")
    total_t = total_u = 0
    for sid in ids:
        r = core.ingest_file(con, sid, force=True)
        if r.get("ok"):
            total_t += r.get("tambah", 0)
            total_u += r.get("ubah", 0)
            print(f"  {sid:9s} sheet={r.get('sheet','?'):12s} header={r.get('header','?'):>3} "
                  f"baris={r.get('baris',0):>5} karantina={r.get('karantina',0):>4}")
        else:
            print(f"  {sid:9s} GAGAL: {r.get('pesan')}")
    if os.environ.get("DMS_DEMO", "1") == "1":
        # install.bat menjalankan seed sebelum server Flask pertama kali aktif.
        # Siapkan tabel dashboard lebih dulu agar database baru tidak gagal
        # dengan "no such table: manual_kasus".
        import demo_data
        jumlah_dummy = demo_data.seed(con)
        print(f"Data dummy dashboard     : {jumlah_dummy} baris baru (hari ini + 44 hari riwayat)")
    n = con.execute("SELECT COUNT(*) c FROM kasus").fetchone()["c"]
    q = con.execute("SELECT COUNT(*) c FROM karantina").fetchone()["c"]
    flagged = con.execute("SELECT COUNT(*) c FROM kasus WHERE flagged<>''").fetchone()["c"]
    print(f"\nTotal kasus di basis data : {n}")
    print(f"Baris dikarantina        : {q}")
    print(f"Baris bertanda (mis. PIC berupa tautan): {flagged}")
    tg = core.tanggal_tersedia(con)
    print(f"Tanggal tersedia         : {len(tg)} · terbaru {tg[0] if tg else '-'} · terlama {tg[-1] if tg else '-'}")
    sid = sesi_baru(con)
    if sid:
        s = con.execute("SELECT * FROM sesi WHERE sesi_id=?", (sid,)).fetchone()
        print(f"\nSesi demo: {sid} · token {s['token']} · {len(NAMA_DEMO)} nama absensi")
    else:
        print("\nMode production: sesi dan nama demo tidak dibuat.")
    con.close()


if __name__ == "__main__":
    main()
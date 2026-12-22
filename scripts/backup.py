#!/usr/bin/env python3
"""Backup basis data SQLite DMS (Tahap 11).

Memakai API backup bawaan sqlite3 sehingga salinan konsisten dan aman
diambil saat server sedang berjalan. File hasil bernama
``dms-<YYYYMMDD-HHMMSS>.sqlite3``; salinan terlama dihapus otomatis
hingga tersisa ``--jumlah`` file terbaru.

Konfigurasi lewat environment (semua opsional):
- ``DMS_DB_PATH``       sumber database (default ``app/var/dms.sqlite3``)
- ``DMS_BACKUP_DIR``    folder tujuan (default ``app/var/backup``)
- ``DMS_BACKUP_JUMLAH`` jumlah salinan yang dipertahankan (default 7)

Contoh jadwal:
- Windows (Task Scheduler):  ``.venv\Scripts\python.exe scripts\backup.py``
  dengan trigger harian.
- Linux/cron:                ``0 2 * * *  cd /opt/dms && .venv/bin/python scripts/backup.py``

Restore: hentikan server, timpa file database dengan salinan pilihan
(sekalian ``.secret_key`` bila ada), nyalakan server kembali.
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def cadangkan(db_path, folder, jumlah=7, sekarang=None):
    """Salin database ke folder tujuan, pangkas salinan terlama.

    Mengembalikan Path berkas hasil. Melempar FileNotFoundError bila
    sumber tidak ada.
    """
    db_path = Path(db_path)
    folder = Path(folder)
    if not db_path.is_file():
        raise FileNotFoundError(f"Basis data tidak ditemukan: {db_path}")
    folder.mkdir(parents=True, exist_ok=True)
    label = (sekarang or dt.datetime.now()).strftime("%Y%m%d-%H%M%S")
    tujuan = folder / f"dms-{label}.sqlite3"
    sumber = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    dest = sqlite3.connect(tujuan)
    try:
        sumber.backup(dest)
    finally:
        dest.close()
        sumber.close()
    if jumlah and jumlah > 0:
        salinan = sorted(folder.glob("dms-*.sqlite3"), key=lambda p: p.name)
        for lama in salinan[:-jumlah] if len(salinan) > jumlah else []:
            lama.unlink()
    return tujuan


def _default_db() -> str:
    return (os.environ.get("DMS_DB_PATH", "").strip()
            or str(ROOT / "app" / "var" / "dms.sqlite3"))


def _default_dir() -> str:
    return (os.environ.get("DMS_BACKUP_DIR", "").strip()
            or str(ROOT / "app" / "var" / "backup"))


def main(argv=None) -> int:
    try:
        default_jumlah = int(os.environ.get("DMS_BACKUP_JUMLAH", "7"))
    except ValueError:
        default_jumlah = 7
    parser = argparse.ArgumentParser(
        description="Backup basis data SQLite DMS dengan retensi jumlah salinan.")
    parser.add_argument("--db", default=_default_db(), help="path basis data sumber")
    parser.add_argument("--dir", default=_default_dir(), help="folder tujuan backup")
    parser.add_argument("--jumlah", type=int, default=default_jumlah,
                        help="jumlah salinan terbaru yang dipertahankan")
    args = parser.parse_args(argv)
    try:
        tujuan = cadangkan(args.db, args.dir, args.jumlah)
    except FileNotFoundError as err:
        print(f"GAGAL: {err}", file=sys.stderr)
        return 1
    except sqlite3.Error as err:
        print(f"GAGAL: backup basis data bermasalah: {err}", file=sys.stderr)
        return 1
    print(f"Backup selesai: {tujuan}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

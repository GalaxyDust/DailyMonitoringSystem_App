"""Uji skrip backup SQLite (scripts/backup.py) — Tahap 11."""
from __future__ import annotations

import contextlib
import datetime as dt
import importlib.util
import io
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_spes = importlib.util.spec_from_file_location(
    "backup_dms", ROOT / "scripts" / "backup.py")
backup = importlib.util.module_from_spec(_spes)
_spes.loader.exec_module(backup)


class BackupTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="dms-backup-test-")
        self.folder = Path(self._tmp.name)
        self.db = self.folder / "sumber.sqlite3"
        con = sqlite3.connect(self.db)
        con.execute("CREATE TABLE t (id INTEGER PRIMARY KEY, isi TEXT)")
        con.execute("INSERT INTO t(isi) VALUES('halo')")
        con.commit()
        con.close()
        self.tujuan_dir = self.folder / "backup"

    def tearDown(self):
        self._tmp.cleanup()

    def test_hasil_salinan_valid_dan_berisi(self):
        hasil = backup.cadangkan(self.db, self.tujuan_dir, jumlah=7)
        self.assertTrue(hasil.is_file())
        con = sqlite3.connect(hasil)
        try:
            self.assertEqual(
                con.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(
                con.execute("SELECT isi FROM t").fetchone()[0], "halo")
        finally:
            con.close()

    def test_retensi_memotong_salinan_terlama(self):
        self.tujuan_dir.mkdir(parents=True)
        for label in ("20260101-000000", "20260102-000000", "20260103-000000"):
            (self.tujuan_dir / f"dms-{label}.sqlite3").write_bytes(b"x")
        hasil = backup.cadangkan(
            self.db, self.tujuan_dir, jumlah=2,
            sekarang=dt.datetime(2026, 12, 22, 2, 0, 0))
        sisa = sorted(p.name for p in self.tujuan_dir.glob("dms-*.sqlite3"))
        self.assertEqual(len(sisa), 2)
        self.assertEqual(hasil.name, "dms-20261222-020000.sqlite3")
        self.assertIn(hasil.name, sisa)

    def test_sumber_tidak_ada_ditolak(self):
        with self.assertRaises(FileNotFoundError):
            backup.cadangkan(self.folder / "tidak-ada.sqlite3", self.tujuan_dir)
        stderr = io.StringIO()
        with contextlib.redirect_stderr(stderr):
            kode = backup.main([
                "--db", str(self.folder / "tidak-ada.sqlite3"),
                "--dir", str(self.tujuan_dir)])
        self.assertEqual(kode, 1)
        self.assertIn("GAGAL", stderr.getvalue())

    def test_main_sukses(self):
        stdout = io.StringIO()
        with contextlib.redirect_stdout(stdout):
            kode = backup.main([
                "--db", str(self.db), "--dir", str(self.tujuan_dir),
                "--jumlah", "3"])
        self.assertEqual(kode, 0)
        self.assertIn("Backup selesai", stdout.getvalue())
        self.assertEqual(len(list(self.tujuan_dir.glob("dms-*.sqlite3"))), 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)

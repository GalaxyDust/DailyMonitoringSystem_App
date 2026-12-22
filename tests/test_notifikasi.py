"""Uji notifikasi webhook (app/notifikasi.py) + kaitannya ke ingest — Tahap 13."""
from __future__ import annotations

import datetime as dt
import os
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "app"))

import dms_core as core  # noqa: E402
import notifikasi  # noqa: E402

ENV_JAGA = ("DMS_ALERT_WEBHOOK_URL", "DMS_ALERT_MIN_JEDA_DETIK")


class NotifikasiTest(unittest.TestCase):
    def setUp(self):
        self._env_lama = {k: os.environ.get(k) for k in ENV_JAGA}
        notifikasi._terakhir.clear()
        self.terkirim = []
        patcher = mock.patch.object(
            notifikasi, "_posting",
            lambda url, payload: self.terkirim.append((url, payload)))
        patcher.start()
        self.addCleanup(patcher.stop)
        os.environ.pop("DMS_ALERT_WEBHOOK_URL", None)
        os.environ.pop("DMS_ALERT_MIN_JEDA_DETIK", None)

    def tearDown(self):
        notifikasi._terakhir.clear()
        for kunci, nilai in self._env_lama.items():
            if nilai is None:
                os.environ.pop(kunci, None)
            else:
                os.environ[kunci] = nilai

    def test_mati_bila_url_kosong(self):
        self.assertFalse(notifikasi.kirim_alert("Judul", "pesan"))
        self.assertEqual(self.terkirim, [])

    def test_kirim_payload_benar(self):
        os.environ["DMS_ALERT_WEBHOOK_URL"] = "http://contoh.invalid/hook"
        os.environ["DMS_ALERT_MIN_JEDA_DETIK"] = "0"
        ok = notifikasi.kirim_alert("Karantina baru", "2 baris rusak",
                                     {"sumber_id": "X1"})
        self.assertTrue(ok)
        self.assertEqual(len(self.terkirim), 1)
        url, payload = self.terkirim[0]
        self.assertEqual(url, "http://contoh.invalid/hook")
        self.assertEqual(payload["judul"], "Karantina baru")
        self.assertEqual(payload["teks"], "[Karantina baru] 2 baris rusak")
        self.assertEqual(payload["data"]["sumber_id"], "X1")
        self.assertIn("waktu", payload)

    def test_throttle_per_kunci(self):
        os.environ["DMS_ALERT_WEBHOOK_URL"] = "http://contoh.invalid/hook"
        os.environ["DMS_ALERT_MIN_JEDA_DETIK"] = "300"
        self.assertTrue(notifikasi.kirim_alert("A", "satu", kunci="k1"))
        self.assertFalse(notifikasi.kirim_alert("A", "dua", kunci="k1"))
        # Kunci lain tidak tertahan.
        self.assertTrue(notifikasi.kirim_alert("B", "tiga", kunci="k2"))
        self.assertEqual(len(self.terkirim), 2)

    def test_gagal_tidak_melempar(self):
        os.environ["DMS_ALERT_WEBHOOK_URL"] = "http://contoh.invalid/hook"
        os.environ["DMS_ALERT_MIN_JEDA_DETIK"] = "0"
        with mock.patch.object(notifikasi, "_posting",
                               side_effect=OSError("jaringan putus")):
            self.assertFalse(notifikasi.kirim_alert("A", "pesan"))


class IngestAlertTest(unittest.TestCase):
    """Ingest dengan baris karantina harus memicu satu alert."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="dms-alert-test-")
        self._db_lama = core.DB_PATH
        core.DB_PATH = os.path.join(self._tmp.name, "uji.sqlite3")
        self._env_lama = {k: os.environ.get(k) for k in ENV_JAGA}
        os.environ["DMS_ALERT_WEBHOOK_URL"] = "http://contoh.invalid/hook"
        os.environ["DMS_ALERT_MIN_JEDA_DETIK"] = "0"
        notifikasi._terakhir.clear()
        self.terkirim = []
        patcher = mock.patch.object(
            notifikasi, "_posting",
            lambda url, payload: self.terkirim.append(payload))
        patcher.start()
        self.addCleanup(patcher.stop)

    def tearDown(self):
        core.DB_PATH = self._db_lama
        notifikasi._terakhir.clear()
        for kunci, nilai in self._env_lama.items():
            if nilai is None:
                os.environ.pop(kunci, None)
            else:
                os.environ[kunci] = nilai
        self._tmp.cleanup()

    def test_karantina_ingest_memicu_alert(self):
        from openpyxl import Workbook

        wb = Workbook()
        ws = wb.active
        ws.title = "Resume SHE"
        ws.append(["No", "Date", "LBN Name", "Picture Before", "PIC",
                   "Category Safety", "Category Problem", "Problem Statement",
                   "Action Plan", "Status"])
        ws.append([1, dt.datetime(2026, 12, 4), "Operator", "https://x/y.jpg",
                   "Budi", "Safety", "Unsafe", "Paparan panas", "Perbaiki", "Close"])
        # Baris rusak: tanggal dan masalah kosong -> karantina.
        ws.append([2, None, "Operator", "", "Budi", "Safety", "Unsafe", "", "", "Open"])
        path = os.path.join(self._tmp.name, "she.xlsx")
        wb.save(path)
        wb.close()

        con = core.connect()
        con.execute(
            "INSERT INTO sumber(sumber_id,plant,line,divisi,path,sheet) "
            "VALUES(?,?,?,?,?,?)",
            ("TEST-ALERT", "EP", "Line 9", "she", path, "Resume SHE"))
        con.commit()
        hasil = core.ingest_file(con, "TEST-ALERT", path)
        con.close()

        self.assertGreaterEqual(hasil["karantina"], 1)
        self.assertEqual(len(self.terkirim), 1)
        self.assertEqual(self.terkirim[0]["judul"], "Karantina baru")
        self.assertEqual(self.terkirim[0]["data"]["sumber_id"], "TEST-ALERT")


if __name__ == "__main__":
    unittest.main(verbosity=2)

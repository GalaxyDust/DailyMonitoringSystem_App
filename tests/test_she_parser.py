"""Uji pengambilan kolom SHE, termasuk header gabungan dan klasifikasi paparan."""
from __future__ import annotations

import datetime as dt
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "app"))
os.environ.setdefault("DMS_DEMO", "1")

import dms_core as core  # noqa: E402

REF = os.path.join(ROOT, "docs", "reference")
SNACK = os.path.join(REF, "12. Konsep Penilaian DMS Snack Des 24.xlsx")
EP = os.path.join(REF, "12. Konsep Penilaian DMS EP Des 24.xlsx")
NP = os.path.join(REF, "12. Konsep Penilaian DMS NP Des 24 (1).xlsx")


def baris(rows, nomor):
    return next(row for row in rows if row["baris_excel"] == nomor)


class SheParserTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.snack_she = core.read_rows(SNACK, "Resume SHE", "she")[2]
        cls.ep_she = core.read_rows(EP, "Resume SHE", "she")[2]
        cls.np_she = core.read_rows(NP, "Resume SHE", "she")[2]
        cls.snack_qc = core.read_rows(SNACK, "Resume QC", "quality")[2]
        cls.snack_prod = core.read_rows(SNACK, "Resume Prod", "produksi")[2]

    def test_pic_tidak_tertukar_dengan_picture_before(self):
        header = [
            "Date", "Picture Before", "PIC", "Category Safety",
            "Category Problem", "Action Plan", "", "Status",
        ]
        cmap = core.map_columns(header)
        self.assertEqual(cmap["foto_before"], 1)
        self.assertEqual(cmap["pic"], 2)
        self.assertEqual(cmap["kategori"], 3)
        self.assertEqual(cmap["category_problem"], 4)
        spans = core.map_columns_span(header, [(6, 7)])
        self.assertEqual(spans["tindakan"], [5, 6])

    def test_workbook_sintetis_membaca_header_gabungan(self):
        from openpyxl import Workbook

        wb = Workbook()
        ws = wb.active
        ws.title = "Resume SHE"
        ws.append(["No", "Date", "LBN Name", "Picture Before", "PIC",
                   "Category Safety", "Category Problem", "Problem Statement",
                   "Action Plan", "", "Status"])
        ws.merge_cells("I1:J1")
        ws.append([1, dt.datetime(2026, 12, 4), "Operator packing", "https://contoh/foto.jpg",
                   "Budi", "Safety", "Unsafe Condition", "Paparan panas", "Correction",
                   "Pasang pelindung", "Close"])
        with tempfile.TemporaryDirectory(prefix="dms-she-parser-") as folder:
            path = os.path.join(folder, "she.xlsx")
            wb.save(path)
            wb.close()
            rows = core.read_rows(path, "Resume SHE", "she")[2]
        row = rows[0]
        self.assertEqual(row["pic"], "Budi")
        self.assertEqual(row["tindakan"], "Correction — Pasang pelindung")
        self.assertEqual(row["extras"]["kategori"], "Safety")
        self.assertEqual(row["extras"]["category_problem"], "Unsafe Condition")
        self.assertEqual(row["extras"]["jenis_paparan"], "Panas")
        self.assertEqual(row["extras"]["operator"], "Operator")
        self.assertEqual(row["status"], "CLOSE")
        self.assertTrue(row["foto"])

    def test_baris_she_operator_dan_non_operator(self):
        operator = baris(self.snack_she, 183)
        self.assertEqual(operator["lbn"], "Operator frying")
        self.assertEqual(operator["masalah"], "Terkena paparan panas")
        self.assertEqual(operator["pic"], "Teknik Snack dan Utility")
        self.assertIn("kebocoran", operator["tindakan"])
        self.assertEqual(operator["extras"]["jenis_paparan"], "Panas")
        self.assertEqual(operator["extras"]["operator"], "Operator")

        non_operator = baris(self.snack_she, 206)
        self.assertEqual(non_operator["lbn"], "Jalan umum dekat area closing mcp")
        self.assertEqual(non_operator["masalah"], "Paparan radiasi")
        self.assertEqual(non_operator["pic"], "Mas dateng Utility")
        self.assertIn("relokasi AC", non_operator["tindakan"])
        self.assertEqual(non_operator["extras"]["jenis_paparan"], "Radiasi")
        self.assertEqual(non_operator["extras"]["operator"], "Non-operator/umum")

        xray = baris(self.snack_she, 268)
        self.assertEqual(xray["extras"]["operator"], "Operator")
        self.assertEqual(xray["extras"]["jenis_paparan"], "Radiasi")

    def test_near_miss_dan_action_plan_tidak_hilang(self):
        row = baris(self.ep_she, 1273)
        self.assertEqual(row["extras"]["near_miss"], "Ya")
        self.assertEqual(row["extras"]["category_problem"], "Unsafe Condition")
        self.assertEqual(row["pic"], "ISS atau GA")
        self.assertIn("nearmiss", row["sebab"])
        self.assertIn("Hati-hati", row["tindakan"])
        self.assertTrue(row["foto"])

        # Area X-ray atau kata operator di action plan saja tidak boleh
        # mengarang jenis paparan/kelompok operator.
        panel = baris(self.ep_she, 80)
        self.assertNotIn("jenis_paparan", panel["extras"])
        bising = baris(self.ep_she, 49)
        self.assertEqual(bising["extras"]["jenis_paparan"], "Bising")
        self.assertEqual(bising["extras"]["operator"], "Non-operator/umum")

        np_row = baris(self.np_she, 73)
        self.assertIn("Correction", np_row["tindakan"])
        self.assertIn("sarung tangan", np_row["tindakan"])
        self.assertEqual(np_row["extras"]["jenis_paparan"], "Panas")
        self.assertEqual(np_row["extras"]["operator"], "Operator")

        near_miss_np = baris(self.np_she, 560)
        self.assertEqual(near_miss_np["extras"]["near_miss"], "Ya")
        self.assertEqual(near_miss_np["extras"]["operator"], "Operator")

        # Salah ketik "nearmis"/"near meas" dan frasa "hampir ..." tetap
        # harus dikenali; sebelumnya semuanya jatuh menjadi "Tidak".
        typo_np = baris(self.np_she, 118)
        self.assertEqual(typo_np["extras"]["near_miss"], "Ya")
        self.assertEqual(typo_np["extras"]["jenis_paparan"], "Panas, Uap")
        self.assertEqual(typo_np["extras"]["operator"], "Operator")
        hampir_np = baris(self.np_she, 941)
        self.assertEqual(hampir_np["extras"]["near_miss"], "Ya")
        typo_snack = baris(self.snack_she, 744)
        self.assertEqual(typo_snack["extras"]["near_miss"], "Ya")
        hampir_ep = baris(self.ep_she, 280)
        self.assertEqual(hampir_ep["extras"]["near_miss"], "Ya")
        self.assertEqual(hampir_ep["extras"]["operator"], "Operator")
        hampir_ep_lain = baris(self.ep_she, 1298)
        self.assertEqual(hampir_ep_lain["extras"]["near_miss"], "Ya")
        packer = baris(self.np_she, 535)
        self.assertEqual(packer["extras"]["operator"], "Operator")

    def test_jenis_paparan_tidak_diambil_dari_penyebab_atau_tindakan(self):
        panas = baris(self.ep_she, 758)
        self.assertEqual(panas["extras"]["jenis_paparan"], "Panas")
        suhu_panas = baris(self.ep_she, 817)
        self.assertEqual(suhu_panas["extras"]["jenis_paparan"], "Panas")
        self.assertEqual(suhu_panas["extras"]["operator"], "Non-operator/umum")

        # "Tersengat Listrik" tetap listrik meskipun akar masalahnya menyebut
        # asap/panas; jenis paparan mengikuti problem statement.
        listrik = baris(self.np_she, 1306)
        self.assertEqual(listrik["extras"]["jenis_paparan"], "Listrik")

    def test_baris_dengan_tanggal_dan_problem_sama_tidak_saling_menimpa(self):
        from openpyxl import Workbook

        wb = Workbook()
        ws = wb.active
        ws.title = "Resume SHE"
        ws.append(["No", "Date", "Shift", "Line", "LBN Name", "Location/ Area",
                   "Category Safety", "Category Problem", "Problem Statement",
                   "RootCause", "Action Plan", "PIC", "Status"])
        ws.append([1, dt.datetime(2026, 12, 4), "1", "-", "-", "Baking", "Safety",
                   "Unsafe Condition", "Terpeleset", "hampir terpeleset", "Bersihkan",
                   "Andi", "Open"])
        ws.append([2, dt.datetime(2026, 12, 4), "1", "-", "-", "Op BwS", "Safety",
                   "Unsafe Condition", "Terpeleset", "nearmiss saat berjalan",
                   "Pasang rambu", "Budi", "Open"])
        with tempfile.TemporaryDirectory(prefix="dms-she-kunci-") as folder:
            path = os.path.join(folder, "she.xlsx")
            wb.save(path)
            wb.close()
            db_lama = core.DB_PATH
            try:
                core.DB_PATH = os.path.join(folder, "uji.sqlite3")
                con = core.connect()
                con.execute(
                    "INSERT INTO sumber(sumber_id,plant,line,divisi,path,sheet) "
                    "VALUES('UJI-SHE','EP','*','she',?,'Resume SHE')", (path,),
                )
                con.commit()
                pertama = core.ingest_file(con, "UJI-SHE", force=True)
                kedua = core.ingest_file(con, "UJI-SHE", force=True)
                rows = [dict(r) for r in con.execute(
                    "SELECT baris_excel,extras FROM kasus WHERE terhapus=0 ORDER BY baris_excel"
                )]
                con.close()
            finally:
                core.DB_PATH = db_lama
        self.assertEqual(pertama["tambah"], 2)
        self.assertEqual((kedua["tambah"], kedua["ubah"]), (0, 0))
        self.assertEqual([r["baris_excel"] for r in rows], [2, 3])
        extras = [__import__("json").loads(r["extras"]) for r in rows]
        self.assertEqual([e["near_miss"] for e in extras], ["Ya", "Ya"])
        self.assertEqual([e["operator"] for e in extras],
                         ["Non-operator/umum", "Operator"])

    def test_status_jatuh_ke_progress_bila_status_kosong(self):
        row = baris(self.snack_she, 557)
        self.assertEqual(row["progress"], "Close")
        self.assertEqual(row["status"], "CLOSE")
        self.assertEqual(row["pic"], "Utility&elektrik")
        self.assertEqual(row["extras"]["jenis_paparan"], "Listrik")

    def test_header_gabungan_qc_dan_produksi_juga_lengkap(self):
        qc = baris(self.snack_qc, 20)
        self.assertEqual(qc["masalah"], "MHM38 long seal bocor")
        self.assertEqual(qc["sebab"], "profil long seal kotor")
        self.assertEqual(qc["tindakan"], "Correction — setting profil long seal")

        produksi = baris(self.snack_prod, 25)
        self.assertEqual(produksi["masalah"], "MHM08 kemasan tidak motong")
        self.assertEqual(produksi["sebab"], "posisi cutting kurang maju")
        self.assertEqual(produksi["tindakan"], "Correction — setting penarik pisau cutting")


if __name__ == "__main__":
    unittest.main(verbosity=2)

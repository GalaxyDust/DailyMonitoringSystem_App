"""Uji isolasi TV/QR: plant berasal dari kredensial, bukan query string."""
from __future__ import annotations

import datetime as dt
import logging.handlers
import json
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "app"))
os.environ.setdefault("DMS_DEMO", "1")
os.environ.setdefault("DMS_SECRET_KEY", "test-tv-qr-security")
# QR berlaku sepanjang hari tanggal sesi (tanpa jam tutup per shift),
# jadi tes aman dijalankan kapan pun.

import dms_core as core  # noqa: E402

_tmp = tempfile.TemporaryDirectory(prefix="dms-tv-test-")
core.DB_PATH = os.path.join(_tmp.name, "dms.sqlite3")

import auth  # noqa: E402
import server  # noqa: E402
import tv_auth  # noqa: E402


class TvQrSecurityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server.app.config.update(TESTING=True)

    def setUp(self):
        con = core.connect()
        con.execute("DELETE FROM absensi")
        con.execute("DELETE FROM sesi")
        con.execute("DELETE FROM audit")
        con.execute("DELETE FROM tv_kredensial")
        con.commit()
        con.close()
        tv_auth.init_tv_auth()
        self.client = server.app.test_client()

    def _state(self, token, plant_query="", line="Line 9"):
        return self.client.get(
            f"/api/state?plant={plant_query}&line={line}&demo=1",
            headers={"X-TV-Token": token},
        )

    def _login(self, role="admin", plant="EP"):
        resp = self.client.post("/api/auth/login", json={
            "role": role, "plant": plant,
            "password": "admin123",
        })
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        return resp.get_json()["csrf"]

    def test_01_state_tanpa_token_dengan_plant_dibuka(self):
        # Display TV terbuka: tanpa token, ?plant= yang sah langsung dilayani.
        resp = self.client.get("/api/state?plant=EP&line=Line%209")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "EP")
        # Tanpa plant dan tanpa kredensial tetap ditolak (tidak menebak plant).
        self.assertEqual(self.client.get("/api/state").status_code, 401)

    def test_47_tv_tanpa_token_langsung_tampil(self):
        # Tampilan TV tidak lagi dikunci token: tampil berdasar plant/line URL.
        resp = self.client.get("/tv?plant=EP&line=Line%209")
        self.assertEqual(resp.status_code, 200)
        body = resp.get_data(as_text=True)
        self.assertIn('window.DMS_TV_PLANT = "EP"', body)
        self.assertIn('window.DMS_TV_TOKEN = ""', body)
        self.assertNotIn("Akses TV DMS", body)
        # URL TV lama bertoken habis/salah tidak ikut terkunci.
        resp = self.client.get("/tv?token=salah&plant=EP&line=Line%209")
        self.assertEqual(resp.status_code, 200)
        self.assertIn('window.DMS_TV_PLANT = "EP"', resp.get_data(as_text=True))
        # Tanpa parameter apa pun tetap tampil (plant default pertama).
        self.assertEqual(self.client.get("/tv").status_code, 200)
        # Mutasi tetap terproteksi walau tampilan terbuka.
        state = self._state("tv-ep-123").get_json()
        self.assertEqual(self.client.post("/api/sync", json={}).status_code, 401)
        resp = self.client.post("/api/konfirmasi", json={
            "line": "Line 9", "sesi_id": state["sesi"]["sesi_id"],
        })
        self.assertEqual(resp.status_code, 401)

    def test_48_password_dashboard_berlaku_sebagai_password_tv(self):
        # Password TV adalah password dashboard akun plant terkait: hint
        # plant dari perangkat TV menentukan plantnya (demo semua admin123).
        resp = self.client.post("/api/sync", json={}, headers={
            "X-TV-Token": "admin123", "X-TV-Plant": "EP",
        })
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "EP")
        resp = self.client.post("/api/sync", json={}, headers={
            "X-TV-Token": "bukan-password", "X-TV-Plant": "EP",
        })
        self.assertEqual(resp.status_code, 401)

    def test_48b_tl_ganti_password_sendiri_ikut_mengganti_password_tv(self):
        csrf = self._login("tl", "EP")
        headers = {"X-CSRF-Token": csrf}
        resp = self.client.post("/api/auth/password-saya", json={
            "lama": "salah", "baru": "tv-ep-baru-123",
        }, headers=headers)
        self.assertEqual(resp.status_code, 400)
        resp = self.client.post("/api/auth/password-saya", json={
            "lama": "admin123", "baru": "pendek",
        }, headers=headers)
        self.assertEqual(resp.status_code, 400)
        resp = self.client.post("/api/auth/password-saya", json={
            "lama": "admin123", "baru": "tv-ep-baru-123",
        }, headers=headers)
        self.assertEqual(resp.status_code, 200)
        # Password baru TL EP kini sah sebagai password TV plant EP.
        resp = self.client.post("/api/sync", json={}, headers={
            "X-TV-Token": "tv-ep-baru-123", "X-TV-Plant": "EP",
        })
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "EP")
        # Login TL mengikuti password baru; yang lama ditolak.
        tamu = server.app.test_client()
        resp = tamu.post("/api/auth/login", json={
            "role": "tl", "plant": "EP", "password": "admin123",
        })
        self.assertEqual(resp.status_code, 401)
        resp = tamu.post("/api/auth/login", json={
            "role": "tl", "plant": "EP", "password": "tv-ep-baru-123",
        })
        self.assertEqual(resp.status_code, 200)
        # Pulihkan password demo TL EP agar test lain tidak terpengaruh.
        from werkzeug.security import generate_password_hash
        con = core.connect()
        con.execute(
            "UPDATE akun SET password_hash=? WHERE role='tl' AND plant='EP'",
            (generate_password_hash("admin123"),),
        )
        con.commit(); con.close()

    def test_49_qr_produksi_tanpa_master_bisa_diisi_dan_mendaftarkan_nama(self):
        # Mode produksi dengan master pegawai NP kosong: link QR tetap bisa
        # diisi, dan nama yang diketik langsung terdaftar (roster + master).
        self._login("admin", "NP")
        hari_ini = dt.date.today().isoformat()
        lama = os.environ.get("DMS_DEMO")
        os.environ["DMS_DEMO"] = "0"
        try:
            resp = self.client.get(
                f"/api/dashboard/absensi?plant=NP&line=*&tanggal={hari_ini}&shift=1"
            )
            self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
            data = resp.get_json()
            self.assertEqual(data["total"], 0)
            token = data["sesi"]["token"]

            html = self.client.get(f"/s/{token}").get_data(as_text=True)
            self.assertIn("CATAT KEHADIRAN SAYA", html)
            self.assertNotIn("MASTER PEGAWAI BELUM DIISI",
                             html.split("Ringkasan sesi")[0])

            resp = self.client.post("/api/absensi", json={
                "token": token, "nama": "Karyawan Januari",
                "bagian": "PRODUKSI", "status": "hadir", "perangkat": "QR sesi",
            })
            self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))

            # Nama langsung masuk roster sesi (typeahead menemukannya).
            saran = self.client.get(f"/api/absensi/nama?token={token}&q=KA")
            self.assertIn({"nama": "KARYAWAN JANUARI", "bagian": "PRODUKSI"},
                          saran.get_json()["nama"])
        finally:
            if lama is None:
                os.environ.pop("DMS_DEMO", None)
            else:
                os.environ["DMS_DEMO"] = lama
        con = core.connect()
        ada = con.execute(
            "SELECT plant,line,bagian,aktif FROM pegawai "
            "WHERE plant='NP' AND UPPER(nama)='KARYAWAN JANUARI'"
        ).fetchone()
        con.close()
        self.assertIsNotNone(ada)
        self.assertEqual((ada["line"], ada["bagian"], ada["aktif"]),
                         ("*", "PRODUKSI", 1))

        # Jalur TV (bukan QR) tetap menolak nama yang tidak terdaftar.
        resp = self.client.post(
            "/api/absensi",
            json={"line": "*", "nama": "Hantu Uji49", "status": "hadir"},
            headers={"X-TV-Token": "tv-ep-123"},
        )
        self.assertEqual(resp.status_code, 404)

    def test_01b_me_demo_memberi_hint_akun_bawaan(self):
        # Hint password demo berasal dari server (akun yang hash-nya terbukti
        # cocok), bukan tebakan rumus di frontend.
        data = self.client.get("/api/auth/me").get_json()
        self.assertTrue(data["demo"])
        hint = {(h["role"], h["plant"]): h["password"] for h in data["demo_akun"]}
        self.assertEqual(hint[("pdca", "Snack")], "admin123")
        self.assertEqual(hint[("tl", "EP")], "admin123")
        self.assertEqual(hint[("pdca", "Dairy")], hint[("tl", "NP")])
        # Di luar mode demo tidak ada hint yang dibocorkan.
        lama = os.environ.get("DMS_DEMO")
        os.environ["DMS_DEMO"] = "0"
        try:
            data = self.client.get("/api/auth/me").get_json()
            self.assertEqual(data["demo_akun"], [])
        finally:
            if lama is None:
                os.environ.pop("DMS_DEMO", None)
            else:
                os.environ["DMS_DEMO"] = lama

    def test_02_plant_diambil_dari_token_bukan_query(self):
        resp = self._state("tv-snack-123", "EP")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "Snack")
        resp = self._state("tv-ep-123", "Snack")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "EP")

    def test_03_state_tidak_membocorkan_sumber_plant_lain(self):
        resp = self._state("tv-ep-123", "Snack")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        halaman = json.dumps(data["halaman"])
        self.assertNotIn("DEMO-SNACK", halaman)
        self.assertNotIn("DEMO-NP", halaman)
        self.assertNotIn("DEMO-DAIRY", halaman)

    def test_03b_line_di_luar_master_ditolak(self):
        self.assertEqual(self._state("tv-ep-123", line="Line 99").status_code, 400)

    def test_03c_tv_punya_tab_dan_polling_revisi(self):
        self.client.get("/tv?token=tv-ep-123&line=Line%209")
        html = self.client.get("/tv?line=Line%209").get_data(as_text=True)
        self.assertIn('id="tv-tabs"', html)
        self.assertIn("tv.css?v=18", html)
        resp_js = self.client.get("/static/tv.js")
        js = resp_js.get_data(as_text=True)
        resp_js.close()
        self.assertIn("const TAB_LABEL", js)
        self.assertIn("function pagePapan", js)
        self.assertIn("BOARD_LABEL", js)
        self.assertIn("baru.revisi !== S.revisi", js)
        self.assertIn("setInterval(() => load(true), 10000)", js)
        resp_css = self.client.get("/static/tv.css")
        css = resp_css.get_data(as_text=True)
        resp_css.close()
        self.assertNotIn("Kalam", css)
        self.assertNotIn("cursive", css)
        self.assertIn(".papan-cols", css)

    def test_03d_pemilih_tv_hanya_memuat_plant_dan_line(self):
        resp = self.client.get("/api/tv/targets")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["ok"])
        self.assertTrue(data["plants"])
        teks = json.dumps(data)
        self.assertNotIn("token", teks.lower())
        self.assertNotIn("kasus", teks.lower())

    def test_03e_token_tv_harus_cocok_dengan_plant_pilihan(self):
        resp = self.client.post(
            "/tv/auth", data={"token": "tv-ep-123", "plant": "Snack", "line": "*"},
        )
        self.assertEqual(resp.status_code, 403)
        self.assertIn("bukan Snack", resp.get_data(as_text=True))
        resp = self.client.post(
            "/tv/auth", data={"token": "tv-ep-123", "plant": "EP", "line": "*"},
        )
        self.assertEqual(resp.status_code, 302)

    def test_03e2_tv_auth_json_sukses_memasang_cookie_dan_redirect(self):
        resp = self.client.post(
            "/tv/auth", data={"token": "tv-ep-123", "plant": "EP", "line": "*"},
            headers={"Accept": "application/json"},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["ok"])
        self.assertTrue(data["redirect"].startswith("/tv"))
        self.assertIn("dms_tv=tv-ep-123", resp.headers.get("Set-Cookie", ""))

    def test_03e3_tv_auth_json_error_inline_tanpa_halaman_baru(self):
        resp = self.client.post(
            "/tv/auth", data={"token": "tv-ep-123", "plant": "Snack", "line": "*"},
            headers={"Accept": "application/json"},
        )
        self.assertEqual(resp.status_code, 403)
        data = resp.get_json()
        self.assertFalse(data["ok"])
        self.assertIn("bukan Snack", data["pesan"])
        resp = self.client.post(
            "/tv/auth", data={"token": "salah", "plant": "EP", "line": "*"},
            headers={"Accept": "application/json"},
        )
        self.assertEqual(resp.status_code, 401)
        self.assertFalse(resp.get_json()["ok"])

    def test_03f_kpi_proses_hanya_dari_sel_yang_ada(self):
        path = os.path.join(
            ROOT, "docs", "reference", "12. Konsep Penilaian DMS Snack Des 24.xlsx"
        )
        data = {x["label"]: x for x in core.baca_kpi_proses(path, None, "produksi")}
        self.assertAlmostEqual(data["Yield RM"]["target"], 0.983)
        self.assertAlmostEqual(data["Yield PM"]["target"], 0.99)
        self.assertAlmostEqual(data["OEE"]["target"], 0.7628)
        self.assertEqual(data["Man Power"]["real"], 45)
        self.assertNotIn("OFRO", data)  # selnya #VALUE!, jangan dikarang

    def test_03g_dashboard_kpi_memakai_target_workbook(self):
        self._login("admin", "Snack")
        tanggal = self._state("tv-snack-123").get_json()["tanggal"]
        resp = self.client.get(
            f"/api/dashboard/kpi?plant=Snack&line=Line%209&tanggal={tanggal}&shift=1"
        )
        self.assertEqual(resp.status_code, 200)
        produksi = next(p for p in resp.get_json()["pilar"] if p["key"] == "produksi")
        target = {row["item"]: row["target"] for row in produksi["kpi"]}
        self.assertEqual(target["Yield RM E2E %"], "98,3%")
        self.assertEqual(target["Yield PM %"], "99,0%")
        self.assertEqual(target["OEE %"], "76,3%")
        self.assertEqual(target["Man Power Standart"], "45")
        self.assertNotIn("96,0", target.values())
        self.assertNotIn("97,0", target.values())

    def test_03_cookie_tv_juga_tidak_memercayai_plant_query(self):
        resp = self.client.get("/tv?token=tv-ep-123&line=Line%209")
        self.assertEqual(resp.status_code, 302)
        resp = self.client.get("/api/state?plant=Snack&line=Line%209&demo=1")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "EP")

    def test_03h_kpi_proses_realisasi_tampil_di_harian(self):
        # Realisasi proses dari workbook (snapshot kpi_proses.real) tampil di
        # kolom Harian; statusnya dibandingkan ke target bila arahnya jelas.
        self._login("admin", "EP")
        con = core.connect()
        con.execute("DELETE FROM kpi_proses WHERE plant='EP' AND divisi='produksi'")
        con.execute(
            "INSERT INTO kpi_proses(plant,divisi,label,target,real,satuan,urutan,sumber_id,diubah_pada) "
            "VALUES('EP','produksi','Yield RM',0.9,0.85,'persen',0,'UJI','2026-01-01 00:00:00')"
        )
        con.execute(
            "INSERT INTO kpi_proses(plant,divisi,label,target,real,satuan,urutan,sumber_id,diubah_pada) "
            "VALUES('EP','produksi','Man Power',45,40,'orang',4,'UJI','2026-01-01 00:00:00')"
        )
        con.commit()
        con.close()
        resp = self.client.get("/api/dashboard/kpi?plant=EP&tanggal=2026-12-22&shift=*")
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        produksi = next(p for p in resp.get_json()["pilar"] if p["key"] == "produksi")
        grid = {row["item"]: row for row in produksi["kpi"]}
        # Di bawah target (arah naik): 85,0% merah; periode lain tetap "—".
        self.assertEqual(grid["Yield RM E2E %"]["vals"][3], {"v": "85,0%", "st": 1})
        self.assertEqual(grid["Yield RM E2E %"]["vals"][0], {"v": "—", "st": 3})
        # Man Power tanpa arah target baku: snapshot netral st4.
        self.assertEqual(grid["Man Power Standart"]["vals"][3], {"v": "40", "st": 4})
        con = core.connect()
        con.execute(
            "DELETE FROM kpi_proses WHERE plant='EP' AND divisi='produksi' "
            "AND label IN ('Yield RM','Man Power')"
        )
        con.commit()
        con.close()

    def test_04_qr_hanya_mengubah_sesinya_sendiri(self):
        state = self._state("tv-ep-123", "Snack").get_json()
        token = state["sesi"]["token"]
        resp = self.client.post("/api/absensi", json={
            "token": token, "nama": "Dhani", "status": "sakit", "plant": "Snack",
        })
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "EP")
        con = core.connect()
        row = con.execute(
            "SELECT s.plant, a.status FROM absensi a JOIN sesi s ON s.sesi_id=a.sesi_id "
            "WHERE s.token=? AND a.nama='DHANI'", (token,),
        ).fetchone()
        con.close()
        self.assertEqual((row["plant"], row["status"]), ("EP", "sakit"))
        # Token QR bukan kredensial TV.
        self.assertEqual(self._state(token).status_code, 401)

    def test_04b_nama_dari_qr_tidak_peka_huruf_besar(self):
        state = self._state("tv-ep-123").get_json()
        token = state["sesi"]["token"]
        resp = self.client.post("/api/absensi", json={
            "token": token, "nama": "dhani", "status": "izin",
        })
        self.assertEqual(resp.status_code, 200)
        con = core.connect()
        row = con.execute(
            "SELECT a.nama, a.status FROM absensi a JOIN sesi s ON s.sesi_id=a.sesi_id "
            "WHERE s.token=? AND a.nama='DHANI'", (token,),
        ).fetchone()
        con.close()
        self.assertEqual((row["nama"], row["status"]), ("DHANI", "izin"))

    def test_04c_nama_dan_bagian_disimpan_kapital(self):
        state = self._state("tv-ep-123").get_json()
        token = state["sesi"]["token"]
        resp = self.client.post("/api/absensi", json={
            "token": token, "nama": "dhani", "bagian": "quality",
            "status": "izin",
        })
        self.assertEqual(resp.status_code, 200)
        con = core.connect()
        row = con.execute(
            "SELECT a.nama, a.bagian, a.status FROM absensi a "
            "JOIN sesi s ON s.sesi_id=a.sesi_id WHERE s.token=? AND a.nama='DHANI'",
            (token,),
        ).fetchone()
        con.close()
        self.assertEqual((row["nama"], row["bagian"], row["status"]),
                         ("DHANI", "QUALITY", "izin"))
        # Saran nama memakai huruf kapital dan membawa bagian dari sesi.
        saran = self.client.get(
            f"/api/absensi/nama?token={token}&q=dh"
        )
        self.assertEqual(saran.status_code, 200)
        self.assertIn({"nama": "DHANI", "bagian": "QUALITY"}, saran.get_json()["nama"])
        # Klien lama tanpa bagian tidak boleh menimpa departemen master.
        lagi = self.client.post("/api/absensi", json={
            "token": token, "nama": "DHANI", "status": "hadir",
        })
        self.assertEqual(lagi.status_code, 200)
        con = core.connect()
        row = con.execute(
            "SELECT bagian FROM absensi a JOIN sesi s ON s.sesi_id=a.sesi_id "
            "WHERE s.token=? AND a.nama='DHANI'", (token,),
        ).fetchone()
        con.close()
        self.assertEqual(row["bagian"], "QUALITY")
        # Bagian yang tidak dikenal ditolak, bukan disimpan sembarang.
        salah = self.client.post("/api/absensi", json={
            "token": token, "nama": "Rani", "bagian": "MARKETING", "status": "hadir",
        })
        self.assertEqual(salah.status_code, 400)

    def test_04d_typeahead_hanya_setelah_dua_huruf(self):
        state = self._state("tv-ep-123").get_json()
        token = state["sesi"]["token"]
        kosong = self.client.get(f"/api/absensi/nama?token={token}&q=d")
        self.assertEqual(kosong.status_code, 200)
        self.assertEqual(kosong.get_json()["nama"], [])
        hasil = self.client.get(f"/api/absensi/nama?token={token}&q=an")
        self.assertEqual(hasil.status_code, 200)
        nama = hasil.get_json()["nama"]
        self.assertTrue(0 < len(nama) <= 8)
        self.assertTrue(all(x["nama"].isupper() for x in nama))
        self.assertIn("DHANI", [x["nama"] for x in nama])
        # Token tidak sah tidak boleh membuka saran nama.
        self.assertEqual(
            self.client.get("/api/absensi/nama?token=palsu&q=dh").status_code, 404
        )
        html = self.client.get(f"/s/{token}").get_data(as_text=True)
        self.assertIn("Bagian / departemen", html)
        self.assertIn("/api/absensi/nama", html)
        self.assertNotIn("DHANI", html)  # daftar lengkap tidak dikirim ke halaman publik

    def test_04e_qr_tetap_buka_sepanjang_hari(self):
        # Env batas lama (00:00) diabaikan: QR terbuka sepanjang hari sesi.
        from unittest.mock import patch
        with patch.dict(os.environ, {"DMS_QR_BATAS_SHIFT_1": "00:00"}):
            state = self._state("tv-ep-123").get_json()
            token = state["sesi"]["token"]
            self.assertTrue(state["qr_aktif"])
            self.assertEqual(state["sesi"]["qr_expires_at"][11:], "23:59:59")
            self.assertEqual(self.client.get(f"/s/{token}").status_code, 200)
            self.assertEqual(self.client.get(
                f"/api/absensi/nama?token={token}&q=dh"
            ).status_code, 200)

    def test_04f_batas_qr_akhir_hari_semua_shift(self):
        from unittest.mock import patch
        with patch.dict(os.environ, {
            "DMS_QR_BATAS_SHIFT_1": "10:00",
            "DMS_QR_BATAS_SHIFT_2": "18:30",
        }):
            # Env lama diabaikan: semua shift berakhir 23:59:59 tanggal sesi.
            for shift in ("1", "2", "3"):
                self.assertEqual(
                    tv_auth.expiry_qr("2026-12-09", shift), "2026-12-09 23:59:59"
                )

    def test_04g_qr_aktif_sampai_akhir_hari(self):
        # Expiry kolom lama (10:00) tidak menutup QR pada hari yang sama.
        sesi = {
            "tanggal": "2026-12-09", "shift": "1",
            "qr_expires_at": "2026-12-09 10:00:00", "qr_revoked_at": None,
        }
        self.assertTrue(tv_auth.qr_aktif(sesi, dt.datetime(2026, 12, 9, 15, 0)))
        self.assertTrue(tv_auth.qr_aktif(sesi, dt.datetime(2026, 12, 9, 23, 59)))
        self.assertFalse(tv_auth.qr_aktif(sesi, dt.datetime(2026, 12, 10, 0, 0)))

    def test_05_qr_kedaluwarsa_ditolak(self):
        token = self._state("tv-ep-123").get_json()["sesi"]["token"]
        con = core.connect()
        # Isi kolom expiry berjam lama tidak lagi menutup QR di tengah hari:
        # QR tanggal hari ini tetap terbuka sampai akhir hari.
        con.execute("UPDATE sesi SET qr_expires_at='2000-01-01 00:00:00' WHERE token=?", (token,))
        con.commit()
        self.assertEqual(self.client.get(f"/s/{token}").status_code, 200)
        # Kedaluwarsa kini berarti tanggal sesi bukan lagi hari ini (QR kemarin).
        con.execute("UPDATE sesi SET tanggal='2000-01-01' WHERE token=?", (token,))
        con.commit()
        con.close()
        resp = self.client.post("/api/absensi", json={
            "token": token, "nama": "Dhani", "status": "hadir",
        })
        self.assertEqual(resp.status_code, 410)
        self.assertEqual(self.client.get(f"/s/{token}").status_code, 410)

    def test_06_konfirmasi_qr_tidak_bisa_pindah_plant(self):
        token = self._state("tv-snack-123").get_json()["sesi"]["token"]
        resp = self.client.post("/api/konfirmasi", json={"token": token, "plant": "EP"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "Snack")
        self.assertEqual(self.client.post(
            "/api/konfirmasi", json={"token": token}
        ).status_code, 409)

    def test_07_absensi_tanpa_tv_atau_qr_ditolak(self):
        resp = self.client.post("/api/absensi", json={
            "nama": "Dhani", "status": "hadir", "plant": "EP", "line": "Line 9",
        })
        self.assertEqual(resp.status_code, 401)

    def test_08_dashboard_legacy_state_tetap_terkunci_plant(self):
        self._login("admin", "EP")
        resp = self.client.get("/api/state?plant=Snack&line=Line%209&demo=1")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["plant"], "EP")
        resp = self.client.get("/api/admin?plant=Snack")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["sumber"])
        self.assertEqual({row["plant"] for row in data["sumber"]}, {"EP"})

    def test_09_sync_tidak_bisa_memakai_sumber_plant_lain(self):
        csrf = self._login("admin", "EP")
        resp = self.client.post(
            "/api/sync", json={"sumber_id": "SN-SHE"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 404)
        resp = self.client.post("/api/sync", json={"sumber_id": "EP-SHE"})
        self.assertEqual(resp.status_code, 403)

    def test_10_buka_sesi_tidak_bisa_pindah_plant(self):
        csrf = self._login("admin", "EP")
        resp = self.client.post("/api/buka", json={"plant": "Snack", "line": "Line 9"})
        self.assertEqual(resp.status_code, 403)
        resp = self.client.post(
            "/api/buka", json={"plant": "Snack", "line": "Line 9", "alasan": "uji"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        con = core.connect()
        plants = {r["plant"] for r in con.execute("SELECT plant FROM sesi")}
        con.close()
        self.assertEqual(plants, {"EP"})

    def test_11_rotasi_token_admin_csrf_dan_token_lama_mati(self):
        csrf = self._login("admin", "EP")
        resp = self.client.post("/api/dashboard/tv-tokens/rotasi", json={})
        self.assertEqual(resp.status_code, 403)
        resp = self.client.post(
            "/api/dashboard/tv-tokens/rotasi", json={},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        token = resp.get_json()["token"]
        anonim = server.app.test_client()
        self.assertEqual(anonim.get(
            "/api/state?line=Line%209", headers={"X-TV-Token": "tv-ep-123"}
        ).status_code, 401)
        self.assertEqual(anonim.get(
            "/api/state?line=Line%209", headers={"X-TV-Token": token}
        ).status_code, 200)

    def test_12_dashboard_tv_tidak_berulang_redirect(self):
        self._login("admin", "EP")
        pertama = self.client.get("/tv?line=Line%209")
        self.assertEqual(pertama.status_code, 302)
        kedua = self.client.get("/tv?line=Line%209")
        self.assertEqual(kedua.status_code, 200)
        html = kedua.get_data(as_text=True)
        self.assertIn("window.DMS_TV_TOKEN", html)
        token = html.split("window.DMS_TV_TOKEN = ", 1)[1].split(";", 1)[0]
        token = json.loads(token)
        state = self.client.get(
            "/api/state?line=Line%209", headers={"X-TV-Token": token}
        )
        self.assertEqual(state.status_code, 200)
        self.assertEqual(state.get_json()["plant"], "EP")

    def test_13_token_dicabut_tidak_hidup_lagi_setelah_init(self):
        csrf = self._login("admin", "EP")
        resp = self.client.post(
            "/api/dashboard/tv-tokens/rotasi", json={},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        tv_auth.init_tv_auth()
        anonim = server.app.test_client()
        self.assertEqual(anonim.get(
            "/api/state?line=Line%209", headers={"X-TV-Token": "tv-ep-123"}
        ).status_code, 401)

    def test_14_respons_sensitif_no_store(self):
        resp = self._state("tv-ep-123")
        self.assertEqual(resp.headers.get("Cache-Control"), "no-store")
        self.assertEqual(resp.headers.get("Referrer-Policy"), "no-referrer")
        self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")

    def test_15_dashboard_menolak_line_luar_master(self):
        self._login("admin", "EP")
        resp = self.client.get(
            "/api/dashboard/ringkasan?plant=EP&line=Line%20999&tanggal=2026-12-03"
        )
        self.assertEqual(resp.status_code, 400)
        resp = self.client.get(
            "/api/dashboard/ringkasan?plant=Snack&line=Line%209&tanggal=2026-12-03"
        )
        self.assertEqual(resp.status_code, 403)
        resp = self.client.get(
            "/api/dashboard/ringkasan?plant=EP&line=Line%209&tanggal=2026-12-03&shift=4"
        )
        self.assertEqual(resp.status_code, 400)

    def test_16_absensi_dashboard_terikat_shift(self):
        csrf = self._login("pdca", "EP")
        satu = self.client.get(
            "/api/dashboard/absensi?plant=EP&line=Line%209&tanggal=2026-12-03&shift=1"
        ).get_json()
        dua = self.client.get(
            "/api/dashboard/absensi?plant=EP&line=Line%209&tanggal=2026-12-03&shift=2"
        ).get_json()
        self.assertNotEqual(satu["sesi"]["sesi_id"], dua["sesi"]["sesi_id"])
        self.assertEqual((satu["shift"], dua["shift"]), ("1", "2"))
        resp = self.client.post(
            "/api/dashboard/absensi/status",
            json={"plant": "EP", "line": "Line 9", "tanggal": "2026-12-03",
                  "shift": "2", "nama": "Dhani", "status": "sakit"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        con = core.connect()
        rows = con.execute(
            "SELECT s.shift, a.status FROM absensi a JOIN sesi s ON s.sesi_id=a.sesi_id "
            "WHERE a.nama='DHANI' AND s.tanggal='2026-12-03' AND s.line='Line 9'"
        ).fetchall()
        con.close()
        status = {r["shift"]: r["status"] for r in rows}
        self.assertEqual(status.get("1"), "belum pasti")
        self.assertEqual(status.get("2"), "sakit")

    def test_16b_sesi_baru_belum_pasti_dan_qr_berbeda_per_hari(self):
        # Roster sesi baru berstatus "belum pasti" sampai dikonfirmasi, dan
        # QR terikat sesi (tanggal) sehingga hari berikutnya tokennya berbeda.
        csrf = self._login("pdca", "EP")
        hari1 = self.client.get(
            "/api/dashboard/absensi?plant=EP&line=Line%209&tanggal=2026-12-03&shift=1"
        ).get_json()
        hari2 = self.client.get(
            "/api/dashboard/absensi?plant=EP&line=Line%209&tanggal=2026-12-04&shift=1"
        ).get_json()
        self.assertNotEqual(hari1["sesi"]["token"], hari2["sesi"]["token"])
        self.assertNotEqual(hari1["sesi"]["sesi_id"], hari2["sesi"]["sesi_id"])
        self.assertTrue(hari1["nama"])
        self.assertTrue(all(n["status"] == "belum pasti" for n in hari1["nama"]))
        # Tandai satu pengecualian lalu konfirmasi: sisa "belum pasti" -> hadir.
        resp = self.client.post(
            "/api/dashboard/absensi/status",
            json={"plant": "EP", "line": "Line 9", "tanggal": "2026-12-03",
                  "shift": "1", "nama": "Dhani", "status": "sakit"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        resp = self.client.post(
            "/api/dashboard/absensi/konfirmasi",
            json={"plant": "EP", "line": "Line 9", "tanggal": "2026-12-03", "shift": "1"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        terkunci = self.client.get(
            "/api/dashboard/absensi?plant=EP&line=Line%209&tanggal=2026-12-03&shift=1"
        ).get_json()
        status = {n["nama"]: n["status"] for n in terkunci["nama"]}
        self.assertEqual(status["DHANI"], "sakit")
        self.assertTrue(terkunci["dikonfirmasi"])
        self.assertEqual(terkunci["hitung"]["belum pasti"], 0)
        # Buka ulang hanya admin: TL ditolak, PDCA diterima dengan alasan.
        csrf_tl = self._login("tl", "EP")
        resp = self.client.post(
            "/api/dashboard/absensi/buka",
            json={"plant": "EP", "line": "Line 9", "tanggal": "2026-12-03",
                  "shift": "1", "alasan": "koreksi status"},
            headers={"X-CSRF-Token": csrf_tl},
        )
        self.assertEqual(resp.status_code, 403)
        csrf_pdca = self._login("pdca", "EP")
        resp = self.client.post(
            "/api/dashboard/absensi/buka",
            json={"plant": "EP", "line": "Line 9", "tanggal": "2026-12-03",
                  "shift": "1", "alasan": "koreksi status"},
            headers={"X-CSRF-Token": csrf_pdca},
        )
        self.assertEqual(resp.status_code, 200)

    def test_17_line_tanpa_kasus_tetap_dari_master(self):
        self._login("admin", "EP")
        resp = self.client.get(
            "/api/dashboard/lini?plant=EP&tanggal=2000-01-01&shift=*"
        )
        self.assertEqual(resp.status_code, 200)
        lines = resp.get_json()["lines"]
        self.assertEqual({x["line"] for x in lines}, {"Line 9", "Line 10"})
        self.assertTrue(all(x["status"] == "belum_diisi" for x in lines))
        self.assertTrue(all(x["kpi"]["total"] == 0 for x in lines))

    def test_17b_sinkron_terakhir_dihitung_per_line(self):
        # sinkron_terakhir kartu lini berasal dari sumber line itu sendiri,
        # bukan nilai maksimum seluruh plant untuk semua kartu.
        self._login("admin", "EP")
        con = core.connect()
        con.execute(
            "INSERT OR REPLACE INTO sumber(sumber_id,plant,line,divisi,path,sheet,status,sinkron_terakhir) "
            "VALUES('DEMO-UJI9','EP','Line 9','she','uji.xlsx','Sheet1','aktif','2027-05-05 05:05:05')"
        )
        con.commit()
        con.close()
        resp = self.client.get("/api/dashboard/lini?plant=EP&tanggal=2000-01-01&shift=*")
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        per_line = {x["line"]: x["sinkron_terakhir"] for x in resp.get_json()["lines"]}
        self.assertEqual(per_line["Line 9"], "2027-05-05 05:05:05")
        self.assertNotEqual(per_line["Line 10"], "2027-05-05 05:05:05")
        con = core.connect()
        con.execute("DELETE FROM sumber WHERE sumber_id='DEMO-UJI9'")
        con.commit()
        con.close()

    def test_18_roster_production_tidak_memakai_nama_demo(self):
        from unittest.mock import patch
        con = core.connect()
        con.execute("DELETE FROM pegawai WHERE plant='EP'")
        con.execute("INSERT INTO pegawai(plant,line,nama) VALUES('EP','Line 9','ANDI')")
        con.execute("INSERT INTO pegawai(plant,line,nama) VALUES('EP','*','SARI')")
        con.commit()
        with patch.dict(os.environ, {"DMS_DEMO": "0"}):
            self.assertEqual(
                set(core.roster_sesi(con, "EP", "Line 9")), {"ANDI", "SARI"}
            )
            self.assertEqual(core.roster_sesi(con, "EP", "Line 10"), ["SARI"])
        con.execute("DELETE FROM pegawai WHERE plant='EP'")
        con.commit()
        con.close()

    def test_18b_migrasi_nama_lama_menjadi_kapital(self):
        import auth
        con = core.connect()
        con.execute("DELETE FROM pegawai WHERE plant='EP'")
        con.execute(
            "INSERT INTO pegawai(plant,line,nama) VALUES('EP','Line 9','budi')"
        )
        con.execute(
            "INSERT INTO sesi(sesi_id,plant,line,tanggal,shift,token,mode) "
            "VALUES('migrasi-uji','EP','Line 9','2026-12-09','1','tok-migrasi','demo')"
        )
        con.execute(
            "INSERT INTO absensi(sesi_id,nama,status) VALUES('migrasi-uji','budi','hadir')"
        )
        con.commit()
        auth.init_schema(con)
        pegawai = con.execute(
            "SELECT nama FROM pegawai WHERE plant='EP' AND line='Line 9'"
        ).fetchone()
        absen = con.execute(
            "SELECT nama FROM absensi WHERE sesi_id='migrasi-uji'"
        ).fetchone()
        con.execute("DELETE FROM absensi WHERE sesi_id='migrasi-uji'")
        con.execute("DELETE FROM sesi WHERE sesi_id='migrasi-uji'")
        con.execute("DELETE FROM pegawai WHERE plant='EP'")
        con.commit()
        con.close()
        self.assertEqual(pegawai["nama"], "BUDI")
        self.assertEqual(absen["nama"], "BUDI")

    def test_19_halaman_qr_hanya_absensi_sesi(self):
        state = self._state("tv-ep-123", line="Line 9").get_json()
        token = state["sesi"]["token"]
        resp = self.client.get(f"/s/{token}")
        self.assertEqual(resp.status_code, 200)
        html = resp.get_data(as_text=True)
        # Halaman publik QR tidak boleh membocorkan daftar nama. Peserta
        # mengetik namanya sendiri; ringkasan angka tetap tersedia.
        self.assertIn("Catat kehadiran saya", html)
        self.assertIn("tidak menampilkan daftar nama", html)
        self.assertIn("Shift 1", html)
        self.assertNotIn("Daftar kehadiran", html)
        self.assertNotIn("DHANI", html)
        self.assertNotIn('href="/admin"', html)
        self.assertNotIn('href="/"', html)

    def test_19b_layar_tv_tidak_merender_nama_pegawai(self):
        resp_js = self.client.get("/static/tv.js")
        js = resp_js.get_data(as_text=True)
        resp_js.close()
        self.assertIn("DAFTAR NAMA TIDAK DITAMPILKAN", js)
        self.assertNotIn("a.nama", js)
        self.assertNotIn("dataset.nama", js)
        self.assertNotIn("chip", js)
        # Bukan hanya disembunyikan di DOM: API TV juga tidak mengirim nama.
        state = self._state("tv-ep-123").get_json()
        self.assertNotIn("nama", state["absensi"])
        self.assertEqual(state["absensi"]["total"], 28)

    def test_20_qr_kemarin_tidak_berlaku_hari_ini(self):
        state = self._state("tv-ep-123", line="Line 9").get_json()
        token = state["sesi"]["token"]
        con = core.connect()
        con.execute(
            "UPDATE sesi SET tanggal='2000-01-01', qr_expires_at='2999-01-01 00:00:00' "
            "WHERE token=?", (token,),
        )
        con.commit()
        con.close()
        self.assertEqual(self.client.get(f"/s/{token}").status_code, 410)
        resp = self.client.post("/api/absensi", json={
            "token": token, "nama": "Dhani", "status": "hadir",
        })
        self.assertEqual(resp.status_code, 410)

    def test_20d_token_qr_berbeda_antar_tanggal(self):
        hari_ini = self._state("tv-ep-123", line="Line 9").get_json()
        besok = (dt.date.fromisoformat(hari_ini["hari_ini"]) + dt.timedelta(days=1)).isoformat()
        besok_state = self._state("tv-ep-123", line="Line 9").get_json()
        # Sesi hari ini memakai token sendiri; sesi tanggal lain tidak pernah
        # mewarisi token tersebut.
        resp = self.client.get(
            f"/api/state?line=Line%209&demo=1&tanggal={besok}&shift=1",
            headers={"X-TV-Token": "tv-ep-123"},
        )
        self.assertEqual(resp.status_code, 200)
        token_besok = resp.get_json()["sesi"]["token"]
        self.assertNotEqual(hari_ini["sesi"]["token"], token_besok)
        self.assertNotEqual(besok_state["sesi"]["token"], token_besok)
        self.assertEqual(self.client.get(f"/s/{token_besok}").status_code, 410)

    def test_20b_pdca_memegang_kemampuan_admin(self):
        csrf = self._login("pdca", "EP")
        resp = self.client.get("/api/auth/accounts")
        self.assertEqual(resp.status_code, 200)
        roles = {a["role"] for a in resp.get_json()["accounts"]}
        self.assertEqual(roles, {"pdca", "tl"})
        self.assertEqual(self.client.get("/api/dashboard/tv-tokens").status_code, 200)
        resp = self.client.post(
            "/api/dashboard/tv-tokens/rotasi", json={},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.get_json()["token"])

    def test_20c_tl_tetap_tidak_memegang_admin(self):
        self._login("tl", "EP")
        self.assertEqual(self.client.get("/api/auth/accounts").status_code, 403)
        self.assertEqual(self.client.get("/api/dashboard/tv-tokens").status_code, 403)

    def test_21_absensi_factory_satu_sesi_semua_lini(self):
        csrf = self._login("admin", "EP")
        hari_ini = dt.date.today().isoformat()
        con = core.connect()
        con.execute("DELETE FROM sesi")
        con.commit()
        con.close()

        resp = self.client.get(
            f"/api/dashboard/absensi?plant=EP&line=*&tanggal={hari_ini}&shift=1"
        )
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        data = resp.get_json()
        self.assertFalse(data["butuh_line"])
        self.assertEqual(data["sesi"]["line"], "*")
        self.assertIn("-FACTORY-", data["sesi"]["sesi_id"])
        self.assertTrue(data["qr_aktif"])
        self.assertGreater(data["total"], 0)
        token = data["sesi"]["token"]

        # QR factory berlaku untuk halaman absensi publik.
        self.assertEqual(self.client.get(f"/s/{token}").status_code, 200)

        # Mutasi factory: status, konfirmasi, buka ulang.
        resp = self.client.post("/api/dashboard/absensi/status", json={
            "plant": "EP", "line": "*", "tanggal": hari_ini,
            "shift": "1", "nama": "Dhani", "status": "sakit",
        }, headers={"X-CSRF-Token": csrf})
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        resp = self.client.post("/api/dashboard/absensi/konfirmasi", json={
            "plant": "EP", "line": "*", "tanggal": hari_ini, "shift": "1",
        }, headers={"X-CSRF-Token": csrf})
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        resp = self.client.post("/api/dashboard/absensi/buka", json={
            "plant": "EP", "line": "*", "tanggal": hari_ini,
            "shift": "1", "alasan": "uji factory",
        }, headers={"X-CSRF-Token": csrf})
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))

        con = core.connect()
        jumlah = con.execute(
            "SELECT COUNT(*) c FROM sesi WHERE line='*'"
        ).fetchone()["c"]
        con.close()
        self.assertEqual(jumlah, 1)

    def test_22_ringkasan_semua_line_tidak_membuat_sesi_bintang(self):
        self._login("tl", "Snack")
        resp = self.client.get(
            "/api/dashboard/ringkasan?plant=Snack&line=*&tanggal=2026-12-20&shift=1"
        )
        self.assertEqual(resp.status_code, 200)
        con = core.connect()
        bintang = con.execute(
            "SELECT COUNT(*) c FROM sesi WHERE line='*'"
        ).fetchone()["c"]
        con.close()
        self.assertEqual(bintang, 0)

    def test_23_tv_factory_semua_line_dengan_qr_dan_default_factory(self):
        resp = self.client.get(
            "/api/state?line=*&demo=1", headers={"X-TV-Token": "tv-ep-123"}
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertFalse(data["butuh_line"])
        self.assertEqual(data["sesi"]["line"], "*")
        self.assertTrue(data["sesi"]["token"])
        self.assertTrue(data["qr_aktif"])
        self.assertEqual(set(data["line_tersedia"]), {"Line 9", "Line 10"})
        # Agregat factory mencakup semua sesi lini (>= satu lini mana pun).
        # Sesi lini dibuat dulu, baru agregat factory dibaca ulang.
        satu_line = self._state("tv-ep-123").get_json()
        data = self.client.get(
            "/api/state?line=*&demo=1", headers={"X-TV-Token": "tv-ep-123"}
        ).get_json()
        self.assertGreater(data["absensi"]["total"], 0)
        self.assertGreaterEqual(
            data["absensi"]["total"], satu_line["absensi"]["total"]
        )

        resp = self.client.post(
            "/api/absensi",
            json={"line": "*", "nama": "Dhani", "status": "hadir"},
            headers={"X-TV-Token": "tv-ep-123"},
        )
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        self.assertEqual(resp.get_json()["line"], "*")

        resp = self.client.get(
            "/api/state?demo=1", headers={"X-TV-Token": "tv-ep-123"}
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        # Tanpa line: factory-wide (semua lini), bukan lini pertama.
        self.assertEqual(data["line"], "*")
        self.assertFalse(data["butuh_line"])
        self.assertEqual(data["sesi"]["line"], "*")
        self.assertTrue(data["sesi"]["token"])
        self.assertTrue(data["qr_aktif"])

    def test_24_qr_sesi_semua_line_lama_tidak_berlaku(self):
        con = core.connect()
        con.execute(
            "INSERT INTO sesi(sesi_id,plant,line,tanggal,shift,status,token,"
            "dibuka_pada,qr_expires_at) VALUES(?,?,?,?,?,?,?,?,?)",
            ("EP-*-2026-12-20-1", "EP", "*", "2026-12-20", "1", "DIBUKA",
             "qr-semua-line", core.now(), tv_auth.expiry_qr()),
        )
        con.commit()
        con.close()
        self.assertEqual(self.client.get("/s/qr-semua-line").status_code, 404)
        resp = self.client.post("/api/absensi", json={
            "token": "qr-semua-line", "nama": "Dhani", "status": "sakit",
        })
        self.assertEqual(resp.status_code, 404)
        resp = self.client.get(
            "/qr/qr-semua-line.png", headers={"X-TV-Token": "tv-ep-123"}
        )
        self.assertEqual(resp.status_code, 404)

    def test_26_mutasi_kasus_dan_upload_wajib_line_master(self):
        import io
        csrf = self._login("admin", "EP")
        resp = self.client.post(
            "/api/dashboard/kasus",
            json={"plant": "EP", "line": "*", "divisi": "she",
                  "tanggal": "2026-12-26", "masalah": "Kasus tanpa line"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 400)

        csv = (
            "tanggal,shift,line,lbn,masalah,status\n"
            "2026-12-26,1,Line 999,LBN-X,Line di luar master,OPEN\n"
        ).encode()
        resp = self.client.post(
            "/api/dashboard/upload/preview",
            data={"plant": "EP", "divisi": "she",
                  "file": (io.BytesIO(csv), "line-invalid.csv")},
            content_type="multipart/form-data",
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["valid"], 0)
        self.assertEqual(data["invalid"], 1)
        self.assertIn("tidak terdaftar", data["errors"][0]["alasan"])
        resp = self.client.post(
            f"/api/dashboard/upload/{data['batch_id']}/commit",
            json={}, headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 400)

    def test_26b_upload_ulang_tidak_menggandakan_dan_batch_lama_dibersihkan(self):
        import io
        csrf = self._login("admin", "EP")
        csv = (
            "tanggal,shift,line,lbn,masalah,sebab,tindakan,pic,due,status\n"
            "2026-12-26,1,Line 9,LBN-DUP,Problem duplikat uji,Akar,Tindakan,Budi,2026-12-27,OPEN\n"
        ).encode()

        def pratinjau():
            return self.client.post(
                "/api/dashboard/upload/preview",
                data={"plant": "EP", "divisi": "she",
                      "file": (io.BytesIO(csv), "dup.csv")},
                content_type="multipart/form-data",
                headers={"X-CSRF-Token": csrf},
            ).get_json()

        data = pratinjau()
        self.assertEqual(data["valid"], 1)
        resp = self.client.post(
            f"/api/dashboard/upload/{data['batch_id']}/commit",
            json={}, headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        # File yang sama diunggah ulang: barisnya ditolak sebagai duplikat.
        data2 = pratinjau()
        self.assertEqual(data2["valid"], 0)
        self.assertTrue(any("Duplikat" in e["alasan"] for e in data2["errors"]))
        # Batch preview berumur >24 jam dibersihkan saat riwayat dimuat.
        con = core.connect()
        con.execute(
            "INSERT INTO upload_batch(plant,divisi,nama_file,status,total,valid,invalid,"
            "dibuat_oleh,dibuat_pada,rinci) VALUES('EP','she','lama.csv','preview',0,0,0,"
            "'uji','2000-01-01 00:00:00','{}')"
        )
        con.commit()
        con.close()
        resp = self.client.get("/api/dashboard/upload?plant=EP")
        self.assertEqual(resp.status_code, 200)
        self.assertNotIn("lama.csv", [r["nama_file"] for r in resp.get_json()["rows"]])

    def test_26c_status_sumber_memuat_status_pengawas(self):
        self._login("tl", "EP")
        resp = self.client.get("/api/dashboard/sumber?plant=EP")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertIn("pengawas", data)
        self.assertIn("hidup", data["pengawas"])
        # Mode pengujian berjalan sebagai demo: pengawas folder nonaktif.
        self.assertFalse(data["pengawas"]["hidup"])

    def test_26d_upload_csv_titikkoma_dengan_baris_judul(self):
        import io
        csrf = self._login("admin", "EP")
        csv = (
            "Laporan harian cadangan\n"
            "Diisi oleh petugas\n"
            "tanggal;shift;line;lbn;masalah;status\n"
            "2026-12-26;1;Line 9;LBN-TK;Problem titik koma;OPEN\n"
        ).encode("cp1252")
        resp = self.client.post(
            "/api/dashboard/upload/preview",
            data={"plant": "EP", "divisi": "she",
                  "file": (io.BytesIO(csv), "titikoma.csv")},
            content_type="multipart/form-data",
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        data = resp.get_json()
        self.assertEqual(data["valid"], 1)
        self.assertEqual(data["preview"][0]["masalah"], "Problem titik koma")

    def test_27_halaman_baca_tidak_membuat_sesi(self):
        self._login("tl", "Snack")
        con = core.connect()
        con.execute("DELETE FROM sesi")
        con.commit()
        con.close()
        for url in (
            "/api/dashboard/ringkasan?plant=Snack&line=Line%209&tanggal=2026-12-22&shift=1",
            "/api/dashboard/lini?plant=Snack&tanggal=2026-12-22&shift=1",
        ):
            resp = self.client.get(url)
            self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        con = core.connect()
        self.assertEqual(con.execute("SELECT COUNT(*) c FROM sesi").fetchone()["c"], 0)
        con.close()

        resp = self.client.get(
            "/api/dashboard/absensi?plant=Snack&line=Line%209&tanggal=2026-12-22&shift=1"
        )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.get_json()["sesi"])
        con = core.connect()
        self.assertEqual(con.execute("SELECT COUNT(*) c FROM sesi").fetchone()["c"], 1)
        con.close()

    def test_28_status_kpi_mengikuti_tanggal_filter(self):
        self._login("admin", "EP")
        resp = self.client.get(
            "/api/dashboard/kpi?plant=EP&line=Line%209&tanggal=2000-01-01&shift=*"
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["pilar"])
        status = {p["key"]: p["status"] for p in data["pilar"]}
        self.assertEqual(status["she"], "belum_diisi")
        self.assertEqual(status["quality"], "belum_diisi")
        self.assertEqual(status["produksi"], "belum_diisi")
        self.assertTrue(all(
            p["status"] in {"belum_diisi", "menunggu_berkas"} for p in data["pilar"]
        ))
        self.assertTrue(all(p["jumlah"] == 0 for p in data["pilar"]))

    def test_29_tv_production_tidak_memutar_tanggal_demo(self):
        from unittest.mock import patch
        con = core.connect()
        con.execute(
            "INSERT INTO kasus(kunci_baris,sumber_id,plant,line,divisi,tanggal,"
            "shift,lbn,masalah,status,terhapus) VALUES(?,?,?,?,?,?,?,?,?,?,0)",
            ("UJI-DEMO-TUA", "DEMO-EP-SHE", "EP", "Line 9", "she",
             "2000-01-01", "1", "LBN-UJI", "Data uji tanggal lama", "OPEN"),
        )
        con.commit()
        con.close()
        try:
            with patch.dict(os.environ, {"DMS_DEMO": "0"}):
                resp = self.client.get(
                    "/api/state?line=Line%209&demo=1",
                    headers={"X-TV-Token": "tv-ep-123"},
                )
            self.assertEqual(resp.status_code, 200)
            data = resp.get_json()
            self.assertEqual(data["tanggal"], data["hari_ini"])
            self.assertFalse(data["demo"])
        finally:
            con = core.connect()
            con.execute("DELETE FROM kasus WHERE kunci_baris='UJI-DEMO-TUA'")
            con.commit()
            con.close()

    def test_30_login_gagal_teraudit_tanpa_password(self):
        resp = self.client.post("/api/auth/login", json={
            "role": "tl", "plant": "EP", "password": "salah-sekali",
        })
        self.assertEqual(resp.status_code, 401)
        self._login("admin", "EP")
        resp = self.client.get("/api/dashboard/audit?plant=EP")
        self.assertEqual(resp.status_code, 200)
        rows = resp.get_json()["rows"]
        gagal = [r for r in rows if r["aksi"] == "login_gagal" and r["plant"] == "EP"]
        self.assertTrue(gagal)
        self.assertEqual(gagal[0]["plant"], "EP")
        self.assertNotIn("salah-sekali", gagal[0]["rinci"])

    def test_30b_audit_admin_saja_filter_dan_pagination(self):
        # TL tidak boleh membaca audit; audit adalah halaman tata kelola admin.
        self._login("tl", "EP")
        resp = self.client.get("/api/dashboard/audit?plant=EP")
        self.assertEqual(resp.status_code, 403, resp.get_data(as_text=True))
        # Login gagal berplant tak dikenal (plant NULL) tetap terlihat admin.
        con = core.connect()
        con.execute(
            "INSERT INTO audit(waktu,pelaku,aksi,rinci,plant) "
            "VALUES('2026-01-01 00:00:00','tl@Ngawur','login_gagal',?,NULL)",
            (json.dumps({"role": "tl", "plant": "Ngawur",
                         "alasan": "password_atau_akses", "ip": "127.0.0.1"}),),
        )
        con.commit()
        con.close()
        self._login("admin", "EP")
        data = self.client.get("/api/dashboard/audit?plant=EP&q=Ngawur").get_json()
        self.assertTrue(any(r["pelaku"] == "tl@Ngawur" for r in data["rows"]))
        # Filter kategori + pagination bekerja.
        data = self.client.get(
            "/api/dashboard/audit?plant=EP&kategori=login&per_page=10&page=1"
        ).get_json()
        self.assertGreaterEqual(data["total"], 1)
        self.assertTrue(all(
            r["aksi"] in ("login", "login_gagal", "logout") for r in data["rows"]
        ))
        self.assertEqual(data["pages"], max(1, (data["total"] + 9) // 10))
        # Lintas plant tetap ditolak walau sudah admin.
        resp = self.client.get("/api/dashboard/audit?plant=Snack")
        self.assertEqual(resp.status_code, 403)
        con = core.connect()
        con.execute("DELETE FROM audit WHERE pelaku='tl@Ngawur'")
        con.commit()
        con.close()

    def test_30c_admin_dapat_menonaktifkan_akun(self):
        csrf = self._login("pdca", "EP")
        akun = self.client.get("/api/auth/accounts").get_json()["accounts"]
        tl_ep = next(a for a in akun if a["role"] == "tl")
        pdca_ep = next(a for a in akun if a["role"] == "pdca")
        # Akun yang sedang dipakai tidak dapat dinonaktifkan diri sendiri.
        resp = self.client.post(
            f"/api/auth/accounts/{pdca_ep['id']}/status",
            json={"aktif": False}, headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 400)
        resp = self.client.post(
            f"/api/auth/accounts/{tl_ep['id']}/status",
            json={"aktif": False}, headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        resp = self.client.post("/api/auth/login", json={
            "role": "tl", "plant": "EP", "password": "admin123",
        })
        self.assertEqual(resp.status_code, 401)
        resp = self.client.post(
            f"/api/auth/accounts/{tl_ep['id']}/status",
            json={"aktif": True}, headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        resp = self.client.post("/api/auth/login", json={
            "role": "tl", "plant": "EP", "password": "admin123",
        })
        self.assertEqual(resp.status_code, 200)

    def test_31_password_awal_production_acak(self):
        from unittest.mock import patch
        import auth
        with patch.dict(os.environ, {"DMS_DEMO": "0"}, clear=False):
            os.environ.pop("DMS_TL_EP_PASSWORD", None)
            rows = auth._akun_awal()
        tl_ep = next(r for r in rows if r[0] == "tl" and r[1] == "EP")
        self.assertTrue(tl_ep[4])
        self.assertNotEqual(tl_ep[3], "admin123")
        self.assertNotEqual(tl_ep[3], "tl-ep-123")
        self.assertGreaterEqual(len(tl_ep[3]), 12)

    def test_32_demo_seed_melengkapi_hari_ini_semua_plant(self):
        import datetime as dt
        import demo_data
        import auth
        hari_ini = dt.date.today().isoformat()
        con = core.connect()
        con.execute(
            "DELETE FROM manual_kasus WHERE plant='Dairy' AND divisi='teknik' "
            "AND tanggal=? AND sumber='demo'", (hari_ini,),
        )
        con.commit()
        demo_data.seed(con)
        for plant in auth.PLANTS:
            jumlah = con.execute(
                "SELECT COUNT(*) c FROM manual_kasus "
                "WHERE plant=? AND tanggal=? AND sumber='demo'",
                (plant, hari_ini),
            ).fetchone()["c"]
            sumber = con.execute(
                "SELECT COUNT(*) c FROM sumber WHERE plant=? AND sumber_id LIKE 'DEMO-%'",
                (plant,),
            ).fetchone()["c"]
            self.assertGreater(jumlah, 0, plant)
            self.assertEqual(sumber, 5, plant)
        con.close()

    def test_33_tv_demo_memakai_dummy_hari_ini(self):
        resp = self._state("tv-ep-123")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["demo"])
        self.assertEqual(data["tanggal"], data["hari_ini"])
        self.assertTrue(data["halaman"])
        self.assertTrue(all(h["status"] == "tersinkron" for h in data["halaman"]))
        self.assertTrue(any(h["jumlah"] > 0 for h in data["halaman"]))
        resp = self.client.get(
            "/api/state?line=Line%209&tanggal=2026-12-28&demo=1",
            headers={"X-TV-Token": "tv-ep-123"},
        )
        data = resp.get_json()
        self.assertEqual(data["tanggal"], "2026-12-28")
        self.assertEqual(data["sesi"]["tanggal"], "2026-12-28")

    def test_34_demo_request_setelah_ganti_hari_mengisi_semua_plant(self):
        import datetime as dt
        import auth
        hari_ini = dt.date.today().isoformat()
        con = core.connect()
        con.execute(
            "DELETE FROM manual_kasus WHERE tanggal=? AND sumber='demo'", (hari_ini,)
        )
        con.commit()
        con.close()

        # Request dashboard pertama setelah rollover memicu pelengkapan data;
        # tidak perlu restart server atau memanggil seed secara manual.
        for plant in auth.PLANTS:
            self._login("admin", plant)
            resp = self.client.get(
                f"/api/dashboard/ringkasan?plant={plant}&line=*&tanggal={hari_ini}&shift=*"
            )
            self.assertEqual(resp.status_code, 200)
            data = resp.get_json()
            self.assertTrue(data["demo"])
            self.assertGreater(data["kpi"]["total"], 0, plant)
            self.assertEqual(len(data["pilar"]), 5, plant)
            self.assertTrue(
                all(p["status"] == "tersinkron" for p in data["pilar"]), plant
            )

        resp = self._state("tv-dairy-123")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["tanggal"], hari_ini)
        self.assertTrue(all(h["status"] == "tersinkron" for h in data["halaman"]))
        self.assertTrue(all(h["jumlah"] > 0 for h in data["halaman"]))

    def test_35d_tanggal_tersedia_mengikuti_plant_dan_line(self):
        self._login("admin", "EP")
        resp = self.client.get(
            "/api/dashboard/tanggal-tersedia?plant=EP&line=Line%209"
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["ok"])
        self.assertEqual(data["plant"], "EP")
        self.assertEqual(data["line"], "Line 9")
        self.assertTrue(data["tanggal"])
        self.assertEqual(data["terakhir"], data["tanggal"][0])
        self.assertEqual(
            self.client.get(
                "/api/dashboard/tanggal-tersedia?plant=EP&line=Line%2099"
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.get(
                "/api/dashboard/tanggal-tersedia?plant=Snack&line=Line%209"
            ).status_code,
            403,
        )

    def test_35e_url_browser_tak_dikenal_tetap_masuk_spa(self):
        resp = self.client.get(
            "/halaman-tidak-dikenal", headers={"Accept": "text/html"}
        )
        self.assertEqual(resp.status_code, 200)
        resp.close()
        api = self.client.get(
            "/api/tidak-dikenal", headers={"Accept": "text/html"}
        )
        self.assertEqual(api.status_code, 404)
        self.assertTrue(api.is_json)

    def test_35_seed_tidak_aktif_di_production(self):
        from unittest.mock import patch
        import demo_data
        con = core.connect()
        with patch.dict(os.environ, {"DMS_DEMO": "0"}, clear=False):
            self.assertEqual(demo_data.seed(con), 0)
            self.assertEqual(demo_data.pastikan_hari_ini(con), 0)
        con.close()

    def test_35c_label_demo_tv_tidak_dapat_dimatikan_lewat_query(self):
        resp = self.client.get(
            "/api/state?line=Line%209&demo=0",
            headers={"X-TV-Token": "tv-dairy-123"},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["demo"])
        self.assertEqual(data["tanggal"], data["hari_ini"])
        self.assertTrue(data["halaman"])
        self.assertTrue(all(h["status"] == "tersinkron" for h in data["halaman"]))
        self.assertTrue(all(h["jumlah"] > 0 for h in data["halaman"]))

    def test_35b_seed_idempoten_dan_tidak_menghidupkan_soft_delete(self):
        import datetime as dt
        import demo_data
        hari_ini = dt.date.today().isoformat()
        con = core.connect()
        hitung = lambda: con.execute(
            "SELECT COUNT(*) c FROM manual_kasus WHERE sumber='demo'"
        ).fetchone()["c"]
        awal = hitung()
        self.assertEqual(demo_data.pastikan_hari_ini(con), 0)
        self.assertEqual(demo_data.seed(con), 0)
        self.assertEqual(hitung(), awal)

        ids = [r["id"] for r in con.execute(
            "SELECT id FROM manual_kasus WHERE plant='Snack' AND divisi='she' "
            "AND tanggal=? AND sumber='demo'", (hari_ini,),
        )]
        self.assertTrue(ids)
        con.execute(
            "UPDATE manual_kasus SET terhapus=1 WHERE plant='Snack' AND divisi='she' "
            "AND tanggal=? AND sumber='demo'", (hari_ini,),
        )
        con.commit()
        try:
            self.assertEqual(demo_data.pastikan_hari_ini(con), 0)
            self.assertEqual(hitung(), awal)
        finally:
            con.execute(
                "UPDATE manual_kasus SET terhapus=0 WHERE plant='Snack' AND divisi='she' "
                "AND tanggal=? AND sumber='demo'", (hari_ini,),
            )
            con.commit()
            con.close()

    def test_35c_seed_awal_database_baru_tidak_membutuhkan_server(self):
        """install.bat dapat seed sebelum Flask pernah dijalankan."""
        import seed_demo
        tmp = tempfile.TemporaryDirectory(prefix="dms-seed-baru-")
        db_lama = core.DB_PATH
        daftarkan_lama = seed_demo.daftarkan
        try:
            core.DB_PATH = os.path.join(tmp.name, "lokal.sqlite3")
            seed_demo.daftarkan = lambda con: []
            seed_demo.main()
            con = core.connect()
            total = con.execute(
                "SELECT COUNT(*) c FROM manual_kasus WHERE sumber='demo'"
            ).fetchone()["c"]
            kombinasi = con.execute(
                "SELECT COUNT(*) c FROM ("
                "SELECT plant,divisi FROM manual_kasus WHERE sumber='demo' "
                "GROUP BY plant,divisi)"
            ).fetchone()["c"]
            con.close()
            self.assertGreater(total, 0)
            self.assertEqual(kombinasi, 20)
        finally:
            seed_demo.daftarkan = daftarkan_lama
            core.DB_PATH = db_lama
            tmp.cleanup()

    def test_36_panel_admin_terproteksi_dan_tidak_ditautkan_dari_tv(self):
        tamu = server.app.test_client()
        resp = tamu.get("/admin")
        self.assertEqual(resp.status_code, 302)
        self.assertTrue(resp.headers["Location"].endswith("/dashboard/sinkronisasi"))

        self._login("tl", "EP")
        resp = self.client.get("/admin")
        self.assertEqual(resp.status_code, 302)
        self.assertTrue(resp.headers["Location"].endswith("/dashboard"))

        self._login("admin", "EP")
        resp = self.client.get("/admin")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("Panel sinkronisasi Excel", resp.get_data(as_text=True))

        resp = self.client.get("/tv?token=tv-ep-123&line=Line%209")
        self.assertEqual(resp.status_code, 302)
        resp = self.client.get("/tv?line=Line%209")
        html = resp.get_data(as_text=True)
        self.assertNotIn('href="/admin"', html)
        self.assertIn("tv.js?v=26", html)
        self.assertIn("f-sync-btn", html)
        self.assertIn("SINKRON", html)

    def test_37_status_dinas_luar_konsisten_di_dashboard_tv_qr(self):
        csrf = self._login("admin", "EP")
        state = self._state("tv-ep-123").get_json()
        token = state["sesi"]["token"]
        resp = self.client.post(
            "/api/dashboard/absensi/status",
            json={"plant": "EP", "line": "*", "tanggal": state["hari_ini"],
                  "shift": "1", "nama": "Dhani", "status": "dinas luar"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        state = self._state("tv-ep-123").get_json()
        con = core.connect()
        baris = con.execute(
            "SELECT a.status FROM absensi a JOIN sesi s ON s.sesi_id=a.sesi_id "
            "WHERE s.token=? AND a.nama='DHANI'", (token,),
        ).fetchone()
        con.close()
        self.assertEqual(baris["status"], "dinas luar")
        self.assertEqual(state["absensi"]["hitung"]["dinas luar"], 1)
        self.assertNotIn("nama", state["absensi"])

        html = self.client.get(f"/s/{token}").get_data(as_text=True)
        # Status tetap dapat dipilih lewat QR tanpa membuka daftar nama.
        self.assertIn('<option value="dinas luar">Dinas luar</option>', html)
        self.assertNotIn("DHANI", html)
        self.assertNotIn("Daftar kehadiran", html)

    def test_25_tv_route_tanpa_line_memakai_semua_lini_factory(self):
        resp = self.client.get(
            "/tv?token=tv-ep-123", follow_redirects=True
        )
        self.assertEqual(resp.status_code, 200)
        html = resp.get_data(as_text=True)
        self.assertIn('window.DMS_TV_LINE = "*"', html)

    def test_20_mutasi_absensi_validasi_nama_dan_konfirmasi_ulang(self):
        csrf = self._login("admin", "EP")
        basis = {"plant": "EP", "line": "*", "tanggal": "2026-12-05", "shift": "3"}
        self.client.get(
            "/api/dashboard/absensi?plant=EP&line=Line%209&tanggal=2026-12-05&shift=3"
        )
        resp = self.client.post(
            "/api/dashboard/absensi/status",
            json={**basis, "nama": "Tidak Terdaftar", "status": "sakit"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 404)
        resp = self.client.post(
            "/api/dashboard/absensi/konfirmasi", json=basis,
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 200)
        resp = self.client.post(
            "/api/dashboard/absensi/konfirmasi", json=basis,
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 409)

    def test_38_dashboard_dan_tv_sync_memakai_jalur_yang_sama(self):
        """Satu plant, dua pemicu, satu bentuk hasil dan satu hitungan baris."""
        csrf = self._login("admin", "EP")
        dash = self.client.post(
            "/api/dashboard/sync", json={"plant": "EP"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(dash.status_code, 200, dash.get_data(as_text=True))
        data = dash.get_json()
        self.assertTrue(data["demo"])
        self.assertIn("ringkas", data)
        self.assertEqual(data["ringkas"]["jumlah"], len(data["hasil"]))
        self.assertGreaterEqual(data["ringkas"]["jumlah"], 1)

        tv = self.client.post("/api/sync", json={}, headers={"X-TV-Token": "tv-ep-123"})
        self.assertEqual(tv.status_code, 200, tv.get_data(as_text=True))
        tvdata = tv.get_json()
        self.assertIn("ringkas", tvdata)
        # Kunci ringkasan harus identik agar dashboard dan TV tidak menafsirkan
        # hasil sinkron dengan cara berbeda.
        self.assertEqual(set(tvdata["ringkas"]), set(data["ringkas"]))
        self.assertEqual(tvdata["ringkas"]["jumlah"], data["ringkas"]["jumlah"])
        self.assertEqual(tvdata["ringkas"]["baris"], data["ringkas"]["baris"])
        self.assertTrue(tvdata["ringkas"]["waktu"])

    def test_39_status_dashboard_dan_state_tv_membawa_revisi_sama(self):
        csrf = self._login("admin", "EP")
        # Buat sesi lebih dulu supaya pembuatan sesi tidak mengubah revisi di
        # tengah perbandingan status dashboard vs state TV.
        self._state("tv-ep-123")
        self.client.post(
            "/api/dashboard/sync", json={"plant": "EP"},
            headers={"X-CSRF-Token": csrf},
        )
        status = self.client.get("/api/dashboard/status?plant=EP")
        self.assertEqual(status.status_code, 200, status.get_data(as_text=True))
        sd = status.get_json()
        self.assertTrue(sd["terakhir"])
        self.assertGreaterEqual(sd["jumlah_sumber"], 3)
        self.assertIn("revisi", sd)

        state = self._state("tv-ep-123").get_json()
        self.assertEqual(state["revisi"], sd["revisi"])
        self.assertEqual(state["sinkron"]["terakhir"], sd["terakhir"])
        self.assertEqual(state["sinkron"]["jumlah_sumber"], sd["jumlah_sumber"])

    def test_40_role_tl_hanya_boleh_melihat_status_sinkron(self):
        csrf = self._login("tl", "EP")
        resp = self.client.post(
            "/api/dashboard/sync", json={"plant": "EP"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(resp.status_code, 403)
        # Status tetap dapat dibaca; yang dikunci hanya pemicu sinkronisasi.
        self.assertEqual(
            self.client.get("/api/dashboard/status?plant=EP").status_code, 200
        )
        tamu = server.app.test_client()
        self.assertEqual(tamu.get("/api/dashboard/status").status_code, 401)

    def test_41_sumber_plant_lain_ditolak_di_kedua_jalur_sync(self):
        csrf = self._login("admin", "EP")
        dash = self.client.post(
            "/api/dashboard/sync", json={"plant": "EP", "sumber_id": "SN-SHE"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(dash.status_code, 404)
        tv = self.client.post(
            "/api/sync", json={"sumber_id": "SN-SHE"},
            headers={"X-TV-Token": "tv-ep-123"},
        )
        self.assertEqual(tv.status_code, 404)

    def test_42_sync_production_memakai_ingest_dan_menghitung_ringkas(self):
        """Mode produksi membaca workbook lewat ingest, bukan data dummy."""
        from unittest.mock import patch
        import sync_service

        con = core.connect()
        con.execute(
            "INSERT OR REPLACE INTO sumber(sumber_id,plant,line,divisi,path,sheet,status) "
            "VALUES('EP-TEST','EP','*','she','/tmp/tidak-dibaca.xlsx','Resume SHE','aktif')"
        )
        con.commit()
        con.close()

        def ingest_palsu(_con, sumber_id, force=False):
            self.assertEqual(sumber_id, "EP-TEST")
            self.assertTrue(force)
            return {"ok": True, "tambah": 2, "ubah": 1, "karantina": 0,
                    "baris": 3, "pesan": "uji"}

        try:
            with patch.dict(os.environ, {"DMS_DEMO": "0"}, clear=False), \
                    patch.object(core, "ingest_file", side_effect=ingest_palsu):
                con = core.connect()
                hasil = sync_service.sync_plant(con, "EP")
                con.close()
        finally:
            con = core.connect()
            con.execute("DELETE FROM sumber WHERE sumber_id='EP-TEST'")
            con.commit()
            con.close()

        self.assertEqual(hasil["ringkas"]["jumlah"], 1)
        self.assertEqual(hasil["ringkas"]["berhasil"], 1)
        self.assertEqual(hasil["ringkas"]["gagal"], 0)
        self.assertEqual(hasil["ringkas"]["tambah"], 2)
        self.assertEqual(hasil["ringkas"]["ubah"], 1)
        self.assertEqual(hasil["ringkas"]["baris"], 3)
        self.assertEqual(hasil["ringkas"]["status"], "ok")


    def test_43b_ingest_ulang_memperbarui_baris_dan_mempertahankan_koreksi(self):
        """Input Excel ulang meng-update baris yang sama, bukan menduplikasi."""
        from unittest.mock import patch
        import sync_service  # noqa: F401  (pastikan modul sync termuat)

        sumber_id = "EP-UPSERT-43B"
        kunci = core.sha("EP", "she", "2026-12-09", "1", "Line 9",
                         "LBN-UPSERT", "Masalah upsert")
        temp = tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False)
        temp.close()

        def baris(status, pic):
            return {
                "tanggal": "2026-12-09", "shift": "1", "line": "Line 9",
                "divisi": "she", "lbn": "LBN-UPSERT", "masalah": "Masalah upsert",
                "sebab": "Sebab", "tindakan": "Action", "pic": pic,
                "due": "2026-12-15", "status": status, "progress": "",
                "extras": {"kategori": "K3"}, "foto": "",
                "baris_excel": 510, "flagged": "",
            }

        con = core.connect()
        con.execute("DELETE FROM sumber WHERE sumber_id=?", (sumber_id,))
        con.execute("DELETE FROM kasus WHERE sumber_id=?", (sumber_id,))
        con.execute("DELETE FROM kasus_override WHERE kunci_baris=?", (kunci,))
        con.execute(
            "INSERT INTO sumber(sumber_id,plant,line,divisi,path,sheet,status) "
            "VALUES(?,?,?,?,?,?,?)",
            (sumber_id, "EP", "Line 9", "she", temp.name, "Resume SHE", "aktif"),
        )
        con.commit()

        try:
            with patch.object(core, "read_rows", return_value=(
                    "Resume SHE", 4, [baris("OPEN", "PIC A")], [])):
                pertama = core.ingest_file(con, sumber_id, force=True)
            self.assertEqual((pertama["tambah"], pertama["ubah"]), (1, 0))
            # Koreksi web setelah ingest pertama.
            con.execute(
                "INSERT INTO kasus_override(kunci_baris,plant,masalah,lbn,sebab,tindakan,"
                "pic,due,status,progress,extras,diubah_oleh,diubah_pada) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (kunci, "EP", "Masalah upsert", "LBN-UPSERT", "Sebab", "Action",
                 "PIC WEB", "2026-12-20", "CLOSE", "100%", "{}", "TL Uji", core.now()),
            )
            con.commit()

            with patch.object(core, "read_rows", return_value=(
                    "Resume SHE", 4, [baris("PROGRESS", "PIC B")], [])):
                kedua = core.ingest_file(con, sumber_id, force=True)
            self.assertEqual((kedua["tambah"], kedua["ubah"]), (0, 1))

            jumlah = con.execute(
                "SELECT COUNT(*) c FROM kasus WHERE sumber_id=? AND terhapus=0",
                (sumber_id,),
            ).fetchone()["c"]
            self.assertEqual(jumlah, 1)
            mentah = con.execute(
                "SELECT status,pic FROM kasus WHERE sumber_id=?", (sumber_id,)
            ).fetchone()
            self.assertEqual((mentah["status"], mentah["pic"]), ("PROGRESS", "PIC B"))

            with patch.dict(os.environ, {"DMS_DEMO": "0"}, clear=False):
                info = core.ambil_divisi(con, "she", "2026-12-09", plant="EP", line="Line 9")
            target = next(r for r in info["semua"] if r["kunci_baris"] == kunci)
            self.assertEqual(target["status"], "CLOSE")
            self.assertEqual(target["pic"], "PIC WEB")
            self.assertTrue(target["overridden"])
        finally:
            con.execute("DELETE FROM sumber WHERE sumber_id=?", (sumber_id,))
            con.execute("DELETE FROM kasus WHERE sumber_id=?", (sumber_id,))
            con.execute("DELETE FROM kasus_override WHERE kunci_baris=?", (kunci,))
            con.commit()
            con.close()
            os.unlink(temp.name)

    def test_43_koreksi_web_baris_excel_tersimpan_sebagai_override(self):
        """Admin/TL dapat mengoreksi baris Excel tanpa menulis ke workbook."""
        from unittest.mock import patch

        csrf = self._login("admin", "EP")
        kunci = "uji-koreksi-excel-43"
        tanggal = core.now()[:10]
        con = core.connect()
        con.execute("DELETE FROM kasus WHERE kunci_baris=?", (kunci,))
        con.execute("DELETE FROM kasus_override WHERE kunci_baris=?", (kunci,))
        con.execute(
            "INSERT INTO kasus(kunci_baris,sumber_id,plant,line,divisi,tanggal,shift,lbn,"
            "masalah,sebab,tindakan,pic,due,status,progress,sidik_isi,extras,baris_excel,"
            "terhapus,flagged,diubah_pada) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (kunci, "EP-SHE", "EP", "Line 9", "she", tanggal, "1", "LBN-UJI",
             "Masalah awal", "Sebab awal", "Tindakan awal", "PIC A", "2026-12-12",
             "OPEN", "", "sidik-uji", '{"kategori":"Awal","dt_min":"7"}', 430, 0, "", core.now()),
        )
        con.commit()
        con.close()

        try:
            with patch.dict(os.environ, {"DMS_DEMO": "0"}, clear=False):
                # CSRF tetap wajib untuk koreksi web.
                tanpa_csrf = self.client.put(
                    f"/api/dashboard/kasus/excel/{kunci}", json={"masalah": "X"}
                )
                self.assertEqual(tanpa_csrf.status_code, 403)

                revisi_awal = self.client.get(
                    "/api/dashboard/status?plant=EP"
                ).get_json()["revisi"]
                resp = self.client.put(
                    f"/api/dashboard/kasus/excel/{kunci}",
                    json={
                        "masalah": "Masalah hasil koreksi", "sebab": "Sebab koreksi",
                        "tindakan": "Action koreksi", "pic": "PIC B",
                        "due": "2026-12-20", "status": "CLOSE", "progress": "100%",
                        "kategori": "K3", "prioritas": "Tinggi", "dt_min": "12",
                    },
                    headers={"X-CSRF-Token": csrf},
                )
                self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
                self.assertTrue(resp.get_json()["overridden"])
                revisi_akhir = self.client.get(
                    "/api/dashboard/status?plant=EP"
                ).get_json()["revisi"]
                self.assertNotEqual(revisi_awal, revisi_akhir)

                daftar = self.client.get(
                    f"/api/dashboard/kasus?plant=EP&line=Line%209&tanggal={tanggal}&per_page=100"
                )
                self.assertEqual(daftar.status_code, 200)
                baris = next(r for r in daftar.get_json()["rows"] if r["kunci"] == kunci)
                self.assertTrue(baris["overridden"])
                self.assertTrue(baris["override_oleh"])
                self.assertEqual(baris["masalah"], "Masalah hasil koreksi")
                self.assertEqual(baris["status"], "CLOSE")
                self.assertEqual(baris["extras"]["kategori"], "K3")
                self.assertEqual(baris["extras"]["dt_min"], "12")

                # Status cepat mempertahankan field koreksi lainnya.
                cepat = self.client.post(
                    "/api/dashboard/kasus/status",
                    json={"id": f"excel:{kunci}", "status": "PROGRESS"},
                    headers={"X-CSRF-Token": csrf},
                )
                self.assertEqual(cepat.status_code, 200, cepat.get_data(as_text=True))
                daftar2 = self.client.get(
                    f"/api/dashboard/kasus?plant=EP&line=Line%209&tanggal={tanggal}&per_page=100"
                )
                baris2 = next(r for r in daftar2.get_json()["rows"] if r["kunci"] == kunci)
                self.assertEqual(baris2["status"], "PROGRESS")
                self.assertEqual(baris2["extras"]["kategori"], "K3")

                # TV membaca lapisan yang sama (bukan hanya API dashboard).
                con = core.connect()
                info = core.ambil_divisi(con, "she", tanggal, plant="EP", line="Line 9")
                target = next(r for r in info["semua"] if r["kunci_baris"] == kunci)
                con.close()
                self.assertEqual(target["status"], "PROGRESS")
                self.assertTrue(target["overridden"])

                hapus = self.client.delete(
                    f"/api/dashboard/kasus/excel/{kunci}",
                    headers={"X-CSRF-Token": csrf},
                )
                self.assertEqual(hapus.status_code, 200, hapus.get_data(as_text=True))
                daftar3 = self.client.get(
                    f"/api/dashboard/kasus?plant=EP&line=Line%209&tanggal={tanggal}&per_page=100"
                )
                baris3 = next(r for r in daftar3.get_json()["rows"] if r["kunci"] == kunci)
                self.assertFalse(baris3["overridden"])
                self.assertEqual(baris3["masalah"], "Masalah awal")
                self.assertEqual(baris3["status"], "OPEN")
                self.assertEqual(baris3["extras"]["kategori"], "Awal")

                # TL juga boleh mengoreksi baris Excel pada plant-nya.
                csrf_tl = self._login("tl", "EP")
                tl = self.client.put(
                    f"/api/dashboard/kasus/excel/{kunci}",
                    json={"status": "PROGRESS"},
                    headers={"X-CSRF-Token": csrf_tl},
                )
                self.assertEqual(tl.status_code, 200, tl.get_data(as_text=True))
        finally:
            con = core.connect()
            con.execute("DELETE FROM kasus_override WHERE kunci_baris=?", (kunci,))
            con.execute("DELETE FROM kasus WHERE kunci_baris=?", (kunci,))
            con.commit()
            con.close()


    def test_44_sesi_akun_nonaktif_langsung_gugur(self):
        # Tahap 8: menonaktifkan akun harus langsung menggugurkan sesi yang
        # sedang berjalan — bukan menunggu kedaluwarsa 12 jam.
        csrf = self._login("pdca", "EP")
        akun = self.client.get("/api/auth/accounts").get_json()["accounts"]
        tl_ep = next(a for a in akun if a["role"] == "tl")
        tl = server.app.test_client()
        resp = tl.post("/api/auth/login", json={
            "role": "tl", "plant": "EP", "password": "admin123"})
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        self.assertTrue(tl.get("/api/auth/me").get_json()["authenticated"])
        try:
            resp = self.client.post(
                f"/api/auth/accounts/{tl_ep['id']}/status",
                json={"aktif": False}, headers={"X-CSRF-Token": csrf})
            self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
            # Klien TL yang sama (cookie lama) kini ditolak di mana-mana.
            self.assertFalse(tl.get("/api/auth/me").get_json()["authenticated"])
            resp = tl.get("/api/dashboard/ringkasan?plant=EP")
            self.assertEqual(resp.status_code, 401)
        finally:
            self.client.post(
                f"/api/auth/accounts/{tl_ep['id']}/status",
                json={"aktif": True}, headers={"X-CSRF-Token": csrf})

    def test_44b_retensi_audit_membersihkan_yang_lama(self):
        con = core.connect()
        con.execute(
            "INSERT INTO audit(waktu,pelaku,aksi,rinci,plant) VALUES(?,?,?,?,?)",
            ("2020-01-01 00:00:00", "uji-lama", "login", "{}", "EP"))
        con.execute(
            "INSERT INTO audit(waktu,pelaku,aksi,rinci,plant) VALUES(?,?,?,?,?)",
            (core.now(), "uji-baru", "login", "{}", "EP"))
        con.commit()
        try:
            n = auth.bersihkan_audit_lama(con, 30)
            con.commit()
            self.assertGreaterEqual(n, 1)
            sisa = [r["pelaku"] for r in con.execute(
                "SELECT pelaku FROM audit WHERE pelaku LIKE 'uji-%'")]
            self.assertEqual(sisa, ["uji-baru"])
            # Retensi 0 = mati total.
            self.assertEqual(auth.bersihkan_audit_lama(con, 0), 0)
        finally:
            con.execute("DELETE FROM audit WHERE pelaku LIKE 'uji-%'")
            con.commit()
            con.close()

    def test_44c_export_audit_csv_khusus_admin(self):
        self._login("pdca", "EP")
        resp = self.client.get("/api/dashboard/audit/export?plant=EP")
        self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
        self.assertIn("text/csv", resp.headers.get("Content-Type", ""))
        self.assertIn("attachment", resp.headers.get("Content-Disposition", ""))
        teks = resp.get_data(as_text=True)
        self.assertTrue(teks.startswith("\ufeff"))
        self.assertIn("id,waktu,pelaku,aksi,rinci,plant", teks)
        # Lintas-plant tetap ditolak; TL tidak boleh mengekspor.
        resp = self.client.get("/api/dashboard/audit/export?plant=Snack")
        self.assertEqual(resp.status_code, 403)
        tl = server.app.test_client()
        tl.post("/api/auth/login", json={
            "role": "tl", "plant": "EP", "password": "admin123"})
        resp = tl.get("/api/dashboard/audit/export?plant=EP")
        self.assertEqual(resp.status_code, 403)

    def test_44d_header_keamanan_berlapis(self):
        resp = self.client.get("/dashboard")
        self.assertEqual(resp.headers.get("X-Frame-Options"), "DENY")
        csp = resp.headers.get("Content-Security-Policy", "")
        self.assertIn("frame-ancestors 'none'", csp)
        self.assertIn("default-src 'self'", csp)
        # TV legacy: anti-frame tetap ada, CSP dikecualikan (script inline).
        resp = self.client.get("/tv")
        self.assertEqual(resp.headers.get("X-Frame-Options"), "DENY")
        self.assertNotIn("Content-Security-Policy", resp.headers)
        # HSTS hanya saat DMS_HTTPS=1.
        os.environ["DMS_HTTPS"] = "1"
        try:
            resp = self.client.get("/dashboard")
            self.assertIn("max-age=", resp.headers.get(
                "Strict-Transport-Security", ""))
        finally:
            os.environ.pop("DMS_HTTPS", None)



    def test_45_admin_dapat_membuat_akun_baru(self):
        # Tahap 9: akun per role+plant yang hilang dapat dibuat dari API
        # (UI Akses memakainya). Baris asli dipulihkan persis di finally.
        con = core.connect()
        asli = dict(con.execute(
            "SELECT * FROM akun WHERE role='tl' AND plant='Dairy'").fetchone())
        con.execute("DELETE FROM akun WHERE role='tl' AND plant='Dairy'")
        con.commit(); con.close()
        csrf = self._login("pdca", "Dairy")
        try:
            # Password kurang dari 10 karakter ditolak.
            resp = self.client.post("/api/auth/accounts", json={
                "role": "tl", "password": "pendek"}, headers={"X-CSRF-Token": csrf})
            self.assertEqual(resp.status_code, 400)
            # Role admin lama tidak dapat dibuat lewat jalur ini.
            resp = self.client.post("/api/auth/accounts", json={
                "role": "admin", "password": "sandibaru123"}, headers={"X-CSRF-Token": csrf})
            self.assertEqual(resp.status_code, 400)
            # Pembuatan yang sah: 200 + akun bisa langsung login.
            resp = self.client.post("/api/auth/accounts", json={
                "role": "tl", "password": "sandibaru123"}, headers={"X-CSRF-Token": csrf})
            self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
            self.assertEqual(resp.get_json()["account"]["label"], "TL Dairy")
            tl = server.app.test_client()
            resp = tl.post("/api/auth/login", json={
                "role": "tl", "plant": "Dairy", "password": "sandibaru123"})
            self.assertEqual(resp.status_code, 200, resp.get_data(as_text=True))
            # Duplikat (role, plant) ditolak.
            resp = self.client.post("/api/auth/accounts", json={
                "role": "tl", "password": "sandibaru123"}, headers={"X-CSRF-Token": csrf})
            self.assertEqual(resp.status_code, 400)
            # Aktor TL tidak boleh membuat akun (403 sebelum CSRF).
            resp = tl.post("/api/auth/accounts", json={
                "role": "pdca", "password": "sandibaru123"})
            self.assertEqual(resp.status_code, 403)
        finally:
            con = core.connect()
            con.execute("DELETE FROM akun WHERE role='tl' AND plant='Dairy'")
            con.execute(
                "INSERT INTO akun(id,role,plant,label,password_hash,aktif,"
                "dibuat_pada,login_terakhir) VALUES(?,?,?,?,?,?,?,?)",
                (asli["id"], asli["role"], asli["plant"], asli["label"],
                 asli["password_hash"], asli["aktif"], asli["dibuat_pada"],
                 asli["login_terakhir"]))
            con.commit(); con.close()



    def test_46_healthz_memeriksa_database(self):
        resp = self.client.get("/healthz")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["ok"])
        self.assertTrue(data["db"])
        # Database tidak bisa dibuka (path menunjuk folder) -> 503 jujur.
        asli = core.DB_PATH
        core.DB_PATH = _tmp.name
        try:
            resp = self.client.get("/healthz")
            self.assertEqual(resp.status_code, 503)
            data = resp.get_json()
            self.assertFalse(data["ok"])
            self.assertFalse(data["db"])
        finally:
            core.DB_PATH = asli

    def test_46b_log_file_bila_env_diisi(self):
        import logging as _logging
        path = os.path.join(_tmp.name, "sub", "dms.log")
        os.environ["DMS_LOG_FILE"] = path
        try:
            server._konfigurasi_log()
            handlers = _logging.getLogger().handlers
            berkas = [h for h in handlers
                      if isinstance(h, _logging.handlers.RotatingFileHandler)]
            self.assertEqual(len(berkas), 1)
            self.assertEqual(berkas[0].baseFilename, os.path.abspath(path))
            _logging.getLogger("uji-tahap11").warning("pesan-uji-log-file")
            for h in berkas:
                h.flush()
            with open(path, encoding="utf-8") as f:
                self.assertIn("pesan-uji-log-file", f.read())
        finally:
            os.environ.pop("DMS_LOG_FILE", None)
            server._konfigurasi_log()
        handlers = _logging.getLogger().handlers
        self.assertFalse(any(
            isinstance(h, _logging.handlers.RotatingFileHandler) for h in handlers))



if __name__ == "__main__":
    unittest.main(verbosity=2)

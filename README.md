<div align="center">

<img src="Logo/Logo.png" alt="Garudafood Daily Monitoring" width="240" />

# DMS — Daily Monitoring System

### Digitalisasi papan monitoring harian pabrik: satu kali isi di Excel, semua layar membaca angka yang sama.

[![Python](https://img.shields.io/badge/Python-3.x-05387F?logo=python&logoColor=white)](https://www.python.org)
[![Flask](https://img.shields.io/badge/Flask-API-05387F?logo=flask&logoColor=white)](https://flask.palletsprojects.com)
[![SQLite](https://img.shields.io/badge/SQLite-SQL-3498D0?logo=sqlite&logoColor=white)](https://www.sqlite.org)
[![React](https://img.shields.io/badge/React-19-05387F?logo=react&logoColor=white)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-DFAB1D?logo=vite&logoColor=111111)](https://vite.dev)
[![Status](https://img.shields.io/badge/status-aktif%20berproduksi-DFAB1D?logoColor=111111)](#status-proyek)
[![Docs](https://img.shields.io/badge/docs-lengkap-05387F)](docs/README.md)

</div>

---

## Daftar isi

- [Kenapa DMS Digital?](#kenapa-dms-digital)
- [Fitur Utama](#fitur-utama)
- [Sekilas Tampilan](#sekilas-tampilan)
- [Arsitektur Singkat](#arsitektur-singkat)
- [Quick Start](#quick-start)
- [Struktur Repo](#struktur-repo)
- [Dokumentasi](#dokumentasi)
- [Tim & Branch](#tim--branch)
- [Status Proyek](#status-proyek)
- [Aturan Kunci yang Mengikat](#aturan-kunci-yang-mengikat)
- [Dashboard Fullstack (React + Flask)](#dashboard-fullstack-react--flask)

---

## Kenapa DMS Digital?

Setiap pagi, papan DMS diisi **manual**, lalu direkap ulang, lalu dibaca ulang di rapat — angka bisa beda di tiap papan. DMS digital menyelesaikan ini dengan prinsip sederhana:

> **Petugas tetap mengisi Excel seperti biasa (Ctrl+S). Aplikasi membaca Excel itu otomatis — tidak ada upload, tidak ada isi ulang, tidak ada langkah tambahan (Nol Langkah Tambahan).**

| 😕 Sebelum | 😄 Sesudah |
|---|---|
| Papan tulis / kertas, beda tiap line | TV per divisi, satu layar satu divisi (Satu Divisi per Layar) |
| Rekap manual, angka tak sinkron | Satu catatan, semua layar membaca sumber yang sama (Satu papan, satu catatan) |
| Absensi dikerjakan menyusul | Absensi jadi **gerbang** sebelum DMS (Absensi Dulu) |
| Berkas tercecer, susah ditelusuri | Semua tersimpan di SQLite + jejak audit |
| "Belum diisi" vs "belum tersinkron" tidak jelas | Dibedakan jujur (Status Berkas Jujur) |

---

## Fitur Utama

- 🖥️ **TV Lantai dengan tab dan rotasi** — Absensi · SHE · Quality · Produksi · Delivery · Teknik · Ringkasan; tab bisa diklik, panah keyboard dan rotasi otomatis tetap berjalan
- 📊 **KPI proses mengikuti Excel** — Yield RM, Yield PM, OFRO, OEE, Man Power, dan defect/FTR dibaca dari blok Target/Real workbook; sel kosong atau formula error tidak diubah menjadi angka
- 🔐 **Absensi sebagai gerbang (Absensi Dulu)** — rotasi divisi terkunci sampai kehadiran dikonfirmasi; koreksi hanya lewat Supervisor/DH dengan alasan tercatat
- 📱 **QR absensi per sesi** — pindai di TV → ponsel: ketik nama sendiri, pilih status, lalu konfirmasi kehadiran untuk satu plant/line/tanggal/shift; tanpa daftar nama dan tidak membuka data TV atau dashboard
- 🔄 **Sinkron Excel otomatis, satu arah (Sinkron Excel Otomatis)** — pengawas folder (3 dtk) → ingest → TV menyegar ≤ 10 dtk; aplikasi **tidak pernah** menulis workbook (Kepemilikan Kolom)
- 🔁 **Sinkron bisa dipicu dari dashboard atau TV** — jalur dan hasilnya sama; chip status + tombol sinkron di topbar dashboard, tombol **SINKRON**/`S` di TV, dan revisi bersama menjaga kedua layar menampilkan data yang sama (dashboard ≤ 20 dtk · TV ≤ 10 dtk; TV hanya menggambar ulang bila `revisi` berubah)
- ✏️ **Koreksi web untuk data Excel** — Admin/TL dapat mengedit baris Excel langsung dari tabel: ubah status satu klik, koreksi problem/root cause/action/PIC/due, lalu kembalikan ke nilai workbook bila perlu. Koreksi disimpan sebagai lapisan `kasus_override`; workbook tidak pernah ditulis dan sync berikutnya tidak menghapus koreksi
- 📊 **KPI dihitung dari log kasus** — S1 · S2 · S3 · Harian · Minggu · Bulan (PICA completion rate, lewat tenggat, downtime)
- 🧽 **Tahan data kotor** — parser header bergeser (agnostik baris), tanggal 5 format, PIC berupa tautan → karantina & flag, bukan baris yang dibuang diam-diam
- 🛡️ **Jejak audit** — setiap ketukan absensi, konfirmasi, buka ulang sesi, dan sinkron tercatat di tabel `audit`
- 🚫 **Tidak ada upload untuk petugas** — cukup buka file yang sama + `Ctrl+S`; folder kerja dipindah ke OneDrive sekali oleh IT (junction di path lama)

---

## Sekilas Tampilan

<div align="center">

<img src="docs/assets/mockup/tv.png" alt="Mockup halaman TV SHE" width="720" />
<br/><i>Halaman divisi (SHE): grid KPI S1–Bulan · tabel kasus dari <code>Resume SHE</code> · jumlah PICA terbuka pada judul tabel (tanpa baris ganda)</i>

</div>

---

## Arsitektur Singkat

```mermaid
flowchart LR
    subgraph Petugas["Laptop Petugas Divisi"]
        XL["Excel per divisi<br/>(Resume SHE / QC / Prod)"]
    end
    subgraph Server["Server DMS (Flask + Python)"]
        W["pengawas_folder<br/>poll 3 dtk<br/>debounce 4 dtk"] --> I["Ingest & normalisasi<br/>upsert idempoten"]
        I --> DB[("SQLite<br/>app/var/dms.sqlite3")]
        API["API /api/*<br/>GET /api/state"] --> DB
    end
    subgraph Layar["Tampilan"]
        TV["TV Lantai<br/>/ — rotasi 7 halaman"]
        QR["Landing QR<br/>/s/&lt;token&gt;"]
        AD["Panel Admin<br/>/admin"]
        RX["Frontend React+Vite<br/>src/ — dashboard & login"]
    end
    XL -->|"Ctrl+S (OneDrive sync)"| W
    API --> TV & QR & AD & RX
```

Detail lengkap: **[docs/ALUR_APLIKASI_DMS.md](docs/ALUR_APLIKASI_DMS.md)** · **[docs/API_CONTRACT.md](docs/API_CONTRACT.md)** · **[docs/BACKEND_PLAN.md](docs/BACKEND_PLAN.md)**

---

## Quick Start

### Windows — mode lokal (paling mudah)

Untuk mencoba aplikasi di laptop tanpa menyentuh database produksi:

1. Install **Python 3.10+** dan **Node.js 22 LTS**.
2. Klik dua kali **`install.bat`** dan tunggu sampai selesai.
3. Klik dua kali **`play.bat`**. Browser akan membuka dashboard lokal.

```bat
install.bat
play.bat          rem http://localhost:8000
play.bat 9000     rem jika port 8000 sudah dipakai
```

Kedua script memaksa `DMS_DEMO=1` dan memakai database terpisah
`app\var\dms-lokal.sqlite3`, sehingga data produksi tidak berubah. Login demo memakai
password demo yang sama untuk semua role dan plant: `admin123`
(PDCA, TL, dan admin lama — semua plant). Hentikan server dengan **Ctrl+C**. Untuk mengulang dari data lokal bersih,
hentikan server, hapus `app\var\dms-lokal.sqlite3`, lalu jalankan `install.bat` lagi.

### macOS/Linux atau development dua terminal

```bash
# 1. Install dependency backend dan frontend
pip install -r app/requirements.txt
npm install

# 2. Seed database (baca workbook di docs/reference/ — read-only, tidak diubah)
python3 app/seed_demo.py

# 3. Jalankan API Flask dan frontend React (dua terminal)
python3 app/server.py        # API/TV/QR → http://0.0.0.0:8000
npm run dev                  # Dashboard → http://localhost:5173

# Build produksi frontend; Flask melayani dist/ bila tersedia
npm run build
```

| URL | Isi |
|---|---|
| `/` | 🏠 Landing DMS + pemilih TV (plant/line/token) |
| `/login` | 🔐 Login role + plant |
| `/dashboard` | 📊 Dashboard PDCA (Admin)/TL sesuai plant sesi |
| `/tv` | 📺 TV lantai — tab + rotasi 7 halaman, token terikat plant |
| `/admin` | 🛠️ Panel sinkronisasi Excel lama (PDCA/Admin) |
| `/s/<token>` | 📱 Absensi QR satu sesi; tidak menampilkan daftar nama |
| `/api/state` | 🔌 State papan (JSON) — khusus TV/kredensial |
| `/healthz` | ❤️ Health check |

> 💡 Tekan **`S`** di TV untuk paksa sinkron, **`spasi`** untuk jeda rotasi, **`←/→`** pindah halaman, **`A`** ke Absensi.
> Frontend React aktif berada di **`src/`**. Struktur dan kontrak datanya dijelaskan di **[docs/FRONTEND_STRUCTURE.md](docs/FRONTEND_STRUCTURE.md)** dan **[docs/API_CONTRACT.md](docs/API_CONTRACT.md)**.

### Verifikasi cepat

```bash
python3 -m unittest discover -s tests -v  # 64 test isolasi/API
npm run lint
npm run build
```

Cakupan uji dan batas production dijelaskan pada **[PRD §18](docs/PRD_DMS.md)** dan **[§22](docs/PRD_DMS.md)**.

---

## Struktur Repo

```
📦 DailyMonitoringSystem_App
├── app/                        Backend Flask + Python — ingest Excel, API, auth, TV
│   ├── server.py               route TV/API/SPA (23 route) + pengawas folder
│   ├── dashboard_api.py        API dashboard: kasus, absensi, KPI, upload, audit, ekspor
│   ├── dms_core.py             skema SQL · parser Excel · upsert · KPI
│   ├── auth.py                 login sesi + akun per role/plant
│   ├── notifikasi.py           webhook alert: karantina baru, pengawas bermasalah
│   ├── seed_demo.py            seed awal (demo / produksi)
│   └── registry.json           daftar sumber Excel (9 aktif)
├── src/                        Frontend React 19 + Vite — landing, login, dashboard
├── tests/                      suite unittest backend + uji skrip backup & notifikasi
├── scripts/                    backup.py · check-deps.mjs (penjaga dependensi)
├── ops/                        contoh reverse proxy HTTPS (Caddy / nginx)
├── public/                     favicon · logo hasil olah · ikon SVG
├── Logo/                       sumber logo Garudafood (png + favicon)
├── docs/                       dokumentasi: PRD, alur, kontrak API, rencana, runbook, laporan
├── .gitignore                  dependensi/build · python · .env · app/var/ · log & OS
├── README.md                   dokumen ini
├── install.bat                 pemasangan Windows sekali jalan
└── play.bat                    menjalankan aplikasi lokal (waitress)
```

---

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [docs/PRD_DMS.md](docs/PRD_DMS.md) | 📋 PRD lengkap: scope, role, requirement, alur Mermaid, KPI, keamanan, Supabase/Vercel, UAT, dan roadmap |
| [docs/ALUR_APLIKASI_DMS.md](docs/ALUR_APLIKASI_DMS.md) | 🗺️ Semua alur: role (12 kanonik, +PDCA/TL v1.1), landing QR, 2 dashboard, sinkron Excel, KPI, model data |
| [docs/API_CONTRACT.md](docs/API_CONTRACT.md) | 🔌 Kontrak endpoint: payload, response, enum, kode warna KPI, known gaps |
| [docs/BACKEND_PLAN.md](docs/BACKEND_PLAN.md) | 🛠️ Rencana backend: integrasi Vite, auth Entra ID, deploy, testing, milestone M0–M6 |
| [docs/FRONTEND_STRUCTURE.md](docs/FRONTEND_STRUCTURE.md) | ⚛️ Struktur & penempatan frontend: pohon folder, routing, komponen, data flow, checklist |
| [docs/README.md](docs/README.md) | 📑 Indeks seluruh dokumentasi & cara build deck |
| [docs/laporan/DMS_Aturan_Sistem_v1.md](docs/laporan/DMS_Aturan_Sistem_v1.md) | 📏 Aturan sistem v1.1 — nama manusiawi + komentar (status berkas jujur diperbaiki) |
| [docs/laporan/DMS_TV_PerDivisi_dan_Integrasi_Excel_v1.md](docs/laporan/DMS_TV_PerDivisi_dan_Integrasi_Excel_v1.md) | 📺 TV per divisi · QR satu pintu · sinkron Excel |

---

## Tim & Branch

| Area | Lokasi aktif |
|---|---|
| Backend Flask, TV, QR, auth | `app/` |
| Frontend React + Vite | `src/`, `index.html`, `vite.config.js` |
| Dokumentasi dan kontrak | `docs/` |
| Uji isolasi/API | `tests/` |

Alur kerja: perubahan backend yang menyentuh route/payload wajib memperbarui
`docs/API_CONTRACT.md` pada PR yang sama. Gunakan branch kerja sesi ini dan buka PR ke `main`.

---

## Status Proyek

| Item | Status |
|---|---|
| Ingest Excel (9 sumber, 16.740 baris kasus) | ✅ Jalan |
| TV 7 halaman + gerbang absensi (Absensi Dulu) | ✅ Jalan |
| QR sesi + landing `/s/<token>` | ✅ Jalan |
| Panel admin + jejak audit | ✅ Jalan |
| Delivery & Teknik | ⏳ Menunggu berkas Excel (halaman tampil "menunggu berkas", Kolom Statis, Isi Dinamis/Satu Berkas per Divisi) |
| Frontend React/Vite | ✅ Dashboard, login, KPI, line, kasus, absensi, upload, audit, dan akses di `src/` |
| Auth Entra ID / SSO | ⏳ Tahap C (lihat BACKEND_PLAN) |

---

## Aturan Kunci yang Mengikat

- **Absensi Dulu** Absensi dikerjakan lebih dulu, sebelum DMS · **QR Satu Pintu** QR sesi satu pintu
- **Sinkron Excel Otomatis** Integrasi Excel otomatis, satu arah, terus-menerus · **Nol Langkah Tambahan** Nol langkah tambahan bagi petugas
- **Kepemilikan Kolom** Kepemilikan kolom, bukan kepemilikan aplikasi · **Status Berkas Jujur** "belum diisi" ≠ "belum tersinkron"

---

<div align="center">

<img src="Logo/favicon-32x32.png" alt="favicon" width="32" />

**Garudafood Group — DMS (Daily Monitoring System)**
<br/>Internal use · Boilerplate prototipe · Baca [docs/README.md](docs/README.md) untuk detail

</div>

---

## Dashboard Fullstack (React + Flask)

Selain TV lantai, repo ini sekarang memiliki dashboard fullstack yang memakai backend Flask/SQLite yang sama.

### Menjalankan pengembangan

```bash
# Terminal 1 — API + TV + dashboard production build (port 8000)
python3 -m venv .venv
.venv/bin/pip install -r app/requirements.txt
DMS_DEMO=1 .venv/bin/python app/server.py

# Terminal 2 — React/Vite (port 5173, proxy API ke 8000)
npm install
npm run dev
```

Buka `http://localhost:5173` untuk pengembangan, atau `http://localhost:8000` setelah `npm run build`.

| Alamat | Akses | Isi |
|---|---|---|
| `/` | publik | Landing page DMS |
| `/login` | publik | Login password bersama (tanpa username) |
| `/dashboard` | PDCA (Admin)/TL | Ringkasan, grafik, kasus, absensi, sinkronisasi, upload, audit |
| `/tv` | token TV plant / sesi dashboard | Tampilan TV milik tim lantai produksi |
| `/s/<token>` | QR sesi | Absensi ponsel untuk satu sesi; tanpa daftar nama, hanya berlaku pada tanggal sesi, dan tidak membuka data plant |

Setiap akun terikat pada **satu plant**. Password awal prototipe mengikuti pola:
password demo yang sama untuk semua akun dan plant: `admin123`
(PDCA, TL, dan admin lama). **PDCA adalah admin plant** dan
memegang seluruh kemampuan administrasi. Akun `admin` lama tetap ada untuk
kompatibilitas data, tetapi tidak ditampilkan di layar login.
Ganti melalui menu **Akses & Password** atau environment `DMS_PDCA_<PLANT>_PASSWORD`
dan `DMS_TL_<PLANT>_PASSWORD` sebelum digunakan.

Tidak ada akun, grafik, maupun API laporan lintas plant: PDCA (Admin) dan TL sama-sama
hanya membuka plant yang dipilih saat login.

TV tidak lagi mempercayai parameter `?plant=`. Plant TV berasal dari token TV yang
terikat ke plant. Pada mode demo tersedia `tv-snack-123`, `tv-ep-123`, `tv-np-123`,
`tv-dairy-123`; untuk produksi gunakan `DMS_TV_<PLANT>_TOKEN` atau menu
**Akses & Password → Rotasi token TV**. QR hanya menjadi capability absensi untuk
satu sesi dan memiliki masa berlaku. Uji isolasi TV/QR:
`.venv/bin/python tests/test_tv_qr_security.py`.

### Mode dummy dan Excel produksi

- `DMS_DEMO=1` (default): data contoh diberi label **DATA DUMMY** dan tidak dicampur dengan Excel produksi. Data hari berjalan dilengkapi lagi secara otomatis bila server tetap hidup melewati pergantian hari, sehingga dashboard dan TV tidak mendadak kosong.
- `DMS_DB_PATH` opsional untuk memisahkan file SQLite. Script Windows lokal mengisinya dengan `app\var\dms-lokal.sqlite3`; tanpa variabel ini aplikasi tetap memakai `app/var/dms.sqlite3`.
- `DMS_DEMO=0`: dashboard membaca hasil ingest Excel. Daftarkan dan baca workbook sekali dengan:
  ```bash
  DMS_DEMO=0 .venv/bin/python app/seed_demo.py   # tanpa sesi/nama demo
  DMS_DEMO=0 PYTHONPATH=app .venv/bin/python -m waitress --listen=0.0.0.0:8000 server:app
  ```
  Master line/pegawai production diimpor terpisah; seed Line 9/Line 10 dan nama contoh tidak dibuat.
- Tombol **Sinkronkan sekarang** memproses sumber pada plant aktif. Pengawas folder tetap berjalan setiap ±3 detik.
- Upload fallback selalu melalui validasi → pratinjau → konfirmasi, membawa label sumber, dan dapat di-rollback Admin/PDCA.

### Backup, restore, dan retensi (produksi)

- **Jalankan server produksi dengan waitress satu proses** (pengawas folder
  Excel berjalan di dalam proses yang sama; jangan multi-worker):
  `PYTHONPATH=app .venv/bin/python -m waitress --listen=0.0.0.0:8000 server:app`.
  `python app/server.py` hanya untuk pengembangan lokal.
- **Backup:** hentikan server, salin file SQLite (`DMS_DB_PATH`, default
  `app/var/dms.sqlite3`) beserta `.secret_key` di folder yang sama ke tempat
  aman. Untuk backup tanpa berhenti: `sqlite3 <db> ".backup <tujuan>"`.
- **Restore:** timpa file DB (dan `.secret_key`) dari cadangan, lalu nyalakan
  server. Folder `app/var/` tidak ikut git.
- **Environment:** `DMS_HTTPS=1` mengaktifkan cookie Secure + HSTS;
  `DMS_LOG_LEVEL` = DEBUG/INFO/WARNING/ERROR (default INFO);
  `DMS_AUDIT_RETENTION_DAYS` > 0 membersihkan audit lebih tua dari umur itu
  saat server mulai (default 0 = tidak pernah dibersihkan);
  `DMS_LOG_FILE` menulis log ke berkas berotasi 5 MB × 5 (kosong = console saja);
  `DMS_ALERT_WEBHOOK_URL` mengirim notifikasi JSON (karantina baru, pengawas
  bermasalah) ke webhook Power Automate/Teams — kosong = mati, jeda kirim per
  kejadian diatur `DMS_ALERT_MIN_JEDA_DETIK` (default 300).
  Backup terjadwal: jalankan `scripts/backup.py` (folder `DMS_BACKUP_DIR`,
  pertahankan `DMS_BACKUP_JUMLAH` salinan terakhir) via Task Scheduler/cron.
  Contoh reverse proxy HTTPS ada di `ops/`; panduan insiden di `docs/RUNBOOK.md`.

### Keamanan yang sudah diterapkan

Password di-hash, sesi HttpOnly/SameSite, token CSRF untuk mutasi, pembatasan percobaan login, filter plant di server,
koreksi data Excel disimpan sebagai override di database (workbook tidak pernah ditulis), serta audit untuk login/CRUD/absensi/upload/sinkronisasi. Semua role yang meminta
plant lain mendapat `403`; respons dashboard tidak lagi memuat perbandingan lintas plant.

Untuk publikasi internet: gunakan HTTPS (`DMS_HTTPS=1`), production WSGI server di belakang reverse proxy, `DMS_SECRET_KEY`,
password baru, backup SQLite, dan jangan memakai password awal. Endpoint admin/sinkronisasi lama (`/api/admin`, `/api/sync`, `/api/buka`)
membutuhkan role Admin/PDCA.

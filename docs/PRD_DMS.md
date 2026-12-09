# Product Requirements Document — Daily Monitoring System (DMS)

| Atribut | Nilai |
|---|---|
| Produk | Daily Monitoring System (DMS) |
| Versi dokumen | 1.0 |
| Status | Draft untuk review dan perencanaan production |
| Tanggal | 4 Desember 2026 |
| Platform | Web dashboard, TV browser, QR mobile web |
| Frontend production | React/Vite di Vercel |
| Backend production | Flask API + Excel worker pada host always-on |
| Database production | Supabase PostgreSQL |
| File storage production | Supabase Storage untuk upload fallback |
| Sumber data utama | Microsoft Excel/OneDrive/folder bersama |
| Pemilik dashboard/akses | Tim DMS/fullstack |
| Pemilik tampilan TV | Tim lantai produksi/colleague |

> **Catatan status:** Dokumen ini adalah target product requirements. Prototipe saat ini sudah memiliki banyak fungsi inti, tetapi belum otomatis berarti production-ready. Status implementasi dan ketergantungan data dijelaskan pada bagian 22.

---

## Daftar isi

1. Ringkasan produk
2. Latar belakang dan masalah
3. Tujuan, non-tujuan, dan indikator keberhasilan
4. Ruang lingkup
5. Pengguna, peran, dan hak akses
6. Asumsi dan dependensi
7. Prinsip desain dan pengalaman pengguna
8. Arsitektur dan teknologi
9. Kebutuhan fungsional
10. Alur pengguna dan alur sistem
11. Aturan data dan definisi KPI
12. Model data logis
13. Integrasi Excel dan kualitas data
14. Keamanan dan privasi
15. Kebutuhan nonfungsional
16. Audit, logging, dan observability
17. Penanganan error dan empty state
18. Strategi pengujian dan UAT
19. Deployment, konfigurasi, dan migrasi
20. Tahapan rilis
21. Risiko dan mitigasi
22. Status prototipe dan kebutuhan production
23. Pertanyaan terbuka
24. Kriteria penerimaan rilis
25. Glosarium

---

## 1. Ringkasan produk

DMS adalah sistem monitoring harian produksi yang membaca data dari workbook Excel divisi, menampilkannya dalam dashboard web dan layar TV, serta menyediakan alur absensi, tindak lanjut kasus/PICA, sinkronisasi Excel, upload fallback, dan audit.

Sistem memiliki tiga permukaan utama:

1. **Landing dan login** untuk pengguna internal.
2. **Dashboard responsif** untuk Admin, PDCA, dan TL dalam satu plant.
3. **TV dan QR mobile web** untuk monitoring lantai produksi dan absensi sesi.

Prinsip utama produk:

- **Satu sesi/akun = satu plant.** Tidak ada pilihan “Semua plant”, laporan lintas plant, atau grafik perbandingan plant.
- **Excel tetap menjadi source of truth** untuk data yang berasal dari workbook.
- **Aplikasi tidak menulis kembali ke workbook sumber.**
- **Setiap line memiliki tampilan sendiri**, tetapi line tetap berada dalam batas isolasi plant.
- **Belum ada data bukan berarti nol.** Line/divisi tanpa data harus tetap tampil dengan status yang jujur.
- **TV adalah presentasi; QR adalah capability terbatas** untuk absensi/konfirmasi satu sesi.
- Data dummy harus selalu diberi label **DATA DUMMY**.

---

## 2. Latar belakang dan masalah

Sebelum digitalisasi, data DMS tersebar di beberapa workbook dan papan monitoring. Kondisi ini menimbulkan beberapa masalah:

- Sulit melihat status kasus, penyelesaian PICA, dan kelengkapan pengisian secara konsisten.
- Data per line bercampur sehingga tindak lanjut tidak selalu jelas pemiliknya.
- Rekap manual memakan waktu dan rawan perbedaan angka.
- Status file tidak selalu terlihat: file belum ada, belum tersinkron, dan memang tidak ada kasus sering tercampur.
- Absensi awal shift dan konfirmasinya belum memiliki jejak digital yang kuat.
- Akses berbasis URL/plant query tidak cukup aman untuk penggunaan internet.
- Jika integrasi Excel gagal, dibutuhkan jalur darurat yang tervalidasi dan teraudit.

DMS harus mengatasi masalah tersebut tanpa mengubah kebiasaan utama petugas: mereka tetap mengisi Excel seperti biasa.

---

## 3. Tujuan, non-tujuan, dan indikator keberhasilan

### 3.1 Tujuan

1. Menyediakan satu tampilan monitoring yang konsisten untuk setiap plant dan line.
2. Menghitung KPI dari data yang dapat ditelusuri, bukan angka karangan.
3. Mempercepat tindak lanjut kasus dan PICA.
4. Mendigitalkan absensi awal shift dan konfirmasinya.
5. Menjaga integrasi Excel tetap satu arah, otomatis, dan idempotent.
6. Menyediakan fallback upload yang aman ketika integrasi normal gagal.
7. Menegakkan isolasi plant dan line pada UI, API, TV, QR, dan audit.
8. Menyediakan dasar production deployment menggunakan Vercel dan Supabase.

### 3.2 Non-tujuan

- Tidak membuat aplikasi mobile native.
- Tidak menulis atau memperbaiki workbook sumber secara otomatis.
- Tidak menyediakan dashboard/laporan lintas plant.
- Tidak menggantikan desain TV milik tim lantai produksi tanpa persetujuan.
- Tidak menghitung OEE, yield, defect, atau indeks proses tanpa sumber/pemetaan yang jelas.
- Tidak mewajibkan SSO atau Supabase Auth pada rilis pertama.
- Tidak menggunakan microservices atau Kubernetes untuk rilis awal.
- Tidak menjadikan QR sebagai akses umum ke dashboard atau data plant.

### 3.3 Indikator keberhasilan

| Indikator | Target awal |
|---|---|
| Kesesuaian angka dashboard dengan workbook/hasil hitung yang disetujui | 100% untuk sampel UAT |
| Ingest ulang file yang sama | 0 tambah, 0 ubah |
| Perubahan satu baris non-kunci | Terdeteksi sebagai pembaruan, bukan duplikasi |
| Akses plant lain melalui manipulasi parameter/token | Selalu ditolak atau diabaikan; tidak ada data bocor |
| Line tanpa kasus | Tetap tampil dengan status “belum diisi/belum ada data” |
| Kelengkapan absensi sebelum DMS | Terkonfirmasi atau memiliki status pengecualian yang jelas |
| Waktu deteksi perubahan Excel setelah file stabil | Umumnya ≤ 60 detik pada kondisi jaringan normal |
| Audit mutasi penting | 100% memiliki pelaku, waktu, aksi, dan plant |
| Pengguna production | Mampu menjalankan alur utama tanpa pendampingan developer |

---

## 4. Ruang lingkup

### 4.1 Dalam ruang lingkup

- Landing page interaktif dan login.
- Login password bersama berdasarkan role dan plant.
- Dashboard responsif dengan filter line, tanggal, dan shift.
- Kartu KPI, grafik, tabel prioritas, dan status pilar.
- Halaman KPI format papan EP.
- Master line dan tampilan per line.
- CRUD kasus manual dengan soft delete.
- Data Excel tidak ditulis balik oleh aplikasi; koreksi web disimpan sebagai override di database.
- Absensi, konfirmasi, penguncian, dan buka ulang teraudit.
- Registrasi sumber Excel per plant/divisi.
- Watcher, validasi, normalisasi, ingest idempotent, dan karantina.
- Fallback upload dengan preview, commit, dan rollback.
- TV per plant/line dengan token TV.
- QR sesi dengan masa berlaku dan pembatasan capability.
- Manajemen password dan token TV oleh Admin plant.
- Audit trail dan status sinkronisasi.
- Migrasi production ke Supabase PostgreSQL dan deployment frontend ke Vercel.

### 4.2 Di luar ruang lingkup rilis pertama

- Perbandingan antarplant atau konsol pusat lintas plant.
- Native Android/iOS.
- Penulisan kembali data ke Excel.
- Otomasi rumus OEE/yield/defect tanpa workbook mapping.
- Master employee self-service yang kompleks.
- Workflow approval berjenjang di luar buka ulang absensi.
- Business intelligence/data warehouse terpisah.
- Integrasi ERP, HRIS, atau MES, kecuali disepakati kemudian.

---

## 5. Pengguna, peran, dan hak akses

### 5.1 Peran

| Peran | Deskripsi |
|---|---|
| Admin | Pengelola plant; akses operasional penuh dan pengaturan akun/token TV |
| PDCA | Pengguna pendampingan/peningkatan continuous improvement dalam plant |
| TL/Team Leader | Pengguna operasional monitoring, kasus, dan absensi dalam plant |
| TV Device | Perangkat presentasi dengan token TV yang terikat pada plant |
| Pengguna QR | Pemegang capability sementara untuk absensi/konfirmasi satu sesi |

### 5.2 Aturan umum

- Admin, PDCA, dan TL hanya dapat mengakses plant yang dipilih saat login.
- Tidak ada akun global atau plant `*`.
- Role tidak memberikan akses lintas plant.
- Semua pemeriksaan role dan plant dilakukan di server.
- Data Excel tidak dapat diubah melalui dashboard oleh role apa pun.
- QR bukan role dashboard dan tidak dapat membuka API dashboard/TV state.

### 5.3 Matriks hak akses target v1

Matriks ini mengikuti perilaku prototipe saat ini. Pengetatan lebih lanjut harus disepakati sebelum production.

| Fitur | Admin | PDCA | TL | TV token | QR sesi |
|---|:---:|:---:|:---:|:---:|:---:|
| Melihat dashboard/KPI/line/kasus plant sendiri | Ya | Ya | Ya | Terbatas pada TV | Tidak |
| CRUD kasus manual plant sendiri | Ya | Ya | Ya | Tidak | Tidak |
| Mengubah data hasil Excel | Tidak | Tidak | Tidak | Tidak | Tidak |
| Melihat status sumber dan riwayat ingest plant sendiri | Ya | Ya | Ya | Status pada TV | Tidak |
| Menjalankan sinkronisasi plant sendiri | Ya | Ya | Ya | Ya, melalui TV | Tidak |
| Upload preview dan commit | Ya | Ya | Ya | Tidak | Tidak |
| Rollback upload | Ya | Ya | Tidak | Tidak | Tidak |
| Mengubah status absensi | Ya | Ya | Ya | Ya | Ya, sesi terkait |
| Konfirmasi absensi | Ya | Ya | Ya | Ya | Ya, sesi terkait |
| Buka ulang absensi dengan alasan | Ya | Ya | Tidak | Tidak | Tidak |
| Melihat audit plant sendiri | Ya | Ya | Ya | Tidak | Tidak |
| Mengelola password akun plant | Ya | Tidak | Tidak | Tidak | Tidak |
| Melihat/merotasi token TV plant | Ya | Tidak | Tidak | Tidak | Tidak |
| Membuka TV plant | Ya, melalui sesi/token | Ya | Ya | Ya | Tidak |

---

## 6. Asumsi dan dependensi

1. Plant awal yang terdaftar adalah **Snack, EP, NP, dan Dairy**.
2. Nama **Line 9 dan Line 10** hanya seed/prototipe saat `DMS_DEMO=1`, bukan master pabrik final. Production wajib mengimpor master line sebenarnya.
3. Workbook acuan tersedia di `docs/reference/`, tetapi file bernama persis `EP_3Nov` belum ditemukan di workspace.
4. Definisi KPI proses seperti OEE, yield, defect, dan indeks perlu divalidasi terhadap workbook/papan asli.
5. Backend production membutuhkan host always-on; Vercel saja tidak cukup untuk watcher Excel.
6. Terdapat akun/organisasi Vercel dan Supabase serta pilihan region yang disetujui.
7. Petugas memiliki akses ke workbook melalui OneDrive, SharePoint sync, atau folder bersama.
8. Perangkat TV memiliki browser modern dan koneksi ke backend.
9. Production harus mengonfigurasi zona waktu plant (umumnya **Asia/Jakarta**). Prototipe saat ini mengikuti waktu lokal server.
10. Master pegawai dan aturan shift harus disediakan sebelum absensi production digunakan.

---

## 7. Prinsip desain dan pengalaman pengguna

### 7.1 Design principles

- **Sederhana:** informasi terpenting terlihat tanpa banyak konfigurasi.
- **Jujur terhadap data:** bedakan belum ada file, belum sinkron, belum diisi, dan nol.
- **Plant-scoped by default:** plant bukan filter bebas, melainkan batas akses.
- **Line sebagai unit kerja:** setiap line memiliki ringkasan dan dashboard.
- **Read-only untuk Excel:** koreksi data Excel dilakukan di workbook.
- **Audit by design:** setiap mutasi penting meninggalkan jejak.
- **TV tetap TV:** dashboard tidak mengambil alih atau merusak presentasi TV yang sudah ada.

### 7.2 Design system

Design system harus mendokumentasikan:

- Warna navy, teal, gold, dan warna pilar.
- Warna status kasus dan status KPI.
- Tipografi, ukuran angka KPI, spacing, radius, border, dan shadow.
- Button, input, select, date picker, modal, toast, tabs, badge, tabel, pagination.
- Kartu KPI, kartu line, grafik, filter bar, dan empty state.
- Breakpoint desktop, tablet, dan mobile.
- Focus state, keyboard navigation, dan kontras warna.

### 7.3 Halaman utama

| Halaman | Tujuan |
|---|---|
| Landing | Menjelaskan produk dan mengarahkan ke login/TV |
| Login | Memilih plant dan role, lalu memasukkan password |
| Ringkasan | KPI, grafik, status pilar, dan prioritas tindak lanjut |
| KPI Harian | Grid target vs realisasi per periode dan pilar |
| Lini Produksi | Kartu dan dashboard setiap line |
| Data Kasus | Pencarian, filter, CRUD manual, dan sumber data |
| Absensi | Status kehadiran, konfirmasi, dan buka ulang |
| Sinkronisasi | Status sumber, riwayat ingest, karantina, sync manual |
| Upload Data | Staging, validasi, preview, commit, rollback |
| Audit Trail | Jejak aktivitas plant |
| Akses & Password | Password akun dan token TV |
| TV | Presentasi lantai produksi |
| QR Session | Absensi/konfirmasi mobile untuk satu sesi |

### 7.4 Responsive dan aksesibilitas

- Dashboard harus usable pada desktop, tablet, dan ponsel.
- Tabel besar boleh scroll horizontal; kolom identitas utama harus tetap terbaca.
- Aksi destruktif memerlukan konfirmasi.
- Form memiliki label, error message, dan focus state.
- Jangan mengandalkan warna saja; status juga memiliki teks/ikon.
- TV memakai stage 1600×900 yang diskalakan dan tetap terbaca pada layar 16:9.

---

## 8. Arsitektur dan teknologi

### 8.1 Arsitektur target

```text
Excel / OneDrive / Folder Bersama
                │
                ▼
      Flask Excel Worker + Watcher
                │
                ▼
          Flask REST API ───────────────┐
                │                       │
                ▼                       ▼
       Supabase PostgreSQL       Supabase Storage
                │                (upload fallback)
                ▼
       Vercel — React/Vite
        │             │
        ▼             ▼
   Dashboard       TV + QR Mobile
```

### 8.2 Pembagian tanggung jawab

| Komponen | Teknologi/tempat | Tanggung jawab |
|---|---|---|
| Frontend | React/Vite di Vercel | UI, routing, visualisasi, state tampilan |
| Backend API | Flask pada host always-on | Auth, RBAC, plant scoping, query, mutasi, TV/QR |
| Excel worker | Proses/service terpisah atau thread terkontrol pada backend | Watch, validasi, parse, ingest, retry |
| Database | Supabase PostgreSQL | Data operasional, master, audit, token hash |
| Object storage | Supabase Storage | File upload fallback privat |
| Workbook | OneDrive/SharePoint/folder bersama | Source of truth data Excel |
| Reverse proxy | Vercel rewrite atau reverse proxy backend | Satu origin, cookie first-party, HTTPS |

### 8.3 Keputusan arsitektur penting

1. **Vercel tidak menjalankan watcher Excel.** Vercel Functions tidak memiliki filesystem persisten atau background process yang sesuai.
2. **Frontend tidak memegang Supabase `service_role` key.**
3. Pada arsitektur awal, frontend mengakses data melalui Flask API, bukan query langsung ke Supabase.
4. Jika di masa depan browser mengakses Supabase langsung/Realtime, aktifkan RLS berbasis plant dan role.
5. Cookie session harus first-party melalui rewrite/proxy jika memungkinkan.
6. Supabase Auth bersifat opsional untuk fase berikutnya; model password bersama v1 dapat tetap menggunakan auth Flask.
7. Gunakan environment terpisah untuk development, staging, dan production.

### 8.4 Environment variables utama

| Variabel | Fungsi |
|---|---|
| `DMS_DEMO` | `1` untuk data dummy, `0` untuk production |
| `DMS_DB_PATH` | Lokasi SQLite opsional; script lokal Windows memakai `app/var/dms-lokal.sqlite3` agar terpisah dari database production |
| `DMS_SECRET_KEY` | Secret session/ kriptografi aplikasi |
| `DMS_HTTPS` | Mengaktifkan cookie Secure |
| `DATABASE_URL` | Koneksi Supabase PostgreSQL |
| `SUPABASE_URL` | URL proyek Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Hanya di backend untuk Storage/administrasi |
| `SUPABASE_STORAGE_BUCKET` | Bucket privat upload fallback |
| `DMS_TV_<PLANT>_TOKEN` | Token awal TV per plant, opsional |
| `DMS_ADMIN_<PLANT>_PASSWORD` | Password awal Admin per plant |
| `DMS_PDCA_<PLANT>_PASSWORD` | Password awal PDCA per plant |
| `DMS_TL_<PLANT>_PASSWORD` | Password awal TL per plant |

---

## 9. Kebutuhan fungsional

Prioritas: **P0** = wajib untuk production pilot; **P1** = penting setelah alur inti stabil; **P2** = pengembangan lanjutan.

### 9.1 Landing dan autentikasi

| ID | Prioritas | Kebutuhan |
|---|---|---|
| AUTH-01 | P0 | Landing memiliki navigasi Beranda, Fitur, Cara kerja, Keamanan, active-section tracking, smooth scroll, dan menu mobile. |
| AUTH-02 | P0 | Login menggunakan plant, role, dan password; tidak memerlukan username. |
| AUTH-03 | P0 | Plant yang berhasil login menjadi batas seluruh sesi. |
| AUTH-04 | P0 | Password disimpan sebagai hash dan tidak pernah dikembalikan oleh API. |
| AUTH-05 | P0 | Session cookie menggunakan HttpOnly, SameSite, Secure di HTTPS, dan masa berlaku terbatas. |
| AUTH-06 | P0 | Login memiliki throttling dan audit keberhasilan/kegagalan. |
| AUTH-07 | P0 | Semua mutation dashboard dilindungi CSRF. |
| AUTH-08 | P0 | Sesi lama dengan plant `*` atau plant tidak valid harus ditolak. |
| AUTH-09 | P0 | Logout menghapus sesi dan mencatat audit. |
| AUTH-10 | P1 | Admin dapat mengganti password akun dalam plant yang sama. |

### 9.2 Dashboard dan filter

| ID | Prioritas | Kebutuhan |
|---|---|---|
| DASH-01 | P0 | Dashboard menampilkan ringkasan kasus, open/progress, PICA completion, overdue, downtime, dan kehadiran. |
| DASH-02 | P0 | Filter line, tanggal, dan shift tersedia; plant terkunci sesuai sesi. |
| DASH-03 | P0 | Grafik menampilkan tren, status pilar, completion terhadap target, dan downtime yang relevan. |
| DASH-04 | P0 | Status sinkronisasi dan sumber data terlihat. |
| DASH-05 | P0 | Daftar prioritas menampilkan kasus open/progress berdasarkan tenggat. |
| DASH-06 | P0 | Semua query API memvalidasi plant terhadap sesi, meskipun parameter plant dimanipulasi. |
| DASH-07 | P0 | Mode demo menampilkan label DATA DUMMY dan tidak mencampur data dummy dengan Excel production. |
| DASH-08 | P1 | Pengguna dapat membagikan URL dengan filter non-sensitif seperti tanggal/divisi. |

### 9.3 Lini produksi

| ID | Prioritas | Kebutuhan |
|---|---|---|
| LINE-01 | P0 | Master line menjadi sumber daftar line; line tidak hilang hanya karena tidak memiliki kasus. |
| LINE-02 | P0 | Setiap kartu line menampilkan total/open/progress, completion, overdue, downtime, absensi, dan status pilar. |
| LINE-03 | P0 | Setiap line memiliki dashboard khusus dengan KPI, grafik, dan kasus line tersebut. |
| LINE-04 | P0 | Line tanpa data menampilkan “belum ada data/belum diisi”, bukan performa nol. |
| LINE-05 | P0 | Tombol TV line hanya membawa parameter navigasi line; plant ditentukan server. |
| LINE-06 | P1 | Admin dapat mengelola nama, urutan, dan status aktif line dari master. |

### 9.4 KPI

| ID | Prioritas | Kebutuhan |
|---|---|---|
| KPI-01 | P0 | KPI Harian menggunakan format Target, S1, S2, S3, Harian, Minggu, Bulan. |
| KPI-02 | P0 | KPI dapat difilter berdasarkan plant session, line, tanggal, dan pilar. |
| KPI-03 | P0 | PICA completion, overdue, dan downtime dihitung dari data yang tersimpan. |
| KPI-04 | P0 | Kelompok tanpa data menampilkan `—`/abu-abu, bukan angka nol. |
| KPI-05 | P0 | SHE, Quality, dan Production menampilkan label KPI proses sesuai referensi EP. |
| KPI-06 | P0 | Nilai OEE, yield, defect, dan indeks proses hanya tampil jika sumber/pemetaannya tersedia. |
| KPI-07 | P0 | Target KPI memiliki versi atau masa berlaku agar perubahan target tidak mengubah histori. |
| KPI-08 | P1 | Pengguna berwenang dapat melihat rincian asal angka dan sumber workbook. |
| KPI-09 | P1 | Pemetaan sel workbook dan target per plant/line dapat dikonfigurasi tanpa mengubah kode. |

### 9.5 Kasus dan PICA

| ID | Prioritas | Kebutuhan |
|---|---|---|
| CASE-01 | P0 | Daftar kasus mendukung filter divisi, status, line, tanggal, shift, pencarian, dan pagination. |
| CASE-02 | P0 | Data Excel menampilkan sumbernya dan dapat dikoreksi Admin/TL dari web sebagai override; workbook tidak pernah ditulis. |
| CASE-03 | P0 | Pengguna dapat membuat, mengubah, dan soft-delete kasus manual sesuai hak akses. |
| CASE-04 | P0 | Field minimum mencakup plant, line, divisi, tanggal, shift, masalah, status, PIC, dan due date. |
| CASE-05 | P0 | Status dinormalisasi menjadi OPEN, PROGRESS, atau CLOSE. |
| CASE-06 | P0 | Overdue dihitung dari due date dan status belum close. |
| CASE-07 | P0 | Perubahan manual dan penghapusan tercatat dalam audit. |
| CASE-08 | P1 | Lampiran/foto before-after dapat ditambahkan jika storage dan kebijakan file disetujui. |
| CASE-09 | P1 | Riwayat perubahan kasus dapat dilihat per kasus. |

### 9.6 Absensi

| ID | Prioritas | Kebutuhan |
|---|---|---|
| ATT-01 | P0 | Sesi absensi unik untuk plant, line, tanggal, dan shift. |
| ATT-02 | P0 | Status kehadiran mencakup hadir, sakit, izin, alpa, terlambat, dinas luar, dan belum pasti. |
| ATT-03 | P0 | Konfirmasi mengunci absensi dari perubahan biasa. |
| ATT-04 | P0 | Konfirmasi mengubah status “belum pasti” menjadi “hadir” sesuai aturan prototipe. |
| ATT-05 | P0 | Admin/PDCA dapat membuka ulang dengan alasan yang tercatat. |
| ATT-06 | P0 | Semua perubahan absensi memiliki pelaku, waktu, dan plant. |
| ATT-07 | P0 | Master pegawai production menggantikan daftar nama dummy. Mode non-demo tidak boleh membuat nama contoh; roster kosong menghasilkan empty state. |
| ATT-08 | P1 | Aturan shift dan toleransi keterlambatan dapat dikonfigurasi. |
| ATT-09 | P0 | UI absensi selalu memilih satu shift. Filter umum “semua shift” dibaca sebagai Shift 1 pada halaman absensi dan tidak mencampur sesi. |

### 9.7 Sinkronisasi Excel

| ID | Prioritas | Kebutuhan |
|---|---|---|
| EXC-01 | P0 | Sumber didaftarkan per plant, divisi, path, dan sheet. |
| EXC-02 | P0 | Watcher memeriksa perubahan berkala dan menunggu ukuran/mtime stabil. |
| EXC-03 | P0 | File lock Excel `~$...` dan file yang sedang ditulis tidak diproses. |
| EXC-04 | P0 | Header dicari berdasarkan nama/alias, bukan nomor baris tetap. |
| EXC-05 | P0 | Tanggal, shift, line, status, dan teks dinormalisasi. |
| EXC-06 | P0 | Ingest bersifat idempotent dan transaksional per sumber. |
| EXC-07 | P0 | Baris tidak valid masuk karantina dengan alasan dan cuplikan data. |
| EXC-08 | P0 | Kegagalan satu sumber tidak menghentikan sumber lain. |
| EXC-09 | P0 | Baris yang hilang dari sumber ditandai soft-delete sesuai aturan retensi. |
| EXC-10 | P0 | Riwayat ingest menampilkan tambah, ubah, karantina, dan pesan. |
| EXC-11 | P0 | Sync manual hanya memproses sumber dalam plant pengguna/token. |
| EXC-12 | P1 | Terdapat retry/backoff dan indikator worker hidup/mati. |

### 9.8 Fallback upload

| ID | Prioritas | Kebutuhan |
|---|---|---|
| UPL-01 | P0 | Upload hanya menerima workbook yang diizinkan dan memiliki batas ukuran. |
| UPL-02 | P0 | File disimpan sementara di area staging/private storage. |
| UPL-03 | P0 | Sistem memvalidasi struktur, header, dan baris sebelum commit. |
| UPL-04 | P0 | Pengguna melihat preview jumlah valid/tidak valid dan contoh kesalahan. |
| UPL-05 | P0 | Commit dan rollback berjalan transaksional. |
| UPL-06 | P0 | Data hasil upload diberi label sumber upload dan batch ID. |
| UPL-07 | P0 | Rollback hanya dapat dilakukan role berwenang dan selama batch memenuhi syarat. |
| UPL-08 | P0 | Semua aktivitas upload dan rollback tercatat dalam audit. |

### 9.9 TV

| ID | Prioritas | Kebutuhan |
|---|---|---|
| TV-01 | P0 | TV menggunakan token yang terikat pada plant. |
| TV-02 | P0 | Parameter `plant` pada URL tidak menjadi identitas atau sumber otorisasi. |
| TV-03 | P0 | Line pada URL divalidasi terhadap master line plant token. |
| TV-04 | P0 | Token TV disimpan sebagai hash di database. |
| TV-05 | P0 | Token dikirim melalui header untuk mutation; cookie saja tidak cukup. |
| TV-06 | P0 | TV state hanya memuat data, sumber, dan perubahan milik plant token. |
| TV-07 | P0 | TV melakukan refresh berkala dan menampilkan status reconnect. |
| TV-08 | P0 | Admin dapat merotasi token; token lama langsung tidak berlaku. |
| TV-09 | P0 | Pengguna dashboard yang membuka TV mendapat token sementara sesuai plant sesinya. |
| TV-10 | P1 | Token awal production dapat berasal dari environment atau file server berizin terbatas. |

### 9.10 QR sesi

| ID | Prioritas | Kebutuhan |
|---|---|---|
| QR-01 | P0 | QR berisi token acak yang terikat pada satu sesi absensi. |
| QR-02 | P0 | QR memiliki masa berlaku; default prototipe 12 jam dan dapat dikonfigurasi. |
| QR-03 | P0 | QR hanya dapat membaca halaman sesi dan melakukan absensi/konfirmasi sesi tersebut. Halaman QR tidak menampilkan akses TV/admin atau data divisi. |
| QR-04 | P0 | QR tidak dapat membuka `/api/state`, dashboard, atau data plant lain. |
| QR-05 | P0 | QR kedaluwarsa/dicabut menghasilkan status 410 dan halaman yang jelas. |
| QR-06 | P0 | Gambar QR hanya dibuat untuk token yang valid dan dalam plant yang sama. |
| QR-07 | P0 | Respons QR/sesi menggunakan no-store dan no-referrer. |
| QR-08 | P1 | Token dapat diputar otomatis saat TV memuat sesi yang sudah kedaluwarsa/dicabut. |

### 9.11 Administrasi dan audit

| ID | Prioritas | Kebutuhan |
|---|---|---|
| ADM-01 | P0 | Admin dapat melihat akun dalam plant sendiri. |
| ADM-02 | P0 | Admin dapat mengganti password akun plant sendiri. |
| ADM-03 | P0 | Admin dapat melihat metadata token TV tanpa melihat hash. |
| ADM-04 | P0 | Rotasi token menampilkan token baru satu kali dan mencabut token lama. |
| AUD-01 | P0 | Audit mencatat login, logout, mutasi kasus, absensi, upload, sync, dan rotasi token. |
| AUD-02 | P0 | Audit memiliki waktu, pelaku, aksi, rincian, dan plant. |
| AUD-03 | P0 | Pengguna hanya melihat audit plant sendiri. |
| AUD-04 | P1 | Audit dapat difilter berdasarkan tanggal, pelaku, dan aksi. |
| AUD-05 | P1 | Audit memiliki kebijakan retensi dan ekspor yang disetujui. |

---

## 10. Alur pengguna dan alur sistem

### 10.1 Alur login dan isolasi plant

```mermaid
flowchart TD
    A[Buka halaman login] --> B[Pilih plant dan role]
    B --> C[Masukkan password bersama]
    C --> D{Valid?}
    D -- Tidak --> E[Tampilkan error dan catat percobaan]
    E --> C
    D -- Ya --> F[Buat session: role + plant]
    F --> G[Simpan cookie HttpOnly/SameSite]
    G --> H[Buka dashboard plant]
    H --> I[Setiap API memeriksa plant session]
    I --> J{Plant sesuai?}
    J -- Tidak --> K[403 / data tidak dikembalikan]
    J -- Ya --> L[Kembalikan data plant tersebut]
```

### 10.2 Alur dashboard per line

```mermaid
flowchart TD
    A[Buka Lini Produksi] --> B[Ambil master line plant]
    B --> C[Untuk setiap line master, hitung kasus dan absensi]
    C --> D[Tampilkan semua line aktif dari master]
    D --> E{Line memiliki data?}
    E -- Tidak --> F[Tampilkan kartu line: belum ada data/belum diisi]
    E -- Ya --> G[Hitung KPI dan status pilar]
    F --> F2[Jangan buat line baru dari baris di luar master]
    F2 --> H[Buka dashboard line]
    G --> H
    H --> I[Filter tanggal/shift]
    I --> J[Tampilkan KPI, grafik, kasus, dan absensi line]
```

### 10.3 Alur sinkronisasi Excel

```mermaid
flowchart TD
    A[Watcher memeriksa sumber] --> B{File ada dan berubah?}
    B -- Tidak --> A
    B -- Ya --> C{File stabil dan tidak terkunci?}
    C -- Tidak --> D[Tunggu dan cek ulang]
    D --> A
    C -- Ya --> E[Baca workbook read-only]
    E --> F{Workbook/header valid?}
    F -- Tidak --> G[Catat sumber gagal dan pesan]
    F -- Ya --> H[Normalisasi baris]
    H --> I{Baris valid?}
    I -- Tidak --> J[Masukkan karantina]
    I -- Ya --> K[Upsert idempotent]
    J --> L[Lanjut baris berikutnya]
    K --> L
    L --> M[Catat ingest log dan status sumber]
    G --> A
    M --> A
```

### 10.4 Alur fallback upload

```mermaid
flowchart TD
    A[Pilih file XLSX] --> B[Upload ke staging/private storage]
    B --> C[Validasi ukuran, tipe, struktur, dan isi]
    C --> D{Valid?}
    D -- Tidak --> E[Tampilkan error dan preview masalah]
    D -- Ya --> F[Tampilkan preview dan jumlah baris]
    F --> G{Pengguna commit?}
    G -- Tidak --> H[Batalkan/biarkan kedaluwarsa]
    G -- Ya --> I[Commit transaksional dengan batch ID]
    I --> J[Data tampil dengan label upload]
    J --> K{Perlu rollback?}
    K -- Ya dan berwenang --> L[Rollback batch dan audit]
    K -- Tidak --> M[Selesai]
```

### 10.5 Alur absensi dan buka ulang

```mermaid
sequenceDiagram
    participant U as Pengguna/TV/QR
    participant API as Flask API
    participant DB as Database
    U->>API: Ubah status kehadiran
    API->>API: Validasi kredensial dan plant/line/sesi
    API->>DB: Periksa status sesi
    alt Sesi sudah dikonfirmasi
        API-->>U: 409 - minta buka ulang
    else Sesi masih terbuka
        API->>DB: Simpan status dan audit
        API-->>U: Berhasil
    end
    U->>API: Konfirmasi kehadiran
    API->>DB: Set DIKONFIRMASI dan kunci
    API->>DB: Catat audit
    API-->>U: Sesi terkunci
    Note over U,DB: Admin/PDCA dapat membuka ulang dengan alasan teraudit
```

### 10.6 Alur provisioning dan akses TV

```mermaid
flowchart TD
    A[Admin menyiapkan token TV plant] --> B[Buka URL TV dengan token sekali]
    B --> C{Token valid?}
    C -- Tidak --> D[Tampilkan halaman akses TV]
    C -- Ya --> E[Set cookie HttpOnly dan redirect URL bersih]
    E --> F[TV meminta state dengan token/cookie]
    F --> G[Server menentukan plant dari token]
    G --> H[Validasi line terhadap master plant]
    H --> I[Kembalikan data plant dan line]
    I --> J[TV refresh berkala]
```

### 10.7 Alur QR sesi

```mermaid
flowchart TD
    A[TV memuat sesi aktif] --> B[Server membuat/memperbarui token QR dan expiry]
    B --> C[TV menampilkan gambar QR]
    C --> D[Pengguna memindai QR]
    D --> E{Token dikenal dan belum kedaluwarsa?}
    E -- Tidak --> F[Tampilkan sesi tidak berlaku/410]
    E -- Ya --> G[Tampilkan daftar absensi sesi]
    G --> H[Ubah absensi atau konfirmasi]
    H --> H2[Tanpa tautan TV, dashboard, atau admin]
    H2 --> I[Server memakai plant/line dari sesi token]
    I --> J[Simpan perubahan dan audit]
    J --> K{Sesi sudah dikonfirmasi?}
    K -- Ya --> L[Tolak mutasi lanjutan]
    K -- Tidak --> M[Izinkan sampai expiry/konfirmasi]
```

### 10.8 Alur perhitungan KPI

```mermaid
flowchart TD
    A[Pilih plant session, line, tanggal, pilar] --> B[Ambil kasus sesuai filter]
    B --> C[Kelompokkan S1/S2/S3/Harian/Minggu/Bulan]
    C --> D[Hitung total, open, close, completion, overdue, downtime]
    D --> E{Kelompok memiliki data?}
    E -- Tidak --> F[Tampilkan strip abu-abu]
    E -- Ya --> G[Bandingkan dengan target]
    G --> H[Beri warna sesuai/di bawah/lewat]
    F --> I[Tampilkan grid KPI]
    H --> I
    I --> J{KPI proses punya mapping?}
    J -- Ya --> K[Ambil nilai dari workbook/snapshot]
    J -- Tidak --> L[Tampilkan tanpa mengarang nilai]
```

---

## 11. Aturan data dan definisi KPI

### 11.1 Status data

| Status | Arti | Tampilan |
|---|---|---|
| `tersinkron` | Sumber tersedia dan data periode terpilih ada | Data normal |
| `belum_tersinkron` | Sumber terdaftar tetapi belum pernah berhasil dibaca | Pesan dan waktu terakhir |
| `menunggu_berkas` | Sumber divisi belum didaftarkan | Empty state, bukan nol |
| `belum_diisi` | Sumber tersedia tetapi tidak ada baris untuk periode/line | Pesan “belum diisi” |

### 11.2 Definisi KPI berbasis kasus

| KPI | Definisi prototipe/target |
|---|---|
| Total kasus | Jumlah kasus sesuai filter |
| Open / Progress | Jumlah kasus berdasarkan status |
| Close | Jumlah kasus CLOSE |
| PICA completion rate | `CLOSE / total kasus`; jika total = 0 menjadi `—` |
| Overdue | Kasus dengan `due < tanggal acuan` dan status bukan CLOSE |
| Downtime | Jumlah `dt_min` pada kasus produksi; tanpa data menjadi `—` |
| Kehadiran | Jumlah status hadir dibanding total pegawai pada sesi |

> **Perlu validasi:** apakah “PICA completion” production harus dihitung per kasus atau per action item PICA. Jika action item menjadi entitas terpisah, rumus harus diperbarui dan disetujui pemilik proses.

### 11.3 Periode KPI

- **S1/S2/S3:** kasus pada tanggal acuan dengan shift terkait.
- **Harian:** seluruh shift pada tanggal acuan.
- **Minggu:** Senin–Minggu yang memuat tanggal acuan.
- **Bulan:** bulan kalender yang memuat tanggal acuan.
- Jika kelompok tidak memiliki kasus, seluruh metrik berbasis kasus menjadi `—`, bukan `0`.

### 11.4 KPI proses per pilar

| Pilar | Label referensi |
|---|---|
| SHE | KAK, PICA Safety completion, KPI SHE Index |
| Quality | Defect internal, PICA Quality completion, KPI PQI Index |
| Productivity | Yield RM E2E, Yield PM, OFR0, OEE, Man Power, PICA Prod completion, Downtime |
| Delivery | PICA Delivery completion sampai sumber proses tersedia |
| Teknik | PICA Teknik completion sampai sumber proses tersedia |

Aturan:

- Label mengikuti contoh papan/workbook EP yang tersedia.
- Nilai proses harus berasal dari sel workbook yang dipetakan atau sumber production lain yang disetujui.
- Target default dalam prototipe seperti 0,80 atau angka pada mockup adalah placeholder desain sampai dikonfirmasi.
- File `EP_3Nov` asli diperlukan untuk menyamakan istilah, target, dan tata letak secara final.

### 11.5 Normalisasi

- Line seperti `WS L09`, `L09`, atau `9` dinormalisasi menjadi `Line 9`.
- Status close/done/selesai menjadi `CLOSE`.
- Status progress/on-going/proses menjadi `PROGRESS`.
- Status lain/kosong menjadi `OPEN` sesuai aturan parser.
- Tanggal dapat berasal dari datetime, serial Excel, atau format teks yang dikenali.
- Baris tanpa tanggal/masalah yang memenuhi syarat masuk karantina.

---

## 12. Model data logis

Nama fisik dapat mengikuti skema prototipe atau dimigrasikan secara bertahap. Yang penting adalah kontrak logis dan isolasinya.

| Entitas | Field penting |
|---|---|
| `plants` | id, code, name, active |
| `production_lines` | id, plant_id, name, order, active |
| `employees` | id, plant_id, line_id, name, active |
| `shifts` | id, plant_id, code, start_time, end_time, rules |
| `accounts` | id, plant_id, role, label, password_hash, active, last_login |
| `tv_credentials` | id, plant_id, label, token_hash, active, expires_at, last_used |
| `excel_sources` | id, plant_id, line_scope, division, path, sheet, status, last_sync, file_hash |
| `ingest_logs` | id, source_id, started_at, finished_at, added, updated, quarantined, message |
| `quarantined_rows` | id, source_id, excel_row, reason, data_snapshot, created_at |
| `cases` | id, plant_id, line_id, division, date, shift, source, source_row_key, problem, cause, action, PIC, due, status, extras, deleted_at |
| `attendance_sessions` | id, plant_id, line_id, date, shift, status, qr_token, qr_expires_at, confirmed_at |
| `attendance_records` | session_id, employee/name, status, updated_at, device |
| `upload_batches` | id, plant_id, division, file_name, status, total, valid, invalid, created_by, created_at |
| `kpi_targets` | id, plant_id, line_scope, division, metric, target, valid_from, valid_to |
| `kpi_metric_mappings` | id, source_id/plant_id, division, metric, sheet, cell/range, transformation, version |
| `audit_logs` | id, timestamp, plant_id, actor, action, details |

Aturan data:

- Setiap entitas operasional memiliki `plant_id`.
- Data line memiliki `line_id` atau padanan nama yang dinormalisasi.
- Data Excel memiliki `source_id` dan `source_row_key` untuk idempotensi.
- Soft delete digunakan untuk data yang hilang dari sumber atau dihapus manual.
- Timestamp menggunakan format dan zona waktu yang konsisten.
- Index minimum pada plant, line, division, date, status, source, dan token hash.

---

## 13. Integrasi Excel dan kualitas data

### 13.1 Registrasi sumber

Setiap sumber harus memiliki:

- ID unik.
- Plant.
- Divisi.
- Path workbook.
- Sheet atau mode auto-detect.
- Line scope: `*` atau line tertentu.
- Status aktif/berhenti.

### 13.2 Watcher

- Interval awal: sekitar 3 detik.
- File dianggap stabil setelah ukuran/mtime tidak berubah selama periode debounce.
- File lock Office `~$` dilewati.
- File yang sedang ditulis tidak boleh dibaca sebagai versi final.
- Worker tidak boleh mati karena satu file bermasalah.

### 13.3 Validasi dan karantina

- Workbook tanpa sheet/header yang dikenali ditolak dengan pesan jelas.
- Baris tanpa field wajib masuk karantina.
- Nilai aneh seperti PIC berisi URL SharePoint diberi flag, bukan dibuang diam-diam.
- Error formula Excel tidak boleh dianggap sebagai angka valid.
- Cuplikan data karantina dibatasi agar tidak membebani UI.

### 13.4 Idempotensi

Kunci baris harus stabil berdasarkan kombinasi seperti:

```text
plant + divisi + tanggal + shift + line + LBN + masalah
```

Konsekuensi yang harus diterima dan diuji:

- Re-ingest file yang sama: tidak ada duplikasi.
- Perubahan PIC/sebab/tindakan/status: update baris yang sama.
- Perubahan teks masalah yang menjadi bagian kunci: baris lama ditandai hilang dan baris baru dibuat.

Jika perilaku terakhir tidak dapat diterima, workbook production harus menyediakan ID baris permanen.

---

## 14. Keamanan dan privasi

### 14.1 Kontrol wajib

| Area | Kontrol |
|---|---|
| Autentikasi | Password hash, throttling, session expiry |
| Otorisasi | RBAC dan plant scope di server untuk setiap endpoint |
| Session | HttpOnly, SameSite, Secure di HTTPS |
| CSRF | Token untuk mutation berbasis session |
| TV | Token acak per plant, hash di DB, header untuk mutation |
| QR | Token acak, session-scoped, expiry, revocation |
| Upload | Batas ukuran, validasi tipe/struktur, staging, transaksi |
| API | Error konsisten, pagination, validasi parameter |
| Header | `Cache-Control: no-store`, `nosniff`, `Referrer-Policy: no-referrer` |
| Secret | Environment variable; tidak masuk Git/frontend |
| Supabase | `service_role` hanya di backend; RLS jika akses langsung diaktifkan |
| Audit | Append-only untuk aktivitas penting |

### 14.2 Skenario yang wajib ditolak

- User plant EP meminta `plant=Snack`.
- Token TV Snack dipakai dengan query `plant=EP` untuk memperoleh data EP.
- Token QR dipakai sebagai token TV/API state.
- QR kedaluwarsa dipakai untuk mengubah absensi.
- Token TV yang sudah dirotasi dipakai kembali.
- User TL memanggil endpoint manajemen password/token.
- Upload ID plant lain di-commit atau di-rollback.
- Sumber Excel plant lain dipanggil melalui sync.
- Frontend production mengandung Supabase service role key.

### 14.3 Privasi

- Data pegawai dan absensi hanya digunakan untuk keperluan operasional DMS.
- Akses audit dibatasi pada plant.
- Retensi data dan audit harus disepakati dengan pemilik proses/IT.
- Log tidak boleh memuat password, token mentah, atau isi cookie.

---

## 15. Kebutuhan nonfungsional

| Kategori | Target awal |
|---|---|
| Browser | Chrome/Edge versi terbaru; Safari/mobile browser modern untuk QR |
| Responsif | Dashboard usable pada desktop, tablet, dan ponsel |
| Performa API | Target p95 < 2 detik untuk query dashboard normal pada dataset yang disepakati |
| Performa TV | State TV dimuat dan dirender tanpa blocking pada koneksi pabrik normal |
| Refresh TV | Sekitar 15 detik |
| Sinkronisasi | Umumnya ≤ 60 detik setelah workbook stabil |
| Ketersediaan | Target awal 99,5% pada jam operasional, di luar maintenance terencana |
| Skalabilitas | Minimal empat plant dan master line yang dapat bertambah tanpa perubahan arsitektur besar |
| Keandalan | Kegagalan satu workbook tidak menghentikan divisi/plant lain |
| Backup | Backup database otomatis dan uji restore berkala |
| Recovery | Target RTO ≤ 4 jam dan RPO ≤ 24 jam untuk pilot; diperketat setelah criticality disepakati |
| Lokalisasi | Bahasa Indonesia; format tanggal konsisten |
| Aksesibilitas | Kontras cukup, focus jelas, tidak hanya mengandalkan warna |
| Maintainability | Konfigurasi plant/line/KPI tidak di-hardcode jika sudah menjadi master data |

---

## 16. Audit, logging, dan observability

### 16.1 Audit bisnis

Wajib mencatat:

- Login/logout.
- CRUD/soft-delete kasus manual.
- Perubahan status absensi.
- Konfirmasi dan buka ulang absensi.
- Upload preview/commit/rollback.
- Sync manual dan hasil ingest.
- Rotasi token TV.
- Perubahan password dan konfigurasi penting.

### 16.2 Log teknis

- Error parser dan workbook bermasalah.
- Worker heartbeat dan kegagalan berulang.
- Error koneksi database/storage.
- Latency endpoint dan status code.
- Kegagalan autentikasi dan throttling.
- Request ID untuk menelusuri error tanpa membocorkan token.

### 16.3 Health check

Health check harus membedakan:

- Web/API hidup.
- Database dapat diakses.
- Worker/watcher hidup.
- Storage dapat diakses.
- Waktu sinkron terakhir per sumber.

---

## 17. Penanganan error dan empty state

| Kondisi | Perilaku yang diharapkan |
|---|---|
| Belum login | 401 dan arahkan ke login |
| Plant/role tidak diizinkan | 403 tanpa data plant lain |
| Line tidak dikenal | 400 atau pesan line tidak terdaftar |
| Sumber belum didaftarkan | `menunggu_berkas` |
| Sumber belum pernah sinkron | `belum_tersinkron` |
| Tidak ada baris pada periode | `belum_diisi`, bukan angka nol |
| Workbook berubah/rusak | Pertahankan data terakhir yang valid dan tampilkan status gagal |
| Satu baris tidak valid | Karantina baris, lanjutkan baris lain |
| Database/worker tidak tersedia | Error state dan health check gagal |
| QR tidak dikenal | 404 |
| QR kedaluwarsa/dicabut | 410 dan minta QR terbaru |
| Sesi sudah dikonfirmasi | 409 untuk mutasi biasa |
| Master pegawai kosong pada mode non-demo | Tampilkan empty state dan jangan membuat nama dummy |
| Line di luar master | 400 untuk filter/detail; jangan tampilkan sebagai line baru |
| Upload tidak valid | Tidak ada commit; tampilkan preview masalah |
| Offline di browser | Pesan reconnect; jangan tampilkan data seolah-olah terbaru |

---

## 18. Strategi pengujian dan UAT

### 18.1 Automated tests

- Unit test parser, normalisasi, dan idempotensi.
- Integration test auth, RBAC, plant isolation, upload, absensi, dan sync.
- Security test TV/QR: token salah, token dicabut, QR expired, query plant dimanipulasi.
- Frontend lint dan production build; pemeriksaan browser desktop/mobile untuk overflow dan error runtime.
- End-to-end test untuk login, dashboard, KPI, line, TV, QR, dan upload.

Status verifikasi terakhir (4 Desember 2026): **50 test backend (`unittest`) lulus**, termasuk
isolasi plant TV/QR, line di luar master, sesi absensi per shift, roster production tanpa nama
demo, halaman QR tanpa akses TV/admin, audit login gagal, password awal production acak,
pengisian otomatis dummy hari berjalan setelah rollover untuk semua plant/pilar, idempotensi seed
dan retensi soft-delete, seed awal pada database baru sebelum server pertama kali berjalan,
konsistensi status dinas luar, label demo TV yang tidak dapat dimatikan lewat query, proteksi
panel admin, serta perilaku baca yang tidak membuat sesi. Lint dan
production build lulus. Browser headless memeriksa matriks
role/plant/viewport dan lebar 360–1440 px tanpa horizontal overflow atau error runtime; alur
login, CRUD manual, absensi shift, sinkronisasi, upload/rollback, TV, dan QR juga dijalankan.
Boot production terisolasi memverifikasi tidak ada baris/sumber demo, line demo aktif, atau nama
roster dummy. Ini verifikasi prototipe, bukan pengganti UAT workbook/perangkat production.

### 18.2 Skenario UAT wajib

| ID | Skenario | Hasil yang diharapkan |
|---|---|---|
| UAT-01 | Login Admin/PDCA/TL pada setiap plant | Hanya data plant tersebut yang terlihat |
| UAT-02 | Manipulasi query/body plant | 403/diabaikan; tidak ada data bocor |
| UAT-03 | Buka line tanpa kasus | Line tetap tampil dan statusnya “belum diisi” |
| UAT-04 | Bandingkan KPI dengan perhitungan manual/workbook | Sama untuk sampel yang disetujui |
| UAT-05 | Re-ingest workbook yang sama | 0 tambah, 0 ubah |
| UAT-06 | Ubah PIC/status pada workbook | Update pada baris yang sama |
| UAT-07 | Baris tanggal/masalah tidak valid | Masuk karantina dengan alasan |
| UAT-08 | Konfirmasi lalu coba ubah absensi | Ditolak sampai dibuka Admin/PDCA dengan alasan |
| UAT-09 | Buka TV dengan token plant dan query plant berbeda | Plant mengikuti token |
| UAT-10 | Rotasi token TV | Token lama langsung ditolak |
| UAT-11 | Pakai QR untuk sesi lain/API state | Ditolak |
| UAT-12 | Pakai QR setelah expiry | 410 dan tidak ada perubahan |
| UAT-13 | Upload valid, commit, rollback | Data dan sumber berubah sesuai batch |
| UAT-14 | Upload tidak valid | Tidak ada data masuk |
| UAT-15 | Matikan satu workbook | Divisi lain tetap tampil dan worker tetap hidup |
| UAT-16 | Akses dashboard melalui ponsel | Fungsi utama tetap usable |
| UAT-17 | Production build dan environment | Tidak ada service key/token rahasia di frontend |

---

## 19. Deployment, konfigurasi, dan migrasi

### 19.1 Environment

| Environment | Tujuan |
|---|---|
| Local/development | Pengembangan dengan data dummy |
| Staging | UAT dengan workbook contoh dan Supabase non-production |
| Production | Data asli, `DMS_DEMO=0`, HTTPS, secret production |

### 19.2 Langkah deployment

1. Provision Supabase project, database, bucket privat, dan backup.
2. Terapkan migrasi skema dan index.
3. Deploy Flask API + worker ke host always-on.
4. Konfigurasikan environment dan secret backend.
5. Daftarkan sumber Excel production.
6. Jalankan ingest awal dan validasi hasil.
7. Deploy React/Vite ke Vercel.
8. Konfigurasikan rewrite `/api`, `/tv`, `/qr`, `/s`, dan route terkait ke backend.
9. Uji cookie, CSRF, CORS/origin, dan cache behavior.
10. Jalankan smoke test dan UAT sebelum membuka akses pengguna.

### 19.3 Migrasi SQLite ke Supabase PostgreSQL

- Petakan tipe data, boolean, timestamp, dan auto-increment.
- Ganti sintaks khusus SQLite seperti `INSERT OR IGNORE` menjadi `ON CONFLICT`.
- Gunakan migration tool, bukan perubahan manual tanpa versi.
- Migrasikan master dan data secara bertahap.
- Validasi jumlah baris, hash file, dan sampel KPI sebelum cutover.
- Siapkan rollback ke prototipe/backup jika cutover gagal.

### 19.4 Checklist production

- [ ] `DMS_DEMO=0`
- [ ] HTTPS aktif
- [ ] Semua password awal diganti
- [ ] Token TV production dibuat dan disimpan aman
- [ ] `DMS_SECRET_KEY` kuat dan rahasia
- [ ] `service_role` tidak ada di frontend
- [ ] Database backup dan restore diuji
- [ ] Worker auto-start dan auto-restart
- [ ] Log dan health check aktif
- [ ] Master plant/line/pegawai/shift final diimpor; seed Line 9/Line 10 tidak dipakai di production
- [ ] Password awal dari `app/var/akun-awal.txt` (bila dibuat otomatis) sudah diganti dan file disimpan aman
- [ ] Mapping KPI dan target disetujui
- [ ] UAT dan security test lulus

---

## 20. Tahapan rilis

| Fase | Deliverable | Exit criteria |
|---|---|---|
| 0. Discovery | Master plant/line/pegawai/shift, file KPI, keputusan host | Semua pertanyaan blocking terjawab |
| 1. Desain | Sitemap, wireframe, design system, prototype | Disetujui pengguna utama |
| 2. Foundation | Skema Supabase, migrasi, auth, RBAC, plant isolation | Test keamanan dasar lulus |
| 3. Core dashboard | KPI, line, kasus, absensi, audit | UAT fungsional inti lulus |
| 4. Excel & upload | Worker, ingest, karantina, fallback upload | Uji idempotensi dan rollback lulus |
| 5. TV & QR | Token TV, QR expiry, hardening, tampilan TV existing | Test isolasi TV/QR lulus |
| 6. Pilot | Satu plant/line production terbatas | Angka dan operasional disetujui |
| 7. Rollout | Plant/line lain, monitoring, backup | Semua plant target aktif |
| 8. Enhancement | Mapping KPI proses, reporting, integrasi tambahan | Sesuai prioritas bisnis |

---

## 21. Risiko dan mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Master line/pegawai/shift belum final | Data production salah atau line hilang | Jadikan fase discovery sebagai blocking item |
| File `EP_3Nov` tidak tersedia | Tampilan/target KPI proses tidak sesuai | Minta file asli dan validasi dengan pemilik proses |
| Rumus KPI berbeda antarplant | Angka tidak dipercaya | Simpan mapping dan target per plant/versi |
| Workbook tidak konsisten | Baris banyak dikarantina | Validasi, karantina, dan perbaikan template bertahap |
| Teks masalah menjadi kunci baris | Perubahan teks terlihat sebagai kasus baru | Gunakan ID permanen di workbook jika memungkinkan |
| Vercel dianggap bisa menjalankan watcher | Sinkronisasi production gagal | Gunakan backend/worker always-on |
| Supabase service key bocor | Akses database penuh | Simpan hanya di backend dan rotasi jika terpapar |
| Token TV/QR tersebar | Akses tidak sah | Token acak, expiry, rotasi, no-store |
| Password bersama sulit diaudit per individu | Akuntabilitas rendah | Catat role/plant/perangkat; evaluasi SSO/individual account berikutnya |
| Internet/worker down | Data TV tidak terbaru | Tampilkan status koneksi dan terakhir sinkron; jangan klaim realtime |
| Upload menjadi jalur utama | Source of truth bercabang | Upload hanya fallback dan selalu diberi label/audit |
| Scope melebar ke ERP/HRIS/MES | Rilis tertunda | Tahan non-tujuan dan gunakan prioritas P0/P1/P2 |

---

## 22. Status prototipe dan kebutuhan production

| Area | Status saat ini | Kebutuhan sebelum production |
|---|---|---|
| Landing dan navigasi | Prototipe tersedia | Review desain dan konten final |
| Login password role/plant | Prototipe tersedia; login gagal teraudit tanpa password; password awal non-demo dibuat acak dan disimpan sekali di server | Ganti password awal, kebijakan akun, HTTPS |
| Dashboard responsif | Prototipe tersedia | UAT, performa, dan review hak akses |
| Isolasi plant dashboard | Prototipe tersedia | Regression test dan audit keamanan |
| Tampilan per line | Prototipe tersedia | Master line final |
| KPI format papan EP | Prototipe tersedia | File `EP_3Nov`, rumus, target, dan mapping proses |
| CRUD manual dan absensi | Prototipe tersedia; sesi per shift, validasi master line, roster production tanpa nama dummy, dan halaman baca tanpa efek samping sesi teruji | Master pegawai, master line final, dan aturan shift |
| Excel watcher/ingest | Prototipe tersedia | Path production, worker service, monitoring |
| Fallback upload | Prototipe tersedia | Storage privat, validasi production, kebijakan rollback |
| TV token dan QR expiry | Prototipe tersedia; QR hanya untuk absensi sesi; `demo=1` tidak lagi memutar tanggal historis saat `DMS_DEMO=0` | Token production dan rollout perangkat |
| Audit | Prototipe tersedia | Retensi, filter, dan kebijakan review |
| Supabase PostgreSQL | Direncanakan | Migrasi skema/data dan pengujian |
| Vercel frontend | Direncanakan | Project, environment, rewrite, domain |
| Backend always-on | Keputusan/infrastruktur diperlukan | Pilih VPS/Render/Railway/server pabrik |

---

## 23. Pertanyaan terbuka

1. Di mana file asli `EP_3Nov`, dan apakah target/rumus KPI-nya sama untuk semua plant?
2. Apa master plant dan line yang sebenarnya?
3. Apa master pegawai, pembagian line, dan aturan shift production?
4. Apakah PICA completion dihitung per kasus atau per action item?
5. Apa definisi dan sumber resmi KAK, SHE Index, defect, PQI Index, Yield RM, Yield PM, OFR0, OEE, dan Man Power?
6. Apakah TL boleh melakukan CRUD manual, sync, upload, dan melihat audit seperti prototipe?
7. Apakah upload fallback boleh menggantikan sementara data Excel untuk periode yang sama?
8. Berapa lama audit dan data historis harus disimpan?
9. Apakah TV dipasang per plant atau per line?
10. Apakah backend Flask akan ditempatkan di VPS, Render/Railway, atau server pabrik?
11. Apa region, plan, dan kebijakan backup Supabase/Vercel yang disetujui?
12. Apakah perusahaan mewajibkan SSO, VPN, IP allowlist, atau standar keamanan tambahan?
13. Apakah diperlukan migrasi data historis atau cukup mulai dari periode production?
14. Siapa pemilik persetujuan akhir untuk desain, angka KPI, dan go-live?

---

## 24. Kriteria penerimaan rilis

Rilis production pilot hanya dapat diterima jika:

- [ ] Semua requirement P0 yang relevan dengan pilot telah diimplementasikan.
- [ ] Tidak ada akses lintas plant pada UI, API, TV, QR, sync, upload, maupun audit.
- [ ] Semua line aktif tampil, termasuk line tanpa data.
- [ ] KPI yang ditampilkan dapat ditelusuri ke sumber dan rumus yang disetujui.
- [ ] Tidak ada angka proses karangan untuk OEE/yield/defect/indeks.
- [ ] Workbook yang sama dapat di-ingest ulang tanpa duplikasi.
- [ ] Kegagalan satu sumber tidak menjatuhkan sumber lain.
- [ ] Absensi, konfirmasi, dan buka ulang berjalan sesuai hak akses.
- [ ] Token TV dan QR telah diuji untuk expiry, revocation, dan plant isolation.
- [ ] Upload memiliki preview, validasi, commit, rollback, dan audit.
- [ ] Frontend production tidak mengandung secret backend.
- [ ] Backup, restore, logging, health check, dan restart worker telah diuji.
- [ ] UAT disetujui pemilik proses setiap plant pilot.
- [ ] Dokumentasi operasional dan rollback tersedia.

---

## 25. Glosarium

| Istilah | Arti |
|---|---|
| DMS | Daily Monitoring System |
| PICA | Istilah tindak lanjut masalah yang digunakan pada workbook DMS; definisi resmi mengikuti standar perusahaan |
| PDCA | Plan-Do-Check-Act; juga nama role pengguna dalam sistem |
| TL | Team Leader |
| SHE | Safety, Health, Environment |
| PQI | Quality performance index sesuai definisi perusahaan |
| OEE | Overall Equipment Effectiveness |
| OFR0 | Metrik productivity sesuai definisi workbook perusahaan |
| Yield RM/PM | Yield raw material/packaging material |
| LBN | Nama lokasi/mesin/line item sesuai workbook |
| QCP | Quality Control Point |
| Ingest | Proses membaca, memvalidasi, dan menyimpan data workbook |
| Karantina | Penampungan baris yang tidak dapat dipercaya/diproses |
| Idempotent | Operasi yang diulang dengan input sama tidak menggandakan hasil |
| Capability token | Token yang hanya memberikan kemampuan tertentu, seperti absensi satu sesi |
| RLS | Row Level Security di PostgreSQL/Supabase |
| RTO | Recovery Time Objective |
| RPO | Recovery Point Objective |

---

**Dokumen terkait di repository:**

- `docs/ALUR_APLIKASI_DMS.md`
- `docs/API_CONTRACT.md`
- `docs/FRONTEND_STRUCTURE.md`
- `docs/BACKEND_PLAN.md`
- `docs/laporan/DMS_TV_PerDivisi_dan_Integrasi_Excel_v1.md`
- `docs/laporan/DMS_Aturan_Sistem_v1.md`

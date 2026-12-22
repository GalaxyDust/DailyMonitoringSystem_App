# RUNBOOK Operasional DMS

Panduan singkat untuk operator/IT plant saat sesuatu bermasalah.
Perintah memakai contoh Linux; di Windows sesuaikan path `.venv` (`.venv\Scripts\python.exe`).

## Periksa cepat

```bash
curl -s http://localhost:8000/healthz
```

Respons sehat: `{"ok": true, "pengawas": true, "db": true}`.

- `ok`/`db`: false (HTTP 503) → database tidak bisa dibuka. Lihat "DB corrupt" di bawah.
- `pengawas: false` → pengawas folder Excel berhenti; halaman Sinkronisasi akan menampilkan status yang sama.

## TV mati / tidak terisi

1. Buka `/healthz` — pastikan `ok` dan `db` true.
2. Periksa alamat URL TV: `/tv?plant=<Plant>` membuka tampilan factory (semua lini); tambah `&line=<Line>` hanya untuk TV detail satu lini (di sinilah QR absensi lini itu tampil). Tanpa parameter plant, TV memakai factory pertama. Tampilan TV terbuka tanpa token — token habis/dicabut tidak lagi mengunci layar.
3. Muat ulang halaman TV; bila masih kosong, periksa halaman Sinkronisasi: sumber plant itu harus berstatus tersinkron dan tanggalnya hari ini.

## Excel corrupt / baris masuk karantina

1. Buka halaman **Sinkronisasi**: daftar **Karantina** menampilkan baris yang ditolak beserta alasannya (server tidak pernah membuang baris diam-diam).
2. Perbaiki workbook Excel-nya (tanggal/problem/shift harus terbaca), simpan dengan Ctrl+S biasa. Pengawas folder akan memproses ulang otomatis ±3 detik; tombol **Sinkronkan sekarang** memaksakan pemrosesan ulang.
3. Baris yang sudah benar tidak akan tergandakan (ingest idempotent).

## DB corrupt / server tidak mau naik

1. Hentikan server. Salin salinan backup terakhir dari folder backup (default `app/var/backup`, hasil `scripts/backup.py`).
2. Timpa file database (`DMS_DB_PATH`, default `app/var/dms.sqlite3`) dengan salinan itu. Bila `.secret_key` ikut hilang/berubah, sesi login lama gugur — pengguna login ulang seperti biasa.
3. Nyalakan server kembali (produksi: waitress satu proses), lalu periksa `/healthz`.

Backup terjadwal: jalankan `scripts/backup.py` via Task Scheduler (Windows) atau cron (Linux), misalnya harian pukul 02:00. Lihat docstring di kepala skrip.

## Token bocor / dicuri

1. **Akses & Password → Rotasi token TV**: token TV lama langsung dicabut untuk aksi mutasi TV (konfirmasi/sinkron manual); pasang token baru bila perangkat TV membutuhkannya. Tampilan TV sendiri terbuka tanpa token. Password TV juga dapat memakai password dashboard akun plant ini (misalnya TL mengganti passwordnya sendiri di halaman yang sama) — password TV lama yang berupa password dashboard berhenti berlaku begitu password akunnya diganti.
2. Bila yang bocor adalah password akun: PDCA mengganti password akun terkait di halaman yang sama (akun dapat dinonaktifkan sementara).
3. Periksa **Audit Trail**: entri `login_gagal` kini mencatat alamat IP sumber.

## Server tidak mau naik (port terpakai / error awal)

1. Baca log: dengan `DMS_LOG_FILE` terisi, error awal tercatat di berkas log (rotasi 5 MB × 5). Tanpa itu, baca console tempat server dijalankan.
2. Pastikan port 8000 belum dipakai proses lain (`ss -ltnp | grep 8000` / `netstat -ano | findstr 8000`).
3. Pastikan satu proses saja yang berjalan — pengawas folder Excel hidup di dalam proses aplikasi; jangan jalankan multi-worker.

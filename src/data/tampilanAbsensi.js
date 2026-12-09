/**
 * Data tampilan Absensi — contoh statis.
 *
 * FASE TAMPILAN (Opsi A): chip bisa diklik dan berubah warna di layar,
 * TIDAK tersimpan ke server. Bentuk data mengikuti `state.absensi`
 * (API_CONTRACT §3.2) + `state.sesi`, jadi saat integrasi cukup ganti
 * sumbernya — komponen tidak perlu diubah.
 *
 * 28 nama di bawah adalah daftar contoh dari `GET /api/state?plant=Snack`.
 */

/** Kepala papan. */
export const PAPAN_ABSEN = {
  plant: 'SNACK',
  line: 'LINE 9',
  tanggal: '27 Okt 2023',
  shift: '1',
  jam: '04.18',
}

/** Siklus klik chip — ALUR §7.2 (Status Awal Hadir). */
export const SIKLUS = ['hadir', 'sakit', 'izin', 'alpa', 'terlambat', 'belum pasti']

/**
 * Label + kelas warna per status.
 * `kelas` mengikuti §9.2: hadir (default), sakit, izin, belum.
 */
export const STATUS_ABSEN = {
  hadir: { label: 'Hadir', kelas: '' },
  sakit: { label: 'Sakit', kelas: 'sakit' },
  izin: { label: 'Izin', kelas: 'izin' },
  alpa: { label: 'Alpa', kelas: 'izin' },
  terlambat: { label: 'Terlambat', kelas: 'izin' },
  'dinas luar': { label: 'Dinas luar', kelas: 'izin' },
  'belum pasti': { label: 'Belum pasti', kelas: 'belum' },
}

/** Urutan status pada ringkasan. */
export const URUTAN_RINGKASAN = [
  { kunci: 'hadir', label: 'hadir' },
  { kunci: 'sakit', label: 'sakit' },
  { kunci: 'izin', label: 'izin' },
  { kunci: 'alpa', label: 'alpa' },
  { kunci: 'terlambat', label: 'terlambat' },
  { kunci: 'dinas luar', label: 'dinas luar' },
  { kunci: 'belum pasti', label: 'belum pasti' },
]

/** 28 nama — daftar contoh, status awal semua `hadir`. */
export const NAMA_AWAL = [
  'DHANI', 'RANI', 'SIGIT', 'ASEP', 'YANTI', 'BUDI', 'WAWAN',
  'RINA', 'JOKO', 'SARI', 'AGUS', 'DEWI', 'BAGAS', 'NITA',
  'FAJAR', 'PUTRI', 'RIZAL', 'MAYA', 'HENDRA', 'LILIS', 'YOGA',
  'TARI', 'BAYU', 'NISA', 'IWAN', 'RATNA', 'DONI', 'WULAN',
].map((nama) => ({ nama: nama.toUpperCase(), status: 'hadir' }))

/** Sesi — dipakai kartu langkah & keterangan QR. */
export const SESI = {
  sesiId: 'Snack-*-2023-10-27-1',
  shift: '1',
  status: 'DIBUKA',
  token: 'zhCKuU1HXOA',
  dibukaPada: '06.00',
  dikonfirmasi: false,
}

/** Tiga langkah sesi — ALUR §5.1.2. */
export const LANGKAH = [
  {
    no: '1',
    judul: 'Absensi',
    teks: 'Tandai yang tidak hadir, lalu konfirmasi. Wajib selesai sebelum DMS.',
    sebelum: { kelas: 'on', tag: 'WAJIB DULU' },
    sesudah: { kelas: '', tag: 'SELESAI' },
  },
  {
    no: '2',
    judul: 'Data divisi',
    teks:
      'SHE, Quality, Produksi, Delivery, Teknik sudah masuk dari Excel masing-masing. ' +
      'Tidak perlu isi ulang — cukup simpan Excel seperti biasa.',
    sebelum: { kelas: '', tag: 'TERKUNCI' },
    sesudah: { kelas: 'on', tag: 'TERBUKA' },
  },
  {
    no: '3',
    judul: 'Review & kunci',
    teks:
      'Cek sebab, tindakan, PIC, dan tenggat. Koreksi angka dilakukan di Excel; ' +
      'layar menyusul otomatis.',
    sebelum: { kelas: '', tag: 'OTOMATIS' },
    sesudah: { kelas: '', tag: 'OTOMATIS' },
  },
]

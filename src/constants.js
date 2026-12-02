/**
 * Konstanta bersama — FRONTEND_STRUCTURE.md §4.2.
 *
 * Semua warna diambil dari token brief §9.1. Tidak boleh di-hardcode
 * di komponen lain (§9.3 butir 10).
 */

/** Palet brief §9.1 — dipakai halaman yang butuh nilai warna langsung. */
export const WARNA = {
  navy: '#1B2C57',
  navy2: '#16224A',
  teal: '#2E868C',
  teal2: '#22666C',
  gold: '#C8A52B',
  gold2: '#8A6C10',
  bg: '#F4F6FA',
  card: '#FFFFFF',
  rule: '#DDE2EA',
  text: '#1E2430',
  grey: '#5C6472',
  blue: '#1C3E8A',
  red: '#C22A26',
  grey3: '#A9A9A2',
  green: '#1E6B3A',
}

/**
 * Lima pilar, urut seperti backend (SHE → Teknik).
 * Warna WAJIB sama dengan `dms_core.DIVISI`.
 */
export const PILARS = [
  { key: 'she', nama: 'SHE / SAFETY', short: 'SHE', nomor: '01', warna: '#B02F2F', teksGelap: false , deskripsi: 'Zero accident · SHE index · KAK (K3)' },
  { key: 'quality', nama: 'QUALITY', short: 'QUALITY', nomor: '02', warna: '#D7B32A', teksGelap: true , deskripsi: 'Defect per line · critical point · hold / release' },
  { key: 'produksi', nama: 'PRODUKSI', short: 'PRODUKSI', nomor: '03', warna: '#A62E2E', teksGelap: false , deskripsi: 'Output vs target · OEE · downtime · checklist' },
  { key: 'delivery', nama: 'DELIVERY', short: 'DELIVERY', nomor: '04', warna: '#2E7D46', teksGelap: false , deskripsi: 'Plan vs real PO · on-time · kesiapan muat' },
  { key: 'teknik', nama: 'TECHNIC', short: 'TEKNIK', nomor: '05', warna: '#2A5CA0', teksGelap: false , deskripsi: 'Sebab teknis downtime · PM · spare part · kalibrasi' },
]

export const PILAR_KEYS = PILARS.map((p) => p.key)

/**
 * Empat plant — §4.2.
 * Dairy ikut didaftarkan tapi belum punya berkas (rollout ke-4),
 * jadi halamannya tampil "menunggu berkas" — bukan nol karangan.
 */
export const PLANTS = [
  { kode: 'Snack', label: 'SNACK', panjang: 'Snack Plant' },
  { kode: 'EP', label: 'EP', panjang: 'EP Plant' },
  { kode: 'NP', label: 'NP', panjang: 'NP Plant' },
  { kode: 'Dairy', label: 'DAIRY', panjang: 'Dairy Plant' },
]

/**
 * Empat status halaman divisi.
 * "belum diisi" ≠ "belum tersinkron" (Status Berkas Jujur).
 */
export const STATUS_HALAMAN = {
  tersinkron: { label: 'tersinkron', kelas: 'ok' },
  belum_diisi: { label: 'belum diisi', kelas: 'warn' },
  belum_tersinkron: { label: 'belum tersinkron', kelas: 'bad' },
  menunggu_berkas: { label: 'menunggu berkas', kelas: 'warn' },
}

/** Status kasus di tabel divisi. */
export const STATUS_KASUS = {
  OPEN: { label: 'OPEN', kelas: 'open' },
  PROGRESS: { label: 'PROGRESS', kelas: 'progress' },
  CLOSE: { label: 'CLOSE', kelas: 'close' },
}

/** Role interim v1 (A-02). */
export const ROLES = { TV: 'tv', PDCA: 'pdca', TL: 'tl' }

/** Hanya dua role ini yang boleh melihat /dashboard (A-02). */
export const ROLE_DASHBOARD = [ROLES.PDCA, ROLES.TL]

export const ROLE_LABEL = { tv: 'TV Device', pdca: 'PDCA', tl: 'TL' }

/* ── Kolom & warna sel KPI (§4.6 KpiGrid) ───────────────────────────── */

/** Kolom kiri grid KPI — urutan tetap. */
export const KOLOM_KPI = ['Target', 'S1', 'S2', 'S3', 'Harian', 'Minggu', 'Bulan']

/** Kolom yang ditandai "sekarang" — indeks di dalam `vals` (S1..Bulan). */
export const INDEKS_HARIAN = 3 // 0-based di dalam vals (S1,S2,S3,Harian,Minggu,Bulan)

/** Warna sel KPI — §1.8. */
export const ST_WARNA = {
  0: '#1C3E8A', // sesuai target
  1: '#C22A26', // di bawah target
  2: '#C22A26', // lewat batas
  3: '#A9A9A2', // belum diisi / tidak ada data
}

export const ST_JUDUL = {
  0: 'Sesuai target',
  1: 'Di bawah target',
  2: 'Lewat batas',
  3: 'Belum diisi / tidak ada data',
}

/** Legenda warna sel KPI — ditampilkan di bawah grid. */
export const LEGENDA_KPI = [
  { st: 0, label: 'Sesuai target' },
  { st: 1, label: 'Di bawah target' },
  { st: 2, label: 'Lewat batas' },
  { st: 3, label: 'Belum diisi' },
]

/* ── Absensi (UI metadata; isi nama dari API) ────────────────────────── */

/** Siklus klik chip absensi — ALUR §7.2 (Status Awal Hadir). */
export const SIKLUS_ABSEN = ['hadir', 'sakit', 'izin', 'alpa', 'terlambat', 'belum pasti']

/**
 * Label + kelas warna per status absensi.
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

/** Urutan status pada ringkasan kehadiran. */
export const URUTAN_RINGKASAN = [
  { kunci: 'hadir', label: 'hadir' },
  { kunci: 'sakit', label: 'sakit' },
  { kunci: 'izin', label: 'izin' },
  { kunci: 'alpa', label: 'alpa' },
  { kunci: 'terlambat', label: 'terlambat' },
  { kunci: 'dinas luar', label: 'dinas luar' },
  { kunci: 'belum pasti', label: 'belum pasti' },
]

/** Tiga langkah sesi — ALUR §5.1.2. */
export const LANGKAH_SESI = [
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


/**
 * Data tampilan Dashboard — contoh statis.
 *
 * Fase ini TAMPILAN: belum ada pengambilan data. Angka diambil dari
 * docs/mockup/index.html (layar DASHBOARD) agar bentuknya bisa dinilai.
 *
 * Saat integrasi, sumber diganti `GET /api/state` → `state.ringkasan[]`,
 * yang bentuknya sudah pasti (API_CONTRACT §3.2.6):
 *   { key, nama, warna, jumlah, status, open, completion, lewat }
 *
 * Catatan kejujuran: `delta` dan `tren` di bawah adalah ANGKA CONTOH —
 * payload API tidak menyediakannya. Jangan dipakai sebagai data nyata.
 */

/** Identitas papan. */
export const PAPAN = {
  brand: 'DMS',
  brandSub: 'Daily Monitoring System',
  judul: 'Dashboard',
  subjudul: 'Snack Plant · Line 9',
  tanggal: 'Jumat, 27 Okt 2023',
  jam: '06.43',
  excel: '06.31',
}

/** Pilihan plant — 4 plant sesuai §5.1 (Dairy ikut, belum punya berkas). */
export const PICK_PLANT = [
  { kode: 'Snack', label: 'SNACK', aktif: true },
  { kode: 'EP', label: 'EP', aktif: false },
  { kode: 'NP', label: 'NP', aktif: false },
  { kode: 'Dairy', label: 'DAIRY', aktif: false },
]

/**
 * Empat KPI agregat — diturunkan dari `ringkasan[]` (rumus ditetapkan sendiri
 * karena dokumen tidak menuliskannya; lihat catatan di bawah).
 *
 * Rumus saat integrasi:
 *   Total Kasus = Σ jumlah          (hanya status 'tersinkron')
 *   Open        = Σ open            (lewati '—')
 *   Completion  = rata-rata completion × 100 (lewati '—')
 *   Lewat       = Σ lewat           (lewati '—')
 */
export const KPI_AGREGAT = [
  {
    key: 'total',
    label: 'Total Kasus Hari Ini',
    nilai: '28',
    satuan: '',
    sub: 'SHE 2 · Quality 7 · Produksi 19',
    nada: 'teal',
    ikon: '▤',
  },
  {
    key: 'open',
    label: 'Open',
    nilai: '8',
    satuan: '',
    sub: '1 SHE · 2 Quality · 5 Produksi',
    nada: 'gold',
    ikon: '◷',
  },
  {
    key: 'completion',
    label: 'Completion Rata-rata',
    nilai: '61',
    satuan: '%',
    sub: 'SHE 50 · Quality 71 · Produksi 63',
    nada: 'navy',
    ikon: '◎',
  },
  {
    key: 'lewat',
    label: 'Lewat Tenggat',
    nilai: '3',
    satuan: '',
    sub: 'Quality 1 · Produksi 2 · naik otomatis L2',
    nada: 'merah',
    ikon: '!',
  },
]

/**
 * Kartu per pilar — bentuk mengikuti ringkasan[] + warna dms_core.DIVISI.
 * Delivery & Teknik belum punya berkas → 'menunggu_berkas', bukan nol karangan.
 */
export const KARTU_PILAR = [
  {
    key: 'she',
    nama: 'SHE / SAFETY',
    warna: '#B02F2F',
    jumlah: 2,
    status: 'tersinkron',
    open: '1',
    completion: '0,50',
    lewat: '0',
  },
  {
    key: 'quality',
    nama: 'QUALITY',
    warna: '#D7B32A',
    teksGelap: true,
    jumlah: 7,
    status: 'tersinkron',
    open: '2',
    completion: '0,71',
    lewat: '1',
  },
  {
    key: 'produksi',
    nama: 'PRODUKSI',
    warna: '#A62E2E',
    jumlah: 19,
    status: 'tersinkron',
    open: '5',
    completion: '0,63',
    lewat: '2',
  },
  {
    key: 'delivery',
    nama: 'DELIVERY',
    warna: '#2E7D46',
    jumlah: 0,
    status: 'menunggu_berkas',
    open: '—',
    completion: '—',
    lewat: '—',
  },
  {
    key: 'teknik',
    nama: 'TECHNIC',
    warna: '#2A5CA0',
    jumlah: 0,
    status: 'menunggu_berkas',
    open: '—',
    completion: '—',
    lewat: '—',
  },
]

/** Bar chart — beban kasus per pilar (hari ini). */
export const GRAFIK = {
  judul: 'Beban kasus per pilar',
  catatan: 'hari ini · angka baca-saja dari Excel',
  batang: [
    { key: 'she', label: 'SHE', nilai: 2, warna: '#B02F2F' },
    { key: 'quality', label: 'QC', nilai: 7, warna: '#D7B32A' },
    { key: 'produksi', label: 'Prod', nilai: 19, warna: '#A62E2E' },
    { key: 'delivery', label: 'Del', nilai: 0, warna: '#2E7D46', kosong: true },
    { key: 'teknik', label: 'Tek', nilai: 0, warna: '#2A5CA0', kosong: true },
  ],
}

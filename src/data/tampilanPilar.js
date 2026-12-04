/**
 * Data tampilan halaman pilar — contoh statis.
 *
 * FASE TAMPILAN: belum ada pengambilan data. Isi di bawah adalah cuplikan
 * nyata dari `GET /api/state?plant=Snack` (tanggal 2023-10-27) yang dibekukan,
 * supaya bentuk tabel & grid KPI persis seperti data sebenarnya.
 *
 * Saat integrasi, sumber diganti `state.halaman.find(h => h.key === key)`
 * (API_CONTRACT §3.2.1). Bentuk objek di bawah SUDAH mengikuti kontrak itu,
 * jadi penggantiannya cuma soal sumber — komponen tidak perlu diubah.
 *
 * Catatan kejujuran:
 * - Delivery & Teknik `menunggu_berkas` → EmptyState, bukan "0 kasus".
 * - `st` (0..3) adalah kode warna KPI dari API (§1.8), bukan hiasan.
 */

/** Header papan untuk halaman pilar. */
export const PAPAN_PILAR = {
  plant: 'SNACK',
  line: 'LINE 9',
  tanggal: '27 Okt 2023',
  shift: '1',
  jam: '04.18',
  pengawas: 'Sinkron 06.31',
}

/** Kolom kiri grid KPI — urutan tetap (§4.6 KpiGrid). */
export const KOLOM_KPI = ['Target', 'S1', 'S2', 'S3', 'Harian', 'Minggu', 'Bulan']

/** Kolom yang ditandai "sekarang" — kolom Harian. */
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

const berkasSnack = (id, sheet, path) => ({
  id,
  sheet,
  path,
  status: 'aktif',
  sinkron: '2026-11-27 07.17',
  pesan: '',
})

/**
 * Isi per pilar. Kunci = PILAR_KEYS. Bentuk = item `halaman[]`.
 */
export const HALAMAN_PILAR = {
  she: {
    key: 'she',
    nama: 'SHE / SAFETY',
    warna: '#B02F2F',
    teksGelap: false,
    sheet: 'Resume SHE',
    aturan: 'Satu divisi satu layar · angka baca-saja dari Excel',
    deskripsi: 'Zero accident · SHE index · KAK (K3)',
    judul: 'SAFETY',
    status: 'tersinkron',
    pesan: '',
    terdaftar: true,
    sinkronTerakhir: '06.31',
    jumlah: 2,
    kpi: [
      {
        item: 'Kasus tercatat',
        target: '—',
        vals: [
          { v: '0', st: 3 },
          { v: '0', st: 3 },
          { v: '0', st: 3 },
          { v: '2', st: 0 },
          { v: '2', st: 0 },
          { v: '8', st: 0 },
        ],
      },
      {
        item: 'Open',
        target: '0',
        vals: [
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
        ],
      },
      {
        item: 'Close',
        target: '—',
        vals: [
          { v: '0', st: 3 },
          { v: '0', st: 3 },
          { v: '0', st: 3 },
          { v: '2', st: 0 },
          { v: '2', st: 0 },
          { v: '8', st: 0 },
        ],
      },
      {
        item: 'PICA completion rate',
        target: '0,80',
        vals: [
          { v: '—', st: 3 },
          { v: '—', st: 3 },
          { v: '—', st: 3 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
        ],
      },
      {
        item: 'Lewat tenggat',
        target: '0',
        vals: [
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
        ],
      },
    ],
    kolom: [
      { nama: 'Tgl', bobot: 5 },
      { nama: 'Shift', bobot: 4 },
      { nama: 'LBN', bobot: 8 },
      { nama: 'Area', bobot: 8 },
      { nama: 'Kat. Safety', bobot: 9 },
      { nama: 'Problem Statement', bobot: 19 },
      { nama: 'RootCause', bobot: 13 },
      { nama: 'Action Plan', bobot: 13 },
      { nama: 'PIC', bobot: 6 },
      { nama: 'Due', bobot: 5 },
      { nama: 'Umur', bobot: 4 },
      { nama: 'Status', bobot: 6 },
    ],
    baris: [
      {
        sel: ['27 Okt', 'All', '-', 'Opr packing', 'Safety', 'Tutup mesin mahameru sebagian ngebuka ujungnya tajam', '—', 'Correction', '-', '—', '1130', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', 'All', '-', 'Opr packing', 'Safety', 'Sepatu sobek msh sipake', '—', 'Correction', '-', '—', '1130', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
    ],
    berkas: [berkasSnack('SN-SHE', 'Resume SHE', '12. Konsep Penilaian DMS Snack Des 24.xlsx')],
  },

  quality: {
    key: 'quality',
    nama: 'QUALITY',
    warna: '#D7B32A',
    teksGelap: true,
    sheet: 'Resume QC',
    aturan: 'Satu divisi satu layar · angka baca-saja dari Excel',
    deskripsi: 'Defect per line · critical point · hold / release',
    status: 'tersinkron',
    pesan: '',
    terdaftar: true,
    sinkronTerakhir: '06.31',
    jumlah: 7,
    kpi: [
      {
        item: 'Kasus tercatat',
        target: '—',
        vals: [
          { v: '2', st: 0 },
          { v: '3', st: 0 },
          { v: '2', st: 0 },
          { v: '7', st: 0 },
          { v: '18', st: 0 },
          { v: '54', st: 0 },
        ],
      },
      {
        item: 'Open',
        target: '0',
        vals: [
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
        ],
      },
      {
        item: 'Close',
        target: '—',
        vals: [
          { v: '2', st: 0 },
          { v: '3', st: 0 },
          { v: '2', st: 0 },
          { v: '7', st: 0 },
          { v: '18', st: 0 },
          { v: '54', st: 0 },
        ],
      },
      {
        item: 'PICA completion rate',
        target: '0,80',
        vals: [
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
        ],
      },
      {
        item: 'Lewat tenggat',
        target: '0',
        vals: [
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
        ],
      },
    ],
    kolom: [
      { nama: 'Tanggal', bobot: 5 },
      { nama: 'Shift', bobot: 4 },
      { nama: 'LBN', bobot: 8 },
      { nama: 'Category', bobot: 8 },
      { nama: 'Prioritas', bobot: 6 },
      { nama: 'Problem', bobot: 17 },
      { nama: 'Validasi QCP', bobot: 13 },
      { nama: 'Root Cause', bobot: 12 },
      { nama: 'Action Plan', bobot: 12 },
      { nama: 'PIC', bobot: 6 },
      { nama: 'Due', bobot: 5 },
      { nama: 'Status', bobot: 6 },
    ],
    baris: [
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'MHM30, LSTR', '—', 'profil longseal miring', 'Correction', 'Teknik', '26 Okt', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'MHM21, pareto over kegembungan tertinggi 24,54% dgn rata2 kegembungan 2,18 cm', '—', 'busa miring', 'Correction', 'Produksi', '26 Okt', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '2', 'Pilus L1', 'Machine', 'High', 'Kadar air base > std 3.37%', '—', 'sirkulasi mampet', 'Correction', 'Produksi', '26 Okt', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '2', 'Pilus L1', 'Machine', 'High', 'MHM31, BCAT', '—', 'profil endseal miring', 'Correction', 'Teknik', '26 Okt', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '2', 'Pilus L1', 'Machine', 'High', 'MHM08, pareto gramatir ringan tertinggi 19,24% dgn rata2 gramasi 77,72 gr', '—', 'takaran tidak sesuai', 'Correction', 'Produksi', '26 Okt', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '3', 'Pilus L1', 'Machine', 'High', 'MHM05, LSTR', '—', 'cam kupu2 miring', 'Correction', 'Produksi', '26 Okt', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '3', 'Pilus L1', 'Machine', 'High', 'MHM36, pareto gramatir tertinggi 15,86% dengan rata2 gramasi 83.8 gr', '—', 'takaran tidak sesuai', 'Correction', 'Teknik', '26 Okt', 'CLOSE'],
        status: 'CLOSE',
        flag: '',
      },
    ],
    berkas: [berkasSnack('SN-QUAL', 'Resume QC', '12. Konsep Penilaian DMS Snack Des 24.xlsx')],
  },

  produksi: {
    key: 'produksi',
    nama: 'PRODUKSI / PRODUCTIVITY',
    warna: '#A62E2E',
    teksGelap: false,
    sheet: 'Resume Prod',
    aturan: 'Satu divisi satu layar · angka baca-saja dari Excel',
    deskripsi: 'Output vs target · OEE · downtime · checklist',
    status: 'tersinkron',
    pesan: '',
    terdaftar: true,
    sinkronTerakhir: '06.31',
    jumlah: 19,
    kpi: [
      {
        item: 'Kasus tercatat',
        target: '—',
        vals: [
          { v: '7', st: 0 },
          { v: '5', st: 0 },
          { v: '7', st: 0 },
          { v: '19', st: 0 },
          { v: '45', st: 0 },
          { v: '160', st: 0 },
        ],
      },
      {
        item: 'Downtime (min)',
        target: '0',
        vals: [
          { v: '547', st: 2 },
          { v: '170', st: 2 },
          { v: '455', st: 2 },
          { v: '1172', st: 2 },
          { v: '2706', st: 2 },
          { v: '8128', st: 2 },
        ],
      },
      {
        item: 'Open',
        target: '0',
        vals: [
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '1', st: 1 },
        ],
      },
      {
        item: 'Close',
        target: '—',
        vals: [
          { v: '7', st: 0 },
          { v: '5', st: 0 },
          { v: '7', st: 0 },
          { v: '19', st: 0 },
          { v: '45', st: 0 },
          { v: '159', st: 0 },
        ],
      },
      {
        item: 'PICA completion rate',
        target: '0,80',
        vals: [
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '1,00', st: 0 },
          { v: '0,99', st: 0 },
        ],
      },
      {
        item: 'Lewat tenggat',
        target: '0',
        vals: [
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
          { v: '0', st: 0 },
        ],
      },
    ],
    kolom: [
      { nama: 'Date', bobot: 5 },
      { nama: 'Shift', bobot: 4 },
      { nama: 'LBN', bobot: 8 },
      { nama: 'Category', bobot: 8 },
      { nama: 'Prioritas', bobot: 6 },
      { nama: 'Problem', bobot: 17 },
      { nama: 'DT (min)', bobot: 6 },
      { nama: 'RootCause', bobot: 12 },
      { nama: 'Corrective / Preventive', bobot: 13 },
      { nama: 'PIC', bobot: 6 },
      { nama: 'Due', bobot: 5 },
      { nama: 'Status', bobot: 6 },
      { nama: 'O / R', bobot: 4 },
    ],
    baris: [
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'MHM 03, BCAT', '26', 'tekanan endseal miring', 'Correction', 'Teknik', '26 Okt', 'CLOSE', 'Occurrence'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'MHM07, kemasan kempes', '148', 'busa tidak layak', 'Correction', 'Teknik', '26 Okt', 'CLOSE', 'Occurrence'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'S18, KPP', '40', 'sensor eyemark error', 'Correction', 'Teknik', '26 Okt', 'CLOSE', 'Occurrence'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'S26, KPP', '77', 'sensor eyemark error', 'Correction', 'Teknik', '26 Okt', 'CLOSE', 'Occurrence'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'MHM30, LSTR', '125', 'profil longseal miring', 'Correction', 'Teknik', '26 Okt', 'CLOSE', 'Occurrence'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'MHM37, LSTR', '96', 'profillongseal miring', 'Correction', 'Teknik', '26 Okt', 'CLOSE', 'Occurrence'],
        status: 'CLOSE',
        flag: '',
      },
      {
        sel: ['27 Okt', '1', 'Pilus L1', 'Machine', 'High', 'MHM38, KPP', '35', 'sensor eyemark error', 'Correction', 'Teknik', '26 Okt', 'CLOSE', 'Occurrence'],
        status: 'CLOSE',
        flag: '',
      },
    ],
    berkas: [berkasSnack('SN-PROD', 'Resume Prod', '12. Konsep Penilaian DMS Snack Des 24.xlsx')],
  },

  delivery: {
    key: 'delivery',
    nama: 'DELIVERY',
    warna: '#2E7D46',
    teksGelap: false,
    sheet: 'Resume Delivery',
    aturan: 'Satu divisi satu layar · angka baca-saja dari Excel',
    deskripsi: 'Plan vs real PO · on-time · kesiapan muat',
    status: 'menunggu_berkas',
    pesan: 'Berkas Excel divisi ini belum didaftarkan (R-86)',
    terdaftar: false,
    sinkronTerakhir: '',
    jumlah: 0,
    kpi: [],
    kolom: [
      { nama: 'Tgl', bobot: 6 },
      { nama: 'Shift', bobot: 5 },
      { nama: 'PO', bobot: 10 },
      { nama: 'Plan vs Real', bobot: 15 },
      { nama: 'Sebab', bobot: 20 },
      { nama: 'Tindakan', bobot: 20 },
      { nama: 'PIC', bobot: 9 },
      { nama: 'Status', bobot: 8 },
    ],
    baris: [],
    berkas: [],
  },

  teknik: {
    key: 'teknik',
    nama: 'TECHNIC PERFORM',
    warna: '#2A5CA0',
    teksGelap: false,
    sheet: 'Resume Teknik',
    aturan: 'Satu divisi satu layar · angka baca-saja dari Excel',
    deskripsi: 'Sebab teknis downtime · PM · spare part · kalibrasi',
    status: 'menunggu_berkas',
    pesan: 'Berkas Excel divisi ini belum didaftarkan (R-86)',
    terdaftar: false,
    sinkronTerakhir: '',
    jumlah: 0,
    kpi: [],
    kolom: [
      { nama: 'Tgl', bobot: 6 },
      { nama: 'Shift', bobot: 5 },
      { nama: 'Mesin', bobot: 12 },
      { nama: 'Temuan / Work Order', bobot: 22 },
      { nama: 'Sebab', bobot: 18 },
      { nama: 'Tindakan', bobot: 18 },
      { nama: 'PIC', bobot: 9 },
      { nama: 'Status', bobot: 8 },
    ],
    baris: [],
    berkas: [],
  },
}

/** Legenda warna sel KPI — ditampilkan di bawah grid. */
export const LEGENDA_KPI = [
  { st: 0, label: 'Sesuai target' },
  { st: 1, label: 'Di bawah target' },
  { st: 2, label: 'Lewat batas' },
  { st: 3, label: 'Belum diisi' },
]

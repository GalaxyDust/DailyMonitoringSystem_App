// Palet bersama: jangan menulis kode warna langsung di komponen.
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

// Urutan dan warna pilar harus sama dengan `dms_core.DIVISI`.
export const PILARS = [
  { key: 'she', nama: 'SHE / SAFETY', short: 'SHE', nomor: '01', warna: '#B02F2F', teksGelap: false },
  { key: 'quality', nama: 'QUALITY', short: 'QUALITY', nomor: '02', warna: '#D7B32A', teksGelap: true },
  { key: 'produksi', nama: 'PRODUKSI', short: 'PRODUKSI', nomor: '03', warna: '#A62E2E', teksGelap: false },
  { key: 'delivery', nama: 'DELIVERY', short: 'DELIVERY', nomor: '04', warna: '#2E7D46', teksGelap: false },
  { key: 'teknik', nama: 'TECHNIC', short: 'TEKNIK', nomor: '05', warna: '#2A5CA0', teksGelap: false },
]

export const PILAR_KEYS = PILARS.map((p) => p.key)

// Dairy terdaftar tanpa berkas, jadi tampil "menunggu berkas".
export const PLANTS = [
  { kode: 'Snack', label: 'SNACK', panjang: 'Snack Plant' },
  { kode: 'EP', label: 'EP', panjang: 'EP Plant' },
  { kode: 'NP', label: 'NP', panjang: 'NP Plant' },
  { kode: 'Dairy', label: 'DAIRY', panjang: 'Dairy Plant' },
]

// "belum diisi" berbeda dari "belum tersinkron".
export const STATUS_HALAMAN = {
  tersinkron: { label: 'tersinkron', kelas: 'ok' },
  belum_diisi: { label: 'belum diisi', kelas: 'warn' },
  belum_tersinkron: { label: 'belum tersinkron', kelas: 'bad' },
  menunggu_berkas: { label: 'menunggu berkas', kelas: 'warn' },
}

export const STATUS_KASUS = {
  OPEN: { label: 'OPEN', kelas: 'open' },
  PROGRESS: { label: 'PROGRESS', kelas: 'progress' },
  CLOSE: { label: 'CLOSE', kelas: 'close' },
}

export const ROLES = { TV: 'tv', ADMIN: 'admin', PDCA: 'pdca', TL: 'tl' }

// Hanya PDCA dan TL yang boleh melihat /dashboard.
export const ROLE_DASHBOARD = [ROLES.PDCA, ROLES.TL]

// Admin lama tetap kompatibel; PDCA memegang administrasi plant.
export const ROLE_ADMIN = [ROLES.ADMIN, ROLES.PDCA]

export const ROLE_LABEL = { tv: 'TV Device', admin: 'Admin lama', pdca: 'PDCA (Admin)', tl: 'TL' }

export function tanggalLokal(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

// Shift awal halaman absensi; masa QR mengikuti tanggal sesi di server.
export function shiftBerjalan(date = new Date()) {
  const jam = date.getHours() + date.getMinutes() / 60
  if (jam >= 6 && jam < 14) return '1'
  if (jam >= 14 && jam < 22) return '2'
  return '3'
}

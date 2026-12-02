/**
 * Helper format tampilan — terpusat supaya semua halaman konsisten.
 * Semua tanggal/jam dari API berformat ISO ("2026-12-02" / "2026-12-02 01:37:12").
 */

const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** "2026-12-02" → Date lokal (bukan ikut timezone UTC). */
export function keTanggal(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** "2026-12-02" → "Jumat, 2 Desember 2026" */
export function tanggalPanjang(iso) {
  const d = keTanggal(iso)
  if (!d) return String(iso ?? '—')
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d)
}

/** "2026-12-02" → "2 Des 2026" */
export function tanggalPendek(iso) {
  const d = keTanggal(iso)
  if (!d) return String(iso ?? '—')
  return `${d.getDate()} ${BULAN_PENDEK[d.getMonth()]} ${d.getFullYear()}`
}

/** "2026-12-02" → "02 DES 2026" (papan TV) */
export function tanggalPapan(iso) {
  const d = keTanggal(iso)
  if (!d) return String(iso ?? '—').toUpperCase()
  const t = `${String(d.getDate()).padStart(2, '0')} ${BULAN_PENDEK[d.getMonth()]}`.toUpperCase()
  return `${t} ${d.getFullYear()}`
}

/** "2026-12-02" → "Jumat" */
export function hariSaja(iso) {
  const d = keTanggal(iso)
  if (!d) return ''
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(d)
}

/** "2026-12-02 01:37:12" atau "2026-12-02T01:37:12" → Date | null */
export function keWaktu(teks) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(teks ?? ''))
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0))
}

/** "2026-12-02 01:37:12" → "2 Des · 01.37" */
export function waktuSingkat(teks) {
  const d = keWaktu(teks)
  if (!d) return String(teks ?? '—')
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getDate()} ${BULAN_PENDEK[d.getMonth()]} · ${p(d.getHours())}.${p(d.getMinutes())}`
}

/** "01:37" → "01.37" */
export function jamTitik(teks) {
  return String(teks ?? '—').replace(':', '.')
}

/**
 * Jam data "per" — diambil dari `sinkron_terakhir` terbaru antar halaman
 * yang `tersinkron`. Backend tidak mengirim satu angka tunggal, sehingga
 * nilai ini dihitung di sini (jujur: ini jam sinkron terakhir, bukan "sekarang").
 */
export function jamDataExcel(state) {
  let terbaru = null
  for (const h of state?.halaman ?? []) {
    const d = keWaktu(h?.sinkron_terakhir)
    if (d && (!terbaru || d > terbaru)) terbaru = d
  }
  if (!terbaru) return '—'
  const p = (n) => String(n).padStart(2, '0')
  return `${p(terbaru.getHours())}.${p(terbaru.getMinutes())}`
}

/** Date → "HH.MM.SS" (jam berjalan di header). */
export function jamLengkap(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`
}

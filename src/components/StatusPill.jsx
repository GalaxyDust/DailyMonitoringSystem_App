/**
 * Pill status — dua varian (FRONTEND_STRUCTURE.md §4.6):
 * 1. Status kasus   : OPEN / PROGRESS / CLOSE
 * 2. Status halaman : tersinkron / belum_diisi / belum_tersinkron / menunggu_berkas
 *
 * Warna pilar & status TIDAK di-hardcode di sini — diambil dari peta kelas
 * di index.css (`open/progress/close`, `ok/warn/bad`).
 */
export default function StatusPill({ status, kecil = false }) {
  const kunci = String(status ?? '').toLowerCase()

  const KASUS = { open: 'open', progress: 'progress', close: 'close' }
  const HALAMAN = {
    tersinkron: 'ok',
    belum_diisi: 'warn',
    belum_tersinkron: 'bad',
    menunggu_berkas: 'warn',
  }

  const kelas = KASUS[kunci] ?? HALAMAN[kunci] ?? 'warn'

  // Label dari peta, spasi bukan garis bawah.
  const label = kunci.replace(/_/g, ' ')

  const namaKelas = kecil ? 'pill-sm' : 'pill'

  return (
    <span className={`${namaKelas} ${kelas}`}>
      <span className="dot" aria-hidden="true" />
      {label.toUpperCase()}
    </span>
  )
}

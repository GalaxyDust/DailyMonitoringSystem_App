import { useEffect } from 'react'

/**
 * Toast — notifikasi aksi (FRONTEND_STRUCTURE.md §4.6).
 * Dipakai untuk hasil POST: konfirmasi tersimpan, dan error 409
 * ("Absensi sudah dikonfirmasi…") — pesan tampil, bukan gagal diam-diam.
 *
 * `nada`: 'ok' (hijau) atau 'bad' (merah). Auto-tutup setelah `durasi` ms.
 */
export default function Toast({ pesan, nada = 'bad', onTutup, durasi = 6000 }) {
  useEffect(() => {
    if (!pesan) return undefined
    const t = setTimeout(() => onTutup?.(), durasi)
    return () => clearTimeout(t)
  }, [pesan, durasi, onTutup])

  if (!pesan) return null

  return (
    <div className={`toast toast-${nada}`} role="alert">
      <span className="toast-teks">{pesan}</span>
      <button type="button" className="toast-tutup" onClick={() => onTutup?.()} aria-label="Tutup">
        ×
      </button>
    </div>
  )
}

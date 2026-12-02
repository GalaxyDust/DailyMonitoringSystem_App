import { Navigate, useLocation } from 'react-router-dom'
import { useRole } from '../hooks/useRole'

/**
 * Penjaga rute — A-02 (FRONTEND_STRUCTURE.md §5.1).
 *
 * Penting: ini BUKAN sekadar menyembunyikan menu. Rute `/dashboard`
 * benar-benar ditolak: pengguna tanpa izin dialihkan ke `/`.
 *
 *   "RequireRole bukan sekadar menyembunyikan link — rute /dashboard
 *    ditolak (redirect / + toast). Ini guard sisi klien; enforcement
 *    server menunggu tahap C."
 *
 * Toast ditampilkan Beranda (`Main.jsx`) lewat `location.state.ditolakDari`,
 * karena redirect kehilangan konteks asal rute.
 */
export default function RequireRole({ allow = [], children }) {
  const { role } = useRole()
  const lokasi = useLocation()

  if (!allow.includes(role)) {
    return <Navigate to="/" replace state={{ ditolakDari: lokasi.pathname }} />
  }

  return children
}

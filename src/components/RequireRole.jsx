import { Navigate } from 'react-router-dom'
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
 * Catatan kejujuran: toast BELUM diimplementasikan (komponen Toast ada di
 * rencana §4.6, belum dibuat). Redirect tetap dikerjakan agar penjaga
 * benar-benar berfungsi; pesan bisa ditambahkan saat Toast tersedia.
 */
export default function RequireRole({ allow = [], children }) {
  const { role } = useRole()

  if (!allow.includes(role)) {
    return <Navigate to="/" replace />
  }

  return children
}

import { Navigate, useLocation } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

// Kebalikan RequireAuth: halaman tamu (login) tidak perlu ditampilkan
// kepada sesi yang sudah masuk — langsung lanjutkan ke tujuan semula.
export default function RequireGuest({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="ds-splash" role="status" aria-live="polite">
        <LoaderCircle className="spin" size={30} />
        <p>Memeriksa sesi…</p>
      </div>
    )
  }
  if (user) {
    const tujuan = location.state?.from
    const aman = tujuan === '/dashboard' || tujuan?.startsWith('/dashboard/')
    return <Navigate to={aman ? tujuan : '/dashboard'} replace />
  }
  return children
}

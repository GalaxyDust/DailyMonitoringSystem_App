import { Link } from 'react-router-dom'
import { ArrowLeft, LayoutDashboard } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

/** Halaman tujuan untuk URL yang salah, tanpa redirect diam-diam. */
export default function NotFound() {
  const { user } = useAuth()
  return (
    <main className="nf">
      <div className="nf-inner">
        <Link className="nf-brand" to="/">
          <img src="/logo-192.png" alt="Garudafood" width="56" height="56" />
          <span className="nf-brand-text"><b>DMS</b><small>Daily Monitoring System</small></span>
        </Link>
        <p className="nf-code" aria-hidden="true">404</p>
        <h1 className="nf-title">Halaman Tidak Ditemukan</h1>
        <p className="nf-msg">
          Alamat yang Anda buka tidak tersedia. Gunakan navigasi DMS untuk
          kembali ke halaman yang benar.
        </p>
        <div className="nf-aksi">
          <Link className="btn btn-primary" to="/"><ArrowLeft size={16} /> Ke beranda</Link>
          {user && <Link className="btn btn-outline" to="/dashboard"><LayoutDashboard size={16} /> Buka dashboard</Link>}
        </div>
        <p className="nf-catatan">Plant dan akses data tetap mengikuti sesi Anda.</p>
      </div>
    </main>
  )
}

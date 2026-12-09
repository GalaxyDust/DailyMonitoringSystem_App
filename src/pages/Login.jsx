import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, CheckCircle2, Eye, EyeOff, Factory, LockKeyhole, ShieldCheck,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { login, demo } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [role, setRole] = useState('tl')
  const [plant, setPlant] = useState('Snack')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const demoPassword = `${role}-${plant.toLowerCase()}-123`

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      await login({ role, plant, password })
      const tujuan = location.state?.from
      navigate(tujuan?.startsWith('/dashboard') ? tujuan : '/dashboard', { replace: true })
    }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  const cekCapsLock = (e) => {
    if (typeof e.getModifierState === 'function') setCapsLock(e.getModifierState('CapsLock'))
  }

  return <main className="login-page">
    <section className="login-intro">
      <Link to="/" aria-label="Kembali ke beranda"><img src="/logo-192.png" alt="Garudafood" /></Link>
      <div className="login-intro-content">
        <span className="eyebrow">AKSES DASHBOARD</span>
        <h1>Selamat datang kembali.</h1>
        <p>Pilih peran, plant kerja, dan password bersama. Tidak perlu username — ruang data Anda langsung mengikuti plant pada sesi.</p>
        <ul className="login-benefits">
          <li><ShieldCheck size={19} /><span>Admin — kelola akses dan konfigurasi plant</span></li>
          <li><CheckCircle2 size={19} /><span>PDCA — pantau dan tindak lanjuti kasus</span></li>
          <li><Factory size={19} /><span>Team Leader — absensi dan monitoring lini</span></li>
          <li><LockKeyhole size={19} /><span>Satu sesi hanya membuka satu plant</span></li>
        </ul>
      </div>
    </section>

    <div className="login-form-wrap">
      <div className="login-mobile-brand">
        <img src="/logo-192.png" alt="Garudafood" />
        <div><b>DMS</b><span>Daily Monitoring System</span></div>
      </div>
      <form className="login-card" onSubmit={submit}>
        <h2>Masuk ke dashboard</h2>
        <p>Gunakan password yang dibagikan koordinator plant Anda.</p>

        <label htmlFor="login-role">Peran</label>
        <select id="login-role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="tl">Team Leader</option>
          <option value="pdca">PDCA</option>
          <option value="admin">Admin</option>
        </select>

        <label htmlFor="login-plant">Plant kerja</label>
        <select id="login-plant" value={plant} onChange={(e) => setPlant(e.target.value)}>
          <option>Snack</option><option>EP</option><option>NP</option><option>Dairy</option>
        </select>

        <label htmlFor="login-password">Password</label>
        <div className="login-password">
          <input
            id="login-password"
            autoFocus
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyUp={cekCapsLock}
            onKeyDown={cekCapsLock}
            placeholder="Masukkan password bersama"
            autoComplete="current-password"
            aria-describedby={error ? 'login-error' : undefined}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((show) => !show)}
            aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
            title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {capsLock && <p className="login-capslock">Caps Lock aktif. Periksa kembali password Anda.</p>}
        {error && <div className="alert error" id="login-error" role="alert">{error}</div>}

        <button className="btn btn-primary btn-lg" disabled={busy}>
          {busy ? 'Memeriksa akses…' : 'Masuk dashboard'}
        </button>

        {demo && (
          <div className="demo-hint">
            <b>Mode prototipe · password awal</b>
            <span>{role.toUpperCase()} {plant}: <code>{demoPassword}</code></span>
            <span>Password terikat plant. Data plant lain tidak ditampilkan.</span>
          </div>
        )}
        <Link className="back-link" to="/"><ArrowLeft size={14} /> Kembali ke halaman utama</Link>
      </form>
    </div>
  </main>
}
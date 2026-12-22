import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, CheckCircle2, Eye, EyeOff, ShieldCheck,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { PLANTS } from '../constants'
import './login.css'

const PERAN = [
  { value: 'pdca', label: 'PDCA · Admin plant' },
  { value: 'tl', label: 'Team Leader' },
]

export default function Login() {
  const { login, demo, demoAkun } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [role, setRole] = useState('pdca')
  const [plant, setPlant] = useState('Snack')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Hint password demo berasal dari server (hanya akun bawaan mode demo),
  // bukan rumus yang dirakit ulang di browser.
  const hintDemo = demoAkun.find((a) => a.role === role && a.plant === plant)

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await login({ role, plant, password })
      const tujuan = location.state?.from
      const aman = tujuan === '/dashboard' || tujuan?.startsWith('/dashboard/')
      navigate(aman ? tujuan : '/dashboard', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const cekCapsLock = (e) => {
    if (typeof e.getModifierState === 'function') setCapsLock(e.getModifierState('CapsLock'))
  }

  const gantiPilihan = (fn) => (e) => {
    fn(e.target.value)
    setError('')
  }

  const describedBy = [
    error ? 'login-error' : null,
    capsLock ? 'login-capslock' : null,
  ].filter(Boolean).join(' ') || undefined

  return (
    <main className="login-page">
      <section className="login-intro">
        <Link to="/" aria-label="Kembali ke beranda"><img src="/logo-192.png" alt="Garudafood" width="48" height="48" /></Link>
        <div className="login-intro-content">
          <span className="eyebrow">AKSES DASHBOARD</span>
          <h1>Selamat datang kembali.</h1>
          <p>Pilih peran, plant kerja, dan password bersama. Tidak perlu username — ruang data Anda langsung mengikuti plant pada sesi.</p>
          <ul className="login-benefits">
            <li><ShieldCheck size={19} /><span>PDCA — admin plant: akses, password, dan tindak lanjut kasus</span></li>
            <li><CheckCircle2 size={19} /><span>Team Leader — absensi, kasus, dan monitoring lini</span></li>
            <li><CheckCircle2 size={19} /><span>Satu sesi hanya membuka satu plant</span></li>
          </ul>
        </div>
      </section>

      <div className="login-form-wrap">
        <div className="login-mobile-brand">
          <img src="/logo-192.png" alt="" width="42" height="42" />
          <div><b>DMS</b><span>Daily Monitoring System</span></div>
        </div>
        <form className="login-card" onSubmit={submit} aria-busy={busy}>
          <h2>Masuk ke dashboard</h2>
          <p>Gunakan password yang dibagikan koordinator plant Anda.</p>

          <label htmlFor="login-role">Peran</label>
          <select id="login-role" value={role} disabled={busy} onChange={gantiPilihan(setRole)}>
            {PERAN.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>

          <label htmlFor="login-plant">Plant kerja</label>
          <select id="login-plant" value={plant} disabled={busy} onChange={gantiPilihan(setPlant)}>
            {PLANTS.map((p) => <option key={p.kode} value={p.kode}>{p.panjang}</option>)}
          </select>

          <label htmlFor="login-password">Password</label>
          <div className="login-password">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              disabled={busy}
              onChange={(e) => { setPassword(e.target.value); if (error) setError('') }}
              onKeyUp={cekCapsLock}
              onKeyDown={cekCapsLock}
              placeholder="Masukkan password bersama"
              autoComplete="current-password"
              aria-describedby={describedBy}
              required
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowPassword((show) => !show)}
              aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {capsLock && <p className="login-capslock" id="login-capslock">Caps Lock aktif. Periksa kembali password Anda.</p>}
          {error && <div className="alert error" id="login-error" role="alert">{error}</div>}

          <button className="btn btn-primary btn-lg" type="submit" disabled={busy}>
            {busy ? 'Memeriksa akses…' : 'Masuk dashboard'}
          </button>

          {demo && (
            <div className="demo-hint">
              <b>Mode prototipe · password awal</b>
              {hintDemo ? (
                <span>{role.toUpperCase()} {plant.toUpperCase()}: <code>{hintDemo.password}</code></span>
              ) : (
                <span>Gunakan password yang dibagikan koordinator plant Anda.</span>
              )}
              <span>Password terikat plant. Data plant lain tidak ditampilkan.</span>
            </div>
          )}
          <Link className="back-link" to="/"><ArrowLeft size={14} /> Kembali ke halaman utama</Link>
        </form>
      </div>
    </main>
  )
}

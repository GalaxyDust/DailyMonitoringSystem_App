import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight, ChevronRight, ClipboardCheck, Factory, FileClock,
  FileUp, Gauge, LayoutDashboard, LockKeyhole, LogOut, Menu, Monitor,
  RefreshCw, ShieldCheck, Users, WifiOff, X,
} from 'lucide-react'
import { ROLE_ADMIN } from '../../constants'
import { useAuth } from '../../context/AuthContext'
import { DashboardProvider, useDashboard } from '../../context/DashboardContext'
import SyncStatusChip from '../../components/dashboard/SyncStatusChip'
import useOnline from '../../hooks/useOnline'

const MENU = [
  {
    label: 'Monitoring',
    items: [
      { to: '/dashboard', label: 'Ringkasan', icon: LayoutDashboard, end: true },
      { to: '/dashboard/kpi', label: 'KPI Harian', icon: Gauge },
      { to: '/dashboard/lini', label: 'Lini Produksi', icon: Factory },
    ],
  },
  {
    label: 'Operasional',
    items: [
      { to: '/dashboard/kasus', label: 'Data Kasus', icon: ClipboardCheck },
      { to: '/dashboard/absensi', label: 'Absensi & Sesi', icon: ClipboardCheck },
    ],
  },
  {
    label: 'Integrasi data',
    items: [
      { to: '/dashboard/sinkronisasi', label: 'Sinkronisasi Excel', icon: RefreshCw },
      { to: '/dashboard/upload', label: 'Upload Cadangan', icon: FileUp },
    ],
  },
  {
    label: 'Tata kelola',
    items: [
      { to: '/dashboard/audit', label: 'Audit Trail', icon: FileClock },
      { to: '/dashboard/akses', label: 'Akses & Password', icon: ShieldCheck, admin: true },
    ],
  },
]

const MOBILE_NAV = [
  { to: '/dashboard', label: 'Ringkasan', icon: LayoutDashboard, end: true },
  { to: '/dashboard/kpi', label: 'KPI', icon: Gauge },
  { to: '/dashboard/kasus', label: 'Kasus', icon: ClipboardCheck },
  { to: '/dashboard/absensi', label: 'Absensi', icon: Users },
]

const TITLES = [
  ['/dashboard/lini/', 'Detail Lini'],
  ['/dashboard/sinkronisasi', 'Sinkronisasi Excel'],
  ['/dashboard/upload', 'Upload Data'],
  ['/dashboard/absensi', 'Absensi & Sesi'],
  ['/dashboard/kasus', 'Data Kasus'],
  ['/dashboard/lini', 'Lini Produksi'],
  ['/dashboard/kpi', 'KPI Harian'],
  ['/dashboard/audit', 'Audit Trail'],
  ['/dashboard/akses', 'Akses & Password'],
  ['/dashboard', 'Ringkasan'],
]

function judulHalaman(pathname) {
  return TITLES.find(([path]) => pathname === path || (path !== '/dashboard' && pathname.startsWith(path)))?.[1] || 'Ringkasan'
}

function Shell() {
  const { user, logout } = useAuth()
  const { demo } = useDashboard()
  const online = useOnline()
  const navigate = useNavigate()
  const location = useLocation()
  const [terbuka, setTerbuka] = useState(false)
  const title = judulHalaman(location.pathname)

  useEffect(() => {
    document.title = `${title} · DMS ${user.plant}`
  }, [title, user.plant])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTerbuka(false)
  }, [location.pathname])

  useEffect(() => {
    if (!terbuka) return undefined
    const sebelumnya = document.body.style.overflow
    const tutup = (event) => { if (event.key === 'Escape') setTerbuka(false) }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', tutup)
    return () => {
      document.body.style.overflow = sebelumnya
      window.removeEventListener('keydown', tutup)
    }
  }, [terbuka])

  async function keluar() {
    try { await logout() } finally { navigate('/login', { replace: true }) }
  }

  return (
    <div className="ds-shell">
      <aside className={`ds-sidebar ${terbuka ? 'open' : ''}`}>
        <div className="ds-side-brand">
          <img src="/logo-192.png" alt="Garudafood" />
          <div><b>DMS</b><span>Daily Monitoring</span></div>
          <button className="ds-side-close" onClick={() => setTerbuka(false)} aria-label="Tutup menu"><X size={20} /></button>
        </div>

        <div className="ds-side-plant">
          <span className="ds-side-plant-icon"><Factory size={18} /></span>
          <div>
            <small>RUANG PLANT</small>
            <b>{user.plant}</b>
            <span><i /> Sesi terisolasi</span>
          </div>
          <LockKeyhole size={15} aria-label="Plant terkunci" />
        </div>

        <div className="ds-nav-scroll">
          {MENU.map((group) => {
            const items = group.items.filter((item) => !item.admin || ROLE_ADMIN.includes(user.role))
            if (!items.length) return null
            return (
              <div className="ds-nav-group" key={group.label}>
                <div className="ds-side-label">{group.label}</div>
                <nav className="ds-nav" aria-label={group.label}>
                  {items.map(({ to, label, icon: Icon, end }) => (
                    <NavLink key={to} to={to} end={end} onClick={() => setTerbuka(false)}
                      className={({ isActive }) => `ds-nav-item${isActive ? ' active' : ''}`}>
                      <Icon size={18} /><span>{label}</span>
                    </NavLink>
                  ))}
                </nav>
              </div>
            )
          })}
        </div>

        <div className="ds-side-foot">
          <a className="ds-tv-link" href="/tv" target="_blank" rel="noreferrer">
            <Monitor size={17} /><span>Buka TV Plant</span><ArrowUpRight size={14} />
          </a>
          <div className="ds-user">
            <span className="ds-avatar">{user.label.slice(0, 2).toUpperCase()}</span>
            <div><b>{user.label}</b><span>{user.role.toUpperCase()} · {user.plant}</span></div>
          </div>
          <button className="ds-logout" onClick={keluar}><LogOut size={16} /> Keluar dari dashboard</button>
        </div>
      </aside>

      {terbuka && <button className="ds-sidebar-backdrop" onClick={() => setTerbuka(false)} aria-label="Tutup menu" />}

      <div className="ds-main">
        {!online && (
          <div className="ds-offline-banner" role="status">
            <WifiOff size={16} />
            <span><b>Koneksi terputus.</b> Data terakhir masih ditampilkan dan mungkin belum mutakhir.</span>
            <button onClick={() => window.location.reload()}>Coba hubungkan</button>
          </div>
        )}
        <header className="ds-topbar">
          <button className="ds-menu-btn" onClick={() => setTerbuka(true)} aria-label="Buka menu"><Menu size={21} /></button>
          <div className="ds-breadcrumb">
            <span>DMS</span><ChevronRight size={13} /><b>{title}</b>
          </div>
          <div className="ds-topbar-right">
            <SyncStatusChip />
            <span className="ds-secure-chip"><ShieldCheck size={14} /> Sesi terproteksi</span>
            {demo && <span className="ds-demo-chip">DATA DUMMY</span>}
            <span className="ds-role-chip">{user.role.toUpperCase()} · {user.plant}</span>
          </div>
        </header>
        <main className="ds-content">
          <Outlet />
        </main>
      </div>

      <nav className="ds-mobile-nav" aria-label="Navigasi utama">
        {MOBILE_NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => `ds-mobile-nav-item${isActive ? ' active' : ''}`}>
            <Icon size={20} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export default function DashboardLayout() {
  return (
    <DashboardProvider>
      <Shell />
    </DashboardProvider>
  )
}
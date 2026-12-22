import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight, ChevronRight, ClipboardCheck, Factory, FileClock,
  Gauge, LayoutDashboard, LockKeyhole, LogOut, Menu, Monitor,
  RefreshCw, ShieldCheck, Upload, Users, WifiOff, X,
} from 'lucide-react'
import { ROLE_ADMIN, ROLE_LABEL } from '../../constants'
import { useAuth } from '../../context/AuthContext'
import { DashboardProvider, useDashboard } from '../../context/DashboardContext'
import SyncStatusChip from '../../components/dashboard/SyncStatusChip'
import useOnline from '../../hooks/useOnline'
import './shell.css'

const MENU = [
  {
    label: 'Kegiatan harian',
    items: [
      { to: '/dashboard', label: 'Ringkasan', icon: LayoutDashboard, end: true },
      { to: '/dashboard/absensi', label: 'Absensi & Sesi', icon: Users },
      { to: '/dashboard/kasus', label: 'Data Kasus', icon: ClipboardCheck },
      { to: '/dashboard/kpi', label: 'KPI Harian', icon: Gauge },
    ],
  },
  {
    label: 'Operasional',
    items: [
      { to: '/dashboard/lini', label: 'Lini Produksi', icon: Factory },
      { to: '/dashboard/upload', label: 'Upload Data', icon: Upload },
      { to: '/dashboard/sinkronisasi', label: 'Sinkronisasi Excel', icon: RefreshCw },
    ],
  },
  {
    label: 'Admin plant',
    items: [
      { to: '/dashboard/audit', label: 'Audit Trail', icon: FileClock, admin: true },
      { to: '/dashboard/akses', label: 'Akses & Password', icon: ShieldCheck, admin: true, tl: true },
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
  const { segarkan } = useDashboard()
  const online = useOnline()
  const location = useLocation()
  const navigate = useNavigate()
  const [terbuka, setTerbuka] = useState(false)
  const title = judulHalaman(location.pathname)
  const menuBtnRef = useRef(null)
  const closeBtnRef = useRef(null)

  useEffect(() => {
    document.title = `${title} · DMS ${user.plant}`
  }, [title, user.plant])

  // Drawer mobile: kunci scroll body, Escape menutup dan fokus kembali
  // ke tombol menu; saat dibuka fokus diarahkan ke tombol tutupnya.
  useEffect(() => {
    if (!terbuka) return undefined
    const sebelumnya = document.body.style.overflow
    const tutup = (event) => {
      if (event.key !== 'Escape') return
      setTerbuka(false)
      menuBtnRef.current?.focus()
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', tutup)
    if (window.matchMedia?.('(max-width: 900px)').matches) {
      closeBtnRef.current?.focus({ preventScroll: true })
    }
    return () => {
      document.body.style.overflow = sebelumnya
      window.removeEventListener('keydown', tutup)
    }
  }, [terbuka])

  function tutupSidebar(kembalikanFokus = false) {
    setTerbuka(false)
    if (kembalikanFokus) menuBtnRef.current?.focus()
  }

  const lompatKonten = (e) => {
    e.preventDefault()
    const main = document.getElementById('ds-content')
    main?.scrollIntoView({
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    })
    main?.focus({ preventScroll: true })
  }

  async function keluar() {
    await logout()
    navigate('/login', { replace: true })
  }

  const labelPeran = ROLE_LABEL[user.role] || user.role.toUpperCase()

  return (
    <div className="ds-shell">
      <a className="ds-skip-link" href="#ds-content" onClick={lompatKonten}>Lewati ke konten utama</a>
      <aside className={`ds-sidebar ${terbuka ? 'open' : ''}`} id="ds-sidebar" aria-label="Menu dashboard">
        <div className="ds-side-brand">
          <img src="/logo-192.png" alt="Garudafood" width="40" height="40" />
          <div><b>DMS</b><span>Daily Monitoring</span></div>
          <button ref={closeBtnRef} className="ds-side-close" onClick={() => tutupSidebar(true)} aria-label="Tutup menu"><X size={20} /></button>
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
            const items = group.items.filter((item) => !item.admin || ROLE_ADMIN.includes(user.role)
              || (item.tl && user.role === 'tl'))
            if (!items.length) return null
            return (
              <div className="ds-nav-group" key={group.label}>
                <div className="ds-side-label">{group.label}</div>
                <nav className="ds-nav" aria-label={group.label}>
                  {items.map(({ to, label, icon: Icon, end }) => (
                    <NavLink key={to} to={to} end={end} onClick={() => setTerbuka(false)}
                      className={({ isActive }) => `ds-nav-item${isActive ? ' active' : ''}`}>
                      <span className="ds-nav-icon"><Icon size={18} /></span><span>{label}</span>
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
            <div><b>{user.label}</b><span>{labelPeran}</span></div>
            <button className="ds-logout-icon" onClick={keluar} aria-label="Keluar dari dashboard" title="Keluar dari dashboard"><LogOut size={17} /></button>
          </div>
        </div>
      </aside>

      {terbuka && <button className="ds-sidebar-backdrop" onClick={() => tutupSidebar(true)} aria-label="Tutup menu" />}

      <div className="ds-main">
        {!online && (
          <div className="ds-offline-banner" role="status">
            <WifiOff size={16} />
            <span><b>Koneksi terputus.</b> Data terakhir masih ditampilkan dan mungkin belum mutakhir.</span>
            <button onClick={() => segarkan()}>Coba lagi</button>
          </div>
        )}
        <header className="ds-topbar">
          <button ref={menuBtnRef} className="ds-menu-btn" onClick={() => setTerbuka(true)} aria-label="Buka menu" aria-expanded={terbuka} aria-controls="ds-sidebar"><Menu size={21} /></button>
          <nav className="ds-breadcrumb" aria-label="Breadcrumb">
            <Link to="/dashboard">DMS</Link><ChevronRight size={13} aria-hidden="true" /><b aria-current="page">{title}</b>
          </nav>
          <div className="ds-topbar-right">
            <SyncStatusChip />
            <span className="ds-role-chip">{labelPeran} · {user.plant}</span>
          </div>
        </header>
        <main className="ds-content" id="ds-content" tabIndex={-1}>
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
        <button
          type="button"
          className="ds-mobile-nav-item"
          aria-expanded={terbuka}
          aria-controls="ds-sidebar"
          onClick={() => setTerbuka(true)}
        >
          <Menu size={20} /><span>Menu</span>
        </button>
      </nav>
    </div>
  )
}

export default function DashboardLayout() {
  const location = useLocation()
  // Kunci berdasarkan halaman: state shell (drawer terbuka) resets
  // otomatis setiap pindah halaman, termasuk Back/Forward.
  return (
    <DashboardProvider>
      <Shell key={location.pathname} />
    </DashboardProvider>
  )
}

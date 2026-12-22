import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useAsync } from '../hooks/useAsync'
import { api } from '../api/client'
import {
  ArrowRight, BarChart3, ClipboardCheck, Eye, EyeOff, FileSpreadsheet,
  LockKeyhole, LogOut, Menu, Monitor, QrCode, RefreshCw, ShieldCheck, X,
} from 'lucide-react'
import { PLANTS } from '../constants'
import './landing.css'

const MENU = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'fitur', label: 'Fitur' },
  { id: 'cara-kerja', label: 'Cara kerja' },
  { id: 'tv', label: 'TV lantai' },
  { id: 'keamanan', label: 'Keamanan' },
]

const FITUR = [
  {
    ikon: QrCode, judul: 'Absensi lewat QR',
    teks: 'Pegawai pindai QR di TV, ketik nama, pilih status. TL cukup mengonfirmasi sesi.',
  },
  {
    ikon: FileSpreadsheet, judul: 'Excel tetap jadi sumber',
    teks: 'Simpan file divisi seperti biasa — data masuk otomatis. Hasil sinkron dan karantina terlihat.',
  },
  {
    ikon: BarChart3, judul: 'KPI & PICA per plant',
    teks: 'Penyelesaian, keterlambatan, dan tindak lanjut terpantau dari satu sumber data.',
  },
]

const CARA_KERJA = [
  { judul: 'Simpan workbook', teks: 'Perbarui Excel seperti biasa, tekan Ctrl+S. Tidak ada kebiasaan baru.' },
  { judul: 'Validasi otomatis', teks: 'File stabil diperiksa, lalu baris baru/berubah diproses.' },
  { judul: 'Karantina, bukan tebak', teks: 'Baris tidak valid ditandai jelas — tidak dibuang diam-diam.' },
  { judul: 'Tindak lanjuti', teks: 'PDCA & TL memantau status, PIC, dan tenggat. Upload cadangan bila perlu.' },
]

const plantLabel = (kode) => PLANTS.find((p) => p.kode === kode)?.label || String(kode).toUpperCase()
// Label ringkas untuk chip sesi di header landing.
const LABEL_PERAN = { pdca: 'PDCA', tl: 'Team Leader', admin: 'Admin', tv: 'TV' }
const labelPeran = (role) => LABEL_PERAN[role] || String(role).toUpperCase()
const gerakDikurangi = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Landing() {
  const { user, loading: sesiLoading, logout } = useAuth()
  const [active, setActive] = useState(() => {
    const id = window.location.hash.slice(1)
    return MENU.some((item) => item.id === id) ? id : 'beranda'
  })
  const [menuOpen, setMenuOpen] = useState(false)
  const navRef = useRef(null)
  const toggleRef = useRef(null)
  const tujuanScroll = useRef('')
  const batasKunci = useRef(0)

  // Pilihan TV dimuat lewat pola yang sama dengan dashboard (useAsync):
  // ada loading & error yang terlihat, bukan fallback diam-diam.
  const {
    data: targetsData, loading: targetsLoading,
    error: targetsError, reload: muatUlangTargets,
  } = useAsync(() => api.tvTargets(), [])
  const plants = useMemo(
    () => (Array.isArray(targetsData?.plants) ? targetsData.plants : []),
    [targetsData],
  )
  const targetsReady = !targetsLoading && plants.length > 0
  const targetsFailed = !targetsLoading && !targetsReady

  const [tvPlant, setTvPlant] = useState('Snack')
  const [tvLine, setTvLine] = useState('*')
  const [token, setToken] = useState('')
  const [lihatToken, setLihatToken] = useState(false)
  const [tvBusy, setTvBusy] = useState(false)
  const [tvError, setTvError] = useState('')
  const [capsLock, setCapsLock] = useState(false)

  // Plant efektif diturunkan dari daftar server (bukan state effect):
  // pilihan tersimpan yang tidak ada di daftar server tidak pernah
  // terkirim — yang dipakai plant pertama yang valid.
  const plantDipilih = plants.some((item) => item.plant === tvPlant)
    ? tvPlant
    : plants[0]?.plant || tvPlant
  const lines = plants.find((item) => item.plant === plantDipilih)?.lines || []
  const lineDipilih = tvLine === '*' || lines.includes(tvLine) ? tvLine : '*'

  function keElemen(id) {
    tujuanScroll.current = id === 'konten' ? 'beranda' : id
    batasKunci.current = Date.now() + 3000
    document.getElementById(id)?.scrollIntoView({
      behavior: gerakDikurangi() ? 'auto' : 'smooth', block: 'start',
    })
    if (window.location.hash !== `#${id}`) window.history.pushState(null, '', `#${id}`)
  }

  function keSection(id) {
    setActive(id)
    setMenuOpen(false)
    keElemen(id)
  }

  const klikMenu = (event, id) => {
    event.preventDefault()
    keSection(id)
  }

  const lompatKonten = (event) => {
    event.preventDefault()
    setMenuOpen(false)
    setActive('beranda')
    keElemen('konten')
    setTimeout(() => {
      if (window.location.hash === '#konten') {
        document.getElementById('konten')?.focus({ preventScroll: true })
      }
    }, gerakDikurangi() ? 0 : 700)
  }

  // Deep-link: buka /#tv langsung menuju section tersebut.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (!MENU.some((item) => item.id === id)) return
    tujuanScroll.current = id
    batasKunci.current = Date.now() + 3000
    const t = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'auto', block: 'start' })
    }, 60)
    return () => clearTimeout(t)
  }, [])

  // Highlight menu mengikuti posisi scroll — kecuali saat scroll
  // programatik sedang berjalan agar tidak berkedip menyapu section lain.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (tujuanScroll.current && Date.now() < batasKunci.current) {
          const tujuan = entries.find(
            (entry) => entry.isIntersecting && entry.target.id === tujuanScroll.current,
          )
          if (tujuan) {
            tujuanScroll.current = ''
            setActive(tujuan.target.id)
          }
          return
        }
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) setActive(visible.target.id)
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] },
    )
    MENU.forEach((item) => {
      const el = document.getElementById(item.id)
      if (el) observer.observe(el)
    })
    const lepasKunci = () => { tujuanScroll.current = ''; batasKunci.current = 0 }
    window.addEventListener('scrollend', lepasKunci)
    return () => {
      observer.disconnect()
      window.removeEventListener('scrollend', lepasKunci)
    }
  }, [])

  // Tombol Back/Forward atau hash yang diubah manual: menu ikut berubah.
  useEffect(() => {
    const onHash = () => {
      const id = window.location.hash.slice(1)
      if (!MENU.some((item) => item.id === id)) return
      setActive(id)
      keElemen(id)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Menu mobile: tutup dengan Escape / klik luar / pindah ke layar lebar.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      toggleRef.current?.focus()
    }
    const onPointer = (e) => {
      if (!navRef.current?.contains(e.target)) setMenuOpen(false)
    }
    const onResize = () => {
      if (window.matchMedia?.('(min-width: 761px)').matches) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('resize', onResize)
    }
  }, [menuOpen])

  const cekCapsLock = (e) => {
    if (typeof e.getModifierState === 'function') setCapsLock(e.getModifierState('CapsLock'))
  }

  async function bukaTv(event) {
    event.preventDefault()
    if (tvBusy || !targetsReady) return
    setTvBusy(true)
    setTvError('')
    const form = new FormData()
    form.append('plant', plantDipilih)
    form.append('line', lineDipilih)
    form.append('token', token)
    try {
      const data = await api.tvAuth(form)
      window.location.href = data.redirect || '/tv'
    } catch (err) {
      setTvError(err.message || 'Token TV tidak valid. Periksa kembali lalu coba lagi.')
    } finally {
      setTvBusy(false)
    }
  }

  const ctaUtama = sesiLoading ? (
    <span className="btn btn-primary btn-lg landing-auth-loading" aria-busy="true">Memuat sesi…</span>
  ) : user ? (
    <Link className="btn btn-primary btn-lg" to="/dashboard">
      Lanjutkan ke Dashboard {plantLabel(user.plant)} <ArrowRight size={17} />
    </Link>
  ) : (
    <Link className="btn btn-primary btn-lg" to="/login">
      Masuk ke dashboard <ArrowRight size={17} />
    </Link>
  )

  return (
    <div className="landing">
      <a className="landing-skip" href="#konten" onClick={lompatKonten}>Lewati ke konten utama</a>
      <header className="landing-header">
        <nav className="landing-nav" aria-label="Navigasi utama" ref={navRef}>
          <a className="landing-brand" href="#beranda" onClick={(e) => klikMenu(e, 'beranda')} aria-label="Ke beranda">
            <img src="/logo-192.png" alt="Garudafood" width="44" height="44" />
            <span><b>DMS</b><small>Daily Monitoring</small></span>
          </a>
          <button
            ref={toggleRef}
            className="landing-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="landing-menu"
            aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
          <div className={`landing-menu ${menuOpen ? 'open' : ''}`} id="landing-menu">
            {MENU.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={active === item.id ? 'active' : ''}
                aria-current={active === item.id ? 'true' : undefined}
                onClick={(e) => klikMenu(e, item.id)}
              >
                {item.label}
              </a>
            ))}
            <span className="landing-auth">
              {sesiLoading ? (
                <span className="landing-auth-loading" aria-busy="true">Memuat sesi…</span>
              ) : user ? (
                <>
                  <span className="landing-user-chip">
                    {labelPeran(user.role)} · {plantLabel(user.plant)}
                  </span>
                  <Link className="btn btn-primary landing-login" to="/dashboard">Dashboard</Link>
                  <button
                    type="button"
                    className="landing-logout"
                    aria-label="Keluar dari sesi"
                    title="Keluar"
                    onClick={() => logout().catch(() => {})}
                  >
                    <LogOut size={17} />
                  </button>
                </>
              ) : (
                <Link className="btn btn-primary landing-login" to="/login">Masuk</Link>
              )}
            </span>
          </div>
        </nav>
      </header>

      <main id="konten" tabIndex={-1}>
        <section className="hero landing-section" id="beranda">
          <div>
            <span className="eyebrow">DAILY MONITORING SYSTEM</span>
            <h1>Pantau kasus produksi.<br /><em>Tindak lanjuti lebih cepat.</em></h1>
            <p>Satu tempat memantau kasus per plant — dari workbook divisi sampai tindak lanjut PICA.</p>
            <div className="hero-actions">
              {ctaUtama}
              <a className="hero-inline-link" href="#tv" onClick={(e) => klikMenu(e, 'tv')}>
                atau buka TV lantai <ArrowRight size={14} />
              </a>
            </div>
            <div className="hero-proof">
              <span><LockKeyhole size={15} /> Satu sesi = satu plant</span>
              <span><ShieldCheck size={15} /> Perubahan tercatat di audit</span>
            </div>
          </div>
          <div className="hero-flow">
            <ol className="hero-flow-list" aria-label="Alur data DMS">
              <li>
                <div className="hero-flow-node">
                  <FileSpreadsheet size={20} />
                  <span><b>Workbook divisi</b><small>Excel tetap menjadi sumber</small></span>
                </div>
                <i className="hero-flow-line" aria-hidden="true" />
              </li>
              <li>
                <div className="hero-flow-node">
                  <ShieldCheck size={20} />
                  <span><b>Validasi server</b><small>Baris keliru masuk karantina</small></span>
                </div>
                <i className="hero-flow-line" aria-hidden="true" />
              </li>
              <li>
                <div className="hero-flow-node">
                  <BarChart3 size={20} />
                  <span><b>Dashboard &amp; TV</b><small>Satu sumber, tanpa input ulang</small></span>
                </div>
              </li>
            </ol>
            <small className="hero-flow-foot">SHE · Quality · Produksi · Delivery · Teknik</small>
          </div>
        </section>

        <section className="landing-section landing-features" id="fitur">
          <div className="landing-section-head">
            <span className="eyebrow">SATU ALUR KERJA</span>
            <h2>Dari temuan sampai tindak lanjut.</h2>
            <p>Petugas tetap bekerja dari Excel. Dashboard membaca dan menampilkan data yang sama.</p>
          </div>
          <div className="feature-grid">
            {FITUR.map((item) => (
              <article key={item.judul}>
                <span><item.ikon size={22} /></span>
                <h3>{item.judul}</h3>
                <p>{item.teks}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section workflow" id="cara-kerja">
          <div className="landing-section-head">
            <span className="eyebrow">CARA KERJA</span>
            <h2>Tanpa input ulang untuk petugas.</h2>
          </div>
          <div className="workflow-grid">
            {CARA_KERJA.map((item, i) => (
              <article key={item.judul}>
                <b>{String(i + 1).padStart(2, '0')}</b>
                <h3>{item.judul}</h3>
                <p>{item.teks}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-tv" id="tv">
          <div className="tv-access-copy">
            <span className="eyebrow">TAMPILAN TV LANTAI</span>
            <h2>Satu papan untuk area kerja.</h2>
            <p>Pilih plant dan line, lalu masukkan token dari PDCA/Admin plant. Token yang menentukan plant yang boleh dibuka.</p>
            <div className="tv-access-points">
              <div><Monitor size={18} /><span><b>Pilih sesuai area</b><small>Plant &amp; line menentukan papan yang dibuka.</small></span></div>
              <div><LockKeyhole size={18} /><span><b>Terverifikasi server</b><small>Tidak ada data tampil sebelum token diperiksa.</small></span></div>
              <div><QrCode size={18} /><span><b>Absensi dari QR</b><small>Status papan mengikuti Excel &amp; koreksi web.</small></span></div>
            </div>
          </div>

          <form className="tv-access-card" onSubmit={bukaTv} aria-busy={targetsLoading || tvBusy}>
            <div className="tv-access-title">
              <span><Monitor size={18} /></span>
              <div><b>Tampilkan TV</b><small>Pilih tujuan lalu buka papan.</small></div>
            </div>

            <label htmlFor="tv-plant">Plant</label>
            <div className="tv-select-wrap">
              <select
                id="tv-plant"
                name="plant"
                value={targetsReady ? plantDipilih : ''}
                disabled={!targetsReady}
                required
                onChange={(e) => { setTvPlant(e.target.value); setTvLine('*'); setTvError('') }}
              >
                {targetsLoading && <option value="">Memuat plant…</option>}
                {targetsFailed && <option value="">Plant tidak tersedia</option>}
                {targetsReady && plants.map((item) => (
                  <option key={item.plant} value={item.plant}>{plantLabel(item.plant)}</option>
                ))}
              </select>
            </div>

            <label htmlFor="tv-line">Line</label>
            <div className="tv-select-wrap">
              <select
                id="tv-line"
                name="line"
                value={lineDipilih}
                disabled={!targetsReady}
                onChange={(e) => { setTvLine(e.target.value); setTvError('') }}
              >
                <option value="*">Semua line</option>
                {lines.map((line) => <option key={line} value={line}>{line}</option>)}
              </select>
            </div>
            {targetsReady && lines.length === 0 && (
              <p className="tv-access-note tv-line-note">Line khusus belum terdaftar untuk plant ini.</p>
            )}

            <label htmlFor="tv-token">Token / password TV</label>
            <div className="login-password tv-password-wrap">
              <input
                id="tv-token"
                name="token"
                type={lihatToken ? 'text' : 'password'}
                value={token}
                disabled={tvBusy}
                required
                autoComplete="off"
                placeholder="Token dari PDCA/Admin plant"
                aria-describedby={[
                  tvError ? 'tv-auth-error' : null,
                  capsLock ? 'tv-capslock-note' : null,
                ].filter(Boolean).join(' ') || undefined}
                onKeyDown={cekCapsLock}
                onKeyUp={cekCapsLock}
                onChange={(e) => { setToken(e.target.value); if (tvError) setTvError('') }}
              />
              <button
                type="button"
                onClick={() => setLihatToken((v) => !v)}
                aria-label={lihatToken ? 'Sembunyikan token' : 'Tampilkan token'}
                title={lihatToken ? 'Sembunyikan token' : 'Tampilkan token'}
              >
                {lihatToken ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {capsLock && (
              <p className="landing-capslock" id="tv-capslock-note">Caps Lock aktif. Periksa kembali token Anda.</p>
            )}
            {targetsFailed && (
              <div className="tv-targets-error" role="alert">
                <span>{targetsError || 'Daftar plant/line kosong.'}</span>
                <button type="button" onClick={muatUlangTargets}>
                  <RefreshCw size={13} /> Coba lagi
                </button>
              </div>
            )}
            {tvError && (
              <div className="alert error landing-tv-error" id="tv-auth-error" role="alert">{tvError}</div>
            )}

            <button className="btn btn-primary" type="submit" disabled={tvBusy || !targetsReady}>
              {tvBusy ? 'Memverifikasi…' : <>Buka tampilan TV <ArrowRight size={16} /></>}
            </button>
            <p className="tv-access-note">Token TV berbeda dari password dashboard.</p>
          </form>
        </section>

        <section className="landing-section security-section" id="keamanan">
          <div className="security-copy">
            <span className="eyebrow">RUANG PLANT TERPISAH</span>
            <h2>Satu sesi, satu plant.</h2>
            <p>PDCA (Admin) dan TL hanya membuka data plant pada sesinya — tidak ada rekap lintas plant.</p>
          </div>
          <div className="security-list">
            <div><LockKeyhole size={19} /><span><b>Dikunci di server</b><small>Akses ke plant lain ditolak (403), bukan sekadar disembunyikan.</small></span></div>
            <div><ShieldCheck size={19} /><span><b>Sesi terlindungi</b><small>Password ter-hash; mutasi memakai token CSRF.</small></span></div>
            <div><ClipboardCheck size={19} /><span><b>Semua tercatat</b><small>Login, absensi, sinkron, dan perubahan masuk audit.</small></span></div>
          </div>
        </section>
      </main>

      <footer>
        <span>DMS · Daily Monitoring System · Garudafood</span>
        <span className="landing-foot-note">Satu data untuk dashboard dan TV lantai.</span>
      </footer>
    </div>
  )
}

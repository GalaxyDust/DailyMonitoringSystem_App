import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ArrowRight, BarChart3, ClipboardCheck, FileSpreadsheet, LockKeyhole, Menu, Monitor, ShieldCheck, X } from 'lucide-react'
import { PLANTS } from '../constants'

const TV_FALLBACK = PLANTS.map((p) => ({ plant: p.kode, lines: [] }))
const plantLabel = (kode) => PLANTS.find((p) => p.kode === kode)?.label || kode.toUpperCase()

const MENU = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'fitur', label: 'Fitur' },
  { id: 'cara-kerja', label: 'Cara kerja' },
  { id: 'tv', label: 'TV lantai' },
  { id: 'keamanan', label: 'Keamanan' },
]

export default function Landing() {
  const { demo } = useAuth()
  const [active, setActive] = useState('beranda')
  const [menuOpen, setMenuOpen] = useState(false)
  const [tvTargets, setTvTargets] = useState(TV_FALLBACK)
  const [tvPlant, setTvPlant] = useState('Snack')
  const [tvLine, setTvLine] = useState('*')

  useEffect(() => {
    let aktif = true
    fetch('/api/tv/targets', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (aktif && Array.isArray(data?.plants) && data.plants.length) setTvTargets(data.plants)
      })
      .catch(() => {})
    return () => { aktif = false }
  }, [])

  const target = tvTargets.find((item) => item.plant === tvPlant)
  const lines = target?.lines || []

  useEffect(() => {
    const sections = MENU.map((item) => document.getElementById(item.id)).filter(Boolean)
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) setActive(visible.target.id)
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] },
    )
    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  function pindah(id) {
    setActive(id)
    setMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return <div className="landing">
    <header className="landing-header">
      <nav className="landing-nav" aria-label="Navigasi utama">
        <button className="landing-brand" onClick={() => pindah('beranda')} aria-label="Ke beranda">
          <img src="/logo-192.png" alt="Garudafood" /><span><b>DMS</b><small>Daily Monitoring</small></span>
        </button>
        <button className="landing-menu-toggle" aria-expanded={menuOpen} aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'} onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <div className={`landing-menu ${menuOpen ? 'open' : ''}`}>
          {MENU.map((item) => <button key={item.id} className={active === item.id ? 'active' : ''} onClick={() => pindah(item.id)}>{item.label}</button>)}
          <button className="landing-tv-link" onClick={() => pindah('tv')}>TV lantai <ArrowRight size={14} /></button>
        </div>
        <Link className="btn btn-primary landing-login" to="/login">Masuk dashboard</Link>
      </nav>
    </header>

    <main>
      <section className="hero landing-section" id="beranda">
        <div><span className="eyebrow">DAILY MONITORING SYSTEM</span>
          <h1>Pantau kasus produksi.<br /><em>Tindak lanjuti lebih cepat.</em></h1>
          <p>Satu dashboard untuk PDCA (Admin) dan Team Leader — dari laporan pilar hingga absensi harian, dengan ruang data yang terpisah untuk setiap plant.</p>
          <div className="hero-actions"><Link className="btn btn-primary btn-lg" to="/login">Masuk dengan password <ArrowRight size={17} /></Link><button className="btn btn-ghost btn-lg" onClick={() => pindah('tv')}><Monitor size={17} /> Tampilkan TV</button></div>
          <div className="hero-proof"><span><LockKeyhole size={15} /> Satu sesi = satu plant</span><span><ShieldCheck size={15} /> Akses terproteksi</span></div>
        </div>
        <div className="hero-flow" aria-label="Alur data DMS">
          <span className="demo-badge">{demo ? 'MODE DUMMY' : 'ALUR DATA TERKENDALI'}</span>
          <div className="hero-flow-node"><FileSpreadsheet size={20} /><span><b>Workbook divisi</b><small>Excel tetap menjadi sumber</small></span></div>
          <i className="hero-flow-line" aria-hidden="true" />
          <div className="hero-flow-node"><ShieldCheck size={20} /><span><b>Validasi server</b><small>Baris keliru masuk karantina</small></span></div>
          <i className="hero-flow-line" aria-hidden="true" />
          <div className="hero-flow-node"><BarChart3 size={20} /><span><b>Dashboard & TV</b><small>Satu sumber, tanpa input ulang</small></span></div>
          <small className="hero-flow-foot">SHE · Quality · Produksi · Delivery · Teknik</small>
        </div>
      </section>

      <section className="landing-section landing-features" id="fitur">
        <div className="landing-section-head"><span className="eyebrow">SATU ALUR KERJA</span><h2>Dari temuan sampai tindak lanjut.</h2><p>Petugas tetap bekerja dari Excel. Dashboard membaca, memvalidasi, dan menampilkan data yang sama.</p></div>
        <div className="feature-grid">
          <article><span><ClipboardCheck size={22} /></span><h3>Absensi cukup konfirmasi</h3><p>Nama karyawan dimuat dari master. Semua hadir secara default; TL hanya mencatat izin, sakit, atau alpa lalu mengonfirmasi sesi.</p></article>
          <article><span><FileSpreadsheet size={22} /></span><h3>Excel tetap jadi sumber</h3><p>File .xlsx pada folder sinkron dibaca otomatis. Waktu sukses, baris baru, perubahan, dan data karantina terlihat jelas.</p></article>
          <article><span><BarChart3 size={22} /></span><h3>KPI dan PICA terpantau</h3><p>Kasus, penyelesaian, keterlambatan, downtime, dan tindak lanjut PICA disajikan per plant tanpa angka rekaan.</p></article>
        </div>
      </section>

      <section className="landing-section workflow" id="cara-kerja">
        <div className="landing-section-head"><span className="eyebrow">CARA KERJA</span><h2>Tanpa input ulang untuk petugas.</h2><p>Jika integrasi bermasalah, jalur cadangan tetap tersedia dengan validasi dan jejak audit.</p></div>
        <div className="workflow-grid">
          <article><b>01</b><h3>Simpan workbook</h3><p>Petugas memperbarui Excel seperti biasa lalu menekan Ctrl+S. Tidak ada perubahan kebiasaan kerja.</p></article>
          <article><b>02</b><h3>Validasi otomatis</h3><p>Pengawas folder menunggu file stabil, memeriksa struktur, lalu memproses baris baru atau berubah.</p></article>
          <article><b>03</b><h3>Dashboard diperbarui</h3><p>Data tampil pada plant yang sesuai. Baris tidak valid masuk karantina, bukan ditebak atau dibuang diam-diam.</p></article>
          <article><b>04</b><h3>Tindak lanjuti</h3><p>PDCA dan TL memantau status, root cause, action plan, PIC, dan tenggat. Upload fallback dipakai hanya saat perlu.</p></article>
        </div>
      </section>

      <section className="landing-section landing-tv" id="tv">
        <div className="tv-access-copy">
          <span className="eyebrow">TAMPILAN TV LANTAI</span>
          <h2>Satu papan untuk area kerja.</h2>
          <p>TV menampilkan ringkasan operasional harian di lantai produksi. Pilih plant dan line yang ingin ditampilkan, lalu masukkan token TV yang dibagikan PDCA/Admin plant.</p>
          <div className="tv-access-points">
            <div><Monitor size={18} /><span><b>Pilih TV sesuai area</b><small>Plant dan line menentukan papan yang dibuka.</small></span></div>
            <div><LockKeyhole size={18} /><span><b>Token diverifikasi server</b><small>Token hanya membuka plant miliknya; tidak ada data yang tampil sebelum verifikasi.</small></span></div>
            <div><ShieldCheck size={18} /><span><b>TV tetap baca-saja</b><small>Papan mengikuti Excel dan koreksi web, tanpa input ulang di layar TV.</small></span></div>
          </div>
        </div>
        <form className="tv-access-card" action="/tv/auth" method="post">
          <div className="tv-access-title"><span><Monitor size={18} /></span><div><b>Tampilkan TV</b><small>Pilih tujuan lalu buka papan.</small></div></div>
          <label htmlFor="tv-plant">Plant</label>
          <div className="tv-select-wrap">
            <select id="tv-plant" name="plant" value={tvPlant} onChange={(e) => { setTvPlant(e.target.value); setTvLine('*') }} required>
              {tvTargets.map((item) => <option key={item.plant} value={item.plant}>{plantLabel(item.plant)}</option>)}
            </select>
          </div>
          <label htmlFor="tv-line">Line</label>
          <div className="tv-select-wrap">
            <select id="tv-line" name="line" value={tvLine} onChange={(e) => setTvLine(e.target.value)}>
              <option value="*">Semua line</option>
              {lines.map((line) => <option key={line} value={line}>{line}</option>)}
            </select>
          </div>
          <label htmlFor="tv-token">Token / password TV</label>
          <input id="tv-token" name="token" type="password" required autoComplete="off" placeholder="Token dari PDCA/Admin plant" />
          <button className="btn btn-primary" type="submit">Buka tampilan TV <ArrowRight size={16} /></button>
          <p className="tv-access-note">Token ini berbeda dari password dashboard. Halaman ini hanya menjelaskan akses; isi papan tidak ditampilkan di landing.</p>
        </form>
      </section>

      <section className="landing-section security-section" id="keamanan">
        <div className="security-copy"><span className="eyebrow">RUANG PLANT TERPISAH</span><h2>Satu sesi, satu plant.</h2><p>PDCA (Admin) dan TL hanya membuka data plant yang dipilih saat login. Tidak ada perbandingan atau rekap lintas plant di dashboard.</p><button className="btn btn-primary" onClick={() => pindah('beranda')}>Kembali ke atas <ArrowRight size={16} /></button></div>
        <div className="security-list">
          <div><LockKeyhole size={19} /><span><b>Akses dikunci di server</b><small>Permintaan ke plant lain ditolak dengan 403, bukan hanya disembunyikan.</small></span></div>
          <div><ShieldCheck size={19} /><span><b>Password dan sesi terlindungi</b><small>Password di-hash, sesi HttpOnly, mutasi memakai token CSRF.</small></span></div>
          <div><ClipboardCheck size={19} /><span><b>Perubahan tercatat</b><small>Login, CRUD, absensi, upload, dan sinkronisasi masuk audit trail.</small></span></div>
        </div>
      </section>

      <section className="landing-cta"><div><span className="eyebrow">SIAP MEMANTAU?</span><h2>Masuk ke ruang plant Anda.</h2><p>Gunakan role, plant, dan password bersama yang dibagikan koordinator.</p></div><Link className="btn btn-primary btn-lg" to="/login">Masuk dashboard <ArrowRight size={17} /></Link></section>
    </main>

    <footer>DMS · Daily Monitoring System · Garudafood <button onClick={() => pindah('tv')}>Buka TV lantai</button><button onClick={() => pindah('beranda')}>Kembali ke atas</button></footer>
  </div>
}

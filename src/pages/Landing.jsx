import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ArrowRight, BarChart3, ClipboardCheck, FileSpreadsheet, LockKeyhole, Menu, ShieldCheck, X } from 'lucide-react'

const MENU = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'fitur', label: 'Fitur' },
  { id: 'cara-kerja', label: 'Cara kerja' },
  { id: 'keamanan', label: 'Keamanan' },
]

export default function Landing() {
  const { demo } = useAuth()
  const [active, setActive] = useState('beranda')
  const [menuOpen, setMenuOpen] = useState(false)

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
          <a className="landing-tv-link" href="/tv">TV Plant <ArrowRight size={14} /></a>
        </div>
        <Link className="btn btn-primary landing-login" to="/login">Masuk dashboard</Link>
      </nav>
    </header>

    <main>
      <section className="hero landing-section" id="beranda">
        <div><span className="eyebrow">DAILY MONITORING SYSTEM</span>
          <h1>Pantau kasus produksi.<br /><em>Tindak lanjuti lebih cepat.</em></h1>
          <p>Satu dashboard untuk Admin, PDCA, dan Team Leader — dari laporan pilar hingga absensi harian, dengan ruang data yang terpisah untuk setiap plant.</p>
          <div className="hero-actions"><Link className="btn btn-primary btn-lg" to="/login">Masuk dengan password <ArrowRight size={17} /></Link><button className="btn btn-ghost btn-lg" onClick={() => pindah('cara-kerja')}>Lihat cara kerja</button></div>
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

      <section className="landing-section security-section" id="keamanan">
        <div className="security-copy"><span className="eyebrow">RUANG PLANT TERPISAH</span><h2>Satu sesi, satu plant.</h2><p>Admin, PDCA, dan TL hanya membuka data plant yang dipilih saat login. Tidak ada perbandingan atau rekap lintas plant di dashboard.</p><button className="btn btn-primary" onClick={() => pindah('beranda')}>Kembali ke atas <ArrowRight size={16} /></button></div>
        <div className="security-list">
          <div><LockKeyhole size={19} /><span><b>Akses dikunci di server</b><small>Permintaan ke plant lain ditolak dengan 403, bukan hanya disembunyikan.</small></span></div>
          <div><ShieldCheck size={19} /><span><b>Password dan sesi terlindungi</b><small>Password di-hash, sesi HttpOnly, mutasi memakai token CSRF.</small></span></div>
          <div><ClipboardCheck size={19} /><span><b>Perubahan tercatat</b><small>Login, CRUD, absensi, upload, dan sinkronisasi masuk audit trail.</small></span></div>
        </div>
      </section>

      <section className="landing-cta"><div><span className="eyebrow">SIAP MEMANTAU?</span><h2>Masuk ke ruang plant Anda.</h2><p>Gunakan role, plant, dan password bersama yang dibagikan koordinator.</p></div><Link className="btn btn-primary btn-lg" to="/login">Masuk dashboard <ArrowRight size={17} /></Link></section>
    </main>

    <footer>DMS · Daily Monitoring System · Garudafood <a href="/tv">Buka TV plant</a><button onClick={() => pindah('beranda')}>Kembali ke atas</button></footer>
  </div>
}

import { Navigate, useParams } from 'react-router-dom'
import KpiGrid from '../components/KpiGrid'
import KasusTable from '../components/KasusTable'
import PicaList from '../components/PicaList'
import EmptyState from '../components/EmptyState'
import { PILARS, PILAR_KEYS, STATUS_HALAMAN } from '../constants'
import { HALAMAN_PILAR, LEGENDA_KPI, PAPAN_PILAR, ST_WARNA } from '../data/tampilanPilar'

/**
 * Halaman pilar — `/pilar/:key`. SATU komponen untuk lima divisi
 * (FRONTEND_STRUCTURE.md §4.7 "Generik"), bukan ShePage/QualityPage/dst.
 *
 * Tab: lima pilar + Absensi, seperti desain acuan. Klik tab = pindah route,
 * jadi status masih bisa dibagikan lewat URL dan tombol Back browser bekerja.
 *
 * Urutan render sesuai brief:
 *   banner (judul rata tengah di latar warna pilar, sheet, status sinkron) → KpiGrid → KasusTable → PicaList
 * Bila status ≠ 'tersinkron' → EmptyState (Status Berkas Jujur).
 *
 * FASE TAMPILAN: data dari `data/tampilanPilar.js` (beku dari /api/state).
 * Saat integrasi, ganti satu baris: `HALAMAN_PILAR[key]` → cari di `state.halaman`.
 */
export default function Pillar() {
  const { key } = useParams()

  // Kunci tak dikenal → kembali ke landing, BUKAN /dashboard (A-02).
  if (!PILAR_KEYS.includes(key)) {
    return <Navigate to="/" replace />
  }

  const pilar = PILARS.find((p) => p.key === key)
  const halaman = HALAMAN_PILAR[key]
  const tersinkron = halaman.status === 'tersinkron'
  const statusHalaman = STATUS_HALAMAN[halaman.status] ?? { label: halaman.status, kelas: 'warn' }

  // Pilar di kiri-kanan tab, untuk navigasi prev/next.
  const i = PILAR_KEYS.indexOf(key)
  const sebelum = PILARS[(i - 1 + PILARS.length) % PILARS.length]
  const sesudah = PILARS[(i + 1) % PILARS.length]

  return (
    <div className="pl">
      {/* ── Kepala: brand + tanggal + pengawas ── */}
      <header className="pl-head">
        <div className="pl-brand">
          <img src="/logo-192.png" alt="" width="30" height="30" />
          <span>
            <b>DMS · {PAPAN_PILAR.plant}</b>
            <small>
              {PAPAN_PILAR.line} · {PAPAN_PILAR.tanggal}
            </small>
          </span>
        </div>

        <div className="pl-head-meta">
          <span className="pl-meta-chip">
            Shift {PAPAN_PILAR.shift} · {PAPAN_PILAR.pengawas}
          </span>
          <a className="pl-kembali" href="#/">
            ← Beranda TV
          </a>
        </div>
      </header>

      {/* ── Tab lima pilar ── */}
      <nav className="pl-tabs" aria-label="Pilih pilar">
        {PILARS.map((p) => (
          <a
            key={p.key}
            href={`#/pilar/${p.key}`}
            className={`pl-tab${p.key === key ? ' aktif' : ''}`}
            style={
              p.key === key
                ? { background: p.warna, color: p.teksGelap ? '#2B2B28' : '#fff', borderColor: p.warna }
                : undefined
            }
            aria-current={p.key === key ? 'page' : undefined}
          >
            <i style={{ background: p.teksGelap ? '#2B2B28' : p.warna }} aria-hidden="true" />
            {p.short}
          </a>
        ))}

        <a className="pl-tab pl-tab-absen" href="#/absensi">
          Absensi
        </a>
      </nav>

      {/* ── Banner pilar: heading rata tengah, latar warna pilar ── */}
      <section
        className={`pl-banner${pilar.teksGelap ? ' gelap' : ''}`}
        style={{ background: pilar.warna }}
        aria-label={halaman.judul ?? halaman.nama}
      >
        <h1>{halaman.judul ?? halaman.nama}</h1>
        {halaman.deskripsi && <p className="pl-banner-desc">{halaman.deskripsi}</p>}
        <div className="pl-banner-meta">
          {halaman.sheet && (
            <span className="pl-banner-chip">
              berkas <code>{halaman.sheet}</code>
            </span>
          )}
          <span className="pl-banner-chip">{statusHalaman.label}</span>
          {tersinkron && halaman.sinkronTerakhir && (
            <span className="pl-banner-chip">sinkron terakhir {halaman.sinkronTerakhir}</span>
          )}
        </div>
      </section>

      {/* ── Isi ── */}
      {tersinkron ? (
        <>
          <KpiGrid kpi={halaman.kpi} warna={pilar.warna} />

          {/* Legenda warna sel KPI (§1.8) */}
          <ul className="legend pl-legend">
            {LEGENDA_KPI.map((l) => (
              <li key={l.st}>
                <i style={{ background: ST_WARNA[l.st] }} aria-hidden="true" />
                {l.label}
              </li>
            ))}
            <li className="pl-legend-now">kolom gelap = periode tampil (Harian)</li>
          </ul>

          <KasusTable kolom={halaman.kolom} baris={halaman.baris} sheet={halaman.sheet} />
          <PicaList baris={halaman.baris} kolom={halaman.kolom} />
        </>
      ) : (
        <EmptyState
          kelas={statusHalaman.kelas}
          label={statusHalaman.label}
          judul={`${halaman.nama} belum bisa ditampilkan`}
          pesan={halaman.pesan}
          jamAcuan={halaman.sinkronTerakhir ? `Sinkron terakhir ${halaman.sinkronTerakhir}` : undefined}
          berkas={halaman.berkas}
          aksi={
            <a className="pl-kembali" href="#/">
              ← Kembali ke Beranda TV
            </a>
          }
        />
      )}

      {/* ── Navigasi pilar ── */}
      <nav className="pl-nav" aria-label="Navigasi pilar">
        <a className="pl-nav-btn" href={`#/pilar/${sebelum.key}`}>
          ← {sebelum.nama}
        </a>
        <a className="pl-nav-btn pl-nav-semua" href="#/">
          Semua Pilar
        </a>
        <a className="pl-nav-btn" href={`#/pilar/${sesudah.key}`}>
          {sesudah.nama} →
        </a>
      </nav>

      <footer className="pl-foot">
        Angka baca-saja dari Excel · sumber: berkas divisi · tidak ada isian di halaman ini
      </footer>
    </div>
  )
}

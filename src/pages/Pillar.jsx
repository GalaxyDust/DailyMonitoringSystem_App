import { Navigate, useParams } from 'react-router-dom'
import KpiGrid from '../components/KpiGrid'
import KasusTable from '../components/KasusTable'
import PicaList from '../components/PicaList'
import StatusPill from '../components/StatusPill'
import EmptyState from '../components/EmptyState'
import { PILARS, PILAR_KEYS, STATUS_HALAMAN, LEGENDA_KPI, ST_WARNA } from '../constants'
import { usePlant } from '../hooks/usePlant'
import useDmsState from '../hooks/useDmsState'
import { jamDataExcel, jamLengkap, tanggalPendek, waktuSingkat } from '../format'
import useNow from '../hooks/useNow'

/**
 * Halaman pilar — `/pilar/:key`. SATU komponen untuk lima divisi
 * (FRONTEND_STRUCTURE.md §4.7 "Generik"), bukan ShePage/QualityPage/dst.
 *
 * Tab: lima pilar + Absensi, seperti desain acuan. Klik tab = pindah route,
 * jadi status masih bisa dibagikan lewat URL dan tombol Back browser bekerja.
 *
 * Urutan render sesuai brief:
 *   hero (nama, sheet, status sinkron) → KpiGrid → KasusTable → PicaList
 * Bila status ≠ 'tersinkron' → EmptyState (Status Berkas Jujur).
 *
 * Data LIVE dari `GET /api/state` (polling 15 dtk):
 * `state.halaman.find(h => h.key === key)` — bentuknya sesuai kontrak.
 */
export default function Pillar() {
  const { key } = useParams()
  const { plant } = usePlant()
  const { state, online } = useDmsState({ plant, line: '*', demo: true })
  const now = useNow()

  // Kunci tak dikenal → kembali ke landing, BUKAN /dashboard (A-02).
  if (!PILAR_KEYS.includes(key)) {
    return <Navigate to="/" replace />
  }

  const pilar = PILARS.find((p) => p.key === key)
  const jamData = jamDataExcel(state)
  const halaman =
    (state.halaman ?? []).find((h) => h.key === key) ??
    {
      key,
      nama: pilar.nama,
      warna: pilar.warna,
      status: 'belum_diisi',
      pesan: 'Data divisi belum tersedia di respons server.',
      terdaftar: false,
      sinkron_terakhir: '',
      jumlah: 0,
      kpi: [],
      kolom: [],
      baris: [],
      berkas: [],
    }
  const tersinkron = halaman.status === 'tersinkron'
  const statusHalaman = STATUS_HALAMAN[halaman.status] ?? { label: halaman.status, kelas: 'warn' }
  const sinkronTeks = halaman.sinkron_terakhir ? waktuSingkat(halaman.sinkron_terakhir) : ''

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
            <b>DMS · {String(state.plant ?? plant).toUpperCase()}</b>
            <small>
              {state.label_line ?? 'Semua line'} · {tanggalPendek(state.tanggal)}
            </small>
          </span>
        </div>

        <div className="pl-head-meta">
          <span className="pl-meta-chip">
            Shift {state.sesi?.shift ?? '1'} · data {jamData} · {jamLengkap(now)}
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

      {!online && (
        <p className="pita off" role="status">
          <b>MODE CONTOH</b> — server tidak terjangkau; isi memakai contoh statis.
        </p>
      )}
      {online && state.demo && (
        <p className="pita demo" role="status">
          <b>MODE DEMO</b> — tanggal data {tanggalPendek(state.tanggal)} (terpadat), bukan hari ini.
        </p>
      )}

      {/* ── Hero pilar ── */}
      <section className="pl-hero" style={{ '--warna': pilar.warna }}>
        <div className="pl-hero-utama">
          <h1>{halaman.nama}</h1>
          <p>{halaman.deskripsi}</p>
        </div>

        <div className="pl-hero-kanan">
          <span className="pl-sheet">
            berkas <code>{halaman.berkas?.[0]?.sheet ?? halaman.sheet ?? 'belum didaftarkan'}</code>
          </span>
          <StatusPill status={halaman.status} />
          {tersinkron && sinkronTeks && (
            <span className="pl-sinkron">sinkron terakhir {sinkronTeks}</span>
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
          jamAcuan={sinkronTeks ? `Sinkron terakhir ${sinkronTeks}` : undefined}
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

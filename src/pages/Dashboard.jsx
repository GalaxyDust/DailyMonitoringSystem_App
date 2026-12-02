import { PILARS, PLANTS } from '../constants'
import { useRole } from '../hooks/useRole'
import { usePlant } from '../hooks/usePlant'
import useDmsState from '../hooks/useDmsState'
import { postSync } from '../api/client'
import { jamDataExcel, tanggalPanjang, tanggalPendek } from '../format'
import Toast from '../components/Toast'
import useNow from '../hooks/useNow'
import { jamLengkap } from '../format'
import { useState } from 'react'

/**
 * Dashboard ringkasan — `/dashboard`. Hanya PDCA & TL (A-02).
 * Rute dibungkus <RequireRole allow={['pdca','tl']}> di App.jsx.
 *
 * Data LIVE dari `GET /api/state?plant=<plant>` (polling 15 dtk) — kumpulan
 * angka diturunkan dari `ringkasan[]` (API_CONTRACT §3.2.6):
 *   Total Kasus = Σ jumlah (hanya berkas `tersinkron`)
 *   Open        = Σ open        ('—' dilewati)
 *   Completion  = rata-rata completion × 100 ('—' dilewati)
 *   Lewat       = Σ lewat       ('—' dilewati)
 *
 * Delta/tren tidak dikirim API — tidak ditampilkan (jangan mengarang).
 * Delivery & Teknik tampil "menunggu berkas" — bukan nol (Status Berkas Jujur).
 * TL: plant switch terkunci; PDCA: bebas (Tahap C: enforcement server).
 */

const LABEL_SINGKAT = { she: 'SHE', quality: 'QC', produksi: 'Prod', delivery: 'Del', teknik: 'Tek' }

/* Ikon SVG satu warna (stroke currentColor) — bukan glif/emoji */
const IKON = {
  total: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3v18h18" />
      <path d="M7 14l4-4 4 4 5-6" />
    </svg>
  ),
  open: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  completion: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5.5" />
    </svg>
  ),
  lewat: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3L2 20h20L12 3z" />
      <path d="M12 10v4" />
      <path d="M12 17.5h.01" />
    </svg>
  ),
}

const num = (v) => {
  const n = Number.parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
const namaSingkat = (nama) => String(nama ?? '').split(' / ')[0]

export default function Dashboard() {
  const { role } = useRole()
  const { plant, setPlant } = usePlant()
  const { state, online, refresh } = useDmsState({ plant, line: '*', demo: true })
  const now = useNow()
  const [syncing, setSyncing] = useState(false)
  const [toast, setToast] = useState(null)
  const kunciPlant = role === 'tl'
  const bolehSync = role === 'pdca' || role === 'tl'

  /** Paksa sinkron dari Excel (padanan tombol "S" di TV) — hasil dilaporkan apa adanya. */
  async function sinkron() {
    if (syncing) return
    setSyncing(true)
    try {
      const r = await postSync({})
      const hasil = r?.hasil ?? []
      const gagal = hasil.filter((x) => x && x.ok === false)
      setToast({
        nada: gagal.length ? 'bad' : 'ok',
        pesan: gagal.length
          ? `Sinkron selesai — ${hasil.length - gagal.length} sumber ok, ${gagal.length} gagal (lihat panel /admin).`
          : `Sinkron selesai — ${hasil.length} sumber tersinkron.`,
      })
      refresh()
    } catch (e) {
      setToast({ nada: 'bad', pesan: `Sinkron gagal: ${e.message}` })
    } finally {
      setSyncing(false)
    }
  }

  const ring = state.ringkasan ?? []
  const tersinkron = ring.filter((r) => r.status === 'tersinkron')
  const jamData = jamDataExcel(state)
  const plantAktif = PLANTS.find((p) => p.kode === plant)
  const judulPlant = `${plantAktif?.panjang ?? plant} · Line 9`

  const total = tersinkron.reduce((a, r) => a + (Number.parseInt(r.jumlah) || 0), 0)
  const open = tersinkron.reduce((a, r) => a + (num(r.open) ?? 0), 0)
  const lewat = tersinkron.reduce((a, r) => a + (num(r.lewat) ?? 0), 0)
  const comps = tersinkron.map((r) => num(r.completion)).filter((n) => n !== null)
  const completion = comps.length ? Math.round((comps.reduce((a, b) => a + b, 0) / comps.length) * 100) : null

  const subKasus = tersinkron.map((r) => `${namaSingkat(r.nama)} ${r.jumlah}`).join(' · ') || 'belum ada data'
  const subOpen = tersinkron.map((r) => `${namaSingkat(r.nama)} ${r.open}`).join(' · ') || '—'
  const subCompletion = tersinkron
    .map((r) => {
      const n = num(r.completion)
      return `${namaSingkat(r.nama)} ${n === null ? '—' : Math.round(n * 100)}`
    })
    .join(' · ')
  const subLewat = tersinkron.map((r) => `${namaSingkat(r.nama)} ${r.lewat}`).join(' · ') || '—'

  const KPI_AGREGAT = [
    { key: 'total', label: 'Total Kasus Hari Ini', nilai: String(total), satuan: '', sub: subKasus, nada: 'teal', ikon: 'total' },
    { key: 'open', label: 'Open', nilai: String(open), satuan: '', sub: subOpen, nada: 'gold', ikon: 'open' },
    {
      key: 'completion',
      label: 'Completion Rata-rata',
      nilai: completion === null ? '—' : String(completion),
      satuan: completion === null ? '' : '%',
      sub: subCompletion,
      nada: 'navy',
      ikon: 'completion',
    },
    { key: 'lewat', label: 'Lewat Tenggat', nilai: String(lewat), satuan: '', sub: subLewat, nada: 'merah', ikon: 'lewat' },
  ]

  const KARTU_PILAR = ring.map((r) => {
    const pilar = PILARS.find((p) => p.key === r.key)
    const n = num(r.completion)
    return {
      ...r,
      teksGelap: pilar?.teksGelap ?? false,
      persen: n === null ? 0 : Math.round(n * 100),
    }
  })

  const MAKS_BATANG = Math.max(...ring.map((r) => Number.parseInt(r.jumlah) || 0), 1)
  const BATANG = ring.map((r) => ({
    key: r.key,
    label: LABEL_SINGKAT[r.key] ?? r.key,
    nilai: Number.parseInt(r.jumlah) || 0,
    warna: r.warna,
    kosong: r.status !== 'tersinkron',
  }))

  return (
    <div className="db">
      {/* ── Sidebar ── */}
      <aside className="db-side" aria-label="Navigasi">
        <a className="db-brand" href="#/">
          <img src="/logo-192.png" alt="" width="34" height="34" />
          <span>
            <b>DMS</b>
            <small>Daily Monitoring System</small>
          </span>
        </a>

        <p className="db-nav-judul">Papan</p>
        <a className="db-nav aktif" href="#/dashboard" aria-current="page">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11" />
          </svg>
          Dashboard
        </a>
        <a className="db-nav" href="#/">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="2" y="5" width="20" height="14" rx="1" /><path d="M8 5v14M12 12h6" />
          </svg>
          Beranda TV
        </a>

        <p className="db-nav-judul">Pilar</p>
        {PILARS.map((p) => (
          <a className="db-nav" href={`#/pilar/${p.key}`} key={p.key}>
            <i className="db-titik" style={{ background: p.warna }} aria-hidden="true" />
            {p.short}
          </a>
        ))}

        <a className="db-nav" href="#/absensi">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3.2 2.9-4.8 5.5-4.8s4.9 1.6 5.5 4.8" /><path d="M14.5 8.5l2 2 3.5-4" />
          </svg>
          Absensi
        </a>

        <div className="db-side-kaki">
          <b>{judulPlant.toUpperCase()}</b>
          <span>{tanggalPanjang(state.tanggal)}</span>
        </div>
      </aside>

      {/* ── Isi ── */}
      <div className="db-isi">
        {/* Pita kejujuran: hanya saat memang bukan data live hari ini */}
        {!online && (
          <p className="pita off" role="status">
            <b>MODE CONTOH</b> — server tidak terjangkau; angka memakai contoh statis.
          </p>
        )}
        {online && state.demo && (
          <p className="pita demo" role="status">
            <b>MODE DEMO</b> — tanggal data {tanggalPendek(state.tanggal)} (terpadat),
            bukan hari ini.
          </p>
        )}

        <header className="db-head">
          <div className="db-head-judul">
            <h1>Dashboard</h1>
            <p>
              {judulPlant} · Shift {state.sesi?.shift ?? '1'} · {tanggalPanjang(state.tanggal)}
            </p>
          </div>

          <div className="db-head-kanan">
            <span className="db-live">
              <span className="db-live-dot" aria-hidden="true" />
              {online ? `TERHUBUNG · data ${jamData}` : 'MODE CONTOH'}
            </span>
            <span className="db-jam">{jamLengkap(now)}</span>
            <span className="role-badge">{String(role).toUpperCase()}</span>
          </div>
        </header>

        {/* Toolbar: plant picker — A-02: TL terkunci */}
        <div className="db-toolbar">
          <div
            className="plantpick"
            aria-label="Pilih plant"
            title={kunciPlant ? 'TL hanya melihat plant-nya' : undefined}
          >
            {PLANTS.map((p) => (
              <button
                key={p.kode}
                type="button"
                className={p.kode === plant ? 'on' : ''}
                disabled={kunciPlant}
                aria-pressed={p.kode === plant}
                onClick={() => setPlant(p.kode)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <span className="db-plant-aktif">
            {plantAktif?.panjang ?? plant}
            {kunciPlant && ' · terkunci'}
          </span>

          {bolehSync && (
            <button
              type="button"
              className="db-sync"
              onClick={sinkron}
              disabled={syncing}
              title="Paksa sinkron semua sumber Excel sekarang"
            >
              {syncing ? 'Menyinkron…' : '↻ Sinkron sekarang'}
            </button>
          )}

          <span className="db-a02">A-02 · KHUSUS PDCA &amp; TL</span>
        </div>

        {/* Strip 4 KPI agregat */}
        <section className="kpis" aria-label="KPI agregat">
          {KPI_AGREGAT.map((k) => (
            <article className={`kpi kpi-${k.nada}`} key={k.key}>
              <div className="kpi-atas">
                <p className="kpi-lbl">{k.label}</p>
                <span className="kpi-ikon" aria-hidden="true">
                  {IKON[k.ikon]}
                </span>
              </div>
              <p className="kpi-val">
                {k.nilai}
                {k.satuan && <small>{k.satuan}</small>}
              </p>
              <p className="kpi-sub">{k.sub}</p>
            </article>
          ))}
        </section>

        {/* Grid: kartu pilar + bar chart */}
        <div className="dash-grid">
          <section className="cards" aria-label="Ringkasan per pilar">
            {KARTU_PILAR.map((p) => {
              const ok = p.status === 'tersinkron'
              const persen = ok ? p.persen : 0

              return (
                <article className="dcard" key={p.key}>
                  <div className="dcard-atas">
                    <span className="dcard-nama">
                      <i style={{ background: p.warna }} aria-hidden="true" />
                      {p.nama}
                    </span>
                    <span className={`pill-sm ${ok ? 'ok' : 'warn'}`}>
                      {ok ? 'TERSINKRON' : 'MENUNGGU BERKAS'}
                    </span>
                  </div>

                  <p className="dcard-num">
                    {ok ? p.jumlah : '—'} <small>KASUS</small>
                  </p>

                  {ok ? (
                    <>
                      <div className="progress" role="img" aria-label={`PICA completion ${persen}%`}>
                        <div style={{ width: `${persen}%` }} />
                      </div>
                      <p className="prog-lbl">
                        <span>PICA completion</span>
                        <b>{persen}%</b>
                      </p>
                      <dl className="kv">
                        <div>
                          <dt>Open</dt>
                          <dd>{p.open}</dd>
                        </div>
                        <div>
                          <dt>Completion</dt>
                          <dd>{persen}%</dd>
                        </div>
                        <div>
                          <dt>Lewat</dt>
                          <dd>{p.lewat}</dd>
                        </div>
                      </dl>
                    </>
                  ) : (
                    <p className="dcard-kosong">
                      {p.pesan || 'Berkas Excel divisi ini belum didaftarkan.'} Halaman tetap tampil — bukan nol karangan.
                    </p>
                  )}
                </article>
              )
            })}
          </section>

          <section className="db-chart card" aria-label="Beban kasus antar pilar">
            <div className="db-chart-head">
              <h2>Beban kasus antar pilar</h2>
              <p>
                tanggal data {tanggalPendek(state.tanggal)} · angka baca-saja dari Excel
              </p>
            </div>

            <div className="db-bars" role="img" aria-label="Beban kasus per pilar">
              {BATANG.map((b) => (
                <div className="db-bar" key={b.key}>
                  <span className="db-bar-lbl">{b.label}</span>
                  <div className="db-bar-rel">
                    <div
                      className={`db-bar-isi${b.kosong ? ' kosong' : ''}`}
                      style={{
                        width: b.kosong ? undefined : `${Math.max((b.nilai / MAKS_BATANG) * 100, 2)}%`,
                        background: b.kosong ? undefined : b.warna,
                      }}
                    />
                  </div>
                  <span className="db-bar-val">{b.kosong ? '—' : b.nilai}</span>
                </div>
              ))}
            </div>

            <p className="db-chart-kaki">
              Delivery &amp; Teknik belum punya berkas — ditandai “—”, bukan nol.
            </p>
          </section>
        </div>

        {/* Catatan jujur — cara baca & batas akses */}
        <aside className="db-catatan card" aria-label="Cara baca dashboard">
          <b>Cara baca</b>
          <ul>
            <li><b>Total · Open · Lewat</b> = jumlah antar divisi yang <i>tersinkron</i> saja.</li>
            <li><b>Completion</b> = rata-rata PICA completion rate divisi tersinkron (“—” dilewati).</li>
            <li>Delivery &amp; Teknik <b>“—” ≠ 0 kasus</b> — berkas Excel divisi belum terdaftar (Status Berkas Jujur).</li>
            <li>Angka basi selalu bercap jam sinkron terakhir — bukan angka "sekarang".</li>
            <li><b>Akses A-02:</b> PDCA semua plant · TL plant sendiri (terkunci) · TV tanpa akses halaman ini.</li>
          </ul>
        </aside>
      </div>

      <Toast
        pesan={toast?.pesan ?? null}
        nada={toast?.nada ?? 'ok'}
        onTutup={() => setToast(null)}
      />
    </div>
  )
}

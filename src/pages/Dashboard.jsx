import { useRole } from '../hooks/useRole'
import { usePlant } from '../hooks/usePlant'
import { PILARS, PLANTS } from '../constants'
import { GRAFIK, KARTU_PILAR, KPI_AGREGAT, PAPAN } from '../data/tampilanDashboard'

/**
 * Dashboard ringkasan — `/dashboard`. Hanya PDCA & TL (A-02).
 * Rute dibungkus <RequireRole allow={['pdca','tl']}> di App.jsx.
 *
 * Tata letak mengikuti desain acuan (dashboard admin terang):
 * sidebar · toolbar plant · strip 4 KPI · grid kartu · bar chart.
 *
 * Penyesuaian agar sesuai brief:
 * - Warna: bukan ungu/cyan/oranye. Strip KPI memakai token §9.1
 *   (navy→teal, teal, gold, merah) — bukan palet luar.
 * - Bar chart: tiap batang berwarna pilar dari dms_core.DIVISI (§9.3),
 *   bukan satu warna seragam.
 * - Isi: metrik DMS (kasus · open · completion · lewat), bukan revenue.
 * - Tanpa search bar / profil login / toggle tema — tidak ada di brief.
 * - TL: plant switch terkunci; PDCA: bebas.
 *
 * Fase ini tampilan statis: belum ada fetch. Sumber angka di
 * src/data/tampilanDashboard.js.
 */
export default function Dashboard() {
  const { role } = useRole()
  const { plant, setPlant } = usePlant()
  const kunciPlant = role === 'tl'

  // Label & tanggal mengikuti plant aktif, bukan teks statis.
  // Catatan: tanggal tetap contoh — tiap plant punya tanggal data berbeda
  // di backend (EP 2024-02-12, NP 2024-06-04, Dairy 2026-11-30).
  const plantAktif = PLANTS.find((p) => p.kode === plant)
  const judulPlant = `${plantAktif?.panjang ?? plant} · Line 9`

  // Skala bar chart: batang tertinggi = 100% tinggi area.
  const maks = Math.max(...GRAFIK.batang.map((b) => b.nilai), 1)

  return (
    <div className="db">
      {/* ── Sidebar ── */}
      <aside className="db-side" aria-label="Navigasi">
        <a className="db-brand" href="#/">
          <img src="/logo-192.png" alt="" width="34" height="34" />
          <span>
            <b>{PAPAN.brand}</b>
            <small>{PAPAN.brandSub}</small>
          </span>
        </a>

        <p className="db-nav-judul">Papan</p>
        <a className="db-nav aktif" href="#/dashboard" aria-current="page">
          <span aria-hidden="true">▦</span> Dashboard
        </a>
        <a className="db-nav" href="#/">
          <span aria-hidden="true">▤</span> Beranda TV
        </a>

        <p className="db-nav-judul">Pilar</p>
        {PILARS.map((p) => (
          <a className="db-nav" href={`#/pilar/${p.key}`} key={p.key}>
            <i className="db-titik" style={{ background: p.warna }} aria-hidden="true" />
            {p.short}
          </a>
        ))}

        <a className="db-nav" href="#/absensi">
          <span aria-hidden="true">◉</span> Absensi
        </a>

        <div className="db-side-kaki">
          <b>{judulPlant.toUpperCase()}</b>
          <span>{PAPAN.tanggal}</span>
        </div>
      </aside>

      {/* ── Isi ── */}
      <div className="db-isi">
        <header className="db-head">
          <div className="db-head-judul">
            <h1>{PAPAN.judul}</h1>
            <p>
              {judulPlant} · Shift 1 · {PAPAN.tanggal}
            </p>
          </div>

          <div className="db-head-kanan">
            <span className="db-live">
              <span className="db-live-dot" aria-hidden="true" />
              TERHUBUNG · Excel {PAPAN.excel}
            </span>
            <span className="db-jam">{PAPAN.jam}</span>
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
            {PLANTS.find((p) => p.kode === plant)?.panjang ?? plant}
            {kunciPlant && ' · terkunci'}
          </span>

          <span className="db-a02">A-02 · KHUSUS PDCA &amp; TL</span>
        </div>

        {/* Strip 4 KPI agregat */}
        <section className="kpis" aria-label="KPI agregat">
          {KPI_AGREGAT.map((k) => (
            <article className={`kpi kpi-${k.nada}`} key={k.key}>
              <div className="kpi-atas">
                <p className="kpi-lbl">{k.label}</p>
                <span className="kpi-ikon" aria-hidden="true">
                  {k.ikon}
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
              const persen = ok ? Math.round(Number(String(p.completion).replace(',', '.')) * 100) : 0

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
                      Berkas Excel divisi ini belum didaftarkan. Halaman tetap tampil —
                      bukan nol karangan.
                    </p>
                  )}
                </article>
              )
            })}
          </section>

          <section className="db-chart card" aria-label={GRAFIK.judul}>
            <div className="db-chart-head">
              <h2>{GRAFIK.judul}</h2>
              <p>{GRAFIK.catatan}</p>
            </div>

            <div className="db-bars">
              {GRAFIK.batang.map((b) => (
                <div className="db-bar" key={b.key}>
                  <span className="db-bar-val">{b.kosong ? '—' : b.nilai}</span>
                  <div className="db-bar-rel">
                    <div
                      className={`db-bar-isi${b.kosong ? ' kosong' : ''}`}
                      style={{
                        height: `${Math.max((b.nilai / maks) * 100, 2)}%`,
                        background: b.kosong ? undefined : b.warna,
                      }}
                    />
                  </div>
                  <span className="db-bar-lbl">{b.label}</span>
                </div>
              ))}
            </div>

            <p className="db-chart-kaki">
              Delivery &amp; Teknik belum punya berkas — ditandai “—”, bukan nol.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}

import { Link } from 'react-router-dom'
import { CalendarDays, Table2 } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import { PILARS } from '../../constants'
import KpiGrid from '../../components/KpiGrid'
import FilterBar from '../../components/dashboard/FilterBar'
import { INDEKS_HARIAN, LEGENDA_KPI, ST_JUDUL, ST_WARNA } from '../../data/tampilanPilar'
import {
  Card, DemoBanner, EmptyState, ErrorState, formatDate, Loading, PageHeader,
  StaleNote, StatusBadge,
} from '../../components/dashboard/ui'

// KPI harian mengikuti format papan EP; periode tanpa realisasi tetap "—".
export default function Kpi() {
  const { plant, line, tanggal, shift, demo } = useDashboard()
  const { data, loading, refreshing, error, reload } = useAsync(
    () => api.kpi({ plant, line, tanggal, shift }),
    [plant, line, tanggal, shift],
  )

  const ruang = line && line !== '*' ? `${line} · Plant ${plant}` : `Plant ${plant} · semua line`
  const headerKpi = (
    <PageHeader
      eyebrow="MONITORING · KPI HARIAN"
      title="KPI Harian"
      description={`${ruang} · ${formatDate(tanggal)} · target vs realisasi`}
    />
  )
  const filterKpi = (
    <FilterBar onRefresh={reload} loading={loading || refreshing} showShift={false} />
  )

  if (loading && !data) {
    return (
      <>
        {headerKpi}
        {filterKpi}
        {demo && <DemoBanner />}
        <Loading />
      </>
    )
  }
  if (error && !data) {
    return (
      <>
        {headerKpi}
        {filterKpi}
        {demo && <DemoBanner />}
        <ErrorState message={error} onRetry={reload} />
      </>
    )
  }

  const pilarList = data.pilar || []
  const hrefKasus = (key) => `/dashboard/kasus?divisi=${key}`
    + `${line !== '*' ? `&line=${encodeURIComponent(line)}` : ''}`
    + `&tanggal=${encodeURIComponent(tanggal)}`
    + `${shift && shift !== '*' ? `&shift=${encodeURIComponent(shift)}` : ''}`

  return <>
    {headerKpi}
    {filterKpi}
    {demo && <DemoBanner />}
    {error && (
      <StaleNote label="KPI" error={error} onRetry={reload} />
    )}

    <div className="ds-scope-banner">
      <Table2 size={16} />
      <span>
        <b>Target vs realisasi</b> · kolom <b>S1, S2, S3, Harian, Minggu, Bulan</b>{' '}
        seperti contoh papan EP. Nilai berasal dari kasus pada plant/line ini.
        Baris proses: kolom <b>Harian</b> adalah snapshot terakhir dari workbook.
      </span>
    </div>

    <ul className="legend ds-kpi-legend ds-kpi-legend-top">
      {LEGENDA_KPI.map((item) => (
        <li key={item.st}>
          <i style={{ background: ST_WARNA[item.st] }} aria-hidden="true" />
          {item.label}
        </li>
      ))}
      <li><CalendarDays size={13} /> periode mengikuti tanggal filter</li>
    </ul>

    {!pilarList.length ? (
      <Card><EmptyState title="Belum ada KPI" message="Tidak ada data pilar pada ruang dan tanggal ini." /></Card>
    ) : (
      <>
        <nav className="ds-kpi-strip" aria-label="Ringkasan KPI per pilar">
          {pilarList.map((pilar) => {
            const pica = (pilar.kpi || []).find((r) => r.item.includes('PICA'))
            const sel = pica?.vals?.[INDEKS_HARIAN] || { v: '—', st: 3 }
            return (
              <a
                key={pilar.key}
                href={`#kpi-${pilar.key}`}
                className="ds-kpi-chip"
                style={{ '--chip-warna': pilar.warna }}
              >
                <span className="ds-kpi-chip-nama">
                  <i style={{ background: pilar.warna }} aria-hidden="true" />
                  {PILARS.find((p) => p.key === pilar.key)?.short || pilar.nama}
                </span>
                <b>{sel.v}</b>
                <small>{pilar.jumlah ?? 0} kasus hari ini</small>
                <span className="ds-kpi-chip-st" style={{ background: ST_WARNA[sel.st] }}>{ST_JUDUL[sel.st]}</span>
              </a>
            )
          })}
        </nav>

        {pilarList.map((pilar) => (
          <section className="ds-kpi-pilar" id={`kpi-${pilar.key}`} key={pilar.key}>
            <div className="ds-kpi-pilar-head">
              <div>
                <i style={{ background: pilar.warna }} aria-hidden="true" />
                <h2>{pilar.nama}</h2>
                <StatusBadge status={pilar.status} />
              </div>
              <Link className="ds-link" to={hrefKasus(pilar.key)}>
                Lihat kasus
              </Link>
            </div>
            <KpiGrid kpi={pilar.kpi} warna={pilar.warna} />
          </section>
        ))}
      </>
    )}
  </>
}

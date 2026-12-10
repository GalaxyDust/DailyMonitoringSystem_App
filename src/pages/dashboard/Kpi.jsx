import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Info, Table2 } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import KpiGrid from '../../components/KpiGrid'
import FilterBar from '../../components/dashboard/FilterBar'
import { LEGENDA_KPI, ST_WARNA } from '../../data/tampilanPilar'
import {
  Card, DemoBanner, EmptyState, ErrorState, formatDate, Loading, PageHeader,
  StatusBadge,
} from '../../components/dashboard/ui'

/**
 * KPI harian — format papan DMS EP yang dipakai pada EP_3Nov:
 * Target · S1 · S2 · S3 · Harian · Minggu · Bulan.
 *
 * Angka diturunkan dari log kasus terfilter, bukan angka karangan. Target KPI
 * proses (OEE/yield/defect/man power) dibaca dari blok KPI workbook; realisasi
 * periode yang tidak ada tetap "—".
 */
export default function Kpi() {
  const { plant, line, tanggal, shift, demo, setDemo } = useDashboard()
  const { data, loading, error, reload } = useAsync(
    () => api.kpi({ plant, line, tanggal, shift }),
    [plant, line, tanggal, shift],
  )

  useEffect(() => { if (data?.demo != null) setDemo(data.demo) }, [data, setDemo])

  if (loading && !data) return <Loading />
  if (error && !data) return <ErrorState message={error} onRetry={reload} />

  const ruang = line && line !== '*' ? `${line} · Plant ${plant}` : `Plant ${plant} · semua line`

  return <>
    <PageHeader
      eyebrow="MONITORING · KPI HARIAN"
      title="KPI Harian"
      description={`${ruang} · ${formatDate(tanggal)} · format papan DMS EP`}
      actions={<ButtonRefresh loading={loading} onClick={reload} />}
    />
    <FilterBar onRefresh={reload} loading={loading} showShift={false} />
    {demo && <DemoBanner />}

    <div className="ds-scope-banner">
      <Table2 size={16} />
      <span>
        <b>Target vs realisasi</b> · kolom <b>S1, S2, S3, Harian, Minggu, Bulan</b>{' '}
        seperti contoh papan EP. Nilai berasal dari kasus pada plant/line ini.
      </span>
    </div>

    <Card className="ds-kpi-note">
      <Info size={17} />
      <p>
        <b>Cara membaca:</b> biru sesuai target, merah di bawah target/lewat batas,
        abu-abu belum ada data. Baris PICA dihitung dari log kasus Excel/manual.
        Target proses (yield, OEE, man power) dibaca dari blok KPI workbook.
        Kolom periode yang tidak tersedia tetap “—”, jadi tidak ada angka proses
        karangan.
      </p>
    </Card>

    {!data.pilar.length ? (
      <Card><EmptyState title="Belum ada KPI" message="Tidak ada data pilar pada ruang dan tanggal ini." /></Card>
    ) : data.pilar.map((pilar) => (
      <section className="ds-kpi-pilar" key={pilar.key}>
        <div className="ds-kpi-pilar-head">
          <div>
            <i style={{ background: pilar.warna }} aria-hidden="true" />
            <h2>{pilar.nama}</h2>
            <StatusBadge status={pilar.status} />
          </div>
          <Link className="ds-link" to={`/dashboard/kasus?divisi=${pilar.key}`}>
            Lihat kasus
          </Link>
        </div>
        <KpiGrid kpi={pilar.kpi} warna={pilar.warna} />
      </section>
    ))}

    <ul className="legend ds-kpi-legend">
      {LEGENDA_KPI.map((item) => (
        <li key={item.st}>
          <i style={{ background: ST_WARNA[item.st] }} aria-hidden="true" />
          {item.label}
        </li>
      ))}
      <li><CalendarDays size={13} /> periode mengikuti tanggal filter</li>
    </ul>
  </>
}

function ButtonRefresh({ loading, onClick }) {
  return (
    <button className="ds-btn ds-btn-secondary" onClick={onClick} disabled={loading}>
      {loading ? 'Memuat…' : 'Muat ulang'}
    </button>
  )
}

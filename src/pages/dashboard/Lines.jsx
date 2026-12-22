import { Link } from 'react-router-dom'
import { ArrowRight, Factory, Monitor, Users } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import { PILARS, shiftBerjalan, tanggalLokal } from '../../constants'
import FilterBar from '../../components/dashboard/FilterBar'
import { Card, DemoBanner, EmptyState, ErrorState, formatDateTime, Loading, PageHeader, pct, StaleNote, StatusBadge } from '../../components/dashboard/ui'

export default function Lines() {
  const { plant, tanggal, shift, demo } = useDashboard()
  const shiftTv = shift === '*' ? (tanggal === tanggalLokal() ? shiftBerjalan() : '1') : shift
  const tvHref = (nama) => `/tv?plant=${encodeURIComponent(plant)}&line=${encodeURIComponent(nama)}&tanggal=${encodeURIComponent(tanggal)}&shift=${encodeURIComponent(shiftTv)}`
  const { data, loading, refreshing, error, reload } = useAsync(
    () => api.lini({ plant, tanggal, shift }), [plant, tanggal, shift],
  )

  const headerLini = (
    <PageHeader
      eyebrow="MONITORING · LINI PRODUKSI"
      title="Lini Produksi"
      description={`Tampilan khusus setiap lini di ${plant}. Pilih lini untuk membuka dashboard-nya.`}
    />
  )
  const filterLini = (
    <FilterBar onRefresh={reload} loading={loading || refreshing} showLine={false} />
  )

  if (loading && !data) {
    return (
      <>
        {headerLini}
        {filterLini}
        {demo && <DemoBanner />}
        <Loading />
      </>
    )
  }
  if (error && !data) {
    return (
      <>
        {headerLini}
        {filterLini}
        {demo && <DemoBanner />}
        <ErrorState message={error} onRetry={reload} />
      </>
    )
  }

  return <>
    <PageHeader
      eyebrow="MONITORING · LINI PRODUKSI"
      title="Lini Produksi"
      description={`Tampilan khusus setiap lini di ${plant}. Pilih lini untuk membuka dashboard-nya.`}
    />
    {filterLini}
    {demo && <DemoBanner />}
    {error && (
      <StaleNote label="Data lini" error={error} onRetry={reload} />
    )}

    {!data.lines.length ? <Card><EmptyState title="Belum ada lini pada master" message="Lini akan tampil dari master line plant ini, termasuk lini yang belum memiliki kasus. Master line berasal dari discovery/migrasi awal — hubungi admin plant bila line belum muncul." /></Card> : (
      <div className="ds-line-grid">
        {data.lines.map((item) => (
          <Card className="ds-line-card" key={item.line}>
            <div className="ds-line-head">
              <span className="ds-line-icon"><Factory size={23} /></span>
              <div><h2>{item.line}</h2><span>{plant} · {tanggal}</span></div>
              <StatusBadge status={item.status} />
            </div>
            <div className="ds-line-kpis">
              <div><span>Total kasus</span><b>{item.kpi.total}</b></div>
              <div><span>Open / Progress</span><b>{item.kpi.open} / {item.kpi.progress}</b></div>
              <div><span>Completion</span><b>{pct(item.kpi.completion)}</b></div>
              <div><span>Lewat tenggat</span><b className={item.kpi.overdue ? 'danger' : ''}>{item.kpi.overdue}</b></div>
            </div>
            {!item.kpi.total && (
              <p className="ds-line-empty-note">Belum ada data kasus pada tanggal/filter ini. Lini tetap ditampilkan dari master line.</p>
            )}
            <div className="ds-line-meta">
              <span><Users size={14} /> {item.absensi.total
                ? `Shift ${item.absensi.shift} · ${item.absensi.hitung.hadir || 0}/${item.absensi.total} hadir`
                : item.absensi.master_total
                  ? `Shift ${item.absensi.shift} · sesi belum dibuka`
                  : 'Master pegawai belum diisi'}</span>
              <span>{item.kpi.total ? `${item.kpi.downtime} menit downtime` : 'Downtime —'}</span>
              <span>Sync terakhir: {item.sinkron_terakhir ? formatDateTime(item.sinkron_terakhir) : 'belum disinkron'}</span>
            </div>
            <div className="ds-line-pillars">
              {item.pilar.map((p) => <span key={p.key}><i style={{ background: p.warna }} />{PILARS.find((x) => x.key === p.key)?.short || p.key} <b>{p.total}</b></span>)}
            </div>
            <div className="ds-line-actions">
              <Link className="ds-btn ds-btn-primary" to={`/dashboard/lini/${encodeURIComponent(item.line)}`}>Buka dashboard lini <ArrowRight size={15} /></Link>
              <a className="ds-btn ds-btn-secondary" href={tvHref(item.line)} target="_blank" rel="noreferrer"><Monitor size={15} /> TV lini</a>
            </div>
          </Card>
        ))}
      </div>
    )}
  </>
}

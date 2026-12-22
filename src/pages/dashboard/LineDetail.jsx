import { useCallback, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Factory, Gauge, Monitor } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import { PILARS, shiftBerjalan, tanggalLokal } from '../../constants'
import FilterBar from '../../components/dashboard/FilterBar'
import { StatusPilarChart, TrendChart } from '../../components/dashboard/Charts'
import { Card, DemoBanner, EmptyState, ErrorState, formatDate, KpiCard, Loading, PageHeader, pct, SourceBadge, StaleNote, StatusBadge } from '../../components/dashboard/ui'

export default function LineDetail() {
  const params = useParams()
  const line = params.line || ''
  const { plant, tanggal, shift, demo, setLine } = useDashboard()

  // Line detail menjadi konteks untuk menu berikutnya.
  useEffect(() => { if (line) setLine(line) }, [line, setLine])

  const { data, loading, refreshing, error, reload } = useAsync(
    () => api.ringkasan({ plant, line, tanggal, shift }), [plant, line, tanggal, shift],
  )
  const kasus = useAsync(
    () => api.kasus({ plant, line, tanggal, shift, per_page: 8 }), [plant, line, tanggal, shift],
  )
  const muatKasus = kasus.reload
  const muatUlang = useCallback(() => {
    reload()
    muatKasus()
  }, [reload, muatKasus])

  const filterLini = (
    <FilterBar onRefresh={muatUlang} loading={loading || refreshing || kasus.loading || kasus.refreshing} showLine={false} />
  )

  if (loading && !data) {
    return (
      <>
        <PageHeader eyebrow={`LINI PRODUKSI · ${plant.toUpperCase()}`} title={line} description={`${plant} · ${formatDate(tanggal)} · tampilan khusus lini`} />
        {filterLini}
        {demo && <DemoBanner />}
        <Loading />
      </>
    )
  }
  if (error && !data) {
    return (
      <>
        <PageHeader eyebrow={`LINI PRODUKSI · ${plant.toUpperCase()}`} title={line} description={`${plant} · ${formatDate(tanggal)} · tampilan khusus lini`} />
        {filterLini}
        {demo && <DemoBanner />}
        <ErrorState message={error} onRetry={muatUlang} action={<Link className="ds-btn ds-btn-secondary" to="/dashboard/lini">Kembali ke semua lini</Link>} />
      </>
    )
  }

  const kpiData = data.kpi || { total: 0, open: 0, progress: 0, close: 0, completion: null, overdue: 0, downtime: 0 }
  const absensiData = data.absensi || {
    total: 0, hitung: {}, master_total: 0, dikonfirmasi: false,
    shift: shift === '*' ? '1' : shift,
  }
  const pilar = (data.pilar || []).map((p) => ({
    ...p,
    short: PILARS.find((item) => item.key === p.key)?.short || p.nama,
  }))
  const prioritasRows = (kasus.data?.rows || []).filter((r) => r.status !== 'CLOSE').slice(0, 8)
  const shiftTv = shift === '*' ? (tanggal === tanggalLokal() ? shiftBerjalan() : '1') : shift
  const tvHref = `/tv?plant=${encodeURIComponent(plant)}&line=${encodeURIComponent(line)}&tanggal=${encodeURIComponent(tanggal)}&shift=${encodeURIComponent(shiftTv)}`
  const hrefKonteks = (base) => `${base}?line=${encodeURIComponent(line)}&tanggal=${encodeURIComponent(tanggal)}${shift !== '*' ? `&shift=${encodeURIComponent(shift)}` : ''}`

  return <>
    <PageHeader
      eyebrow={`LINI PRODUKSI · ${plant.toUpperCase()}`}
      title={line}
      description={`${plant} · ${formatDate(tanggal)} · tampilan khusus lini`}
      actions={<>
        <Link className="ds-btn ds-btn-secondary" to="/dashboard/lini"><ArrowLeft size={15} /> Semua lini</Link>
        <Link className="ds-btn ds-btn-secondary" to={hrefKonteks('/dashboard/kpi')}><Gauge size={15} /> KPI lini</Link>
        <a className="ds-btn ds-btn-secondary" href={tvHref} target="_blank" rel="noreferrer"><Monitor size={15} /> TV lini</a>
      </>}
    />
    {filterLini}
    {demo && <DemoBanner />}
    {error && (
      <StaleNote label="Ringkasan lini" error={error} onRetry={muatUlang} />
    )}
    <div className="ds-scope-banner"><FactoryIcon /><span><b>{line} · Plant {plant}</b> · hanya menampilkan kasus dan absensi lini ini.</span></div>
    {!kpiData.total && (
      <Card className="ds-line-empty-card">
        <EmptyState title="Lini terdaftar, belum ada data kasus" message={`Tidak ada kasus ${line} pada tanggal/filter ini. Master line tetap menampilkannya; lengkapi workbook atau input manual bila memang ada kejadian.`} />
      </Card>
    )}

    <div className="ds-kpi-grid">
      <KpiCard label="Total Kasus" value={kpiData.total} note={`${kpiData.close} selesai`} tone="blue" />
      <KpiCard label="Open / Progress" value={`${kpiData.open} / ${kpiData.progress}`} note="Perlu tindak lanjut" tone="amber" />
      <KpiCard label="PICA Completion" value={pct(kpiData.completion)} note="Target 80%" tone="green" />
      <KpiCard label="Lewat Tenggat" value={kpiData.overdue} note="Melewati due date, belum selesai" tone="red" />
      <KpiCard label="Downtime (menit)" value={kpiData.downtime} note="Dari kasus lini ini" tone="amber" />
      <KpiCard
        label="Kehadiran"
        value={absensiData.total ? `${absensiData.hitung.hadir || 0}/${absensiData.total}` : '—'}
        note={absensiData.total
          ? `Shift ${absensiData.shift} · ${absensiData.dikonfirmasi ? 'terkonfirmasi' : 'belum dikonfirmasi'}`
          : absensiData.master_total
            ? `Shift ${absensiData.shift} · sesi belum dibuka`
            : 'Master pegawai belum diisi'}
        tone="teal"
      />
    </div>

    <div className="ds-chart-grid">
      <Card className="ds-chart-card ds-span-2">
        <div className="ds-card-head"><div><h2>Tren {line}</h2><p>Tujuh hari sampai tanggal terpilih</p></div></div>
        <TrendChart data={data.tren} />
      </Card>
      <Card className="ds-chart-card">
        <div className="ds-card-head"><div><h2>Status per pilar</h2><p>Khusus {line}</p></div></div>
        <StatusPilarChart data={pilar} />
      </Card>
    </div>

    <Card className="ds-section">
      <div className="ds-card-head">
        <div><h2>Prioritas {line}</h2><p>Kasus open dan progress berdasarkan tenggat</p></div>
        <Link className="ds-link" to={hrefKonteks('/dashboard/kasus')}>Lihat semua kasus lini <ArrowRight size={13} /></Link>
      </div>
      <div className="ds-table-wrap"><table className="ds-table">
        <thead><tr><th>Problem</th><th>Pilar</th><th>PIC</th><th>Tenggat</th><th>Status</th><th>Sumber</th></tr></thead>
        <tbody>
          {kasus.loading && !kasus.data && <tr><td colSpan="6" role="status">Memuat prioritas…</td></tr>}
          {kasus.error && !kasus.data && (
            <tr><td colSpan="6"><ErrorState message={kasus.error} onRetry={() => kasus.reload()} /></td></tr>
          )}
          {!kasus.error && prioritasRows.map((row) => <tr key={row.id}>
            <td className="ds-problem">
              <Link className="ds-row-link" to={`/dashboard/kasus?q=${encodeURIComponent(row.masalah)}&line=${encodeURIComponent(line)}&tanggal=${encodeURIComponent(tanggal)}${shift !== '*' ? `&shift=${encodeURIComponent(shift)}` : ''}`}><b>{row.masalah}</b></Link>
              <small>{row.lbn}</small>
            </td>
            <td>{PILARS.find((p) => p.key === row.divisi)?.short || row.divisi}</td>
            <td>{row.pic}</td>
            <td>{formatDate(row.due)}{row.due && row.due < tanggal && row.status !== 'CLOSE' && <small className="ds-overdue">Lewat tenggat</small>}</td>
            <td><StatusBadge status={row.status} /></td><td><SourceBadge source={row.sumber} /></td>
          </tr>)}
          {kasus.error && kasus.data && (
            <tr><td colSpan="6">
              <StaleNote label="Prioritas" error={kasus.error} onRetry={() => kasus.reload()} />
            </td></tr>
          )}
          {!kasus.loading && !kasus.error && !prioritasRows.length && <tr><td colSpan="6"><EmptyState title="Tidak ada kasus" message={`Tidak ada kasus pada ${line} untuk filter ini.`} /></td></tr>}
        </tbody>
      </table></div>
    </Card>
  </>
}

function FactoryIcon() { return <Factory size={16} /> }

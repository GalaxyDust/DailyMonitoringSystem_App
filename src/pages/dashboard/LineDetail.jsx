import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Factory, Gauge, Monitor } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import { PILARS } from '../../constants'
import FilterBar from '../../components/dashboard/FilterBar'
import { StatusPilarChart, TrendChart } from '../../components/dashboard/Charts'
import { Card, DemoBanner, EmptyState, ErrorState, formatDate, KpiCard, Loading, PageHeader, pct, SourceBadge, StatusBadge } from '../../components/dashboard/ui'

export default function LineDetail() {
  const params = useParams()
  const line = params.line || ''
  const { plant, tanggal, shift, demo, setLine } = useDashboard()

  // Detail lini menjadi konteks aktif: menu KPI, kasus, atau absensi yang
  // dibuka sesudahnya tetap membawa line yang sedang diperiksa.
  useEffect(() => { if (line) setLine(line) }, [line, setLine])

  const { data, loading, error, reload } = useAsync(
    () => api.ringkasan({ plant, line, tanggal, shift }), [plant, line, tanggal, shift],
  )
  const kasus = useAsync(
    () => api.kasus({ plant, line, tanggal, shift, per_page: 8 }), [plant, line, tanggal, shift],
  )

  if (loading && !data) return <Loading />
  if (error && !data) return <ErrorState message={error} onRetry={reload} action={<Link className="ds-btn ds-btn-secondary" to="/dashboard/lini">Kembali ke semua lini</Link>} />

  const pilar = data.pilar.map((p) => ({
    ...p,
    short: PILARS.find((item) => item.key === p.key)?.short || p.nama,
  }))
  const prioritasRows = (kasus.data?.rows || []).filter((r) => r.status !== 'CLOSE')
  const tvHref = `/tv?line=${encodeURIComponent(line)}&tanggal=${encodeURIComponent(tanggal)}&shift=${shift === '*' ? '1' : encodeURIComponent(shift)}`

  return <>
    <PageHeader
      eyebrow={`LINI PRODUKSI · ${plant.toUpperCase()}`}
      title={line}
      description={`${plant} · ${formatDate(tanggal)} · tampilan khusus lini`}
      actions={<>
        <Link className="ds-btn ds-btn-secondary" to="/dashboard/lini"><ArrowLeft size={15} /> Semua lini</Link>
        <Link className="ds-btn ds-btn-secondary" to="/dashboard/kpi" onClick={() => setLine(line)}><Gauge size={15} /> KPI lini</Link>
        <a className="ds-btn ds-btn-secondary" href={tvHref} target="_blank" rel="noreferrer"><Monitor size={15} /> TV lini</a>
      </>}
    />
    <FilterBar onRefresh={reload} loading={loading} showLine={false} />
    {demo && <DemoBanner />}
    <div className="ds-scope-banner"><FactoryIcon /><span><b>{line} · Plant {plant}</b> · hanya menampilkan kasus dan absensi lini ini.</span></div>
    {!data.kpi.total && (
      <Card className="ds-line-empty-card">
        <EmptyState title="Lini terdaftar, belum ada data kasus" message={`Tidak ada kasus ${line} pada tanggal/filter ini. Master line tetap menampilkannya; lengkapi workbook atau input manual bila memang ada kejadian.`} />
      </Card>
    )}

    <div className="ds-kpi-grid ds-kpi-4">
      <KpiCard label="Total Kasus" value={data.kpi.total} note={`${data.kpi.close} selesai`} tone="blue" />
      <KpiCard label="Open / Progress" value={`${data.kpi.open} / ${data.kpi.progress}`} note="Perlu tindak lanjut" tone="amber" />
      <KpiCard label="PICA Completion" value={pct(data.kpi.completion)} note="Target 80%" tone="green" />
      <KpiCard
        label="Kehadiran"
        value={data.absensi.total ? `${data.absensi.hitung.hadir || 0}/${data.absensi.total}` : '—'}
        note={data.absensi.total
          ? `Shift ${data.absensi.shift} · ${data.absensi.dikonfirmasi ? 'terkonfirmasi' : 'belum dikonfirmasi'}`
          : data.absensi.master_total
            ? `Shift ${data.absensi.shift} · sesi belum dibuka`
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
        <Link className="ds-link" to="/dashboard/kasus" onClick={() => setLine(line)}>Lihat semua kasus lini <ArrowRight size={13} /></Link>
      </div>
      <div className="ds-table-wrap"><table className="ds-table">
        <thead><tr><th>Problem</th><th>Pilar</th><th>PIC</th><th>Tenggat</th><th>Status</th><th>Sumber</th></tr></thead>
        <tbody>
          {prioritasRows.map((row) => <tr key={row.id}>
            <td className="ds-problem"><b>{row.masalah}</b><small>{row.lbn}</small></td>
            <td>{PILARS.find((p) => p.key === row.divisi)?.short || row.divisi}</td>
            <td>{row.pic}</td><td>{formatDate(row.due)}</td>
            <td><StatusBadge status={row.status} /></td><td><SourceBadge source={row.sumber} /></td>
          </tr>)}
          {!kasus.loading && !prioritasRows.length && <tr><td colSpan="6"><EmptyState title="Tidak ada kasus" message={`Tidak ada kasus pada ${line} untuk filter ini.`} /></td></tr>}
        </tbody>
      </table></div>
    </Card>
  </>
}

function FactoryIcon() { return <Factory size={16} /> }

import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, ClipboardList,
  Clock3, Database, LockKeyhole, Timer, Users,
} from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import { PILARS } from '../../constants'
import FilterBar from '../../components/dashboard/FilterBar'
import { CompletionChart, DowntimeChart, StatusPilarChart, TrendChart } from '../../components/dashboard/Charts'
import {
  Card, DemoBanner, EmptyState, ErrorState, formatDate, formatDateTime,
  KpiCard, Loading, PageHeader, pct, SourceBadge, StaleNote, StatusBadge,
} from '../../components/dashboard/ui'

export default function Overview() {
  const { plant, line, tanggal, shift, demo } = useDashboard()
  const { data, loading, refreshing, error, reload } = useAsync(
    () => api.ringkasan({ plant, line, tanggal, shift }), [plant, line, tanggal, shift],
  )
  const prioritas = useAsync(
    () => api.kasus({ plant, line, tanggal, shift, per_page: 5 }), [plant, line, tanggal, shift],
  )

  const muatUlangPrioritas = prioritas.reload
  const muatUlang = useCallback(() => {
    reload()
    muatUlangPrioritas()
  }, [reload, muatUlangPrioritas])

  if (loading && !data) return <Loading />
  if (error && !data) return <ErrorState message={error} onRetry={muatUlang} />

  const kpi = data.kpi || { total: 0, open: 0, progress: 0, close: 0, completion: null, overdue: 0, downtime: 0 }
  const pilar = data.pilar || []
  const sinkron = data.sinkron || { jumlah_sumber: 0, terakhir: null }
  const downtime = data.downtime || []
  const absensi = {
    total: 0, dikonfirmasi: false, master_total: 0,
    shift: shift === '*' ? 'semua' : shift,
    ...(data.absensi || {}), hitung: data.absensi?.hitung || {},
  }
  const prioritasRows = (prioritas.data?.rows || []).filter((r) => r.status !== 'CLOSE').slice(0, 5)
  const statusData = pilar.map((p) => ({
    ...p, short: PILARS.find((x) => x.key === p.key)?.short || p.nama,
  }))

  return (
    <div aria-busy={loading || prioritas.loading}>
      <PageHeader
        eyebrow={`RINGKASAN OPERASIONAL · ${plant.toUpperCase()}`}
        title={`Ringkasan plant ${plant}`}
        description="Status kasus, tindak lanjut PICA, dan kehadiran pada filter yang sedang dipilih."
        meta={<>
          <span><CalendarDays size={14} /> {formatDate(tanggal)}</span>
          <span><Clock3 size={14} /> Shift {shift === '*' ? 'semua' : shift}</span>
          <span><Database size={14} /> {sinkron.jumlah_sumber} sumber terdaftar</span>
          <span>Sinkron {formatDateTime(sinkron.terakhir)}</span>
        </>}
      />

      <FilterBar onRefresh={muatUlang} loading={loading || refreshing} />
      {demo && <DemoBanner />}
      {error && (
        <StaleNote label="Ringkasan" error={error} onRetry={muatUlang} />
      )}
      <div className="ds-scope-banner">
        <LockKeyhole size={16} />
        <span><b>Cakupan {plant}</b> · data mengikuti filter line, tanggal, dan shift di sesi ini.</span>
        <small>Akses terverifikasi</small>
      </div>

      <nav className="ds-flow-strip" aria-label="Alur kerja harian">
        <Link to="/dashboard/absensi">
          <span className="ds-flow-number">01</span>
          <span><b>Absensi shift</b><small>{line === '*' ? 'Pilih line lalu tandai pengecualian' : absensi.dikonfirmasi ? 'Kehadiran sudah dikonfirmasi' : absensi.total ? `${absensi.hitung['belum pasti'] || 0} orang belum pasti` : 'Buka sesi dan konfirmasi'}</small></span>
          <ArrowRight size={16} />
        </Link>
        <Link to="/dashboard/kasus">
          <span className="ds-flow-number">02</span>
          <span><b>Tindak lanjuti kasus</b><small>{kpi.open + kpi.progress} kasus belum close</small></span>
          <ArrowRight size={16} />
        </Link>
        <Link to="/dashboard/sinkronisasi">
          <span className="ds-flow-number">03</span>
          <span><b>Pastikan sumber sehat</b><small>{sinkron.jumlah_sumber} sumber terdaftar</small></span>
          <ArrowRight size={16} />
        </Link>
      </nav>

      <div className="ds-kpi-grid">
        <KpiCard label="Total Kasus" value={kpi.total} note={`${kpi.close} selesai · ${kpi.open + kpi.progress} aktif`} icon={ClipboardList} tone="blue" />
        <KpiCard label="Open / Progress" value={`${kpi.open} / ${kpi.progress}`} note="Perlu tindak lanjut" icon={AlertTriangle} tone="amber" />
        <KpiCard label="PICA Completion" value={pct(kpi.completion)} note="Target 80%" icon={CheckCircle2} tone="green" />
        <KpiCard label="Lewat Tenggat" value={kpi.overdue} note="Kasus belum close" icon={Clock3} tone="red" />
        <KpiCard label="Downtime" value={`${kpi.downtime} mnt`} note="Akumulasi produksi" icon={Timer} tone="purple" />
        <KpiCard
          label="Kehadiran"
          value={absensi.total ? `${absensi.hitung.hadir || 0}/${absensi.total}` : '—'}
          note={absensi.total
            ? `Shift ${absensi.shift} · ${absensi.dikonfirmasi ? 'terkonfirmasi' : 'belum dikonfirmasi'}`
            : line === '*'
              ? 'Pilih line untuk membuka sesi'
              : absensi.master_total
                ? `Shift ${absensi.shift} · sesi belum dibuka`
                : 'Master pegawai belum diisi'}
          icon={Users} tone="teal"
        />
      </div>

      <div className="ds-chart-grid ds-chart-grid-even">
        <Card className="ds-chart-card">
          <div className="ds-card-head">
            <div><h2>Tren kasus & penyelesaian</h2><p>Tujuh hari sampai tanggal terpilih</p></div>
            <span className="ds-chart-chip">7 hari</span>
          </div>
          <TrendChart data={data.tren || []} />
        </Card>
        <Card className="ds-chart-card">
          <div className="ds-card-head"><div><h2>Status per pilar</h2><p>Komposisi kasus tanggal terpilih</p></div></div>
          <StatusPilarChart data={statusData} />
        </Card>
        <Card className="ds-chart-card">
          <div className="ds-card-head"><div><h2>Completion vs target</h2><p>Target PICA completion 80%</p></div></div>
          <CompletionChart data={pilar} />
        </Card>
        <Card className="ds-chart-card">
          <div className="ds-card-head"><div><h2>Downtime per line</h2><p>Khusus kasus produksi</p></div></div>
          {downtime.length ? <DowntimeChart data={downtime} /> : <p className="ds-chart-empty">Tidak ada downtime pada filter ini.</p>}
        </Card>
      </div>

      <div className="ds-section">
        <div className="ds-section-head">
          <div><h2>Status lima pilar</h2><p>Klik pilar untuk membuka rincian kasus</p></div>
          <Link className="ds-link" to="/dashboard/kasus">Buka data kasus <ArrowRight size={13} /></Link>
        </div>
        <div className="ds-pillar-grid">
          {pilar.map((p) => (
            <Link to={`/dashboard/kasus?divisi=${p.key}`} className="ds-pillar-card" key={p.key}>
              <div className="ds-pillar-top"><i style={{ background: p.warna }} /><b>{p.nama}</b><StatusBadge status={p.status} /></div>
              <strong>{p.status === 'tersinkron' ? p.total : '—'}</strong>
              <span>kasus pada tanggal ini</span>
              {p.status === 'menunggu_berkas' ? (
                <div className="ds-pillar-meta"><span>Berkas belum tersedia</span></div>
              ) : (
                <div className="ds-pillar-meta"><span>Open <b>{p.open}</b></span><span>Completion <b>{pct(p.completion)}</b></span><span>Lewat <b>{p.overdue}</b></span></div>
              )}
            </Link>
          ))}
        </div>
      </div>

      <Card className="ds-section">
        <div className="ds-card-head">
          <div><h2>Prioritas tindak lanjut</h2><p>Kasus open dan progress diurutkan berdasarkan tenggat</p></div>
          <Link className="ds-link" to="/dashboard/kasus">Lihat semua <ArrowRight size={13} /></Link>
        </div>
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead><tr><th>Problem</th><th>Pilar</th><th>Line</th><th>PIC</th><th>Tenggat</th><th>Status</th><th>Sumber</th><th>Aksi</th></tr></thead>
            <tbody>
              {prioritas.loading && !prioritas.data && (
                <tr><td colSpan="8" className="ds-table-empty" role="status">Memuat prioritas…</td></tr>
              )}
              {prioritas.error && !prioritas.data && (
                <tr><td colSpan="8"><ErrorState message={prioritas.error} onRetry={prioritas.reload} /></td></tr>
              )}
              {!prioritas.error && prioritasRows.map((r) => (
                <tr key={r.id}>
                  <td className="ds-problem"><b>{r.masalah}</b><small>{r.lbn}</small></td>
                  <td>{PILARS.find((p) => p.key === r.divisi)?.short || r.divisi}</td>
                  <td>{r.line === '*' ? 'Semua line' : r.line}</td><td>{r.pic}</td><td>{formatDate(r.due)}</td>
                  <td><StatusBadge status={r.status} /></td><td><SourceBadge source={r.sumber} /></td>
                  <td><Link className="ds-row-link" to={`/dashboard/kasus?q=${encodeURIComponent(r.masalah)}${line !== '*' ? `&line=${encodeURIComponent(line)}` : ''}&tanggal=${encodeURIComponent(tanggal)}${shift !== '*' ? `&shift=${encodeURIComponent(shift)}` : ''}`} aria-label={`Buka kasus ${r.masalah}`}>Buka</Link></td>
                </tr>
              ))}
              {prioritas.error && prioritas.data && (
                <tr><td colSpan="8">
                  <StaleNote label="Prioritas" error={prioritas.error} onRetry={prioritas.reload} />
                </td></tr>
              )}
              {!prioritas.loading && !prioritas.error && !prioritasRows.length && (
                <tr><td colSpan="8" className="ds-table-empty"><EmptyState title="Tidak ada kasus pada filter ini" message="Ubah tanggal, shift, atau line untuk melihat data lain." /></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
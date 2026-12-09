import { useState } from 'react'
import { Database, RefreshCw, ShieldAlert } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import FilterBar from '../../components/dashboard/FilterBar'
import { Button, Card, DemoBanner, EmptyState, ErrorState, formatDateTime, KpiCard, Loading, PageHeader, StatusBadge } from '../../components/dashboard/ui'

export default function Sync() {
  const { plant, demo } = useDashboard()
  const { data, loading, error, reload } = useAsync(() => api.sumber({ plant }), [plant])
  const [busy, setBusy] = useState('')
  const [pesan, setPesan] = useState('')
  const [pesanGagal, setPesanGagal] = useState(false)

  async function sinkron(sumberId = '') {
    setBusy(sumberId || 'semua')
    setPesan('')
    setPesanGagal(false)
    try {
      const r = await api.sync({ plant, ...(sumberId ? { sumber_id: sumberId } : {}) })
      const hasil = r.hasil || []
      const gagal = hasil.filter((x) => x.ok === false).length
      const tambah = hasil.reduce((n, x) => n + (x.tambah || 0), 0)
      const ubah = hasil.reduce((n, x) => n + (x.ubah || 0), 0)
      setPesanGagal(gagal > 0)
      setPesan(r.demo
        ? 'Sinkronisasi dummy selesai. Tidak ada workbook produksi yang dibaca.'
        : `${hasil.length - gagal} dari ${hasil.length} sumber berhasil · ${tambah} baris baru · ${ubah} berubah${gagal ? ` · ${gagal} sumber perlu perhatian` : ''}.`)
      reload()
    } catch (e) {
      setPesanGagal(true)
      setPesan(e.message)
    } finally {
      setBusy('')
    }
  }

  if (loading && !data) return <Loading />
  if (error && !data) return <ErrorState message={error} onRetry={reload} />

  const aktif = data.sumber.filter((s) => s.status === 'aktif').length
  const gagal = data.sumber.filter((s) => s.status !== 'aktif').length
  const terakhir = data.sumber.map((s) => s.sinkron_terakhir).filter(Boolean).sort().pop()

  return (
    <>
      <PageHeader
        eyebrow="INTEGRASI DATA · SINKRONISASI"
        title="Sinkronisasi Excel"
        description="Aplikasi membaca workbook satu arah. Koreksi data produksi dilakukan di Excel."
        actions={<Button onClick={() => sinkron()} disabled={Boolean(busy)}><RefreshCw size={16} className={busy === 'semua' ? 'spin' : ''} /> {busy === 'semua' ? 'Memproses…' : 'Sinkronkan sekarang'}</Button>}
      />
      <FilterBar onRefresh={reload} loading={loading} showLine={false} showDate={false} showShift={false} />
      {demo && <DemoBanner />}
      {pesan && <div className={pesanGagal ? 'ds-action-error' : 'ds-inline-message'} role={pesanGagal ? 'alert' : 'status'}>{pesan}</div>}

      <div className="ds-kpi-grid ds-kpi-4">
        <KpiCard label="Sumber Terdaftar" value={data.sumber.length} note="Satu sumber per divisi" icon={Database} tone="blue" />
        <KpiCard label="Sumber Aktif" value={aktif} note="Siap dibaca" icon={RefreshCw} tone="green" />
        <KpiCard label="Perlu Perhatian" value={gagal} note="Gagal atau berkas hilang" icon={ShieldAlert} tone="red" />
        <KpiCard label="Sinkron Terakhir" value={terakhir ? terakhir.slice(11, 16) : '—'} note={formatDateTime(terakhir)} icon={RefreshCw} tone="teal" />
      </div>

      <Card className="ds-section">
        <div className="ds-card-head"><div><h2>Status sumber</h2><p>Plant {plant} · {data.sumber.length} sumber</p></div></div>
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead><tr><th>ID</th><th>Divisi</th><th>Berkas / Sheet</th><th>Status</th><th>Sinkron terakhir</th><th>Baris</th><th>Catatan</th><th>Aksi</th></tr></thead>
            <tbody>
              {data.sumber.map((s) => (
                <tr key={s.sumber_id}>
                  <td><code>{s.sumber_id}</code></td><td>{s.divisi}</td>
                  <td><b>{String(s.path || '').split('/').pop()}</b><small>{s.sheet}</small></td>
                  <td><StatusBadge status={s.status} /></td><td>{formatDateTime(s.sinkron_terakhir)}</td>
                  <td>{s.baris_terbaca || 0}</td><td>{s.pesan || '—'}</td>
                  <td><Button variant="secondary" onClick={() => sinkron(s.sumber_id)} disabled={Boolean(busy)} aria-label={`Sinkronkan ${s.sumber_id}`}>
                    <RefreshCw size={14} className={busy === s.sumber_id ? 'spin' : ''} /> {busy === s.sumber_id ? 'Proses' : 'Sinkron'}
                  </Button></td>
                </tr>
              ))}
              {!data.sumber.length && <tr><td colSpan="8"><EmptyState title="Belum ada sumber" message="Daftarkan workbook pada registry atau gunakan upload manual." /></td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="ds-two-col ds-section">
        <Card>
          <div className="ds-card-head"><div><h2>Riwayat ingest</h2><p>20 proses terakhir</p></div></div>
          <div className="ds-log-list">
            {data.log.map((l) => (
              <div key={l.id}><span className={`ds-log-dot ${l.karantina ? 'warn' : ''}`} /><div><b>{l.sumber_id}</b><small>{l.pesan}</small></div><span>{l.tambah || 0} baru · {l.ubah || 0} ubah</span></div>
            ))}
            {!data.log.length && <p className="ds-muted-note">Belum ada riwayat ingest.</p>}
          </div>
        </Card>
        <Card>
          <div className="ds-card-head"><div><h2>Karantina</h2><p>Baris yang tidak dapat dipercaya</p></div></div>
          <div className="ds-log-list">
            {data.karantina.map((k) => (
              <div key={k.id}><span className="ds-log-dot warn" /><div><b>{k.sumber_id} · baris {k.baris_excel}</b><small>{k.alasan}</small></div></div>
            ))}
            {!data.karantina.length && <p className="ds-muted-note">Tidak ada baris karantina.</p>}
          </div>
        </Card>
      </div>
    </>
  )
}
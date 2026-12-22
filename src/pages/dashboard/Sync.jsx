import { useState } from 'react'
import { Database, RefreshCw, ShieldAlert } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import FilterBar from '../../components/dashboard/FilterBar'
import { Badge, Button, Card, DemoBanner, EmptyState, ErrorState, formatDateTime, KpiCard, Loading, PageHeader, StaleNote, StatusBadge } from '../../components/dashboard/ui'

export default function Sync() {
  const { plant, demo, sinkronkan, canSync, syncBusy } = useDashboard()
  const { data, loading, refreshing, error, reload } = useAsync(() => api.sumber({ plant }), [plant])
  const [busy, setBusy] = useState('')
  const [pesan, setPesan] = useState('')
  const [pesanGagal, setPesanGagal] = useState(false)

  async function sinkron(sumberId = '') {
    setBusy(sumberId || 'semua')
    setPesan('')
    setPesanGagal(false)
    try {
      const r = await sinkronkan(sumberId)
      const k = r.ringkas || {}
      setPesanGagal((k.gagal || 0) > 0)
      setPesan(r.demo
        ? `Sinkronisasi dummy selesai · ${k.baris || 0} baris hari ini dimuat ulang (bukan workbook produksi). TV ikut menyegar ≤10 detik.`
        : `${k.berhasil || 0} dari ${k.jumlah || 0} sumber berhasil · ${k.tambah || 0} baris baru · ${k.ubah || 0} berubah${k.gagal ? ` · ${k.gagal} sumber perlu perhatian` : ''}. TV ikut menyegar ≤10 detik.`)
    } catch (e) {
      setPesanGagal(true)
      setPesan(e.message)
    } finally {
      setBusy('')
      reload()
    }
  }

  const filterSumber = (
    <FilterBar onRefresh={reload} loading={loading || refreshing} showLine={false} showDate={false} showShift={false} />
  )
  const headerSinkron = (
    <PageHeader
      eyebrow="INTEGRASI DATA · SINKRONISASI"
      title="Sinkronisasi Excel"
      description="Aplikasi membaca workbook satu arah. Koreksi data produksi dilakukan di Excel."
    />
  )

  if (loading && !data) {
    return (
      <>
        {headerSinkron}
        {filterSumber}
        {demo && <DemoBanner />}
        <Loading />
      </>
    )
  }
  if (error && !data) {
    return (
      <>
        {headerSinkron}
        {filterSumber}
        {demo && <DemoBanner />}
        <ErrorState message={error} onRetry={reload} />
      </>
    )
  }

  const aktif = data.sumber.filter((s) => s.status === 'aktif' && s.sinkron_terakhir).length
  const berhenti = data.sumber.filter((s) => s.status === 'berhenti').length
  const gagal = data.sumber.filter((s) => s.status !== 'aktif' && s.status !== 'berhenti').length
  const pengawas = data.pengawas || { hidup: false, terakhir: null }
  const terakhir = data.sumber.map((s) => s.sinkron_terakhir).filter(Boolean).sort().pop()

  return (
    <>
      <PageHeader
        eyebrow="INTEGRASI DATA · SINKRONISASI"
        title="Sinkronisasi Excel"
        description="Aplikasi membaca workbook satu arah. Koreksi data produksi dilakukan di Excel."
        actions={<Button onClick={() => sinkron()} disabled={Boolean(busy) || syncBusy || !canSync} title={!canSync ? 'Hanya Admin/PDCA yang dapat memicu sinkronisasi' : undefined}><RefreshCw size={16} className={busy === 'semua' ? 'spin' : ''} /> {busy === 'semua' ? 'Memproses…' : 'Sinkronkan sekarang'}</Button>}
      />
      {filterSumber}
      {demo && <DemoBanner />}
      {error && (
        <StaleNote label="Status sumber" error={error} onRetry={reload} />
      )}
      {!canSync && <div className="ds-scope-banner"><ShieldAlert size={16} /><span><b>Mode baca-saja.</b> Role Anda dapat melihat status, tetapi sinkronisasi dari dashboard hanya untuk Admin/PDCA. TV tetap dapat memakai tombol <b>S</b>.</span></div>}
      {pesan && <div className={pesanGagal ? 'ds-action-error' : 'ds-inline-message'} role={pesanGagal ? 'alert' : 'status'}>{pesan}</div>}

      <div className="ds-kpi-grid ds-kpi-4">
        <KpiCard label="Sumber Terdaftar" value={data.sumber.length} note="Satu sumber per divisi" icon={Database} tone="blue" />
        <KpiCard label="Sumber Aktif" value={aktif} note="Siap dibaca" icon={RefreshCw} tone="green" />
        <KpiCard label="Perlu Perhatian" value={gagal} note={berhenti ? `${berhenti} sumber dihentikan` : 'Gagal atau berkas hilang'} icon={ShieldAlert} tone="red" />
        <KpiCard label="Sinkron Terakhir" value={terakhir ? terakhir.slice(11, 16) : '—'} note={formatDateTime(terakhir)} icon={RefreshCw} tone="teal" />
      </div>

      <p className="ds-table-note" role="status">
        Pengawas folder Excel: <b>{pengawas.hidup ? 'hidup' : 'nonaktif'}</b>
        {pengawas.hidup && pengawas.terakhir ? ` · aktivitas terakhir ${String(pengawas.terakhir).startsWith('galat') ? pengawas.terakhir : formatDateTime(pengawas.terakhir)}` : ''}
        {!pengawas.hidup ? ' (mode demo atau thread pengawas berhenti — data berubah hanya saat sinkron manual)' : ''}
      </p>

      <Card className="ds-section" aria-busy={loading || refreshing || undefined}>
        <div className="ds-card-head"><div><h2>Status sumber</h2><p>Plant {plant} · {data.sumber.length} sumber</p></div></div>
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead><tr><th>ID</th><th>Divisi</th><th>Berkas / Sheet</th><th>Status</th><th>Sinkron terakhir</th><th>Baris</th><th>Catatan</th><th>Aksi</th></tr></thead>
            <tbody>
              {data.sumber.map((s) => (
                <tr key={s.sumber_id}>
                  <td><code>{s.sumber_id}</code></td><td>{s.divisi}</td>
                  <td><b title={s.path || ''}>{String(s.path || '').split(/[/\\]/).pop()}</b><small>{s.sheet}</small>{s.status === 'berkas hilang' && <small className="ds-source-path">{s.path}</small>}</td>
                  <td>{s.sinkron_terakhir || s.status !== 'aktif' ? <StatusBadge status={s.status} /> : <Badge tone="neutral">Belum disinkron</Badge>}</td><td>{formatDateTime(s.sinkron_terakhir)}</td>
                  <td>{s.baris_terbaca || 0}</td><td>{s.pesan || '—'}</td>
                  <td><Button variant="secondary" onClick={() => sinkron(s.sumber_id)} disabled={Boolean(busy) || syncBusy || !canSync} aria-label={`Sinkronkan ${s.sumber_id}`}>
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
              <div key={l.id}><span className={`ds-log-dot ${l.karantina ? 'warn' : ''}`} /><div><b>{l.sumber_id}</b><small>{l.pesan}</small></div><span>{l.tambah || 0} baru · {l.ubah || 0} ubah{l.karantina ? ` · ${l.karantina} karantina` : ''}</span></div>
            ))}
            {!data.log.length && <p className="ds-muted-note">Belum ada riwayat ingest.</p>}
          </div>
        </Card>
        <Card>
          <div className="ds-card-head"><div><h2>Karantina</h2><p>Baris yang tidak dapat dipercaya</p></div></div>
          <div className="ds-log-list">
            {data.karantina.map((k) => (
              <div key={k.id}><span className="ds-log-dot warn" /><div><b>{k.sumber_id} · baris {k.baris_excel}</b><small>{k.alasan}{k.dibuat_pada ? ` · ${formatDateTime(k.dibuat_pada)}` : ''}</small></div></div>
            ))}
            {!data.karantina.length && <p className="ds-muted-note">Tidak ada baris karantina.</p>}
          </div>
        </Card>
      </div>
    </>
  )
}
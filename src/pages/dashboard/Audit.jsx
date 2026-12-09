import { FileClock } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import FilterBar from '../../components/dashboard/FilterBar'
import { Card, DemoBanner, EmptyState, ErrorState, formatDateTime, Loading, PageHeader } from '../../components/dashboard/ui'

export default function Audit() {
  const { plant, demo } = useDashboard()
  const { data, loading, error, reload } = useAsync(() => api.audit({ plant }), [plant])
  return (
    <>
      <PageHeader eyebrow="TATA KELOLA · AUDIT TRAIL" title="Audit Trail" description="Catatan login, absensi, CRUD, upload, dan sinkronisasi." />
      <FilterBar onRefresh={reload} loading={loading} showLine={false} showDate={false} showShift={false} />
      {demo && <DemoBanner />}
      <Card className="ds-section">
        {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : (
          <div className="ds-audit-list">
            {data.rows.map((a) => (
              <article key={a.id}>
                <span className="ds-audit-icon"><FileClock size={17} /></span>
                <div><b>{String(a.aksi).replaceAll('_', ' ')}</b><p>{a.rinci || '—'}</p></div>
                <div className="ds-audit-meta"><b>{a.pelaku}</b><span>{a.plant || 'Plant tidak tercatat'} · {formatDateTime(a.waktu)}</span></div>
              </article>
            ))}
            {!data.rows.length && <EmptyState title="Belum ada audit" />}
          </div>
        )}
      </Card>
    </>
  )
}
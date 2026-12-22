import { useEffect, useState } from 'react'
import { Download, FileClock, LogIn, Search, Settings, Upload, Users, Wrench } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { useDashboard } from '../../context/DashboardContext'
import FilterBar from '../../components/dashboard/FilterBar'
import { formatRinci } from '../../utils/formatRinci'
import { Button, Card, DemoBanner, EmptyState, ErrorState, formatDateTime, Loading, PageHeader, StaleNote } from '../../components/dashboard/ui'

const AKSI_LABEL = {
  login: 'Login berhasil',
  login_gagal: 'Login gagal',
  logout: 'Keluar',
  ganti_password: 'Ganti password',
  ubah_status_akun: 'Ubah status akun',
  tambah_kasus_manual: 'Tambah kasus manual',
  ubah_kasus_manual: 'Edit kasus manual',
  hapus_kasus_manual: 'Hapus kasus manual',
  ubah_kasus_excel: 'Koreksi kasus Excel',
  reset_kasus_excel: 'Reset koreksi Excel',
  ubah_status_kasus_manual: 'Ubah status kasus',
  ubah_status_kasus_excel: 'Ubah status kasus (koreksi Excel)',
  absensi: 'Ubah status absensi',
  konfirmasi_absensi: 'Konfirmasi absensi',
  buka_ulang_sesi: 'Buka ulang sesi absensi',
  commit_upload: 'Upload disimpan',
  rollback_upload: 'Upload dibatalkan',
  sinkronisasi: 'Sinkronisasi',
  rotasi_token_tv: 'Rotasi token TV',
}

// Kategori selaras dengan backend (KATEGORI_AUDIT di dashboard_api).
const KATEGORI_AKSI = {
  login: 'login', login_gagal: 'login', logout: 'login',
  tambah_kasus_manual: 'kasus', ubah_kasus_manual: 'kasus', hapus_kasus_manual: 'kasus',
  ubah_kasus_excel: 'kasus', reset_kasus_excel: 'kasus',
  ubah_status_kasus_manual: 'kasus', ubah_status_kasus_excel: 'kasus',
  absensi: 'absensi', konfirmasi_absensi: 'absensi', buka_ulang_sesi: 'absensi',
  commit_upload: 'upload', rollback_upload: 'upload',
}

const IKON_KATEGORI = {
  login: LogIn,
  kasus: Wrench,
  absensi: Users,
  upload: Upload,
  sistem: Settings,
}

const OPSI_KATEGORI = [
  ['semua', 'Semua kategori'],
  ['login', 'Login'],
  ['kasus', 'Kasus'],
  ['absensi', 'Absensi'],
  ['upload', 'Upload'],
  ['sistem', 'Sistem'],
]

export default function Audit() {
  const { plant, demo } = useDashboard()
  const [qInput, setQInput] = useState('')
  const q = useDebouncedValue(qInput)
  const [kategori, setKategori] = useState('')
  const [halaman, setHalaman] = useState(1)

  const [qSebelumnya, setQSebelumnya] = useState(q)
  if (q !== qSebelumnya) {
    setQSebelumnya(q)
    setHalaman(1)
  }

  const { data, loading, refreshing, error, reload } = useAsync(
    () => api.audit({ plant, q, kategori, page: halaman, per_page: 25 }),
    [plant, q, kategori, halaman],
  )

  const total = data?.total ?? (data?.rows || []).length
  const pages = data?.pages || 1
  useEffect(() => {
    if (!data || halaman <= pages) return undefined
    const tunda = setTimeout(() => setHalaman(pages), 0)
    return () => clearTimeout(tunda)
  }, [data, halaman, pages])

  const rows = data?.rows || []
  const adaFilter = Boolean(q || kategori)

  return (
    <>
      <PageHeader eyebrow="TATA KELOLA · AUDIT TRAIL" title="Audit Trail" description="Catatan login, absensi, CRUD, upload, dan sinkronisasi — khusus admin plant." />
      <FilterBar onRefresh={reload} loading={loading || refreshing} showLine={false} showDate={false} showShift={false} />
      {demo && <DemoBanner />}
      {error && data && (
        <StaleNote label="Audit" error={error} onRetry={reload} />
      )}
      <Card className="ds-section" aria-busy={loading || refreshing || undefined}>
        <div className="ds-audit-tools">
          <label className="ds-search">
            <Search size={16} aria-hidden="true" />
            <input
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Cari pelaku, aksi, atau rincian…"
              aria-label="Cari audit"
            />
          </label>
          <select
            value={kategori}
            onChange={(e) => { setKategori(e.target.value); setHalaman(1) }}
            aria-label="Filter kategori audit"
          >
            {OPSI_KATEGORI.map(([nilai, label]) => (
              <option key={nilai} value={nilai === 'semua' ? '' : nilai}>{label}</option>
            ))}
          </select>
          <a
            className="ds-btn ds-btn-secondary"
            title="Maksimal 5000 baris terbaru sesuai filter aktif"
            href={`/api/dashboard/audit/export?plant=${encodeURIComponent(plant)}${kategori ? `&kategori=${encodeURIComponent(kategori)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
          >
            <Download size={16} aria-hidden="true" /> Unduh CSV
          </a>
          {refreshing && <span className="ds-refreshing-note" role="status">Memuat ulang…</span>}
        </div>

        {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : (
          <>
            <div className="ds-audit-list">
              {rows.map((a) => {
                const kat = KATEGORI_AKSI[a.aksi] || 'sistem'
                const Ikon = IKON_KATEGORI[kat] || FileClock
                return (
                  <article key={a.id}>
                    <span className={`ds-audit-icon kategori-${kat}${a.aksi === 'login_gagal' ? ' kategori-gagal' : ''}`}>
                      <Ikon size={17} aria-hidden="true" />
                    </span>
                    <div>
                      <b>{AKSI_LABEL[a.aksi] || String(a.aksi).replaceAll('_', ' ')}</b>
                      <p>{formatRinci(a.rinci)}</p>
                    </div>
                    <div className="ds-audit-meta">
                      <b>{a.pelaku}</b>
                      <span>{a.plant || 'Plant tidak dikenal'} · {formatDateTime(a.waktu)}</span>
                    </div>
                  </article>
                )
              })}
              {!rows.length && (
                <EmptyState
                  title={adaFilter ? 'Tidak ada audit yang cocok' : 'Belum ada audit'}
                  message={adaFilter ? 'Coba kata kunci atau kategori lain.' : undefined}
                />
              )}
            </div>
            <div className="ds-pagination">
              <span>{total} catatan · halaman {halaman} dari {pages}</span>
              <div>
                <Button variant="secondary" disabled={halaman <= 1} onClick={() => setHalaman((h) => h - 1)}>Sebelumnya</Button>
                <Button variant="secondary" disabled={halaman >= pages} onClick={() => setHalaman((h) => h + 1)}>Berikutnya</Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </>
  )
}

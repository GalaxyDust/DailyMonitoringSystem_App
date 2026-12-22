import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, UploadCloud } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useDashboard } from '../../context/DashboardContext'
import { PILARS, ROLE_ADMIN } from '../../constants'
import FilterBar from '../../components/dashboard/FilterBar'
import { Button, Card, ConfirmModal, DemoBanner, EmptyState, ErrorState, Field, formatDateTime, Loading, PageHeader, StaleNote, StatusBadge } from '../../components/dashboard/ui'

export default function Upload() {
  const { user } = useAuth()
  const { plant, demo } = useDashboard()
  const [divisi, setDivisi] = useState('she')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [sukses, setSukses] = useState('')
  const [rollbackTarget, setRollbackTarget] = useState(null)
  const [rollbackBusy, setRollbackBusy] = useState(false)
  const [aksiError, setAksiError] = useState('')
  const inputRef = useRef(null)
  const riwayat = useAsync(() => api.uploadList({ plant }), [plant])
  const master = useAsync(() => api.masterLine({ plant }), [plant])
  const [dragAktif, setDragAktif] = useState(false)

  async function pratinjau(e) {
    e.preventDefault()
    if (!file) return setError('Pilih file Excel atau CSV terlebih dahulu.')
    setBusy('preview'); setError(''); setPreview(null)
    const form = new FormData()
    form.append('plant', plant); form.append('divisi', divisi); form.append('file', file)
    try { setPreview(await api.uploadPreview(form)) }
    catch (err) { setError(err.message) } finally { setBusy('') }
  }

  async function commit() {
    if (busy) return
    setBusy('commit'); setError('')
    try {
      const jumlah = preview.valid
      await api.uploadCommit(preview.batch_id)
      setPreview(null); setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      setSukses(`${jumlah} baris berhasil disimpan sebagai data Upload.`)
      riwayat.reload()
    } catch (err) {
      setError(err.message)
      if (err.message.includes('pratinjau ulang')) setPreview(null)
    } finally { setBusy('') }
  }

  async function rollback() {
    if (!rollbackTarget) return
    setRollbackBusy(true); setAksiError('')
    try {
      await api.uploadRollback(rollbackTarget.id)
      setSukses(`Batch ${rollbackTarget.nama_file} dibatalkan; baris hasil upload disembunyikan.`)
      setRollbackTarget(null)
      riwayat.reload()
    } catch (err) { setAksiError(err.message) } finally { setRollbackBusy(false) }
  }

  function pilihFile(fileBaru) {
    setSukses('')
    if (!fileBaru) { setFile(null); return }
    const ext = fileBaru.name.split('.').pop()?.toLowerCase()
    if (!['xlsx', 'csv'].includes(ext)) {
      setError('Format file harus .xlsx atau .csv.')
      setFile(null)
      return
    }
    if (fileBaru.size > 6 * 1024 * 1024) {
      setError('Ukuran file maksimal 6 MB.')
      setFile(null)
      return
    }
    setError('')
    setFile(fileBaru)
    setPreview(null)
  }

  function template() {
    const d = new Date()
    const hariIni = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const csv = 'tanggal,shift,line,lbn,masalah,sebab,tindakan,pic,due,status\n' +
      `${hariIni},1,${master.data?.lines?.[0] || 'Line 9'},LBN-01,Contoh problem,Akar masalah,Rencana tindakan,Budi,${hariIni},OPEN\n`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = 'template-dms.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <>
      <PageHeader eyebrow="INTEGRASI DATA · UPLOAD CADANGAN" title="Upload Data Cadangan" description="Gunakan ketika integrasi Excel bermasalah. File divalidasi dan dipratinjau sebelum disimpan." />
      <FilterBar onRefresh={riwayat.reload} loading={riwayat.loading || riwayat.refreshing} showLine={false} showDate={false} showShift={false} />
      {demo && <DemoBanner />}
      {aksiError && <div className="ds-action-error" role="alert">{aksiError}</div>}
      {sukses && <div className="ds-inline-message" role="status">{sukses}</div>}

      <div className="ds-upload-layout">
        <Card>
          <div className="ds-card-head"><div><h2>Pilih file</h2><p>Format .xlsx atau .csv · maksimal 6 MB · 1.000 baris</p></div>
            <Button variant="secondary" onClick={template}><Download size={16} /> Template CSV</Button>
          </div>
          <form onSubmit={pratinjau} className="ds-upload-form">
            <Field label="Pilar tujuan"><select value={divisi} onChange={(e) => { setDivisi(e.target.value); setSukses('') }}>{PILARS.map((p) => <option key={p.key} value={p.key}>{p.nama}</option>)}</select></Field>
            <label
              className={`ds-dropzone ${file ? 'has-file' : ''} ${dragAktif ? 'drag-over' : ''}`}
              tabIndex={0}
              role="button"
              aria-label="Pilih file Excel atau CSV untuk diunggah"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click() }
              }}
              onDragOver={(e) => { e.preventDefault(); setDragAktif(true) }}
              onDragLeave={() => setDragAktif(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragAktif(false)
                const jatuhan = e.dataTransfer.files?.[0]
                if (jatuhan) pilihFile(jatuhan)
              }}
            >
              <input ref={inputRef} type="file" accept=".xlsx,.csv" onChange={(e) => pilihFile(e.target.files?.[0] || null)} />
              <UploadCloud size={32} />
              <b>{file ? file.name : 'Klik atau tekan Enter untuk memilih file'}</b>
              <span>{file ? `${(file.size / 1024).toFixed(1)} KB · siap divalidasi` : 'Kolom wajib: tanggal, line, dan problem/masalah · atau jatuhkan file di sini'}</span>
            </label>
            {error && <div className="ds-form-error">{error}</div>}
            <Button type="submit" disabled={!file || busy === 'preview'}>{busy === 'preview' ? 'Memvalidasi…' : 'Validasi & pratinjau'}</Button>
          </form>
        </Card>

        <Card>
          <h2>Alur aman</h2>
          <ol className="ds-steps-list">
            <li><b>Validasi</b><span>Header, tanggal, status, dan baris wajib diperiksa.</span></li>
            <li><b>Pratinjau</b><span>Tidak ada data masuk sebelum Anda menekan simpan.</span></li>
            <li><b>Sumber tercatat</b><span>Data diberi label Upload dan nomor batch.</span></li>
            <li><b>Bisa dibatalkan</b><span>Admin/PDCA dapat rollback satu batch.</span></li>
          </ol>
        </Card>
      </div>

      {preview && (
        <Card className="ds-section">
          <div className="ds-card-head"><div><h2>Pratinjau impor</h2><p>{preview.valid} valid · {preview.invalid} bermasalah dari {preview.total} baris</p></div>
            <Button onClick={commit} disabled={!preview.valid || busy === 'commit'}>{busy === 'commit' ? 'Menyimpan…' : `Simpan ${preview.valid} baris`}</Button>
          </div>
          <div className="ds-table-wrap"><table className="ds-table">
            <thead><tr><th>Tanggal</th><th>Line</th><th>LBN</th><th>Problem</th><th>PIC</th><th>Status</th></tr></thead>
            <tbody>{preview.preview.map((r, i) => <tr key={i}><td>{r.tanggal}</td><td>{r.line}</td><td>{r.lbn}</td><td>{r.masalah}</td><td>{r.pic}</td><td><StatusBadge status={r.status} /></td></tr>)}</tbody>
          </table></div>
          {preview.errors.length > 0 && <div className="ds-upload-errors"><b>Baris bermasalah</b>{preview.errors.map((e) => <span key={e.baris}>Baris {e.baris}: {e.alasan}</span>)}</div>}
          {preview.valid > (preview.preview_ditampilkan ?? preview.preview.length) && (
            <p className="ds-muted-note">Pratinjau menampilkan {preview.preview_ditampilkan ?? preview.preview.length} baris pertama dari {preview.valid} baris valid.</p>
          )}
          {preview.invalid > preview.errors.length && (
            <p className="ds-muted-note">Menampilkan {preview.errors.length} dari {preview.invalid} baris bermasalah.</p>
          )}
        </Card>
      )}

      {riwayat.error && riwayat.data && (
        <StaleNote label="Riwayat" error={riwayat.error} onRetry={() => riwayat.reload()} />
      )}

      <Card className="ds-section" aria-busy={riwayat.loading || riwayat.refreshing || undefined}>
        <div className="ds-card-head"><div><h2>Riwayat upload</h2><p>30 batch terakhir pada plant {plant}</p></div></div>
        {riwayat.loading && !riwayat.data ? <Loading label="Memuat riwayat upload…" /> : riwayat.error && !riwayat.data ? <ErrorState message={riwayat.error} onRetry={riwayat.reload} /> : (
          <div className="ds-table-wrap"><table className="ds-table">
            <thead><tr><th>Waktu</th><th>File</th><th>Pilar</th><th>Status</th><th>Valid</th><th>Invalid</th><th>Oleh</th><th>Aksi</th></tr></thead>
            <tbody>
              {(riwayat.data?.rows || []).map((b) => (
                <tr key={b.id}><td>{formatDateTime(b.dibuat_pada)}</td><td><FileSpreadsheet size={14} /> {b.nama_file}</td><td>{b.divisi}</td><td><StatusBadge status={b.status} /></td><td>{b.valid}</td><td>{b.invalid}</td><td>{b.dibuat_oleh}</td>
                  <td>{b.status === 'committed' ? (ROLE_ADMIN.includes(user.role) ? <Button variant="danger-ghost" onClick={() => setRollbackTarget(b)} disabled={rollbackBusy}>Rollback</Button> : <span className="ds-muted-note">Admin saja</span>) : null}</td>
                </tr>
              ))}
              {!riwayat.data?.rows?.length && <tr><td colSpan="8"><EmptyState title="Belum ada upload" /></td></tr>}
            </tbody>
          </table></div>
        )}
      </Card>
      {rollbackTarget && (
        <ConfirmModal
          title="Batalkan batch upload?"
          message={`Seluruh baris dari "${rollbackTarget.nama_file}" akan disembunyikan dari laporan. Batch dan jejak audit tetap tersimpan.`}
          confirmLabel="Rollback batch"
          busy={rollbackBusy}
          onClose={() => { if (!rollbackBusy) setRollbackTarget(null) }}
          onConfirm={rollback}
        />
      )}
    </>
  )
}

import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Eye, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import { PILARS } from '../../constants'
import FilterBar from '../../components/dashboard/FilterBar'
import { Badge, Button, Card, ConfirmModal, DemoBanner, EmptyState, ErrorState, Field, formatDate, Loading, Modal, PageHeader, SourceBadge } from '../../components/dashboard/ui'

const KOSONG = {
  plant: 'Snack', line: 'Line 9', divisi: 'she', tanggal: '', shift: '1', lbn: '',
  masalah: '', sebab: '', tindakan: '', pic: '', due: '', status: 'OPEN', progress: '',
  kategori: '', prioritas: '', dt_min: '',
}

export default function Cases() {
  const { plant, line, tanggal, shift, demo } = useDashboard()
  const [params] = useSearchParams()
  const divisiUrl = params.get('divisi') || ''
  const qUrl = params.get('q') || ''
  const [divisi, setDivisi] = useState(divisiUrl)
  const [status, setStatus] = useState('')
  const [q, setQ] = useState(qUrl)
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(KOSONG)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [hapusTarget, setHapusTarget] = useState(null)
  const [menghapus, setMenghapus] = useState(false)
  const [resetTarget, setResetTarget] = useState(null)
  const [mereset, setMereset] = useState(false)
  const [quickBusy, setQuickBusy] = useState('')
  const [aksiError, setAksiError] = useState('')
  const [sukses, setSukses] = useState('')

  // Tautan pilar dari Ringkasan/KPI harus tetap bekerja saat halaman kasus
  // sudah terbuka, bukan hanya saat komponen pertama kali dimuat.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setDivisi(divisiUrl) }, [divisiUrl])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setQ(qUrl) }, [qUrl])

  // Reset halaman saat filter berubah.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setPage(1) }, [plant, line, tanggal, shift, divisi, status, q])

  const { data, loading, error, reload } = useAsync(
    () => api.kasus({ plant, line, tanggal, shift, divisi, status, q, page, per_page: 20 }),
    [plant, line, tanggal, shift, divisi, status, q, page],
  )
  const master = useAsync(() => api.masterLine({ plant }), [plant])
  const linePilihan = master.data?.lines || []

  function bukaTambah() {
    const lineAwal = line !== '*' ? line : (linePilihan[0] || '')
    setForm({ ...KOSONG, plant, tanggal, line: lineAwal, shift: shift === '*' ? '1' : shift })
    setFormError('')
    setModal({ mode: 'tambah' })
  }

  function bukaEdit(row) {
    setForm({
      ...KOSONG, ...row, id: row.id, kunci: row.kunci, plant: row.plant, line: row.line,
      kategori: row.extras?.kategori || '', prioritas: row.extras?.prioritas || '',
      dt_min: row.extras?.dt_min || '',
    })
    setFormError('')
    const mode = row.sumber === 'excel' ? 'override' : row.editable ? 'edit' : 'lihat'
    setModal({ mode, row })
  }

  async function simpan(e) {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      if (modal.mode === 'override') {
        await api.ubahKasusExcel(form.kunci, form)
        setSukses('Koreksi web tersimpan. Workbook Excel tidak diubah dan koreksi tetap bertahan saat sync berikutnya.')
      } else if (modal.mode === 'edit') {
        await api.ubahKasus(String(form.id).split(':')[1], form)
        setSukses('Perubahan kasus manual tersimpan.')
      } else {
        await api.tambahKasus(form)
        setSukses('Kasus manual berhasil ditambahkan.')
      }
      setModal(null)
      setAksiError('')
      reload()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function hapus() {
    if (!hapusTarget) return
    setMenghapus(true)
    setAksiError('')
    try {
      await api.hapusKasus(String(hapusTarget.id).split(':')[1])
      setSukses('Kasus manual disembunyikan dari laporan.')
      setHapusTarget(null)
      reload()
    } catch (err) {
      setAksiError(err.message)
    } finally {
      setMenghapus(false)
    }
  }

  async function resetOverride() {
    if (!resetTarget) return
    setMereset(true)
    setAksiError('')
    try {
      await api.resetKasusExcel(resetTarget.kunci)
      if (modal?.row?.kunci === resetTarget.kunci) setModal(null)
      setSukses('Baris dikembalikan ke nilai Excel aslinya.')
      setResetTarget(null)
      reload()
    } catch (err) {
      setAksiError(err.message)
    } finally {
      setMereset(false)
    }
  }

  async function ubahStatus(row, nilai) {
    if (!nilai || nilai === row.status) return
    setQuickBusy(row.id)
    setAksiError('')
    try {
      const hasil = await api.ubahStatusKasus(row.id, nilai)
      setSukses(hasil.overridden
        ? `Status ${nilai} tersimpan sebagai koreksi web untuk baris Excel ini.`
        : `Status ${nilai} diperbarui.`)
      reload()
    } catch (err) {
      setAksiError(err.message)
      reload()
    } finally {
      setQuickBusy('')
    }
  }

  const readonly = modal?.mode === 'lihat'
  const overrideMode = modal?.mode === 'override'
  const identityLocked = overrideMode
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const judulModal = modal?.mode === 'tambah'
    ? 'Tambah Kasus Manual'
    : modal?.mode === 'override'
      ? 'Koreksi Data Excel'
      : modal?.mode === 'edit' ? 'Edit Kasus Manual' : 'Detail Kasus'

  return (
    <>
      <PageHeader
        eyebrow="OPERASIONAL · DATA KASUS"
        title="Data Kasus"
        description="Excel tetap sumber utama. PDCA (Admin) dan TL dapat mengoreksi baris Excel langsung dari web; koreksi disimpan sebagai lapisan edit dan tidak menimpa workbook."
        actions={<Button onClick={bukaTambah} disabled={!linePilihan.length} title={linePilihan.length ? undefined : 'Master line belum tersedia'}><Plus size={17} /> Tambah kasus manual</Button>}
      />
      <FilterBar onRefresh={reload} loading={loading} />
      {demo && <DemoBanner />}
      {aksiError && <div className="ds-action-error" role="alert">{aksiError}</div>}
      {sukses && <div className="ds-inline-message" role="status">{sukses}</div>}

      <Card className="ds-section">
        <div className="ds-table-toolbar">
          <label className="ds-search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari problem, LBN, PIC…" aria-label="Cari kasus" /></label>
          <select value={divisi} onChange={(e) => setDivisi(e.target.value)} aria-label="Filter pilar">
            <option value="">Semua pilar</option>
            {PILARS.map((p) => <option key={p.key} value={p.key}>{p.nama}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
            <option value="">Semua status</option>
            <option value="OPEN">Open</option><option value="PROGRESS">Progress</option><option value="CLOSE">Close</option>
          </select>
        </div>
        {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : (
          <>
            <div className="ds-table-wrap">
              <table className="ds-table ds-table-kasus">
                <thead><tr><th>Problem</th><th>Pilar</th><th>Line / Shift</th><th>PIC</th><th>Tenggat</th><th>Status</th><th>Sumber</th><th>Aksi</th></tr></thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="ds-problem"><b>{r.masalah}</b><small>{r.lbn} · {formatDate(r.tanggal)}</small></td>
                      <td>{PILARS.find((p) => p.key === r.divisi)?.short || r.divisi}</td>
                      <td>{r.line === '*' ? 'Semua line' : r.line}<small>{['*', 'All'].includes(r.shift) ? 'Semua shift' : `Shift ${r.shift}`}</small></td>
                      <td>{r.pic}</td><td>{formatDate(r.due)}</td>
                      <td>
                        <select
                          className={`ds-status-select status-${String(r.status).toLowerCase()}`}
                          value={r.status}
                          onChange={(e) => ubahStatus(r, e.target.value)}
                          disabled={quickBusy === r.id}
                          aria-label={`Ubah status kasus ${r.masalah}`}
                          title="Ubah status langsung dari tabel"
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="PROGRESS">PROGRESS</option>
                          <option value="CLOSE">CLOSE</option>
                        </select>
                        {quickBusy === r.id && <span className="ds-status-saving">menyimpan…</span>}
                      </td>
                      <td>
                        <div className="ds-source-cell">
                          <SourceBadge source={r.sumber} />
                          {r.overridden && <Badge tone="warning">Koreksi web</Badge>}
                        </div>
                      </td>
                      <td>
                        <div className="ds-row-actions">
                          <button onClick={() => bukaEdit(r)} title={r.sumber === 'excel' ? 'Koreksi baris Excel' : 'Edit'} aria-label={`${r.sumber === 'excel' ? 'Koreksi' : 'Edit'} kasus ${r.masalah}`}>{r.editable ? <Pencil size={15} /> : <Eye size={15} />}</button>
                          {r.overridden && <button onClick={() => setResetTarget(r)} title="Kembalikan ke nilai Excel" aria-label={`Kembalikan kasus ${r.masalah} ke Excel`}><RotateCcw size={15} /></button>}
                          {r.mode === 'manual' && <button className="danger" onClick={() => setHapusTarget(r)} title="Hapus" aria-label={`Hapus kasus ${r.masalah}`} disabled={menghapus}><Trash2 size={15} /></button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!data.rows.length && <tr><td colSpan="8"><EmptyState title="Tidak ada kasus" message="Ubah filter atau tambah kasus manual." /></td></tr>}
                </tbody>
              </table>
            </div>
            <div className="ds-pagination">
              <span>{data.total} kasus · halaman {data.page} dari {data.pages}</span>
              <div><Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Sebelumnya</Button><Button variant="secondary" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Berikutnya</Button></div>
            </div>
          </>
        )}
      </Card>

      {hapusTarget && (
        <ConfirmModal
          title="Hapus kasus manual?"
          message={`Kasus "${hapusTarget.masalah}" akan disembunyikan dari laporan. Jejak penghapusan tetap tersimpan pada audit.`}
          confirmLabel="Hapus kasus"
          busy={menghapus}
          onClose={() => { if (!menghapus) setHapusTarget(null) }}
          onConfirm={hapus}
        />
      )}

      {resetTarget && (
        <ConfirmModal
          title="Kembalikan ke nilai Excel?"
          message={`Koreksi web pada "${resetTarget.masalah}" akan dihapus. Baris kembali menampilkan nilai dari workbook sumber; audit reset tetap tersimpan.`}
          confirmLabel="Kembalikan ke Excel"
          tone="primary"
          busy={mereset}
          onClose={() => { if (!mereset) setResetTarget(null) }}
          onConfirm={resetOverride}
        />
      )}

      {modal && (
        <Modal
          title={judulModal}
          onClose={() => setModal(null)}
          footer={!readonly && (
            <>
              {overrideMode && modal.row?.overridden && (
                <Button
                  variant="secondary"
                  onClick={() => { setResetTarget(modal.row); setModal(null) }}
                  disabled={saving}
                >
                  <RotateCcw size={15} /> Kembalikan ke Excel
                </Button>
              )}
              <Button variant="secondary" onClick={() => setModal(null)}>Batal</Button>
              <Button onClick={simpan} disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</Button>
            </>
          )}
        >
          <form className="ds-form-grid" onSubmit={simpan}>
            {formError && <div className="ds-form-error">{formError}</div>}
            {overrideMode && (
              <p className="ds-form-note ds-override-note">
                Perubahan disimpan di DMS sebagai koreksi web. File Excel tidak diubah dan sync berikutnya tidak menimpa koreksi ini.
              </p>
            )}
            {overrideMode && form.overridden && (
              <p className="ds-form-note">
                Koreksi terakhir oleh <b>{form.override_oleh || 'pengguna'}</b>
                {form.override_pada ? ` pada ${form.override_pada}` : ''}. Gunakan “Kembalikan ke Excel” untuk membatalkan.
              </p>
            )}
            <Field label="Problem / masalah"><textarea required disabled={readonly} value={form.masalah} onChange={set('masalah')} rows="2" /></Field>
            <div className="ds-form-row">
              <Field label="Pilar"><select disabled={readonly || identityLocked} value={form.divisi} onChange={set('divisi')}>{PILARS.map((p) => <option key={p.key} value={p.key}>{p.nama}</option>)}</select></Field>
              <Field label="Status"><select disabled={readonly} value={form.status} onChange={set('status')}><option>OPEN</option><option>PROGRESS</option><option>CLOSE</option></select></Field>
            </div>
            <div className="ds-form-row three">
              <Field label="Tanggal"><input type="date" disabled={readonly || identityLocked} value={form.tanggal} onChange={set('tanggal')} /></Field>
              <Field label="Line"><select required disabled={readonly || identityLocked || !linePilihan.length} value={form.line} onChange={set('line')}>
                {form.line === '*' && <option value="*">Semua line (workbook)</option>}
                {form.line !== '*' && !linePilihan.includes(form.line) && form.line && <option value={form.line}>{form.line} (di luar master)</option>}
                {linePilihan.map((nama) => <option key={nama} value={nama}>{nama}</option>)}
              </select></Field>
              <Field label="Shift"><select disabled={readonly || identityLocked} value={form.shift} onChange={set('shift')}>
                {!['1', '2', '3'].includes(String(form.shift)) && form.shift && <option value={form.shift}>{form.shift} (dari Excel)</option>}
                <option>1</option><option>2</option><option>3</option>
              </select></Field>
            </div>
            <div className="ds-form-row">
              <Field label="LBN / Mesin"><input disabled={readonly} value={form.lbn} onChange={set('lbn')} /></Field>
              <Field label="PIC"><input disabled={readonly} value={form.pic} onChange={set('pic')} /></Field>
            </div>
            <Field label="Root cause"><textarea disabled={readonly} value={form.sebab} onChange={set('sebab')} rows="2" /></Field>
            <Field label="Action plan"><textarea disabled={readonly} value={form.tindakan} onChange={set('tindakan')} rows="2" /></Field>
            {form.divisi === 'she' && (
              <>
                <div className="ds-form-row three">
                  <Field label="Kategori SHE"><input disabled={readonly} value={form.kategori} onChange={set('kategori')} /></Field>
                  <Field label="Kategori masalah"><input disabled value={form.extras?.category_problem || '—'} /></Field>
                  <Field label="Near miss"><input disabled value={form.extras?.near_miss || '—'} /></Field>
                </div>
                <div className="ds-form-row">
                  <Field label="Jenis paparan"><input disabled value={form.extras?.jenis_paparan || '—'} /></Field>
                  <Field label="Kelompok operator"><input disabled value={form.extras?.operator || '—'} /></Field>
                </div>
                <p className="ds-form-note">Near miss, jenis paparan, dan kelompok operator adalah klasifikasi bantu dari teks Excel. Kolom asli workbook tidak diubah.</p>
              </>
            )}
            <div className={form.divisi === 'she' ? 'ds-form-row' : 'ds-form-row three'}>
              <Field label="Due date"><input type="date" disabled={readonly} value={form.due || ''} onChange={set('due')} /></Field>
              {form.divisi !== 'she' && <Field label="Kategori"><input disabled={readonly} value={form.kategori} onChange={set('kategori')} /></Field>}
              <Field label="Prioritas"><input disabled={readonly} value={form.prioritas} onChange={set('prioritas')} /></Field>
            </div>
            {form.divisi === 'produksi' && <Field label="Downtime (menit)"><input type="number" min="0" disabled={readonly} value={form.dt_min} onChange={set('dt_min')} /></Field>}
            <Field label="Progress / catatan"><textarea disabled={readonly} value={form.progress} onChange={set('progress')} rows="2" /></Field>
            {overrideMode && <p className="ds-form-note">Tanggal, pilar, line, dan shift dikunci agar baris tetap cocok dengan kunci Excel. Problem, root cause, action, PIC, due, status, progress, dan atribut utama lain dapat dikoreksi; klasifikasi bantu dari Excel tetap ditampilkan sebagai referensi.</p>}
          </form>
        </Modal>
      )}
    </>
  )
}

import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import { PILARS } from '../../constants'
import FilterBar from '../../components/dashboard/FilterBar'
import { Button, Card, ConfirmModal, DemoBanner, EmptyState, ErrorState, Field, formatDate, Loading, Modal, PageHeader, SourceBadge, StatusBadge } from '../../components/dashboard/ui'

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
      ...KOSONG, ...row, id: row.id, plant: row.plant, line: row.line,
      kategori: row.extras?.kategori || '', prioritas: row.extras?.prioritas || '',
      dt_min: row.extras?.dt_min || '',
    })
    setFormError('')
    setModal({ mode: row.editable ? 'edit' : 'lihat', row })
  }

  async function simpan(e) {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      if (modal.mode === 'edit') await api.ubahKasus(String(form.id).split(':')[1], form)
      else await api.tambahKasus(form)
      setModal(null)
      setSukses(modal.mode === 'edit' ? 'Perubahan kasus manual tersimpan.' : 'Kasus manual berhasil ditambahkan.')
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

  const readonly = modal?.mode === 'lihat'
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  return (
    <>
      <PageHeader
        eyebrow="OPERASIONAL · DATA KASUS"
        title="Data Kasus"
        description="Data Excel bersifat baca-saja. Input manual dan upload tetap membawa label sumber."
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
                      <td><StatusBadge status={r.status} /></td><td><SourceBadge source={r.sumber} /></td>
                      <td>
                        <div className="ds-row-actions">
                          <button onClick={() => bukaEdit(r)} title={r.editable ? 'Edit' : 'Lihat detail'} aria-label={`${r.editable ? 'Edit' : 'Lihat'} kasus ${r.masalah}`}>{r.editable ? <Pencil size={15} /> : <Eye size={15} />}</button>
                          {r.editable && <button className="danger" onClick={() => setHapusTarget(r)} title="Hapus" aria-label={`Hapus kasus ${r.masalah}`} disabled={menghapus}><Trash2 size={15} /></button>}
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

      {modal && (
        <Modal
          title={modal.mode === 'tambah' ? 'Tambah Kasus Manual' : modal.mode === 'edit' ? 'Edit Kasus Manual' : 'Detail Kasus'}
          onClose={() => setModal(null)}
          footer={!readonly && <><Button variant="secondary" onClick={() => setModal(null)}>Batal</Button><Button onClick={simpan} disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</Button></>}
        >
          <form className="ds-form-grid" onSubmit={simpan}>
            {formError && <div className="ds-form-error">{formError}</div>}
            <Field label="Problem / masalah"><textarea required disabled={readonly} value={form.masalah} onChange={set('masalah')} rows="2" /></Field>
            <div className="ds-form-row">
              <Field label="Pilar"><select disabled={readonly} value={form.divisi} onChange={set('divisi')}>{PILARS.map((p) => <option key={p.key} value={p.key}>{p.nama}</option>)}</select></Field>
              <Field label="Status"><select disabled={readonly} value={form.status} onChange={set('status')}><option>OPEN</option><option>PROGRESS</option><option>CLOSE</option></select></Field>
            </div>
            <div className="ds-form-row three">
              <Field label="Tanggal"><input type="date" disabled={readonly} value={form.tanggal} onChange={set('tanggal')} /></Field>
              <Field label="Line"><select required disabled={readonly || !linePilihan.length} value={form.line} onChange={set('line')}>
                {form.line === '*' && <option value="*">Semua line (workbook)</option>}
                {form.line !== '*' && !linePilihan.includes(form.line) && form.line && <option value={form.line}>{form.line} (di luar master)</option>}
                {linePilihan.map((nama) => <option key={nama} value={nama}>{nama}</option>)}
              </select></Field>
              <Field label="Shift"><select disabled={readonly} value={form.shift} onChange={set('shift')}>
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
                  <Field label="Kategori SHE"><input disabled value={form.extras?.kategori || '—'} /></Field>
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
            <div className="ds-form-row three">
              <Field label="Due date"><input type="date" disabled={readonly} value={form.due || ''} onChange={set('due')} /></Field>
              <Field label="Kategori"><input disabled={readonly} value={form.kategori} onChange={set('kategori')} /></Field>
              <Field label="Prioritas"><input disabled={readonly} value={form.prioritas} onChange={set('prioritas')} /></Field>
            </div>
            {form.divisi === 'produksi' && <Field label="Downtime (menit)"><input type="number" min="0" disabled={readonly} value={form.dt_min} onChange={set('dt_min')} /></Field>}
            <Field label="Progress / catatan"><textarea disabled={readonly} value={form.progress} onChange={set('progress')} rows="2" /></Field>
            {readonly && <p className="ds-form-note">Data dari Excel tidak dapat diedit di dashboard. Koreksi dilakukan pada workbook sumber.</p>}
          </form>
        </Modal>
      )}
    </>
  )
}
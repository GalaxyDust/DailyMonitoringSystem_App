import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, CheckCircle2, ExternalLink, LockKeyhole, Monitor, RotateCcw, Search, Users } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { ROLE_ADMIN, shiftBerjalan, tanggalLokal } from '../../constants'
import { useAuth } from '../../context/AuthContext'
import { useDashboard } from '../../context/DashboardContext'
import FilterBar from '../../components/dashboard/FilterBar'
import { Badge, Button, Card, ConfirmModal, CopyButton, DemoBanner, EmptyState, ErrorState, Field, formatDate, KpiCard, Loading, Modal, PageHeader, StaleNote } from '../../components/dashboard/ui'

const SIKLUS = ['hadir', 'sakit', 'izin', 'dinas luar', 'alpa', 'terlambat', 'belum pasti']
const LABEL = {
  hadir: 'Hadir', sakit: 'Sakit', izin: 'Izin', alpa: 'Alpa',
  terlambat: 'Terlambat', 'dinas luar': 'Dinas luar', 'belum pasti': 'Belum pasti',
}
const STATUS_INFO = {
  hadir: 'Masuk dan bekerja seperti jadwal',
  sakit: 'Tidak masuk karena sakit',
  izin: 'Tidak masuk dengan izin',
  'dinas luar': 'Bekerja di luar area produksi',
  alpa: 'Tidak hadir tanpa keterangan',
  terlambat: 'Masuk melewati jadwal shift',
  'belum pasti': 'Belum ada keterangan',
}

function formatTanggalWaktu(nilai) {
  if (!nilai) return '—'
  const [tgl, waktu] = String(nilai).split(/[ T]/)
  const tglFmt = formatDate(tgl)
  return waktu ? `${tglFmt} · ${waktu.slice(0, 5)} WIB` : tglFmt
}

function hitungSisa(batasTeks, sekarang) {
  if (!batasTeks) return ''
  const batas = new Date(String(batasTeks).replace(' ', 'T'))
  if (Number.isNaN(batas.getTime())) return ''
  const sisa = batas - sekarang
  if (sisa <= 0) return 'kedaluwarsa'
  const menit = Math.floor(sisa / 60000)
  if (menit >= 60) return `sisa ${Math.floor(menit / 60)}j ${menit % 60}m`
  if (menit >= 1) return `sisa ${menit}m`
  return 'sisa <1m'
}

export default function Attendance() {
  const { user } = useAuth()
  const { plant, line, setLine, setShift, tanggal, shift, demo } = useDashboard()
  // Absensi terikat satu shift; gunakan shift berjalan saat filter masih '*'.
  const sekarang = new Date()
  const tanggalHariIni = tanggalLokal(sekarang)
  const qrHariIni = tanggal === tanggalHariIni
  const shiftAwal = qrHariIni ? shiftBerjalan(sekarang) : '1'
  const shiftSesi = shift === '*' ? shiftAwal : shift
  const { data, loading, refreshing, error, reload } = useAsync(
    () => api.absensi({ plant, line, tanggal, shift: shiftSesi }), [plant, line, tanggal, shiftSesi],
  )
  const master = useAsync(() => api.masterLine({ plant }), [plant])
  const [busy, setBusy] = useState('')
  const [buka, setBuka] = useState(false)
  const [konfirmasiBuka, setKonfirmasiBuka] = useState(false)
  const [alasan, setAlasan] = useState('')
  const [aksiError, setAksiError] = useState('')
  const [modalError, setModalError] = useState('')
  const [sukses, setSukses] = useState('')
  const [editNama, setEditNama] = useState(null)
  const [statusBaru, setStatusBaru] = useState('hadir')
  const [cari, setCari] = useState('')
  const [filterStatus, setFilterStatus] = useState('semua')
  const [sekarangTick, setSekarangTick] = useState(() => new Date())
  const qrSudahDimuatUlang = useRef('')

  useEffect(() => {
    if (qrHariIni && shift === '*') setShift(shiftAwal)
  }, [qrHariIni, shift, shiftAwal, setShift])

  // Jam berjalan untuk sisa waktu QR; dimuat ulang sekali saat QR kedaluwarsa
  // agar kartu berubah ke keadaan "QR ditutup" tanpa menunggu polling data.
  useEffect(() => {
    const t = setInterval(() => setSekarangTick(new Date()), 20000)
    return () => clearInterval(t)
  }, [])

  const tokenQr = data?.sesi?.token || ''
  const kedaluwarsaQr = data?.sesi?.qr_expires_at || ''
  useEffect(() => {
    if (!qrHariIni || !tokenQr || !kedaluwarsaQr) return
    const batas = new Date(kedaluwarsaQr.replace(' ', 'T'))
    if (Number.isNaN(batas.getTime()) || sekarangTick < batas) return
    const kunci = `${tokenQr}|${kedaluwarsaQr}`
    if (qrSudahDimuatUlang.current === kunci) return
    qrSudahDimuatUlang.current = kunci
    reload()
  }, [qrHariIni, tokenQr, kedaluwarsaQr, sekarangTick, reload])

  function bukaEditor(orang) {
    if (data.dikonfirmasi || busy) return
    setAksiError('')
    setEditNama(orang)
    setStatusBaru(orang.status)
  }

  async function simpanStatus() {
    if (!editNama || busy || statusBaru === editNama.status) return
    const nama = editNama.nama
    setBusy(nama); setAksiError(''); setSukses('')
    try {
      await api.statusAbsensi({ plant, line, tanggal, shift: shiftSesi, nama, status: statusBaru })
      setEditNama(null)
      setSukses(`${nama} diubah menjadi ${LABEL[statusBaru] || statusBaru}.`)
      reload()
    } catch (e) { setAksiError(e.message) } finally { setBusy('') }
  }

  async function konfirmasi() {
    setBusy('konfirmasi'); setAksiError('')
    try {
      await api.konfirmasi({ plant, line, tanggal, shift: shiftSesi })
      setKonfirmasiBuka(false)
      setSukses('Kehadiran terkonfirmasi. Rotasi data divisi di TV kini terbuka.')
      reload()
    } catch (e) { setAksiError(e.message) } finally { setBusy('') }
  }

  async function bukaUlang(e) {
    e.preventDefault()
    setBusy('buka'); setModalError('')
    try {
      await api.bukaAbsensi({ plant, line, tanggal, shift: shiftSesi, alasan })
      setBuka(false); setAlasan('')
      setSukses('Sesi absensi dibuka ulang. Alasan tersimpan pada audit trail.')
      reload()
    } catch (err) { setModalError(err.message) } finally { setBusy('') }
  }

  const headerUmum = (
    <PageHeader
      eyebrow="OPERASIONAL · ABSENSI"
      title="Absensi & Sesi"
      description="Satu sesi = plant, line, tanggal, dan shift. Tandai pengecualian lalu konfirmasi."
    />
  )

  if (loading && !data) {
    return (
      <>
        {headerUmum}
        <FilterBar onRefresh={reload} loading={loading || refreshing} sessionShift />
        {demo && <DemoBanner />}
        <Loading />
      </>
    )
  }
  if (error && !data) {
    return (
      <>
        {headerUmum}
        <FilterBar onRefresh={reload} loading={loading || refreshing} sessionShift />
        {demo && <DemoBanner />}
        <ErrorState message={error} onRetry={reload} />
      </>
    )
  }

  if (data.butuh_line || line === '*') {
    return (
      <>
        <PageHeader
          eyebrow="OPERASIONAL · ABSENSI"
          title="Absensi & Sesi"
          description="Satu sesi = plant, line, tanggal, dan shift. Pilih line terlebih dahulu."
        />
        <FilterBar onRefresh={reload} loading={loading || refreshing} sessionShift />
        {demo && <DemoBanner />}
        <Card className="ds-section ds-attendance-picker">
          <EmptyState
            title="Pilih satu line untuk membuka absensi"
            message="Absensi, konfirmasi, dan QR terikat pada satu line. Tidak ada sesi absensi untuk gabungan semua line."
          />
          {master.error && (
            <div className="ds-action-error" role="alert">
              Daftar line gagal dimuat: {master.error}{' '}
              <button type="button" onClick={() => master.reload()}>Coba lagi</button>
            </div>
          )}
          <p className="ds-muted-note">Line yang dipilih menjadi filter global dan berlaku juga di halaman lain.</p>
          <div className="ds-line-picker" aria-label="Pilih line absensi">
            {(data.line_tersedia || master.data?.lines || []).map((nama) => (
              <Button key={nama} variant="secondary" onClick={() => setLine(nama)}>{nama}</Button>
            ))}
          </div>
        </Card>
      </>
    )
  }

  const hitung = data.hitung
  const persen = data.total ? Math.round(((hitung.hadir || 0) / data.total) * 100) : 0
  const bolehBuka = ROLE_ADMIN.includes(user.role)
  const qrBuka = Boolean(data.sesi?.token && qrHariIni && data.qr_aktif !== false)
  const batasQr = data.sesi?.qr_expires_at ? data.sesi.qr_expires_at.slice(11, 16) : '—'
  const sisaQr = qrBuka ? hitungSisa(data.sesi?.qr_expires_at, sekarangTick) : ''
  const kunciKata = cari.trim().toLowerCase()
  const namaTampil = data.nama.filter((n) => {
    const cocokCari = !kunciKata || `${n.nama} ${n.bagian || ''}`.toLowerCase().includes(kunciKata)
    const cocokStatus = filterStatus === 'semua' || n.status === filterStatus
    return cocokCari && cocokStatus
  })
  const jumlahStatus = (status) => status === 'semua'
    ? data.nama.length
    : data.nama.filter((n) => n.status === status).length

  return (
    <>
      <PageHeader
        eyebrow="OPERASIONAL · ABSENSI"
        title="Absensi & Sesi"
        description="Satu sesi = plant, line, tanggal, dan shift. Tandai pengecualian lalu konfirmasi."
        actions={data.dikonfirmasi
          ? <Badge tone="success"><CheckCircle2 size={14} /> Terkonfirmasi</Badge>
          : <Badge tone="warning"><LockKeyhole size={14} /> Sesi dibuka</Badge>}
      />
      <FilterBar onRefresh={reload} loading={loading || refreshing} sessionShift />
      {demo && <DemoBanner />}
      {error && (
        <StaleNote label="Data sesi" error={error} onRetry={reload} />
      )}
      <div className="ds-scope-banner">
        <LockKeyhole size={16} />
        <span><b>Sesi {line} · Plant {plant}</b> · absensi dan QR hanya berlaku untuk line, tanggal, dan shift ini.</span>
      </div>
      {aksiError && <div className="ds-action-error" role="alert">{aksiError}</div>}
      {sukses && <div className="ds-inline-message" role="status">{sukses}</div>}

      <div className="ds-kpi-grid ds-kpi-4">
        <KpiCard label="Hadir" value={`${hitung.hadir || 0}/${data.total}`} note={data.total ? `${persen}% kehadiran` : 'Master pegawai kosong'} icon={Users} tone="green" />
        <KpiCard label="Sakit / Izin" value={`${(hitung.sakit || 0) + (hitung.izin || 0)}`} note="Tidak masuk dengan keterangan" icon={Users} tone="amber" />
        <KpiCard label="Alpa / Terlambat" value={`${(hitung.alpa || 0) + (hitung.terlambat || 0)}`} note="Perlu perhatian leader" icon={Users} tone="red" />
        <KpiCard label="Belum Pasti" value={hitung['belum pasti'] || 0} note="Otomatis hadir saat konfirmasi" icon={Users} tone="purple" />
      </div>

      <div className="ds-attendance-layout">
        <Card className="ds-section ds-attendance-card">
          <div className="ds-card-head">
            <div>
              <h2>Daftar nama &amp; bagian</h2>
              <p>{data.dikonfirmasi ? 'Terkunci — buka ulang sesi untuk mengoreksi' : 'Pilih satu nama, lalu tentukan statusnya. Tidak ada perubahan sebelum tombol simpan ditekan.'}</p>
            </div>
            <span className="ds-count-pill">{data.nama.length} orang</span>
          </div>
          {!data.nama.length && (
            <EmptyState title="Belum ada pegawai pada sesi ini" message="Isi master pegawai untuk plant/line ini. Tidak ada nama dummy yang dibuat pada mode production." />
          )}
          <div className="ds-attendance-tools">
            <label className="ds-search ds-attendance-search">
              <Search size={15} aria-hidden="true" />
              <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau bagian…" aria-label="Cari nama atau bagian" />
            </label>
            <div className="ds-status-filter" role="group" aria-label="Saring status kehadiran">
              <button type="button" className={filterStatus === 'semua' ? 'on' : ''} onClick={() => setFilterStatus('semua')}>Semua <b>{jumlahStatus('semua')}</b></button>
              {SIKLUS.map((s) => (
                <button type="button" key={s} className={filterStatus === s ? 'on' : ''} onClick={() => setFilterStatus(s)}>
                  {LABEL[s]} <b>{jumlahStatus(s)}</b>
                </button>
              ))}
            </div>
          </div>
          <div className="ds-attendance-grid">
            {namaTampil.map((n) => (
              <div key={n.nama} className={`ds-person ds-person-${n.status.replaceAll(' ', '-')}`}>
                <span className="ds-person-avatar" aria-hidden="true">{n.nama.slice(0, 2).toUpperCase()}</span>
                <span className="ds-person-main">
                  <span className="ds-person-name">{n.nama}</span>
                  <span className="ds-person-bagian">{n.bagian || 'BAGIAN BELUM DIISI'}</span>
                </span>
                <span className="ds-person-side">
                  <span className="ds-person-status">{LABEL[n.status] || n.status}</span>
                  <button type="button" className="ds-person-edit" disabled={data.dikonfirmasi || Boolean(busy)}
                    onClick={() => bukaEditor(n)} aria-label={`Ubah status ${n.nama}`}>
                    {data.dikonfirmasi ? 'Terkunci' : busy === n.nama ? 'Menyimpan…' : 'Ubah'}
                  </button>
                </span>
              </div>
            ))}
          </div>
          {data.nama.length > 0 && !namaTampil.length && (
            <EmptyState title="Nama tidak ditemukan" message="Coba kata kunci lain atau kembalikan saringan ke Semua." />
          )}
          <div className="ds-attendance-legend">
            {SIKLUS.map((s) => <span key={s}><i className={`ds-dot ds-dot-${s.replaceAll(' ', '-')}`} />{LABEL[s]}</span>)}
          </div>
        </Card>

        <div className="ds-attendance-side">
          <Card>
            <h2>Gerbang Absensi Dulu</h2>
            <p>Rotasi divisi di TV terkunci sampai kehadiran dikonfirmasi. Setelah itu, sisa <b>belum pasti</b> menjadi <b>hadir</b>.</p>
            <div className="ds-gate-steps">
              <div className="done"><b>1</b><span>Isi pengecualian</span></div>
              <div className={data.dikonfirmasi ? 'done' : 'active'}><b>2</b><span>Konfirmasi</span></div>
              <div className={data.dikonfirmasi ? 'done' : ''}><b>3</b><span>Rotasi TV terbuka</span></div>
            </div>
            <Button className="ds-full" disabled={data.dikonfirmasi || !data.total || Boolean(busy)} onClick={() => setKonfirmasiBuka(true)}>
              {data.dikonfirmasi ? 'Kehadiran terkonfirmasi' : !data.total ? 'Master pegawai belum diisi' : 'Konfirmasi kehadiran'}
            </Button>
            {data.dikonfirmasi && bolehBuka && <Button variant="secondary" className="ds-full" onClick={() => { setModalError(''); setBuka(true) }}><RotateCcw size={16} /> Buka ulang sesi</Button>}
            {data.dikonfirmasi && !bolehBuka && (
              <p className="ds-muted-note">Sesi terkunci. Buka ulang hanya dapat dilakukan Admin/PDCA plant ini.</p>
            )}
          </Card>
          <Card>
            <h3>Informasi sesi</h3>
            <dl className="ds-info-list">
              <div><dt>Plant</dt><dd>{plant}</dd></div>
              <div><dt>Line</dt><dd>{line === '*' ? 'Semua line' : line}</dd></div>
              <div><dt>Tanggal</dt><dd>{tanggal}</dd></div>
              <div><dt>Shift</dt><dd>Shift {data.shift}</dd></div>
              <div><dt>Batas QR</dt><dd>{qrHariIni ? `${batasQr} WIB` : 'Hanya hari ini'}</dd></div>
              <div><dt>Status</dt><dd>{data.sesi?.status || '—'}</dd></div>
              <div><dt>Dikonfirmasi</dt><dd>{formatTanggalWaktu(data.sesi?.dikonfirmasi_pada)}</dd></div>
            </dl>
            <p className="ds-muted-note">Absensi digunakan untuk menjelaskan konteks output, bukan untuk menilai orang.</p>
          </Card>
          {qrBuka && (
            <Card className="ds-qr-card">
              <h3>QR absensi sesi ini</h3>
              <p><b>{line} · {tanggal} · Shift {data.shift}</b> — QR berlaku hanya untuk sesi hari ini; besok dibuat sesi dan QR baru.</p>
              <p>Pindai untuk mencatat nama dan bagian, lalu konfirmasi sesi pada line, tanggal, serta shift yang sama. QR ditutup otomatis sesuai jadwal DMS shift ini.</p>
              <img className="ds-qr-image" src={`/qr/${data.sesi.token}.png`} alt={`QR absensi ${line} shift ${data.shift}`} />
              <span className="ds-qr-expiry">Berlaku sampai <b>{batasQr} WIB</b>{sisaQr ? <> · <b>{sisaQr}</b></> : ''} · token tidak membuka data plant lain</span>
              <div className="ds-copy-row">
                <CopyButton value={`${window.location.origin}/s/${data.sesi.token}`} label="Salin tautan QR" />
                <a className="ds-btn ds-btn-secondary" href={`/s/${data.sesi.token}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Buka QR</a>
              </div>
              <a className="ds-btn ds-btn-secondary ds-full" href={`/tv?line=${encodeURIComponent(line)}&tanggal=${encodeURIComponent(tanggal)}&shift=${encodeURIComponent(shiftSesi)}`} target="_blank" rel="noreferrer"><Monitor size={15} /> Tampilkan di TV</a>
            </Card>
          )}
          {data.sesi?.token && qrHariIni && !qrBuka && (
            <Card className="ds-qr-card ds-qr-closed">
              <Badge tone="warning"><LockKeyhole size={13} /> QR ditutup</Badge>
              <h3>QR absensi sudah kedaluwarsa</h3>
              <p>Batas QR shift ini pukul <b>{batasQr} WIB</b>. Koreksi kehadiran setelah batas tersebut dilakukan lewat daftar nama di halaman ini, bukan lewat QR.</p>
              <Button variant="secondary" className="ds-full" onClick={reload} disabled={loading}>{loading ? 'Memuat…' : 'Muat ulang status'}</Button>
            </Card>
          )}
          {data.sesi?.token && !qrHariIni && (
            <Card className="ds-qr-card">
              <h3>QR historis tidak aktif</h3>
              <p>QR hanya dibuat dan berlaku untuk tanggal sesi hari ini. Tanggal <b>{tanggal}</b> tidak dapat memakai QR lama; pilih tanggal hari ini untuk membuka sesi baru.</p>
              <a className="ds-btn ds-btn-secondary ds-full" href={`/tv?line=${encodeURIComponent(line)}&tanggal=${encodeURIComponent(tanggalHariIni)}&shift=${encodeURIComponent(shiftSesi)}`} target="_blank" rel="noreferrer"><Monitor size={15} /> Buka TV hari ini</a>
            </Card>
          )}
        </div>
      </div>

      {editNama && (
        <Modal
          title="Ubah status kehadiran"
          onClose={() => { if (busy !== editNama.nama) setEditNama(null) }}
          footer={<>
            <Button variant="secondary" onClick={() => setEditNama(null)} disabled={busy === editNama.nama}>Batal</Button>
            <Button onClick={simpanStatus} disabled={statusBaru === editNama.status || Boolean(busy)}>
              {busy === editNama.nama ? 'Menyimpan…' : 'Simpan perubahan'}
            </Button>
          </>}
        >
          <div className="ds-status-editor">
            <div className="ds-status-editor-person">
              <span className="ds-person-avatar" aria-hidden="true">{editNama.nama.slice(0, 2).toUpperCase()}</span>
              <div>
                <strong>{editNama.nama}</strong>
                <span>{editNama.bagian || 'BAGIAN BELUM DIISI'}</span>
                <small>{line} · Shift {data.shift} · {tanggal}</small>
              </div>
            </div>

            <div className="ds-status-compare" aria-live="polite">
              <div>
                <small>Status saat ini</small>
                <b>{LABEL[editNama.status] || editNama.status}</b>
              </div>
              <ArrowRight size={20} aria-hidden="true" />
              <div className={statusBaru !== editNama.status ? 'berubah' : ''}>
                <small>Setelah disimpan</small>
                <b>{LABEL[statusBaru]}</b>
              </div>
            </div>

            <div className="ds-status-options" role="group" aria-label="Pilih status baru">
              {SIKLUS.map((s) => (
                <button type="button" key={s} aria-pressed={statusBaru === s}
                  className={`ds-status-option ds-status-option-${s.replaceAll(' ', '-')}${statusBaru === s ? ' selected' : ''}`}
                  onClick={() => setStatusBaru(s)}>
                  <i className="ds-dot" aria-hidden="true" />
                  <span><b>{LABEL[s]}</b><small>{STATUS_INFO[s]}</small></span>
                  {statusBaru === s && <Check size={18} aria-hidden="true" />}
                </button>
              ))}
            </div>

            <p className="ds-status-hint">
              {statusBaru === editNama.status
                ? 'Pilih status lain untuk mengaktifkan tombol simpan.'
                : `Perubahan hanya untuk ${editNama.nama} pada sesi ${line} shift ${data.shift}. Setelah disimpan, status dapat diubah lagi selama sesi belum dikonfirmasi.`}
            </p>
          </div>
        </Modal>
      )}

      {konfirmasiBuka && (
        <ConfirmModal
          title="Konfirmasi kehadiran?"
          message={`Sebanyak ${hitung['belum pasti'] || 0} nama masih "belum pasti" dan akan menjadi hadir. Sesi terkunci setelah konfirmasi; hanya Admin/PDCA yang dapat membuka ulang dengan alasan tercatat.`}
          confirmLabel="Konfirmasi kehadiran"
          busy={busy === 'konfirmasi'}
          onClose={() => { if (busy !== 'konfirmasi') setKonfirmasiBuka(false) }}
          onConfirm={konfirmasi}
        />
      )}

      {buka && (
        <Modal title="Buka Ulang Sesi" onClose={() => setBuka(false)}
          footer={<><Button variant="secondary" onClick={() => setBuka(false)}>Batal</Button><Button onClick={bukaUlang} disabled={busy === 'buka'}>{busy === 'buka' ? 'Membuka…' : 'Buka sesi'}</Button></>}>
          <form onSubmit={bukaUlang}>
            {modalError && <div className="ds-form-error">{modalError}</div>}
            <p className="ds-form-note">Koreksi setelah konfirmasi membutuhkan alasan dan akan tercatat di audit trail.</p>
            <Field label="Alasan"><textarea required minLength={5} rows="3" value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: salah menandai status hadir dua orang" /></Field>
          </form>
        </Modal>
      )}
    </>
  )
}
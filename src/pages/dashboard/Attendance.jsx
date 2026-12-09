import { useEffect, useState } from 'react'
import { CheckCircle2, ExternalLink, LockKeyhole, Monitor, RotateCcw, Users } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { ROLE_ADMIN, shiftBerjalan } from '../../constants'
import { useAuth } from '../../context/AuthContext'
import { useDashboard } from '../../context/DashboardContext'
import FilterBar from '../../components/dashboard/FilterBar'
import { Badge, Button, Card, ConfirmModal, CopyButton, DemoBanner, EmptyState, ErrorState, Field, KpiCard, Loading, Modal, PageHeader } from '../../components/dashboard/ui'

const SIKLUS = ['hadir', 'sakit', 'izin', 'dinas luar', 'alpa', 'terlambat', 'belum pasti']
const LABEL = {
  hadir: 'Hadir', sakit: 'Sakit', izin: 'Izin', alpa: 'Alpa',
  terlambat: 'Terlambat', 'dinas luar': 'Dinas luar', 'belum pasti': 'Belum pasti',
}

export default function Attendance() {
  const { user } = useAuth()
  const { plant, line, setLine, setShift, tanggal, shift, demo } = useDashboard()
  // Absensi selalu terikat satu shift. Saat filter masih '*' (belum dipilih),
  // gunakan shift yang sedang berjalan agar QR hari ini tidak tampak tertutup
  // hanya karena default lama selalu Shift 1.
  const sekarang = new Date()
  const tanggalHariIni = `${sekarang.getFullYear()}-${String(sekarang.getMonth() + 1).padStart(2, '0')}-${String(sekarang.getDate()).padStart(2, '0')}`
  const qrHariIni = tanggal === tanggalHariIni
  const shiftAwal = qrHariIni ? shiftBerjalan(sekarang) : '1'
  const shiftSesi = shift === '*' ? shiftAwal : shift
  const { data, loading, error, reload } = useAsync(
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

  useEffect(() => {
    if (qrHariIni && shift === '*') setShift(shiftAwal)
  }, [qrHariIni, shift, shiftAwal, setShift])

  async function putar(nama, status) {
    if (data.dikonfirmasi || busy) return
    const berikut = SIKLUS[(SIKLUS.indexOf(status) + 1) % SIKLUS.length]
    setBusy(nama); setAksiError(''); setSukses('')
    try {
      await api.statusAbsensi({ plant, line, tanggal, shift: shiftSesi, nama, status: berikut })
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

  if (loading && !data) return <Loading />
  if (error && !data) return <ErrorState message={error} onRetry={reload} />

  if (data.butuh_line || line === '*') {
    return (
      <>
        <PageHeader
          eyebrow="OPERASIONAL · ABSENSI"
          title="Absensi & Sesi"
          description="Satu sesi = plant, line, tanggal, dan shift. Pilih line terlebih dahulu."
        />
        <FilterBar onRefresh={reload} loading={loading} sessionShift />
        {demo && <DemoBanner />}
        <Card className="ds-section ds-attendance-picker">
          <EmptyState
            title="Pilih satu line untuk membuka absensi"
            message="Absensi, konfirmasi, dan QR terikat pada satu line. Tidak ada sesi absensi untuk gabungan semua line."
          />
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
      <FilterBar onRefresh={reload} loading={loading} sessionShift />
      {demo && <DemoBanner />}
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
        <Card className="ds-section">
          <div className="ds-card-head"><div><h2>Daftar nama &amp; bagian</h2><p>{data.dikonfirmasi ? 'Terkunci — buka ulang untuk mengoreksi' : 'Klik nama untuk mengganti status'}</p></div></div>
          {!data.nama.length && (
            <EmptyState title="Belum ada pegawai pada sesi ini" message="Isi master pegawai untuk plant/line ini. Tidak ada nama dummy yang dibuat pada mode production." />
          )}
          <div className="ds-attendance-grid">
            {data.nama.map((n) => (
              <button key={n.nama} disabled={data.dikonfirmasi || Boolean(busy)}
                className={`ds-person ds-person-${n.status.replaceAll(' ', '-')}`}
                aria-label={`${n.nama}: ${LABEL[n.status] || n.status}. Aktifkan untuk mengganti status.`}
                onClick={() => putar(n.nama, n.status)}>
                <span className="ds-person-avatar">{n.nama.slice(0, 2).toUpperCase()}</span>
                <span className="ds-person-main">
                  <span className="ds-person-name">{n.nama}</span>
                  <span className="ds-person-bagian">{n.bagian || 'BAGIAN BELUM DIISI'}</span>
                </span>
                <span className="ds-person-status">{LABEL[n.status] || n.status}</span>
              </button>
            ))}
          </div>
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
              <div><dt>Dikonfirmasi</dt><dd>{data.sesi?.dikonfirmasi_pada || '—'}</dd></div>
            </dl>
            <p className="ds-muted-note">Absensi digunakan untuk menjelaskan konteks output, bukan untuk menilai orang.</p>
          </Card>
          {qrBuka && (
            <Card className="ds-qr-card">
              <h3>QR absensi sesi ini</h3>
              <p>Pindai untuk mencatat nama dan bagian, lalu konfirmasi sesi pada line, tanggal, serta shift yang sama. QR ditutup otomatis sesuai jadwal DMS shift ini.</p>
              <img className="ds-qr-image" src={`/qr/${data.sesi.token}.png`} alt={`QR absensi ${line} shift ${data.shift}`} />
              <span className="ds-qr-expiry">Berlaku sampai <b>{batasQr} WIB</b> · token tidak membuka data plant lain</span>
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

      {konfirmasiBuka && (
        <ConfirmModal
          title="Konfirmasi kehadiran?"
          message='Sisa status "belum pasti" akan menjadi hadir dan absensi terkunci. Admin (PDCA) dan TL dapat membuka ulang dengan alasan tercatat.'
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
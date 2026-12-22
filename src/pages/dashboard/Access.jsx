import { useState } from 'react'
import { KeyRound, Monitor, RefreshCw, ShieldCheck, UserPlus } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { useDashboard } from '../../context/DashboardContext'
import { useAuth } from '../../context/AuthContext'
import { ROLE_ADMIN } from '../../constants'
import { Badge, Button, Card, ConfirmModal, CopyButton, ErrorState, Field, formatDateTime, Loading, Modal, PageHeader, SecretField } from '../../components/dashboard/ui'

export default function Access() {
  const { plant } = useDashboard()
  const { user } = useAuth()
  const isAdminPlant = ROLE_ADMIN.includes(user.role)
  const { data, loading, error, reload } = useAsync(
    () => (isAdminPlant ? api.accounts() : Promise.resolve({ accounts: [] })), [isAdminPlant],
  )
  const tv = useAsync(
    () => (isAdminPlant ? api.tvTokens() : Promise.resolve({ credentials: [] })), [isAdminPlant],
  )
  const [akun, setAkun] = useState(null)
  const [password, setPassword] = useState('')
  const [pesan, setPesan] = useState('')
  const [sukses, setSukses] = useState('')
  const [busy, setBusy] = useState(false)
  const [tokenBaru, setTokenBaru] = useState(null)
  const [tvPesan, setTvPesan] = useState('')
  const [tvBusy, setTvBusy] = useState(false)
  const [rotasiBuka, setRotasiBuka] = useState(false)
  const [konfirmasi, setKonfirmasi] = useState('')
  const [tampilPassword, setTampilPassword] = useState(false)
  const [tampilKonfirmasi, setTampilKonfirmasi] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [aksiError, setAksiError] = useState('')
  const [nonaktifTarget, setNonaktifTarget] = useState(null)
  const [statusBusy, setStatusBusy] = useState('')
  const [buatBuka, setBuatBuka] = useState(false)
  const [roleBaru, setRoleBaru] = useState('tl')
  const [labelBaru, setLabelBaru] = useState('')
  const [passwordBaru, setPasswordBaru] = useState('')
  const [konfirmBaru, setKonfirmBaru] = useState('')
  const [tampilBaru, setTampilBaru] = useState(false)
  const [tampilKonfirmBaru, setTampilKonfirmBaru] = useState(false)
  const [capsBaru, setCapsBaru] = useState(false)
  const [pesanBaru, setPesanBaru] = useState('')
  const [busyBaru, setBusyBaru] = useState(false)
  const [pwSaatIni, setPwSaatIni] = useState('')
  const [pwBaruSaya, setPwBaruSaya] = useState('')
  const [pwKonfirmSaya, setPwKonfirmSaya] = useState('')
  const [tampilPwSaatIni, setTampilPwSaatIni] = useState(false)
  const [tampilPwBaruSaya, setTampilPwBaruSaya] = useState(false)
  const [tampilPwKonfirmSaya, setTampilPwKonfirmSaya] = useState(false)
  const [pesanPwSaya, setPesanPwSaya] = useState('')
  const [busyPwSaya, setBusyPwSaya] = useState(false)

  const cekCapsLock = (e) => setCapsLock(Boolean(e.getModifierState?.('CapsLock')))

  async function rotasiTv() {
    setTvBusy(true); setTvPesan(''); setTokenBaru(null)
    try {
      const hasil = await api.rotateTvToken()
      setTokenBaru(hasil)
      setRotasiBuka(false)
      tv.reload()
    } catch (err) {
      setTvPesan(err.message)
    } finally {
      setTvBusy(false)
    }
  }

  async function simpan(e) {
    e.preventDefault()
    if (busy) return
    if (password !== konfirmasi) {
      setPesan('Konfirmasi password baru tidak sama.')
      return
    }
    setBusy(true); setPesan('')
    try {
      await api.resetPassword(akun.id, password)
      setSukses(`Password ${akun.label} berhasil diganti.`)
      setAkun(null); setPassword(''); setKonfirmasi('')
      setTampilPassword(false); setTampilKonfirmasi(false); setCapsLock(false)
      reload()
    } catch (err) { setPesan(err.message) } finally { setBusy(false) }
  }

  async function simpanPwSaya(e) {
    e.preventDefault()
    if (busyPwSaya) return
    if (pwBaruSaya !== pwKonfirmSaya) {
      setPesanPwSaya('Konfirmasi password baru tidak sama.')
      return
    }
    setBusyPwSaya(true); setPesanPwSaya('')
    try {
      await api.changeMyPassword({ lama: pwSaatIni, baru: pwBaruSaya })
      setSukses('Password berhasil diganti. Password TV plant ini ikut berubah — login berikutnya memakai password baru.')
      setPwSaatIni(''); setPwBaruSaya(''); setPwKonfirmSaya('')
      setTampilPwSaatIni(false); setTampilPwBaruSaya(false); setTampilPwKonfirmSaya(false); setCapsLock(false)
    } catch (err) { setPesanPwSaya(err.message) } finally { setBusyPwSaya(false) }
  }

  const cekCapsBaru = (e) => setCapsBaru(Boolean(e.getModifierState?.('CapsLock')))

  function bukaBuatAkun() {
    setRoleBaru(data?.accounts?.some((a) => a.role === 'tl') ? 'pdca' : 'tl')
    setLabelBaru(''); setPasswordBaru(''); setKonfirmBaru('')
    setTampilBaru(false); setTampilKonfirmBaru(false); setCapsBaru(false); setPesanBaru('')
    setBuatBuka(true)
  }

  async function simpanBaru(e) {
    e.preventDefault()
    if (busyBaru) return
    if (passwordBaru !== konfirmBaru) {
      setPesanBaru('Konfirmasi password tidak sama.')
      return
    }
    setBusyBaru(true); setPesanBaru('')
    try {
      const hasil = await api.createAccount({
        role: roleBaru, label: labelBaru.trim() || undefined, password: passwordBaru,
      })
      setSukses(`Akun ${hasil.account.label} berhasil dibuat dan dapat login.`)
      setBuatBuka(false)
      reload()
    } catch (err) { setPesanBaru(err.message) } finally { setBusyBaru(false) }
  }

  async function ubahStatusAkun(target, aktif) {
    if (statusBusy) return
    setStatusBusy(target.id); setAksiError('')
    try {
      await api.accountStatus(target.id, aktif)
      setNonaktifTarget(null)
      setSukses(aktif
        ? `Akun ${target.label} diaktifkan kembali dan dapat login.`
        : `Akun ${target.label} dinonaktifkan dan tidak dapat login.`)
      reload()
    } catch (err) {
      setNonaktifTarget(null)
      setAksiError(err.message)
    } finally {
      setStatusBusy('')
    }
  }

  return (
    <>
      <PageHeader eyebrow="TATA KELOLA · AKSES & PASSWORD" title="Akses & Password" description="PDCA adalah admin plant. Password dibagikan per role; tidak ada username dan identitas audit mengikuti role serta plant." />
      {aksiError && <div className="ds-action-error" role="alert">{aksiError}</div>}
      {sukses && <div className="ds-inline-message" role="status">{sukses}</div>}
      <Card className="ds-section">
        <div className="ds-card-head">
          <div>
            <h2>Password saya &amp; Password TV</h2>
            <p>Password TV perangkat di plant {plant} adalah password dashboard akun plant ini. Ganti password akun Anda di sini — password TV untuk konfirmasi/sinkron dari TV ikut berubah. Tampilan papan TV tetap terbuka tanpa password.</p>
          </div>
          <span className="ds-access-icon"><KeyRound size={21} /></span>
        </div>
        <form onSubmit={simpanPwSaya}>
          {pesanPwSaya && <div className="ds-form-error">{pesanPwSaya}</div>}
          <SecretField
            label="Password saat ini" minLength={1} autoComplete="current-password"
            value={pwSaatIni} onChange={(e) => setPwSaatIni(e.target.value)}
            tampil={tampilPwSaatIni} onToggle={() => setTampilPwSaatIni((t) => !t)}
            disabled={busyPwSaya} onCaps={cekCapsLock}
          />
          <SecretField
            label="Password baru" hint="Minimal 10 karakter. Password ini juga menjadi password TV plant ini."
            value={pwBaruSaya} onChange={(e) => setPwBaruSaya(e.target.value)}
            tampil={tampilPwBaruSaya} onToggle={() => setTampilPwBaruSaya((t) => !t)}
            disabled={busyPwSaya} onCaps={cekCapsLock}
          />
          <SecretField
            label="Konfirmasi password baru"
            value={pwKonfirmSaya} onChange={(e) => setPwKonfirmSaya(e.target.value)}
            tampil={tampilPwKonfirmSaya} onToggle={() => setTampilPwKonfirmSaya((t) => !t)}
            disabled={busyPwSaya} onCaps={cekCapsLock}
          />
          {capsLock && (
            <p className="ds-form-note" role="status">Caps Lock aktif — periksa penggunaan huruf besar/kecil.</p>
          )}
          <div className="ds-copy-row" style={{ marginTop: 4 }}>
            <Button onClick={simpanPwSaya} disabled={busyPwSaya}>{busyPwSaya ? 'Menyimpan…' : 'Ganti password saya'}</Button>
          </div>
        </form>
      </Card>
      {isAdminPlant && (
      <Card className="ds-section">
        <div className="ds-card-head">
          <div>
            <h2>Akun plant {plant}</h2>
            <p>Password dibagikan per role; tidak ada username. Akun baru hanya dapat dibuat untuk role yang belum ada pada plant ini.</p>
          </div>
          <Button variant="secondary" onClick={bukaBuatAkun}>
            <UserPlus size={15} /> Buat akun
          </Button>
        </div>
        {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : (
          <div className="ds-access-grid">
            {data.accounts.map((a) => (
              <article key={a.id}>
                <span className="ds-access-icon"><ShieldCheck size={21} /></span>
                <div><b>{a.label}</b><span>{a.role.toUpperCase()} · {a.plant}</span></div>
                <Badge tone={a.aktif ? 'success' : 'neutral'}>{a.aktif ? 'Aktif' : 'Nonaktif'}</Badge>
                <small>Login terakhir: {formatDateTime(a.login_terakhir)}</small>
                <div className="ds-access-actions">
                  <Button variant="secondary" aria-label={`Ganti password ${a.label}`} onClick={() => { setAkun(a); setPassword(''); setKonfirmasi(''); setPesan(''); setSukses(''); setCapsLock(false) }}><KeyRound size={15} /> Ganti password</Button>
                  {a.aktif ? (
                    <Button variant="danger-ghost" disabled={statusBusy === a.id} onClick={() => setNonaktifTarget(a)}>Nonaktifkan</Button>
                  ) : (
                    <Button variant="secondary" disabled={statusBusy === a.id} onClick={() => ubahStatusAkun(a, true)}>{statusBusy === a.id ? 'Memproses…' : 'Aktifkan'}</Button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Card>
      )}
      {isAdminPlant && (
      <Card className="ds-section">
        <div className="ds-card-head">
          <div>
            <h2>Kredensial TV plant</h2>
            <p>Token TV mengunci plant perangkat untuk aksi mutasi dari TV. Password TV adalah password dashboard akun plant ini — ganti lewat kartu "Password saya" di atas. Tampilan TV tetap terbuka tanpa password.</p>
          </div>
          <Button variant="secondary" onClick={() => setRotasiBuka(true)} disabled={tvBusy}>
            <RefreshCw size={15} /> {tvBusy ? 'Membuat…' : 'Rotasi token TV'}
          </Button>
        </div>
        {tvPesan && <div className="ds-form-error">{tvPesan}</div>}
        {tokenBaru && (
          <div className="ds-tv-token-baru">
            <b>Token baru — salin sekarang, tidak ditampilkan lagi:</b>
            <div className="ds-token-box"><code>{tokenBaru.token}</code><CopyButton value={tokenBaru.token} label="Salin token" /></div>
            <small>URL pemasangan: {tokenBaru.url}</small>
            <div className="ds-copy-row" style={{ marginTop: 9 }}>
              <CopyButton value={`${window.location.origin}${tokenBaru.url}`} label="Salin URL pemasangan" />
              <a className="ds-btn ds-btn-secondary" href={tokenBaru.url} target="_blank" rel="noreferrer">Buka TV dengan token</a>
            </div>
            <div style={{ marginTop: 10 }}>
              <Button variant="secondary" onClick={() => setTokenBaru(null)}>Selesai — token sudah disimpan</Button>
            </div>
          </div>
        )}
        {tv.data?.token_lingkungan && (
          <div className="ds-token-box">
            <span>Token lingkungan: <code>{tv.data.token_lingkungan}</code></span>
            <CopyButton value={tv.data.token_lingkungan} label="Salin token" />
          </div>
        )}
        <div className="ds-tv-credentials">
          {(tv.data?.credentials || []).map((item) => (
            <article key={item.id}>
              <span className="ds-access-icon"><Monitor size={19} /></span>
              <div><b>{item.label}</b><span>{item.plant} · dibuat {formatDateTime(item.dibuat_pada)}</span></div>
              <Badge tone={item.aktif ? 'success' : 'neutral'}>{item.aktif ? 'Aktif' : 'Dicabut'}</Badge>
              <small>Terakhir dipakai: {formatDateTime(item.terakhir_dipakai)}</small>
            </article>
          ))}
        </div>
        {tv.data?.credentials?.length === 30 && (
          <p className="ds-muted-note">Menampilkan 30 kredensial terakhir.</p>
        )}
      </Card>
      )}
      <Card className="ds-section ds-security-note">
        <h3>Catatan keamanan</h3>
        <p>Ganti password awal pada setiap plant sebelum dashboard dipublikasikan. Role PDCA memegang seluruh kemampuan admin plant; akun admin lama tidak lagi ditampilkan di layar login. Password awal production tersimpan di <code>app/var/akun-awal.txt</code> (izin 600). Gunakan HTTPS, simpan <code>DMS_SECRET_KEY</code> di environment server, dan terapkan password minimal 10 karakter.</p>
      </Card>
      {rotasiBuka && (
        <ConfirmModal
          title="Rotasi token TV?"
          message="Token TV lama plant ini akan langsung dicabut. Perangkat yang masih memakai token lama harus dipasang ulang dengan token baru."
          confirmLabel="Buat token baru"
          busy={tvBusy}
          onClose={() => { if (!tvBusy) setRotasiBuka(false) }}
          onConfirm={rotasiTv}
        />
      )}
      {nonaktifTarget && (
        <ConfirmModal
          title="Nonaktifkan akun?"
          message={`Akun ${nonaktifTarget.label} (${nonaktifTarget.role.toUpperCase()} · ${nonaktifTarget.plant}) tidak dapat login lagi sampai diaktifkan ulang. Sesi yang sedang berjalan tetap berlaku sampai kedaluwarsa.`}
          confirmLabel="Nonaktifkan akun"
          busy={Boolean(statusBusy)}
          onClose={() => { if (!statusBusy) setNonaktifTarget(null) }}
          onConfirm={() => ubahStatusAkun(nonaktifTarget, false)}
        />
      )}
      {akun && (
        <Modal title={`Ganti password · ${akun.label}`} onClose={() => { if (!busy) setAkun(null) }}
          footer={<><Button variant="secondary" disabled={busy} onClick={() => setAkun(null)}>Batal</Button><Button onClick={simpan} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan password'}</Button></>}>
          <form onSubmit={simpan}>
            {pesan && <div className="ds-form-error">{pesan}</div>}
            <SecretField
              label="Password baru" hint="Minimal 10 karakter. Bagikan hanya kepada pemegang role terkait."
              value={password} onChange={(e) => setPassword(e.target.value)}
              tampil={tampilPassword} onToggle={() => setTampilPassword((t) => !t)}
              disabled={busy} onCaps={cekCapsLock}
            />
            <SecretField
              label="Konfirmasi password baru"
              value={konfirmasi} onChange={(e) => setKonfirmasi(e.target.value)}
              tampil={tampilKonfirmasi} onToggle={() => setTampilKonfirmasi((t) => !t)}
              disabled={busy} onCaps={cekCapsLock}
            />
            {capsLock && (
              <p className="ds-form-note" role="status">Caps Lock aktif — periksa penggunaan huruf besar/kecil.</p>
            )}
          </form>
        </Modal>
      )}
      {buatBuka && (
        <Modal title={`Buat akun baru · ${plant}`} onClose={() => { if (!busyBaru) setBuatBuka(false) }}
          footer={<><Button variant="secondary" disabled={busyBaru} onClick={() => setBuatBuka(false)}>Batal</Button><Button onClick={simpanBaru} disabled={busyBaru}>{busyBaru ? 'Membuat…' : 'Buat akun'}</Button></>}>
          <form onSubmit={simpanBaru}>
            {pesanBaru && <div className="ds-form-error">{pesanBaru}</div>}
            <Field label="Role" hint="Akun terikat plant sesi ini. Role yang sudah ada pada plant ini tidak dapat dibuat dua kali.">
              <select value={roleBaru} onChange={(e) => setRoleBaru(e.target.value)} disabled={busyBaru}>
                <option value="tl" disabled={data?.accounts?.some((a) => a.role === 'tl')}>
                  TL{data?.accounts?.some((a) => a.role === 'tl') ? ' — sudah ada' : ''}
                </option>
                <option value="pdca" disabled={data?.accounts?.some((a) => a.role === 'pdca')}>
                  PDCA (admin plant){data?.accounts?.some((a) => a.role === 'pdca') ? ' — sudah ada' : ''}
                </option>
              </select>
            </Field>
            <Field label="Nama akun" hint="Boleh dikosongkan — dibuat otomatis dari role dan plant.">
              <input
                value={labelBaru} onChange={(e) => setLabelBaru(e.target.value)}
                disabled={busyBaru} maxLength={60}
                placeholder={`${roleBaru.toUpperCase()} ${plant}`}
              />
            </Field>
            <SecretField
              label="Password" hint="Minimal 10 karakter. Bagikan hanya kepada pemegang role terkait."
              value={passwordBaru} onChange={(e) => setPasswordBaru(e.target.value)}
              tampil={tampilBaru} onToggle={() => setTampilBaru((t) => !t)}
              disabled={busyBaru} onCaps={cekCapsBaru}
            />
            <SecretField
              label="Konfirmasi password"
              value={konfirmBaru} onChange={(e) => setKonfirmBaru(e.target.value)}
              tampil={tampilKonfirmBaru} onToggle={() => setTampilKonfirmBaru((t) => !t)}
              disabled={busyBaru} onCaps={cekCapsBaru}
            />
            {capsBaru && (
              <p className="ds-form-note" role="status">Caps Lock aktif — periksa penggunaan huruf besar/kecil.</p>
            )}
          </form>
        </Modal>
      )}
    </>
  )
}
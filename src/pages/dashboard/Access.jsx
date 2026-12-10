import { useState } from 'react'
import { KeyRound, Monitor, RefreshCw, ShieldCheck } from 'lucide-react'
import { api } from '../../api/client'
import { useAsync } from '../../hooks/useAsync'
import { Badge, Button, Card, ConfirmModal, CopyButton, ErrorState, Field, formatDateTime, Loading, Modal, PageHeader } from '../../components/dashboard/ui'

export default function Access() {
  const { data, loading, error, reload } = useAsync(() => api.accounts(), [])
  const tv = useAsync(() => api.tvTokens(), [])
  const [akun, setAkun] = useState(null)
  const [password, setPassword] = useState('')
  const [pesan, setPesan] = useState('')
  const [sukses, setSukses] = useState('')
  const [busy, setBusy] = useState(false)
  const [tokenBaru, setTokenBaru] = useState(null)
  const [tvPesan, setTvPesan] = useState('')
  const [tvBusy, setTvBusy] = useState(false)
  const [rotasiBuka, setRotasiBuka] = useState(false)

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
    setBusy(true); setPesan('')
    try {
      await api.resetPassword(akun.id, password)
      setSukses(`Password ${akun.label} berhasil diganti.`)
      setAkun(null); setPassword(''); reload()
    } catch (err) { setPesan(err.message) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader eyebrow="TATA KELOLA · AKSES & PASSWORD" title="Akses & Password" description="PDCA adalah admin plant. Password dibagikan per role; tidak ada username dan identitas audit mengikuti role serta plant." />
      {sukses && <div className="ds-inline-message" role="status">{sukses}</div>}
      <Card className="ds-section">
        {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : (
          <div className="ds-access-grid">
            {data.accounts.map((a) => (
              <article key={a.id}>
                <span className="ds-access-icon"><ShieldCheck size={21} /></span>
                <div><b>{a.label}</b><span>{a.role.toUpperCase()} · {a.plant}</span></div>
                <Badge tone={a.aktif ? 'success' : 'neutral'}>{a.aktif ? 'Aktif' : 'Nonaktif'}</Badge>
                <small>Login terakhir: {formatDateTime(a.login_terakhir)}</small>
                <Button variant="secondary" aria-label={`Ganti password ${a.label}`} onClick={() => { setAkun(a); setPassword(''); setPesan(''); setSukses('') }}><KeyRound size={15} /> Ganti password</Button>
              </article>
            ))}
          </div>
        )}
      </Card>
      <Card className="ds-section">
        <div className="ds-card-head">
          <div>
            <h2>Kredensial TV plant</h2>
            <p>Token TV menentukan plant di server. URL tidak lagi memakai <code>?plant=</code> sebagai identitas.</p>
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
      </Card>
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
      {akun && (
        <Modal title={`Ganti password · ${akun.label}`} onClose={() => setAkun(null)}
          footer={<><Button variant="secondary" onClick={() => setAkun(null)}>Batal</Button><Button onClick={simpan} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan password'}</Button></>}>
          <form onSubmit={simpan}>
            {pesan && <div className="ds-form-error">{pesan}</div>}
            <Field label="Password baru" hint="Minimal 10 karakter. Bagikan hanya kepada pemegang role terkait.">
              <input type="password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </Field>
          </form>
        </Modal>
      )}
    </>
  )
}
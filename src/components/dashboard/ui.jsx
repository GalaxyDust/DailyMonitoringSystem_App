import { useEffect, useId, useRef } from 'react'
import { useState } from 'react'
import { AlertTriangle, Check, Copy, Database, Eye, EyeOff, LoaderCircle, X } from 'lucide-react'

export function Card({ className = '', children, ...props }) {
  return <section className={`ds-card ${className}`.trim()} {...props}>{children}</section>
}

export function PageHeader({ eyebrow, title, description, meta, actions }) {
  return (
    <div className="ds-page-head">
      <div className="ds-page-heading">
        {eyebrow && <span className="ds-page-eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {meta && <div className="ds-page-meta">{meta}</div>}
      </div>
      {actions && <div className="ds-page-actions">{actions}</div>}
    </div>
  )
}

export function Button({ variant = 'primary', className = '', children, type = 'button', ...props }) {
  return <button type={type} className={`ds-btn ds-btn-${variant} ${className}`.trim()} {...props}>{children}</button>
}

export function Badge({ tone = 'neutral', children }) {
  return <span className={`ds-badge ds-badge-${tone}`}>{children}</span>
}

export function StatusBadge({ status }) {
  const map = {
    OPEN: ['Open', 'danger'], PROGRESS: ['Progress', 'warning'], CLOSE: ['Close', 'success'],
    tersinkron: ['Tersinkron', 'success'], belum_diisi: ['Belum diisi', 'warning'],
    belum_tersinkron: ['Belum tersinkron', 'danger'], menunggu_berkas: ['Menunggu berkas', 'neutral'],
    aktif: ['Aktif', 'success'], gagal: ['Gagal', 'danger'], 'berkas hilang': ['Berkas hilang', 'danger'],
    preview: ['Preview', 'warning'], committed: ['Tersimpan', 'success'], rolled_back: ['Dibatalkan', 'neutral'],
  }
  const [label, tone] = map[status] || [String(status || '—').replaceAll('_', ' '), 'neutral']
  return <Badge tone={tone}>{label}</Badge>
}

export function SourceBadge({ source }) {
  if (source === 'excel') return <Badge tone="info">Excel</Badge>
  if (source === 'demo') return <Badge tone="purple">Dummy</Badge>
  if (String(source).startsWith('upload')) return <Badge tone="warning">Upload</Badge>
  return <Badge tone="neutral">Manual</Badge>
}

export function KpiCard({ label, value, note, tone = 'blue', icon: Icon }) {
  return (
    <article className={`ds-kpi ds-kpi-${tone}`}>
      <div className="ds-kpi-top">
        <span>{label}</span>
        {Icon && <span className="ds-kpi-icon"><Icon size={18} /></span>}
      </div>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </article>
  )
}

export function Loading({ label = 'Memuat data…' }) {
  return (
    <div className="ds-loading-card" role="status" aria-live="polite">
      <span className="ds-loading-mark"><LoaderCircle className="spin" size={23} /></span>
      <span><b>{label}</b><small>Mengambil data terbaru dari server</small></span>
    </div>
  )
}

export function ErrorState({ message, onRetry, action }) {
  return (
    <div className="ds-empty ds-error">
      <AlertTriangle size={28} />
      <b>Data belum dapat ditampilkan</b>
      <p>{message}</p>
      {onRetry && <Button variant="secondary" onClick={onRetry}>Coba lagi</Button>}
      {action}
    </div>
  )
}

export function EmptyState({ title = 'Belum ada data', message }) {
  return (
    <div className="ds-empty">
      <Database size={28} />
      <b>{title}</b>
      {message && <p>{message}</p>}
    </div>
  )
}

// Banner bersama "data mungkin basi" (Tahap 7: satu pola untuk semua halaman).
export function StaleNote({ label = 'Data', error, onRetry }) {
  return (
    <p className="ds-stale-note" role="alert">
      {label} mungkin basi: {error}{' '}
      <button type="button" onClick={onRetry}>Coba lagi</button>
    </p>
  )
}

export function DemoBanner() {
  return (
    <div className="ds-demo-banner">
      <AlertTriangle size={16} />
      <span><b>DATA DUMMY</b> — tampilan contoh, bukan hasil sinkronisasi Excel produksi.</span>
    </div>
  )
}

export function Modal({ title, children, onClose, footer }) {
  const panel = useRef(null)
  const tutupRef = useRef(onClose)
  const titleId = useId()

  useEffect(() => { tutupRef.current = onClose }, [onClose])

  useEffect(() => {
    const sebelumnya = document.activeElement
    const overflowSebelumnya = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const selectorFokus = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    // Fokuskan isian body; tombol tutup hanya fallback.
    const fokusPertama = panel.current?.querySelector(
      selectorFokus.split(', ').map((s) => `.ds-modal-body ${s}`).join(', '),
    ) || panel.current?.querySelector(selectorFokus)
    ;(fokusPertama || panel.current)?.focus()

    function keyboard(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        tutupRef.current?.()
        return
      }
      if (event.key !== 'Tab' || !panel.current) return
      const fokus = [...panel.current.querySelectorAll(selectorFokus)]
        .filter((el) => el.offsetParent !== null)
      if (!fokus.length) return
      const pertama = fokus[0]
      const terakhir = fokus[fokus.length - 1]
      if (event.shiftKey && document.activeElement === pertama) {
        event.preventDefault()
        terakhir.focus()
      } else if (!event.shiftKey && document.activeElement === terakhir) {
        event.preventDefault()
        pertama.focus()
      }
    }

    document.addEventListener('keydown', keyboard)
    return () => {
      document.body.style.overflow = overflowSebelumnya
      document.removeEventListener('keydown', keyboard)
      if (sebelumnya instanceof HTMLElement) sebelumnya.focus()
    }
  }, [])

  return (
    <div className="ds-modal-backdrop" role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="ds-modal" ref={panel} role="dialog" aria-modal="true"
        aria-labelledby={titleId} tabIndex={-1}>
        <header>
          <h2 id={titleId}>{title}</h2>
          <button className="ds-icon-btn" onClick={onClose} aria-label="Tutup"><X size={19} /></button>
        </header>
        <div className="ds-modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  )
}


export function ConfirmModal({
  title, message, children, confirmLabel = 'Lanjutkan', busy = false,
  tone = 'danger', onConfirm, onClose,
}) {
  return (
    <Modal
      title={title}
      onClose={() => { if (!busy) onClose() }}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Batal</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
            {busy ? 'Memproses…' : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="ds-confirm">
        <span className={`ds-confirm-icon ${tone}`}><AlertTriangle size={22} /></span>
        <div><p>{message}</p>{children}</div>
      </div>
    </Modal>
  )
}

async function salinTeks(teks) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(teks)
    return
  }
  const area = document.createElement('textarea')
  area.value = teks
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  area.remove()
  if (!ok) throw new Error('Penyalinan tidak didukung browser')
}

export function CopyButton({ value, label = 'Salin', className = '', variant = 'secondary' }) {
  const [tersalin, setTersalin] = useState(false)
  const [gagal, setGagal] = useState(false)
  async function salin() {
    setGagal(false)
    try {
      await salinTeks(value)
      setTersalin(true)
      setTimeout(() => setTersalin(false), 1800)
    } catch {
      setGagal(true)
      setTimeout(() => setGagal(false), 2500)
    }
  }
  return (
    <Button variant={variant} className={className} onClick={salin} disabled={!value}>
      {tersalin ? <Check size={15} /> : <Copy size={15} />}
      {tersalin ? 'Tersalin' : gagal ? 'Gagal menyalin' : label}
    </Button>
  )
}

export function Field({ label, children, hint }) {
  return (
    <label className="ds-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

export function SecretField({ label, hint, value, onChange, tampil, onToggle, disabled, onCaps, minLength = 10, autoComplete = 'new-password' }) {
  return (
    <Field label={label} hint={hint}>
      <span className="ds-secret-wrap">
        <input
          type={tampil ? 'text' : 'password'}
          required minLength={minLength} disabled={disabled}
          value={value}
          onChange={onChange}
          onKeyDown={onCaps} onKeyUp={onCaps}
          autoComplete={autoComplete}
        />
        <button
          type="button" className="ds-secret-toggle"
          aria-label={tampil ? `Sembunyikan ${label.toLowerCase()}` : `Tampilkan ${label.toLowerCase()}`}
          onClick={onToggle}
        >
          {tampil ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
    </Field>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function formatDate(iso) {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
      .format(new Date(`${iso}T00:00:00`))
  } catch { return iso }
}

// eslint-disable-next-line react-refresh/only-export-components
export function formatDateTime(value) {
  if (!value) return 'Belum pernah'
  return String(value).replace('T', ' ').slice(0, 16)
}

// eslint-disable-next-line react-refresh/only-export-components
export function pct(value) {
  return value == null ? '—' : `${Math.round(value * 100)}%`
}
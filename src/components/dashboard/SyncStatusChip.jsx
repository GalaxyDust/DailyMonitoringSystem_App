import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock3, RefreshCw } from 'lucide-react'
import { useDashboard } from '../../context/DashboardContext'

function jamSinkron(value) {
  if (!value) return 'Belum pernah'
  return String(value).slice(11, 16).replace(':', '.')
}

// Status sinkronisasi memakai sumber dan revisi yang sama dengan TV.
export default function SyncStatusChip() {
  const { syncStatus, syncBusy, syncError, sinkronkan, canSync } = useDashboard()
  const [open, setOpen] = useState(false)
  const [pesan, setPesan] = useState('')
  const [galat, setGalat] = useState(false)
  const wrap = useRef(null)
  const chipBtnRef = useRef(null)
  const popRef = useRef(null)

  const s = syncStatus || {}
  const tone = s.gagal > 0 ? 'bad' : (s.terakhir ? 'ok' : 'warn')
  const jam = jamSinkron(s.terakhir)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (wrap.current && !wrap.current.contains(event.target)) setOpen(false)
    }
    popRef.current?.focus({ preventScroll: true })
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      chipBtnRef.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  async function jalan() {
    if (syncBusy) return
    setPesan('')
    setGalat(false)
    try {
      const r = await sinkronkan()
      const k = r.ringkas || {}
      setPesan(r.demo
        ? `Data dummy dimuat ulang · ${k.baris || 0} baris hari ini.`
        : `Selesai · ${k.berhasil || 0}/${k.jumlah || 0} sumber · ${k.tambah || 0} baru · ${k.ubah || 0} ubah.`)
      setGalat((k.gagal || 0) > 0)
    } catch (e) {
      setGalat(true)
      setPesan(e.message)
    }
  }

  return (
    <div className="ds-sync-wrap" ref={wrap}>
      <button
        ref={chipBtnRef}
        type="button"
        className={`ds-sync-chip ${tone}${syncBusy ? ' busy' : ''}`}
        aria-busy={syncBusy}
        onClick={() => setOpen((buka) => !buka)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Status sinkronisasi dashboard dan TV"
      >
        <span className="ds-sync-dot" aria-hidden="true" />
        <span className="ds-sync-text">
          {syncBusy ? 'Menyinkronkan…' : (s.terakhir ? `Sinkron ${jam}` : 'Belum sinkron')}
        </span>
        {s.gagal > 0 && <b className="ds-sync-count">{s.gagal}</b>}
      </button>

      {open && (
        <div className="ds-sync-pop" role="dialog" aria-label="Status sinkronisasi" ref={popRef} tabIndex={-1}>
          <div className="ds-sync-pop-head">
            <div>
              <b>Status sinkronisasi</b>
              <small>{s.jumlah_sumber || 0} sumber · {s.aktif || 0} aktif</small>
            </div>
            <span className={`ds-sync-pill ${tone}`}>
              {s.gagal > 0 ? <><AlertTriangle size={13} /> Perlu perhatian</> : (s.terakhir ? <><CheckCircle2 size={13} /> Sinkron</> : <><Clock3 size={13} /> Menunggu</>)}
            </span>
          </div>

          <div className="ds-sync-pop-grid">
            <div><small>SINKRON TERAKHIR</small><b>{s.terakhir || '—'}</b></div>
            <div><small>SUMBER GAGAL</small><b className={s.gagal ? 'bad' : ''}>{s.gagal || 0}</b></div>
          </div>

          {pesan && (
            <p className={`ds-sync-message${galat ? ' bad' : ''}`} role={galat ? 'alert' : 'status'}>{pesan}</p>
          )}
          {syncError && !pesan && <p className="ds-sync-message bad" role="alert">{syncError}</p>}

          <div className="ds-sync-pop-actions">
            <button type="button" onClick={jalan} disabled={syncBusy || !canSync} title={!canSync ? 'Hanya Admin/PDCA yang dapat memicu dari dashboard' : undefined}>
              <RefreshCw size={14} className={syncBusy ? 'spin' : ''} />
              {syncBusy ? 'Memproses…' : 'Sinkronkan sekarang'}
            </button>
            <Link to="/dashboard/sinkronisasi" onClick={() => setOpen(false)}>Halaman detail</Link>
          </div>

          {!canSync && (
            <p className="ds-sync-note">Role Anda hanya dapat melihat status. Admin/PDCA memicu dari sini; TV memakai tombol <b>S</b>.</p>
          )}
          <small className="ds-sync-pop-foot">TV menyegarkan ≤10 dtk · dashboard ≤20 dtk. Sinkron dari TV juga terlihat di sini.</small>
        </div>
      )}
    </div>
  )
}

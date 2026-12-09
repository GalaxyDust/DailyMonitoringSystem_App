import { useEffect, useState } from 'react'
import { CalendarDays, ChevronDown, ListFilter, LockKeyhole, RefreshCw } from 'lucide-react'
import { PLANTS } from '../../constants'
import { useDashboard } from '../../context/DashboardContext'
import { api } from '../../api/client'
import { CopyButton } from './ui'

function formatTanggal(iso) {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function FilterBar({
  onRefresh, loading, showLine = true, showDate = true, showShift = true,
  sessionShift = false,
}) {
  const { plant, line, setLine, tanggal, setTanggal, kembaliHariIni, shift, setShift, plants, demo } = useDashboard()
  const [lineOptions, setLineOptions] = useState([])
  const [lineLoading, setLineLoading] = useState(true)
  const [tanggalData, setTanggalData] = useState([])
  const plantLabel = PLANTS.find((item) => item.kode === plant)?.panjang || plant

  useEffect(() => {
    if (!showLine) return undefined
    let aktif = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLineLoading(true)
    api.masterLine({ plant })
      .then((data) => {
        if (aktif) setLineOptions(data.lines || [])
      })
      .catch(() => { if (aktif) setLineOptions([]) })
      .finally(() => { if (aktif) setLineLoading(false) })
    return () => { aktif = false }
  }, [plant, showLine])

  useEffect(() => {
    if (!showDate) return undefined
    let aktif = true
    api.tanggalTersedia({ plant, line })
      .then((data) => { if (aktif) setTanggalData(data.tanggal || []) })
      .catch(() => { if (aktif) setTanggalData([]) })
    return () => { aktif = false }
  }, [plant, line, showDate])

  useEffect(() => {
    // Tautan lama/salah line jangan menyisakan seluruh halaman dalam status
    // galat. Setelah master selesai dimuat, kembali ke "Semua line".
    if (!lineLoading && line !== '*' && lineOptions.length && !lineOptions.includes(line)) {
      setLine('*')
    }
  }, [line, lineLoading, lineOptions, setLine])

  return (
    <div className="ds-filters" aria-label="Filter data dashboard">
      <div className="ds-filter-title"><ListFilter size={16} /><span>Filter tampilan</span></div>
      <label className="ds-filter-plant">
        <span>Ruang plant</span>
        <div className="ds-select-wrap ds-plant-locked">
          <LockKeyhole size={14} />
          <select value={plant} disabled aria-label="Plant sesi">
            {PLANTS.filter((p) => plants.includes(p.kode)).map((p) => (
              <option key={p.kode} value={p.kode}>{p.panjang}</option>
            ))}
          </select>
        </div>
      </label>
      {showLine && <label>
        <span>Line produksi</span>
        <div className="ds-select-wrap">
          <select value={line} onChange={(e) => setLine(e.target.value)} disabled={lineLoading}>
            <option value="*">{lineLoading ? 'Memuat line…' : 'Semua line'}</option>
            {lineOptions.map((nama) => <option key={nama} value={nama}>{nama}</option>)}
          </select>
          <ChevronDown size={15} />
        </div>
      </label>}
      {showDate && <label>
        <span>Tanggal</span>
        <div className="ds-date-wrap">
          <CalendarDays size={15} />
          <input
            type="date"
            value={tanggal}
            onChange={(e) => {
              // Input tanggal yang dikosongkan jangan membuat filter tampil
              // kosong sementara API diam-diam memakai hari ini.
              if (e.target.value) { setTanggal(e.target.value); return }
              const d = new Date()
              setTanggal(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
            }}
            aria-label="Tanggal data"
          />
        </div>
      </label>}
      {showShift && <label>
        <span>{sessionShift ? 'Shift sesi' : 'Shift'}</span>
        <div className="ds-select-wrap">
          <select value={sessionShift && shift === '*' ? '1' : shift} onChange={(e) => setShift(e.target.value)}>
            {!sessionShift && <option value="*">Semua shift</option>}
            <option value="1">Shift 1</option>
            <option value="2">Shift 2</option>
            <option value="3">Shift 3</option>
          </select>
          <ChevronDown size={15} />
        </div>
      </label>}
      {showDate && (
        <button className="ds-refresh" onClick={kembaliHariIni} title="Kembali ke tanggal hari ini">
          <CalendarDays size={15} /><span>Hari ini</span>
        </button>
      )}
      {showDate && tanggalData[0] && tanggalData[0] !== tanggal && (
        <button
          className="ds-refresh ds-date-available"
          onClick={() => setTanggal(tanggalData[0])}
          title={`Buka tanggal terbaru yang memiliki data: ${formatTanggal(tanggalData[0])}`}
        >
          <CalendarDays size={15} /><span>Data terakhir</span>
        </button>
      )}
      {onRefresh && (
        <button className="ds-refresh" onClick={onRefresh} disabled={loading} title="Muat ulang data">
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
          <span>{loading ? 'Memuat…' : 'Refresh'}</span>
        </button>
      )}
      <CopyButton value={window.location.href} label="Bagikan tampilan" />
      {demo && <span className="ds-filter-demo">MODE DUMMY</span>}
      <span className="ds-filter-scope" title="Plant mengikuti sesi login">{plantLabel} · akses terkunci</span>
    </div>
  )
}
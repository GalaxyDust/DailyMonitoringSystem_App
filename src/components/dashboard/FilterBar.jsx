import { useEffect, useState } from 'react'
import { CalendarDays, ChevronDown, ListFilter, LockKeyhole, RefreshCw } from 'lucide-react'
import { PLANTS, shiftBerjalan, tanggalLokal } from '../../constants'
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
  const {
    plant, line, setLine, tanggal, setTanggal, kembaliHariIni, tanggalOtomatis,
    shift, setShift, plants,
  } = useDashboard()
  const [lineOptions, setLineOptions] = useState([])
  const [lineLoading, setLineLoading] = useState(true)
  const [lineError, setLineError] = useState('')
  const [muatUlangLine, setMuatUlangLine] = useState(0)
  const [tanggalData, setTanggalData] = useState([])
  const [tanggalError, setTanggalError] = useState('')
  const [muatUlangTanggal, setMuatUlangTanggal] = useState(0)
  const sekarang = new Date()
  const shiftTampil = sessionShift && shift === '*'
    ? (tanggal === tanggalLokal(sekarang) ? shiftBerjalan(sekarang) : '1')
    : shift

  useEffect(() => {
    if (!showLine) return undefined
    let aktif = true
    Promise.resolve()
      .then(() => {
        if (!aktif) return undefined
        setLineLoading(true)
        setLineError('')
        return api.masterLine({ plant })
      })
      .then((data) => {
        if (aktif) setLineOptions(data.lines || [])
      })
      .catch(() => {
        if (aktif) {
          setLineOptions([])
          setLineError('Daftar line gagal dimuat.')
        }
      })
      .finally(() => { if (aktif) setLineLoading(false) })
    return () => { aktif = false }
  }, [plant, showLine, muatUlangLine])

  useEffect(() => {
    if (!showDate) return undefined
    let aktif = true
    Promise.resolve()
      .then(() => {
        if (!aktif) return undefined
        setTanggalError('')
        return api.tanggalTersedia({ plant, line })
      })
      .then((data) => { if (aktif) setTanggalData(data.tanggal || []) })
      .catch(() => {
        if (aktif) {
          setTanggalData([])
          setTanggalError('Daftar tanggal tersedia gagal dimuat.')
        }
      })
    return () => { aktif = false }
  }, [plant, line, showDate, muatUlangTanggal])

  // Line dari URL yang tidak ada di master diperlihatkan apa adanya,
  // lalu dikembalikan ke "Semua line".
  const lineTidakDikenal = !lineLoading && !lineError && line !== '*'
    && lineOptions.length > 0 && !lineOptions.includes(line)
  useEffect(() => {
    if (lineTidakDikenal) setLine('*')
  }, [lineTidakDikenal, setLine])

  return (
    <div className="ds-filters" aria-label="Filter data dashboard">
      <div className="ds-filter-title"><ListFilter size={16} /><span>Filter</span></div>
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
          <select
            value={line}
            onChange={(e) => setLine(e.target.value)}
            disabled={lineLoading || Boolean(lineError)}
            aria-describedby={lineTidakDikenal ? 'ds-line-invalid-note' : undefined}
          >
            <option value="*">
              {lineLoading ? 'Memuat line…' : lineError ? 'Line tidak tersedia' : 'Semua line'}
            </option>
            {lineOptions.map((nama) => <option key={nama} value={nama}>{nama}</option>)}
          </select>
          <ChevronDown size={15} />
        </div>
      </label>}
      {showDate && <label>
        <span>Tanggal{tanggalOtomatis ? ' · otomatis hari ini' : ''}</span>
        <div className="ds-date-wrap">
          <CalendarDays size={15} />
          <input
            type="date"
            value={tanggal}
            onChange={(e) => {
              // Mengosongkan tanggal berarti kembali mengikuti hari berjalan.
              if (e.target.value) setTanggal(e.target.value)
              else kembaliHariIni()
            }}
            aria-label="Tanggal data"
          />
        </div>
      </label>}
      {showShift && <label>
        <span>{sessionShift ? 'Shift sesi' : 'Shift'}</span>
        <div className="ds-select-wrap">
          <select value={shiftTampil} onChange={(e) => setShift(e.target.value)}>
            {!sessionShift && <option value="*">Semua shift</option>}
            <option value="1">Shift 1</option>
            <option value="2">Shift 2</option>
            <option value="3">Shift 3</option>
          </select>
          <ChevronDown size={15} />
        </div>
      </label>}
      <div className="ds-filter-actions">
        {showDate && (
          <button
            className="ds-refresh"
            onClick={kembaliHariIni}
            disabled={tanggalOtomatis}
            aria-pressed={tanggalOtomatis}
            title="Kembali mengikuti tanggal hari ini"
          >
            <CalendarDays size={15} /><span>{tanggalOtomatis ? 'Hari ini · otomatis' : 'Hari ini'}</span>
          </button>
        )}
        {showDate && !tanggalError && tanggalData[0] && tanggalData[0] !== tanggal && (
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
      </div>

      {lineError && (
        <p className="ds-filter-error" role="alert">
          <span>{lineError} Pilihan line tidak tersedia untuk sementara.</span>
          <button type="button" onClick={() => setMuatUlangLine((n) => n + 1)}>Coba lagi</button>
        </p>
      )}
      {lineTidakDikenal && (
        <p className="ds-filter-note" id="ds-line-invalid-note" role="status">
          Line pada tautan tidak terdaftar untuk plant ini — ditampilkan semua line.
        </p>
      )}
      {tanggalError && (
        <p className="ds-filter-error" role="alert">
          <span>{tanggalError}</span>
          <button type="button" onClick={() => setMuatUlangTanggal((n) => n + 1)}>Coba lagi</button>
        </p>
      )}
    </div>
  )
}

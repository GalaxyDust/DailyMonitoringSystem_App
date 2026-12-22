import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { ROLE_ADMIN, tanggalLokal } from '../constants'
import { useAuth } from './AuthContext'

const DashboardContext = createContext(null)

const SHIFT_VALID = ['1', '2', '3']

// Validasi tanggal kalender sungguhan, bukan sekadar pola digit.
function tanggalValid(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

export function DashboardProvider({ children }) {
  const { user, demo: demoLingkungan } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()

  // Plant hanya dari sesi server, tidak pernah dari URL.
  const plant = user?.plant || 'Snack'
  const plants = useMemo(() => (plant ? [plant] : []), [plant])
  // Demo adalah fakta sesi dari server — halaman tidak boleh menimpanya.
  const demo = Boolean(demoLingkungan)

  // Filter line/shift/tanggal dibaca langsung dari URL (satu sumber
  // kebenaran); setter cukup menulis URL, tanpa state cermin/effect balik.
  const line = searchParams.get('line') || '*'
  const shiftParam = searchParams.get('shift') || '*'
  const shift = SHIFT_VALID.includes(shiftParam) ? shiftParam : '*'

  const paramTanggal = searchParams.get('tanggal') || ''
  const paramValid = tanggalValid(paramTanggal)
  const [hariIni, setHariIni] = useState(() => tanggalLokal())
  const [tanggalManual, setTanggalManual] = useState(() =>
    paramValid ? paramTanggal : tanggalLokal())
  const [tanggalOtomatis, setTanggalOtomatis] = useState(!paramValid)
  const tanggal = paramValid ? paramTanggal : (tanggalOtomatis ? hariIni : tanggalManual)

  // Hari berjalan berganti sendiri selama mode otomatis aktif.
  useEffect(() => {
    if (!tanggalOtomatis) return undefined
    const timer = setInterval(() => setHariIni(tanggalLokal()), 30000)
    return () => clearInterval(timer)
  }, [tanggalOtomatis])

  const perbaruiParam = useCallback((kunci, nilai) => {
    const next = new URLSearchParams(searchParams)
    if (!nilai || nilai === '*') next.delete(kunci)
    else next.set(kunci, nilai)
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const setLine = useCallback((nilai) => perbaruiParam('line', nilai), [perbaruiParam])
  const setShift = useCallback((nilai) => perbaruiParam('shift', nilai), [perbaruiParam])

  const setTanggal = useCallback((nilai) => {
    if (!tanggalValid(nilai)) return
    setTanggalManual(nilai)
    setTanggalOtomatis(false)
    perbaruiParam('tanggal', nilai)
  }, [perbaruiParam])

  const kembaliHariIni = useCallback(() => {
    setTanggalOtomatis(true)
    setHariIni(tanggalLokal())
    perbaruiParam('tanggal', null)
  }, [perbaruiParam])

  // Parameter divisi milik halaman Kasus; dibersihkan saat berpindah halaman.
  useEffect(() => {
    if (location.pathname !== '/dashboard/kasus' && searchParams.has('divisi')) {
      const next = new URLSearchParams(searchParams)
      next.delete('divisi')
      setSearchParams(next, { replace: true })
    }
  }, [location.pathname, searchParams, setSearchParams])

  const canSync = Boolean(user && ROLE_ADMIN.includes(user.role))
  const [syncStatus, setSyncStatus] = useState(null)
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncError, setSyncError] = useState('')
  const revisiTerakhir = useRef('')
  const muatStatusRef = useRef(null)
  const sinkronRef = useRef(false)

  const muatStatus = useCallback(async () => {
    if (muatStatusRef.current) return muatStatusRef.current
    muatStatusRef.current = (async () => {
      try {
        const hasil = await api.status({ plant })
        setSyncStatus(hasil)
        setSyncError('')
        const revisi = hasil.revisi || ''
        let berubah = false
        if (revisiTerakhir.current && revisi && revisi !== revisiTerakhir.current) {
          berubah = true
          window.dispatchEvent(new Event('dms:data-changed'))
        }
        if (revisi) revisiTerakhir.current = revisi
        return { ...hasil, berubah }
      } catch (err) {
        setSyncError(err.message)
        return null
      } finally {
        muatStatusRef.current = null
      }
    })()
    return muatStatusRef.current
  }, [plant])

  // Polling 20 dtk + saat tab aktif kembali.
  useEffect(() => {
    if (!user) return undefined
    let aktif = true
    const jalan = () => {
      if (!aktif || document.visibilityState === 'hidden') return
      muatStatus()
    }
    jalan()
    const timer = setInterval(jalan, 20000)
    const onVisible = () => { if (document.visibilityState === 'visible') jalan() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      aktif = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [user, muatStatus])

  // Muat ulang status + seluruh data halaman yang sedang tampil.
  const segarkan = useCallback(async () => {
    const status = await muatStatus()
    if (!status?.berubah) window.dispatchEvent(new Event('dms:data-changed'))
    return status
  }, [muatStatus])

  const sinkronkan = useCallback(async (sumberId = '') => {
    if (sinkronRef.current) throw new Error('Sinkronisasi sedang berjalan')
    sinkronRef.current = true
    setSyncBusy(true)
    setSyncError('')
    try {
      const hasil = await api.sync({
        plant,
        ...(sumberId ? { sumber_id: sumberId } : {}),
      })
      const status = await muatStatus()
      if (!status?.berubah) window.dispatchEvent(new Event('dms:data-changed'))
      return hasil
    } catch (err) {
      setSyncError(err.message)
      throw err
    } finally {
      sinkronRef.current = false
      setSyncBusy(false)
    }
  }, [plant, muatStatus])

  const value = useMemo(() => ({
    plant, line, setLine, tanggal, setTanggal, kembaliHariIni, tanggalOtomatis,
    shift, setShift, plants, demo,
    filters: { plant, line, tanggal, shift },
    syncStatus, syncBusy, syncError, sinkronkan, muatStatus, segarkan, canSync,
  }), [
    plant, line, setLine, tanggal, setTanggal, kembaliHariIni, tanggalOtomatis,
    shift, setShift, plants, demo, syncStatus, syncBusy, syncError,
    sinkronkan, muatStatus, segarkan, canSync,
  ])

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDashboard() {
  const ctx = useContext(DashboardContext)
  if (!ctx) throw new Error('useDashboard harus di dalam DashboardProvider')
  return ctx
}

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { ROLE_ADMIN, tanggalLokal } from '../constants'
import { useAuth } from './AuthContext'

const DashboardContext = createContext(null)

export function DashboardProvider({ children }) {
  const { user, demo: demoLingkungan } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  // Plant hanya dari sesi server; URL membawa filter non-sensitif.
  const urlAwal = useMemo(() => new URLSearchParams(window.location.search), [])
  const tanggalUrl = urlAwal.get('tanggal') || ''
  const tanggalValid = /^\d{4}-\d{2}-\d{2}$/.test(tanggalUrl)
  const shiftUrl = urlAwal.get('shift') || ''
  const [plant, setPlant] = useState(user?.plant || 'Snack')
  const [line, setLine] = useState(urlAwal.get('line') || '*')
  const [tanggal, setTanggalState] = useState(tanggalValid ? tanggalUrl : tanggalLokal())
  const [tanggalOtomatis, setTanggalOtomatis] = useState(!tanggalValid)
  const [shift, setShift] = useState(['1', '2', '3'].includes(shiftUrl) ? shiftUrl : '*')
  const [demo, setDemo] = useState(Boolean(demoLingkungan))
  // Revisi mencegah polling memuat ulang data yang tidak berubah.
  const [syncStatus, setSyncStatus] = useState(null)
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncError, setSyncError] = useState('')
  const revisiTerakhir = useRef('')

  // Filter ikut tersimpan di URL agar refresh dan tautan Bagikan konsisten.
  useEffect(() => {
    // Jangan menulis URL Akses saat role lain sedang diarahkan keluar.
    if (location.pathname.startsWith('/dashboard/akses') && !ROLE_ADMIN.includes(user?.role)) return
    const next = new URLSearchParams(window.location.search)
    if (line && line !== '*') next.set('line', line); else next.delete('line')
    if (tanggal) next.set('tanggal', tanggal)
    if (shift && shift !== '*') next.set('shift', shift); else next.delete('shift')
    if (location.pathname !== '/dashboard/kasus') next.delete('divisi')
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true })
    // searchParams dibaca saat efek berjalan; dependensi filter mencegah loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, tanggal, shift, location.pathname, user?.role])

  useEffect(() => {
    // Parameter yang tidak ada berarti pertahankan filter aktif.
    if (searchParams.has('line')) {
      const lineUrl = searchParams.get('line') || '*'
      if (lineUrl !== line) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLine(lineUrl)
      }
    }
    const tanggalBaru = searchParams.get('tanggal') || ''
    if (/^\d{4}-\d{2}-\d{2}$/.test(tanggalBaru) && tanggalBaru !== tanggal) {
      setTanggalOtomatis(false)
      setTanggalState(tanggalBaru)
    }
    if (searchParams.has('shift')) {
      const shiftUrlBaru = searchParams.get('shift') || '*'
      if (['*', '1', '2', '3'].includes(shiftUrlBaru) && shiftUrlBaru !== shift) {
        setShift(shiftUrlBaru)
      }
    }
    // searchParams memicu sinkronisasi; state hanya untuk mencegah penulisan ulang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // Tanggal mengikuti hari berjalan sampai pengguna memilih tanggal manual.
  const setTanggal = useCallback((nilai) => {
    setTanggalOtomatis(false)
    setTanggalState(nilai)
  }, [])

  const kembaliHariIni = useCallback(() => {
    setTanggalOtomatis(true)
    setTanggalState(tanggalLokal())
  }, [])

  useEffect(() => {
    if (!tanggalOtomatis) return undefined
    const cekHari = () => {
      const hariIni = tanggalLokal()
      setTanggalState((lama) => (lama === hariIni ? lama : hariIni))
    }
    const timer = setInterval(cekHari, 30000)
    return () => clearInterval(timer)
  }, [tanggalOtomatis])

  useEffect(() => {
    if (user?.plant) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPlant(user.plant)
      // Jangan reset line: tautan ?line=... sudah menjadi state awal.
    }
  }, [user])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDemo(Boolean(demoLingkungan))
  }, [demoLingkungan])

  const plants = useMemo(() => (user?.plant ? [user.plant] : []), [user])
  const canSync = Boolean(user && ROLE_ADMIN.includes(user.role))

  const muatStatus = useCallback(async () => {
    try {
      const hasil = await api.status({ plant })
      setSyncStatus(hasil)
      setSyncError('')
      const revisi = hasil.revisi || ''
      let berubah = false
      if (revisiTerakhir.current && revisi && revisi !== revisiTerakhir.current) {
        // Perubahan dari TV, watcher, atau pengguna lain.
        berubah = true
        window.dispatchEvent(new Event('dms:data-changed'))
      }
      if (revisi) revisiTerakhir.current = revisi
      return { ...hasil, berubah }
    } catch (err) {
      setSyncError(err.message)
      return null
    }
  }, [plant])

  // Polling 20 dtk + saat tab aktif kembali; TV memakai 15 dtk.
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

  const sinkronkan = useCallback(async (sumberId = '') => {
    setSyncBusy(true)
    setSyncError('')
    try {
      const hasil = await api.sync({
        plant,
        ...(sumberId ? { sumber_id: sumberId } : {}),
      })
      const status = await muatStatus()
      // Dispatch manual hanya bila status gagal dibaca atau revisi tidak berubah.
      if (!status?.berubah) {
        window.dispatchEvent(new Event('dms:data-changed'))
      }
      return hasil
    } catch (err) {
      setSyncError(err.message)
      throw err
    } finally {
      setSyncBusy(false)
    }
  }, [plant, muatStatus])

  const value = useMemo(() => ({
    plant, line, setLine, tanggal, setTanggal, kembaliHariIni, shift, setShift,
    plants, demo, setDemo, filters: { plant, line, tanggal, shift },
    syncStatus, syncBusy, syncError, sinkronkan, muatStatus, canSync,
  }), [
    plant, line, tanggal, setTanggal, kembaliHariIni, shift, plants, demo,
    syncStatus, syncBusy, syncError, sinkronkan, muatStatus, canSync,
  ])

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDashboard() {
  const ctx = useContext(DashboardContext)
  if (!ctx) throw new Error('useDashboard harus di dalam DashboardProvider')
  return ctx
}
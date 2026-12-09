import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from './AuthContext'

const DashboardContext = createContext(null)

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function DashboardProvider({ children }) {
  const { user, demo: demoLingkungan } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  // Tautan dapat membawa filter non-sensitif. Plant tidak pernah dibaca dari
  // URL karena selalu berasal dari sesi server.
  const urlAwal = useMemo(() => new URLSearchParams(window.location.search), [])
  const tanggalUrl = urlAwal.get('tanggal') || ''
  const tanggalValid = /^\d{4}-\d{2}-\d{2}$/.test(tanggalUrl)
  const shiftUrl = urlAwal.get('shift') || ''
  // Plant selalu mengikuti sesi server. Tidak ada pilihan "semua plant".
  const [plant, setPlant] = useState(user?.plant || 'Snack')
  const [line, setLine] = useState(urlAwal.get('line') || '*')
  const [tanggal, setTanggalState] = useState(tanggalValid ? tanggalUrl : today)
  const [tanggalOtomatis, setTanggalOtomatis] = useState(!tanggalValid)
  const [shift, setShift] = useState(['1', '2', '3'].includes(shiftUrl) ? shiftUrl : '*')
  const [demo, setDemo] = useState(Boolean(demoLingkungan))

  // Filter utama ikut tersimpan di URL agar refresh dan tombol Bagikan
  // menghasilkan tampilan yang sama. Parameter halaman (mis. divisi) dijaga.
  useEffect(() => {
    // Halaman Akses hanya untuk admin. Saat role lain diarahkan keluar,
    // jangan tulis ulang query pada path lama — replace URL tersebut dapat
    // memenangkan balapan dengan <Navigate to="/dashboard"> dan menghasilkan
    // halaman kosong tanpa redirect.
    if (location.pathname.startsWith('/dashboard/akses') && user?.role !== 'admin') return
    const next = new URLSearchParams(window.location.search)
    if (line && line !== '*') next.set('line', line); else next.delete('line')
    if (tanggal) next.set('tanggal', tanggal)
    if (shift && shift !== '*') next.set('shift', shift); else next.delete('shift')
    if (location.pathname !== '/dashboard/kasus') next.delete('divisi')
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true })
    // searchParams sengaja dibaca saat efek berjalan; dependensi filter mencegah
    // penulisan berulang ketika router menerbitkan objek parameter baru.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, tanggal, shift, location.pathname, user?.role])

  // Tombol Back/Forward dan tautan eksternal membawa filter melalui URL.
  // Sinkronkan kembali ke state tanpa membaca plant (selalu dari sesi).
  useEffect(() => {
    // Parameter yang tidak ada berarti pertahankan konteks. Ini mencegah
    // menu menuju /dashboard/absensi (tanpa query) menghapus line aktif
    // sebelum efek penulisan URL sempat menambahkan filter tersebut.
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
    // searchParams adalah pemicu navigasi. Nilai state dipakai hanya untuk
    // mencegah penulisan ulang ketika nilainya memang sudah sama.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // Filter tanggal mengikuti hari berjalan selama pengguna belum memilih
  // tanggal manual. Dashboard yang dibiarkan terbuka melewati tengah malam
  // tetap menampilkan data hari ini, sama seperti TV.
  const setTanggal = useCallback((nilai) => {
    setTanggalOtomatis(false)
    setTanggalState(nilai)
  }, [])

  const kembaliHariIni = useCallback(() => {
    setTanggalOtomatis(true)
    setTanggalState(today())
  }, [])

  useEffect(() => {
    if (!tanggalOtomatis) return undefined
    const cekHari = () => {
      const hariIni = today()
      setTanggalState((lama) => (lama === hariIni ? lama : hariIni))
    }
    const timer = setInterval(cekHari, 30000)
    return () => clearInterval(timer)
  }, [tanggalOtomatis])

  useEffect(() => {
    if (user?.plant) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPlant(user.plant)
      // Jangan mereset line di sini. Saat /api/me selesai, tautan dalam
      // seperti ?line=Line 9 sudah menjadi state awal. Reset di efek ini
      // membuat URL langsung berubah menjadi "Semua line".
    }
  }, [user])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDemo(Boolean(demoLingkungan))
  }, [demoLingkungan])

  const plants = useMemo(() => (user?.plant ? [user.plant] : []), [user])

  const value = useMemo(() => ({
    // Plant sengaja read-only: hanya sesi server yang dapat menentukannya.
    plant, line, setLine, tanggal, setTanggal, kembaliHariIni, shift, setShift,
    plants, demo, setDemo, filters: { plant, line, tanggal, shift },
  }), [plant, line, tanggal, setTanggal, kembaliHariIni, shift, plants, demo])

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDashboard() {
  const ctx = useContext(DashboardContext)
  if (!ctx) throw new Error('useDashboard harus di dalam DashboardProvider')
  return ctx
}
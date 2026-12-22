import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, setCsrf } from '../api/client'

const AuthContext = createContext(null)

// Penanda perubahan sesi antar-tab: login/logout menulis kunci ini,
// tab lain yang mendengar event `storage` langsung memuat ulang sesi.
const KUNCI_SINKRON_SESI = 'dms-sesi'

function tandaiPerubahanSesi() {
  try {
    localStorage.setItem(KUNCI_SINKRON_SESI, String(Date.now()))
  } catch {
    // Penyimpanan lokal tidak tersedia (mode privat lama) — abaikan.
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [demo, setDemo] = useState(false)
  const [demoAkun, setDemoAkun] = useState([])
  const [loading, setLoading] = useState(true)
  const userRef = useRef(null)
  const muatRef = useRef(null)

  const bersihkan = useCallback(() => {
    userRef.current = null
    setUser(null)
    setCsrf(null)
    setDemoAkun([])
  }, [])

  const terapkanSesi = useCallback((d) => {
    setDemo(Boolean(d?.demo))
    setDemoAkun(Array.isArray(d?.demo_akun) ? d.demo_akun : [])
    if (d?.authenticated) {
      userRef.current = d.user
      setUser(d.user)
      setCsrf(d.csrf)
    } else {
      userRef.current = null
      setUser(null)
      setCsrf(null)
    }
  }, [])

  // Muat / muat ulang sesi. Panggilan bersamaan digabung menjadi satu
  // permintaan. Gagal jaringan TIDAK menghapus sesi yang sedang tampil:
  // pengguna tetap di pekerjaannya, sesi diperiksa lagi saat fokus kembali.
  const muatSesi = useCallback(() => {
    if (muatRef.current) return muatRef.current
    muatRef.current = api.me()
      .then(terapkanSesi)
      .catch(() => {
        if (!userRef.current) bersihkan()
      })
      .finally(() => {
        muatRef.current = null
        setLoading(false)
      })
    return muatRef.current
  }, [bersihkan, terapkanSesi])

  useEffect(() => {
    muatSesi()
    const onUnauthorized = () => {
      userRef.current = null
      setUser(null)
      setCsrf(null)
    }
    const onFocus = () => muatSesi()
    const onVisible = () => {
      if (document.visibilityState === 'visible') muatSesi()
    }
    const onStorage = (e) => {
      if (e.key === KUNCI_SINKRON_SESI) muatSesi()
    }
    window.addEventListener('dms:unauthorized', onUnauthorized)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('dms:unauthorized', onUnauthorized)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('storage', onStorage)
    }
  }, [muatSesi])

  const login = useCallback(async (payload) => {
    const d = await api.login(payload)
    userRef.current = d.user
    setUser(d.user)
    setCsrf(d.csrf)
    setDemo(Boolean(d.demo))
    setDemoAkun(Array.isArray(d.demo_akun) ? d.demo_akun : [])
    tandaiPerubahanSesi()
    return d.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      // Sesi di server mungkin sudah berakhir; UI tetap dibersihkan.
    } finally {
      bersihkan()
      tandaiPerubahanSesi()
    }
  }, [bersihkan])

  const value = useMemo(
    () => ({ user, loading, demo, demoAkun, login, logout }),
    [user, loading, demo, demoAkun, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus di dalam AuthProvider')
  return ctx
}

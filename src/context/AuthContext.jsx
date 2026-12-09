import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, setCsrf } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [demo, setDemo] = useState(false)
  const [loading, setLoading] = useState(true)

  const bersihkan = useCallback(() => {
    setUser(null)
    setCsrf(null)
  }, [])

  useEffect(() => {
    let aktif = true
    api.me()
      .then((d) => {
        if (!aktif) return
        setDemo(Boolean(d.demo))
        if (d.authenticated) {
          setUser(d.user)
          setCsrf(d.csrf)
        } else {
          bersihkan()
        }
      })
      .catch(bersihkan)
      .finally(() => { if (aktif) setLoading(false) })
    const onUnauthorized = () => bersihkan()
    window.addEventListener('dms:unauthorized', onUnauthorized)
    return () => {
      aktif = false
      window.removeEventListener('dms:unauthorized', onUnauthorized)
    }
  }, [bersihkan])

  const login = useCallback(async (payload) => {
    const d = await api.login(payload)
    setUser(d.user)
    setCsrf(d.csrf)
    setDemo(Boolean(d.demo))
    return d.user
  }, [])

  const logout = useCallback(async () => {
    try { await api.logout() } finally { bersihkan() }
  }, [bersihkan])

  const value = useMemo(
    () => ({ user, loading, demo, login, logout }),
    [user, loading, demo, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus di dalam AuthProvider')
  return ctx
}
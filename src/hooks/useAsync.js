import { useCallback, useEffect, useRef, useState } from 'react'

export function useAsync(fn, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  // `refreshing`: pemuatan ulang dengan data lama yang masih ditampilkan,
  // agar indikator sibuk tidak menyala seolah halaman kosong dari awal.
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const dataRef = useRef(null)

  const reload = useCallback(() => setTick((n) => n + 1), [])

  const simpanData = useCallback((d) => {
    dataRef.current = d
    setData(d)
  }, [])

  // Satu kanal perubahan untuk seluruh dashboard. Saat sinkronisasi (dari
  // dashboard, TV, atau watcher) menaikkan revisi, semua halaman yang memakai
  // useAsync ikut memuat ulang tanpa perlu refresh manual.
  useEffect(() => {
    const onDataChanged = () => setTick((n) => n + 1)
    window.addEventListener('dms:data-changed', onDataChanged)
    return () => window.removeEventListener('dms:data-changed', onDataChanged)
  }, [])

  useEffect(() => {
    let aktif = true
    const controller = new AbortController()
    Promise.resolve()
      .then(() => {
        if (!aktif) return
        if (dataRef.current == null) {
          setLoading(true)
          setRefreshing(false)
        } else {
          setLoading(false)
          setRefreshing(true)
        }
        setError('')
      })
      .then(() => fn(controller.signal))
      .then((d) => {
        if (aktif) {
          simpanData(d)
          setRefreshing(false)
        }
      })
      .catch((e) => {
        if (aktif) {
          // Pembatalan karena pindah filter/halaman bukan kegagalan data.
          if (e?.name !== 'AbortError') setError(e.message || 'Gagal memuat data')
          setRefreshing(false)
        }
      })
      .finally(() => {
        if (aktif) setLoading(false)
      })
    return () => {
      aktif = false
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  return { data, loading, refreshing, error, reload, setData: simpanData }
}

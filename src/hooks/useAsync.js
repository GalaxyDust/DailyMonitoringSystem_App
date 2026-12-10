import { useCallback, useEffect, useState } from 'react'

export function useAsync(fn, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  const reload = useCallback(() => setTick((n) => n + 1), [])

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
    Promise.resolve()
      .then(() => {
        if (aktif) {
          setLoading(true)
          setError('')
        }
      })
      .then(fn)
      .then((d) => { if (aktif) setData(d) })
      .catch((e) => { if (aktif) setError(e.message || 'Gagal memuat data') })
      .finally(() => { if (aktif) setLoading(false) })
    return () => { aktif = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  return { data, loading, error, reload, setData }
}
import { useEffect, useState } from 'react'

/** Status koneksi browser untuk menandai data yang mungkin sudah basi. */
export default function useOnline() {
  const [online, setOnline] = useState(() => (
    typeof navigator === 'undefined' ? true : navigator.onLine
  ))

  useEffect(() => {
    const ubah = () => setOnline(navigator.onLine)
    window.addEventListener('online', ubah)
    window.addEventListener('offline', ubah)
    return () => {
      window.removeEventListener('online', ubah)
      window.removeEventListener('offline', ubah)
    }
  }, [])

  return online
}

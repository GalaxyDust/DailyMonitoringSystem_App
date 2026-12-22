import { useEffect, useState } from 'react'

// Nilai yang tertunda: berubah hanya setelah `value` stabil selama
// `delay` ms. Dipakai pencarian teks (Audit, Kasus) agar tidak ada
// satu request untuk setiap huruf yang diketik.
export function useDebouncedValue(value, delay = 400) {
  const [tertunda, setTertunda] = useState(value)
  useEffect(() => {
    const tunda = setTimeout(() => setTertunda(value), delay)
    return () => clearTimeout(tunda)
  }, [value, delay])
  return tertunda
}

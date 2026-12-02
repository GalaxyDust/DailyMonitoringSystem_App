/**
 * useNow — jam berjalan lokal (FRONTEND_STRUCTURE.md §4.4).
 * Memperbarui setiap `intervalMs` (default 1 detik). Cuma untuk TAMPILAN jam;
 * data kasus tetap dari polling /api/state (useDmsState).
 */
import { useEffect, useState } from 'react'

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])

  return now
}

export default useNow

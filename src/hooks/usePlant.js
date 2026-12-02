import { useEffect, useState } from 'react'
import { PLANTS } from '../constants'

const KUNCI = 'dms.plant'

/**
 * Plant aktif — FRONTEND_STRUCTURE.md §4.5 (`localStorage["dms.plant"]`).
 *
 * Dipakai Landing, Pillar, Absensi, dan Dashboard (plant picker).
 * Dipersist supaya pilihan bertahan antar navigasi dan setelah muat ulang.
 *
 * Urutan baca: `?plant=` → localStorage → `Snack`.
 * `?plant=` sengaja didahulukan agar kiosk TV bisa di-set sekali lewat URL
 * (`/?plant=EP`) — §5.1 mekanisme interim.
 */
export function usePlant() {
  const [plant, setPlantState] = useState(() => {
    try {
      const dariQuery = new URLSearchParams(window.location.search).get('plant')
      if (dariQuery && PLANTS.some((p) => p.kode === dariQuery)) return dariQuery

      const tersimpan = localStorage.getItem(KUNCI)
      if (tersimpan && PLANTS.some((p) => p.kode === tersimpan)) return tersimpan
    } catch {
      // localStorage bisa diblokir di kiosk — pakai default, jangan gagalkan render
    }
    return 'Snack'
  })

  useEffect(() => {
    try {
      localStorage.setItem(KUNCI, plant)
    } catch {
      // diabaikan dengan sengaja
    }
  }, [plant])

  return { plant, setPlant: setPlantState }
}

export default usePlant

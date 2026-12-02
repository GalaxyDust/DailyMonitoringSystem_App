/**
 * useDmsState — polling GET /api/state (15 dtk) + fallback data contoh.
 * FRONTEND_STRUCTURE.md §4.4/§8.
 *
 * - `state` selalu terisi: contoh dari `data/demoState.js` ditampilkan
 *   selama koneksi pertama, digantikan data live saat respons tiba.
 * - `online`: `true` = respons terakhir sukses; `false` = server tak
 *   terjangkau (halaman tetap tampil dengan data contoh + pita jujur).
 * - Polling berhenti otomatis saat komponen unmount.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { getState } from '../api/client'
import demoState from '../data/demoState'

export const INTERVAL_POLLING_MS = 15000

export function useDmsState({ plant = 'Snack', line = '*', demo = true, tanggal = null } = {}) {
  const [state, setState] = useState(demoState)
  const [online, setOnline] = useState(true)
  const [error, setError] = useState(null)
  const menyimpan = useRef(false)

  const muat = useCallback(async () => {
    try {
      const s = await getState({ plant, line, demo, tanggal })
      setState(s)
      setOnline(true)
      setError(null)
    } catch (e) {
      // Jangan timpa data yang sudah ada dengan kosong — biarkan contoh/live terakhir.
      setOnline(false)
      setError(e)
    }
  }, [plant, line, demo, tanggal])

  useEffect(() => {
    // Panggilan pertama ditunda ke macrotask agar tidak setState sinkron di dalam effect.
    const awal = setTimeout(muat, 0)
    const t = setInterval(muat, INTERVAL_POLLING_MS)
    return () => {
      clearTimeout(awal)
      clearInterval(t)
    }
  }, [muat])

  /** Tandai bahwa sedang ada POST berjalan agar polling tidak menimpa optimistic update terlalu cepat. */
  const setMenyimpan = useCallback((nilai) => {
    menyimpan.current = nilai
  }, [])

  return { state, online, error, refresh: muat, setMenyimpan, sedangMenyimpan: menyimpan }
}

export default useDmsState

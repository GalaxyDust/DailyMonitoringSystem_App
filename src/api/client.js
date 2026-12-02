/**
 * API client — satu-satunya pintu ke backend (FRONTEND_STRUCTURE.md §4.3).
 *
 * Base URL = origin yang sama. Di dev, Vite proxy meneruskan `/api`, `/qr`,
 * `/s` ke Flask `:8000` (vite.config.js). Di produksi, Flask/Nginx menyajikan
 * aplikasi dan `/api` dari origin yang sama. Tidak perlu CORS.
 *
 * Semua fungsi melempar Error dengan pesan Bahasa Indonesia; pemanggil
 * yang menampilkan Toast/pita status.
 */

const DASAR = ''

/** Baca state papan. `tanggal` opsional (ISO) — tanpa itu backend memilih tanggal terpadat (demo) atau hari ini. */
export async function getState({ plant = 'Snack', line = '*', demo = true, tanggal } = {}) {
  const q = new URLSearchParams({ plant, line, demo: demo ? '1' : '0' })
  if (tanggal) q.set('tanggal', tanggal)
  return minta(`/api/state?${q}`)
}

/** Tandai kehadiran satu orang. Melempar Error berstatus 409 bila sesi sudah dikonfirmasi. */
export async function postAbsensi({ plant = 'Snack', line = '*', nama, status, perangkat = 'web' }) {
  return minta('/api/absensi', {
    method: 'POST',
    body: JSON.stringify({ plant, line, nama, status, perangkat }),
  })
}

/**
 * Paksa sinkron Excel sekarang (tombol "↻ Sinkron sekarang", biasanya PDCA/TL).
 * Tanpa `sumber_id` = semua sumber; respons: { ok, hasil: [{ sumber_id, ... }] }.
 */
export async function postSync({ sumber_id } = {}) {
  return minta('/api/sync', {
    method: 'POST',
    body: JSON.stringify(sumber_id ? { sumber_id } : {}),
  })
}

/** Supervisor/DH membuka ulang sesi yang sudah dikonfirmasi (alasan tercatat). */
export async function postBuka({ plant = 'Snack', line = '*', pelaku = 'supervisor', alasan }) {
  return minta('/api/buka', {
    method: 'POST',
    body: JSON.stringify({ plant, line, pelaku, alasan }),
  })
}

/** Konfirmasi seluruh absensi (pintu gerbang). Sisa `belum pasti` → `hadir` di server. */
export async function postKonfirmasi({ plant = 'Snack', line = '*', pelaku = 'web' }) {
  return minta('/api/konfirmasi', {
    method: 'POST',
    body: JSON.stringify({ plant, line, pelaku }),
  })
}

/** Wrapper fetch — pesan error menyertakan status HTTP bila ada. */
async function minta(path, opsi = {}) {
  let respons
  try {
    respons = await fetch(DASAR + path, {
      headers: { 'Content-Type': 'application/json', ...(opsi.headers ?? {}) },
      ...opsi,
    })
  } catch {
    throw new Error('Tidak bisa menghubungi server DMS. Periksa jaringan / server.')
  }

  let isi = null
  try {
    isi = await respons.json()
  } catch {
    // bukan JSON — biarkan null
  }

  if (!respons.ok) {
    const pesan = isi?.pesan || isi?.error || `Server menolak (HTTP ${respons.status})`
    const error = new Error(pesan)
    error.status = respons.status
    throw error
  }
  return isi
}

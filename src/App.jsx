import { HashRouter, Route, Routes } from 'react-router-dom'
import RequireRole from './components/RequireRole'
import Dashboard from './pages/Dashboard'
import Main from './pages/Main'
import NotFound from './pages/NotFound'

/**
 * Router aplikasi — FRONTEND_STRUCTURE.md §4.1.
 *
 * `HashRouter` dipakai karena aplikasi bisa dilayani sebagai berkas statis
 * tanpa aturan rewrite di server (§2 baris "Routing").
 *
 * Route:
 * - `/`           → Landing TV (A-01), publik, tanpa login
 * - `/dashboard`  → Dashboard ringkasan, HANYA PDCA & TL (A-02),
 *                   dibungkus <RequireRole> — rute benar-benar ditolak
 * - `*`           → NotFound (404)
 *
 * Belum dibuat: `/pilar/:key` dan `/absensi`. Sengaja tidak didaftarkan
 * supaya jatuh ke `*` — lebih jujur daripada halaman kosong.
 */
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Main />} />

        {/* A-02: rute terproteksi — role lain dialihkan ke `/` */}
        <Route
          path="/dashboard"
          element={
            <RequireRole allow={['pdca', 'tl']}>
              <Dashboard />
            </RequireRole>
          }
        />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </HashRouter>
  )
}

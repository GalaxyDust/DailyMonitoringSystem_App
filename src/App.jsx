import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import RequireRole from './components/RequireRole'
import Absensi from './pages/Absensi'
import Dashboard from './pages/Dashboard'
import Main from './pages/Main'
import NotFound from './pages/NotFound'
import Pillar from './pages/Pillar'

/**
 * Router aplikasi — FRONTEND_STRUCTURE.md §4.1.
 *
 * `HashRouter` dipakai karena aplikasi bisa dilayani sebagai berkas statis
 * tanpa aturan rewrite di server (§2 baris "Routing").
 *
 * Route:
 * - `/`           → Landing TV (A-01), publik, tanpa login
 * - `/pilar`      → redirect ke `/` (bukan `/dashboard`, A-02)
 * - `/pilar/:key` → Pillar (satu komponen untuk 5 divisi), publik
 * - `/absensi`    → Absensi, publik
 * - `/dashboard`  → Dashboard ringkasan, HANYA PDCA & TL (A-02),
 *                   dibungkus <RequireRole> — rute benar-benar ditolak
 * - `*`           → NotFound (404)
 *
 * Kelima halaman brief sudah terdaftar.
 */
export default function App() {
  return (
    <ErrorBoundary>
      <HashRouter>
      <Routes>
        <Route path="/" element={<Main />} />

        {/* §5: /pilar tanpa key → landing, bukan rute terproteksi */}
        <Route path="/pilar" element={<Navigate to="/" replace />} />
        <Route path="/pilar/:key" element={<Pillar />} />
        <Route path="/absensi" element={<Absensi />} />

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
    </ErrorBoundary>
  )
}

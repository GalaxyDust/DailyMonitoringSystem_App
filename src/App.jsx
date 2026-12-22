import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import RequireAuth from './components/RequireAuth'
import RequireGuest from './components/RequireGuest'
import { ROLE_ADMIN, ROLES } from './constants'
import DashboardLayout from './pages/dashboard/DashboardLayout'

const Landing = lazy(() => import('./pages/Landing'))
const Login = lazy(() => import('./pages/Login'))
const NotFound = lazy(() => import('./pages/NotFound'))
const Overview = lazy(() => import('./pages/dashboard/Overview'))
const Cases = lazy(() => import('./pages/dashboard/Cases'))
const Attendance = lazy(() => import('./pages/dashboard/Attendance'))
const Sync = lazy(() => import('./pages/dashboard/Sync'))
const Upload = lazy(() => import('./pages/dashboard/Upload'))
const Audit = lazy(() => import('./pages/dashboard/Audit'))
const Access = lazy(() => import('./pages/dashboard/Access'))
const Lines = lazy(() => import('./pages/dashboard/Lines'))
const LineDetail = lazy(() => import('./pages/dashboard/LineDetail'))
const Kpi = lazy(() => import('./pages/dashboard/Kpi'))

function PageFallback() {
  return (
    <div className="ds-splash" role="status" aria-live="polite">
      <span className="ds-loading-mark">DMS</span>
      <b>Memuat halaman…</b>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<RequireGuest><Login /></RequireGuest>} />
            <Route path="/dashboard" element={<RequireAuth><DashboardLayout /></RequireAuth>}>
              <Route index element={<Overview />} />
              <Route path="kasus" element={<Cases />} />
              <Route path="lini" element={<Lines />} />
              <Route path="lini/:line" element={<LineDetail />} />
              <Route path="kpi" element={<Kpi />} />
              <Route path="absensi" element={<Attendance />} />
              <Route path="sinkronisasi" element={<Sync />} />
              <Route path="upload" element={<Upload />} />
              <Route path="audit" element={<RequireAuth roles={ROLE_ADMIN}><Audit /></RequireAuth>} />
              <Route path="akses" element={<RequireAuth roles={[...ROLE_ADMIN, ROLES.TL]}><Access /></RequireAuth>} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}

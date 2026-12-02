import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Proxy dev: browser tetap di origin $5173; Vite meneruskan API ke Flask :8000.
// Tanpa ini fetch('/api/state') dari dev server gagal / kena CORS.
// Produksi: Flask menyajikan dist/ + /api dari origin yang sama (BACKEND_PLAN §5.1/P1).
const FLASK = process.env.DMS_FLASK_URL ?? 'http://localhost:8000'

// host + allowedHosts agar dev server bisa dibuka lewat host preview
// (bukan hanya localhost) dan dari perangkat lain di jaringan.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      '/api': FLASK,
      '/qr': FLASK,
      '/s': FLASK,
      '/fonts': FLASK,
    },
  },
  preview: { host: true, allowedHosts: true },
})

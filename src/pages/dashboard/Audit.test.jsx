import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Audit from './Audit'

const { auditMock } = vi.hoisted(() => ({ auditMock: vi.fn() }))

vi.mock('../../api/client', () => ({ api: { audit: auditMock } }))
vi.mock('../../context/DashboardContext', () => ({
  useDashboard: () => ({ plant: 'EP', demo: false }),
}))
vi.mock('../../components/dashboard/FilterBar', () => ({ default: () => null }))

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const BARIS_1 = [
  {
    id: 1, aksi: 'login', rinci: '{"role":"pdca","plant":"EP"}',
    pelaku: 'PDCA EP', plant: 'EP', waktu: '2026-12-22 08:30:00',
  },
  {
    id: 2, aksi: 'login_gagal', rinci: '{"alasan":"password_atau_akses","ip":"127.0.0.1"}',
    pelaku: 'tl@EP', plant: null, waktu: '2026-12-22 08:29:00',
  },
]

function renderAudit() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => root.render(<Audit />))
  return {
    container,
    unmount: () => {
      act(() => root.unmount())
      container.remove()
    },
  }
}

beforeEach(() => {
  document.body.innerHTML = ''
  auditMock.mockReset()
  auditMock.mockImplementation(async ({ page = 1 } = {}) => ({
    rows: page === 1 ? BARIS_1 : [],
    total: 30, page, pages: 2, per_page: 25,
  }))
})

describe('Audit', () => {
  it('baris tampil dengan label aksi dan rincian terbaca', async () => {
    const { container, unmount } = renderAudit()
    await vi.waitFor(() => {
      expect(container.textContent).toContain('Login berhasil')
      expect(container.textContent).toContain('role: pdca · plant: EP')
      expect(container.textContent).toContain('ip: 127.0.0.1')
      expect(container.textContent).toContain('Plant tidak dikenal')
    })
    unmount()
  })

  it('paginasi menampilkan total dan berpindah halaman', async () => {
    const { container, unmount } = renderAudit()
    await vi.waitFor(() => {
      expect(container.textContent).toContain('30 catatan · halaman 1 dari 2')
    })
    const tombol = [...container.querySelectorAll('button')]
    const berikutnya = tombol.find((b) => b.textContent === 'Berikutnya')
    const sebelumnya = tombol.find((b) => b.textContent === 'Sebelumnya')
    expect(sebelumnya.disabled).toBe(true)
    expect(berikutnya.disabled).toBe(false)
    await act(async () => berikutnya.click())
    await vi.waitFor(() => {
      expect(auditMock).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }))
      expect(container.textContent).toContain('halaman 2 dari 2')
    })
    unmount()
  })

  it('filter kategori memanggil ulang API dengan kategori terpilih', async () => {
    const { container, unmount } = renderAudit()
    await vi.waitFor(() => {
      expect(container.textContent).toContain('Login berhasil')
    })
    const select = container.querySelector('select[aria-label="Filter kategori audit"]')
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLSelectElement.prototype, 'value').set
    await act(async () => {
      setter.call(select, 'login')
      select.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    await vi.waitFor(() => {
      expect(auditMock).toHaveBeenCalledWith(expect.objectContaining({ kategori: 'login' }))
    })
    unmount()
  })
})

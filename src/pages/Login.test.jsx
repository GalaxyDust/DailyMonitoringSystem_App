import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Login from './Login'

const { loginMock } = vi.hoisted(() => ({ loginMock: vi.fn() }))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: loginMock,
    demo: true,
    demoAkun: [
      { role: 'pdca', plant: 'Snack', password: 'admin123', label: 'PDCA Snack' },
      { role: 'tl', plant: 'EP', password: 'admin123', label: 'TL EP' },
    ],
  }),
}))

globalThis.IS_REACT_ACT_ENVIRONMENT = true

function renderLogin() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => root.render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<p>halaman-dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  ))
  return {
    container,
    unmount: () => {
      act(() => root.unmount())
      container.remove()
    },
  }
}

function setNilai(el, nilai) {
  const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(el, nilai)
  el.dispatchEvent(new window.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
}

async function kirimForm(container) {
  const form = container.querySelector('form.login-card')
  await act(async () => {
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
  })
}

beforeEach(() => {
  loginMock.mockReset()
  document.body.innerHTML = ''
})

describe('Login', () => {
  it('hint demo mengikuti role dan plant terpilih', () => {
    const { container, unmount } = renderLogin()
    expect(container.textContent).toContain('PDCA SNACK')
    expect(container.textContent).toContain('admin123')
    unmount()
  })

  it('submit sukses memanggil login dan berpindah ke dashboard', async () => {
    loginMock.mockResolvedValue({})
    const { container, unmount } = renderLogin()
    act(() => setNilai(container.querySelector('#login-plant'), 'EP'))
    act(() => setNilai(container.querySelector('#login-password'), 'admin123'))
    await kirimForm(container)
    await vi.waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({ role: 'pdca', plant: 'EP', password: 'admin123' })
      expect(container.textContent).toContain('halaman-dashboard')
    })
    unmount()
  })

  it('error login ditampilkan', async () => {
    loginMock.mockRejectedValue(new Error('Password salah atau akses tidak aktif'))
    const { container, unmount } = renderLogin()
    act(() => setNilai(container.querySelector('#login-password'), 'salah'))
    await kirimForm(container)
    await vi.waitFor(() => {
      expect(container.querySelector('#login-error')?.textContent)
        .toContain('Password salah atau akses tidak aktif')
    })
    unmount()
  })

  it('Caps Lock terdeteksi dari keyboard', () => {
    const { container, unmount } = renderLogin()
    const input = container.querySelector('#login-password')
    const ev = new window.KeyboardEvent('keydown', { key: 'A', bubbles: true })
    Object.defineProperty(ev, 'getModifierState', { value: (k) => k === 'CapsLock' })
    act(() => input.dispatchEvent(ev))
    expect(container.querySelector('.login-capslock')).not.toBeNull()
    unmount()
  })
})

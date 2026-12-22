import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { formatDate, formatDateTime, pct, SecretField, StaleNote } from './ui'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

function renderUi(element) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => root.render(element))
  return {
    container,
    unmount: () => {
      act(() => root.unmount())
      container.remove()
    },
  }
}

describe('helper tanggal & persen', () => {
  it('formatDate memformat ISO menjadi tanggal Indonesia', () => {
    const hasil = formatDate('2026-12-22')
    expect(hasil).toContain('22')
    expect(hasil).toContain('2026')
    expect(hasil).not.toBe('—')
  })

  it('formatDate kosong menjadi tanda pisah', () => {
    expect(formatDate('')).toBe('—')
    expect(formatDate(null)).toBe('—')
  })

  it('formatDateTime memangkas T dan waktu ke menit', () => {
    expect(formatDateTime('2026-12-22T08:30:00')).toBe('2026-12-22 08:30')
    expect(formatDateTime(null)).toBe('Belum pernah')
  })

  it('pct membulatkan persen dan menangani null', () => {
    expect(pct(0.756)).toBe('76%')
    expect(pct(1)).toBe('100%')
    expect(pct(0)).toBe('0%')
    expect(pct(null)).toBe('—')
  })
})

describe('StaleNote', () => {
  it('menampilkan label, pesan error, dan tombol coba lagi', () => {
    const onRetry = vi.fn()
    const { container, unmount } = renderUi(
      <StaleNote label="Audit" error="jaringan putus" onRetry={onRetry} />,
    )
    const note = container.querySelector('.ds-stale-note')
    expect(note).not.toBeNull()
    expect(note.getAttribute('role')).toBe('alert')
    expect(note.textContent).toContain('Audit mungkin basi: jaringan putus')
    const tombol = note.querySelector('button')
    expect(tombol.textContent).toBe('Coba lagi')
    act(() => tombol.click())
    expect(onRetry).toHaveBeenCalledTimes(1)
    unmount()
  })
})

describe('SecretField', () => {
  it('input password tersembunyi dengan minLength 10 dan toggle memanggil onToggle', () => {
    const onToggle = vi.fn()
    const onChange = vi.fn()
    const { container, unmount } = renderUi(
      <SecretField
        label="Password baru"
        value="rahasia12345"
        onChange={onChange}
        tampil={false}
        onToggle={onToggle}
        disabled={false}
        onCaps={() => {}}
      />,
    )
    const input = container.querySelector('input')
    expect(input.type).toBe('password')
    expect(input.getAttribute('minlength')).toBe('10')
    expect(input.required).toBe(true)
    const tombol = container.querySelector('.ds-secret-toggle')
    expect(tombol.getAttribute('aria-label')).toBe('Tampilkan password baru')
    act(() => tombol.click())
    expect(onToggle).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('tampil=true memakai type text dan label sembunyikan', () => {
    const { container, unmount } = renderUi(
      <SecretField
        label="Password"
        value="rahasia12345"
        onChange={() => {}}
        tampil
        onToggle={() => {}}
        disabled={false}
        onCaps={() => {}}
      />,
    )
    expect(container.querySelector('input').type).toBe('text')
    expect(container.querySelector('.ds-secret-toggle').getAttribute('aria-label'))
      .toBe('Sembunyikan password')
    unmount()
  })
})

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

function Probe({ value, tangkap }) {
  const hasil = useDebouncedValue(value)
  tangkap(hasil)
  return null
}

function renderProbe(container) {
  const root = createRoot(container)
  return {
    gambar: (value) => act(() => root.render(<Probe value={value} tangkap={(h) => { container.dataset.hasil = h }} />)),
    unmount: () => act(() => root.unmount()),
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('useDebouncedValue', () => {
  it('nilai awal langsung tersedia', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const { gambar, unmount } = renderProbe(container)
    gambar('awal')
    expect(container.dataset.hasil).toBe('awal')
    unmount()
  })

  it('perubahan menunggu 400ms dan timer lama dibatalkan', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const { gambar, unmount } = renderProbe(container)
    gambar('awal')
    gambar('bar') // ketikan cepat: r -> ba -> bar
    act(() => vi.advanceTimersByTime(399))
    expect(container.dataset.hasil).toBe('awal')
    act(() => vi.advanceTimersByTime(1))
    expect(container.dataset.hasil).toBe('bar')
    unmount()
  })
})

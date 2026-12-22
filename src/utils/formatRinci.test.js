import { describe, expect, it } from 'vitest'
import { formatRinci } from './formatRinci'

describe('formatRinci', () => {
  it('kosong menjadi tanda pisah', () => {
    expect(formatRinci(null)).toBe('—')
    expect(formatRinci('')).toBe('—')
    expect(formatRinci(undefined)).toBe('—')
  })

  it('objek JSON menjadi pasangan terbaca', () => {
    expect(formatRinci('{"nama":"DHANI","status":"sakit"}')).toBe('nama: DHANI · status: sakit')
  })

  it('nilai kosong disaring; semua kosong menjadi tanda pisah', () => {
    expect(formatRinci('{"a":"","b":null}')).toBe('—')
  })

  it('angka dan boolean ditulis apa adanya', () => {
    expect(formatRinci('{"n":2,"b":true}')).toBe('n: 2 · b: true')
  })

  it('objek bersarang di-JSON-kan', () => {
    expect(formatRinci('{"x":{"y":1}}')).toBe('x: {"y":1}')
  })

  it('teks biasa dipakai apa adanya', () => {
    expect(formatRinci('catatan manual')).toBe('catatan manual')
  })
})

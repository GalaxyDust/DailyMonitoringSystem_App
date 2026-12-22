// Format rincian audit (JSON tersimpan) menjadi teks terbaca manusia.
// Dipakai halaman Audit Trail; diekstrak sebagai fungsi murni (Tahap 10)
// agar dapat diuji tanpa merender halaman.
export function formatRinci(rinci) {
  if (!rinci) return '—'
  try {
    const obj = JSON.parse(rinci)
    if (obj && typeof obj === 'object') {
      const bagian = Object.entries(obj)
        .filter(([, v]) => v !== '' && v != null)
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      return bagian.length ? bagian.join(' · ') : '—'
    }
  } catch { /* rincian teks biasa dipakai apa adanya */ }
  return String(rinci)
}

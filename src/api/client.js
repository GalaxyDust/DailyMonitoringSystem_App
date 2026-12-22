let csrf = null

export function setCsrf(token) { csrf = token }

async function request(path, options = {}) {
  // abaikan401: kegagalan kredensial non-sesi (mis. token TV di landing)
  // tidak boleh membersihkan sesi dashboard yang sedang aktif.
  const { abaikan401, ...rest } = options
  const headers = { ...(rest.headers || {}) }
  const init = { credentials: 'same-origin', ...rest, headers }
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(options.body)
  }
  if (csrf && !['GET', 'HEAD'].includes((init.method || 'GET').toUpperCase())) {
    headers['X-CSRF-Token'] = csrf
  }
  let response
  try {
    response = await fetch(path, init)
  } catch {
    throw new Error('Koneksi ke server terputus. Periksa jaringan lalu coba lagi.')
  }
  const data = await response.json().catch(() => ({}))
  if (response.status === 401 && !abaikan401) window.dispatchEvent(new Event('dms:unauthorized'))
  if (!response.ok || data.ok === false) {
    throw new Error(data.pesan || data.error || `Permintaan gagal (${response.status})`)
  }
  return data
}

const query = (params = {}) => {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null))
  const text = new URLSearchParams(clean).toString()
  return text ? `?${text}` : ''
}

export const api = {
  me: () => request('/api/auth/me'),
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  logout: () => request('/api/auth/logout', { method: 'POST', body: {} }),
  accounts: () => request('/api/auth/accounts'),
  resetPassword: (id, password) => request(`/api/auth/accounts/${id}/password`, { method: 'POST', body: { password } }),
  accountStatus: (id, aktif) => request(`/api/auth/accounts/${id}/status`, { method: 'POST', body: { aktif } }),
  createAccount: (data) => request('/api/auth/accounts', { method: 'POST', body: data }),
  tvTargets: () => request('/api/tv/targets'),
  // Form TV dari landing: POST sama seperti form native, tetapi jawaban
  // JSON agar error tampil inline tanpa reload. Cookie TV tetap dipasang
  // server pada respons sukses; frontend cukup mengikuti `redirect`.
  tvAuth: (form) => request('/tv/auth', {
    method: 'POST', body: form, abaikan401: true,
    headers: { Accept: 'application/json' },
  }),
  tvTokens: () => request('/api/dashboard/tv-tokens'),
  rotateTvToken: () => request('/api/dashboard/tv-tokens/rotasi', { method: 'POST', body: {} }),

  ringkasan: (params) => request(`/api/dashboard/ringkasan${query(params)}`),
  lini: (params) => request(`/api/dashboard/lini${query(params)}`),
  masterLine: (params) => request(`/api/dashboard/master-line${query(params)}`),
  tanggalTersedia: (params) => request(`/api/dashboard/tanggal-tersedia${query(params)}`),
  kpi: (params) => request(`/api/dashboard/kpi${query(params)}`),
  kasus: (params) => request(`/api/dashboard/kasus${query(params)}`),
  tambahKasus: (body) => request('/api/dashboard/kasus', { method: 'POST', body }),
  ubahKasus: (id, body) => request(`/api/dashboard/kasus/${id}`, { method: 'PUT', body }),
  hapusKasus: (id) => request(`/api/dashboard/kasus/${id}`, { method: 'DELETE' }),
  ubahKasusExcel: (kunci, body) => request(`/api/dashboard/kasus/excel/${encodeURIComponent(kunci)}`, { method: 'PUT', body }),
  resetKasusExcel: (kunci) => request(`/api/dashboard/kasus/excel/${encodeURIComponent(kunci)}`, { method: 'DELETE' }),
  ubahStatusKasus: (id, status) => request('/api/dashboard/kasus/status', { method: 'POST', body: { id, status } }),

  sumber: (params) => request(`/api/dashboard/sumber${query(params)}`),
  status: (params) => request(`/api/dashboard/status${query(params)}`),
  sync: (body) => request('/api/dashboard/sync', { method: 'POST', body }),
  absensi: (params) => request(`/api/dashboard/absensi${query(params)}`),
  statusAbsensi: (body) => request('/api/dashboard/absensi/status', { method: 'POST', body }),
  konfirmasi: (body) => request('/api/dashboard/absensi/konfirmasi', { method: 'POST', body }),
  bukaAbsensi: (body) => request('/api/dashboard/absensi/buka', { method: 'POST', body }),
  audit: (params) => request(`/api/dashboard/audit${query(params)}`),

  uploadPreview: (form) => request('/api/dashboard/upload/preview', { method: 'POST', body: form }),
  uploadCommit: (id) => request(`/api/dashboard/upload/${id}/commit`, { method: 'POST', body: {} }),
  uploadRollback: (id) => request(`/api/dashboard/upload/${id}/rollback`, { method: 'POST', body: {} }),
  uploadList: (params) => request(`/api/dashboard/upload${query(params)}`),
}

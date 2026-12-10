/* Panggung tetap 1600x900, diskalakan mengikuti layar TV. */
const PAGES = ['absensi', 'papan', 'she', 'quality', 'produksi', 'delivery', 'teknik'];
const TAB_LABEL = {
  absensi: 'Absensi', papan: 'Papan', she: 'SHE', quality: 'Quality',
  produksi: 'Produksi', delivery: 'Delivery', teknik: 'Teknik',
};
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const BOARD_LABEL = {
  she: 'SAFETY', quality: 'QUALITY', produksi: 'PRODUCTIVITY',
  delivery: 'DELIVERY', teknik: 'TECHNIC PERFORMANCE',
};
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
let S = null, idx = 0, paused = false, timer = null, offline = false;
let rowPages = {}, konfirmasiBusy = false, syncBusy = false, toastTimer = null;
const qs = new URLSearchParams(location.search);
const LINE = qs.get('line') || window.DMS_TV_LINE || '*';
const TV_TOKEN = window.DMS_TV_TOKEN || '';
const tvHeaders = (json = false) => ({ ...(json ? { 'Content-Type': 'application/json' } : {}), 'X-TV-Token': TV_TOKEN });

function el(t, c, txt) { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; }
// Sel kosong tidak boleh tampil sebagai kotak kosong: pakai tanda hubung.
function isi(v) { return v == null || String(v).trim() === '' ? '—' : String(v); }
function tglID(iso) { const d = new Date(iso + 'T00:00:00'); return `${HARI[d.getDay()]}, ${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`; }
function gridCols(w) { return w.map(x => x + 'fr').join(' '); }
function labelSumber(s) {
  if (s === 'manual') return 'Manual';
  if (s === 'demo') return 'Dummy';
  if (String(s || '').startsWith('upload:')) return 'Upload #' + String(s).split(':')[1];
  return 'Excel';
}

function fit() {
  const s = Math.min(innerWidth / 1600, (innerHeight - 40) / 900);
  document.getElementById('stage').style.transform = `scale(${s})`;
}
addEventListener('resize', fit); fit();

function gagal(pesan) {
  const body = document.getElementById('body');
  body.innerHTML = '';
  const box = el('div', 'loading', pesan);
  body.appendChild(box);
}

function toast(pesan, galat = false) {
  const node = document.getElementById('toast');
  clearTimeout(toastTimer);
  node.textContent = pesan;
  node.className = galat ? 'on error' : 'on';
  toastTimer = setTimeout(() => { node.className = ''; }, 4500);
}

async function load(keepPage, paksa = false) {
  const tadiOffline = offline;
  try {
    const r = await fetch(`/api/state?line=${encodeURIComponent(LINE)}&demo=${qs.get('demo') ?? '1'}${qs.get('tanggal') ? '&tanggal=' + encodeURIComponent(qs.get('tanggal')) : ''}&shift=${encodeURIComponent(qs.get('shift') || '1')}`, { headers: tvHeaders() });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      offline = false;
      gagal(d.pesan || 'Gagal memuat data TV. Periksa token TV plant.');
      return;
    }
    const baru = await r.json();
    // Render ulang hanya saat revisi berubah agar TV tidak berkedip.
    const berubah = paksa || !S || baru.revisi !== S.revisi;
    S = baru;
    offline = false;
    if (!keepPage) idx = S.absensi.dikonfirmasi ? 1 : 0;
    if (berubah || tadiOffline) {
      render();
      if (berubah) schedule();
      if (tadiOffline) toast('Koneksi pulih · data terbaru dimuat');
    }
  } catch {
    // Pertahankan data terakhir, tetapi tandai koneksi sedang terputus.
    offline = true;
    if (S) { if (!tadiOffline) render(); }
    else gagal('Koneksi ke server terputus. TV akan mencoba menghubungkan ulang otomatis.');
  }
}

function schedule() {
  clearTimeout(timer);
  if (paused || !S) return;
  // Rotasi otomatis menunggu konfirmasi absensi.
  if (!S.absensi.dikonfirmasi) return;
  const key = PAGES[idx];
  const dur = (key === 'absensi' ? 5 : key === 'papan' ? 45 : (S.durasi[key] || 25)) * 1000;
  timer = setTimeout(() => {
    const key = PAGES[idx];
    const h = S?.halaman.find(x => x.key === key);
    if (h && h.baris.length > 6) {
      const pages = Math.ceil(h.baris.length / 6);
      rowPages[key] = ((rowPages[key] || 0) + 1) % pages;
    }
    idx = idx >= PAGES.length - 1 ? 1 : idx + 1;
    render(); schedule();
  }, dur);
}

function ubahHalamanKasus(delta) {
  const key = PAGES[idx];
  const h = S?.halaman.find(x => x.key === key);
  if (!h || h.baris.length <= 6) return;
  const pages = Math.ceil(h.baris.length / 6);
  rowPages[key] = ((rowPages[key] || 0) + delta + pages) % pages;
  render(); schedule();
}

function tabs() {
  const nav = document.getElementById('tv-tabs');
  if (!nav) return;
  nav.innerHTML = '';
  nav.setAttribute('role', 'tablist');
  PAGES.forEach((key, i) => {
    const b = el('button', 'tv-tab' + (i === idx ? ' on' : ''), TAB_LABEL[key] || key);
    b.type = 'button';
    b.dataset.tab = key;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', 'body');
    b.setAttribute('aria-selected', i === idx ? 'true' : 'false');
    b.onclick = () => {
      idx = i;
      render();
      if (S?.absensi.dikonfirmasi) schedule();
    };
    nav.appendChild(b);
  });
}

function head() {
  const key = PAGES[idx];
  const h = S.halaman.find(x => x.key === key);
  document.getElementById('h-plant').textContent = S.plant;
  document.getElementById('h-line').textContent = S.label_line || S.line;
  const badge = document.getElementById('h-badge');
  const sub = document.getElementById('h-sub');
  if (key === 'absensi') { badge.textContent = 'LANGKAH 1 · ABSENSI'; badge.style.background = '#2E868C'; sub.textContent = 'DIKERJAKAN SEBELUM DMS'; }
  else if (key === 'papan') { badge.textContent = 'PAPAN HARIAN'; badge.style.background = '#1B2C57'; sub.textContent = 'LIMA PILAR · SATU PANDANGAN'; }
  else { badge.textContent = h.nama; badge.style.background = '#1B2C57'; sub.textContent = 'RINCIAN DIVISI'; }
  badge.style.color = '#fff';
  document.getElementById('h-date').textContent = tglID(S.tanggal);
  document.getElementById('h-shift').textContent = S.sesi
    ? `Shift ${S.sesi.shift} · ${S.jam} · sesi ${S.sesi.status}`
    : `${S.label_line} · pilih line untuk absensi`;
  const b = document.getElementById('banner');
  if (offline) {
    b.className = 'on offline';
    b.textContent = 'KONEKSI TERPUTUS · menampilkan data terakhir yang berhasil dimuat. TV mencoba menghubungkan ulang otomatis.';
  } else if (S.demo) {
    b.className = 'on';
    b.textContent = S.tanggal === S.hari_ini
      ? 'MODE DEMO · data contoh, bukan data produksi. Seluruh angka berasal dari data dummy yang sama dengan dashboard.'
      : `MODE DEMO · menampilkan data contoh ${tglID(S.tanggal)}, bukan data hari ini (${tglID(S.hari_ini)}).`;
  } else { b.className = ''; }
}

function foot() {
  const key = PAGES[idx];
  const h = S.halaman.find(x => x.key === key);
  const syncs = S.halaman.map(x => x.sinkron_terakhir).filter(Boolean).sort();
  const terakhir = S.sinkron?.terakhir || (syncs.length ? syncs[syncs.length - 1] : '');
  const last = terakhir ? terakhir.slice(11, 16).replace(':', '.') : '—';
  const gagalSumber = Number(S.sinkron?.gagal || 0);
  document.getElementById('f-sync').textContent =
    `${S.demo ? 'Sinkron dummy' : 'Sinkron Excel'} ${last}${gagalSumber ? ` · ${gagalSumber} gagal` : ''}`;
  document.getElementById('f-src').textContent = S.demo ? 'SUMBER: DUMMY' : 'SUMBER: EXCEL';
  const a = S.absensi.hitung;
  let extra = S.sesi ? `·  Hadir ${a.hadir || 0}/${S.absensi.total}` : '·  pilih line untuk absensi';
  if (h && h.status !== 'tersinkron') extra += `  ·  ${h.status.replace(/_/g, ' ')}`;
  if (S.sesi && !S.absensi.dikonfirmasi) extra += '  ·  absensi belum dikonfirmasi';
  document.getElementById('f-extra').textContent = extra;
  document.getElementById('f-page').textContent = `Halaman ${idx + 1}/${PAGES.length}`;
  const dots = document.getElementById('f-dots'); dots.innerHTML = '';
  PAGES.forEach((_, i) => { const d = el('i'); if (i === idx) d.className = 'on'; dots.appendChild(d); });
  document.body.className = paused ? 'paused' : '';
}

function kpiBlock(h) {
  const wrap = el('div', 'kpi');
  const periods = ['Target', 'S1', 'S2', 'S3', 'Harian', 'Minggu', 'Bulan'];
  const cols = '1fr ' + periods.map(() => '96px').join(' ');
  const hd = el('div', 'kpi-head'); hd.style.gridTemplateColumns = cols; hd.style.background = 'var(--wb-head)';
  hd.appendChild(el('div', null, 'INDIKATOR'));
  periods.forEach(p => hd.appendChild(el('div', null, p)));
  wrap.appendChild(hd);
  h.kpi.forEach(k => {
    const row = el('div', 'kpi-row'); row.style.gridTemplateColumns = cols;
    row.appendChild(el('div', 'item', isi(k.item)));
    row.appendChild(el('div', 'tgt', isi(k.target)));
    k.vals.forEach((v, i) => {
      const c = el('div', 'val s' + v.st + (i === 3 ? ' now' : ''));
      c.appendChild(el('span', null, isi(v.v))); row.appendChild(c);
    });
    wrap.appendChild(row);
  });
  return wrap;
}

function tableBlock(h) {
  const t = el('div', 'tbl');
  const title = el('div', 'tbl-title');
  const sheets = [...new Set(h.berkas.map(b => b.sheet).filter(Boolean))].join(', ');
  const pages = Math.max(1, Math.ceil(h.baris.length / 6));
  const page = Math.min(rowPages[h.key] || 0, pages - 1);
  rowPages[h.key] = page;
  const rows = h.baris.slice(page * 6, page * 6 + 6);
  const awal = h.baris.length ? page * 6 + 1 : 0;
  const akhir = page * 6 + rows.length;
  const nonExcel = h.baris.filter(r => r.sumber && r.sumber !== 'excel').length;
  const koreksi = h.baris.filter(r => r.overridden).length;
  const open = h.baris.filter(r => r.status !== 'CLOSE').length;
  title.appendChild(el('span', null, `KASUS · sheet ${sheets || '—'} · ${h.jumlah} baris · tampil ${awal}–${akhir} · ${open} PICA terbuka${nonExcel ? ` · ${nonExcel} manual/upload` : ''}${koreksi ? ` · ${koreksi} koreksi web` : ''}`));
  title.appendChild(el('small', null, pages > 1
    ? `halaman kasus ${page + 1}/${pages} · ↑/↓ untuk membuka`
    : (koreksi ? 'termasuk koreksi web Admin/PDCA/TL · baca saja' : (nonExcel ? 'Excel + manual/upload · baca saja' : (S.demo ? 'angka dummy · baca saja' : 'mengikuti Excel · baca saja')))));
  t.appendChild(title);
  const cols = gridCols(h.kolom.map(c => c.bobot));
  const hd = el('div', 'tbl-head'); hd.style.gridTemplateColumns = cols;
  h.kolom.forEach(c => hd.appendChild(el('div', null, c.nama)));
  t.appendChild(hd);
  const body = el('div', 'tbl-body');
  rows.forEach(r => {
    const row = el('div', 'tbl-row'); row.style.gridTemplateColumns = cols;
    h.kolom.forEach((c, i) => {
      let cls = '';
      if (c.nama === 'Status') cls = 'st-' + r.status;
      else if (['Tgl', 'Tanggal', 'Date', 'Shift', 'LBN', 'PIC', 'Due', 'PO', 'Mesin'].includes(c.nama)) cls = 'blue';
      else if (['Prioritas', 'Umur', 'DT (min)', 'O / R'].includes(c.nama) && !['—', '0', 'Rendah'].includes(r.sel[i])) cls = 'red';
      const cell = el('div', cls, isi(r.sel[i]));
      const web = r.overridden ? ` · dikoreksi web${r.override_oleh ? ' oleh ' + r.override_oleh : ''}` : '';
      cell.title = `${isi(r.sel[i])} · ${labelSumber(r.sumber)}${r.baris_excel ? ' baris ' + r.baris_excel : ''}${web}${r.flag ? ' · ⚠ ' + r.flag : ''}`;
      if (r.flag && c.nama === 'PIC') cell.className += ' flagged';
      row.appendChild(cell);
    });
    body.appendChild(row);
  });
  // Slot kosong tetap digambar sebagai baris tabel berisi '—' agar bentuk
  // tabel tidak berubah dan tidak ada area kosong yang membingungkan.
  for (let i = rows.length; i < 6; i += 1) {
    const row = el('div', 'tbl-row kosong');
    row.style.gridTemplateColumns = cols;
    h.kolom.forEach(() => row.appendChild(el('div', null, '—')));
    body.appendChild(row);
  }
  if (!h.baris.length) {
    const catatan = el('div', 'tbl-kosong-note');
    catatan.textContent = 'Belum ada kasus pada filter ini — menunggu isian berkas divisi.';
    t.appendChild(catatan);
  }
  t.appendChild(body);
  return { node: t, rows };
}

function angkaProses(v, satuan) {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '—';
  const n = Number(v);
  if (satuan === 'persen') {
    const pct = Math.abs(n) <= 1.5 ? n * 100 : n;
    return pct.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%';
  }
  return n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

function kpiProses(h) {
  if (!h.proses || !h.proses.length) return null;
  const box = el('div', 'proses');
  const hd = el('div', 'proses-head');
  hd.appendChild(el('span', null, 'KPI PROSES'));
  hd.appendChild(el('small', null, S.demo
    ? 'contoh dari blok Target/Real workbook referensi · mode demo'
    : 'nilai Target/Real dari blok KPI workbook · kosong berarti belum diisi'));
  box.appendChild(hd);
  const grid = el('div', 'proses-grid');
  h.proses.forEach(p => {
    const card = el('div', 'proses-item');
    card.appendChild(el('span', 'pl', p.label));
    const nilai = p.real != null ? p.real : p.target;
    card.appendChild(el('b', 'pv', angkaProses(nilai, p.satuan)));
    const ket = p.real != null
      ? (p.target != null ? `Aktual · target ${angkaProses(p.target, p.satuan)}` : 'Aktual')
      : (S.demo ? 'Contoh dari workbook' : 'Target Excel');
    card.appendChild(el('small', 'pk', ket));
    grid.appendChild(card);
  });
  box.appendChild(grid);
  return box;
}

function emptyBlock(h) {
  const e = el('div', 'empty');
  const tag = el('div', 'tag tag-' + h.status, h.status.replace(/_/g, ' ').toUpperCase());
  e.appendChild(tag);
  const judul = { menunggu_berkas: 'Menunggu berkas divisi', belum_diisi: 'Belum ada isian tanggal ini', belum_tersinkron: 'Belum tersinkron' };
  e.appendChild(el('h2', null, judul[h.status] || h.status));
  e.appendChild(el('p', null, h.pesan + '. Halaman ini tetap tampil dan tidak dilewati (R-84) — supaya jelas siapa yang belum mengisi, bukan layar mati.'));
  if (h.berkas.length) e.appendChild(el('div', 'files', h.berkas.map(b => `${b.id} · ${b.path} · ${b.sheet || '?'} · ${b.status}`).join('\n')));
  else e.appendChild(el('div', 'files', 'Daftarkan berkasnya di app/registry.json — tidak perlu membuat form baru (R-86).'));
  return e;
}

function pageDivisi(h) {
  const f = document.createDocumentFragment();
  if (h.status !== 'tersinkron') { f.appendChild(emptyBlock(h)); return f; }

  // Samakan bahasa visual dengan Papan Harian: strip total, kartu KPI, kartu kasus.
  const wrap = el('div', 'divisi');
  const strip = el('div', 'papan-strip');
  const judul = el('div', 'papan-strip-title');
  const nama = el('b', null, h.nama.toUpperCase());
  nama.style.borderLeft = '3px solid ' + h.warna;
  nama.style.paddingLeft = '9px';
  judul.appendChild(nama);
  const terbuka = h.baris.filter(r => r.status === 'OPEN').length;
  judul.appendChild(el('span', null, `${h.jumlah} kasus · ${terbuka} open · ${h.kpi.length} indikator KPI`));
  strip.appendChild(judul);
  const totals = el('div', 'papan-totals');
  const hitung = { OPEN: 0, PROGRESS: 0, CLOSE: 0 };
  h.baris.forEach(r => { if (hitung[r.status] != null) hitung[r.status] += 1; });
  const nilaiKpi = namaKpi => {
    const k = h.kpi.find(x => x.item.toLowerCase().startsWith(namaKpi.toLowerCase()));
    return k ? k.vals[3].v : '—';
  };
  [
    ['OPEN', hitung.OPEN, 'red'],
    ['PROGRESS', hitung.PROGRESS, ''],
    ['CLOSE', hitung.CLOSE, ''],
    ['LEWAT TENGGAT', nilaiKpi('Lewat tenggat'), 'red'],
    ['PICA', nilaiKpi('PICA completion'), ''],
  ].forEach(([label, value, tone]) => {
    const item = el('div', 'papan-total ' + tone);
    item.appendChild(el('b', null, String(value)));
    item.appendChild(el('span', null, label));
    totals.appendChild(item);
  });
  strip.appendChild(totals);
  wrap.appendChild(strip);

  const proses = kpiProses(h);
  if (proses) wrap.appendChild(proses);
  wrap.appendChild(kpiBlock(h));
  wrap.appendChild(tableBlock(h).node);
  f.appendChild(wrap);
  return f;
}

function pageAbsensi() {
  const a = S.absensi, hit = a.hitung;
  if (!S.sesi) {
    const pilih = el('div', 'empty');
    const lines = S.line_tersedia || [];
    pilih.appendChild(el('div', 'tag tag-belum_diisi', 'ABSENSI PER LINE'));
    pilih.appendChild(el('h2', null, lines.length
      ? 'Pilih line untuk membuka sesi'
      : 'Master line belum diisi'));
    pilih.appendChild(el('p', null, lines.length
      ? 'Tampilan TV dapat memuat semua line, tetapi QR dan konfirmasi kehadiran harus terikat pada satu line, tanggal, dan shift.'
      : 'Belum ada line aktif pada plant ini. Impor master line dan pegawai production agar absensi serta QR dapat digunakan.'));
    const nav = el('div', 'line-switch');
    lines.forEach(nama => {
      const link = el('a', null, nama);
      const params = new URLSearchParams(location.search);
      params.set('line', nama);
      link.href = '?' + params.toString();
      nav.appendChild(link);
    });
    pilih.appendChild(nav);
    return pilih;
  }
  const w = el('div', 'abs-wrap');
  const left = el('div', 'abs-left');
  const sum = el('div', 'abs-sum');
  sum.appendChild(el('div', 'big', String(hit.hadir || 0)));
  const txt = el('div');
  txt.appendChild(el('div', 'lbl', `hadir dari ${a.total} orang`));
  txt.appendChild(el('div', 'det', `${hit.sakit || 0} sakit · ${hit.izin || 0} izin · ${hit['dinas luar'] || 0} dinas luar · ${hit.alpa || 0} alpa · ${hit.terlambat || 0} terlambat · ${hit['belum pasti'] || 0} belum pasti`));
  sum.appendChild(txt);
  const bar = el('div', 'bar'); const fill = el('i');
  fill.style.width = (a.total ? 100 * (hit.hadir || 0) / a.total : 0) + '%';
  bar.appendChild(fill);
  sum.appendChild(bar);
  left.appendChild(sum);

  // TV adalah layar bersama: jangan pernah merender nama pegawai di sini.
  const privasi = el('div', 'abs-private');
  const ikonPrivasi = el('div', 'lock-ico');
  ikonPrivasi.setAttribute('aria-hidden', 'true');
  ikonPrivasi.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1"/></svg>';
  privasi.appendChild(ikonPrivasi);
  privasi.appendChild(el('div', 'hd', 'DAFTAR NAMA TIDAK DITAMPILKAN'));
  privasi.appendChild(el('p', null, 'Layar TV hanya menampilkan QR dan ringkasan angka. Daftar nama hari ini dapat dibuka oleh Admin/PDCA dan TL melalui dashboard pada menu Absensi & Sesi.'));
  privasi.appendChild(el('div', 'meta', `Sesi ${S.sesi.tanggal} · Shift ${S.sesi.shift} · ${S.label_line || S.line}`));
  const fakta = el('div', 'abs-facts');
  [
    ['QR sesi', 'Satu QR untuk absen dan masuk DMS'],
    ['Angka agregat', 'Hadir, sakit, izin, alpa per shift'],
    ['Tanpa nama', 'Identitas hanya di dashboard berizin'],
  ].forEach(([judul, isi]) => {
    const item = el('div', 'abs-fact');
    item.appendChild(el('b', null, judul));
    item.appendChild(el('span', null, isi));
    fakta.appendChild(item);
  });
  privasi.appendChild(fakta);
  if (!a.total) {
    privasi.appendChild(el('div', 'warn', `Master pegawai untuk ${S.plant} · ${S.label_line || S.line} belum diisi. Lengkapi master pegawai agar QR absensi dapat digunakan.`));
  }
  left.appendChild(privasi);
  w.appendChild(left);

  const sesiHariIni = S.sesi.tanggal === S.hari_ini;
  const qrBuka = sesiHariIni && S.qr_aktif !== false;
  const right = el('div', 'abs-right');
  right.appendChild(el('div', 'hd', qrBuka ? 'SATU PINTU · QR SESI' : 'QR DITUTUP'));
  const inside = el('div', 'in');
  if (!qrBuka) {
    const batas = S.sesi.qr_expires_at ? S.sesi.qr_expires_at.slice(11, 16) : 'jadwal shift';
    inside.appendChild(el('div', 'u', sesiHariIni ? `QR absensi ditutup pukul ${batas}` : 'QR hanya berlaku pada tanggal sesi'));
    inside.appendChild(el('div', 'v', sesiHariIni
      ? 'Kehadiran setelah batas QR dikoreksi lewat dashboard Admin/PDCA atau TL pada menu Absensi & Sesi.'
      : `Anda sedang melihat ${tglID(S.sesi.tanggal)}. Kembali ke tanggal hari ini (${tglID(S.hari_ini)}) untuk menampilkan QR baru.`));
    right.appendChild(inside);
    w.appendChild(right);
    return w;
  }
  const img = el('img'); img.src = `/qr/${S.sesi.token}.png`; img.alt = 'QR sesi DMS';
  inside.appendChild(img);
  inside.appendChild(el('div', 'u', 'Pindai untuk absen & masuk DMS'));
  const exp = S.sesi.qr_expires_at ? ` · QR s.d. ${S.sesi.qr_expires_at.slice(11, 16)}` : '';
  inside.appendChild(el('div', 'v', `berlaku Shift ${S.sesi.shift} · ${S.label_line || S.line}${exp}`));
  const steps = el('div', 'steps');
  [['1', 'Absensi', S.absensi.dikonfirmasi ? 'SELESAI' : 'AKTIF · wajib dulu', true],
   ['2', 'Data divisi', S.absensi.dikonfirmasi ? 'TERBUKA' : 'terkunci', S.absensi.dikonfirmasi],
   ['3', 'Review & kunci', 'otomatis', false]].forEach(([n, l, t, on]) => {
    const s = el('div', 'step' + (on ? ' on' : ''));
    s.appendChild(el('div', 'n', n)); s.appendChild(el('div', null, l)); s.appendChild(el('div', 'tag', t));
    steps.appendChild(s);
  });
  inside.appendChild(steps);
  const btn = el('button', 'go', konfirmasiBusy
    ? 'MENGONFIRMASI…'
    : (S.absensi.dikonfirmasi ? 'KEHADIRAN TERKONFIRMASI' : 'KONFIRMASI KEHADIRAN'));
  btn.disabled = S.absensi.dikonfirmasi || konfirmasiBusy;
  btn.onclick = async () => {
    if (konfirmasiBusy || S.absensi.dikonfirmasi) return;
    konfirmasiBusy = true; render();
    try {
      const r = await fetch('/api/konfirmasi', { method: 'POST', headers: tvHeaders(true), body: JSON.stringify({ line: LINE, sesi_id: S.sesi.sesi_id, pelaku: 'leader' }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok && r.status !== 409) throw new Error(d.pesan || 'Konfirmasi kehadiran gagal');
      await load(false);
      idx = 1; render(); schedule();
      toast('Kehadiran terkonfirmasi · rotasi data divisi terbuka');
    } catch (e) {
      toast(e.message, true);
    } finally {
      konfirmasiBusy = false;
      if (S) render();
    }
  };
  inside.appendChild(btn);
  inside.appendChild(el('div', 'note', S.demo
    ? 'Data divisi contoh memakai sumber dummy yang sama dengan dashboard. Isian terbuka setelah kehadiran dikonfirmasi (R-81). Admin/PDCA dapat membuka ulang sesi melalui dashboard dengan alasan tercatat.'
    : 'Data divisi sudah masuk dari Excel masing-masing — tidak perlu isi ulang (R-88). Isian divisi terbuka setelah kehadiran dikonfirmasi (R-81). Admin/PDCA dapat membuka ulang sesi melalui dashboard dengan alasan tercatat.'));
  right.appendChild(inside);
  w.appendChild(right);
  return w;
}


function waktuPendek(iso) {
  return iso ? String(iso).slice(11, 16).replace(':', '.') : '—';
}

function persenPapan(nilai) {
  if (nilai == null || nilai === '' || nilai === '—') return '—';
  const n = Number(String(nilai).replace(',', '.'));
  if (!Number.isFinite(n)) return '—';
  return Math.round((Math.abs(n) <= 1.5 ? n * 100 : n)) + '%';
}

function pagePapan() {
  const board = el('div', 'papan');
  const ringByKey = Object.fromEntries((S.ringkasan || []).map(r => [r.key, r]));

  // Strip atas: identitas papan + kehadiran. Angka agregat saja, tanpa nama.
  const strip = el('div', 'papan-strip');
  const totalKasus = (S.ringkasan || []).reduce((a, r) => a + (Number(r.jumlah) || 0), 0);
  const totalOpen = (S.ringkasan || []).reduce((a, r) => a + (Number(String(r.open).replace(',', '.')) || 0), 0);
  const totalLewat = (S.ringkasan || []).reduce((a, r) => a + (Number(String(r.lewat).replace(',', '.')) || 0), 0);
  const totals = el('div', 'papan-totals');
  [['KASUS HARI INI', totalKasus, ''], ['OPEN', totalOpen, 'red'], ['LEWAT TENGGAT', totalLewat, 'red']].forEach(([label, value, tone]) => {
    const item = el('div', 'papan-total ' + tone);
    item.appendChild(el('b', null, String(value)));
    item.appendChild(el('span', null, label));
    totals.appendChild(item);
  });
  strip.appendChild(totals);

  const abs = S.absensi || { hitung: {}, total: 0 };
  const hit = abs.hitung || {};
  const absen = el('div', 'papan-attendance');
  if (S.sesi) {
    [['HADIR', `${hit.hadir || 0}/${abs.total}`, 'ok'],
     ['SAKIT', hit.sakit || 0, 'warn'],
     ['IZIN', hit.izin || 0, 'warn'],
     ['ALPA', hit.alpa || 0, 'bad'],
     ['TERLAMBAT', hit.terlambat || 0, 'late'],
     ['BELUM PASTI', hit['belum pasti'] || 0, 'muted']].forEach(([label, value, tone]) => {
      const item = el('div', 'papan-att-item ' + tone);
      item.appendChild(el('small', null, label));
      item.appendChild(el('b', null, String(value)));
      absen.appendChild(item);
    });
    const status = el('div', 'papan-att-state' + (abs.dikonfirmasi ? ' ok' : ''));
    status.textContent = abs.dikonfirmasi ? 'ABSENSI TERKONFIRMASI' : 'ABSENSI BELUM KONFIRMASI';
    absen.appendChild(status);
  } else {
    absen.appendChild(el('div', 'papan-att-empty', 'Pilih satu line untuk membuka absensi'));
  }
  strip.appendChild(absen);
  board.appendChild(strip);

  const cols = el('div', 'papan-cols');
  (S.halaman || []).forEach(h => {
    const r = ringByKey[h.key] || {};
    const col = el('section', 'papan-col');
    col.style.setProperty('--pillar', h.warna || '#1B2C57');
    col.classList.add('papan-status-' + h.status, 'papan-' + h.key);

    const head = el('div', 'papan-col-head');
    head.appendChild(el('b', null, BOARD_LABEL[h.key] || String(h.nama || h.key).split(' / ')[0]));
    head.appendChild(el('span', 'papan-col-status', h.status === 'tersinkron'
      ? 'TERSINKRON'
      : (h.status || 'belum_diisi').replace(/_/g, ' ').toUpperCase()));
    col.appendChild(head);

    const body = el('div', 'papan-col-body');
    const barisKasus = h.baris || [];
    const jumlahKasus = Number(r.jumlah ?? h.jumlah ?? barisKasus.length) || 0;
    const hitungStatus = (status) => barisKasus.filter(x => x.status === status).length;
    const metrics = el('div', 'papan-metrics');
    [['OPEN', hitungStatus('OPEN'), 'open'],
     ['PROGRESS', hitungStatus('PROGRESS'), 'progress'],
     ['CLOSE', hitungStatus('CLOSE'), 'close'],
     ['LEWAT', Number(String(r.lewat ?? 0).replace(',', '.')) || 0, 'late'],
     ['PICA', jumlahKasus ? persenPapan(r.completion) : '—', 'pica']].forEach(([label, value, tone]) => {
      const item = el('div', 'papan-metric ' + tone);
      item.appendChild(el('b', null, String(value)));
      item.appendChild(el('small', null, label));
      metrics.appendChild(item);
    });
    body.appendChild(metrics);

    if (h.status !== 'tersinkron') {
      const kosong = el('div', 'papan-col-empty');
      kosong.appendChild(el('b', null, h.status === 'menunggu_berkas' ? 'MENUNGGU BERKAS' : 'BELUM ADA ISIAN'));
      kosong.appendChild(el('span', null, h.pesan || 'Halaman ini tetap tampil sampai berkas masuk.'));
      body.appendChild(kosong);
    } else {
      // Divisi dengan blok KPI proses (mis. Produksi) memakai angka proses
      // workbook; divisi lain memakai tabel shift S1/S2/S3/Hari.
      if ((h.proses || []).length) {
        const proses = el('div', 'papan-proses');
        const pHead = el('div', 'papan-proses-head');
        pHead.appendChild(el('span', null, 'KPI PROSES'));
        pHead.appendChild(el('small', null, 'AKTUAL / TARGET'));
        proses.appendChild(pHead);
        const pGrid = el('div', 'papan-proses-grid');
        h.proses.slice(0, 4).forEach(item => {
          const card = el('div', 'papan-proses-item');
          card.appendChild(el('span', 'pl', item.label));
          card.appendChild(el('b', 'pv', angkaProses(item.real != null ? item.real : item.target, item.satuan)));
          card.appendChild(el('small', 'pt', item.target != null ? `target ${angkaProses(item.target, item.satuan)}` : 'target belum diisi'));
          pGrid.appendChild(card);
        });
        proses.appendChild(pGrid);
        body.appendChild(proses);
      } else {
        const kpi = el('div', 'papan-kpi');
        const kpiHead = el('div', 'papan-kpi-head');
        kpiHead.appendChild(el('span', null, 'INDIKATOR'));
        ['S1', 'S2', 'S3', 'HARI'].forEach(label => kpiHead.appendChild(el('span', null, label)));
        kpi.appendChild(kpiHead);
        (h.kpi || []).slice(0, 5).forEach(k => {
          const row = el('div', 'papan-kpi-row');
          const name = el('div', 'papan-kpi-name');
          name.appendChild(el('span', null, isi(k.item)));
          name.appendChild(el('small', null, `TGT ${isi(k.target)}`));
          row.appendChild(name);
          [0, 1, 2, 3].forEach((i) => {
            const val = Array.isArray(k.vals) && k.vals[i] ? k.vals[i] : { v: '—', st: 3 };
            const cell = el('b', 'papan-kpi-value s' + (val.st ?? 3) + (i === 3 ? ' now' : ''), isi(val.v));
            row.appendChild(cell);
          });
          kpi.appendChild(row);
        });
        if (!(h.kpi || []).length) {
          kpi.appendChild(el('div', 'papan-kpi-empty', 'Belum ada indikator pada workbook ini.'));
        }
        body.appendChild(kpi);
      }

      const terbuka = barisKasus.filter(x => x.status !== 'CLOSE');
      const pica = el('div', 'papan-pica');
      const picaHead = el('div', 'papan-pica-head');
      picaHead.appendChild(el('span', null, `PICA · ${jumlahKasus} KASUS`));
      picaHead.appendChild(el('b', null, `${terbuka.length} terbuka`));
      pica.appendChild(picaHead);
      const iProblem = (h.kolom || []).findIndex(c => /problem|masalah|temuan|issue/i.test(c.nama));
      const iPic = (h.kolom || []).findIndex(c => /^pic$/i.test(c.nama));
      const iDue = (h.kolom || []).findIndex(c => /due|tenggat|target selesai/i.test(c.nama));
      const infoPola = {
        she: /area|kat\. safety/i,
        quality: /category|prioritas/i,
        produksi: /dt \(min\)|downtime/i,
        delivery: /plan vs real|plan\/real/i,
        teknik: /mesin|work order/i,
      }[h.key];
      const iInfo = infoPola ? (h.kolom || []).findIndex(c => infoPola.test(c.nama)) : -1;
      terbuka.slice(0, 3).forEach(row => {
        const item = el('div', 'papan-pica-row');
        const top = el('div', 'papan-pica-top');
        const problem = iProblem >= 0 ? isi(row.sel[iProblem]) : isi(row.sel.find((v, i) => i > 0));
        top.appendChild(el('b', null, problem));
        top.appendChild(el('i', 'papan-pill st-' + row.status, row.status));
        item.appendChild(top);
        const pic = iPic >= 0 ? row.sel[iPic] : '';
        const due = iDue >= 0 ? row.sel[iDue] : '';
        const info = iInfo >= 0 ? row.sel[iInfo] : '';
        const meta = [];
        if (info && info !== '—') meta.push(h.key === 'produksi' ? `DT ${info} mnt` : info);
        if (pic && pic !== '—') meta.push(`PIC ${pic}`);
        if (due && due !== '—') meta.push(`due ${due}`);
        item.appendChild(el('small', null, meta.length ? meta.join(' · ') : 'PIC dan tenggat belum diisi'));
        pica.appendChild(item);
      });
      if (!terbuka.length) {
        pica.appendChild(el('div', 'papan-pica-empty', 'Tidak ada PICA terbuka.'));
      } else if (terbuka.length < 3) {
        pica.appendChild(el('div', 'papan-pica-rest', 'Tidak ada PICA terbuka lain pada filter ini.'));
      }
      const completion = Math.max(0, Math.min(100, Math.round((Number(String(r.completion ?? 0).replace(',', '.')) || 0) * (Number(String(r.completion ?? 0).replace(',', '.')) <= 1.5 ? 100 : 1))));
      const progress = el('div', 'papan-progress');
      const label = el('div', 'papan-progress-label');
      label.appendChild(el('span', null, 'PICA COMPLETION'));
      label.appendChild(el('b', null, jumlahKasus ? completion + '%' : '—'));
      progress.appendChild(label);
      const track = el('div', 'papan-progress-track');
      const fill = el('i');
      fill.style.width = (jumlahKasus ? completion : 0) + '%';
      track.appendChild(fill);
      track.appendChild(el('em'));
      progress.appendChild(track);
      pica.appendChild(progress);
      body.appendChild(pica);
    }

    const foot = el('div', 'papan-col-foot');
    foot.appendChild(el('span', null, h.status === 'tersinkron' ? 'SUMBER EXCEL' : 'SUMBER BELUM SIAP'));
    foot.appendChild(el('span', null, `SYNC ${waktuPendek(h.sinkron_terakhir)}`));
    body.appendChild(foot);
    col.appendChild(body);
    cols.appendChild(col);
  });
  board.appendChild(cols);
  return board;
}

function pageRingkasan() {
  const f = document.createDocumentFragment();
  const g = el('div', 'ring');
  const angka = (v) => Number(String(v ?? 0).replace(',', '.')) || 0;
  const semuaSinkron = S.ringkasan.every(r => r.status === 'tersinkron');
  const totalJumlah = S.ringkasan.reduce((a, r) => a + angka(r.jumlah), 0);
  const totalOpen = S.ringkasan.reduce((a, r) => a + angka(r.open), 0);
  const totalLewat = S.ringkasan.reduce((a, r) => a + angka(r.lewat), 0);
  const bobot = S.ringkasan.reduce((a, r) => a + angka(r.completion) * angka(r.jumlah), 0);
  const totalPersen = totalJumlah ? Math.round(bobot / totalJumlah * 100) : 0;
  const total = {
    key: 'total', nama: S.line && S.line !== '*' ? 'TOTAL LINE' : 'TOTAL PLANT', warna: '#1B2C57',
    status: semuaSinkron ? 'tersinkron' : 'belum_tersinkron',
    jumlah: totalJumlah, open: totalOpen, lewat: totalLewat,
    completion: (totalPersen / 100).toFixed(2).replace('.', ','),
    keterangan: semuaSinkron ? 'gabungan lima divisi' : 'sebagian belum tersinkron',
  };

  [...S.ringkasan, total].forEach(r => {
    const c = el('div', 'rcard');
    const h = el('div', 'rh', r.nama.split(' / ')[0]); h.style.background = r.warna;
    if (r.key === 'quality') h.style.color = '#2B2B28';
    c.appendChild(h);
    const b = el('div', 'rb');
    const sinkron = r.status === 'tersinkron';
    const rasio = angka(r.completion);
    const persen = Math.round(rasio * 100);
    b.appendChild(el('div', 'num', sinkron ? String(r.jumlah) : '—'));
    b.appendChild(el('div', 'cap', r.key === 'total' ? 'kasus lima divisi' : 'kasus tanggal ini'));
    const comp = el('div', 'comp');
    const cl = el('div', 'cl');
    cl.appendChild(el('span', null, 'PICA completion'));
    cl.appendChild(el('b', null, sinkron ? `${persen}%` : '—'));
    comp.appendChild(cl);
    const track = el('div', 'track');
    const fill = el('i');
    fill.style.width = sinkron ? `${Math.min(100, persen)}%` : '0%';
    fill.style.background = persen >= 80 ? 'var(--ok)' : 'var(--gold-d)';
    track.appendChild(fill);
    const target = el('em'); target.title = 'Target 80%'; track.appendChild(target);
    comp.appendChild(track);
    b.appendChild(comp);
    [['Open', r.open], ['Lewat tenggat', r.lewat]].forEach(([k, v]) => {
      const kv = el('div', 'kv'); kv.appendChild(el('span', null, k)); kv.appendChild(el('b', null, v)); b.appendChild(kv);
    });
    c.appendChild(b);
    const st = el('div', 'stt', r.keterangan || r.status.replace(/_/g, ' '));
    st.style.color = r.status === 'tersinkron' ? '#1E6B3A' : (r.status === 'belum_tersinkron' ? '#B02F2F' : '#8A6C10');
    c.appendChild(st);
    g.appendChild(c);
  });
  f.appendChild(g);
  const note = el('div', 'rfoot');
  note.textContent = S.demo
    ? `Seluruh angka dihitung dari data dummy yang sama dengan dashboard — bukan hasil sinkronisasi Excel produksi. Gunakan DMS_DEMO=0 untuk membaca workbook. Pengawas folder: putaran ${S.pengawas.putaran}, perubahan terakhir ${S.pengawas.terakhir || 'belum ada'}.`
    : `Semua angka dihitung dari log kasus pada berkas Excel tiap divisi — aplikasi tidak menulis ke workbook (R-85) dan tidak meminta petugas mengunggah apa pun (R-88). Admin/PDCA dan TL dapat mengoreksi baris dari web sebagai lapisan override; TV tetap baca-saja dan menampilkan penanda koreksi (R-89). Pengawas folder aktif: putaran ${S.pengawas.putaran}, perubahan terakhir ${S.pengawas.terakhir || 'belum ada'}.`;
  f.appendChild(note);
  return f;
}

function render() {
  if (!S) return;
  const fokusTab = document.activeElement?.dataset?.tab || '';
  tabs();
  head();
  const body = document.getElementById('body');
  body.innerHTML = '';
  const key = PAGES[idx];
  document.body.dataset.page = key;
  if (key === 'absensi') body.appendChild(pageAbsensi());
  else if (key === 'papan') body.appendChild(pagePapan());
  else body.appendChild(pageDivisi(S.halaman.find(x => x.key === key)));
  foot();
  if (fokusTab) {
    document.querySelector(`.tv-tab[data-tab="${fokusTab}"]`)?.focus({ preventScroll: true });
  }
}

async function sinkronTv() {
  if (syncBusy) return;
  syncBusy = true;
  const tombol = document.getElementById('f-sync-btn');
  if (tombol) { tombol.disabled = true; tombol.textContent = 'MEMBACA…'; }
  toast('Membaca ulang sumber data…');
  try {
    const r = await fetch('/api/sync', { method: 'POST', headers: tvHeaders(true), body: '{}' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.pesan || 'Sinkronisasi gagal');
    const k = d.ringkas || {};
    await load(true);
    if (d.demo || S?.demo) {
      toast(`Sinkron dummy selesai · ${k.baris || 0} baris hari ini dimuat ulang`);
    } else {
      toast(
        `Sinkron selesai · ${k.berhasil || 0}/${k.jumlah || 0} sumber · ${k.tambah || 0} baru · ${k.ubah || 0} ubah`,
        (k.gagal || 0) > 0,
      );
    }
  } catch (e) {
    toast(e.message, true);
  } finally {
    syncBusy = false;
    if (tombol) { tombol.disabled = false; tombol.textContent = 'SINKRON'; }
  }
}

document.getElementById('f-sync-btn')?.addEventListener('click', () => sinkronTv());

addEventListener('keydown', async e => {
  const kontrol = e.target instanceof HTMLElement && e.target.closest('button, input, textarea, select');
  if (kontrol && e.key === ' ') return;
  if (e.key === 'ArrowRight') {
    idx = (idx + 1) % PAGES.length; render();
    if (S?.absensi.dikonfirmasi) schedule();
  }
  if (e.key === 'ArrowLeft') {
    idx = (idx - 1 + PAGES.length) % PAGES.length; render();
    if (S?.absensi.dikonfirmasi) schedule();
  }
  if (e.key === 'ArrowDown') { e.preventDefault(); ubahHalamanKasus(1); }
  if (e.key === 'ArrowUp') { e.preventDefault(); ubahHalamanKasus(-1); }
  if (e.key === ' ') { e.preventDefault(); paused = !paused; render(); schedule(); }
  if (e.key.toLowerCase() === 'a') {
    idx = 0; render();
    if (S?.absensi.dikonfirmasi) schedule();
  }
  if (e.key.toLowerCase() === 's') { await sinkronTv(); }
});

load(false);
setInterval(() => load(true), 10000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && S) load(true, true);
});
/* TV DMS — satu divisi per layar (R-80), absensi di awal (R-81), QR satu pintu (R-82).
   Panggung tetap 1600x900 lalu diskalakan agar tidak ada tumpang tindih di layar apa pun. */
const PAGES = ['absensi', 'she', 'quality', 'produksi', 'delivery', 'teknik', 'ringkasan'];
const TAB_LABEL = {
  absensi: 'Absensi', she: 'SHE', quality: 'Quality', produksi: 'Produksi',
  delivery: 'Delivery', teknik: 'Teknik', ringkasan: 'Ringkasan',
};
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const SIKLUS = ['hadir', 'sakit', 'izin', 'dinas luar', 'alpa', 'terlambat', 'belum pasti'];
const LABEL = { 'belum pasti': 'belum pasti', 'dinas luar': 'dinas luar' };

let S = null, idx = 0, paused = false, timer = null, offline = false;
let rowPages = {}, busyNama = '', konfirmasiBusy = false, syncBusy = false, toastTimer = null;
const qs = new URLSearchParams(location.search);
const LINE = qs.get('line') || window.DMS_TV_LINE || '*';
const TV_TOKEN = window.DMS_TV_TOKEN || '';
const tvHeaders = (json = false) => ({ ...(json ? { 'Content-Type': 'application/json' } : {}), 'X-TV-Token': TV_TOKEN });

function el(t, c, txt) { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; }
function tglID(iso) { const d = new Date(iso + 'T00:00:00'); return `${HARI[d.getDay()]}, ${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`; }
function gridCols(w) { return w.map(x => x + 'fr').join(' '); }
function labelSumber(s) {
  if (s === 'manual') return 'Manual';
  if (s === 'demo') return 'Dummy';
  if (String(s || '').startsWith('upload:')) return 'Upload #' + String(s).split(':')[1];
  return 'Excel';
}

function fit() {
  const s = Math.min(innerWidth / 1600, (innerHeight - 26) / 900);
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
    // Revisi data berubah saat sync/override/absensi. Hanya render ulang bila
    // memang ada perubahan supaya TV tidak berkedip pada polling rutin.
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
    // Pertahankan data terakhir, tetapi jangan menyamarkannya sebagai data
    // terbaru. Polling berikutnya tetap berjalan.
    offline = true;
    if (S) { if (!tadiOffline) render(); }
    else gagal('Koneksi ke server terputus. TV akan mencoba menghubungkan ulang otomatis.');
  }
}

function schedule() {
  clearTimeout(timer);
  if (paused || !S) return;
  // Absensi adalah gerbang rotasi otomatis. Halaman lain tetap bisa
  // diperiksa manual dengan tombol panah sebelum konfirmasi.
  if (!S.absensi.dikonfirmasi) return;
  const key = PAGES[idx];
  const dur = (key === 'absensi' ? 5 : (S.durasi[key] || 25)) * 1000;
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
  else if (key === 'ringkasan') { badge.textContent = 'RINGKASAN LIMA DIVISI'; badge.style.background = '#1B2C57'; sub.textContent = 'AKHIR PUTARAN'; }
  else { badge.textContent = h.nama; badge.style.background = h.warna; badge.style.color = key === 'quality' ? '#2B2B28' : '#fff'; sub.textContent = 'SATU DIVISI PER LAYAR'; }
  if (key !== 'quality') badge.style.color = '#fff';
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
  const hd = el('div', 'kpi-head'); hd.style.gridTemplateColumns = cols; hd.style.background = h.warna;
  hd.appendChild(el('div', null, S.demo
    ? 'KPI · dihitung dari log kasus dummy'
    : 'KPI · dihitung dari log kasus Excel'));
  periods.forEach(p => hd.appendChild(el('div', null, p)));
  if (h.key === 'quality') hd.style.color = '#2B2B28';
  wrap.appendChild(hd);
  h.kpi.forEach(k => {
    const row = el('div', 'kpi-row'); row.style.gridTemplateColumns = cols;
    row.appendChild(el('div', 'item', k.item));
    row.appendChild(el('div', 'tgt', k.target));
    k.vals.forEach((v, i) => {
      const c = el('div', 'val s' + v.st + (i === 3 ? ' now' : ''));
      c.appendChild(el('span', null, v.v)); row.appendChild(c);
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
    : (koreksi ? 'termasuk koreksi web Admin/TL · baca saja' : (nonExcel ? 'Excel + manual/upload · baca saja' : (S.demo ? 'angka dummy · baca saja' : 'mengikuti Excel · baca saja')))));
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
      const cell = el('div', cls, r.sel[i]);
      const web = r.overridden ? ` · dikoreksi web${r.override_oleh ? ' oleh ' + r.override_oleh : ''}` : '';
      cell.title = `${r.sel[i]} · ${labelSumber(r.sumber)}${r.baris_excel ? ' baris ' + r.baris_excel : ''}${web}${r.flag ? ' · ⚠ ' + r.flag : ''}`;
      if (r.flag && c.nama === 'PIC') cell.className += ' flagged';
      row.appendChild(cell);
    });
    body.appendChild(row);
  });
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
  const proses = kpiProses(h);
  if (proses) f.appendChild(proses);
  f.appendChild(kpiBlock(h));
  f.appendChild(tableBlock(h).node);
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
  const g = el('div', 'abs-grid');
  if (!a.nama.length) {
    const kosong = el('div', 'abs-empty');
    kosong.appendChild(el('b', null, 'Master pegawai belum diisi'));
    kosong.appendChild(el('span', null, `Belum ada pegawai untuk ${S.plant} · ${S.label_line || S.line}. Isi master pegawai agar absensi dan QR dapat digunakan.`));
    g.appendChild(kosong);
  }
  a.nama.forEach(n => {
    const cls = n.status === 'hadir' ? '' : (n.status === 'sakit' ? 'sakit' : (n.status === 'belum pasti' ? 'belum' : (n.status === 'dinas luar' ? 'dinas' : 'izin')));
    const c = el('button', 'chip ' + cls + (busyNama === n.nama ? ' busy' : ''));
    c.type = 'button';
    c.dataset.nama = n.nama;
    c.disabled = S.absensi.dikonfirmasi || Boolean(busyNama);
    c.setAttribute('aria-label', `${n.nama}, ${LABEL[n.status] || n.status}. Aktifkan untuk mengganti status.`);
    c.appendChild(el('span', 'av', n.nama.slice(0, 2).toUpperCase()));
    const box = el('span');
    box.appendChild(el('span', 'nm', n.nama));
    box.appendChild(el('span', 'stt', LABEL[n.status] || n.status));
    c.appendChild(box);
    c.onclick = async () => {
      if (S.absensi.dikonfirmasi || busyNama) return;
      const next = SIKLUS[(SIKLUS.indexOf(n.status) + 1) % SIKLUS.length];
      busyNama = n.nama; render();
      try {
        const r = await fetch('/api/absensi', { method: 'POST', headers: tvHeaders(true), body: JSON.stringify({ nama: n.nama, status: next, line: LINE, sesi_id: S.sesi.sesi_id, perangkat: 'tv' }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.pesan || 'Perubahan absensi gagal');
        toast(`${n.nama} → ${LABEL[next] || next}`);
        await load(true);
      } catch (e) {
        toast(e.message, true);
      } finally {
        busyNama = '';
        if (S) render();
      }
    };
    g.appendChild(c);
  });
  left.appendChild(g);
  w.appendChild(left);

  const right = el('div', 'abs-right');
  right.appendChild(el('div', 'hd', 'SATU PINTU · QR SESI'));
  const inside = el('div', 'in');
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

function pageRingkasan() {
  const f = document.createDocumentFragment();
  const g = el('div', 'ring');
  S.ringkasan.forEach(r => {
    const c = el('div', 'rcard');
    const h = el('div', 'rh', r.nama.split(' / ')[0]); h.style.background = r.warna;
    if (r.key === 'quality') h.style.color = '#2B2B28';
    c.appendChild(h);
    const b = el('div', 'rb');
    b.appendChild(el('div', 'num', r.status === 'tersinkron' ? String(r.jumlah) : '—'));
    b.appendChild(el('div', 'cap', 'kasus tanggal ini'));
    [['Open', r.open], ['Completion', r.completion], ['Lewat tenggat', r.lewat]].forEach(([k, v]) => {
      const kv = el('div', 'kv'); kv.appendChild(el('span', null, k)); kv.appendChild(el('b', null, v)); b.appendChild(kv);
    });
    c.appendChild(b);
    const st = el('div', 'stt', r.status.replace(/_/g, ' '));
    st.style.color = r.status === 'tersinkron' ? '#1E6B3A' : (r.status === 'belum_tersinkron' ? '#B02F2F' : '#8A6C10');
    c.appendChild(st);
    g.appendChild(c);
  });
  f.appendChild(g);
  const note = el('div', 'rfoot');
  note.textContent = S.demo
    ? `Seluruh angka dihitung dari data dummy yang sama dengan dashboard — bukan hasil sinkronisasi Excel produksi. Gunakan DMS_DEMO=0 untuk membaca workbook. Pengawas folder: putaran ${S.pengawas.putaran}, perubahan terakhir ${S.pengawas.terakhir || 'belum ada'}.`
    : `Semua angka dihitung dari log kasus pada berkas Excel tiap divisi — aplikasi tidak menulis ke workbook (R-85) dan tidak meminta petugas mengunggah apa pun (R-88). Admin/TL dapat mengoreksi baris dari web sebagai lapisan override; TV tetap baca-saja dan menampilkan penanda koreksi (R-89). Pengawas folder aktif: putaran ${S.pengawas.putaran}, perubahan terakhir ${S.pengawas.terakhir || 'belum ada'}.`;
  f.appendChild(note);
  return f;
}

function render() {
  if (!S) return;
  const fokus = document.activeElement?.dataset?.nama || '';
  const fokusTab = document.activeElement?.dataset?.tab || '';
  tabs();
  head();
  const body = document.getElementById('body');
  body.innerHTML = '';
  const key = PAGES[idx];
  if (key === 'absensi') body.appendChild(pageAbsensi());
  else if (key === 'ringkasan') body.appendChild(pageRingkasan());
  else body.appendChild(pageDivisi(S.halaman.find(x => x.key === key)));
  foot();
  if (fokus) {
    const kembali = [...body.querySelectorAll('.chip')].find(x => x.dataset.nama === fokus);
    kembali?.focus({ preventScroll: true });
  } else if (fokusTab) {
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
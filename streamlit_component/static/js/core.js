/* StayGuard — perilaku bersama: pintu lift, model terpilih, kartu model di kepala halaman. */
(function () {
  const SG = (window.SG = {});
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  SG.reduce = () => reduce.matches;

  SG.LANTAI = {
    '/': ['L', 'Lobi'],
    '/model': ['1', 'Rak kunci model'],
    '/prediksi': ['2', 'Meja resepsionis'],
    '/evaluasi': ['3', 'Night audit'],
    '/data': ['4', 'Arsip data'],
  };

  // ---------- penyimpanan ringan per pengunjung ----------
  SG.simpan = (k, v) => { try { localStorage.setItem('sg_' + k, v); } catch (e) { /* abaikan */ } };
  SG.ambil = (k, d) => { try { return localStorage.getItem('sg_' + k) ?? d; } catch (e) { return d; } };
  const KUNCI = ['xgb', 'ffnn', 'tabnet'];
  SG.model = () => {
    const q = new URLSearchParams(location.search).get('model');
    if (KUNCI.includes(q)) return q;
    const s = SG.ambil('model', 'ffnn');
    return KUNCI.includes(s) ? s : 'ffnn';
  };

  // Mode Streamlit: halaman diekspor statis dan API lewat jembatan komponen (bridge.js).
  SG.bridge = () => window.SGBridge || null;
  SG.halaman = (pathname) => {
    let p = pathname.replace(/\/+$/, '').split('/').pop().replace(/\.html$/, '');
    return !p || p === 'index' ? '/' : '/' + p;
  };
  SG.url = (path) => {
    if (!SG.bridge()) return path;
    const [p, q] = path.split('?');
    const nama = p === '/' || p === '' ? 'index' : p.replace(/^\//, '');
    return nama + '.html' + (q ? '?' + q : '');
  };
  SG.json = async (url, body) => {
    const b = SG.bridge();
    if (b) {
      if (body === undefined) {
        const r = await fetch('data/' + url.replace('/api/', '') + '.json');
        return r.json();
      }
      const [status, data] = await b.call(url, body);
      if (status >= 400) { const e = new Error('HTTP ' + status); e.status = status; e.data = data; throw e; }
      return data;
    }
    const r = await fetch(url, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; e.data = data; throw e; }
    return data;
  };
  SG.id = (n, d = 0) => Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  SG.warna = (p) => (p < 0.3 ? 'var(--rendah)' : p <= 0.6 ? 'var(--sedang)' : 'var(--tinggi)');
  SG.tingkat = (p) => (p < 0.3 ? 'rendah' : p <= 0.6 ? 'sedang' : 'tinggi');

  // Hitung naik untuk angka (dilewati bila reduce motion).
  SG.hitung = (el, ke, { dari = 0, ms = 900, fmt = (v) => Math.round(v) } = {}) => {
    if (SG.reduce()) { el.textContent = fmt(ke); return; }
    const t0 = performance.now();
    const f = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(dari + (ke - dari) * e);
      if (k < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  };

  // ---------- pintu lift ----------
  function pasangPintu() {
    const p = document.createElement('div');
    p.className = 'pintu';
    p.setAttribute('aria-hidden', 'true');
    p.innerHTML = '<div class="daun kiri"></div><div class="daun kanan"></div><div class="lantai"><b></b><span></span></div>';
    document.body.appendChild(p);
    const isi = (path) => {
      const [no, nama] = SG.LANTAI[SG.halaman(path)] || ['?', 'StayGuard'];
      p.querySelector('b').textContent = no;
      p.querySelector('span').textContent = nama;
    };
    // datang dari halaman lain lewat pintu: mulai tertutup, lalu buka
    let datang = null;
    try { datang = sessionStorage.getItem('sg_pintu'); sessionStorage.removeItem('sg_pintu'); } catch (e) { /* abaikan */ }
    if (datang && !SG.reduce()) {
      isi(location.pathname);
      p.classList.add('instan', 'tutup');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        p.classList.remove('instan');
        setTimeout(() => p.classList.remove('tutup'), 420);
      }));
    }
    SG.pergi = (href) => {
      const u = new URL(href, location.href);
      if (SG.reduce() || u.origin !== location.origin) { location.href = u.href; return; }
      isi(u.pathname);
      p.classList.add('tutup');
      try { sessionStorage.setItem('sg_pintu', '1'); } catch (e) { /* abaikan */ }
      setTimeout(() => { location.href = u.href; }, 720);
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href]');
      if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || a.hasAttribute('download')) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname.startsWith('/api') || (u.pathname === location.pathname && u.hash)) return;
      e.preventDefault();
      SG.pergi(u.href);
    });
    window.addEventListener('pageshow', (e) => { if (e.persisted) p.classList.remove('tutup'); });
  }

  // ---------- kartu model di kepala halaman ----------
  SG.models = null;
  SG.muatModel = async () => (SG.models ||= await SG.json('/api/models'));
  SG.perbaruiChip = async (ms) => {
    const chip = document.querySelector('.chip-model');
    if (!chip) return;
    const list = await SG.muatModel();
    const m = list.find((x) => x.key === SG.model()) || list[0];
    const no = { xgb: '101', ffnn: '102', tabnet: '103' }[m.key];
    const last = ms ?? m.last_ms;
    chip.querySelector('b').textContent = `${m.key === 'xgb' ? 'XGBoost' : m.key === 'ffnn' ? 'FFNN' : 'TabNet'}, kamar ${no}`;
    chip.querySelector('em').textContent = `akurasi ${SG.id(m.accuracy * 100, 1)}%, ${SG.id(m.size_kb)} KB${last != null ? ', ' + SG.id(last, 0) + ' ms' : ''}`;
    chip.title = `${SG.id(m.n_params)} parameter`;
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && SG.halaman(location.pathname) !== '/' && !e.target.closest('input, select, textarea')) SG.pergi(SG.url('/'));
  });

  document.addEventListener('DOMContentLoaded', () => {
    pasangPintu();
    const kembali = document.querySelector('[data-kembali]');
    if (kembali) kembali.addEventListener('click', (e) => {
      e.preventDefault();
      const rumah = SG.url('/');
      const ref = document.referrer && new URL(document.referrer).origin === location.origin ? document.referrer : rumah;
      SG.pergi(ref === location.href ? rumah : ref);
    });
    SG.perbaruiChip().catch(() => {});
  });
})();

/* layar sinema: video diam (poster saja) bila pengguna minta gerakan dikurangi */
(function () {
  const v = document.querySelector('.layar video');
  if (!v) return;
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const atur = () => { if (mq.matches) { v.pause(); v.removeAttribute('autoplay'); } else { const p = v.play(); if (p && p.catch) p.catch(() => {}); } };
  atur();
  if (mq.addEventListener) mq.addEventListener('change', atur);
})();

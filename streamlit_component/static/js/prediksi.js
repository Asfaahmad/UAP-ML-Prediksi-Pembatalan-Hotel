/* Halaman prediksi: kartu registrasi -> peluang batal, saran, SHAP, what-if. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const fields = await SG.json('/api/form');
  const contoh = await SG.json('/api/contoh').catch(() => []);
  const GRUP = ['Pemesanan', 'Tamu', 'Inap', 'Pembayaran', 'Riwayat'];
  const WHATIF = {
    lead_time: { vals: [0, 7, 14, 30, 45, 60, 90, 120, 150, 180, 240, 300, 365], unit: 'hari', judul: 'lead time' },
    adr: { vals: [30, 50, 70, 90, 110, 130, 150, 180, 210, 250, 300], unit: '€', judul: 'harga per malam' },
    total_of_special_requests: { vals: [0, 1, 2, 3, 4, 5], unit: 'permintaan', judul: 'permintaan khusus' },
    previous_cancellations: { vals: [0, 1, 2, 3, 5, 8], unit: 'kali', judul: 'riwayat batal' },
    stays_in_week_nights: { vals: [0, 1, 2, 3, 4, 5, 7, 10], unit: 'malam', judul: 'malam hari kerja' },
  };

  // ---------- formulir ----------
  const nama = (n) => `f-${n}`;
  $('isian').innerHTML = GRUP.map((g) => {
    const fs = fields.filter((f) => f.grup === g);
    if (!fs.length) return '';
    return `<fieldset><legend>${g}</legend><div class="grup-isian">${fs.map((f) => {
      const id = nama(f.nama);
      let input;
      if (f.tipe === 'pilihan') input = `<select id="${id}" name="${f.nama}">${f.pilihan.map((p) => `<option value="${p}">${p === '0' && f.nama === 'agent' ? 'Tanpa agen' : p}</option>`).join('')}</select>`;
      else if (f.tipe === 'tanggal') input = `<input id="${id}" name="${f.nama}" type="date" min="2015-01-01" max="2030-12-31">`;
      else input = `<input id="${id}" name="${f.nama}" type="number" min="${f.min}" max="${f.max}" step="${f.step}" inputmode="decimal">`;
      return `<div class="isian"><label for="${id}">${f.label}</label>${input}<div class="salah" id="e-${f.nama}"></div></div>`;
    }).join('')}</div></fieldset>`;
  }).join('');
  const lt = fields.find((f) => f.nama === 'lead_time');
  $(nama('lead_time')).insertAdjacentHTML('afterend', `<input type="range" id="lt-range" min="0" max="${lt.max}" step="1" aria-label="Geser lead time">`);

  const isi = (b) => fields.forEach((f) => {
    const el = $(nama(f.nama));
    if (!el || b[f.nama] === undefined) return;
    const v = String(b[f.nama]);
    // nilai di luar daftar pilihan (mis. negara di luar 20 teratas) tetap bisa dipilih
    if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === v)) el.add(new Option(v, v));
    el.value = v;
  });
  const baca = () => Object.fromEntries(fields.map((f) => [f.nama, $(nama(f.nama)).value]));
  isi(Object.fromEntries(fields.map((f) => [f.nama, f.default])));
  $('lt-range').value = $(nama('lead_time')).value;
  $('lt-range').addEventListener('input', (e) => { $(nama('lead_time')).value = e.target.value; jadwal(); });
  $(nama('lead_time')).addEventListener('input', (e) => { $('lt-range').value = e.target.value; });

  // ---------- meteran ----------
  const tick = [];
  for (let i = 0; i <= 40; i++) {
    const v = i / 40, a = Math.PI * (1 - v), big = i % 5 === 0, r2 = big ? 108 : 116;
    tick.push(`<line data-v="${v}" x1="${(160 + 132 * Math.cos(a)).toFixed(1)}" y1="${(168 - 132 * Math.sin(a)).toFixed(1)}" x2="${(160 + r2 * Math.cos(a)).toFixed(1)}" y2="${(168 - r2 * Math.sin(a)).toFixed(1)}" stroke="#2A524D" stroke-width="${big ? 4 : 3}" stroke-linecap="round"/>`);
  }
  $('tick').innerHTML = tick.join('');
  let pctSekarang = 0;
  function meteran(p) {
    $('jarum').style.transform = `rotate(${-90 + p * 180}deg)`;
    $('tick').querySelectorAll('line').forEach((l, i) => {
      const v = +l.dataset.v;
      const warna = v <= p ? (v < 0.3 ? '#5DBB8A' : v <= 0.6 ? '#E7AE45' : '#EF7A66') : '#2A524D';
      if (SG.reduce()) l.setAttribute('stroke', warna);
      else setTimeout(() => l.setAttribute('stroke', warna), i * 14);
    });
    SG.hitung($('pct'), p * 100, { dari: pctSekarang * 100, ms: 900 });
    pctSekarang = p;
  }

  // ---------- prediksi ----------
  let labelAsli = null, nomor = 0;
  async function hitung() {
    const model = SG.model();
    const booking = baca();
    fields.forEach((f) => { $('e-' + f.nama).textContent = ''; $(nama(f.nama)).removeAttribute('aria-invalid'); });
    $('hitung').disabled = true;
    const ini = ++nomor;
    try {
      const r = await SG.json('/api/predict', { model, booking });
      if (ini !== nomor) return;
      meteran(r.prob);
      const lv = $('lvl');
      lv.textContent = 'Risiko ' + r.tingkat;
      lv.style.background = SG.warna(r.prob);
      lv.style.color = 'var(--lobi)';
      $('asli').innerHTML = labelAsli === null ? '' : `<span class="label-asli">Data asli booking ini: ${labelAsli ? 'batal' : 'datang'}</span>`;
      $('saran').innerHTML = r.saran.map((s) => `<li class="muncul" style="display:flex;gap:12px;align-items:flex-start"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#10302D" stroke-width="2" style="flex:none;margin-top:3px" aria-hidden="true"><path d="M3 9.5 7 13l8-8"/></svg><span>${s}</span></li>`).join('');
      SG.perbaruiChip(r.ms);
      jelaskan(model, booking, ini);
      whatif(model, booking, ini);
    } catch (e) {
      if (e.status === 422 && e.data.errors) {
        Object.entries(e.data.errors).forEach(([k, v]) => {
          const el = $('e-' + k); if (el) el.textContent = v;
          const inp = $(nama(k)); if (inp) inp.setAttribute('aria-invalid', 'true');
        });
        const pertama = Object.keys(e.data.errors)[0];
        if ($(nama(pertama))) $(nama(pertama)).focus();
      } else {
        $('lvl').textContent = 'Server tidak menjawab, coba lagi';
      }
    } finally { $('hitung').disabled = false; }
  }

  async function jelaskan(model, booking, ini) {
    $('shap').innerHTML = '<p class="pesan">Menghitung penjelasan SHAP…</p>';
    try {
      const r = await SG.json('/api/explain', { model, booking });
      if (ini !== nomor) return;
      const top = r.faktor.slice(0, 8);
      const sisa = r.faktor.slice(8).reduce((s, f) => s + f.shap, 0);
      const maks = Math.max(0.05, ...top.map((f) => Math.abs(f.shap)));
      $('shap-ket').textContent = `Rata-rata data latar ${Math.round(r.base * 100)}%, booking ini ${Math.round(r.prob * 100)}% (${SG.id(r.ms)} ms)`;
      $('shap').innerHTML = top.map((f) => `<div class="faktor"><span>${f.label} <span style="color:var(--redup-2)">= ${f.nilai}</span></span>
        <div class="bar"><div class="isi-bar" data-s="${f.shap}" style="left:50%;background:${f.shap >= 0 ? 'var(--naik)' : 'var(--turun)'}"></div></div>
        <span style="text-align:right;font-variant-numeric:tabular-nums">${f.shap >= 0 ? '+' : '−'}${SG.id(Math.abs(f.shap) * 100, 1)} poin</span></div>`).join('') +
        `<p class="pesan" style="margin:4px 0 0">Faktor lain bersama-sama: ${sisa >= 0 ? '+' : '−'}${SG.id(Math.abs(sisa) * 100, 1)} poin. Satu poin = satu persen peluang batal.</p>`;
      requestAnimationFrame(() => $('shap').querySelectorAll('.isi-bar').forEach((b, i) => {
        const s = +b.dataset.s, w = Math.abs(s) / maks * 50;
        setTimeout(() => { b.style.width = w + '%'; b.style.left = s >= 0 ? '50%' : (50 - w) + '%'; }, SG.reduce() ? 0 : i * 60);
      }));
    } catch (e) { $('shap').innerHTML = '<p class="pesan">Penjelasan gagal dihitung. Coba hitung ulang.</p>'; }
  }

  async function whatif(model, booking, ini) {
    const fitur = $('wi-fitur').value, cfg = WHATIF[fitur];
    try {
      const r = await SG.json('/api/whatif', { model, booking, fitur, nilai: cfg.vals });
      if (ini !== nomor) return;
      const xs = r.titik.map((t) => +t[0]), lo = Math.min(...xs), hi = Math.max(...xs);
      const X = (v) => 46 + (v - lo) / (hi - lo || 1) * 380, Y = (p) => 196 - p * 176;
      const d = r.titik.map((t, i) => (i ? 'L' : 'M') + X(+t[0]).toFixed(1) + ' ' + Y(t[1]).toFixed(1)).join(' ');
      const cur = Math.min(hi, Math.max(lo, +booking[fitur]));
      const curP = pctSekarang;
      $('wi').innerHTML = `
        <line x1="46" y1="20" x2="46" y2="196" stroke="#3B5F59"/><line x1="46" y1="196" x2="426" y2="196" stroke="#3B5F59"/>
        ${[0.3, 0.6].map((p) => `<line x1="46" y1="${Y(p)}" x2="426" y2="${Y(p)}" stroke="#1E4A45" stroke-dasharray="4 4"/><text x="8" y="${Y(p) + 4}" fill="#8FA9A2" font-size="12">${p * 100}%</text>`).join('')}
        <text x="46" y="216" fill="#8FA9A2" font-size="12">${SG.id(lo)}</text><text x="426" y="216" fill="#8FA9A2" font-size="12" text-anchor="end">${SG.id(hi)} ${cfg.unit}</text>
        <path d="${d}" fill="none" stroke="#C8A04A" stroke-width="2.5" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${SG.reduce() ? 0 : 1}" id="wi-garis" style="transition:stroke-dashoffset 1s ease-out"/>
        <circle cx="${X(cur)}" cy="${Y(curP)}" r="7" fill="#C8A04A" stroke="#0B2422" stroke-width="2"/>`;
      requestAnimationFrame(() => { const g = $('wi-garis'); if (g) g.style.strokeDashoffset = 0; });
      const a = r.titik[0][1], b = r.titik[r.titik.length - 1][1];
      $('wi-ket').textContent = `Jika ${cfg.judul} diubah dari ${SG.id(lo)} ke ${SG.id(hi)} ${cfg.unit} (data lain tetap), peluang batal bergerak dari ${Math.round(a * 100)}% ke ${Math.round(b * 100)}%.`;
      $('wi').setAttribute('aria-label', $('wi-ket').textContent);
    } catch (e) { $('wi-ket').textContent = 'Grafik what-if gagal dimuat.'; }
  }

  let timer = null;
  const jadwal = () => { clearTimeout(timer); timer = setTimeout(hitung, 350); };
  $('form').addEventListener('submit', (e) => { e.preventDefault(); labelAsli = null; hitung(); });
  $('form').addEventListener('change', (e) => { if (e.target.id !== 'demo') { labelAsli = null; } });
  $('wi-fitur').addEventListener('change', () => whatif(SG.model(), baca(), nomor));

  let ci = 0;
  const pakaiContoh = () => {
    if (!contoh.length) return;
    const c = contoh[ci++ % contoh.length];
    isi(c.booking); $('lt-range').value = c.booking.lead_time; labelAsli = c.label; hitung();
  };
  $('contoh').addEventListener('click', () => { berhentiDemo(); pakaiContoh(); });
  let demo = null;
  const berhentiDemo = () => { clearInterval(demo); demo = null; $('demo').setAttribute('aria-pressed', 'false'); $('demo').textContent = 'Demo otomatis'; };
  $('demo').addEventListener('click', () => {
    if (demo) return berhentiDemo();
    $('demo').setAttribute('aria-pressed', 'true'); $('demo').textContent = 'Hentikan demo';
    pakaiContoh(); demo = setInterval(pakaiContoh, 4500);
  });
  $('form').addEventListener('input', (e) => { if (demo && e.isTrusted) berhentiDemo(); });

  hitung();
})();

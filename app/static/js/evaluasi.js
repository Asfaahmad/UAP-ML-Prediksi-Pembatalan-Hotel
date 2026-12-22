/* Laporan night audit: semua angka dari models/evaluation.json, disusun dalam empat bab. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const ev = await SG.json('/api/evaluation');
  const W = { xgb: '#7F766F', ffnn: '#EA9330', tabnet: '#5D84A3', ensemble: '#000000' };
  const N = { xgb: 'XGBoost', ffnn: 'FFNN', tabnet: 'TabNet', ensemble: 'Ensemble' };
  const K3 = ['xgb', 'ffnn', 'tabnet'];
  const f3 = (v) => SG.id(v, 3);
  const pct = (v) => Math.round(v * 100) + '%';
  const ov = ev.overview;
  const juta = (v) => SG.id(v / 1e6, 2) + ' jt';

  $('ringkas').textContent = `Semua angka dihitung pada ${SG.id(ev.meta.n_test)} booking dengan kedatangan Mei–Agustus 2017, periode yang tidak dilihat model saat training (${SG.id(ev.meta.n_train)} booking train, ${SG.id(ev.meta.n_val)} validasi).`;

  // ---------- biaya (dipakai ringkasan dan bab 4) ----------
  function biaya(k, rasio) {
    const c = ev.threshold_counts[k], n = c[0][1] + c[0][2] + c[0][3] + c[0][4];
    const pts = c.map(([th, tp, fp, fn]) => [th, (rasio * fn + fp) / n]);
    const b = pts.reduce((a, x) => (x[1] < a[1] ? x : a));
    const cb = c.find((x) => x[0] === b[0]), c5 = pts.find((x) => Math.abs(x[0] - 0.5) < 1e-9);
    return { pts, b, recall: cb[1] / (cb[1] + cb[3]), precision: cb[1] / Math.max(1, cb[1] + cb[2]), hemat: c5[1] > 0 ? 1 - b[1] / c5[1] : 0 };
  }

  // ---------- ringkasan 30 detik ----------
  const auc = K3.map((k) => ov[N[k]].roc_auc);
  const fOv = ov.FFNN;
  const segTerburuk = ev.segments.filter((s) => s.model === 'ffnn').sort((a, b) => b.fn_rate - a.fn_rate)[0];
  const bf = biaya('ffnn', 3);
  $('kesimpulan').innerHTML = [
    ['Model terbaik', f3(ov.Ensemble.roc_auc), `ROC-AUC gabungan ketiga model. Masing-masing hampir seri: ${f3(Math.min(...auc))}–${f3(Math.max(...auc))}.`],
    ['Batal yang tertangkap', pct(fOv.recall), `FFNN menandai ${Math.round(fOv.recall * 100)} dari 100 booking yang akhirnya batal; ${Math.round(fOv.precision * 100)} dari 100 tandaannya benar.`],
    ['Paling sering meleset', pct(segTerburuk.fn_rate), `${segTerburuk.kolom}: ${segTerburuk.nilai}. Booking batal di kelompok ini paling sering ditebak "datang".`],
    ['Pendapatan terselamatkan', pct(ev.pendapatan.model.ffnn.ambang_hemat.tertangkap / ev.pendapatan.total_batal), `Nilai booking batal yang tertangkap lebih awal oleh FFNN dengan ambang hemat ${SG.id(bf.b[0], 2)} (€ ${juta(ev.pendapatan.model.ffnn.ambang_hemat.tertangkap)} dari € ${juta(ev.pendapatan.total_batal)}).`],
  ].map(([a, b, c]) => `<div><small>${a}</small><b>${b}</b><span>${c}</span></div>`).join('');

  // ---------- navigasi bab ----------
  const navA = [...$('bab-nav').querySelectorAll('a')];
  let babAktif = null;
  const tandai = (id) => {
    if (id === babAktif) return;
    babAktif = id;
    navA.forEach((a) => a.setAttribute('aria-current', String(a.hash === '#' + id)));
    const a = navA.find((x) => x.hash === '#' + id), nav = $('bab-nav');
    if (a && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' });
  };
  const babs = [...document.querySelectorAll('.bab')];
  const aktifkan = () => { let id = babs[0].id; babs.forEach((b) => { if (b.getBoundingClientRect().top < innerHeight * 0.35) id = b.id; }); tandai(id); };
  const gulir = document.documentElement.classList.contains('sg-bridge') ? document.body : window;
  gulir.addEventListener('scroll', aktifkan, { passive: true });
  aktifkan();

  // ---------- bab 1: tabel ----------
  const kol = [['roc_auc', 'ROC-AUC'], ['pr_auc', 'PR-AUC'], ['f1', 'F1 batal'], ['recall', 'Recall'], ['precision', 'Precision'], ['accuracy', 'Akurasi'], ['brier', 'Brier']];
  const terbaik = Object.fromEntries(kol.map(([k]) => [k, (k === 'brier' ? Math.min : Math.max)(...Object.values(ov).map((r) => r[k]))]));
  $('tabel').innerHTML = `<thead><tr><th scope="col" style="width:24%">Model</th>${kol.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${
    ['xgb', 'ffnn', 'tabnet', 'ensemble'].map((k) => { const r = ov[N[k]]; return `<tr><th scope="row" style="font-weight:500"><span style="display:inline-flex;align-items:center;gap:10px"><i style="width:12px;height:12px;border:1px solid #000;background:${W[k]}"></i>${N[k]}${k === 'xgb' ? ' (baseline)' : k === 'ensemble' ? ' (rata-rata 3 model)' : ''}</span></th>${
      kol.map(([c]) => `<td style="${Math.abs(r[c] - terbaik[c]) < 1e-9 ? 'font-weight:700;background:var(--jingga)' : ''}">${f3(r[c])}</td>`).join('')}</tr>`; }).join('')}</tbody>`;
  $('art-tabel').innerHTML = `<span>Selisih ROC-AUC antar model hanya ${f3(Math.max(...auc) - Math.min(...auc))}, jadi tidak ada pemenang mutlak. FFNN unggul tipis di F1 dan recall (paling banyak menangkap batal), XGBoost unggul di precision. Menggabungkan ketiganya memberi skor tertinggi.</span>`;

  // ---------- grafik garis generik dengan tooltip ----------
  function garis(el, { seri, xlab, ylab, xr = [0, 1], yr = [0, 1], diag, h = 300, fmtX = (v) => SG.id(v, 2), fmtY = (v) => SG.id(v, 3) }) {
    const w = 520, L = 46, R = 12, T = 10, B = 40;
    const X = (v) => L + (v - xr[0]) / (xr[1] - xr[0]) * (w - L - R), Y = (v) => h - B - (v - yr[0]) / (yr[1] - yr[0]) * (h - T - B);
    const tk = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
    let s = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${ylab} terhadap ${xlab}">`;
    tk(yr[0], yr[1], 4).forEach((v) => { s += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(0,0,0,.12)" stroke-dasharray="3 4"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" fill="#4A4A4A" text-anchor="end">${SG.id(v, 1)}</text>`; });
    tk(xr[0], xr[1], 5).forEach((v) => { s += `<text x="${X(v)}" y="${h - B + 16}" font-size="11" fill="#4A4A4A" text-anchor="middle">${fmtX(v)}</text>`; });
    s += `<text x="${(L + w - R) / 2}" y="${h - 6}" font-size="12" fill="#000" text-anchor="middle">${xlab}</text>`;
    s += `<text x="12" y="${(T + h - B) / 2}" font-size="12" fill="#000" text-anchor="middle" transform="rotate(-90 12 ${(T + h - B) / 2})">${ylab}</text>`;
    if (diag) s += `<line x1="${X(diag[0][0])}" y1="${Y(diag[0][1])}" x2="${X(diag[1][0])}" y2="${Y(diag[1][1])}" stroke="#7F766F" stroke-dasharray="5 5"/>`;
    seri.forEach((sr) => {
      s += `<path d="${sr.pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="${sr.c}" stroke-width="2" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${SG.reduce() ? 0 : 1}" class="gl" style="transition:stroke-dashoffset 1.2s ease-out"/>`;
      if (sr.dot) s += `<circle cx="${X(sr.dot[0])}" cy="${Y(sr.dot[1])}" r="6" fill="${sr.c}" stroke="#000" stroke-width="2"/>`;
    });
    s += `<line class="xh" y1="${T}" y2="${h - B}" stroke="#000" stroke-width="1" opacity="0"/><rect x="${L}" y="${T}" width="${w - L - R}" height="${h - T - B}" fill="transparent" class="hit"/></svg><div class="tt"></div>`;
    el.innerHTML = s;
    const svg = el.querySelector('svg'), tt = el.querySelector('.tt'), xh = el.querySelector('.xh');
    const obs = new IntersectionObserver((es) => { if (es[0].isIntersecting) { el.querySelectorAll('.gl').forEach((p) => { p.style.strokeDashoffset = 0; }); obs.disconnect(); } });
    obs.observe(el);
    el.querySelector('.hit').addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) / r.width * w;
      const xv = xr[0] + (sx - L) / (w - L - R) * (xr[1] - xr[0]);
      xh.setAttribute('x1', sx); xh.setAttribute('x2', sx); xh.setAttribute('opacity', '.35');
      const baris = seri.map((sr) => {
        const p = sr.pts.reduce((a, b) => (Math.abs(b[0] - xv) < Math.abs(a[0] - xv) ? b : a));
        return `<span style="color:${sr.c}">■</span> ${sr.nama}: ${fmtY(p[1])}`;
      });
      tt.innerHTML = `<b>${xlab} ${fmtX(xv)}</b><br>${baris.join('<br>')}`;
      tt.style.opacity = 1;
      tt.style.left = Math.min((sx / w) * r.width + 12, r.width - tt.offsetWidth) + 'px';
      tt.style.top = '6px';
    });
    el.querySelector('.hit').addEventListener('pointerleave', () => { tt.style.opacity = 0; xh.setAttribute('opacity', '0'); });
  }
  document.querySelectorAll('[data-leg]').forEach((el) => { el.innerHTML = K3.map((k) => `<span><i style="background:${W[k]}"></i>${N[k]}</span>`).join(''); });
  garis($('g-roc'), { seri: K3.map((k) => ({ nama: N[k], c: W[k], pts: ev.roc[k] })), xlab: 'False positive rate', ylab: 'True positive rate', diag: [[0, 0], [1, 1]] });
  garis($('g-pr'), { seri: K3.map((k) => ({ nama: N[k], c: W[k], pts: ev.pr[k] })), xlab: 'Recall', ylab: 'Precision', yr: [0.3, 1], diag: [[0, 0.406], [1, 0.406]] });
  garis($('g-kal'), { seri: K3.map((k) => ({ nama: N[k], c: W[k], pts: ev.calibration[k] })), xlab: 'Peluang yang diprediksi', ylab: 'Proporsi benar-benar batal', diag: [[0, 0], [1, 1]] });

  const saklar = (wadah, key, fn) => wadah.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; wadah.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); fn(b.dataset[key]); });

  // ---------- bab 2: confusion satu model ----------
  $('cm-model').innerHTML = K3.map((k) => `<button data-k="${k}" aria-pressed="${k === 'ffnn'}">${N[k]}</button>`).join('');
  function gambarCm(k) {
    const [[tn, fp], [fn, tp]] = ev.confusion[k];
    const sel = (bg, ink, l, n) => `<div class="sel" style="background:${bg};color:${ink}"><small>${l}</small><b>${SG.id(n)}</b></div>`;
    $('cm').innerHTML = `<span></span><span class="kp">ditebak datang</span><span class="kp">ditebak batal</span>
      <span class="kp">aslinya datang</span>${sel('#fff', '#000', 'benar', tn)}${sel('#F6D3A6', '#000', 'salah tandai', fp)}
      <span class="kp">aslinya batal</span>${sel('#E5B7A5', '#000', 'terlewat', fn)}${sel('var(--limau)', '#000', 'tertangkap', tp)}`;
    $('cm-teks').innerHTML = `<p style="margin:0">Dari <b>${SG.id(fn + tp)}</b> booking yang akhirnya batal, ${N[k]} menangkap <b>${SG.id(tp)}</b> (${pct(tp / (fn + tp))}) dan melewatkan <b>${SG.id(fn)}</b>.</p>
      <p style="margin:0">Dari <b>${SG.id(tp + fp)}</b> booking yang ditandai batal, <b>${SG.id(fp)}</b> (${pct(fp / (tp + fp))}) ternyata datang.</p>
      <p style="margin:0">Kesalahan yang paling merugikan hotel adalah <b>batal terlewat</b>: kamar kosong tanpa persiapan. Bab 4 menunjukkan cara menguranginya.</p>`;
  }
  saklar($('cm-model'), 'k', gambarCm);
  gambarCm('ffnn');

  // ---------- bab 2: kelompok bermasalah ----------
  const st = { model: 'ffnn', metrik: 'fn_rate', kolom: '' };
  $('seg-kolom').insertAdjacentHTML('beforeend', [...new Set(ev.segments.map((s) => s.kolom))].map((k) => `<option>${k}</option>`).join(''));
  $('seg-model').innerHTML = K3.map((k) => `<button data-k="${k}" aria-pressed="${k === 'ffnn'}">${N[k]}</button>`).join('');
  const NAMA_M = { fn_rate: 'Persen booking batal yang ditebak datang', fp_rate: 'Persen booking datang yang ditebak batal' };
  function gambarSeg() {
    const semua = ev.segments.filter((s) => s.model === st.model);
    let rows = st.kolom ? semua.filter((s) => s.kolom === st.kolom) : [...semua].sort((a, b) => b[st.metrik] - a[st.metrik]).slice(0, 8).concat([...semua].sort((a, b) => a[st.metrik] - b[st.metrik]).slice(0, 3));
    rows = [...new Map(rows.map((r) => [r.kolom + r.nilai, r])).values()];
    if (st.kolom) rows.sort((a, b) => b[st.metrik] - a[st.metrik]);
    const [[tn, fp], [fn, tp]] = ev.confusion[st.model];
    const rata = st.metrik === 'fn_rate' ? fn / (fn + tp) : fp / (fp + tn);
    $('seg-sub').textContent = `${NAMA_M[st.metrik]}, per kelompok (min. 200 booking). Garis tegak = rata-rata semua booking (${pct(rata)}); merah = lebih buruk dari rata-rata.`;
    $('seg').innerHTML = rows.map((r) => `<div class="seg" title="${SG.id(r.n)} booking, ${pct(r.batal_asli)} aslinya batal"><span>${st.kolom ? '' : r.kolom + ': '}<b style="font-weight:600">${r.nilai}</b> <span style="color:var(--abu-2)">(${SG.id(r.n)})</span></span><div class="trek"><i data-w="${r[st.metrik] * 100}" style="background:${r[st.metrik] > rata ? 'var(--merah)' : 'var(--hijau)'}"></i><b style="left:${rata * 100}%"></b></div><span style="text-align:right;font-weight:600;font-variant-numeric:tabular-nums">${pct(r[st.metrik])}</span></div>`).join('');
    requestAnimationFrame(() => $('seg').querySelectorAll('i[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; }));
  }
  saklar($('seg-model'), 'k', (v) => { st.model = v; gambarSeg(); });
  saklar($('seg-metrik'), 'm', (v) => { st.metrik = v; gambarSeg(); });
  $('seg-kolom').addEventListener('change', (e) => { st.kolom = e.target.value; gambarSeg(); });
  gambarSeg();
  const o = ev.overlap, salahFfnn = ev.confusion.ffnn[0][1] + ev.confusion.ffnn[1][0];
  $('overlap').innerHTML = `Ketiga model salah di booking yang sama: ${SG.id(o.semua_salah)} booking (${pct(o.semua_salah / salahFfnn)} dari kesalahan FFNN). Yang sulit adalah datanya, bukan arsitekturnya.`;

  // ---------- bab 2: kesalahan paling yakin ----------
  function gambarErr(j) {
    $('err').innerHTML = ev.top_errors.filter((e) => e.jenis === j).map((e) => `<div class="err-kartu muncul"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-family:var(--tangan);font-weight:400;font-size:38px;line-height:1">${pct(e.prob)}</b><span style="font-size:13px;color:var(--abu-2)">aslinya ${e.label ? 'batal' : 'datang'}</span></div>
      <div style="color:var(--abu)">${e.hotel}, ${e.negara}, lead time ${e.lead_time} hari, ${e.segmen}, ${e.deposit}</div>
      ${e.top_shap.map((s) => `<div style="display:flex;justify-content:space-between;gap:8px"><span>${s.label} = ${s.nilai}</span><span style="font-variant-numeric:tabular-nums;color:${s.shap >= 0 ? 'var(--merah)' : 'var(--biru)'}">${s.shap >= 0 ? '+' : '−'}${SG.id(Math.abs(s.shap) * 100, 1)}</span></div>`).join('')}</div>`).join('');
  }
  saklar($('err-jenis'), 'j', gambarErr);
  gambarErr('FP');

  // ---------- bab 3: bukti kejujuran ----------
  $('bukti').innerHTML = [
    ['Kebocoran data dicek', `${f3(ev.meta.auc_bocor)} → ${f3(ev.meta.auc_aman)}`, 'ROC-AUC XGBoost dengan kolom status (berisi jawaban) vs tanpa. Kolom itu dan kolom yang baru diketahui setelah booking dibuang.'],
    ['Split waktu, bukan acak', `${f3(ev.meta.auc_split_acak)} → ${f3(ev.meta.auc_split_waktu)}`, 'Split acak terlihat lebih bagus karena bulan yang sama ada di train dan test. Split waktu meniru pemakaian nyata, jadi angka yang dilaporkan adalah yang lebih jujur.'],
  ].map(([a, b, c]) => `<div class="bukti"><small>${a}</small><b>${b}</b><span>${c}</span></div>`).join('');

  function gambarTrain(k) {
    const h = ev.training_curves[k];
    const tr = h.train_loss.map((v, i) => [i + 1, v]), va = h.val_loss.map((v, i) => [i + 1, v]);
    const all = [...h.train_loss, ...h.val_loss];
    $('leg-tr').innerHTML = `<span><i style="background:${W[k]}"></i>train</span><span><i style="background:${W[k]};opacity:.45"></i>validasi</span>`;
    garis($('g-train'), { seri: [{ nama: 'train', c: W[k], pts: tr }, { nama: 'validasi', c: W[k] + '77', pts: va }], xlab: 'Epoch', ylab: 'Loss', xr: [1, tr.length], yr: [Math.floor(Math.min(...all) * 20) / 20, Math.ceil(Math.max(...all) * 20) / 20], h: 260, fmtX: (v) => SG.id(v, 0) });
  }
  saklar($('tr-model'), 'k', gambarTrain);
  gambarTrain('ffnn');

  // ---------- bab 4: dampak ke pendapatan ----------
  {
    const pd = ev.pendapatan, K4 = ['xgb', 'ffnn', 'tabnet', 'ensemble'];
    $('pend-atas').innerHTML = `<div><b>€ ${juta(pd.total_batal)}</b><span>nilai ${SG.id(pd.n_batal)} booking yang batal di data test</span></div>
      <div><b>${pct(pd.total_batal / pd.total_semua)}</b><span>dari seluruh nilai booking periode Mei–Agustus 2017</span></div>`;
    $('pend').innerHTML = K4.map((k) => { const a = pd.model[k].ambang_05, b = pd.model[k].ambang_hemat; return `<div class="pend-baris">
      <span><i style="display:inline-block;width:10px;height:10px;border:1px solid #000;background:${W[k]};margin-right:8px"></i>${N[k]}</span>
      <div class="bar2">
        <div class="trek2"><i data-w="${a.tertangkap / pd.total_batal * 100}" style="background:${W[k]}88"></i></div>
        <small>ambang 0,5: € ${juta(a.tertangkap)} tertangkap (${pct(a.tertangkap / pd.total_batal)})</small>
        <div class="trek2"><i data-w="${b.tertangkap / pd.total_batal * 100}" style="background:${W[k]}"></i></div>
        <small>ambang hemat ${SG.id(b.ambang, 2)}: € ${juta(b.tertangkap)} tertangkap (${pct(b.tertangkap / pd.total_batal)}), ${SG.id(b.alarm_palsu)} alarm palsu</small>
      </div></div>`; }).join('');
    requestAnimationFrame(() => $('pend').querySelectorAll('i[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; }));
    const f = pd.model.ffnn;
    $('art-pend').innerHTML = `<span>Dengan ambang 0,5, FFNN hanya menangkap ${pct(f.ambang_05.tertangkap / pd.total_batal)} nilai booking batal. Dengan ambang hemat ${SG.id(f.ambang_hemat.ambang, 2)}, angkanya naik ke ${pct(f.ambang_hemat.tertangkap / pd.total_batal)} (€ ${juta(f.ambang_hemat.tertangkap)}). Biayanya ${SG.id(f.ambang_hemat.alarm_palsu)} alarm palsu, yang cukup ditangani dengan tindakan ringan seperti pengingat atau permintaan deposit.</span>`;
  }

  // ---------- bab 4: ambang biaya ----------
  function gambarBiaya() {
    const rasio = +$('rasio').value;
    $('rasio-n').textContent = SG.id(rasio, rasio % 1 ? 1 : 0);
    const seri = [], hasil = [];
    K3.forEach((k) => {
      const r = biaya(k, rasio);
      seri.push({ nama: N[k], c: W[k], pts: r.pts, dot: r.b });
      hasil.push(`<div style="display:flex;gap:10px;align-items:baseline"><i style="width:12px;height:12px;border:1px solid #000;background:${W[k]};flex:none"></i><span><b style="color:var(--tinta)">${N[k]}</b>: ambang ${SG.id(r.b[0], 2)}, recall ${SG.id(r.recall, 2)}, precision ${SG.id(r.precision, 2)}, biaya ${Math.round(r.hemat * 100)}% lebih rendah dari ambang 0,5</span></div>`);
    });
    $('biaya-hasil').innerHTML = hasil.join('');
    const f = biaya('ffnn', rasio);
    $('art-biaya').innerHTML = `<span>Ambang 0,5 bukan pilihan terbaik untuk hotel. Dengan rasio ${SG.id(rasio, rasio % 1 ? 1 : 0)}×, FFNN sebaiknya menandai booking mulai peluang <b>${SG.id(f.b[0], 2)}</b>: ${Math.round(f.recall * 100)}% booking batal tertangkap, dengan konsekuensi lebih banyak tindakan sia-sia.</span>`;
    const ymax = Math.max(...seri.flatMap((s) => s.pts.map((p) => p[1])));
    garis($('g-biaya'), { seri, xlab: 'Ambang', ylab: 'Biaya per booking', xr: [0.05, 0.95], yr: [0, Math.ceil(ymax * 10) / 10], h: 280 });
  }
  $('rasio').addEventListener('input', gambarBiaya);
  gambarBiaya();

  // ---------- bab 4: faktor global ----------
  const g = ev.shap_global.slice(0, 10), mx = g[0].mean_abs;
  $('shapg').innerHTML = g.map((r) => `<div class="seg" style="grid-template-columns:minmax(0,1.4fr) minmax(0,2fr) 56px"><span>${r.label}</span><div class="trek"><i data-w="${r.mean_abs / mx * 100}" style="background:var(--karat)"></i></div><span style="text-align:right;font-variant-numeric:tabular-nums">${SG.id(r.mean_abs * 100, 1)}</span></div>`).join('');
  requestAnimationFrame(() => $('shapg').querySelectorAll('i[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; }));
})();

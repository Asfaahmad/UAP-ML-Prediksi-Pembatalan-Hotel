/* Laporan night audit: semua angka dari models/evaluation.json. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const ev = await SG.json('/api/evaluation');
  const W = { xgb: '#257de0', ffnn: '#f47230', tabnet: '#00b894', ensemble: '#6a4ce2' };
  const N = { xgb: 'XGBoost', ffnn: 'FFNN', tabnet: 'TabNet', ensemble: 'Ensemble' };
  const K3 = ['xgb', 'ffnn', 'tabnet'];
  const f3 = (v) => SG.id(v, 3);

  $('ringkas').textContent = `Semua angka dihitung pada ${SG.id(ev.meta.n_test)} booking dengan kedatangan Mei–Agustus 2017, periode yang tidak dilihat model saat training (${SG.id(ev.meta.n_train)} booking train, ${SG.id(ev.meta.n_val)} validasi).`;

  // ---------- tabel ----------
  const kol = [['roc_auc', 'ROC-AUC'], ['pr_auc', 'PR-AUC'], ['f1', 'F1 batal'], ['recall', 'Recall batal'], ['precision', 'Precision'], ['accuracy', 'Akurasi'], ['brier', 'Brier (↓)']];
  const ov = ev.overview;
  const terbaik = Object.fromEntries(kol.map(([k]) => [k, (k === 'brier' ? Math.min : Math.max)(...Object.values(ov).map((r) => r[k]))]));
  $('tabel').innerHTML = `<thead><tr><th scope="col" style="width:22%">Model</th>${kol.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${
    ['xgb', 'ffnn', 'tabnet', 'ensemble'].map((k) => { const r = ov[N[k]]; return `<tr><th scope="row" style="font-weight:500"><span style="display:inline-flex;align-items:center;gap:10px"><i style="width:12px;height:12px;border-radius:3px;background:${W[k]}"></i>${N[k]}${k === 'xgb' ? ' (baseline)' : k === 'ensemble' ? ' (rata-rata 3 model)' : ''}</span></th>${
      kol.map(([c]) => `<td style="${Math.abs(r[c] - terbaik[c]) < 1e-9 ? 'font-weight:700' : ''}">${f3(r[c])}</td>`).join('')}</tr>`; }).join('')}</tbody>`;

  // ---------- grafik garis generik dengan tooltip ----------
  function garis(el, { seri, xlab, ylab, xr = [0, 1], yr = [0, 1], diag, h = 300, fmtX = (v) => SG.id(v, 2), fmtY = (v) => SG.id(v, 3), titik }) {
    const w = 520, L = 46, R = 12, T = 10, B = 40;
    const X = (v) => L + (v - xr[0]) / (xr[1] - xr[0]) * (w - L - R), Y = (v) => h - B - (v - yr[0]) / (yr[1] - yr[0]) * (h - T - B);
    const tk = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
    let s = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${ylab} terhadap ${xlab}">`;
    tk(yr[0], yr[1], 4).forEach((v) => { s += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#DCE4DF"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" fill="#5A716C" text-anchor="end">${SG.id(v, 1)}</text>`; });
    tk(xr[0], xr[1], 5).forEach((v) => { s += `<text x="${X(v)}" y="${h - B + 16}" font-size="11" fill="#5A716C" text-anchor="middle">${fmtX(v)}</text>`; });
    s += `<text x="${(L + w - R) / 2}" y="${h - 6}" font-size="12" fill="#3D5652" text-anchor="middle">${xlab}</text>`;
    s += `<text x="12" y="${(T + h - B) / 2}" font-size="12" fill="#3D5652" text-anchor="middle" transform="rotate(-90 12 ${(T + h - B) / 2})">${ylab}</text>`;
    if (diag) s += `<line x1="${X(diag[0][0])}" y1="${Y(diag[0][1])}" x2="${X(diag[1][0])}" y2="${Y(diag[1][1])}" stroke="#A5B5AF" stroke-dasharray="5 5"/>`;
    seri.forEach((sr) => {
      s += `<path d="${sr.pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="${sr.c}" stroke-width="2" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${SG.reduce() ? 0 : 1}" class="gl" style="transition:stroke-dashoffset 1.2s ease-out"/>`;
      if (sr.dot) s += `<circle cx="${X(sr.dot[0])}" cy="${Y(sr.dot[1])}" r="6" fill="${sr.c}" stroke="#fff" stroke-width="2"/>`;
    });
    s += `<line class="xh" y1="${T}" y2="${h - B}" stroke="#10302D" stroke-width="1" opacity="0"/><rect x="${L}" y="${T}" width="${w - L - R}" height="${h - T - B}" fill="transparent" class="hit"/></svg><div class="tt"></div>`;
    el.innerHTML = s;
    const svg = el.querySelector('svg'), tt = el.querySelector('.tt'), xh = el.querySelector('.xh');
    const obs = new IntersectionObserver((es) => { if (es[0].isIntersecting) { el.querySelectorAll('.gl').forEach((p) => { p.style.strokeDashoffset = 0; }); obs.disconnect(); } });
    obs.observe(el);
    el.querySelector('.hit').addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) / r.width * w;
      const xv = xr[0] + (sx - L) / (w - L - R) * (xr[1] - xr[0]);
      xh.setAttribute('x1', sx); xh.setAttribute('x2', sx); xh.setAttribute('opacity', '.35');
      const baris = seri.filter((sr) => !sr.noTip).map((sr) => {
        const p = sr.pts.reduce((a, b) => (Math.abs(b[0] - xv) < Math.abs(a[0] - xv) ? b : a));
        return `<span style="color:${sr.c}">■</span> ${sr.nama}: ${titik ? titik(p) : fmtY(p[1])}`;
      });
      tt.innerHTML = `<b>${xlab} ${fmtX(xv)}</b><br>${baris.join('<br>')}`;
      tt.style.opacity = 1;
      const left = (sx / w) * r.width;
      tt.style.left = Math.min(left + 12, r.width - tt.offsetWidth) + 'px'; tt.style.top = '6px';
    });
    el.querySelector('.hit').addEventListener('pointerleave', () => { tt.style.opacity = 0; xh.setAttribute('opacity', '0'); });
  }
  const legenda = (el, ks, extra = '') => { el.innerHTML = ks.map((k) => `<span><i style="background:${W[k]}"></i>${N[k]}</span>`).join('') + extra; };
  document.querySelectorAll('[data-leg]').forEach((el) => legenda(el, K3));

  garis($('g-roc'), { seri: K3.map((k) => ({ nama: N[k], c: W[k], pts: ev.roc[k] })), xlab: 'False positive rate', ylab: 'True positive rate', diag: [[0, 0], [1, 1]] });
  garis($('g-pr'), { seri: K3.map((k) => ({ nama: N[k], c: W[k], pts: ev.pr[k] })), xlab: 'Recall', ylab: 'Precision', yr: [0.3, 1], diag: [[0, 0.406], [1, 0.406]] });
  garis($('g-kal'), { seri: K3.map((k) => ({ nama: N[k], c: W[k], pts: ev.calibration[k] })), xlab: 'Peluang yang diprediksi', ylab: 'Proporsi benar-benar batal', diag: [[0, 0], [1, 1]] });

  // ---------- confusion ----------
  $('cm').innerHTML = K3.map((k) => { const [[tn, fp], [fn, tp]] = ev.confusion[k]; return `<div style="flex:1 1 220px;padding:16px;background:var(--kabut);border-radius:14px"><div style="font-weight:600;margin-bottom:8px;display:flex;align-items:center;gap:8px"><i style="width:12px;height:12px;border-radius:3px;background:${W[k]}"></i>${N[k]}</div><div class="cm">
    <div style="background:var(--tinta);color:#fff;border-radius:8px"><small>Datang, ditebak datang</small><b>${SG.id(tn)}</b></div>
    <div style="background:#FFE2B8;border-radius:8px"><small>Datang, ditebak batal</small><b>${SG.id(fp)}</b></div>
    <div style="background:#FFD0C9;border-radius:8px"><small>Batal, terlewat</small><b>${SG.id(fn)}</b></div>
    <div style="background:#3FB68B;color:#fff;border-radius:8px"><small>Batal, tertangkap</small><b>${SG.id(tp)}</b></div></div></div>`; }).join('');

  $('bukti').innerHTML = [
    ['Kebocoran data (ROC-AUC XGBoost, split acak)', `${f3(ev.meta.auc_bocor)} dengan kolom status, ${f3(ev.meta.auc_aman)} tanpa`, 'Kolom reservation_status dan tanggalnya sudah berisi jawaban, jadi dibuang bersama kolom yang baru diketahui setelah booking.'],
    ['Split acak vs split waktu (XGBoost)', `${f3(ev.meta.auc_split_acak)} acak, ${f3(ev.meta.auc_split_waktu)} waktu`, 'Split acak terlihat lebih bagus karena booking dari bulan yang sama ada di train dan test. Split waktu meniru pemakaian nyata.'],
  ].map(([a, b, c]) => `<div style="background:var(--tinta);color:#fff;padding:20px 22px;border-radius:16px"><div style="font-size:14px;color:#BDBDBD">${a}</div><div style="font-family:var(--display);font-weight:600;font-size:30px;line-height:1.1;margin:6px 0">${b}</div><div style="font-size:14px;color:#D6D6D6">${c}</div></div>`).join('');

  // ---------- error per segmen ----------
  const st = { model: 'ffnn', metrik: 'fn_rate', kolom: '' };
  const kolomList = [...new Set(ev.segments.map((s) => s.kolom))];
  $('seg-kolom').insertAdjacentHTML('beforeend', kolomList.map((k) => `<option>${k}</option>`).join(''));
  $('seg-model').innerHTML = K3.map((k) => `<button data-k="${k}" aria-pressed="${k === 'ffnn'}">${N[k]}</button>`).join('');
  const NAMA_M = { fn_rate: '% booking batal yang ditebak datang', fp_rate: '% booking datang yang ditebak batal', error_rate: '% semua tebakan yang salah' };
  function gambarSeg() {
    const semua = ev.segments.filter((s) => s.model === st.model);
    let rows = st.kolom ? semua.filter((s) => s.kolom === st.kolom) : [...semua].sort((a, b) => b[st.metrik] - a[st.metrik]).slice(0, 8).concat([...semua].sort((a, b) => a[st.metrik] - b[st.metrik]).slice(0, 3));
    rows = [...new Map(rows.map((r) => [r.kolom + r.nilai, r])).values()];
    if (st.kolom) rows.sort((a, b) => b[st.metrik] - a[st.metrik]);
    const [[tn, fp], [fn, tp]] = ev.confusion[st.model];
    const rata = { fn_rate: fn / (fn + tp), fp_rate: fp / (fp + tn), error_rate: (fn + fp) / (tn + fp + fn + tp) }[st.metrik];
    $('seg-sub').textContent = `${NAMA_M[st.metrik]}, per kelompok (min. 200 booking). Garis hitam = rata-rata semua booking (${Math.round(rata * 100)}%).`;
    $('seg').innerHTML = rows.map((r) => `<div class="seg" title="${SG.id(r.n)} booking, ${Math.round(r.batal_asli * 100)}% aslinya batal"><span>${st.kolom ? '' : r.kolom + ': '}<b style="font-weight:600">${r.nilai}</b> <span style="color:#5A716C">(${SG.id(r.n)})</span></span><div class="trek"><i data-w="${r[st.metrik] * 100}" style="background:${r[st.metrik] > rata ? '#D9573F' : '#2F6B5F'}"></i><b style="left:${rata * 100}%"></b></div><span style="text-align:right;font-weight:600;font-variant-numeric:tabular-nums">${Math.round(r[st.metrik] * 100)}%</span></div>`).join('');
    requestAnimationFrame(() => $('seg').querySelectorAll('i[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; }));
  }
  const saklar = (wadah, key, fn) => wadah.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; wadah.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); fn(b.dataset[key]); });
  saklar($('seg-model'), 'k', (v) => { st.model = v; gambarSeg(); });
  saklar($('seg-metrik'), 'm', (v) => { st.metrik = v; gambarSeg(); });
  $('seg-kolom').addEventListener('change', (e) => { st.kolom = e.target.value; gambarSeg(); });
  gambarSeg();
  const o = ev.overlap, totalSalahFfnn = ev.confusion.ffnn[0][1] + ev.confusion.ffnn[1][0];
  $('overlap').innerHTML = `<b>Ketiga model salah di booking yang sama.</b> ${SG.id(o.semua_salah)} booking membuat ketiganya salah, yaitu ${Math.round(o.semua_salah / totalSalahFfnn * 100)}% dari kesalahan FFNN. Yang sulit adalah datanya, bukan arsitekturnya.`;

  // ---------- kesalahan paling yakin ----------
  function gambarErr(j) {
    $('err').innerHTML = ev.top_errors.filter((e) => e.jenis === j).map((e) => `<div class="err-kartu muncul"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-family:var(--display);font-weight:600;font-size:30px">${Math.round(e.prob * 100)}%</b><span style="font-size:13px;color:var(--abu)">aslinya ${e.label ? 'batal' : 'datang'}</span></div>
      <div style="color:var(--abu)">${e.hotel}, ${e.negara}, lead time ${e.lead_time} hari, ${e.segmen}, ${e.deposit}</div>
      ${e.top_shap.map((s) => `<div style="display:flex;justify-content:space-between;gap:8px"><span>${s.label} = ${s.nilai}</span><span style="font-variant-numeric:tabular-nums;color:${s.shap >= 0 ? '#B4561D' : '#2266A0'}">${s.shap >= 0 ? '+' : '−'}${SG.id(Math.abs(s.shap) * 100, 1)}</span></div>`).join('')}</div>`).join('');
  }
  saklar($('err-jenis'), 'j', gambarErr);
  gambarErr('FP');

  // ---------- ambang biaya ----------
  function gambarBiaya() {
    const rasio = +$('rasio').value;
    $('rasio-n').textContent = SG.id(rasio, rasio % 1 ? 1 : 0);
    const seri = [], hasil = [];
    K3.forEach((k) => {
      const c = ev.threshold_counts[k], n = c[0][1] + c[0][2] + c[0][3] + c[0][4];
      const pts = c.map(([th, tp, fp, fn]) => [th, (rasio * fn + fp) / n]);
      const b = pts.reduce((a, x) => (x[1] < a[1] ? x : a));
      const cb = c.find((x) => x[0] === b[0]), c5 = pts.find((x) => Math.abs(x[0] - 0.5) < 1e-9);
      seri.push({ nama: N[k], c: W[k], pts, dot: b });
      hasil.push(`<div style="display:flex;gap:10px;align-items:baseline"><i style="width:12px;height:12px;border-radius:3px;background:${W[k]};flex:none"></i><span><b>${N[k]}</b>: ambang terbaik ${SG.id(b[0], 2)}, recall ${SG.id(cb[1] / (cb[1] + cb[3]), 2)}, precision ${SG.id(cb[1] / Math.max(1, cb[1] + cb[2]), 2)}; biaya ${c5[1] > 0 ? Math.round((1 - b[1] / c5[1]) * 100) : 0}% lebih rendah dari ambang 0,5</span></div>`);
    });
    $('biaya-hasil').innerHTML = hasil.join('');
    const ymax = Math.max(...seri.flatMap((s) => s.pts.map((p) => p[1])));
    garis($('g-biaya'), { seri, xlab: 'Ambang', ylab: 'Biaya per booking', xr: [0.05, 0.95], yr: [0, Math.ceil(ymax * 10) / 10], h: 280 });
  }
  $('rasio').addEventListener('input', gambarBiaya);
  gambarBiaya();

  // ---------- SHAP global ----------
  const g = ev.shap_global.slice(0, 10), mx = g[0].mean_abs;
  $('shapg').innerHTML = g.map((r) => `<div class="seg" style="grid-template-columns:minmax(0,1.4fr) minmax(0,2fr) 64px"><span>${r.label}</span><div class="trek"><i data-w="${r.mean_abs / mx * 100}" style="background:#f47230"></i></div><span style="text-align:right;font-variant-numeric:tabular-nums">${SG.id(r.mean_abs * 100, 1)}</span></div>`).join('');
  requestAnimationFrame(() => $('shapg').querySelectorAll('i[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; }));

  // ---------- kurva training ----------
  [['ffnn', 'g-tffnn', 'leg-ffnn'], ['tabnet', 'g-ttab', 'leg-tab']].forEach(([k, gid, lid]) => {
    const h = ev.training_curves[k];
    const tr = h.train_loss.map((v, i) => [i + 1, v]), va = h.val_loss.map((v, i) => [i + 1, v]);
    const all = [...h.train_loss, ...h.val_loss];
    $(lid).innerHTML = `<span><i style="background:${W[k]}"></i>${N[k]} train</span><span><i style="background:${W[k]};opacity:.45"></i>${N[k]} validasi</span>`;
    garis($(gid), { seri: [{ nama: 'train', c: W[k], pts: tr }, { nama: 'validasi', c: W[k] + '88', pts: va }], xlab: 'Epoch', ylab: 'Loss', xr: [1, tr.length], yr: [Math.floor(Math.min(...all) * 20) / 20, Math.ceil(Math.max(...all) * 20) / 20], h: 240, fmtX: (v) => SG.id(v, 0) });
  });
})();

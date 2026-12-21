/* Rak kunci model. */
(async function () {
  const GAYA = {
    xgb: { short: 'XGB', kamar: 'Kamar 101', bg: '#2E6FB8', ink: '#F3F5F1',
      desc: 'Kumpulan pohon keputusan yang dibangun bertahap; tiap pohon memperbaiki kesalahan pohon sebelumnya. Dipakai sebagai pembanding (baseline).',
      arsitektur: 'Input: 18 fitur numerik + one-hot 11 kolom kategori (118 kolom). Gradient boosting, early stopping pada data validasi.',
      param: 'Simpul pohon' },
    ffnn: { short: 'FFNN', kamar: 'Kamar 102', bg: '#C8A04A', ink: '#10302D',
      desc: 'Jaringan saraf maju. Tiap kolom kategori (negara, agen, segmen…) diubah menjadi vektor embedding, digabung dengan fitur numerik, lalu masuk lapisan neuron.',
      arsitektur: 'Embedding per kategori → Linear → BatchNorm → ReLU → Dropout (diulang) → 1 neuron sigmoid. Loss BCE, optimizer AdamW, early stopping.',
      param: 'Parameter' },
    tabnet: { short: 'TabNet', kamar: 'Kamar 103', bg: '#3A9C82', ink: '#F3F5F1',
      desc: 'Jaringan dengan attention bertahap: di tiap langkah keputusan, sebuah mask memilih fitur mana yang dilihat. Mask itu juga menjadi penjelasan bawaan.',
      arsitektur: 'Feature transformer + attentive transformer dengan sparsemax, beberapa decision step, Ghost BatchNorm. Kategori lewat embedding.',
      param: 'Parameter' },
  };
  const list = await SG.muatModel();
  let sel = Math.max(0, list.findIndex((m) => m.key === SG.model()));
  const wadah = document.getElementById('rak');
  wadah.innerHTML = list.map((m, i) => {
    const g = GAYA[m.key];
    return `<button class="kunci" role="radio" data-i="${i}" aria-label="${m.name}">
      <span class="atas"><span>${g.kamar}</span><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="3.2" aria-hidden="true"><path d="M5 19 19 5M8 5h11v11"/></svg></span>
      <span class="no"><span>${g.kamar.replace('Kamar ', '')}</span></span>
      <span class="nama">${g.short === 'XGB' ? 'XGBoost' : g.short}</span></button>`;
  }).join('');
  const kunci = [...wadah.children];

  function tampil(ayun) {
    const m = list[sel], g = GAYA[m.key];
    kunci.forEach((k, i) => {
      k.setAttribute('aria-pressed', String(i === sel));
      k.setAttribute('aria-checked', String(i === sel));
      k.tabIndex = i === sel ? 0 : -1;
    });
    if (ayun && !SG.reduce()) { const n = kunci[sel].querySelector('.no span'); n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; }
    document.getElementById('kartu').innerHTML = `
      <div><div style="font-weight:900;font-stretch:115%;font-size:30px;line-height:1.05">${m.name}</div><div style="font-size:15px;color:var(--abu);margin-top:8px">${g.desc}</div></div>
      <div><div class="lbl">ROC-AUC test</div><div class="nil" data-n="${m.roc_auc}">0</div></div>
      <div><div class="lbl">F1 kelas batal</div><div class="nil" data-n="${m.f1}">0</div></div>
      <div><div class="lbl">${g.param}</div><div class="nil">${SG.id(m.n_params)}</div></div>
      <div><div class="lbl">Ukuran file, waktu per booking</div><div class="nil" style="font-size:30px">${SG.id(m.size_kb)} KB, ${SG.id(m.infer_ms)} ms</div></div>`;
    document.querySelectorAll('#kartu [data-n]').forEach((el) => SG.hitung(el, +el.dataset.n, { ms: 700, fmt: (v) => SG.id(v, 3) }));
    document.getElementById('detail').innerHTML = `
      <div><b>Arsitektur</b>${g.arsitektur}</div>
      <div><b>Hasil di data test</b> Recall batal ${SG.id(m.recall, 3)}, precision ${SG.id(m.precision, 3)}, akurasi ${SG.id(m.accuracy * 100, 1)}%, Brier ${SG.id(m.brier, 3)}.</div>
      <div><b>Waktu prediksi terakhir di server ini</b> ${m.last_ms != null ? SG.id(m.last_ms, 1) + ' ms' : 'belum ada, coba di halaman Prediksi'}.</div>`;
    const a = document.getElementById('pakai');
    a.href = SG.url('/prediksi?model=' + m.key);
    a.textContent = `Pakai ${g.short} untuk prediksi`;
    SG.simpan('model', m.key);
    SG.perbaruiChip();
  }
  const ganti = (i) => { sel = (i + list.length) % list.length; tampil(true); };
  kunci.forEach((k, i) => k.addEventListener('click', () => { if (i === sel) SG.pergi(SG.url('/prediksi?model=' + list[sel].key)); else ganti(i); }));
  document.getElementById('kiri').onclick = () => ganti(sel - 1);
  document.getElementById('kanan').onclick = () => ganti(sel + 1);
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === 'ArrowLeft') { ganti(sel - 1); kunci[sel].focus(); }
    if (e.key === 'ArrowRight') { ganti(sel + 1); kunci[sel].focus(); }
    if (e.key === 'Enter' && !e.target.closest('a, button')) SG.pergi(SG.url('/prediksi?model=' + list[sel].key));
  });
  let x0 = null;
  const rak = document.getElementById('rak');
  rak.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  rak.addEventListener('pointerup', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 50) ganti(sel + (e.clientX < x0 ? 1 : -1)); x0 = null; });
  tampil(true);
})();

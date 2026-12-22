/* Pilih model: tiga cakram 3D (ala A24). Seret, panah kiri/kanan, atau tombol di bawah. Enter membuka prediksi. */
(async function () {
  const GAYA = {
    xgb: { nama: 'XGBoost', kamar: '101', warna: ['#4A4A4A', '#7F766F'], param: 'SIMPUL POHON',
      desc: 'Kumpulan pohon keputusan yang dibangun bertahap; tiap pohon memperbaiki kesalahan pohon sebelumnya. Dipakai sebagai pembanding (baseline).',
      arsitektur: 'Input 18 fitur numerik + one-hot 11 kolom kategori (118 kolom). Gradient boosting, early stopping pada data validasi.' },
    ffnn: { nama: 'FFNN', kamar: '102', warna: ['#B76545', '#EA9330'], param: 'PARAMETER',
      desc: 'Jaringan saraf maju. Tiap kolom kategori (negara, agen, segmen…) diubah menjadi vektor embedding, digabung dengan fitur numerik, lalu masuk lapisan neuron.',
      arsitektur: 'Embedding per kategori → Linear → BatchNorm → ReLU → Dropout (diulang) → 1 neuron sigmoid. Loss BCE, optimizer AdamW, early stopping.' },
    tabnet: { nama: 'TabNet', kamar: '103', warna: ['#2F4B63', '#5D84A3'], param: 'PARAMETER',
      desc: 'Jaringan dengan attention bertahap: di tiap langkah keputusan, sebuah mask memilih fitur mana yang dilihat. Mask itu juga menjadi penjelasan bawaan.',
      arsitektur: 'Feature transformer + attentive transformer dengan sparsemax, beberapa decision step, Ghost BatchNorm. Kategori lewat embedding.' },
    ensemble: { nama: 'Ensemble', kamar: '104', warna: ['#1A1A1A', '#4A4A4A'], param: 'PARAMETER TOTAL',
      desc: 'Gabungan ketiga model: peluang batal dari XGBoost, FFNN, dan TabNet dirata-rata. Kesalahan satu model sering ditutup model lain, jadi skornya paling stabil.',
      arsitektur: 'Rata-rata sederhana (soft voting) dari tiga peluang. Tanpa training tambahan; waktu prediksi = jumlah waktu ketiga model.' },
  };
  const list = await SG.muatModel();
  let sel = Math.max(0, list.findIndex((m) => m.key === SG.model()));
  const $ = (id) => document.getElementById(id);
  const pil = $('pil');
  pil.innerHTML = list.map((m, i) => `<button type="button" role="radio" data-i="${i}">${GAYA[m.key].nama}</button>`).join('');
  const tombol = [...pil.children];

  function tampil(putar = true) {
    const m = list[sel], g = GAYA[m.key];
    tombol.forEach((b, i) => { b.setAttribute('aria-checked', String(i === sel)); b.tabIndex = i === sel ? 0 : -1; });
    $('kamar').textContent = `Kamar ${g.kamar}`;
    $('nama').textContent = g.nama;
    $('desk').textContent = g.desc;
    $('arsi').textContent = g.arsitektur;
    $('spek').innerHTML = [
      ['ROC-AUC TEST', SG.id(m.roc_auc, 3)], ['F1 KELAS BATAL', SG.id(m.f1, 3)],
      ['RECALL / PRECISION', `${SG.id(m.recall, 3)} / ${SG.id(m.precision, 3)}`],
      ['AKURASI', SG.id(m.accuracy * 100, 1) + '%'], ['BRIER', SG.id(m.brier, 3)],
      [g.param, SG.id(m.n_params)], ['UKURAN, WAKTU', `${SG.id(m.size_kb)} KB, ${SG.id(m.infer_ms)} ms`],
    ].map(([a, b]) => `<div><dt><i></i>${a.toLowerCase()}</dt><dd>${b}</dd></div>`).join('');
    const a = $('pakai');
    a.href = SG.url('/prediksi?model=' + m.key);
    a.textContent = `Pakai ${g.nama}`;
    $('desk').textContent = `${m.name}. ${g.desc}`;
    SG.simpan('model', m.key);
    SG.perbaruiChip();
    if (putar && cakram[sel]) cakram[sel].userData.putar += Math.PI * 2;
  }
  const ganti = (i) => { sel = (i + list.length) % list.length; tampil(); };
  pil.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) ganti(+b.dataset.i); });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === 'ArrowLeft') { ganti(sel - 1); tombol[sel].focus(); }
    if (e.key === 'ArrowRight') { ganti(sel + 1); tombol[sel].focus(); }
    if (e.key === 'Enter' && !e.target.closest('a, button')) SG.pergi(SG.url('/prediksi?model=' + list[sel].key));
  });

  // ---------- cakram 3D ----------
  const cv = $('gl');
  const cakram = [];
  if (window.THREE) {
    const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    R.setPixelRatio(Math.min(devicePixelRatio, 2));
    R.setClearColor(0x000000, 0);
    const S = new THREE.Scene();
    const C = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    S.add(new THREE.AmbientLight('#fff', 1.2));
    const dl = new THREE.DirectionalLight('#fff', 2);
    dl.position.set(6, 10, 8);
    S.add(dl);
    const label = (key) => {
      const g = GAYA[key], k = document.createElement('canvas');
      k.width = k.height = 1024;
      const x = k.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 1024, 1024);
      gr.addColorStop(0, g.warna[0]); gr.addColorStop(1, g.warna[1]);
      x.fillStyle = gr; x.beginPath(); x.arc(512, 512, 512, 0, 7); x.fill();
      x.globalAlpha = 0.18; x.strokeStyle = '#fff'; x.lineWidth = 1;
      for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(512, 512, 180 + i * 5.5, 0, 7); x.stroke(); }
      x.globalAlpha = 1; x.fillStyle = '#fff'; x.textAlign = 'center';
      x.font = '180px "Caveat Brush", cursive'; x.fillText(g.nama.toUpperCase(), 512, 340);
      x.font = '500 44px "IBM Plex Mono", monospace'; x.fillText(`KAMAR ${g.kamar}  ·  STAYGUARD`, 512, 780);
      x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(512, 512, 92, 0, 7); x.fill();
      x.globalCompositeOperation = 'source-over'; x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 10;
      x.beginPath(); x.arc(512, 512, 170, 0, 7); x.stroke();
      const t = new THREE.CanvasTexture(k);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const rak = new THREE.Group();
    S.add(rak);
    list.forEach((m) => {
      const g = new THREE.Group();
      const muka = new THREE.Mesh(new THREE.CircleGeometry(3, 96), new THREE.MeshStandardMaterial({ map: label(m.key), transparent: true, roughness: 0.35, metalness: 0.25 }));
      const blk = new THREE.Mesh(new THREE.RingGeometry(0.27, 3, 96), new THREE.MeshStandardMaterial({ color: '#D9DEE4', roughness: 0.15, metalness: 0.9, side: THREE.BackSide }));
      const tepi = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.05, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#EEF1F4', metalness: 0.8, roughness: 0.2 }));
      tepi.rotation.x = Math.PI / 2;
      g.add(muka, blk, tepi);
      g.userData = { putar: 0, key: m.key };
      g.position.set(14 + cakram.length * 4, 0, -2);
      rak.add(g);
      cakram.push(g);
    });
    Promise.all([document.fonts.load('180px "Caveat Brush"'), document.fonts.load('60px "IBM Plex Mono"')]).catch(() => {}).then(() => cakram.forEach((g) => { g.children[0].material.map = label(g.userData.key); g.children[0].material.needsUpdate = true; }));

    const miring = { x: 0, y: 0 };
    let x0 = null;
    cv.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    addEventListener('pointerup', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) ganti(sel + (e.clientX < x0 ? 1 : -1)); x0 = null; });
    addEventListener('pointermove', (e) => { miring.x = e.clientX / innerWidth - 0.5; miring.y = e.clientY / innerHeight - 0.5; });
    const panel = $('panel-rak');
    const ukuran = () => { R.setSize(panel.clientWidth, panel.clientHeight, false); C.aspect = panel.clientWidth / panel.clientHeight; C.updateProjectionMatrix(); };
    new ResizeObserver(ukuran).observe(panel);
    ukuran();
    const diam = SG.reduce();
    let tampak = true;
    document.addEventListener('visibilitychange', () => { tampak = !document.hidden; if (tampak) requestAnimationFrame(frame); });
    function frame(now) {
      if (!tampak) return;
      const sempit = C.aspect < 0.85;
      C.position.set(miring.x * 1.2, -miring.y * 1.2, sempit ? 15 : 12.5);
      C.lookAt(0, 0, 0);
      rak.position.set(0, -0.2, 0);
      cakram.forEach((g, i) => {
        const d = i - sel;
        const x = d * (sempit ? 5.4 : 6.6), z = -Math.abs(d) * 3.2;
        g.position.x += (x - g.position.x) * (diam ? 1 : 0.07);
        g.position.z += (z - g.position.z) * (diam ? 1 : 0.07);
        g.position.y = diam ? 0 : Math.sin(now / 1200 + i) * 0.12;
        g.userData.putar *= diam ? 0 : 0.94;
        g.rotation.y = -d * 0.55 + miring.x * 0.5 + g.userData.putar;
        g.rotation.x = -0.18 + miring.y * 0.4;
        const s = d === 0 ? 1 : 0.78;
        g.scale.setScalar(g.scale.x + (s - g.scale.x) * 0.1);
      });
      R.render(S, C);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  tampil(false);
})();

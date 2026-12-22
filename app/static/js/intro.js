/* Lobi: sketsa gedung 3D, strip kartu kunci yang bisa digeser, papan pengumuman hasil evaluasi. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const [data, ev] = await Promise.all([SG.json('/api/fasad'), SG.json('/api/evaluation').catch(() => null)]);
  const kamar = data.kamar;
  const tingkat = (p) => (p > 60 ? 2 : p >= 30 ? 1 : 0);
  const NAMA = ['rendah', 'sedang', 'tinggi'];
  const WARNA = ['#BBD75E', '#EA9330', '#B76545'];
  const diam = SG.reduce();
  const K = 14, L = Math.ceil(kamar.length / K);
  const noKamar = (i) => `${L - Math.floor(i / K)}${String((i % K) + 1).padStart(2, '0')}`;

  // ---------- daftar angka & bahan ----------
  const batalAsli = kamar.filter((k) => k.batal).length;
  $('daftar').innerHTML = [
    [data.tinggi, 'risiko tinggi', WARNA[2]], [data.sedang, 'risiko sedang', WARNA[1]],
    [data.rendah, 'risiko rendah', WARNA[0]], [batalAsli, 'aslinya batal', '#000'],
  ].map(([n, t, c]) => `<div><i style="background:${c}"></i><b>${n}</b>${t}</div>`).join('');
  const IKON = {
    negara: '<circle cx="13" cy="13" r="10"/><path d="M3 13h20M13 3c4 4 4 16 0 20M13 3c-4 4-4 16 0 20"/>',
    agen: '<circle cx="13" cy="8" r="4"/><path d="M5 23c0-5 4-8 8-8s8 3 8 8"/>',
    lead: '<rect x="3" y="5" width="20" height="18"/><path d="M3 10h20M8 3v4M18 3v4"/>',
    deposit: '<rect x="3" y="7" width="20" height="13"/><path d="M3 11h20M7 16h5"/>',
    segmen: '<path d="M4 22V12M11 22V6M18 22v-8M2 22h22"/>',
    minta: '<path d="M13 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>',
    harga: '<path d="M17 7c-1-2-3-3-5-3-3 0-5 2-5 4 0 6 11 3 11 9 0 2-2 4-6 4-2 0-4-1-5-3M12 2v22"/>',
    riwayat: '<circle cx="13" cy="13" r="10"/><path d="M13 7v6l4 3"/>',
    kamar: '<path d="M3 20v-8h20v8M3 16h20M6 12V8h6v4"/>',
    musim: '<circle cx="13" cy="13" r="4"/><path d="M13 2v3M13 21v3M2 13h3M21 13h3M5 5l2 2M19 19l2 2M5 21l2-2M19 7l2-2"/>',
  };
  $('bahan').innerHTML = [['negara', 'Negara'], ['agen', 'Agen'], ['lead', 'Lead time'], ['deposit', 'Deposit'], ['segmen', 'Segmen'],
    ['minta', 'Permintaan'], ['harga', 'Harga'], ['riwayat', 'Riwayat batal'], ['kamar', 'Tipe kamar'], ['musim', 'Musim']]
    .map(([k, t]) => `<div><svg viewBox="0 0 26 26" class="coretan" style="color:#000" aria-hidden="true">${IKON[k]}</svg>${t}</div>`).join('');

  // ---------- strip kartu kunci ----------
  const pilihan = [...kamar.map((k, i) => ({ ...k, i }))].sort((a, b) => (a.i * 37) % 168 - (b.i * 37) % 168).slice(0, 24);
  const rel = $('rel'), strip = $('strip'), lbl = $('label-tamu');
  const BG = ['#A9C25A', '#E3A14D', '#B76545'];
  rel.innerHTML = pilihan.map((k, j) => {
    const lv = tingkat(k.p);
    return `<a class="kunci" href="/prediksi" data-j="${j}" style="--r:${((j % 5) - 2) * 2.2}deg;--d:${Math.min(j, 8) * 0.06}s" aria-label="Kamar ${noKamar(k.i)}, ${k.hotel}, tamu dari ${k.negara}, peluang batal ${k.p} persen">
      <div class="no">Kamar ${noKamar(k.i)}</div>
      <div class="negara">${k.negara}</div>
      <div class="rinci">${k.hotel}<br>${k.malam} malam · pesan ${k.lead} hari sebelumnya</div>
      <div class="pita" style="background:${WARNA[lv]};color:${lv === 2 ? '#fff' : '#000'}"><b>${k.p}%</b><small>peluang batal</small></div>
    </a>`;
  }).join('');
  const sorot = (j) => {
    if (j == null) { strip.style.backgroundColor = ''; lbl.classList.remove('ada'); return; }
    const k = pilihan[j], lv = tingkat(k.p);
    strip.style.backgroundColor = BG[lv];
    lbl.textContent = `${k.hotel}, tamu ${k.negara}, segmen ${k.segmen}: risiko ${NAMA[lv]}. Aslinya ${k.batal ? 'batal' : 'datang'}.`;
    lbl.classList.add('ada');
  };
  rel.addEventListener('pointerover', (e) => { const c = e.target.closest('.kunci'); if (c) sorot(+c.dataset.j); });
  rel.addEventListener('pointerleave', () => sorot(null));
  rel.addEventListener('focusin', (e) => { const c = e.target.closest('.kunci'); if (c) sorot(+c.dataset.j); });
  rel.addEventListener('focusout', () => sorot(null));
  // seret dengan mouse; jari dan trackpad memakai gulir bawaan
  let tarik = null;
  rel.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; tarik = { x: e.clientX, s: rel.scrollLeft, gerak: false }; });
  addEventListener('pointermove', (e) => {
    if (!tarik) return;
    const dx = e.clientX - tarik.x;
    if (Math.abs(dx) > 5) { tarik.gerak = true; rel.classList.add('seret'); }
    rel.scrollLeft = tarik.s - dx;
  });
  addEventListener('pointerup', () => { if (tarik && tarik.gerak) setTimeout(() => rel.classList.remove('seret'), 0); tarik = null; });
  rel.addEventListener('click', (e) => { if (rel.classList.contains('seret')) e.preventDefault(); }, true);
  rel.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && rel.scrollWidth > rel.clientWidth) { const ujung = (e.deltaY < 0 && rel.scrollLeft <= 0) || (e.deltaY > 0 && rel.scrollLeft + rel.clientWidth >= rel.scrollWidth - 2); if (!ujung) { e.preventDefault(); rel.scrollLeft += e.deltaY; } } }, { passive: false });
  const langkah = () => Math.max(236, rel.clientWidth * 0.7);
  $('kiri').addEventListener('click', () => rel.scrollBy({ left: -langkah(), behavior: diam ? 'auto' : 'smooth' }));
  $('kanan').addEventListener('click', () => rel.scrollBy({ left: langkah(), behavior: diam ? 'auto' : 'smooth' }));
  rel.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); rel.scrollBy({ left: 236, behavior: diam ? 'auto' : 'smooth' }); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); rel.scrollBy({ left: -236, behavior: diam ? 'auto' : 'smooth' }); }
  });

  // ---------- papan pengumuman ----------
  if (ev) {
    const pd = ev.pendapatan, f = pd && pd.model.ffnn.ambang_hemat;
    const seg = ev.segments.filter((s) => s.model === 'ffnn').sort((a, b) => b.fn_rate - a.fn_rate)[0];
    const salah = ev.confusion.ffnn[0][1] + ev.confusion.ffnn[1][0];
    const P = [
      ['#B76545', '#fff', SG.id(ev.overview.Ensemble.roc_auc, 3), 'ROC-AUC ensemble', 'Skor tertinggi, gabungan tiga model', '/evaluasi#bab-1', '-4deg', '20px'],
      ['#EA9330', '#000', pd ? Math.round(f.tertangkap / pd.total_batal * 100) + '%' : '–', 'Pendapatan terselamatkan', 'Nilai booking batal yang tertangkap lebih awal', '/evaluasi#bab-4', '2deg', '0px'],
      ['#BBD75E', '#000', Math.round(ev.overlap.semua_salah / salah * 100) + '%', 'Kesalahan yang sama', 'Ketiga model salah di booking yang sama', '/evaluasi#bab-2', '-1.5deg', '34px'],
      ['#5D84A3', '#fff', Math.round(seg.fn_rate * 100) + '%', `${seg.nilai} terlewat`, 'Kelompok yang paling sering meleset', '/evaluasi#bab-2', '3.5deg', '8px'],
    ];
    $('papan').insertAdjacentHTML('beforeend', P.map(([bg, c, n, j, k, href, r, t]) => `<a class="poster" href="${href}" style="background:${bg};color:${c};--r:${r};--t:${t}"><b>${n}</b><span>${j}</span><small>${k}</small></a>`).join(''));
  }

  // ---------- sketsa gedung 3D ----------
  const cv = $('gl'), panel = $('panel-gedung'), tip = $('tip');
  if (!window.THREE) return;
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.setClearColor(0x000000, 0);
  const S = new THREE.Scene();
  const C = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const W = 7, D = 3.2, H = 0.62, lebar = W / K;
  const hotel = new THREE.Group();
  S.add(hotel);
  const garis = new THREE.LineBasicMaterial({ color: '#000000' });
  for (let f = 0; f <= L; f++) {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, 0.02, D)), garis);
    e.position.y = f * H - (L * H) / 2;
    hotel.add(e);
  }
  [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]].forEach(([x, z]) => {
    hotel.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, -(L * H) / 2 - 1.2, z), new THREE.Vector3(x, (L * H) / 2 + 0.5, z)]), garis));
  });
  {
    const atap = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 0.6, 0.5, D + 0.6)), garis);
    atap.position.y = (L * H) / 2 + 0.25;
    hotel.add(atap);
    const lobi = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 1.2, 1.2, D + 1.2)), garis);
    lobi.position.y = -(L * H) / 2 - 0.6;
    hotel.add(lobi);
    const pintu = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.9, 0.9, 1, 20, 1, false, 0, Math.PI)), garis);
    pintu.rotation.set(0, Math.PI / 2, Math.PI / 2);
    pintu.position.set(0, -(L * H) / 2 - 0.9, D / 2 + 0.6);
    hotel.add(pintu);
  }
  const geo = new THREE.PlaneGeometry(lebar * 0.64, H * 0.62);
  const jendela = kamar.map((k, i) => {
    const r = Math.floor(i / K), c = i % K, lvl = tingkat(k.p);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: WARNA[lvl], transparent: true, opacity: 1, side: THREE.DoubleSide }));
    const tgt = new THREE.Vector3(-W / 2 + lebar * (c + 0.5), (L * H) / 2 - H * (r + 0.5), D / 2 + 0.01);
    const awal = new THREE.Vector3((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 20);
    m.position.copy(diam ? tgt : awal);
    m.userData = { k, lvl, no: noKamar(i), tgt, awal, tunda: (L - 1 - r) * 0.08 + c * 0.012 + Math.random() * 0.25 };
    hotel.add(m);
    return m;
  });

  let saring = 'semua';
  $('filter').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    saring = b.dataset.f;
    $('filter').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  });

  let putar = 0, seret = null, mulai = null;
  const mouse = new THREE.Vector2(-9, -9), ray = new THREE.Raycaster();
  cv.addEventListener('pointerdown', (e) => { seret = { x: e.clientX, v: putar }; });
  addEventListener('pointerup', () => { seret = null; });
  cv.addEventListener('pointerleave', () => tip.classList.remove('ada'));
  cv.addEventListener('pointermove', (e) => {
    if (seret) putar = seret.v + (e.clientX - seret.x) * 0.008;
    const r = cv.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, C);
    const h = ray.intersectObjects(jendela)[0];
    if (!h) { tip.classList.remove('ada'); return; }
    const u = h.object.userData;
    tip.innerHTML = `<b>Kamar ${u.no}</b><br>${u.k.hotel}, tamu dari ${u.k.negara}<br>Peluang batal <b>${u.k.p}%</b> (${NAMA[u.lvl]})<br>Aslinya ${u.k.batal ? 'batal' : 'datang'}`;
    tip.style.left = Math.min(e.clientX + 14, innerWidth - 250) + 'px';
    tip.style.top = e.clientY + 14 + 'px';
    tip.classList.add('ada');
  });
  const ukuran = () => { const w = panel.clientWidth, h = panel.clientHeight; R.setSize(w, h, false); C.aspect = w / h; C.updateProjectionMatrix(); };
  new ResizeObserver(ukuran).observe(panel);
  ukuran();
  const ease = (t) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
  let tampak = false;
  new IntersectionObserver((es) => { const v = es[0].isIntersecting; if (v && !tampak) { tampak = true; if (mulai === null) mulai = performance.now(); requestAnimationFrame(frame); } else if (!v) tampak = false; }).observe(panel);
  function frame(now) {
    if (!tampak) return;
    const t = (now - mulai) / 1000;
    C.position.set(0, 1.2, C.aspect < 0.9 ? 25 : 20);
    C.lookAt(0, -0.3, 0);
    if (!seret && !diam) putar += 0.0022;
    hotel.rotation.y = putar - 0.45;
    jendela.forEach((w) => {
      const k = diam ? 1 : ease((t - 0.2 - w.userData.tunda) / 1.3);
      w.position.lerpVectors(w.userData.awal, w.userData.tgt, k);
      const target = saring === 'semua' || +saring === w.userData.lvl ? 1 : 0.12;
      w.material.opacity += (target - w.material.opacity) * (diam ? 1 : 0.15);
    });
    R.render(S, C);
    requestAnimationFrame(frame);
  }
})();

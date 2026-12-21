/* Lobi: gedung hotel wireframe 3D di tengah jaring segitiga. 168 jendela = 168 booking test asli. */
(async function () {
  const cv = document.getElementById('gl');
  const tip = document.getElementById('tip');
  const data = await SG.json('/api/fasad');
  const kamar = data.kamar;
  const NAMA = ['rendah', 'sedang', 'tinggi'];
  const tingkat = (p) => (p > 60 ? 2 : p >= 30 ? 1 : 0);

  [['n-tinggi', data.tinggi], ['n-sedang', data.sedang], ['n-rendah', data.rendah]].forEach(([id, n], i) => {
    const el = document.getElementById(id);
    if (SG.reduce()) el.textContent = n; else setTimeout(() => SG.hitung(el, n, { ms: 1000 }), 1400 + i * 150);
  });
  document.getElementById('d-total').textContent = kamar.length;
  if (!window.THREE) return;

  const diam = SG.reduce();
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.setClearColor(0x000000, 0);
  const S = new THREE.Scene();
  S.fog = new THREE.Fog('#0B0F14', 20, 48);
  const C = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  C.position.set(0, 2, 22);

  // jaring segitiga di sekeliling (ala Igloo)
  const net = new THREE.Group();
  S.add(net);
  {
    const acak = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const pts = [];
    for (let i = 0; i < 140; i++) {
      const t = acak() * Math.PI * 2, u = Math.acos(2 * acak() - 1), r = 12 + acak() * 9;
      pts.push(new THREE.Vector3(r * Math.sin(u) * Math.cos(t), r * Math.cos(u) * 0.7, r * Math.sin(u) * Math.sin(t)));
    }
    const seg = [];
    pts.forEach((a, i) => {
      pts.map((b, j) => [j, a.distanceTo(b)]).filter((x) => x[0] !== i).sort((x, y) => x[1] - y[1]).slice(0, 3)
        .forEach(([j]) => seg.push(a.x, a.y, a.z, pts[j].x, pts[j].y, pts[j].z));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    net.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9FB4CC', transparent: true, opacity: 0.4 })));
    net.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(pts), new THREE.PointsMaterial({ color: '#C9F24D', size: 0.12 })));
  }

  // gedung
  const K = 14, L = Math.ceil(kamar.length / K), W = 7, D = 3.2, H = 0.62, lebar = W / K;
  const hotel = new THREE.Group();
  S.add(hotel);
  const garis = new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9 });
  for (let f = 0; f <= L; f++) {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, 0.02, D)), garis);
    e.position.y = f * H - (L * H) / 2;
    hotel.add(e);
  }
  [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]].forEach(([x, z]) => {
    hotel.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, -(L * H) / 2 - 1.2, z), new THREE.Vector3(x, (L * H) / 2 + 0.4, z)]), garis));
  });
  {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 1.2, 1.2, D + 1.2)), garis);
    e.position.y = -(L * H) / 2 - 0.6;
    hotel.add(e);
    const k = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.9, 0.9, 1, 24, 1, false, 0, Math.PI)), garis);
    k.rotation.set(0, Math.PI / 2, Math.PI / 2);
    k.position.set(0, -(L * H) / 2 - 0.9, D / 2 + 0.6);
    hotel.add(k);
  }
  const WARNA = ['#DDE8F5', '#FFC24B', '#FF5D5D'];
  const geo = new THREE.PlaneGeometry(lebar * 0.62, H * 0.6);
  const jendela = kamar.map((k, i) => {
    const r = Math.floor(i / K), c = i % K, lvl = tingkat(k.p);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: WARNA[lvl], transparent: true, opacity: lvl === 2 ? 1 : 0.92, side: THREE.DoubleSide }));
    const tgt = new THREE.Vector3(-W / 2 + lebar * (c + 0.5), (L * H) / 2 - H * (r + 0.5), D / 2 + 0.01);
    const awal = new THREE.Vector3((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 30);
    m.position.copy(diam ? tgt : awal);
    const no = `${L - r}${String(c + 1).padStart(2, '0')}`;
    m.userData = { k, lvl, no, tgt, awal, tunda: (L - 1 - r) * 0.09 + c * 0.015 + Math.random() * 0.3 };
    hotel.add(m);
    return m;
  });
  for (let r = 0; r < L; r++) for (let c = 0; c < 6; c++) [-1, 1].forEach((s) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry((D / 6) * 0.6, H * 0.6), new THREE.MeshBasicMaterial({ color: '#9FB4CC', transparent: true, opacity: 0.22, side: THREE.DoubleSide }));
    m.rotation.y = Math.PI / 2;
    m.position.set((s * W) / 2, (L * H) / 2 - H * (r + 0.5), -D / 2 + (D / 6) * (c + 0.5));
    hotel.add(m);
  });

  // interaksi
  let putar = 0, seret = null;
  const miring = { x: 0, y: 0 }, mouse = new THREE.Vector2(-9, -9), ray = new THREE.Raycaster();
  cv.addEventListener('pointerdown', (e) => { seret = { x: e.clientX, v: putar }; });
  addEventListener('pointerup', () => { seret = null; });
  addEventListener('pointermove', (e) => {
    miring.x = e.clientX / innerWidth - 0.5;
    miring.y = e.clientY / innerHeight - 0.5;
    if (seret) putar = seret.v + (e.clientX - seret.x) * 0.008;
    mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (e.target !== cv) { tip.classList.remove('ada'); return; }
    ray.setFromCamera(mouse, C);
    const h = ray.intersectObjects(jendela)[0];
    if (!h) { tip.classList.remove('ada'); return; }
    const u = h.object.userData;
    tip.innerHTML = `<b>Kamar ${u.no}</b><br>${u.k.hotel}, tamu dari ${u.k.negara}<br>Peluang batal <b>${u.k.p}%</b> (${NAMA[u.lvl]})<br>Aslinya: ${u.k.batal ? 'batal' : 'datang'}`;
    tip.style.left = Math.min(e.clientX + 14, innerWidth - 250) + 'px';
    tip.style.top = e.clientY + 14 + 'px';
    tip.classList.add('ada');
  });

  const ukuran = () => { R.setSize(innerWidth, innerHeight, false); C.aspect = innerWidth / innerHeight; C.updateProjectionMatrix(); };
  addEventListener('resize', ukuran);
  ukuran();
  const ease = (t) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
  const nEl = document.getElementById('d-n');
  const t0 = performance.now();
  let tampak = true;
  document.addEventListener('visibilitychange', () => { tampak = !document.hidden; if (tampak) requestAnimationFrame(frame); });

  function frame(now) {
    if (!tampak) return;
    const t = (now - t0) / 1000, sempit = innerWidth < 900;
    const separuh = Math.tan((C.fov * Math.PI) / 360) * 22 * C.aspect;
    C.position.set(miring.x * 3, 2 - miring.y * 2, sempit ? 30 : 22);
    C.lookAt(0, 0.5, 0);
    hotel.position.x += ((sempit ? 0 : separuh * 0.44) - hotel.position.x) * 0.06;
    hotel.position.y += ((sempit ? 6.2 : 0.6) - hotel.position.y) * 0.06;
    hotel.scale.setScalar(sempit ? 0.74 : 1);
    if (!seret && !diam) putar += 0.0016;
    hotel.rotation.y = putar - 0.35;
    let n = 0;
    jendela.forEach((w) => {
      const k = diam ? 1 : ease((t - 0.4 - w.userData.tunda) / 1.4);
      w.position.lerpVectors(w.userData.awal, w.userData.tgt, k);
      if (k >= 1) n++;
      if (w.userData.lvl === 2 && !diam) w.material.opacity = 0.75 + 0.25 * Math.sin(now / 400 + w.userData.tgt.x);
    });
    nEl.textContent = n;
    if (!diam) { net.rotation.y += 0.0006; net.rotation.x = Math.sin(now / 9000) * 0.1; }
    R.render(S, C);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

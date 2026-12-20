/* Intro: fasad hotel, 168 jendela = 168 booking test asli. */
(async function () {
  const grid = document.getElementById('grid');
  const tip = document.getElementById('tip');
  const data = await SG.json('/api/fasad');
  const WARNA = ['#F2CF7A', '#E89A3C', '#EF5F4C'];
  const NAMA = ['rendah', 'sedang', 'tinggi'];
  const baris = Math.ceil(data.kamar.length / 14);
  const frag = document.createDocumentFragment();
  data.kamar.forEach((k, i) => {
    const r = Math.floor(i / 14), c = i % 14;
    const lvl = k.p < 30 ? 0 : k.p <= 60 ? 1 : 2;
    const no = `${baris - r}${String(c + 1).padStart(2, '0')}`;
    const b = document.createElement('button');
    b.className = 'jendela' + (lvl === 2 ? ' hi' : '');
    b.style.animationDelay = ((baris - 1 - r) * 0.09 + c * 0.012).toFixed(2) + 's';
    b.setAttribute('aria-label', `Kamar ${no}: ${k.hotel}, tamu dari ${k.negara}, peluang batal ${k.p} persen`);
    b.dataset.info = `<b>Kamar ${no}</b><br>${k.hotel}, tamu dari ${k.negara}<br>Peluang batal <b>${k.p}%</b> (${NAMA[lvl]})<br>Aslinya: ${k.batal ? 'batal' : 'datang'}`;
    const i2 = document.createElement('i');
    i2.style.background = WARNA[lvl];
    i2.style.animationDelay = (1.9 + (r + 0.5) / baris * 2.34).toFixed(2) + 's';
    b.appendChild(i2);
    frag.appendChild(b);
  });
  grid.appendChild(frag);
  const sinar = document.createElement('div');
  sinar.className = 'sinar';
  grid.appendChild(sinar);
  grid.style.setProperty('--tinggi-gedung', grid.offsetHeight + 'px');

  const leg = document.querySelectorAll('#legenda span');
  [data.rendah, data.sedang, data.tinggi].forEach((n, i) => leg[i].append(` (${n})`));
  document.getElementById('hitung-ket').textContent = `dari ${data.kamar.length} kamar berisiko tinggi kosong`;
  const el = document.getElementById('hitung');
  if (SG.reduce()) el.textContent = data.tinggi;
  else setTimeout(() => SG.hitung(el, data.tinggi, { ms: 1100 }), 4400);

  const tunjuk = (b, x, y) => {
    tip.innerHTML = b.dataset.info;
    tip.style.left = Math.min(x + 14, innerWidth - 250) + 'px';
    tip.style.top = (y + 14) + 'px';
    tip.classList.add('ada');
  };
  grid.addEventListener('pointermove', (e) => { const b = e.target.closest('.jendela'); if (b) tunjuk(b, e.clientX, e.clientY); else tip.classList.remove('ada'); });
  grid.addEventListener('pointerleave', () => tip.classList.remove('ada'));
  grid.addEventListener('focusin', (e) => { const b = e.target.closest('.jendela'); if (b) { const r = b.getBoundingClientRect(); tunjuk(b, r.right, r.bottom); } });
  grid.addEventListener('focusout', () => tip.classList.remove('ada'));
})();

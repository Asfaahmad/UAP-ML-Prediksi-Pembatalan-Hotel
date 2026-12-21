/* Jembatan komponen Streamlit: dipakai hanya di versi online (Streamlit Cloud).
   Panggilan API dikirim ke Python lewat setComponentValue, jawabannya datang lewat args "resp". */
(function () {
  // iframe komponen Streamlit memakai scrolling="no": body yang dijadikan wadah scroll
  document.documentElement.classList.add('sg-bridge');
  const tunggu = new Map();
  let seq = Date.now();
  const kirim = (type, data) => window.parent.postMessage(Object.assign({ isStreamlitMessage: true, type }, data), '*');
  function tinggi() {
    let h = 900;
    try { h = window.parent.innerHeight || h; } catch (e) { h = (window.screen.availHeight || 1000) - 120; }
    kirim('streamlit:setFrameHeight', { height: h });
  }
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.type !== 'streamlit:render') return;
    const resp = (d.args && d.args.resp) || {};
    Object.entries(resp).forEach(([id, r]) => {
      const f = tunggu.get(id);
      if (f) { tunggu.delete(id); f(r); }
    });
  });
  // Komponen hanya menyimpan nilai terakhir, jadi permintaan dikirim satu per satu (antre).
  let antre = Promise.resolve();
  window.SGBridge = {
    call(url, body) {
      const jalan = antre.then(() => satu(url, body));
      antre = jalan.catch(() => {});
      return jalan;
    },
  };
  function satu(url, body) {
      const id = 'r' + (++seq);
      return new Promise((res) => {
        tunggu.set(id, res);
        kirim('streamlit:setComponentValue', { value: { id, url, body }, dataType: 'json' });
        setTimeout(() => { if (tunggu.has(id)) { tunggu.delete(id); res([504, { error: 'Server terlalu lama menjawab' }]); } }, 30000);
      });
  }
  kirim('streamlit:componentReady', { apiVersion: 1 });
  tinggi();
  window.addEventListener('resize', tinggi);
  try { window.parent.addEventListener('resize', tinggi); } catch (e) { /* lintas origin */ }
})();

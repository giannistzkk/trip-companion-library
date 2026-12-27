/* Trip Companion — the camera inside the app (photos, documents, receipts, QR codes), in the app's own look.
   TCCam.open({mode: 'photo' | 'doc' | 'qr', multi, onCode}) → [File] (empty when closed), or null when the phone gives no camera:
   TCFiles.pick() then falls back to the phone's own camera app.
   doc: a frame, more pages one after the other, black-and-white for text. qr: reads live, no photo needed. */
(() => {
  const tr = window.I18N ? I18N.t : s => s;
  let st = null; // {el, video, stream, res, files, …} while open
  const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = {
    x: 'M6 6l12 12M18 6L6 18',
    flash: 'M13 3L6 13h5l-1 8 8-11h-5z',
    flip: 'M4 8h12l-3-3M20 16H8l3 3',
    pics: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4'
  };
  const can = () => !!navigator.mediaDevices?.getUserMedia && !!window.isSecureContext;
  function stop() {
    st?.stream?.getTracks().forEach(t => t.stop());
    if (st) st.stream = null;
  }
  function close(files) {
    const s = st;
    if (!s) return;
    stop();
    clearTimeout(s.loop);
    st = null;
    s.el.classList.add('off');
    setTimeout(() => s.el.remove(), 180);
    document.body.classList.remove('noscroll');
    s.res(files);
  }
  async function start() {
    const s = st;
    stop();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: {ideal: s.face},
        width: {ideal: s.mode === 'qr' ? 1280 : 2560},
        height: {ideal: s.mode === 'qr' ? 960 : 1920}
      }
    });
    if (st !== s) return stream.getTracks().forEach(t => t.stop());
    s.stream = stream;
    s.video.srcObject = stream;
    s.el.classList.toggle('mirror', s.face === 'user');
    await s.video.play().catch(() => {});
    const cap = stream.getVideoTracks()[0]?.getCapabilities?.() || {};
    s.el.querySelector('[data-cam=torch]').hidden = !cap.torch;
    s.el.classList.add('ready');
  }
  function msg(t) {
    const m = st?.el.querySelector('.cmsg');
    if (m) m.textContent = t;
  }
  function shot() {
    const v = st.video;
    if (!v.videoWidth) return;
    const c = document.createElement('canvas'),
      box = v.getBoundingClientRect();
    // what the screen shows is what is kept (the video fills the frame, its edges are cut)
    const k = Math.max(box.width / v.videoWidth, box.height / v.videoHeight),
      w = Math.min(v.videoWidth, box.width / k),
      h = Math.min(v.videoHeight, box.height / k);
    c.width = Math.round(w);
    c.height = Math.round(h);
    c.getContext('2d').drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, c.width, c.height);
    st.shot = c;
    st.bw = false;
    st.el.classList.add('flash');
    setTimeout(() => st?.el.classList.remove('flash'), 140);
    review();
  }
  // text on paper: grey, with the paper pushed to white and the ink to black
  function paper(src) {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const D = g.getImageData(0, 0, c.width, c.height),
      p = D.data,
      H = new Uint32Array(256);
    for (let i = 0; i < p.length; i += 4) H[((p[i] * 3 + p[i + 1] * 6 + p[i + 2]) / 10) | 0]++;
    const at = q => {
      let s = 0;
      const lim = (p.length / 4) * q;
      for (let i = 0; i < 256; i++) if ((s += H[i]) >= lim) return i;
      return 255;
    };
    const lo = at(0.03),
      hi = Math.max(lo + 30, at(0.6));
    for (let i = 0; i < p.length; i += 4) {
      const y = (p[i] * 3 + p[i + 1] * 6 + p[i + 2]) / 10,
        v = Math.max(0, Math.min(255, ((y - lo) / (hi - lo)) * 255));
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    g.putImageData(D, 0, 0);
    return c;
  }
  function review() {
    const s = st,
      r = s.el.querySelector('.crev');
    s.el.classList.add('rev');
    const pic = s.bw ? paper(s.shot) : s.shot;
    s.out = pic;
    r.innerHTML = `<div class="cpic"></div><div class="cbtns">${s.mode === 'doc' ? `<button type="button" class="btn" data-cam="bw" aria-pressed="${s.bw}">${tr('Ασπρόμαυρο')}</button>` : ''}<button type="button" class="btn" data-cam="again">${tr('Ξανά')}</button>${s.multi ? `<button type="button" class="btn" data-cam="more">${tr('Κι άλλη')}</button>` : ''}<button type="button" class="btn pri" data-cam="keep">${tr('Κράτα τη')}${s.files.length ? ` (${s.files.length + 1})` : ''}</button></div>`;
    pic.className = 'cimg';
    r.firstChild.appendChild(pic);
  }
  const file = c =>
    new Promise(res =>
      c.toBlob(
        b =>
          res(
            new File([b], `photo-${TCClock.realDate().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jpg`, {
              type: 'image/jpeg',
              lastModified: TCClock.real()
            })
          ),
        'image/jpeg',
        0.9
      )
    );
  async function keep(more) {
    const s = st;
    s.files.push(await file(s.out));
    if (st !== s) return;
    if (!more) return close(s.files);
    s.el.classList.remove('rev');
    msg(`${s.files.length} ${trn(s.files.length, tr('έτοιμη · συνέχισε με την επόμενη'), tr('έτοιμες · συνέχισε με την επόμενη'))}`);
  }
  // ---------- QR: a frame about 8 times a second
  async function read() {
    const s = st;
    if (!s || s.mode !== 'qr') return;
    const v = s.video;
    if (s.stream && v.videoWidth && !s.busy) {
      s.busy = true;
      try {
        const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)),
          c = (s.can = s.can || document.createElement('canvas'));
        c.width = Math.round(v.videoWidth * k);
        c.height = Math.round(v.videoHeight * k);
        const g = c.getContext('2d', {willReadFrequently: true});
        g.drawImage(v, 0, 0, c.width, c.height);
        const d = g.getImageData(0, 0, c.width, c.height),
          code = window.jsQR?.(d.data, c.width, c.height, {inversionAttempts: 'dontInvert'});
        if (code?.data && code.data !== s.lastCode) {
          s.lastCode = code.data;
          navigator.vibrate?.(40);
          const r = await s.onCode(code.data);
          if (st !== s) return;
          if (r?.done) return close([]);
          if (r?.text) msg(r.text);
        }
      } catch (e) {
        msg(e.message || String(e));
      }
      s.busy = false;
    }
    s.loop = setTimeout(read, 120);
  }
  const lib = () =>
    window.jsQR
      ? Promise.resolve()
      : new Promise((res, rej) => {
          const x = document.createElement('script');
          x.src = 'lib/jsQR.js';
          x.onload = res;
          x.onerror = () => rej(new Error('jsQR'));
          document.head.appendChild(x);
        });
  function open({mode = 'photo', multi = false, onCode = null, title = ''} = {}) {
    if (!can()) return Promise.resolve(null);
    if (st) close([]);
    return new Promise(res => {
      const el = document.createElement('div');
      el.className = 'cam ' + mode;
      el.setAttribute('role', 'dialog');
      const T = {
        photo: [tr('Φωτογραφία'), ''],
        doc: [tr('Έγγραφο'), tr('Χώρεσε όλη τη σελίδα στο πλαίσιο')],
        qr: [tr('Σάρωση κωδικού'), tr('Κράτα τον κωδικό μέσα στο πλαίσιο')]
      }[mode];
      el.setAttribute('aria-label', title || T[0]);
      el.innerHTML = `<div class="cbar"><button type="button" data-cam="x" data-x aria-label="${tr('Κλείσιμο')}">${ic(I.x)}</button><b>${title || T[0]}</b><button type="button" data-cam="torch" aria-label="${tr('Φακός')}" aria-pressed="false" hidden>${ic(I.flash)}</button></div>
        <div class="cview"><video playsinline muted></video><div class="cframe"><i></i><i></i><i></i><i></i></div><p class="cmsg" role="status">${T[1]}</p></div>
        <div class="cfoot"><button type="button" data-cam="pics" aria-label="${tr('Από τις φωτογραφίες')}">${ic(I.pics)}</button>${mode === 'qr' ? '<span></span>' : `<button type="button" class="cshot" data-cam="shot" aria-label="${tr('Τράβηξε')}"></button>`}<button type="button" data-cam="flip" aria-label="${tr('Άλλη κάμερα')}">${ic(I.flip)}</button></div>
        <div class="crev"></div>`;
      document.body.appendChild(el);
      document.body.classList.add('noscroll');
      const s = (st = {el, mode, multi, onCode, res, files: [], face: 'environment', video: el.querySelector('video')});
      el.addEventListener('click', async e => {
        const a = e.target.closest('[data-cam]')?.dataset.cam;
        if (!a || st !== s) return;
        e.stopPropagation();
        if (a === 'x') close(s.files);
        else if (a === 'shot') shot();
        else if (a === 'again') s.el.classList.remove('rev');
        else if (a === 'bw') {
          s.bw = !s.bw;
          review();
        } else if (a === 'keep') keep(false);
        else if (a === 'more') keep(true);
        else if (a === 'flip') {
          s.face = s.face === 'user' ? 'environment' : 'user';
          start().catch(() => msg(tr('Δεν υπάρχει άλλη κάμερα.')));
        } else if (a === 'torch') {
          const b = e.target.closest('button'),
            on = b.getAttribute('aria-pressed') !== 'true';
          await s.stream
            ?.getVideoTracks()[0]
            .applyConstraints({advanced: [{torch: on}]})
            .catch(() => {});
          b.setAttribute('aria-pressed', on);
        } else if (a === 'pics') {
          const f = await window.TCFiles.pick({accept: 'image/*', multiple: s.multi});
          if (!f.length || st !== s) return;
          if (mode !== 'qr') return close([...s.files, ...f]);
          let bad = '';
          const t = await fromImage(f[0]).catch(e => ((bad = window.TCNet.why(e)), ''));
          if (bad) return msg(bad);
          if (!t) return msg(tr('Δεν βρέθηκε κωδικός στη φωτογραφία.'));
          const r = await s.onCode(t);
          if (r?.done) close([]);
          else if (r?.text) msg(r.text);
        }
      });
      Promise.all([start(), mode === 'qr' ? lib() : null])
        .then(() => mode === 'qr' && read())
        .catch(e => {
          if (st !== s) return;
          window.TCLog?.log('cam', e.name + ' ' + e.message);
          if (e.name === 'NotAllowedError') {
            msg(
              tr(
                'Δεν επιτράπηκε η κάμερα. Άνοιξέ την από τις ρυθμίσεις του κινητού ή διάλεξε φωτογραφία κάτω αριστερά.'
              )
            );
            el.classList.add('none');
            return;
          }
          // no usable camera here: the caller opens the phone's own
          close(null);
        });
    });
  }
  async function fromImage(f) {
    await lib();
    const b = await createImageBitmap(await window.TCFiles.shrink(f, 2400, 0.92), {imageOrientation: 'from-image'});
    for (const max of [1400, 900, 2000]) {
      const k = Math.min(1, max / Math.max(b.width, b.height)),
        c = document.createElement('canvas');
      c.width = Math.round(b.width * k);
      c.height = Math.round(b.height * k);
      const g = c.getContext('2d');
      g.drawImage(b, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height),
        r = window.jsQR(d.data, c.width, c.height, {inversionAttempts: 'attemptBoth'});
      if (r) return r.data;
    }
    return null;
  }
  // the camera is let go while the app is in the background
  document.addEventListener('visibilitychange', () => {
    if (!st) return;
    if (document.hidden) stop();
    else if (!st.stream) start().catch(() => {});
  });
  window.TCCam = {open, can, fromImage, _test: {paper}};
})();

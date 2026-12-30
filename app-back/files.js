/* Dromolo — files kept on the phone (documents, receipts, journal photos).
   Bytes live in IndexedDB (no size limit worth worrying about, unlike localStorage); the lists that point to them
   live with each feature. Also: photo shrinking, a full-screen viewer for images and PDFs, sharing a file. */
window.TCFiles = (() => {
  const tr = window.I18N ? I18N.t : s => s;
  const DB = 'tc-files',
    ST = 'files';
  let dbp;
  const db = () =>
    dbp ||
    (dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  const tx = async (mode, f) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(ST, mode),
        s = t.objectStore(ST);
      const q = f(s);
      t.oncomplete = () => res(q?.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('abort')); // (no room left: only «abort» comes)
    });
  };
  const id = () => 'f' + TCClock.real().toString(36) + Math.random().toString(36).slice(2, 7);
  // {blob, name, type, ts}
  async function put(blob, name, fid) {
    fid = fid || id();
    try {
      await tx('readwrite', s => s.put({blob, name: name || '', type: blob.type || '', ts: TCClock.real()}, fid));
    } catch (e) {
      window.TCLog?.log('file', e?.message || e?.name || 'not stored');
      const x = new Error(
        tr('Δεν αποθηκεύτηκε το αρχείο. Σε ιδιωτική περιήγηση ή χωρίς ελεύθερο χώρο δεν κρατιούνται αρχεία.')
      );
      // said here once, whoever asked for it
      setTimeout(() => window.TCApp?.toast?.(x.message), 0);
      throw x;
    }
    TCClock.file(fid);
    return fid;
  }
  const getRaw = fid => tx('readonly', s => s.get(fid));
  const putRec = (fid, rec) => tx('readwrite', s => s.put(rec, fid));
  // locked files (ID documents behind a PIN) are opened through TCSecure, which asks for the PIN / fingerprint first
  async function get(fid) {
    const r = await getRaw(fid);
    if (r?.enc && window.TCSecure) return {...r, blob: await TCSecure.open(r)};
    return r;
  }
  const del = async fid => {
    if (!TCClock.mayDelete(fid)) return; // a rehearsal never deletes a real file
    urls.delete(fid);
    return tx('readwrite', s => s.delete(fid));
  };
  // (without the files of a copy that is just being restored, f-tools.js)
  const keys = async all => (await tx('readonly', s => s.getAllKeys())).filter(k => all || !/^[rpm]~/.test(k));
  const urls = new Map();
  async function url(fid) {
    if (urls.has(fid)) return urls.get(fid);
    if ((await getRaw(fid))?.enc) return null; // no thumbnails of locked files
    const r = await get(fid);
    if (!r) return null;
    const u = URL.createObjectURL(r.blob);
    urls.set(fid, u);
    return u;
  }
  // photos: max side 1600 px, JPEG ~0.8 (a phone photo of 4 MB becomes ~300 KB)
  // A picture that this phone cannot open is never kept: an error with .photo, told with sorry()
  async function shrink(file, max = 1600, q = 0.8) {
    const kind = await kindOf(file);
    if (!kind || /gif|svg/.test(kind)) return file;
    let bmp;
    try {
      bmp = await decode(file);
    } catch (e) {
      const b = await byPhone(file, max);
      if (b) return b;
      throw Object.assign(new Error(kind === 'heic' ? tr('Η φωτογραφία είναι σε μορφή HEIC (iPhone) και δεν ανοίγει σε αυτό το κινητό.') : tr('Η φωτογραφία δεν διαβάζεται.')), {photo: true, heic: kind === 'heic'});
    }
    const W = bmp.naturalWidth || bmp.width,
      H = bmp.naturalHeight || bmp.height,
      k = Math.min(1, max / Math.max(W, H)),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k));
    c.height = Math.max(1, Math.round(H * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    // an iPhone opens its own HEIC, a friend's phone or a restored copy does not: always JPEG then
    return b && (b.size < file.size || !/^(jpe?g|png|webp)$/.test(kind)) ? b : file;
  }
  // «jpeg», «heic» … for a picture, '' for the rest. The first bytes say it: some phones give no type
  async function kindOf(f) {
    const h = new Uint8Array(await new Response(f.slice(0, 12)).arrayBuffer().catch(() => new ArrayBuffer(0))),
      s = String.fromCharCode(...h);
    if (s.slice(4, 8) === 'ftyp' && /hei[cxms]|hev[cxms]|mif1|msf1/.test(s.slice(8))) return 'heic';
    const t = /^image\/([\w.+-]+)/.exec(f.type || '')?.[1];
    return (t || /\.(heic|heif|jpe?g|png|webp|avif)$/i.exec(f.name || '')?.[1] || '').toLowerCase().replace('heif', 'heic');
  }
  async function decode(f) {
    try {
      return await createImageBitmap(f, {imageOrientation: 'from-image'});
    } catch (e) {
      // (some Safari open in a picture what they do not open here)
      const u = URL.createObjectURL(f);
      try {
        const i = new Image();
        i.src = u;
        await i.decode();
        if (!i.naturalWidth) throw e;
        return i;
      } finally {
        setTimeout(() => URL.revokeObjectURL(u), 3000);
      }
    }
  }
  // Android opens HEIC by itself, only its browser does not
  async function byPhone(f, max) {
    try {
      const N = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.TCNative;
      return N?.photo ? unb64((await N.photo({data: await b64(f), max})).data, 'image/jpeg') : null;
    } catch (e) {
      return null;
    }
  }
  // what was not kept, and what to do about it. L: [file, error]
  const sorry = L => {
    if (!L.length) return;
    const heic = L.some(x => x[1].heic);
    window.TCWin?.choose(
      trn(L.length, tr('Δεν μπήκε {n} φωτογραφία'), tr('Δεν μπήκαν {n} φωτογραφίες')),
      [L[0][1].message, heic ? tr('Στο iPhone άνοιξέ την και κάνε στιγμιότυπο οθόνης, ή στείλ’ την ως JPEG, και διάλεξε εκείνη.') : tr('Διάλεξε άλλη, ή φωτογράφισε ξανά.')].filter(Boolean).join(' '),
      [['', tr('Εντάξει')]],
      '',
      {kind: 'info'}
    );
  };
  // the words of a text that will be drawn: a word wider than the line (a name without spaces, an address) is cut in pieces that fit
  function words(g, s, w) {
    return String(s ?? '')
      .split(' ')
      .flatMap(x => {
        if (g.measureText(x).width <= w) return [x];
        const L = [''];
        const chars = window.Intl?.Segmenter ? Array.from(new Intl.Segmenter().segment(x), c => c.segment) : Array.from(x);
        for (const c of chars) {
          const l = L[L.length - 1];
          if (l && g.measureText(l + c).width > w) L.push(c);
          else L[L.length - 1] = l + c;
        }
        return L;
      });
  }
  // pick files with the phone's chooser; camera: true opens the camera directly
  let picked = 0;
  async function pick(o = {}) {
    // the chooser takes a moment to come: tapped again meanwhile, it does not open twice
    if (picked && performance.now() - picked < 2500) return [];
    picked = performance.now();
    try {
      return await pick1(o);
    } finally {
      picked = 0;
    }
  }
  async function pick1(o) {
    if (o.camera && window.TCCam?.can()) {
      const f = await TCCam.open({mode: o.doc ? 'doc' : 'photo', multi: !!o.many});
      if (f) return f; // null: this phone gives no camera to the page
    }
    return choose(o);
  }
  function choose({accept = 'image/*,application/pdf', multiple = false, camera = false} = {}) {
    // Safari greys out kinds of files it does not know (.tcbak, .eml): there everything can be chosen, the reader says what it is
    if (window.TCPlat?.ios && /json|text|rfc822|octet/.test(accept)) accept = '';
    return new Promise(res => {
      const i = document.createElement('input');
      i.type = 'file';
      i.accept = accept;
      i.multiple = multiple;
      if (camera) i.setAttribute('capture', 'environment');
      i.style.display = 'none';
      document.body.appendChild(i);
      i.onchange = () => {
        res([...(i.files || [])]);
        i.remove();
      };
      // the browser says it when nothing was chosen; on an iPhone only this counts (a photo may take long to get ready)
      i.addEventListener('cancel', () => {
        res([]);
        i.remove();
      });
      if (window.TCPlat?.ios) return i.click();
      addEventListener(
        'focus',
        () =>
          setTimeout(() => {
            if (i.isConnected && !i.files?.length) {
              res([]);
              i.remove();
            }
            // (a phone that tells when nothing was chosen is not hurried: a big photo from the cloud comes late)
          }, +(/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] || 0) > 112 ? 60000 : 1500),
        {once: true}
      );
      i.click();
    });
  }
  // share any blob (native share sheet, else a download); false = the user closed the sheet
  let out = false; // one sheet at a time
  async function share(...a) {
    if (out) return false;
    out = true;
    try {
      return await give(...a);
    } finally {
      out = false;
    }
  }
  // plain words into the phone's sheet; true = there is a sheet (also when it was closed)
  async function shareText(text, title) {
    if (out) return true;
    const C = window.Capacitor,
      N = C?.isNativePlatform?.() && C.Plugins.Share;
    if (!N && !navigator.share) return false;
    out = true;
    opened();
    try {
      await (N ? N.share({title, text, dialogTitle: title || tr('Κοινοποίηση')}) : navigator.share({title, text}));
      return true;
    } catch (e) {
      return /cancel|abort/i.test(`${e?.name} ${e?.message}`) && 'closed'; // nothing left the phone
    } finally {
      out = false;
    }
  }
  const opened = () => setTimeout(() => (out = false), 2500); // (some phones never say that the sheet closed)
  async function give(blob, name, text) {
    // (a name out of somebody else's copy may hold a way to another folder: «../shared_prefs/…»)
    name = String(name || 'file').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').replace(/^\.+/, '') || 'file';
    const C = window.Capacitor,
      native = !!C?.isNativePlatform?.();
    if (native) {
      try {
        const data = await b64(blob);
        const r = await C.Plugins.Filesystem.writeFile({path: name, data, directory: 'CACHE', recursive: true});
        opened();
        await C.Plugins.Share.share({
          title: name,
          ...(text ? {text} : {}),
          files: [r.uri],
          dialogTitle: tr('Κοινοποίηση')
        });
      } catch (e) {
        if (!/cancel/i.test(e?.message || '')) throw e;
        return false; // nothing left the phone
      }
      return;
    }
    const f = new File([blob], name, {type: blob.type});
    if (navigator.canShare?.({files: [f]})) {
      try {
        opened();
        await navigator.share({files: [f], title: name, ...(text ? {text} : {})});
        return;
      } catch (e) {
        if (e.name === 'AbortError') return false;
        // making the file took longer than the browser waits after a tap: one more tap
        if (e.name === 'NotAllowedError' && window.TCApp?.choose) {
          const y = await TCApp.choose(tr('Το αρχείο είναι έτοιμο.'), name, [['go', tr('Κοινοποίηση')]]);
          if (y !== 'go') return false;
          try {
            return await navigator.share({files: [f], title: name, ...(text ? {text} : {})});
          } catch (e2) {
            if (e2.name === 'AbortError') return false;
          }
        }
      }
    }
    save(blob, name);
  }
  // a download of the browser
  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const b64 = blob =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  const unb64 = (s, type) => {
    const bin = atob(s),
      u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], {type});
  };
  const size = n =>
    n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';

  async function firstPage(r, width) {
    if (/^image\//.test(r.type)) {
      const b = await createImageBitmap(r.blob, {imageOrientation: 'from-image'}),
        c = document.createElement('canvas'),
        k = Math.min(1, width / b.width);
      c.width = b.width * k;
      c.height = b.height * k;
      c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      return c;
    }
    const lib = await import('./lib/pdf.min.js');
    lib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', document.baseURI).href;
    const pdf = await lib.getDocument({data: new Uint8Array(await r.blob.arrayBuffer()), isEvalSupported: false}).promise,
      page = await pdf.getPage(1),
      vp = page.getViewport({scale: width / page.getViewport({scale: 1}).width}),
      c = document.createElement('canvas');
    c.width = vp.width;
    c.height = vp.height;
    await page.render({canvasContext: c.getContext('2d'), viewport: vp}).promise;
    return c;
  }
  // a ticket on screen: full brightness and no sleep, so the inspector's reader sees it
  const bright = on =>
    window.Capacitor?.isNativePlatform?.() &&
    window.TCClock.plug('TCNative')
      ?.screen({on})
      .catch(() => {});

  // ---------- full-screen viewer (two fingers to zoom, double tap 2×; PDFs: every page)
  // the page itself never zooms, so the picture or the PDF does: two fingers up to 5×, double tap 2× and back
  function zoomable(body) {
    let k = 1,
      two = null,
      from = null,
      tap = null;
    // [x, y] on the screen: where the fingers were, and where they are now; what was under them stays under them
    const set = (n, from, to = from) => {
      const all = [...body.querySelectorAll('img,canvas')],
        el = all.find(c => c.getBoundingClientRect().bottom >= from[1]) || all.at(-1);
      if (!el) return;
      const a = el.getBoundingClientRect();
      if (k === 1) body.style.setProperty('--w', el.clientWidth + 'px');
      k = Math.min(5, Math.max(1, n));
      body.style.setProperty('--z', k);
      body.classList.toggle('zoomed', k > 1);
      const b = el.getBoundingClientRect(),
        q = body.clientWidth / body.getBoundingClientRect().width; // (large letters: the screen and the scroll count differently)
      body.scrollLeft += (b.left + ((from[0] - a.left) / a.width) * b.width - to[0]) * q;
      body.scrollTop += (b.top + ((from[1] - a.top) / a.height) * b.height - to[1]) * q;
    };
    const twice = p => set(k > 1 ? 1 : 2, p);
    const read = t => ({
      d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1,
      p: [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2]
    });
    body.addEventListener(
      'touchstart',
      e => {
        two = e.touches.length === 2 ? {...read(e.touches), k} : null;
        if (two) tap = null;
        from = two ? null : [e.touches[0].clientX, e.touches[0].clientY];
      },
      {passive: true}
    );
    body.addEventListener(
      'touchmove',
      e => {
        if (!two || e.touches.length !== 2) return;
        if (e.cancelable) e.preventDefault();
        const n = read(e.touches);
        set((two.k * n.d) / two.d, two.p, n.p);
        two.p = n.p;
      },
      {passive: false}
    );
    body.addEventListener(
      'touchend',
      e => {
        if (two) {
          if (e.touches.length < 2) two = null;
          return;
        }
        const t = e.changedTouches[0],
          was = tap;
        if (!from || Math.hypot(t.clientX - from[0], t.clientY - from[1]) > 12) return (tap = null); // it was a scroll
        tap = {x: t.clientX, y: t.clientY, t: e.timeStamp};
        if (!was || tap.t - was.t > 350 || Math.hypot(tap.x - was.x, tap.y - was.y) > 30) return;
        tap = null;
        if (e.cancelable) e.preventDefault();
        twice([t.clientX, t.clientY]);
      },
      {passive: false}
    );
    body.addEventListener('dblclick', e => twice([e.clientX, e.clientY]));
  }
  let ov;
  // a document behind a PIN is on the screen: Android leaves it out of the recent apps and of screenshots, in a browser it is covered
  // while the app is not in front
  let hidden = false;
  async function hide(on) {
    hidden = on;
    await window.TCClock.plug('TCNative')
      ?.secure?.({on})
      ?.catch(() => {});
  }
  const cover = away => ov && hidden && ov.classList.toggle('away', away);
  document.addEventListener('visibilitychange', () => cover(document.hidden));
  addEventListener('pagehide', () => cover(true));
  addEventListener('blur', () => cover(true));
  addEventListener('focus', () => cover(false));
  async function view(fid, title, ticket) {
    const r = await get(fid);
    if (!r) return;
    close();
    if (r.enc) await hide(true); // before anything of it is drawn
    ov = document.createElement('div');
    ov.className = 'viewer';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', title || r.name);
    ov.innerHTML = `<div class="vbar"><b></b><button type="button" class="vsh" aria-label="${tr('Κοινοποίηση')}"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/></svg></button><button type="button" class="vx" aria-label="${tr('Κλείσιμο')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="vbody"></div>`;
    ov.querySelector('b').textContent = title || r.name || '';
    document.body.appendChild(ov);
    document.body.classList.add('noscroll');
    if (ticket) bright(true);
    ov.querySelector('.vx').onclick = () => history.back();
    ov.querySelector('.vsh').onclick = () => share(r.blob, r.name || 'file').catch(() => {});
    history.pushState({viewer: 1}, '');
    const body = ov.querySelector('.vbody');
    if (/pdf/.test(r.type) || /\.pdf$/i.test(r.name)) {
      body.innerHTML = `<p class="vmsg">${tr('Άνοιγμα…')}</p>`;
      try {
        const lib = await import('./lib/pdf.min.js');
        lib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', document.baseURI).href;
        const pdf = await lib.getDocument({data: new Uint8Array(await r.blob.arrayBuffer()), isEvalSupported: false}).promise;
        body.innerHTML = '';
        body.classList.add('pdf');
        zoomable(body);
        const w = Math.min(body.clientWidth || innerWidth, 900) * Math.min(2, devicePixelRatio || 1);
        for (let p = 1; p <= Math.min(pdf.numPages, 60); p++) {
          if (!ov?.isConnected) break;
          const page = await pdf.getPage(p),
            vp0 = page.getViewport({scale: 1}),
            vp = page.getViewport({scale: w / vp0.width});
          const c = document.createElement('canvas');
          c.width = vp.width;
          c.height = vp.height;
          body.appendChild(c);
          await page.render({canvasContext: c.getContext('2d'), viewport: vp}).promise;
        }
      } catch (e) {
        body.innerHTML = `<p class="vmsg">${tr('Δεν άνοιξε το PDF.')} ${TCNet.why(e)}</p>`;
      }
    } else if (/^image\//.test(r.type)) {
      const img = new Image();
      img.alt = '';
      img.src = await url(fid);
      body.appendChild(img);
      body.classList.add('img');
      zoomable(body);
    } else
      body.innerHTML = `<p class="vmsg">${tr('Δεν προβάλλεται εδώ. Πάτα κοινοποίηση για να το ανοίξεις με άλλη εφαρμογή.')}</p>`;
  }
  function close() {
    if (!ov) return;
    ov.remove();
    ov = null;
    if (hidden) hide(false);
    bright(false);
    document.body.classList.remove('noscroll');
  }
  addEventListener('popstate', () => close());
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && ov) history.back();
  });
  return {
    put,
    get,
    getRaw,
    putRec,
    del,
    keys,
    url,
    shareText,
    words,
    shrink,
    kindOf,
    sorry,
    pick,
    share,
    save,
    b64,
    unb64,
    size,
    view,
    hide,
    firstPage,
    close,
    isOpen: () => !!ov
  };
})();

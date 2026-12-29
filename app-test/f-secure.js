/* Dromolo — keep things safe on the phone:
   · AI keys in the Android Keystore (EncryptedSharedPreferences through TCNative.secureSet/Get), not in plain storage;
     window.TCKeys.get(name) is read synchronously after boot.
   · ID documents behind a PIN (and the fingerprint, if the phone has one): the files are encrypted with AES-GCM (Web Crypto),
     the key comes from the PIN (PBKDF2); unlocked for 5 minutes. window.TCSecure.open(record) asks before opening.
   · encrypted backups (password → PBKDF2 → AES-GCM) and an automatic encrypted copy every day the app is opened, in
     Documents/Dromolo on the phone (last 3 kept); a reminder when no copy left the phone for 3 days. */
(() => {
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const N = () => (window.Capacitor?.isNativePlatform?.() ? window.TCClock.plug('TCNative') : null);
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  const b64 = u8 => {
    let s = '';
    u8 = new Uint8Array(u8);
    for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
    return btoa(s);
  };
  const unb64 = s => {
    const b = atob(s),
      u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  };
  const get = (k, d) => {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  };
  const set = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  };
  // ---------- a browser has no Keystore: a key that the browser never hands out (non-extractable) in IndexedDB; with it the AI keys are
  // encrypted before they go to storage. It protects a copy of the stored data, not an unlocked phone.
  const SEC = 'tcsec.'; // (not «tc.»: backup and restore do not see it)
  const box = f =>
    new Promise((res, rej) => {
      const r = indexedDB.open('tc-secure', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('k');
      r.onerror = () => rej(r.error);
      r.onsuccess = () => {
        const t = r.result.transaction('k', 'readwrite'),
          q = f(t.objectStore('k'));
        t.oncomplete = () => {
          r.result.close();
          res(q.result);
        };
        t.onerror = t.onabort = () => rej(t.error || new Error('abort'));
      };
    });
  let webKeyP = null;
  const webKey = () =>
    (webKeyP ||= (async () => {
      const old = await box(s => s.get('aes'));
      if (old) return old;
      const k = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
      await box(s => s.put(k, 'aes'));
      const back = await box(s => s.get('aes'));
      if (!back) throw new Error('key not kept');
      return back;
    })().catch(e => {
      webKeyP = null;
      throw e;
    }));
  // true: it is stored encrypted, and it was read back
  async function webSet(name, v) {
    try {
      if (!v) {
        localStorage.removeItem(SEC + name);
        return true;
      }
      const k = await webKey(),
        {iv, c} = await seal(enc.encode(v), k),
        rec = {iv, c: b64(c)};
      if (dec.decode(await unseal(unb64(rec.c), rec.iv, k)) !== v) return false;
      set(SEC + name, rec);
      return !!get(SEC + name, null);
    } catch (e) {
      window.TCLog?.log('keys', e?.message || e?.name || 'not stored');
      return false;
    }
  }
  async function webGet(name) {
    const r = get(SEC + name, null);
    if (!r) return '';
    return dec.decode(await unseal(unb64(r.c), r.iv, await webKey()));
  }
  // ---------- AI keys
  const mem = {};
  window.TCKeys = {
    get: name => mem[name] ?? get('tc.' + name, ''),
    async set(name, v) {
      mem[name] = v || '';
      const n = N();
      if (n?.secureSet) {
        try {
          if (v) await n.secureSet({key: name, value: v});
          else await n.secureDel({key: name});
          localStorage.removeItem('tc.' + name);
          return;
        } catch (e) {}
      }
      if (window.TCPlat?.web && (await webSet(name, v))) {
        localStorage.removeItem('tc.' + name);
        return;
      }
      set('tc.' + name, v || '');
    }
  };
  async function loadKeys() {
    const n = N();
    if (window.TCPlat?.web)
      for (const k of ['gemini', 'openrouter', 'groq']) {
        const old = get('tc.' + k, '');
        if (old) {
          mem[k] = old;
          if (!TCClock.on && (await webSet(k, old))) localStorage.removeItem('tc.' + k); // move once
        } else
          try {
            const v = await webGet(k);
            if (v) mem[k] = v;
          } catch (e) {
            window.TCLog?.log('keys', e?.message || e?.name || 'not read');
          }
      }
    if (!n?.secureGet) return;
    for (const k of ['gemini', 'openrouter', 'groq', 'bkpass']) {
      try {
        const old = get('tc.' + k, '');
        if (old) {
          await n.secureSet({key: k, value: old});
          localStorage.removeItem('tc.' + k);
          mem[k] = old;
          continue;
        } // move once into the Keystore
        const r = await n.secureGet({key: k});
        mem[k] = r?.value || '';
      } catch (e) {}
    }
  }
  // ---------- crypto
  async function derive(pass, salt, usage = ['encrypt', 'decrypt']) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256'}, base, 256);
    return {key: await crypto.subtle.importKey('raw', bits, 'AES-GCM', false, usage), raw: new Uint8Array(bits)};
  }
  async function seal(bytes, key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, bytes);
    return {iv: b64(iv), c: new Uint8Array(c)};
  }
  async function unseal(c, iv, key) {
    return new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(iv)}, key, c));
  }
  async function sealText(text, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      {key} = await derive(pass, salt),
      {iv, c} = await seal(enc.encode(text), key);
    return {schema: 'tripcompanion-backup-enc/1', salt: b64(salt), iv, data: b64(c)};
  }
  async function openText(o, pass) {
    const {key} = await derive(pass, unb64(o.salt));
    return dec.decode(await unseal(unb64(o.data), o.iv, key));
  }
  // ---------- PIN lock for ID documents
  let docKey = null,
    until = 0;
  const pin = () => get('tc.pin', null);
  const MIN = 6, // of a new PIN. One of 4 or 5, from an older version, opens as always, and a longer one is offered
    TRIES = 5;
  // after five wrong ones in a row a small wait, a little longer each time, never more than 5 minutes: nobody is locked out
  const BAD = 'tc.pinbad'; // {n, t: when it opens again}
  const waits = () => {
    const b = get(BAD, null),
      ms = b ? b.t - TCClock.real() : 0;
    return ms > 0 ? Math.min(ms, 300e3) : 0; // (a clock that was put back does not make it longer)
  };
  const wrong = () => {
    const n = (get(BAD, null)?.n || 0) + 1;
    set(BAD, {n, t: n < TRIES ? 0 : TCClock.real() + Math.min(300e3, 30e3 * 2 ** (n - TRIES))});
    window.TCLog?.log('pin', 'wrong ' + n);
  };
  const waitText = () => {
    const s = Math.ceil(waits() / 1000);
    return s < 60
      ? trn(s, tr('Πολλά λάθος PIN. Δοκίμασε ξανά σε {n} δευτερόλεπτο.'), tr('Πολλά λάθος PIN. Δοκίμασε ξανά σε {n} δευτερόλεπτα.'))
      : trn(Math.ceil(s / 60), tr('Πολλά λάθος PIN. Δοκίμασε ξανά σε {n} λεπτό.'), tr('Πολλά λάθος PIN. Δοκίμασε ξανά σε {n} λεπτά.'));
  };
  async function checkPin(p) {
    const P = pin();
    if (!P) return null;
    if (waits()) throw new Error(waitText());
    const {raw} = await derive(p, unb64(P.v));
    if (b64(raw) !== P.h) {
      wrong();
      if (waits()) throw new Error(waitText());
      return null;
    }
    localStorage.removeItem(BAD);
    const {key, raw: kr} = await derive(p, unb64(P.k));
    return {key, kr, short: p.length < MIN};
  }
  let ready = Promise.resolve(); // a change of PIN that was cut in the middle is finished first
  async function unlock(reason) {
    await ready;
    if (docKey && TCClock.real() < until) return docKey;
    const P = pin();
    if (!P) throw new Error('no PIN');
    // fingerprint first, when turned on
    const n = N();
    if (P.bio && n?.biometric) {
      try {
        await n.biometric({title: tr('Ξεκλείδωμα εγγράφων'), subtitle: reason || ''});
        const r = await n.secureGet({key: 'dockey'});
        if (r?.value) {
          docKey = await crypto.subtle.importKey('raw', unb64(r.value), 'AES-GCM', false, ['encrypt', 'decrypt']);
          until = TCClock.real() + 5 * 60e3;
          return docKey;
        }
      } catch (e) {}
    }
    if (waits()) throw new Error(waitText());
    const p = await askPin(reason);
    if (!p) throw new Error(tr('Κλειδωμένο'));
    const r = await checkPin(p);
    if (!r) throw new Error(tr('Λάθος PIN'));
    docKey = r.key;
    until = TCClock.real() + 5 * 60e3;
    if (r.short) shortPin();
    return docKey;
  }
  // a PIN of 4 or 5 digits: a longer one is offered, once a month, when nothing else is on the screen
  function shortPin() {
    if (TCClock.real() - get('tc.pinask', 0) < 30 * 864e5) return;
    const t = setInterval(() => {
      if (!pin()) return clearInterval(t);
      if (document.querySelector('.psheet, .viewer, .wact')) return;
      clearInterval(t);
      set('tc.pinask', TCClock.real());
      window.TCWin.choose(
        tr('Μεγαλύτερο PIN;'),
        tr('Το PIN των εγγράφων σου έχει λιγότερα από 6 ψηφία. Με 6 ή περισσότερα βρίσκεται πολύ πιο δύσκολα. Το τωρινό συνεχίζει να ανοίγει.'),
        [['yes', tr('Αλλαγή PIN')]],
        tr('Όχι τώρα'),
        {icon: 'lock'}
      ).then(v => v === 'yes' && changePin().then(redraw));
    }, 1500);
  }
  const redraw = () => window.TCX.find(x => x.views?.docs)?.views.docs();
  // null = closed without an answer
  const askPin = (reason, title, text) =>
    window.TCWin.askText(title || tr('PIN εγγράφων'), 'password', {
      text: reason,
      label: text ? tr('Κωδικός') : 'PIN',
      attr: text ? '' : 'inputmode="numeric" maxlength="12"',
      yes: tr('Εντάξει'),
      cls: 'pinbox'
    }).then(v => v.trim() || null);
  async function open(rec) {
    const key = await unlock(rec.name);
    return new Blob([await unseal(new Uint8Array(await rec.blob.arrayBuffer()), rec.enc.iv, key)], {
      type: rec.type || 'application/octet-stream'
    });
  }
  const idDocs = id => get('tc.docs.' + id, []).filter(d => d.kind === 'id');
  async function lockAll(key) {
    let n = 0;
    for (const t of get('tc.trips', []))
      for (const d of idDocs(t.id)) {
        const r = await TCFiles.getRaw(d.id);
        if (!r || r.enc) continue;
        const {iv, c} = await seal(new Uint8Array(await r.blob.arrayBuffer()), key);
        await TCFiles.putRec(d.id, {blob: new Blob([c]), name: r.name, type: r.type, ts: r.ts, enc: {iv, v: 1}});
        n++;
      }
    return n;
  }
  async function unlockAll(key) {
    for (const t of get('tc.trips', []))
      for (const d of idDocs(t.id)) {
        const r = await TCFiles.getRaw(d.id);
        if (!r?.enc) continue;
        const blob = new Blob([await unseal(new Uint8Array(await r.blob.arrayBuffer()), r.enc.iv, key)], {
          type: r.type
        });
        await TCFiles.putRec(d.id, {blob, name: r.name, type: r.type, ts: r.ts});
      }
  }
  // asked twice; what is kept for it, and its key
  async function newPin() {
    const p1 = await askPin(tr('6 έως 12 ψηφία. Αν το ξεχάσεις, τα έγγραφα δεν ανοίγουν.'), tr('Νέο PIN'));
    if (!p1) return null;
    if (!/^\d+$/.test(p1) || p1.length < MIN || p1.length > 12) {
      toast(tr('Το PIN θέλει 6 έως 12 ψηφία.'));
      return null;
    }
    const p2 = await askPin(tr('Ξανά, για επιβεβαίωση'), tr('Νέο PIN'));
    if (p1 !== p2) {
      toast(tr('Τα PIN δεν ταιριάζουν.'));
      return null;
    }
    const v = crypto.getRandomValues(new Uint8Array(16)),
      k = crypto.getRandomValues(new Uint8Array(16));
    const {raw} = await derive(p1, v),
      {key} = await derive(p1, k);
    return {P: {v: b64(v), k: b64(k), h: b64(raw), bio: false}, key};
  }
  // Another PIN: first every document is written again with the new key next to the old one («p~…»), then one single writing changes
  // the PIN, then they take their names. Closed at any point: either everything is as before, or settle() finishes it at the next opening.
  const NEXT = 'p~';
  const nexts = async () => (await TCFiles.keys(true)).filter(k => String(k).startsWith(NEXT));
  async function settle() {
    const P = pin(),
      L = await nexts();
    for (const k of L) {
      if (P?.moving) await TCFiles.putRec(k.slice(NEXT.length), await TCFiles.getRaw(k));
      await TCFiles.del(k);
    }
    if (P?.moving) {
      const {moving, ...o} = P;
      set('tc.pin', o);
    }
  }
  async function changePin() {
    if (TCClock.on) return toast(tr('Στη δοκιμή δεν αλλάζει το PIN.'));
    const p = await askPin(tr('Το τωρινό PIN'), tr('Αλλαγή PIN'));
    if (!p) return;
    try {
      const was = await checkPin(p);
      if (!was) return toast(tr('Λάθος PIN'));
      const now = await newPin();
      if (!now) return;
      await settle();
      try {
        for (const k of await TCFiles.keys()) {
          const r = await TCFiles.getRaw(k);
          if (!r?.enc) continue;
          let open;
          try {
            open = await unseal(new Uint8Array(await r.blob.arrayBuffer()), r.enc.iv, was.key);
          } catch (e) {
            continue; // it did not open with the old PIN either (it came locked from another phone): it stays as it is
          }
          const {iv, c} = await seal(open, now.key);
          await TCFiles.putRec(NEXT + k, {...r, blob: new Blob([c]), enc: {iv, v: 1}});
        }
        set('tc.pin', {...now.P, moving: 1});
        if (pin()?.h !== now.P.h) throw new Error(tr('Δεν χωράει στο κινητό'));
      } catch (e) {
        await settle();
        toast(`${tr('Το PIN δεν άλλαξε. Όλα είναι όπως πριν.')} ${TCNet.why(e)}`);
        return;
      }
      await settle();
      N()?.secureDel({key: 'dockey'}).catch(() => {}); // (the fingerprint opened the old key)
      docKey = now.key;
      until = TCClock.real() + 5 * 60e3;
      toast(tr('Το PIN άλλαξε'));
    } catch (e) {
      toast(TCNet.why(e));
    }
  }
  async function setPin() {
    const now = await newPin();
    if (!now) return;
    const {key} = now;
    localStorage.removeItem(BAD);
    set('tc.pin', now.P);
    docKey = key;
    until = TCClock.real() + 5 * 60e3;
    const n = await lockAll(key);
    toast(`${trn(n, tr('Κλειδώθηκε'), tr('Κλειδώθηκαν'))} ${n} ${trn(n, tr('έγγραφο ταυτότητας'), tr('έγγραφα ταυτότητας'))}`);
  }
  async function bio(on) {
    const P = pin(),
      n = N();
    if (!P || !n?.biometric) return;
    if (!on) {
      P.bio = false;
      set('tc.pin', P);
      n.secureDel({key: 'dockey'}).catch(() => {});
      return;
    }
    const p = await askPin(tr('Για να ενεργοποιηθεί το δακτυλικό'));
    if (!p) return;
    try {
      const r = await checkPin(p);
      if (!r) {
        toast(tr('Λάθος PIN'));
        return;
      }
      await n.biometric({title: tr('Δακτυλικό για τα έγγραφα'), subtitle: ''});
      await n.secureSet({key: 'dockey', value: b64(r.kr)});
      P.bio = true;
      set('tc.pin', P);
      toast(tr('Το δακτυλικό ενεργοποιήθηκε'));
    } catch (e) {
      toast(TCNet.why(e));
    }
  }
  async function removePin() {
    let key;
    try {
      key = await unlock(tr('Αφαίρεση PIN'));
    } catch (e) {
      toast(TCNet.why(e));
      return;
    }
    try {
      await unlockAll(key);
    } catch (e) {
      toast(tr('Ένα έγγραφο δεν ανοίγει με αυτό το PIN. Το PIN μένει.'));
      return;
    }
    localStorage.removeItem('tc.pin');
    N()
      ?.secureDel({key: 'dockey'})
      .catch(() => {});
    docKey = null;
    toast(tr('Το PIN αφαιρέθηκε'));
  }
  // ---------- automatic encrypted copy, once a day the app is opened
  async function autoBackup() {
    if (TCClock.on) return;
    const n = N(),
      pass = window.TCKeys.get('bkpass');
    if (!n || !pass) return;
    if (TCClock.real() - get('tc.autobk', 0) < 20 * 3600e3) return;
    const T = window.TCX.find(x => x._test?.backup)?._test;
    if (!T) return;
    try {
      const {json, name} = await T.backup({pass, file: true});
      const FS = window.Capacitor.Plugins.Filesystem,
        dir = 'Dromolo';
      let where = 'DOCUMENTS';
      try {
        await FS.writeFile({
          path: `${dir}/${name}`,
          data: json,
          directory: 'DOCUMENTS',
          encoding: 'utf8',
          recursive: true
        });
      } catch (e) {
        where = 'DATA';
        await FS.writeFile({path: `${dir}/${name}`, data: json, directory: 'DATA', encoding: 'utf8', recursive: true});
      }
      const L = (await FS.readdir({path: dir, directory: where})).files
        .map(f => f.name || f)
        .filter(f => /\.tcbak$/.test(f))
        .sort();
      for (const f of L.slice(0, -3)) await FS.deleteFile({path: `${dir}/${f}`, directory: where}).catch(() => {});
      set('tc.autobk', TCClock.real());
      set('tc.autobkwhere', where);
    } catch (e) {
      window.TCLog?.log('autobackup', e.message || e);
    }
  }
  let toast = s => console.log(s);
  window.TCSecure = {
    // no copy left the phone for 3 days while travelling: one line on the Tools tab
    remind() {
      const web = window.TCWeb?.remind();
      if (web) return web;
      // a copy that left the phone (shared / saved elsewhere) in the last 3 days?
      const cur = get('tc.cur', null),
        T = cur && get('tc.trip.' + cur, null),
        td = TCClock.day(TCClock.realDate());
      if (!T?.days?.length || td < T.days[0].date || td > T.days[T.days.length - 1].date) return ''; // only while travelling
      const last = get('tc.lastbackup', 0),
        trips = 1;
      return trips && TCClock.real() - last > 3 * 864e5
        ? `<a class="bkremind" href="#backup"><span>${last ? tr('Δεν έχεις αντίγραφο εκτός κινητού εδώ και') + ' ' + Math.floor((TCClock.real() - last) / 864e5) + ' ' + tr('μέρες') : tr('Δεν έχεις κρατήσει αντίγραφο ασφαλείας ακόμα')}</span><i>${tr('Κράτα ένα')} ›</i></a>`
        : '';
    },
    open,
    sealText,
    openText,
    unlock,
    relock: () => (docKey = null),
    pin,
    get locked() {
      return !!pin() && !(docKey && TCClock.real() < until);
    },
    autoHtml() {
      if (window.TCPlat?.web)
        return `<p class="muted">${tr('Αυτόματο αντίγραφο κάθε μέρα γίνεται μόνο στην εφαρμογή Android. Εδώ σου το θυμίζουμε όταν γράψεις αρκετά καινούργια.')}</p>`;
      const on = !!window.TCKeys.get('bkpass'),
        when = get('tc.autobk', 0),
        where = get('tc.autobkwhere', 'DOCUMENTS');
      return `<div class="autobk"><b>${tr('Αυτόματο κρυπτογραφημένο αντίγραφο')}</b><p class="muted">${on ? `${tr('Κάθε μέρα που ανοίγεις την εφαρμογή, στον φάκελο')} ${where === 'DATA' ? tr('της εφαρμογής') : 'Documents/Dromolo'}. ${when ? tr('Τελευταίο') + ': ' + new Date(when).toLocaleString(I18N.loc, {dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23'}) : ''}` : tr('Με έναν κωδικό που διαλέγεις: ένα κρυπτογραφημένο αρχείο κάθε μέρα στο κινητό (κρατιούνται τα 3 τελευταία).')}</p>
        <div class="btns">${on ? `<button class="btn small" type="button" data-act="autobkoff">${tr('Σταμάτα')}</button>` : `<button class="btn small" type="button" data-act="autobkon">${tr('Ενεργοποίηση')}</button>`}</div></div>`;
    }
  };
  window.TCX = window.TCX || [];
  window.TCX.push({
    init(api) {
      toast = api.toast;
      ready = settle().catch(e => window.TCLog?.log('pin', e.message || String(e)));
      TCFiles.hide(false);
      loadKeys().then(() => {
        if (/^#ai/.test(location.hash)) api.route?.();
        setTimeout(autoBackup, 8000);
      });
    },
    docsTop() {
      const P = pin(),
        n = N();
      return `<div class="sec pinsec"><h3>${tr('Κλείδωμα εγγράφων ταυτότητας')}</h3>${P ? `<p class="muted">${tr('Τα έγγραφα ταυτότητας είναι κρυπτογραφημένα και ανοίγουν με το PIN')}${P.bio ? ' ' + tr('ή το δακτυλικό') : ''}.</p><div class="btns">${n?.biometric ? `<button class="btn small" type="button" data-act="pinbio">${P.bio ? tr('Χωρίς δακτυλικό') : tr('Και με δακτυλικό')}</button>` : ''}<button class="btn small" type="button" data-act="pinlock">${tr('Κλείδωσε και τα νέα')}</button><button class="btn small" type="button" data-act="pinnew">${tr('Αλλαγή PIN')}</button><button class="btn small" type="button" data-act="pindel">${tr('Αφαίρεση PIN')}</button></div>` : `<p class="muted">${tr('Ταυτότητα, διαβατήριο, ασφάλιση: κρυπτογράφησέ τα με ένα PIN, για να μην ανοίγουν αν κάποιος πιάσει το κινητό σου.')}</p><div class="btns"><button class="btn small" type="button" data-act="pinset">${tr('Βάλε PIN')}</button></div>`}</div>`;
    },
    click(t, ds) {
      if (ds.act === 'pinset') {
        setPin().then(() => window.TCX.find(x => x.views?.docs)?.views.docs());
        return true;
      }
      if (ds.act === 'pinnew') {
        changePin().then(redraw);
        return true;
      }
      if (ds.act === 'pindel') {
        removePin().then(redraw);
        return true;
      }
      if (ds.act === 'pinbio') {
        bio(!pin()?.bio).then(() => window.TCX.find(x => x.views?.docs)?.views.docs());
        return true;
      }
      if (ds.act === 'pinlock') {
        unlock(tr('Κλείδωμα νέων εγγράφων'))
          .then(lockAll)
          .then(n => toast(`${trn(n, tr('Κλειδώθηκε'), tr('Κλειδώθηκαν'))} ${n} ${trn(n, tr('έγγραφο ταυτότητας'), tr('έγγραφα ταυτότητας'))}`))
          .catch(e => toast(TCNet.why(e)));
        return true;
      }
      if (ds.act === 'autobkon') {
        askPin(tr("Θα χρειαστεί για την επαναφορά: γράψ' τον κάπου ασφαλές."), tr('Κωδικός αντιγράφων'), true).then(
          p => {
            if (!p || p.length < 6) {
              if (p) toast(tr('Τουλάχιστον 6 χαρακτήρες.'));
              return;
            }
            window.TCKeys.set('bkpass', p).then(() => {
              set('tc.autobk', 0);
              autoBackup().then(() => window.TCX.find(x => x.views?.backup)?.views.backup());
            });
          }
        );
        return true;
      }
      if (ds.act === 'autobkoff') {
        window.TCKeys.set('bkpass', '').then(() => window.TCX.find(x => x.views?.backup)?.views.backup());
        return true;
      }
      return false;
    },
    _test: {
      sealText,
      openText,
      derive,
      lockAll,
      unlockAll,
      checkPin,
      changePin,
      settle,
      waits,
      set: (p, k) => {
        docKey = k;
        until = TCClock.real() + 6e4;
      }
    }
  });
})();

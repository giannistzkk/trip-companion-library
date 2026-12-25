/* Trip Companion — what only the web app needs (iPhone: Safari → Add to Home Screen). Inside the Android app this file does nothing.
   · sw.js (written by build-web.js) keeps the whole app for use without internet; a new version waits until «Ενημέρωση» is tapped
   · #install: how to add it to the home screen, only on an iPhone and only while it is not there
   · the data: asks the browser to keep them for good, and reminds of a backup after important changes */
(() => {
  const P = window.TCPlat;
  if (!P || P.native) return;
  const tr = s => (window.I18N ? I18N.t(s) : s);
  let A,
    reg = null,
    kept = 'no', // the app itself on this device: no | getting | yes | failed
    next = null, // {v: version that waits}
    told = '',
    asked = 0,
    persisted = null;
  const DAY = 864e5;
  const inApp = () =>
    P.ios && (!/Safari\//.test(navigator.userAgent) || /FBAN|FBAV|Instagram/.test(navigator.userAgent));
  const wantsInstall = () => P.ios && !P.installed && !TCClock.on;

  // ---------- without internet, and new versions
  // (Chrome may leave the new worker waiting for the old one to finish: it answers from there too)
  function ask(what, w = reg?.waiting || reg?.active) {
    return new Promise(res => {
      if (!w) return res(null);
      const c = new MessageChannel();
      c.port1.onmessage = e => res(e.data);
      setTimeout(() => res(null), 20000);
      w.postMessage(what, [c.port2]);
    });
  }
  async function look() {
    const s = await ask('state');
    if (!s) return;
    const first = kept !== 'yes';
    if (s.now) kept = 'yes';
    if (first && kept === 'yes' && asked) A.toast(tr('Έτοιμη: ανοίγει και χωρίς internet.'));
    asked = 0;
    next = s.ready ? {v: s.label, web: true} : null;
    if (next && told !== s.ready) {
      told = s.ready;
      A.toast(`${tr('Νέα έκδοση')} ${next.v}`, {label: tr('Ενημέρωση τώρα'), run: update});
    }
    line();
    if (A.view === 'settings') A.route();
  }
  function follow(w) {
    if (!w) return;
    if (kept !== 'yes') {
      kept = 'getting';
      asked = 1;
    }
    line();
    w.addEventListener('statechange', () => {
      if (/installed|activated/.test(w.state)) look();
      // cut in the middle: what was downloaded stays, the rest comes with the next try
      if (w.state === 'redundant' && kept === 'getting') {
        kept = 'failed';
        line();
      }
    });
  }
  let last = 0;
  async function start() {
    const S = navigator.serviceWorker;
    if (!S || TCClock.on || (location.hostname === 'localhost' && !location.port)) return;
    if (wantsInstall() && !A.S.get('tc.inst', 0)) return; // it will be downloaded by the installed app, not twice
    if (!navigator.onLine && !S.controller) return;
    if (reg && kept === 'yes') {
      if (TCClock.real() - last < 36e5) return;
      last = TCClock.real();
      return reg.update().catch(() => {});
    }
    try {
      reg = await S.register('sw.js', {updateViaCache: 'none'});
      last = TCClock.real();
      reg.onupdatefound = () => follow(reg.installing);
      if (reg.active) look();
      else follow(reg.installing || reg.waiting);
    } catch (e) {
      kept = 'failed';
      line();
    }
  }
  async function update() {
    const s = await ask('update');
    if (s && !s.ready && reg.waiting && reg.active) await ask('again', reg.active); // the one that still answers must read the note anew
    if (s && !s.ready) location.reload();
    else A.toast(tr('Δεν έγινε η ενημέρωση. Δοκίμασε ξανά.'));
  }

  // ---------- the data stay
  async function persist() {
    try {
      persisted = await navigator.storage.persisted();
      if (!persisted && A.T) persisted = await navigator.storage.persist();
    } catch (e) {}
  }
  // how much was written since the last backup: a new trip counts most, then documents, journal and expenses
  function weigh() {
    const g = (k, d) => A.S.get(k, d),
      ids = g('tc.trips', []).map(t => t.id),
      n = {t: ids.length, e: 0, d: 0, j: 0, s: 0};
    for (const id of ids) {
      n.e += g('tc.exp.' + id, []).length;
      n.d += g('tc.docs.' + id, []).length;
      n.j += Object.keys(g('tc.jr.' + id, {}) || {}).length;
      n.s += (localStorage.getItem('tc.trip.' + id) || '').length;
    }
    return n;
  }
  function changed() {
    const a = weigh(),
      b = A.S.get('tc.bkw', null) || {t: 0, e: 0, d: 0, j: 0, s: 0},
      D = k => Math.abs(a[k] - b[k]);
    return a.t ? D('t') * 10 + D('d') * 4 + D('j') * 2 + D('e') + Math.min(8, Math.floor(D('s') / 400)) : 0;
  }
  const due = () => !!A?.T && !TCClock.on && changed() >= 10 && TCClock.real() > A.S.get('tc.bksnooze', {at: 0}).at;

  // ---------- how to install
  const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>',
    PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM12 8v8M8 12h8"/></svg>';
  function install() {
    const el = A.$('#installbody');
    if (!el) return;
    if (P.installed || !P.ios) {
      el.innerHTML = `<div class="pad"><p>${tr('Η εφαρμογή είναι ήδη στην οθόνη Αφετηρίας.')}</p></div>`;
      return;
    }
    const host = A.esc(location.hostname),
      has = A.S.get('tc.trips', []).length;
    const step = (n, pic, t, s) =>
      `<li><div class="ipic" aria-hidden="true">${pic}</div><p><b class="num">${n}</b><span>${t}<small>${s}</small></span></p></li>`;
    el.innerHTML = `<div class="pad"><p>${tr('Μέσα στο Safari τα ταξίδια σου μπορεί να σβηστούν αν δεν το ανοίξεις για 7 μέρες. Από την οθόνη Αφετηρίας μένουν, και η εφαρμογή ανοίγει χωρίς internet.')}</p>
      <p><b>${has ? tr('Όσα έγραψες εδώ δεν περνούν μόνα τους εκεί. Κράτα πρώτα αντίγραφο, και στη νέα εφαρμογή πάτα «Έχω αντίγραφο ασφαλείας».') : tr('Κάν’ το πριν φτιάξεις ταξίδι: όσα γράψεις εδώ δεν περνούν μόνα τους εκεί.')}</b></p>
      ${has ? `<div class="btns"><a class="btn" href="#backup">${tr('Κράτα αντίγραφο')}</a></div>` : ''}</div>
      ${
        inApp()
          ? `<div class="pad"><div class="note"><p>${tr('Αυτή η σελίδα άνοιξε μέσα σε άλλη εφαρμογή. Αντίγραψε τη διεύθυνση και άνοιξέ την στο Safari.')}</p><div class="btns"><button class="btn pri" type="button" data-act="instcopy">${tr('Αντιγραφή διεύθυνσης')}</button></div></div></div>`
          : ''
      }
      <ol class="inst">
      ${step(1, `<div class="ibar"><i>‹</i><span>${host}</span><em>•••</em></div><div class="irow on">${SHARE}<span>${tr('Κοινή χρήση')}</span></div>`, tr('Πάτα ••• και μετά «Κοινή χρήση».'), tr('Αν βλέπεις κατευθείαν το τετράγωνο με το βέλος, πάτα αυτό.'))}
      ${step(2, `<div class="irow"><s></s></div><div class="irow on">${PLUS}<span>${tr('Προσθήκη στην οθόνη Αφετηρίας')}</span></div><div class="irow"><s></s></div>`, tr('Κατέβα στη λίστα και πάτα «Προσθήκη στην οθόνη Αφετηρίας».'), tr('Δεν το βλέπεις; Στο τέλος της λίστας πάτα «Επεξεργασία ενεργειών» και πρόσθεσέ το.'))}
      ${step(3, `<div class="iadd"><img src="icons/apple-180.png" alt=""><span>Trip Companion</span><em>${tr('Προσθήκη')}</em></div><div class="irow"><span>${tr('Άνοιγμα ως εφαρμογής Ιστού')}</span><u></u></div>`, tr('Άφησε ανοιχτό το «Άνοιγμα ως εφαρμογής Ιστού» και πάτα «Προσθήκη».'), tr('Μετά άνοιξέ τη από το νέο εικονίδιο. Την πρώτη φορά με internet, για να κατέβει ολόκληρη.'))}
      </ol>
      <div class="pad"><button class="btn wide" type="button" data-act="instno">${tr('Όχι τώρα')}</button><p class="muted">${tr('Τις οδηγίες τις ξαναβρίσκεις στις Ρυθμίσεις.')}</p></div>`;
  }
  // the first screen: what stays where, whether it opens without internet, and a way back from a backup
  function line(on = A?.view === 'new') {
    const v = A?.$('#v-new');
    if (!v || !on) return;
    v.querySelector('#webnew')?.remove();
    const st = {
      no: '',
      getting: tr('Κατεβαίνει για χρήση χωρίς internet. Κράτησέ την ανοιχτή λίγο.'),
      yes: tr('Ανοίγει και χωρίς internet.'),
      failed: tr('Δεν κατέβηκε ακόμα για χρήση χωρίς internet. Θα ξαναδοκιμάσει μόνη της.')
    }[kept];
    const first = !A.S.get('tc.trips', []).length;
    const L = [
      wantsInstall()
        ? `<a class="golink" href="#install"><b>${tr('Βάλ’ τη πρώτα στην οθόνη Αφετηρίας')}</b><span>${tr('Τρία βήματα. Αλλιώς τα ταξίδια σου μπορεί να σβηστούν.')}</span></a>`
        : '',
      first
        ? `<button class="golink" type="button" data-act="bkrestore"><b>${tr('Έχω αντίγραφο ασφαλείας')}</b><span>${P.ios ? tr('Από άλλο κινητό ή από το Safari.') : tr('Από άλλο κινητό ή υπολογιστή.')}</span></button>`
        : '',
      first
        ? `<p class="muted">${tr('Τα ταξίδια μένουν μόνο σε αυτή τη συσκευή. Αν σβήσεις την εφαρμογή, χάνονται: κράτα αντίγραφο.')} ${st}</p>`
        : ''
    ].join('');
    if (L) v.querySelector('.hero').insertAdjacentHTML('afterend', `<div class="pad" id="webnew">${L}</div>`);
  }

  window.TCWeb = {
    get update() {
      return next;
    },
    get offline() {
      return kept;
    },
    wantsInstall,
    due,
    // one line on the Tools tab
    remind: () =>
      due()
        ? `<a class="bkremind" href="#backup"><span>${tr('Έχεις καινούργια πράγματα χωρίς αντίγραφο')}</span><i>${tr('Κράτα ένα')} ›</i></a>`
        : '',
    saved() {
      A.S.set('tc.bkw', weigh());
      A.S.del('tc.bksnooze');
    },
    note: () =>
      `<p class="muted">${persisted ? tr('Ο browser κρατά τα δεδομένα σου μόνιμα.') : tr('Αν γεμίσει το κινητό, ο browser μπορεί να σβήσει τα δεδομένα σου.')} ${tr('Αν σβήσεις την εφαρμογή, χάνονται.')}</p>`
  };
  (window.TCX = window.TCX || []).push({
    init(api) {
      A = api;
      if (P.installed) document.documentElement.classList.add('pwa');
      // Safari would grey out our own kinds of files
      if (P.ios) A.$('#impfile')?.removeAttribute('accept');
      if (wantsInstall() && !A.S.get('tc.inst', 0) && /^#?(new|today)?$/.test(location.hash))
        location.hash = '#install';
      const go = () => {
        start();
        persist();
      };
      window.TCBoot ? TCBoot.after(go) : go();
      addEventListener('online', start);
      document.addEventListener('visibilitychange', () => document.hidden || start());
    },
    saved() {
      if (!persisted) persist();
    },
    route(v) {
      if (v === 'new') line(true);
    },
    todayAfter() {
      A.$('#bkask')?.remove();
      if (due())
        A.$('#today').insertAdjacentHTML(
          'beforeend',
          `<div class="pad" id="bkask"><p><b>${tr('Έχεις καινούργια πράγματα χωρίς αντίγραφο')}</b></p><p class="muted">${tr('Μένουν μόνο σε αυτή τη συσκευή. Ένα αρχείο τα σώζει όλα.')}</p><div class="btns"><a class="btn pri" href="#backup">${tr('Κράτα αντίγραφο')}</a><button class="btn" type="button" data-act="bklater">${tr('Αργότερα')}</button></div></div>`
        );
    },
    views: {install: Object.assign(install, {noTrip: true})},
    click(t, ds) {
      if (ds.act === 'webupd') {
        t.disabled = true;
        update().finally(() => (t.disabled = false));
        return true;
      }
      if (ds.act === 'bklater') {
        const n = A.S.get('tc.bksnooze', {n: 0}).n + 1;
        A.S.set('tc.bksnooze', {n, at: TCClock.real() + (n > 1 ? 7 : 3) * DAY});
        A.$('#bkask')?.remove();
        return true;
      }
      if (ds.act === 'instno') {
        A.S.set('tc.inst', TCClock.real());
        location.hash = A.T ? '#today' : '#new';
        start();
        return true;
      }
      if (ds.act === 'instcopy') {
        A.copyText(location.href.split('#')[0]).then(ok =>
          A.toast(ok ? tr('Αντιγράφηκε') : location.href.split('#')[0])
        );
        return true;
      }
      return false;
    },
    _test: {weigh, changed, due, inApp}
  });
})();

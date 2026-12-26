/* Trip Companion — what only the web app needs (iPhone: Safari → Add to Home Screen). Inside the Android app this file does nothing.
   · sw.js (written by build-web.js) keeps the whole app for use without internet; a new version waits until «Ενημέρωση» is tapped
   · #install: a big button, and how to add it to the home screen, only on an iPhone and only while it is not there. No page can add itself
     there (Safari has no such command), so the button opens a guide whose arrow points at Safari's own button; #instbar keeps it at hand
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
  // an Android phone that opened the page: the real app is a download away
  const droid = () => /Android/.test(navigator.userAgent) && !P.installed && !TCClock.on;
  async function apk() {
    if (A.S.get('tc.trips', []).length) {
      const c = await A.choose(
        tr('Κατέβασε την εφαρμογή'),
        tr('Όσα έγραψες εδώ δεν περνούν μόνα τους στην εφαρμογή. Κράτα πρώτα αντίγραφο, και εκεί άνοιξε Ρυθμίσεις → Αντίγραφο ασφαλείας.'),
        [
          ['bk', tr('Κράτα αντίγραφο')],
          ['get', tr('Κατέβασε την εφαρμογή')]
        ]
      );
      if (c === 'bk') location.hash = '#backup';
      if (c !== 'get') return;
    }
    const a = document.createElement('a');
    a.href = window.TCLinks.apk;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
  }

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
  // where the browser's own share button is: Safari 26 hides it behind ••• at the bottom right, older ones have it at the bottom in the middle,
  // an iPad at the top right. Chrome: left of the address on an upright iPhone, right of it on its side and in older versions (seen in Chromium's
  // toolbar_view_controller.mm, Dec 2026); its bar may also be at the bottom, and no page can tell. In any other browser we do not know
  function spot(ua = navigator.userAgent, touch = navigator.maxTouchPoints, wide = innerWidth > innerHeight) {
    if (/CriOS/.test(ua)) return {at: /iPhone|iPod/.test(ua) && !wide ? 'tl' : 'tr', chrome: true};
    if (/FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\//.test(ua)) return {at: ''};
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return {at: 'tr'};
    return +(/Version\/(\d+)/.exec(ua)?.[1] || 0) >= 26 ? {at: 'br', dots: true} : {at: 'bc'};
  }
  // what to tap first, and where to look when it is not there
  const FIRST = {
    tl: () => tr('Πάτα το τετράγωνο με το βέλος, αριστερά από τη διεύθυνση.'),
    tr: () => tr('Πάτα το τετράγωνο με το βέλος, πάνω δεξιά.'),
    bc: () => tr('Πάτα το τετράγωνο με το βέλος, κάτω στη μέση.'),
    '': () => tr('Πάτα «Κοινή χρήση» στο μενού του browser.')
  };
  const ELSE = {
    tl: () => tr('Δεν είναι εκεί; Κοίτα δεξιά από τη διεύθυνση, ή κάτω αν έχεις εκεί τη διεύθυνση.'),
    tr: () => tr('Δεν είναι εκεί; Κοίτα αριστερά από τη διεύθυνση, ή κάτω αν έχεις εκεί τη διεύθυνση.')
  };
  const shut = () => document.querySelector('.iguide')?.remove();
  function guide() {
    shut();
    const {at, dots, chrome} = spot(),
      arrow = at ? `<div class="garr" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v17M5 13l7 7 7-7"/></svg></div>` : '',
      first = dots
        ? tr('Πάτα ••• κάτω δεξιά και μετά «Κοινή χρήση».')
        : FIRST[at]() + (chrome ? `<small>${ELSE[at]()}</small>` : '');
    const row = (n, pic, t) => `<li><b class="num">${n}</b><i aria-hidden="true">${pic}</i><span>${t}</span></li>`;
    const el = document.createElement('div');
    el.className = at ? `iguide g${at}` : 'iguide';
    el.innerHTML = `<div class="gbox" role="dialog" aria-label="${tr('Βάλ’ τη στην οθόνη Αφετηρίας')}">
      <div class="phead"><b>${tr('Τρία πατήματα')}</b><button type="button" class="px" data-act="instx" aria-label="${tr('Κλείσιμο')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <ol>${row(1, dots ? '•••' : SHARE, first)}${row(2, PLUS, tr('Κατέβα στη λίστα και πάτα «Προσθήκη στην οθόνη Αφετηρίας».'))}${row(3, '<img src="icons/apple-180.png" alt="">', tr('Άφησε ανοιχτό το «Άνοιγμα ως εφαρμογής Ιστού» και πάτα «Προσθήκη».'))}</ol>
      <div class="gbtn"><button class="btn wide" type="button" data-act="instdone">${tr('Το έβαλα')}</button></div>${arrow}</div>`;
    document.body.append(el);
  }
  // at hand on every main screen, until it is there or the × is tapped (then after three days)
  const TABS = ['new', 'trips', 'today', 'moves', 'map', 'money', 'tools', 'library'];
  const bars = (v = A.view) => (wantsInstall() || droid()) && TABS.includes(v) && TCClock.real() > A.S.get('tc.instz', 0);
  function bar(v) {
    const on = !!A && bars(v),
      el = A?.$('#instbar');
    if (!el || el.hidden === !on) return;
    el.hidden = !on;
    el.innerHTML = on
      ? `<button type="button" data-act="instgo"${droid() ? ' data-net' : ''}><img src="icons/apple-180.png" alt=""><span><b>${droid() ? tr('Έχεις Android; Κατέβασε την εφαρμογή') : tr('Βάλ’ τη στην οθόνη Αφετηρίας')}</b><small>${droid() ? tr('Με ειδοποιήσεις και widget.') : tr('Σαν κανονική εφαρμογή, και χωρίς internet.')}</small></span></button><button type="button" class="x" data-act="instlater" aria-label="${tr('Όχι τώρα')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`
      : '';
  }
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
    // the first step as it looks in the browser that is open
    const {at, dots, chrome} = spot(),
      known = /^(tl|tr)$/.test(at),
      sq = `<i class="on">${SHARE}</i>`,
      one = known
        ? step(
            1,
            `<div class="ibar">${at === 'tl' ? sq : '<i>‹</i>'}<span>${host}</span>${at === 'tl' ? '<b>•••</b>' : sq}</div>`,
            FIRST[at](),
            chrome ? ELSE[at]() : ''
          )
        : at || dots || inApp()
          ? step(
              1,
              `<div class="ibar"><i>‹</i><span>${host}</span><em>•••</em></div><div class="irow on">${SHARE}<span>${tr('Κοινή χρήση')}</span></div>`,
              tr('Πάτα ••• και μετά «Κοινή χρήση».'),
              tr('Αν βλέπεις κατευθείαν το τετράγωνο με το βέλος, πάτα αυτό.')
            )
          : step(
              1,
              `<div class="irow"><s></s></div><div class="irow on">${SHARE}<span>${tr('Κοινή χρήση')}</span></div><div class="irow"><s></s></div>`,
              FIRST[''](),
              tr('Αν βλέπεις κατευθείαν το τετράγωνο με το βέλος, πάτα αυτό.')
            );
    const why = `<p>${tr('Μέσα στον browser τα ταξίδια σου μπορεί να σβηστούν αν δεν το ανοίξεις για 7 μέρες. Από την οθόνη Αφετηρίας μένουν, και η εφαρμογή ανοίγει χωρίς internet.')}</p>
      <p><b>${has ? tr('Όσα έγραψες εδώ δεν περνούν μόνα τους εκεί. Κράτα πρώτα αντίγραφο, και στη νέα εφαρμογή πάτα «Έχω αντίγραφο ασφαλείας».') : tr('Κάν’ το πριν φτιάξεις ταξίδι: όσα γράψεις εδώ δεν περνούν μόνα τους εκεί.')}</b></p>
      ${has ? `<div class="btns"><a class="btn" href="#backup">${tr('Κράτα αντίγραφο')}</a></div>` : ''}`;
    const cta = inApp() ? '' : `<div class="pad icta"><img src="icons/apple-180.png" alt=""><button class="btn pri wide" type="button" data-act="instgo">${tr('Βάλ’ τη στην οθόνη Αφετηρίας')}</button><button class="btn wide" type="button" data-act="instno">${tr('Όχι τώρα')}</button></div>`;
    // trips already written here: first how to take them along
    el.innerHTML = `
      ${has ? '<div class="pad">' + why + '</div>' + cta : cta + '<div class="pad">' + why + '</div>'}
      ${
        inApp()
          ? `<div class="pad"><div class="note"><p>${tr('Αυτή η σελίδα άνοιξε μέσα σε άλλη εφαρμογή. Αντίγραψε τη διεύθυνση και άνοιξέ την στο Safari.')}</p><div class="btns"><button class="btn pri" type="button" data-act="instcopy">${tr('Αντιγραφή διεύθυνσης')}</button></div></div></div>`
          : ''
      }
      <ol class="inst">
      ${one}
      ${step(2, `<div class="irow"><s></s></div><div class="irow on">${PLUS}<span>${tr('Προσθήκη στην οθόνη Αφετηρίας')}</span></div><div class="irow"><s></s></div>`, tr('Κατέβα στη λίστα και πάτα «Προσθήκη στην οθόνη Αφετηρίας».'), tr('Δεν το βλέπεις; Στο τέλος της λίστας πάτα «Επεξεργασία ενεργειών» και πρόσθεσέ το.'))}
      ${step(3, `<div class="iadd"><img src="icons/apple-180.png" alt=""><span>Trip Companion</span><em>${tr('Προσθήκη')}</em></div><div class="irow"><span>${tr('Άνοιγμα ως εφαρμογής Ιστού')}</span><u></u></div>`, tr('Άφησε ανοιχτό το «Άνοιγμα ως εφαρμογής Ιστού» και πάτα «Προσθήκη».'), tr('Μετά άνοιξέ τη από το νέο εικονίδιο. Την πρώτη φορά με internet, για να κατέβει ολόκληρη.'))}
      </ol>
      <div class="pad">${inApp() ? `<button class="btn wide" type="button" data-act="instno">${tr('Όχι τώρα')}</button>` : ''}<p class="muted">${tr('Τις οδηγίες τις ξαναβρίσκεις στις Ρυθμίσεις.')}</p></div>`;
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
      wantsInstall() && !bars('new')
        ? `<a class="golink" href="#install"><b>${tr('Βάλ’ τη πρώτα στην οθόνη Αφετηρίας')}</b><span>${tr('Τρία βήματα. Αλλιώς τα ταξίδια σου μπορεί να σβηστούν.')}</span></a>`
        : '',
      droid() && !bars('new')
        ? `<button class="golink" type="button" data-act="instgo" data-net><b>${tr('Έχεις Android; Κατέβασε την εφαρμογή')}</b><span>${tr('Με ειδοποιήσεις και widget.')}</span></button>`
        : '',
      first
        ? `<button class="golink" type="button" data-act="bkrestore"><b>${tr('Έχω αντίγραφο ασφαλείας')}</b><span>${P.ios ? tr('Από άλλο κινητό ή από τον browser.') : tr('Από άλλο κινητό ή υπολογιστή.')}</span></button>`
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
    droid,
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
      // no zoom of the whole page (style.css says it too): Safari ignores the viewport line for two fingers
      document.addEventListener('gesturestart', e => e.preventDefault(), {passive: false});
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
      shut();
      bar(v);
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
      if (ds.act === 'instgo' && droid()) return apk(), true;
      if (ds.act === 'instgo') {
        // trips already written here do not go along: the page says so first, with the backup
        if (A.view !== 'install' && (inApp() || A.S.get('tc.trips', []).length)) location.hash = '#install';
        else guide();
        return true;
      }
      if (ds.act === 'instx') return shut(), true;
      if (ds.act === 'instlater') {
        A.S.set('tc.instz', TCClock.real() + 3 * DAY);
        bar();
        line();
        return true;
      }
      if (ds.act === 'instdone') {
        A.$('.iguide .gbox').innerHTML = `<div class="gok"><img src="icons/apple-180.png" alt=""><p><b>${tr('Τώρα άνοιξέ τη από το κόκκινο εικονίδιο στην οθόνη Αφετηρίας.')}</b><small>${tr('Την πρώτη φορά με internet, για να κατέβει ολόκληρη.')}</small></p></div><div class="gbtn"><button class="btn pri wide" type="button" data-act="instx">${tr('Εντάξει')}</button></div>`;
        A.S.set('tc.instz', TCClock.real() + 30 * DAY);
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
    _test: {weigh, changed, due, inApp, spot}
  });
})();

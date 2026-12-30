/* Dromolo — what only the web app needs (iPhone: Safari → Add to Home Screen). Inside the Android app this file does nothing.
   · sw.js (written by build-web.js) keeps the whole app for use without internet; a new version waits until «Ενημέρωση» is tapped
   · how to add it to the home screen, only on an iPhone and only while it is not there. No page can add itself there (Safari has no such
     command). One step at a time, the same in the window (guide) and on the page #install: first which button there is — the owner of the
     phone chooses where Safari keeps it, and no page can tell — and «I don't see it» shows the next possible one. It is asked for when a trip
     is about to be made or kept (gate), not at the door
   · an Android phone: the download, with where the file went and a plain link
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
  // came from the page with the old name and address, which was empty there. On an iPhone Safari and the icon keep different things: the trips
  // may be in the old icon, and only it can hand them over
  const OLDPAGE = 'tc.fromold';
  if (/[?&]tc\b/.test(location.search)) {
    try {
      localStorage.setItem(OLDPAGE, '1');
      history.replaceState(null, '', location.pathname + location.hash);
    } catch (e) {}
  }
  const inApp = () => !!window.TCInApp?.is();
  const wantsInstall = () => P.ios && !P.installed && !TCClock.on && !inApp(); // (inside another app it cannot be added: f-inapp.js)
  // an Android phone that opened the page: the real app is a download away
  const droid = () => /Android/.test(navigator.userAgent) && !P.installed && !TCClock.on;
  async function apk() {
    if ((await window.TCInApp?.ask('get')) === '') return;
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
    a.href = window.TCLinks.android;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
    const row = (n, s) => `<li><b class="num">${n}</b><span>${s}</span></li>`;
    window.TCWin.open({
      kind: 'info',
      icon: 'down',
      title: tr('Η λήψη ξεκινά'),
      cls: 'choose getapk',
      html: `<ol>${row(1, tr('Άνοιξε τις «Λήψεις» του κινητού.'))}${row(2, `${tr('Πάτα το αρχείο')} <b>${A.esc(a.href.split('/').pop())}</b>`)}${row(3, tr('Πάτα «Εγκατάσταση».'))}</ol>
      <div class="wact"><a class="btn wide" href="${A.esc(a.href)}" rel="noopener">${tr('Δεν ξεκίνησε; Κατέβασέ την από εδώ')}</a><button class="btn wide pri" type="button" data-c="">${tr('Εντάξει')}</button></div>`
    });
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
    if (first && kept === 'yes' && asked) A.done(tr('Έτοιμη: ανοίγει και χωρίς internet.'));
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
    if (wantsInstall() && !A.S.get('tc.inst', 0) && !A.T) return; // it will be downloaded by the installed app, not twice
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
      n.e += [].concat(g('tc.exp.' + id, [])).length;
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
  const DOTS = '<svg viewBox="0 0 24 24" class="dots" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>',
    LINES = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>';
  // Which button opens the way there, most likely first. From Apple's iPhone User Guide (Dec 2026):
  // · iOS 27, «Turn a website into an app»: layout Compact = the Page Menu (lines, left in the address) → Share; Bottom or Top = Share itself
  // · iOS 26, same page: Compact = ••• → Share; Bottom or Top = Share itself
  // · up to 18: Share itself, in the middle of the bar below while the phone is upright: the only place that is sure, so the only arrow
  // · iPad: Share itself, or in the menu. Chrome (Google Help): Share next to the address, which may be above or below. Others: their menu
  function spot(ua = navigator.userAgent, touch = navigator.maxTouchPoints, wide = innerWidth > innerHeight) {
    if (/CriOS/.test(ua)) return {ways: ['sq'], near: true};
    if (/FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|YaBrowser|Brave/.test(ua)) return {ways: ['sq', 'menu']};
    const v = +(/Version\/(\d+)/.exec(ua)?.[1] || 0);
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return {ways: v >= 26 ? ['sq', 'dots', 'lines'] : ['sq'], pad: true};
    if (v >= 27) return {ways: ['lines', 'sq', 'dots']};
    if (v >= 26 || !v) return {ways: ['dots', 'sq', 'lines']};
    return {ways: ['sq'], ...(wide ? {} : {at: 'bc'})};
  }
  const WAY = {
    sq: [SHARE, () => tr('Βλέπεις το τετράγωνο με το βέλος;')],
    dots: [DOTS, () => tr('Βλέπεις τρεις τελείες;')],
    lines: [LINES, () => tr('Βλέπεις γραμμές δίπλα στη διεύθυνση;')],
    menu: [LINES, () => tr('Βλέπεις το μενού του browser;')]
  };
  // step: find (which button) → share (when it opened a menu) → add → last → done; safari = none of them was there, hint = the row is hidden
  const at = {step: 'find', i: 0};
  function card() {
    const {ways, at: where, near} = spot(),
      way = ways[at.i] || ways[0],
      row = (pic, s, on = true) => `<div class="irow${on ? ' on' : ''}">${pic}<span>${s}</span></div>`,
      dim = '<div class="irow"><s></s></div>',
      two = (a, la, b, lb) =>
        `<div class="btns"><button class="btn pri wide" type="button" data-ig="${a}">${la}</button>${b ? `<button class="btn wide" type="button" data-ig="${b}">${lb}</button>` : ''}</div>`,
      found = tr('Το βρήκα'),
      no = tr('Δεν το βλέπω');
    const S = {
      find: () => [
        1,
        `<div class="ibig">${WAY[way][0]}</div>`,
        WAY[way][1](),
        where ? tr('Κάτω στη μέση.') : near ? tr('Δίπλα στη διεύθυνση, πάνω ή κάτω.') : '',
        two(way === 'sq' ? 'add' : 'share', found, 'next', no)
      ],
      share: () => [1, dim + row(SHARE, tr('Κοινή χρήση')) + dim, tr('Πάτα το, και μετά «Κοινή χρήση».'), '', two('add', found, 'next', no)],
      add: () => [
        2,
        dim + row(PLUS, tr('Προσθήκη στην οθόνη Αφετηρίας')) + dim,
        way === 'sq' ? tr('Πάτα το, και μετά «Προσθήκη στην οθόνη Αφετηρίας».') : tr('Στη λίστα: «Προσθήκη στην οθόνη Αφετηρίας».'),
        tr('Είναι πιο κάτω στη λίστα.'),
        two('last', found, 'hint', no)
      ],
      hint: () => [
        2,
        row(DOTS, tr('Περισσότερα'), false) + dim + row('', tr('Επεξεργασία ενεργειών')),
        tr('Στο τέλος πάτα «Επεξεργασία ενεργειών» και πρόσθεσέ το.'),
        tr('Αν βλέπεις «Περισσότερα», πάτα πρώτα αυτό.'),
        two('last', found, 'safari', no)
      ],
      last: () => [
        3,
        `<div class="iadd"><img src="icons/apple-180.png" alt=""><span>Dromolo</span><em>${tr('Προσθήκη')}</em></div><div class="irow"><span>${tr('Άνοιγμα ως εφαρμογής Ιστού')}</span><u></u></div>`,
        tr('Πάτα «Προσθήκη».'),
        '',
        two('done', tr('Το έβαλα'))
      ],
      done: () => [
        '',
        '<div class="ibig"><img src="icons/apple-180.png" alt=""></div>',
        tr('Άνοιξέ τη από το νέο εικονίδιο.'),
        tr('Την πρώτη φορά με internet, για να κατέβει ολόκληρη.'),
        two('end', tr('Εντάξει'))
      ],
      safari: () => [
        '',
        `<div class="ibig">${window.TCWin.svg('M12 3a9 9 0 100 18 9 9 0 000-18zM15.5 8.5l-2 5-5 2 2-5z')}</div>`,
        tr('Άνοιξε τη σελίδα στο Safari.'),
        tr('Αντίγραψε τη διεύθυνση, άνοιξε το Safari και επικόλλησέ τη εκεί.'),
        two('copy', tr('Αντιγραφή διεύθυνσης'), 'start', tr('Από την αρχή'))
      ]
    };
    const [n, pic, t, small, buttons] = S[at.step]();
    return `<div class="ifind" data-step="${at.step}" data-way="${way}"><div class="ipic" aria-hidden="true">${pic}</div><p class="isay">${n ? `<b class="num">${n}</b>` : ''}<span aria-live="polite">${t}${small ? `<small>${small}</small>` : ''}</span></p>${buttons}${at.step === 'find' && at.i ? `<button class="iahere" type="button" data-ig="safari">${tr('Δεν τα βλέπεις αυτά; Άνοιξε τη σελίδα στο Safari')}</button>` : ''}</div>`;
  }
  function turn(k, el) {
    if (k === 'copy') return void (window.TCInApp ? TCInApp.address(el.querySelector('.isay')) : 0);
    if (k === 'end') {
      at.step = 'find';
      at.i = 0;
      return gw ? shut() : void (location.hash = A.T ? '#today' : '#new');
    }
    if (k === 'next') {
      at.step = at.i + 1 < spot().ways.length ? 'find' : 'safari';
      if (at.step === 'find') at.i++;
    } else if (k === 'start') {
      at.step = 'find';
      at.i = 0;
    } else at.step = k;
    if (k === 'done') A.S.set('tc.instz', TCClock.real() + 30 * DAY);
    const p = el.parentElement;
    p.innerHTML = card();
    arrow();
    window.TCMotion?.slideIn?.(p.firstElementChild);
    p.querySelector('.isay')?.scrollIntoView?.({block: 'nearest'});
  }
  let gw = null;
  const shut = () => gw?.close('');
  // it points only where the place is sure, and only at the first step
  function arrow() {
    if (!gw) return;
    gw.el.querySelector('.garr')?.remove();
    if (spot().at && at.step === 'find' && !at.i)
      gw.el.insertAdjacentHTML('beforeend', '<div class="garr" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v17M5 13l7 7 7-7"/></svg></div>');
  }
  // the box hangs from the top: the menus of the browser open from below
  function guide() {
    shut();
    at.step = 'find';
    at.i = 0;
    const me = (gw = window.TCWin.open({
      kind: 'info',
      icon: 'down',
      title: tr('Βάλ’ τη στην οθόνη Αφετηρίας'),
      cls: 'iguide',
      drag: false,
      html: `<div>${card()}</div>`
    }));
    me.onclose = () => gw === me && (gw = null);
    arrow();
  }
  // Before a trip is made or kept in the browser of an iPhone: said once, before anything is typed. → true = goes on in here
  async function gate() {
    if (inApp()) return (await window.TCInApp.ask('new')) === 'here';
    if (!wantsInstall() || A.S.get('tc.inst', 0)) return true;
    const v = await A.choose(tr('Βάλ’ τη πρώτα στην οθόνη Αφετηρίας'), tr('Εδώ το ταξίδι σου μπορεί να σβηστεί, και δεν περνά μόνο του στην εφαρμογή.'), [
      ['how', tr('Δείξε μου πώς')],
      ['here', tr('Συνέχεια εδώ')]
    ]);
    if (v === 'how') guide();
    if (v !== 'here') return false;
    A.S.set('tc.inst', TCClock.real());
    start();
    return true;
  }
  // a line on top, only where it matters: trips that may be lost here, an app to download, a page inside another app
  const bars = (v = A.view) =>
    TCClock.real() > A.S.get('tc.instz', 0) &&
    (inApp() ? ['new', 'trips', 'today'].includes(v) && TCInApp.stay : wantsInstall() ? v === 'today' && !!A.T : droid() && ['new', 'today'].includes(v));
  function bar(v = A?.view) {
    const on = !!A && bars(v),
      el = A?.$('#instbar');
    if (!el || el.hidden === !on) return;
    el.hidden = !on;
    const [act, b, s] = inApp()
      ? ['iago', tr('Άνοιξέ την στον browser σου'), tr('Εδώ τα ταξίδια σου μένουν μέσα σε άλλη εφαρμογή.')]
      : droid()
        ? ['instgo', tr('Έχεις Android; Κατέβασε την εφαρμογή'), tr('Με ειδοποιήσεις και widget.')]
        : ['instgo', tr('Βάλ’ τη στην οθόνη Αφετηρίας'), tr('Εδώ το ταξίδι σου μπορεί να σβηστεί.')];
    el.innerHTML = on
      ? `<button type="button" data-act="${act}"${droid() ? ' data-net' : ''}><img src="icons/apple-180.png" alt=""><span><b>${b}</b><small>${s}</small></span></button><button type="button" class="x" data-act="instlater" aria-label="${tr('Όχι τώρα')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`
      : '';
  }
  function install() {
    const el = A.$('#installbody');
    if (!el) return;
    if (inApp()) {
      el.innerHTML = `<div class="pad"><p>${tr('Αυτή η σελίδα άνοιξε μέσα σε άλλη εφαρμογή. Εκεί δεν μπαίνει στην οθόνη Αφετηρίας.')}</p><div class="btns"><button class="btn pri wide" type="button" data-act="iago">${tr('Άνοιξέ την στον browser σου')}</button></div></div>`;
      return;
    }
    if (P.installed || !P.ios) {
      el.innerHTML = `<div class="pad"><p>${tr('Η εφαρμογή είναι ήδη στην οθόνη Αφετηρίας.')}</p></div>`;
      return;
    }
    const has = A.S.get('tc.trips', []).length;
    at.step = 'find';
    at.i = 0;
    // trips already written here: first how to take them along
    el.innerHTML = `${
      has
        ? `<div class="pad"><p><b>${tr('Όσα έγραψες εδώ δεν περνούν μόνα τους εκεί. Κράτα πρώτα αντίγραφο, και στη νέα εφαρμογή πάτα «Έχω αντίγραφο ασφαλείας».')}</b></p><div class="btns"><a class="btn wide" href="#backup">${tr('Κράτα αντίγραφο')}</a></div></div>`
        : ''
    }<div class="pad">${card()}</div>
      <div class="pad"><p class="muted">${tr('Μέσα στον browser τα ταξίδια σου μπορεί να σβηστούν αν δεν το ανοίξεις για 7 μέρες. Από την οθόνη Αφετηρίας μένουν, και η εφαρμογή ανοίγει χωρίς internet.')}</p><div class="btns"><button class="btn wide" type="button" data-act="instno">${tr('Όχι τώρα')}</button></div></div>`;
  }
  // the first screen: what stays where, whether it opens without internet, and a way back from a backup
  function line(on = A?.view === 'new') {
    const v = A?.$('#v-new');
    if (!v || !on) return;
    const st = {
      no: '',
      getting: tr('Κατεβαίνει για χρήση χωρίς internet. Κράτησέ την ανοιχτή λίγο.'),
      yes: tr('Ανοίγει και χωρίς internet.'),
      failed: tr('Δεν κατέβηκε ακόμα για χρήση χωρίς internet. Θα ξαναδοκιμάσει μόνη της.')
    }[kept];
    const row = (a, b, s) => `<${a}><b>${b}</b><span>${s}</span></${a.split(' ')[0]}>`;
    if (P.ios) v.querySelector('#newbk span').textContent = tr('Από άλλο κινητό, υπολογιστή ή το Trip Companion.');
    v.querySelector('#webnew').innerHTML = [
      P.ios && !P.installed && A.S.get(OLDPAGE, 0)
        ? `<p class="pad" id="fromold"><b>${tr('Είχες το Trip Companion στην οθόνη Αφετηρίας;')}</b> ${tr('Τα ταξίδια σου είναι ακόμα εκεί. Άνοιξέ το από το παλιό εικονίδιο: σου δείχνει πώς έρχονται εδώ.')}</p>`
        : '',
      wantsInstall() ? row('a class="golink" href="#install"', tr('Βάλ’ τη στην οθόνη Αφετηρίας'), tr('Αλλιώς τα ταξίδια σου μπορεί να σβηστούν.')) : '',
      droid() && !bars('new') ? row('button class="golink" type="button" data-act="instgo" data-net', tr('Έχεις Android; Κατέβασε την εφαρμογή'), tr('Με ειδοποιήσεις και widget.')) : '',
      st && !A.S.get('tc.trips', []).length ? `<p class="muted pad">${st}</p>` : ''
    ].join('');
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
    bar: () => bar(),
    gate,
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
      // a way to a new trip, or a ready one kept as mine: first where it will be written
      let pass = false;
      document.addEventListener(
        'click',
        e => {
          const t = e.target.closest?.('[data-libadd], a[href="#wizard"], a[href="#import"], a[href="#ai"], a[href="#voice"], #v-new [data-act="bkrestore"]');
          if (!t || pass || e.defaultPrevented || (!inApp() && (!wantsInstall() || A.S.get('tc.inst', 0)))) return;
          e.preventDefault();
          e.stopPropagation();
          gate().then(y => {
            if (!y) return;
            pass = true;
            t.click();
            pass = false;
          });
        },
        true
      );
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
      if (!reg) start();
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
      if (ds.ig) return turn(ds.ig, t.closest('.ifind')), true;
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
        if (A.view !== 'install' && A.S.get('tc.trips', []).length) location.hash = '#install';
        else guide();
        return true;
      }
      if (ds.act === 'instlater') {
        A.S.set('tc.instz', TCClock.real() + 3 * DAY);
        bar();
        line();
        return true;
      }
      if (ds.act === 'instno') {
        A.S.set('tc.inst', TCClock.real());
        location.hash = A.T ? '#today' : '#new';
        start();
        return true;
      }
      return false;
    },
    _test: {weigh, changed, due, inApp, spot, gate}
  });
})();

/* Dromolo — the page opened inside another app (LinkedIn, Instagram, Facebook, Messenger, X, TikTok, any WebView). Only the web page; in the
   Android app and on the Home Screen this file does nothing.
   There a download may do nothing, and what is written stays inside that app: Chrome or Safari never see it. So a big window comes before
   everything else: open it in the browser, copy the address, or stay. After «stay» it is quiet for this visit, except when a download or
   a new trip is asked for; a line on top stays as a reminder.
   Some apps (Telegram on an iPhone, all that use Safari's own window) look exactly like Safari. That is not guessed: the guide of the iPhone
   (f-web.js) says «don't you see these? open the page in Safari».
   window.TCInApp = {is, find, ask, open, address}. */
(() => {
  const P = window.TCPlat;
  if (!P || P.native) return;
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const HERE = location.href; // the whole address as it came, before a screen of ours changed its end
  // what those apps write into the name of the browser
  const APP = /FBAN|FBAV|FB_IAB|MetaIAB|\bInstagram|\bBarcelona|\bThreads\b|LinkedInApp|\bTwitter|musical_ly|\btrill_|BytedanceWebview|TikTok|\bSnapchat|\bLine\/|MicroMessenger|\bWAiOS\/|\bWA4A\/|\[?Pinterest\/|\bReddit\/|\bGSA\//i;
  // real browsers that are drawn by a WebView, or say something close to the above
  const REAL = /CriOS|FxiOS|EdgiOS|EdgA\/|OPiOS|OPT\/|OPR\/|SamsungBrowser|Firefox|DuckDuckGo|YaBrowser|Brave|Vivaldi|MiuiBrowser|HuaweiBrowser|Puffin|Focus\//i;
  function find(ua, {installed = false, tg = false, touch = 0} = {}) {
    if (installed) return false;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
    if (!ios && !/Android/.test(ua)) return false;
    if (APP.test(ua) || tg) return true;
    if (REAL.test(ua)) return false;
    return ios ? !/Safari\//.test(ua) : /;\s*wv\)/.test(ua);
  }
  const is = () =>
    !window.TCClock?.on &&
    find(navigator.userAgent, {
      installed: P.installed,
      tg: ['TelegramWebview', 'TelegramWebviewProxy', 'TelegramWebviewProxyProto'].some(k => k in window),
      touch: navigator.maxTouchPoints
    });

  let A,
    w = null,
    stay = false, // in this visit
    again = {};
  try {
    stay = sessionStorage.getItem('tc.here') === '1';
  } catch (e) {}
  const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
  const DOTS = P.ios ? 'M5 12h.01M12 12h.01M19 12h.01' : 'M12 5v.01M12 12v.01M12 19v.01';
  // the address that asks the phone for its browser
  const out = () =>
    P.ios
      ? 'x-safari-' + HERE
      : `intent://${HERE.replace(/^https?:\/\//, '')}#Intent;scheme=${location.protocol.slice(0, -1)};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.android.chrome;end`;
  function open() {
    const me = w;
    let left = false;
    const gone = () => (left = left || document.hidden);
    document.addEventListener('visibilitychange', gone);
    setTimeout(() => {
      document.removeEventListener('visibilitychange', gone);
      if (!left && me && me === w) how();
    }, 2000);
    go(out());
  }
  let go = u => (location.href = u);
  // it did not open: how it is done from the menu of the other app
  function how() {
    const el = w?.el.querySelector('.iahow');
    if (!el || el.children.length) return;
    el.innerHTML = `<b>${tr('Δεν άνοιξε;')}</b><ol><li><i>${svg(DOTS)}</i><span>${tr('Πάτα τις τρεις τελείες, πάνω ή κάτω.')}</span></li><li><i>${svg('M14 4h6v6M20 4l-9 9M18 14v6H4V6h6')}</i><span>${P.ios ? tr('Πάτα «Άνοιγμα στο Safari» ή «στον browser».') : tr('Πάτα «Άνοιγμα στο Chrome» ή «στον browser».')}</span></li></ol>`;
    window.TCMotion?.slideIn?.(el);
    el.scrollIntoView?.({block: 'nearest'});
  }
  // the address is copied, or stands there to be copied by hand
  async function address(box) {
    const ok = await A.copyText(HERE);
    if (ok) return A.done(tr('Αντιγράφηκε. Άνοιξε τον browser και επικόλλησέ τη.'));
    if (box && !box.querySelector('.iaurl')) {
      box.insertAdjacentHTML('beforeend', `<p class="iaurl"><small>${tr('Κράτα πατημένο για να την αντιγράψεις:')}</small><span></span></p>`);
      box.querySelector('.iaurl span').textContent = HERE;
    } else if (!box) A.toast(HERE);
  }
  // → 'here' = goes on in here, '' = something else was chosen
  function show() {
    const has = A.S.get('tc.trips', []).length;
    w = window.TCWin.open({
      kind: 'info',
      icon: 'warn',
      title: tr('Άνοιξέ την στον browser σου'),
      strip: 'Dromolo',
      cls: 'choose inapp',
      drag: false,
      html: `<div class="wtxt pad"><h2>${tr('Άνοιξέ την στον browser σου')}</h2><p>${tr('Εδώ, μέσα σε άλλη εφαρμογή, η λήψη μπορεί να μη δουλέψει και τα ταξίδια σου δεν θα φαίνονται στο Chrome ή στο Safari.')}</p>${has ? `<p><b>${tr('Έχεις ήδη ταξίδια εδώ. Κράτα πρώτα αντίγραφο.')}</b></p>` : ''}<div class="iahow" aria-live="polite"></div></div>
      <div class="wact">${has ? `<button class="btn wide pri" type="button" data-ia="bk">${tr('Κράτα αντίγραφο')}</button>` : ''}<button class="btn wide${has ? '' : ' pri'}" type="button" data-ia="open">${P.ios ? tr('Άνοιγμα στο Safari') : tr('Άνοιγμα στο Chrome')}</button><button class="btn wide" type="button" data-ia="copy">${tr('Αντιγραφή διεύθυνσης')}</button><button class="iahere" type="button" data-c="here">${tr('Συνέχεια εδώ')}</button></div>`
    });
    const me = w;
    me.stay = true; // (the first screen may still be changing under it)
    me.el.addEventListener('click', e => {
      const k = e.target.closest('[data-ia]')?.dataset.ia;
      if (k === 'open') open();
      if (k === 'copy') address(me.el.querySelector('.wtxt'));
      if (k === 'bk') {
        me.close('bk');
        location.hash = '#backup';
      }
    });
    return me.done.then(v => {
      if (w === me) w = null;
      stay = true;
      try {
        sessionStorage.setItem('tc.here', '1');
      } catch (e) {}
      window.TCWeb?.bar();
      return v === 'bk' ? '' : 'here';
    });
  }
  // before a download, or before a new trip is written: once more (a new trip: once in a visit)
  async function ask(what) {
    if (!is() || (what === 'new' && again.new)) return 'here';
    again[what] = 1;
    return show();
  }
  window.TCInApp = {is, find, ask, show, address, get stay() { return stay; }};
  (window.TCX = window.TCX || []).push({
    init(api) {
      A = api;
      // before every other window: they all wait while one is open
      if (is() && !stay) show();
    },
    click(t, ds) {
      if (ds.act !== 'iago') return false;
      show();
      return true;
    },
    _test: {find, out, set go(f) { go = f; }}
  });
})();

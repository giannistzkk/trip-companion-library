/* Dromolo — reliability (loaded first):
   · window.TCCfg: the addresses of the free services, read from config.json in the public library repo (so a service that
     moves is fixed without a new APK), cached in tc.cfg; every module asks TCCfg.list(name) and tries them in order.
   · rules.json from the same repo (pass brands, compensation, country notes) with its date and official sources: tc.rules.
   · an error log on the phone (tc.log, last 200) and «Send a bug report» through the share sheet — no server.
   · #status: which services answer now; #diag: tries every native function (notification, widget, voice, GPS, QR, video,
     share) and writes ✓ / ✗.
   · «New version available» from the latest release of the public library repo (where every APK is also published). */
// Where the app runs: inside the Android app («native») or in a browser («web»). Everything that only one of them can do asks here.
// where the app is found, for the one who gets it from a friend and for an Android phone that opened the web page
window.TCLinks = {
  web: 'https://dromolo-app.github.io/',
  mail: 'dromolo.app@gmail.com', // (for questions, in the privacy policy. Problem reports go where config.json says)
  android: window.TC_LINK || ''
};
// (what stands between these two marks is taken out of the Google Play version by build-play.js, which gives its own link: TC_LINK)
// github-only {
window.TCLinks.android = 'https://github.com/dromolo-app/trip-library/releases/latest/download/TripPlanner-Dromolo.apk';
// } github-only
window.TCPlat = (() => {
  const ua = navigator.userAgent || '';
  const P = {
    get native() {
      return !!window.Capacitor?.isNativePlatform?.();
    },
    get web() {
      return !P.native;
    },
    // the version of Google Play: updates come only from there (version.js, written by build-play.js)
    get play() {
      return window.TC_STORE === 'play';
    },
    // (an iPad says it is a Mac)
    ios: /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
    // opened from the home screen, not as a page of the browser
    get installed() {
      return navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone)')?.matches;
    }
  };
  if (P.ios && P.web) document.documentElement.classList.add('ios');
  return P;
})();
(() => {
  const LIB = 'https://raw.githubusercontent.com/dromolo-app/trip-library/main/';
  const DEF = {
    overpass: [
      // github-only {
      'https://overpass-api.de/api/interpreter',
      // } github-only
      'https://overpass.kumi.systems/api/interpreter',
      'https://overpass.private.coffee/api/interpreter'
    ],
    wikipedia: ['https://{lang}.wikipedia.org/w/api.php'],
    weather: ['https://api.open-meteo.com/v1/forecast'],
    weatherArchive: ['https://archive-api.open-meteo.com/v1/archive'],
    fx: ['https://api.frankfurter.dev/v1/latest?base=EUR', 'https://open.er-api.com/v6/latest/EUR'],
    tiles: ['https://tiles.openfreemap.org'],
    rail: ['https://routing.openrailrouting.org/route'],
    road: ['https://routing.openstreetmap.de/routed-car/route/v1/driving/'],
    geocode: ['https://photon.komoot.io/api/'],
    gemini: ['https://generativelanguage.googleapis.com/v1beta'],
    groq: ['https://api.groq.com/openai/v1'],
    library: [LIB],
    // github-only {
    releases: ['https://api.github.com/repos/dromolo-app/trip-library/releases/latest']
    // } github-only
  };
  // what each one does for the traveller
  const SAYS = () => ({
    times: tr('Δρομολόγια τρένων'),
    overpass: tr('Μέρη κοντά σου και στάσεις'),
    wikipedia: tr('Φωτογραφίες και κείμενα για μέρη'),
    weather: tr('Καιρός'),
    weatherArchive: tr('Τι καιρό κάνει συνήθως'),
    fx: tr('Ισοτιμίες νομισμάτων'),
    tiles: tr('Χάρτης'),
    rail: tr('Διαδρομές τρένων στον χάρτη'),
    road: tr('Διαδρομές λεωφορείων στον χάρτη'),
    geocode: tr('Αναζήτηση τοποθεσιών'),
    library: tr('Βιβλιοθήκη ταξιδιών'),
    releases: tr('Νέες εκδόσεις')
  });
  // a tiny probe per service for the status page (GET, small answer)
  const PROBE = {
    times: u => `${u}/geocode?text=Wien`,
    overpass: u => `${u}?data=${encodeURIComponent('[out:json][timeout:5];node(48.2,16.37,48.201,16.371);out 1;')}`,
    wikipedia: u => u.replace('{lang}', 'en') + '?action=query&meta=siteinfo&format=json&origin=*',
    weather: u => `${u}?latitude=48.2&longitude=16.37&daily=temperature_2m_max&forecast_days=1`,
    weatherArchive: u =>
      `${u}?latitude=48.2&longitude=16.37&start_date=2024-01-01&end_date=2024-01-01&daily=temperature_2m_max`,
    fx: u => u,
    tiles: u => `${u}/planet`,
    rail: u => `${u}?point=48.18,16.37&point=48.2,16.38&profile=all_tracks&calc_points=false`,
    road: u => `${u}16.37,48.2;16.38,48.21?overview=false`,
    geocode: u => `${u}?q=Wien&limit=1`,
    library: u => `${u}index.json`,
    releases: u => u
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
  const cfg = () => get('tc.cfg', null),
    rules = () => get('tc.rules', null);
  // the kept settings came from another address (the library moved): its own addresses are not followed any more
  const moved = () => !!cfg() && cfg().from !== LIB;
  window.TCUpdate = () => upd; // a newer version, when there is one (settings)
  window.TCCfg = {
    list(name) {
      // (config.json is the same for everybody: what the version of Google Play may not ask stays unread)
      if (window.TCPlat.play && /^(releases|transitous)$/.test(name)) return [];
      const c = moved() && /^(library|releases)$/.test(name) ? null : cfg()?.services?.[name];
      const L = Array.isArray(c) && c.length ? [...new Set([...c, ...(DEF[name] || [])])] : DEF[name] || [];
      // (the main server of Overpass asks apps for the public not to lean on it: the two others allow it, docs/play-store.md)
      return window.TCPlat.play && name === 'overpass' ? L.filter(u => !/overpass-api\.de/.test(u)) : L;
    },
    // the settings now, when they are missing (one question at a time, not again for a minute)
    load: () => going || (Math.abs(TCClock.real() - get('tc.cfgts', 0)) < 60e3 ? Promise.resolve() : refresh(true)),
    first(name) {
      return this.list(name)[0];
    },
    // where problem reports go: {to: an address, issues: a public page}; written in config.json, so it can change without a new APK
    report() {
      const r = cfg()?.report || {};
      return {
        to: /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(r.to || '') ? r.to : '',
        issues: !moved() && /^https:\/\/github\.com\/[\w./-]+$/.test(r.issues || '') ? r.issues : ''
      };
    },
    rules,
    cfg,
    DEF,
    // remember that a service answered (for the status page)
    ok(name) {
      const s = get('tc.svc', {});
      s[name] = TCClock.real();
      set('tc.svc', s);
    }
  };
  let going = null;
  const refresh = force => (going ??= fresh(force).finally(() => (going = null)));
  async function fresh(force) {
    if (!navigator.onLine) return;
    const last = get('tc.cfgts', 0);
    if (!force && !moved() && TCClock.real() - last < 12 * 3600e3) return;
    set('tc.cfgts', TCClock.real());
    for (const [f, k] of [
      ['config.json', 'tc.cfg'],
      ['rules.json', 'tc.rules']
    ]) {
      try {
        const r = await fetch(LIB + f, {cache: 'no-cache'});
        if (r.ok) {
          const j = await r.json();
          if (j && typeof j === 'object') set(k, {...j, from: LIB, fetched: TCClock.real()});
        }
      } catch (e) {}
    }
  }
  // ---------- error log
  const LOG = 'tc.log';
  function log(kind, msg, extra) {
    const L = get(LOG, []);
    L.push({
      t: TCClock.realDate().toISOString(),
      kind,
      msg: String(msg).slice(0, 500),
      at: String(extra || '').slice(0, 300),
      v: window.TC_VERSION || '',
      view: location.hash
    });
    while (L.length > 200) L.shift();
    set(LOG, L);
  }
  addEventListener('error', e => log('error', e.message, `${e.filename || ''}:${e.lineno || ''}`));
  addEventListener('unhandledrejection', e =>
    log('promise', e.reason?.message || e.reason, e.reason?.stack?.split('\n')[1])
  );
  window.TCLog = {log, list: () => get(LOG, []), clear: () => set(LOG, [])};
  // ---------- the module: status, diagnostics, update check, bug report
  let A,
    tr = s => s,
    st = {},
    dg = {},
    upd = null;
  async function probe(name) {
    const L = name === 'times' ? [window.TCServer.base()].filter(Boolean) : window.TCCfg.list(name),
      out = [];
    for (const u of L) {
      const t0 = performance.now(),
        ac = new AbortController(),
        to = setTimeout(() => ac.abort(), 12000);
      try {
        const r = await fetch(PROBE[name] ? PROBE[name](u) : u, {signal: ac.signal});
        out.push({u, ok: r.ok, code: r.status, ms: Math.round(performance.now() - t0)});
        if (r.ok) window.TCCfg.ok(name);
      } catch (e) {
        out.push({
          u,
          ok: false,
          code: e.name === 'AbortError' ? 'timeout' : 'net',
          ms: Math.round(performance.now() - t0)
        });
      } finally {
        clearTimeout(to);
      }
    }
    return out;
  }
  function renderStatus() {
    const el = A.$('#statusbody');
    if (!el) return;
    const names = ['times', ...Object.keys(DEF)].filter(n => !['gemini', 'groq'].includes(n) && !(n === 'times' && window.TCServer.shut())),
      last = get('tc.svc', {}),
      C = cfg(),
      R = rules();
    el.innerHTML = `<div class="pad"><p class="muted">${tr('Ρυθμίσεις υπηρεσιών')}: ${C?.updated ? A.esc(C.updated) : tr('προεπιλογές της εφαρμογής')} · ${tr('Κανόνες')}: ${R?.updated ? A.esc(R.updated) : tr('προεπιλογές της εφαρμογής')}</p>
      <div class="btns" style="margin-top:0"><button class="btn pri" type="button" data-act="svcall" data-net>${tr('Έλεγξε όλες')}</button><button class="btn" type="button" data-act="cfgref" data-net>${tr('Ανανέωση ρυθμίσεων')}</button></div></div>
      <ul class="svc">${names
        .map(n => {
          const r = st[n];
          return `<li><b>${SAYS()[n] || n}</b><span>${r === 'busy' ? tr('ελέγχεται…') : r ? r.map(x => `<i class="${x.ok ? 'ok' : 'no'}">${x.ok ? `✓ ${tr('δουλεύει')}` : `✗ ${tr('δεν απαντά')}`}</i>`).join(' ') : ''}</span><small>${last[n] ? tr('τελευταία επιτυχία') + ' ' + new Date(last[n]).toLocaleString(I18N.loc, {dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23'}) : ''}</small></li>`;
        })
        .join('')}</ul>`;
  }
  // ---------- diagnostics of the native parts
  const N = () => window.Capacitor?.Plugins || {};
  // (in a browser there is no notification, widget or alarm to try)
  const TESTS = () => ALL().filter(x => window.TCPlat.native || !['notif', 'widget', 'alarm'].includes(x[0]));
  const ALL = () => [
    [
      'notif',
      tr('Ειδοποίηση σε 5″'),
      async () => {
        const LN = N().LocalNotifications;
        if (!LN) throw new Error('no plugin');
        let p = await LN.checkPermissions();
        if (p.display !== 'granted') p = await LN.requestPermissions();
        if (p.display !== 'granted') throw new Error('permission');
        await LN.schedule({
          notifications: [
            {
              id: 9990,
              title: 'Dromolo',
              body: tr('Δοκιμή ειδοποίησης'),
              channelId: 'trip',
              smallIcon: 'ic_stat_trip',
              schedule: {at: new Date(TCClock.real() + 5000)}
            }
          ]
        });
        return tr('θα έρθει σε 5″');
      }
    ],
    [
      'widget',
      'Widget',
      async () => {
        const r = await N().TCNative.widget({data: localStorage.getItem('tc.widget') || '{}'});
        return `${r.widgets} widget`;
      }
    ],
    [
      'voice',
      tr('Φωνή ανάγνωσης'),
      async () => {
        await window.TCSpeak.speak(tr('Δοκιμή φωνής'));
        return 'OK';
      }
    ],
    [
      'gps',
      'GPS',
      () =>
        new Promise((res, rej) =>
          navigator.geolocation
            ? navigator.geolocation.getCurrentPosition(
                p => res(`±${Math.round(p.coords.accuracy)} m`),
                e => rej(new Error(e.message || 'GPS')),
                {enableHighAccuracy: true, timeout: 30000}
              )
            : rej(new Error('no GPS'))
        )
    ],
    [
      'qr',
      'QR',
      async () => {
        const load = (src, g) =>
          window[g]
            ? Promise.resolve()
            : new Promise((res, rej) => {
                const s = document.createElement('script');
                s.src = src;
                s.onload = res;
                s.onerror = rej;
                document.head.appendChild(s);
              });
        await load('lib/qrcode.js', 'qrcode');
        await load('lib/jsQR.js', 'jsQR');
        const q = qrcode(0, 'L');
        q.addData('TC-TEST-123');
        q.make();
        const n = q.getModuleCount(),
          k = 6,
          c = document.createElement('canvas');
        c.width = c.height = (n + 8) * k;
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = '#000';
        for (let r = 0; r < n; r++)
          for (let cc = 0; cc < n; cc++) if (q.isDark(r, cc)) g.fillRect((cc + 4) * k, (r + 4) * k, k, k);
        const d = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (d?.data !== 'TC-TEST-123') throw new Error('decode');
        return tr('κωδικός → εικόνα → κωδικός');
      }
    ],
    [
      'video',
      tr('Βίντεο'),
      async () => {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const g = c.getContext('2d');
        const s = c.captureStream(15),
          type = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
        const r = new MediaRecorder(s, type ? {mimeType: type} : {}),
          ch = [];
        r.ondataavailable = e => ch.push(e.data);
        const done = new Promise(x => {
          r.onstop = x;
        });
        r.start();
        for (let i = 0; i < 10; i++) {
          g.fillStyle = `hsl(${i * 36},50%,50%)`;
          g.fillRect(0, 0, 64, 64);
          await new Promise(x => setTimeout(x, 60));
        }
        r.stop();
        await done;
        const b = new Blob(ch);
        if (!b.size) throw new Error('empty');
        return `${type || '?'} · ${b.size} B`;
      }
    ],
    [
      'share',
      tr('Κοινοποίηση'),
      async () => {
        await TCFiles.share(new Blob([tr('Δοκιμή κοινοποίησης')], {type: 'text/plain'}), 'dromolo-test.txt');
        return 'OK';
      }
    ],
    [
      'alarm',
      tr('Ξυπνητήρι (Ρολόι)'),
      async () => {
        const d = new Date(TCClock.real() + 60 * 6e4);
        await N().TCNative.alarm({hour: d.getHours(), minute: d.getMinutes(), message: 'Dromolo test'});
        return tr('άνοιξε το Ρολόι');
      }
    ]
  ];
  function renderDiag() {
    const el = A.$('#diagbody');
    if (!el) return;
    el.innerHTML = `<div class="pad"><p class="muted">${tr('Τρέχει κάθε λειτουργία του κινητού και γράφει ✓ ή ✗. Κάποιες θα ζητήσουν άδεια ή θα ανοίξουν οθόνη.')}</p><div class="btns" style="margin-top:0"><button class="btn pri" type="button" data-act="diagall">${tr('Δοκίμασέ τα όλα')}</button></div></div>
      <ul class="svc">${TESTS()
        .map(([k, l]) => {
          const r = dg[k];
          return `<li><b>${A.esc(l)}</b><span>${r === 'busy' ? '…' : r ? `<i class="${r.ok ? 'ok' : 'no'}">${r.ok ? '✓' : '✗'} ${A.esc(r.msg)}</i>` : ''}</span><button class="btn small" type="button" data-diag="${k}">${tr('Δοκίμασε')}</button></li>`;
        })
        .join('')}</ul>
      <div class="sec"><h3>${tr('Αρχείο σφαλμάτων')} · ${window.TCLog.list().length}</h3><pre class="logv">${
        A.esc(
          window.TCLog.list()
            .slice(-15)
            .reverse()
            .map(l => `${l.t.slice(5, 16)} ${l.kind} ${l.msg} ${l.at}`)
            .join('\n')
        ) || '—'
      }</pre>
      <div class="btns"><button class="btn small" type="button" data-act="bugsend">${tr('Στείλε αναφορά σφάλματος')}</button><button class="btn small" type="button" data-act="logclear">${tr('Άδειασε')}</button></div></div>`;
  }
  async function runDiag(k) {
    const t = TESTS().find(x => x[0] === k);
    if (!t) return;
    dg[k] = 'busy';
    renderDiag();
    try {
      dg[k] = {ok: true, msg: String(await t[2]())};
    } catch (e) {
      dg[k] = {ok: false, msg: ({permission: tr('Δεν δόθηκε άδεια.'), 'no plugin': tr('Δεν υπάρχει σε αυτό το κινητό.'), 'no GPS': tr('Δεν υπάρχει σε αυτό το κινητό.')})[e.message] || TCNet.why(e)};
      log('diag', `${k}: ${e.message || e}`);
    }
    renderDiag();
  }
  // ---------- update check (latest release of the public library repo)
  let checkUpdate = async () => {};
  const vnum = v =>
    String(v || '0')
      .split('.')
      .map(n => +n || 0)
      .reduce((s, n, i) => s + n * Math.pow(1000, 2 - i), 0);
  // github-only {
  // the address of an APK comes from the network, so only one of our own releases is ever opened; for any other, the known page of ours
  const ours = u => (u ? {...u, url: /^https:\/\/github\.com\/dromolo-app\/[\w./-]+\.apk$/i.test(u.url || '') ? u.url : window.TCLinks.android} : null);
  checkUpdate = async () => {
    if (window.TCPlat.web || !navigator.onLine || !window.TC_VERSION) return; // (an APK is only for the Android app)
    const lastC = get('tc.updts', 0);
    if (TCClock.real() - lastC < 12 * 3600e3) {
      upd = ours(get('tc.upd', null));
      if (upd && vnum(upd.v) <= vnum(window.TC_VERSION)) upd = null; // it has been installed since
      return;
    }
    set('tc.updts', TCClock.real());
    try {
      const r = await fetch(window.TCCfg.first('releases'));
      if (!r.ok) return;
      const j = await r.json();
      const v = String(j.tag_name || '').replace(/^v/, ''),
        apk = (j.assets || []).find(a => /dromolo\S*\.apk$/i.test(a.name)); // (next to it stands the last version of Trip Companion, the first name)
      upd = vnum(v) > vnum(window.TC_VERSION) && apk ? ours({v, url: apk.browser_download_url, page: j.html_url, size: +apk.size || 0}) : null;
      set('tc.upd', upd);
    } catch (e) {}
  };
  // } github-only
  window.TCX = window.TCX || [];
  window.TCX.unshift({
    init(api) {
      A = api;
      tr = window.I18N ? I18N.t : tr;
      setTimeout(() => {
        refresh();
        checkUpdate().then(() => {
          if (upd) A.renderTrips?.();
          window.TCNews?.look();
        });
      }, 2500);
      // an app that stays open for days looks again when it comes back to the front (at most twice a day)
      document.addEventListener('visibilitychange', () => document.hidden || Promise.all([refresh(), checkUpdate()]).then(() => window.TCNews?.look()));
    },
    views: {
      status: Object.assign(() => renderStatus(), {noTrip: true}),
      diag: Object.assign(() => renderDiag(), {noTrip: true})
    },
    click(t, ds) {
      if (ds.act === 'svcall') {
        Object.keys(DEF)
          .filter(n => !['gemini', 'groq'].includes(n) && st[n] !== 'busy') // (one question each, however often it is tapped)
          .forEach(n => {
            st[n] = 'busy';
            probe(n).then(r => {
              st[n] = r;
              renderStatus();
            });
          });
        renderStatus();
        return true;
      }
      if (ds.act === 'cfgref') {
        set('tc.cfgts', 0);
        refresh(true).then(() => {
          renderStatus();
          A.done(tr('Οι ρυθμίσεις ανανεώθηκαν'));
        });
        return true;
      }
      if (ds.diag) {
        runDiag(ds.diag);
        return true;
      }
      if (ds.act === 'diagall') {
        (async () => {
          for (const [k] of TESTS().filter(x => !['share', 'alarm'].includes(x[0]))) await runDiag(k);
        })();
        return true;
      }
      if (ds.act === 'bugsend') {
        window.TCReport?.begin('bug');
        return true;
      }
      if (ds.act === 'logclear') {
        window.TCLog.clear();
        renderDiag();
        return true;
      }
      return false;
    },
    _test: {
      refresh,
      probe,
      checkUpdate,
      vnum,
      log,

      get upd() {
        return upd;
      },
      set upd(v) {
        upd = v;
      }
    }
  });
})();

/* Dromolo — the one clock of the app, and the rehearsal behind it. Loaded first.
   · TCClock.now() / date(): the time of the trip. In a rehearsal it is the pretended time.
   · TCClock.real() / realDate(): the phone's own time, for ids, cache ages, locks and network limits.
   No other file reads the system clock (a test looks for it).
   A rehearsal works on a copy: while it runs, everything written to localStorage goes under «reh~», deletions are only noted there,
   files are never deleted, and the phone's notifications, alarms and widget are not touched. Ending it throws the copy away. */
window.TCClock = (() => {
  // «7:30 PM», «7 μ.μ.», «7:30 - 9:15 p.m.» → 24 hours; the rest of the text as it is
  const HALF = '(?:([ap])\\.?\\s?m\\.?|([πμ])\\.?\\s?μ\\.?)(?![\\p{L}\\p{N}])',
    ONE = new RegExp(`(?<![\\p{L}\\d.:,])(\\d{1,2})(?:[:.](\\d{2}))?(\\s*)${HALF}`, 'giu'),
    TWO = new RegExp(`(?<![\\p{L}\\d.:,])(\\d{1,2})(?:[:.](\\d{2}))?(\\s*(?:-|–|—|to|until|a|έως|ως|bis|→)\\s*)(\\d{1,2})(?:[:.](\\d{2}))?(\\s*)${HALF}`, 'giu'),
    // «ab 12:15 am Bahnhof»: a German word, not a half of the day
    GERMAN = /(?<!\p{L})(?:uhr|abfahrt|ankunft|gleis|zug|nach|von|der|die|das|und|um|ab|mit)(?!\p{L})/iu;
  function h24(s) {
    if (typeof s !== 'string' || !/\d\s*[apπμ]\.?\s?[mμ]/iu.test(s)) return s;
    const hm = (h, m, pm) => {
      h = +h;
      if (h > 23 || +(m || 0) > 59 || (!m && (h < 1 || h > 12))) return null;
      if (pm && h < 12) h += 12;
      else if (!pm && h === 12) h = 0;
      return `${String(h).padStart(2, '0')}:${m || '00'}`;
    };
    const word = (all, at, a, sp) => sp && a === 'a' && /\p{L}/u.test(all.slice(at).trimStart().slice(0, 1)) && /\sam\s*$/.test(all.slice(0, at)) && GERMAN.test(all);
    s = s.replace(TWO, (m, h1, m1, mid, h2, m2, sp, a, g, at, all) => {
      const pm = /[pμ]/i.test(a || g),
        z = hm(h2, m2, pm);
      if (!z || +h1 > 12 || (!m1 && !m2 && /a/i.test(mid)) || word(all, at + m.length, a, sp)) return m;
      // the first hour is of the same half, unless it would be after the second («11:30 - 1:15 PM»)
      let y = hm(h1, m1 || (m2 ? '00' : ''), pm);
      if (y && y > z) y = hm(h1, m1 || '00', !pm);
      return y ? y + mid + z : m;
    });
    return s.replace(ONE, (m, h, mm, sp, a, g, at, all) => (word(all, at + m.length, a, sp) ? m : (hm(h, mm, /[pμ]/i.test(a || g)) ?? m)));
  }
  const LS = window.localStorage,
    P = Object.getPrototypeOf(LS),
    raw = {
      get: k => get0.call(LS, k),
      set: (k, v) => set0.call(LS, k, v),
      del: k => del0.call(LS, k)
    },
    {getItem: get0, setItem: set0, removeItem: del0} = P,
    PRE = 'reh~',
    GONE = '\u0000gone',
    MAIN = PRE + 'on';
  const real = () => Date.now();
  let R = null,
    over = false; // the rehearsal ended and the page is about to open again: what it still writes belongs nowhere
  try {
    R = JSON.parse(raw.get(MAIN));
  } catch (e) {}
  const load = real();
  if (R) R.t0 = load; // the time that passed while the app was closed does not count

  const now = () => (R ? Math.round(R.paused || R.away ? R.sim : R.sim + (real() - R.t0) * R.speed) : real());
  // the wall clock of the place: in a rehearsal the hours of the trip's country, wherever the phone is
  // On the trip too: the hours are those of the station, also on a phone that still has the hour of home (zoneNow, f-alerts.js)
  let zone = null;
  function date() {
    const t = now(),
      tz = R ? R.tz : zone?.();
    if (!tz) return new Date(t);
    return wall(t, tz);
  }
  const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function wall(t, tz) {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric'
      })
        .formatToParts(new Date(t))
        .map(x => [x.type, +x.value])
    );
    return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  const keep = () => raw.set(MAIN, JSON.stringify({...R, t0: undefined, away: undefined}));
  // changes the pretended time without a jump: {sim, speed, paused, away, tz…}
  function set(o) {
    if (!R) return;
    R.sim = now();
    R.t0 = real();
    Object.assign(R, o);
    keep();
  }

  if (R) {
    const mine = (t, k) => t === LS && !String(k).startsWith(PRE);
    P.getItem = function (k) {
      if (!mine(this, k)) return get0.call(this, k);
      const v = raw.get(PRE + k);
      return v === null ? raw.get(k) : v === GONE ? null : v;
    };
    P.setItem = function (k, v) {
      if (over && mine(this, k)) return;
      return mine(this, k) ? raw.set(PRE + k, v) : set0.call(this, k, v);
    };
    P.removeItem = function (k) {
      if (over && mine(this, k)) return;
      return mine(this, k) ? raw.set(PRE + k, GONE) : del0.call(this, k);
    };
    const f0 = window.fetch;
    window.fetch = function (...a) {
      return R?.offline && /^https?:/.test(String(a[0]?.url || a[0]))
        ? Promise.reject(new TypeError('offline'))
        : f0.apply(this, a);
    };
    try {
      const d = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
      Object.defineProperty(navigator, 'onLine', {
        configurable: true,
        get: () => !R?.offline && (d ? d.get.call(navigator) : true)
      });
    } catch (e) {}
  }

  // the phone's plugins. In a rehearsal whatever would change the real notifications, alarms or widget does nothing
  const ok = v => async () => v,
    SIM = {
      LocalNotifications: {
        schedule: ok({notifications: []}),
        cancel: ok(),
        getPending: ok({notifications: []}),
        checkPermissions: ok({display: 'granted'}),
        requestPermissions: ok({display: 'granted'}),
        createChannel: ok(),
        addListener: ok({remove() {}})
      },
      TCNative: Object.fromEntries(
        [
          'widget',
          'watch',
          'watchTimes',
          'ongoing',
          'cancelOngoing',
          'alarm',
          'quick',
          'secureSet',
          'secureDel',
          'shared'
        ].map(k => [k, ok({})])
      )
    };
  function plug(name) {
    const p = window.Capacitor?.Plugins?.[name];
    // (the same when the trips live in the other app, f-move.js: only one of the two may ring)
    const off = !R && raw.get('tc.moved');
    if ((!R && !off) || !p) return p;
    return new Proxy(p, {get: (t, k) => (off && /^(shared|secure|alarm)/.test(k) ? t[k] : SIM[name]?.[k] || t[k])});
  }

  const reload = () => (api.reload || (() => location.reload()))();
  function wipe() {
    const L = [];
    for (let i = 0; i < LS.length; i++) if (LS.key(i).startsWith(PRE)) L.push(LS.key(i));
    L.forEach(raw.del);
  }
  function start(o) {
    wipe(); // (what an older one may have left)
    raw.set(MAIN, JSON.stringify({speed: 60, paused: false, files: [], ...o}));
    sessionStorage.setItem('reh', '1');
    reload();
  }
  // everything of the copy goes: first the keys, then the files that were made in it
  async function end() {
    const files = R?.files || [];
    over = true;
    wipe();
    R = null;
    sessionStorage.removeItem('reh');
    for (const f of files)
      try {
        await window.TCFiles?.del(f);
      } catch (e) {}
    reload();
  }
  if (R)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) set({away: true});
      else if (R) {
        R.t0 = real();
        R.away = false;
      }
    });
  const api = {
    now,
    date,
    real,
    realDate: () => new Date(),
    day, // a date as 2027-07-01 (never toISOString: just after midnight that is yesterday)
    zone: f => (zone = f),
    plug,
    set,
    start,
    end,
    raw,
    get on() {
      return !!R;
    },
    get state() {
      return R;
    },
    // true: this start of the app found a rehearsal that was cut in the middle
    cut: !!R && !sessionStorage.getItem('reh'),
    file(id) {
      if (!R) return;
      R.files.push(id);
      keep();
    },
    mayDelete: id => !R || R.files.includes(id),
    h24
  };
  if (R) sessionStorage.setItem('reh', '1');
  return api;
})();

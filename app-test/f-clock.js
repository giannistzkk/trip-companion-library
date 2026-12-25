/* Trip Companion — the one clock of the app, and the rehearsal behind it. Loaded first.
   · TCClock.now() / date(): the time of the trip. In a rehearsal it is the pretended time.
   · TCClock.real() / realDate(): the phone's own time, for ids, cache ages, locks and network limits.
   No other file reads the system clock (a test looks for it).
   A rehearsal works on a copy: while it runs, everything written to localStorage goes under «reh~», deletions are only noted there,
   files are never deleted, and the phone's notifications, alarms and widget are not touched. Ending it throws the copy away. */
window.TCClock = (() => {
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
  let R = null;
  try {
    R = JSON.parse(raw.get(MAIN));
  } catch (e) {}
  const load = real();
  if (R) R.t0 = load; // the time that passed while the app was closed does not count

  const now = () => (R ? Math.round(R.paused || R.away ? R.sim : R.sim + (real() - R.t0) * R.speed) : real());
  // the wall clock of the place: in a rehearsal the hours of the trip's country, wherever the phone is
  function date() {
    if (!R) return new Date();
    const t = now();
    if (!R.tz) return new Date(t);
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: R.tz,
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
      return mine(this, k) ? raw.set(PRE + k, v) : set0.call(this, k, v);
    };
    P.removeItem = function (k) {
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
    if (!R || !p) return p;
    return new Proxy(p, {get: (t, k) => SIM[name]?.[k] || t[k]});
  }

  const reload = () => (api.reload || (() => location.reload()))();
  function start(o) {
    raw.set(MAIN, JSON.stringify({speed: 60, paused: false, files: [], ...o}));
    sessionStorage.setItem('reh', '1');
    reload();
  }
  // everything of the copy goes: first the keys, then the files that were made in it
  async function end() {
    const files = R?.files || [];
    const L = [];
    for (let i = 0; i < LS.length; i++) if (LS.key(i).startsWith(PRE)) L.push(LS.key(i));
    L.forEach(raw.del);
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
    mayDelete: id => !R || R.files.includes(id)
  };
  if (R) sessionStorage.setItem('reh', '1');
  return api;
})();

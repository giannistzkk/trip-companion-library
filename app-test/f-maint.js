/* Trip Companion — the timetables are being updated: one line under the header, only on the screens that ask them for times.
   Who says so: config.json of the library
     "maintenance": [{"service": "times", "start": "2027-01-10T01:00:00Z", "end": "2027-01-10T05:00:00Z"}]     («end» may be missing: then 12 hours at most)
   or our own server, when it answers «503 {"maintenance": true, "until": "…"}» (f-server.js → TCMaint.server).
   It goes away by itself. The nightly change of data shows nothing: the server never stops answering for it.
   Everything else works as always: Today, tickets, the map without internet, SOS. */
window.TCMaint = (() => {
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const HOUR = 36e5,
    SCREENS = ['moves', 'next', 'planb', 'onboard', 'times', 'days', 'wizard'];
  let A,
    own = null, // {end} from the server itself
    t = 0,
    asked = 0;
  // {end: ms or 0} when it is happening now, else null
  function now(at = TCClock.real()) {
    if (own && at < own.till) return {end: own.end};
    own = null;
    const L = window.TCCfg?.cfg()?.maintenance;
    for (const m of Array.isArray(L) ? L : []) {
      if (m?.service !== 'times') continue;
      const a = Date.parse(m.start),
        e = Date.parse(m.end);
      if (!Number.isFinite(a) || at < a) continue;
      if (Number.isFinite(e) ? at < e : at < a + 12 * HOUR) return {end: Number.isFinite(e) ? e : 0};
    }
    return null;
  }
  const same = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const when = ms =>
    new Date(ms).toLocaleString(I18N.loc, {
      ...(same(ms, TCClock.real()) ? {} : {weekday: 'long'}),
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });
  function draw(v = A?.view) {
    const el = window.document?.getElementById('mntbar'),
      page = el && document.getElementById('main');
    if (!el || !A) return;
    clearTimeout(t);
    const m = !TCClock.on && SCREENS.includes(v === 'trains' ? 'moves' : v) ? now() : null;
    if (m)
      el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2"/></svg><span><b>${tr('Οι ώρες των τρένων ενημερώνονται.')}</b> ${tr('Βλέπεις τις τελευταίες αποθηκευμένες.')}${m.end ? ` <span class="till">${tr('Τελειώνει περίπου:')} ${A.esc(when(m.end))}</span>` : ''}</span>`;
    if (!!m === el.hidden) window.TCMotion ? TCMotion.push(el, page, !!m) : (el.hidden = !m);
    // it ends, or starts, while the screen is open
    if (SCREENS.includes(v)) t = setTimeout(() => draw(), 30000);
  }
  (window.TCX = window.TCX || []).push({
    init(api) {
      A = api;
    },
    route(v) {
      draw(v);
      if (!SCREENS.includes(v) || navigator.onLine === false || TCClock.on) return;
      // is there something new about it? (two small files, at most every half hour)
      const last = A.S.get('tc.cfgts', 0);
      if (Math.abs(TCClock.real() - last) < 0.5 * HOUR) return;
      window.TCCfg.load().then(() => draw());
    }
  });
  return {
    now,
    draw,
    // the server says it itself; without an end it is believed for ten minutes
    server(until) {
      const at = TCClock.real(),
        e = Date.parse(until);
      const end = Number.isFinite(e) && e > at && e < at + 24 * HOUR ? e : 0;
      own = {end, till: end || at + 10 * 6e4};
      draw();
    },
    // no answer: perhaps config.json knows why
    ask() {
      if (performance.now() - asked < 5 * 6e4 && asked) return;
      asked = performance.now();
      window.TCCfg?.load?.()?.then?.(() => draw());
    }
  };
})();

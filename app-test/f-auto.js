/* Dromolo — fewer questions. The app asks only for what sends something out, needs a permission of the phone, uses a lot of mobile data,
   costs, deletes, or changes the plan. Everything else it does by itself, says it in one line, and the settings can stop it.
   · notifications and the live day (GPS): one button on Today, under the train it is about; never a window. It opens the question of the
     phone at once. × = not now: it comes once more, in the last three days before the trip or during it, and then never again.
     tc.nask = {notif|live: {n, at}}. (Who had said no to the three questions of the older versions, tc.startq, has said it once.)
   · the preparation for no internet runs by itself: f-focus.js (all of it) and f-tools.js (the light map).
   docs/questions.md has every question of the app, and why it stayed. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const LAST = 3;
    const said = k => A.S.get('tc.nask', {})[k] || {n: A.S.get('tc.startq', false) ? 1 : 0, at: 0};
    function no(k) {
      const s = said(k);
      A.S.set('tc.nask', {...A.S.get('tc.nask', {}), [k]: {n: s.n + 1, at: TCClock.real()}});
    }
    function may(k) {
      const {n, at} = said(k);
      if (!n) return true;
      return n < 2 && A.dayDiff(A.today(), A.T.days[0].date) <= LAST && TCClock.real() - at > 864e5;
    }
    // what is asked now: one thing at most
    function what(d) {
      if (!A.T || A.over() || window.TCClock.on) return null;
      const N = window.TCX.find(x => x._test?.ends)?._test,
        x = N?.next()?.x;
      if (!x) return null;
      if (!window.TCPlat.web && window.TCAlerts?.can() && !TCAlerts.on() && may('notif'))
        return {k: 'notif', q: tr('Να σε ειδοποιώ πριν φύγει;'), yes: () => TCAlerts.turnOn()};
      if (
        navigator.geolocation &&
        !A.S.get('tc.live', false) &&
        d.date === A.today() &&
        d.rows.some(r => r.mode === 'train') &&
        may('live')
      )
        return {
          k: 'live',
          q: tr('Να δείχνω το τρένο όταν φτάνεις στον σταθμό;'),
          yes: () => window.TCX.find(m => m._test?.where && m._test.dist)?.click(null, {act: 'liveon'})
        };
      return null;
    }
    function put() {
      A.$('#nudge')?.remove();
      const root = A.$('#today'),
        d = A.T?.days[A.sel - 1],
        at = root?.querySelector(':scope > .focus.train') || root?.querySelector(':scope > .nxline') || root?.querySelector(':scope > .focus'),
        w = at && d && what(d);
      if (!w) return;
      at.insertAdjacentHTML(
        'afterend',
        `<div id="nudge" class="nudge"><button type="button" class="btn" data-nudge="${w.k}">${w.q}</button><button type="button" class="nx" data-nudgeno="${w.k}" aria-label="${tr('Όχι τώρα')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`
      );
    }
    // the library of the map (1 MB) is read while the phone rests, so that the map opens at once
    function calm() {
      const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
      setTimeout(() => idle(() => A.T && !document.hidden && !navigator.connection?.saveData && TCMap.ready?.().catch(() => {})), 5000);
    }
    return {
      init(api) {
        A = api;
        calm();
      },
      todayAfter: put,
      click(t, ds) {
        if (ds.nudgeno) {
          no(ds.nudgeno);
          put();
          return true;
        }
        if (ds.nudge) {
          const w = what(A.T.days[A.sel - 1]);
          if (w?.k === ds.nudge)
            Promise.resolve(w.yes()).then(ok => {
              // the phone said no: it counts as one
              if (ok === false) no(w.k);
              else A.done(w.k === 'notif' ? tr('Θα σε ειδοποιώ πριν από κάθε αναχώρηση') : tr('Άναψε: δουλεύει όσο έχεις ανοιχτό το «Σήμερα»'));
              if (A.view === 'today') A.renderToday();
            });
          return true;
        }
        return false;
      },
      _test: {what, may, no}
    };
  })()
);

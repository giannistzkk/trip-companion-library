/* Dromolo — whose turn it is (window.TCTurn). The phone has one set of reminders, one widget and one live notification, but it may have
   many trips, and any of them may be open on the screen. They belong to the trips that will really happen, not to the one that is looked at:
   · real(): the trips that are not over, the one of today first, then the next ones. main(): the first of them.
   · A ready trip of the library that was only opened is a sample: no reminders for trains that nobody will take. It stops being one by itself as
     soon as the traveller does anything with it (a date of their own, a change, an expense, a tick, a document, a note) or taps «I will take it».
     tc.sample.<id> = the trip as it was when it came in ({s: its signature}); no key = a trip of the traveller.
   · each(f): f for every real trip, as if it was the open one (A.as). renew(): everything that the phone keeps is written again. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      timer = 0;
    const DEFAULT = 60; // f-library.js proposes a start so many days from now
    const key = id => 'tc.sample.' + id;
    const some = v => !!v && typeof v === 'object' && Object.values(v).some(x => x && (typeof x !== 'object' || Object.keys(x).length));
    function sample(id) {
      const m = A.S.get(key(id), null);
      if (!m) return false;
      const t = id === A.curId ? A.T : A.S.get('tc.trip.' + id, null);
      const used = !t || some(A.S.get('tc.exp.' + id, [])) || ['chk', 'docs', 'jr'].some(k => some(A.S.get(`tc.${k}.${id}`, null)));
      if (!used && [m.s, m.was].includes(A.sig(A.norm(JSON.parse(JSON.stringify(t)))))) return true;
      A.S.del(key(id));
      return false;
    }
    // f-library.js: a ready trip came in, start = the first day, own = the traveller chose it
    function came(id, own) {
      if (!own) A.S.set(key(id), {s: A.sig(A.norm(JSON.parse(JSON.stringify(A.T))))});
    }
    // the same sample in another language (and back, with «Undo»)
    function words(id) {
      const m = A.S.get(key(id), null);
      if (m) A.S.set(key(id), {s: A.sig(A.norm(JSON.parse(JSON.stringify(A.T)))), was: m.s});
    }
    // trips that came from the library before this was kept: only those that still have the proposed date and the very words of the library
    // (the first part of an id is the moment it was made)
    function old(list) {
      const seen = A.S.get('tc.samplechk', 0);
      if (seen || !list?.length) return;
      A.S.set('tc.samplechk', 1);
      A.trips.forEach(x => {
        const made = parseInt(String(x.id).slice(0, -5), 36),
          t = A.S.get('tc.trip.' + x.id, null);
        if (!(made > 1.6e12 && made < 1e13) || !t?.days?.length || !list.some(l => l.title === t.title && l.days === t.days.length)) return;
        if (t.days[0].date !== A.addDays(A.ymd(new Date(made)), DEFAULT) || (t.people || []).length || (t.stays || []).some(s => s.code)) return;
        A.S.set(key(x.id), {s: A.sig(A.norm(t))});
        sample(x.id);
      });
      renew();
    }
    function real() {
      const t = A.today(),
        L = [];
      A.trips.forEach(x => {
        const T = x.id === A.curId ? A.T : A.S.get('tc.trip.' + x.id, null),
          a = T?.days?.[0]?.date,
          b = T?.days?.at(-1)?.date;
        if (!a || !b || A.addDays(b, 1) < t || sample(x.id)) return; // (a night train of the last day arrives on the next one)
        L.push({id: x.id, title: T.title, a, b, on: a <= t, open: x.id === A.curId});
      });
      return L.sort((x, y) => y.on - x.on || (x.on && y.on ? y.open - x.open : 0) || (x.a < y.a ? -1 : x.a > y.a ? 1 : 0));
    }
    const main = () => real()[0]?.id || null;
    const each = f => real().flatMap(x => (A.as(x.id, () => f(x)) || []).map(o => ({...o, trip: x.id})));
    function renew() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        window.TCX.forEach(m => {
          try {
            m.renew?.();
          } catch (e) {
            console.warn('renew', e);
          }
        });
      }, 300);
    }
    const box = () =>
      `<div class="note" id="samplebox"><p>${tr('Αυτό είναι έτοιμο ταξίδι που άνοιξες για να το δεις. Δεν στέλνει ειδοποιήσεις και δεν μπαίνει στο widget.')}</p><div class="btns"><button class="btn small" type="button" data-act="takeit">${tr('Θα το κάνω')}</button></div></div>`;
    window.TCTurn = {sample, came, words, old, real, main, each, renew, box: () => (A.T && sample(A.curId) ? box() : ''), DEFAULT};
    return {
      init(api) {
        A = api;
      },
      // on Today only when it starts to matter
      todayTop() {
        const d = A.T.days[0]?.date;
        return d && !A.over() && A.dayDiff(A.today(), d) <= 14 && sample(A.curId) ? `<div class="pad">${box()}</div>` : '';
      },
      saved: renew,
      money: () => A.S.get(key(A.curId), null) && !sample(A.curId) && renew(),
      removed(id) {
        A.S.del(key(id));
        renew();
      },
      click(t, ds) {
        if (ds.act !== 'takeit') return false;
        A.S.del(key(A.curId));
        renew();
        A.renderToday();
        if (A.view === 'alerts') window.TCAlerts?.render();
        A.done(tr('Από εδώ και πέρα στέλνει ειδοποιήσεις'));
        return true;
      }
    };
  })()
);

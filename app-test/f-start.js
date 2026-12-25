/* Trip Companion — «On the trip»: the three things that help most while travelling are asked once, at the start, one by one
   (notifications, live day with GPS, own AI key), because in the settings nobody finds them.
   After the tour for a new user, on Today for everyone else. Only what is still off is asked. tc.startq = asked. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      busy = false;
    const LIST = () =>
      [
        !window.TCPlat.web &&
          window.TCAlerts?.can() &&
          !A.S.get('tc.notif', {}).on && {
            k: 'notif',
            h: tr('Θέλεις ειδοποιήσεις;'),
            p: tr('Σου θυμίζει πριν από κάθε αναχώρηση, πότε να ξυπνήσεις, πότε να φύγεις και αν θα βρέξει. Δουλεύει και χωρίς internet.'),
            yes: tr('Ναι, άναψέ τες'),
            on: () => TCAlerts.turnOn()
          },
        !A.S.get('tc.live', false) && {
          k: 'live',
          h: tr('Θέλεις τη ζωντανή μέρα με GPS;'),
          p: tr(
            'Όταν φτάνεις στον σταθμό δείχνει μόνη της το τρένο σου, και όταν φτάνεις στο κατάλυμα το check-in. Το GPS δουλεύει μόνο όσο έχεις ανοιχτή την οθόνη «Σήμερα», και η θέση σου δεν φεύγει από το κινητό.'
          ),
          yes: tr('Ναι, άναψέ τη'),
          on: () => window.TCX.find(x => x._test?.where && x._test.dist)?.click(null, {act: 'liveon'})
        },
        !A.gkey() && {
          k: 'key',
          h: tr('Έχεις δικό σου κλειδί AI;'),
          p: tr(
            'Ο βοηθός δουλεύει και χωρίς κλειδί. Με ένα δικό σου, δωρεάν, απαντά πιο γρήγορα και πιο σωστά. Θέλει λογαριασμό Google και περίπου 2 λεπτά.'
          ),
          yes: tr('Δείξε μου πώς'),
          on: () => (location.hash = '#aikeys')
        }
      ].filter(Boolean);
    let wait = 0;
    async function ask() {
      clearTimeout(wait);
      if (busy || A.S.get('tc.startq', false) || !A.S.get('tc.tour29', false) || !A.T || A.view !== 'today' || TCClock.on) return;
      // the opening screen or another question is there: after it
      if (document.querySelector('.psheet, .tour, .iguide, #boot')) return void (wait = setTimeout(ask, 900));
      const L = LIST();
      busy = true;
      try {
        for (let i = 0; i < L.length; i++) {
          const q = L[i],
            c = await A.choose(q.h, q.p, [
              ['yes', q.yes],
              ['no', tr('Όχι τώρα')]
            ], `${tr('Στο ταξίδι')} · ${i + 1}/${L.length}`);
          A.S.set('tc.startq', true); // (an app closed in the middle of the first question asks again)
          if (!c) break; // ×: no more questions
          if (c === 'yes') await q.on();
          await new Promise(z => setTimeout(z, 260));
        }
        A.S.set('tc.startq', true);
        if (L.length && A.view === 'today') A.toast(tr('Τα αλλάζεις όποτε θέλεις: Εργαλεία › Ρυθμίσεις.'));
      } finally {
        busy = false;
      }
    }
    return {
      init(api) {
        A = api;
        window.TCStart = {ask};
      },
      route(v) {
        if (v === 'today' && !A.S.get('tc.startq', false)) {
          clearTimeout(wait);
          wait = setTimeout(ask, 1200);
        }
      },
      _test: {LIST, ask}
    };
  })()
);

/* Dromolo — «there is a new version», as a window (Android only; the iPhone web app updates itself, see f-web.js).
   f-sys.js finds the newer version. The news in the language of the user come from config.json of the library:
     "news": {"0.5.10": {"en": ["…", "…"], "el": […], "es": […], "de": […], "it": […]}}   (2–4 short lines; without them only the number)
   Once per version. «Later», × and Back bring it again after 3 days. The line in Settings stays all the time and opens the same window.
   It never comes: offline, in the rehearsal, before the tour and the first questions are over, while something is being written, over
   another window, or when something leaves within 2 hours. tc.updw = {v, at, done}. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const LATER = 3 * 864e5,
      SOON = 2 * 36e5;
    let A,
      wait = 0,
      w = null;
    const CALM = ['today', 'moves', 'money', 'tools', 'trips', 'lists', 'settings'];
    function news(v) {
      const N = window.TCCfg.cfg()?.news?.[v],
        L = N?.[I18N.ui] || N?.en;
      return (Array.isArray(L) ? L : []).filter(x => typeof x === 'string' && x.trim()).slice(0, 4).map(x => x.trim().slice(0, 160));
    }
    // something leaves within two hours (any trip that is open)
    function leaving() {
      const now = TCClock.real();
      return (A.T?.days || []).some((d, di) =>
        (d.rows || []).some((r, ri) => {
          if (!r.move && !r.mode) return false;
          const t = +(window.TCTime?.when(di, ri) || 0);
          return t > now - 10 * 6e4 && t < now + SOON;
        })
      );
    }
    // why not now; '' = now
    function no(u = window.TCUpdate?.()) {
      if (window.TCPlat.web || !u?.v || !/^https:\/\//.test(u.url || '')) return 'none';
      const s = A.S.get('tc.updw', null);
      if (s?.v === u.v && (s.done || TCClock.real() < s.at + LATER)) return 'told';
      if (navigator.onLine === false) return 'offline';
      if (TCClock.on) return 'rehearsal';
      // (nothing opens by itself in the first minutes of a new user)
      if (A.T && (!A.S.get('tc.tour29', false) || TCClock.real() - (A.S.get('tc.tips', {}).at || 0) < 12e4)) return 'start';
      if (!CALM.includes(A.view) || (!A.T && A.view !== 'trips' && A.view !== 'settings')) return 'busy';
      if (window.TCWin.busy() || document.hidden) return 'window';
      if (leaving()) return 'leaving';
      return '';
    }
    function look(ms = 1500) {
      clearTimeout(wait);
      wait = setTimeout(() => {
        const n = no();
        if (!n) show();
        else if (n === 'window') look(4000);
      }, ms);
    }
    const mark = (v, done) => A.S.set('tc.updw', {v, at: TCClock.real(), done: !!done});
    function show(u = window.TCUpdate?.()) {
      if (!u?.v || w) return;
      const L = news(u.v),
        was = window.TC_VERSION || '';
      mark(u.v);
      w = window.TCWin.open({
        kind: 'info',
        icon: 'down',
        title: `${tr('Νέα έκδοση')} ${u.v}`,
        strip: tr('Νέα έκδοση'),
        cls: 'choose updw',
        html: `<div class="wtxt pad"><b class="upv" role="img"></b><small class="upwas">${tr('Τώρα έχεις την')} ${A.esc(was)}</small>${L.length ? `<ul class="updl">${L.map(x => `<li>${A.esc(x)}</li>`).join('')}</ul>` : ''}<p>${tr('Ό,τι έχεις μένει όπως είναι: ταξίδια, έξοδα, έγγραφα.')}</p></div>
        <div class="wact"><button class="btn pri wide" type="button" data-act="updhow">${tr('Κατέβασε την ενημέρωση')}</button><button class="btn wide" type="button" data-c="">${tr('Αργότερα')}</button></div>`
      });
      const me = w;
      w.onclose = () => (w = w === me ? null : w);
      window.TCMotion?.flap(w.el.querySelector('.upv'), was, u.v, 850);
      window.TCMotion?.stagger(w.el.querySelectorAll('.updl li'), {from: 220, gap: 110, ms: 220});
    }
    // what Android will show, before it shows it
    function how(u = window.TCUpdate?.()) {
      if (!u?.v) return;
      const row = (n, t) => `<li><b class="num">${n}</b><span>${t}</span></li>`,
        mb = u.size ? ` (${Math.max(1, Math.round(u.size / 1e6))} MB)` : '',
        html = `<div class="wtxt pad"><h2>${tr('Πώς μπαίνει')}</h2></div><ol class="uph">${row(1, tr('Πάτα «Ξεκίνα τη λήψη». Ανοίγει ο browser και κατεβαίνει ένα αρχείο') + mb + '.')}${row(2, tr('Μόλις κατέβει, πάτα πάνω του: στην ειδοποίηση ή στις «Λήψεις».'))}${row(3, tr('Αν το Android ρωτήσει για εγκατάσταση από αυτή την πηγή, πάτα «Ρυθμίσεις», άναψε τον διακόπτη και γύρνα πίσω. Το ζητά μία φορά.'))}${row(4, tr('Πάτα «Ενημέρωση». Αν το Android θέλει να ελέγξει πρώτα την εφαρμογή, άφησέ το.'))}</ol>
        <div class="wact"><button class="btn pri wide" type="button" data-act="updget">${tr('Ξεκίνα τη λήψη')}</button><button class="btn wide" type="button" data-c="">${tr('Κλείσιμο')}</button></div>`;
      if (!w) {
        w = window.TCWin.open({kind: 'info', icon: 'down', title: `${tr('Νέα έκδοση')} ${u.v}`, cls: 'choose updw', html});
        const me = w;
        w.onclose = () => (w = w === me ? null : w);
      } else {
        const b = w.el.querySelector('.wbody');
        b.innerHTML = html;
        b.scrollTop = 0;
      }
      window.TCMotion?.stagger(w.el.querySelectorAll('.uph li'), {gap: 45, ms: 180});
    }
    function get(u = window.TCUpdate?.()) {
      if (!/^https:\/\//.test(u?.url || '')) return;
      mark(u.v, true);
      const a = document.createElement('a');
      a.href = u.url;
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.append(a);
      a.click();
      a.remove();
    }
    return {
      init(api) {
        A = api;
        window.TCNews = {look, no, show};
        document.addEventListener('visibilitychange', () => document.hidden || look(3000));
      },
      route() {
        look();
      },
      click(t, ds) {
        if (ds.act === 'updwin') return show(), true;
        if (ds.act === 'updhow') return how(), true;
        if (ds.act === 'updget') return get(), true;
        return false;
      },
      _test: {no, news, show, leaving}
    };
  })()
);

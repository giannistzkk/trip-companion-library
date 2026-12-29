/* Dromolo — library of ready trips: a public GitHub repository (dromolo-app/trip-library, free,
   also on GitHub Pages) holds tripapp/1 files and an index. The list is kept on the phone (tc.lib) for offline viewing;
   a trip has one file, in the language it was written in; its words in the others are in library/lang/ and f-words.js puts them in, so the list,
   the page and the added trip are in the language of the app (T.lib = {id, lang} remembers it). A ready trip that is in another language than the app
   gets one quiet question on Today, «in English?» (tc.lng.<id> = the language of a «no»): only texts that are still the very words of the
   library change, with «Undo». Each trip opens on a page of its own: the start date and «Add» first, then every day in short; it is added with the start
   date the user picks (all days shift, and f-times.js looks its trains up again for the new dates). «Δώρισε»: the open trip without booking codes,
   pass number, phones, people, expenses or journal, shared as a file + a prefilled GitHub issue to attach it to. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const REPO = 'dromolo-app/trip-library';
    const RAW_ = () => window.TCCfg?.first('library') || `https://raw.githubusercontent.com/${REPO}/main/`;
    let A,
      busy = false, // the list is being refreshed
      adding = false, // (apart: a slow refresh must not stop a trip that is already on the phone)
      err = '',
      open = null,
      full = null, // the opened trip itself, for its days
      start = '',
      gave = false,
      ready = false, // the list that came with the app has been read
      listY = 0,
      stopW = null;
    // while something is loading: the board of departures, never an empty screen
    const wait = (sel, title) => {
      const el = A.$(sel);
      if (el)
        stopW = A.aiWriting(el, title, [
          tr('Ανοίγω το ταξίδι…'),
          tr('Βάζω τις μέρες στη σειρά…'),
          tr('Ελέγχω ότι όλα ταιριάζουν…')
        ]);
    };
    const plain = s => A.plain(s);
    // the list that came with the app (www/library/) is always there; a newer one from the network adds to it
    let own = null;
    // the list comes from the network: numbers must be numbers, texts texts, and what has no name or file is left out
    const good = n =>
      Array.isArray(n?.trips)
        ? {
            ...n,
            trips: n.trips
              .filter(t => t && typeof t.id === 'string' && typeof t.file === 'string' && !/^[a-z]+:|^\/|\.\./i.test(t.file))
              .map(t => ({...t, title: String(t.title ?? ''), days: Math.max(0, Math.round(+t.days) || 0), countries: (Array.isArray(t.countries) ? t.countries : []).map(String)}))
          }
        : null;
    const lib = () => {
      const n = good(A.S.get('tc.lib', null));
      if (!own) return n;
      if (!n) return own;
      const ids = new Set(n.trips.map(t => t.id));
      // (an older library has no words in other languages: those of the app)
      const has = new Map(own.trips.map(t => [t.id, t.in]));
      return {...n, trips: [...own.trips.filter(t => !ids.has(t.id)), ...n.trips.map(t => (t.in || !has.get(t.id) ? t : {...t, in: has.get(t.id)}))]};
    };
    async function loadOwn() {
      if (own) return;
      try {
        const r = await fetch('library/index.json');
        if (r.ok) own = await r.json();
      } catch (e) {}
      ready = true;
    }
    async function tripFile(it) {
      if (own?.trips.some(t => t.id === it.id))
        try {
          const r = await fetch('library/' + it.file);
          if (r.ok) return await r.json();
        } catch (e) {}
      const r = await TCNet.fetch(RAW_() + it.file);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }
    // ---------- languages
    const ui = () => I18N.ui || 'en',
      home = it => (it.lang === 'el' ? 'el' : 'en'),
      // a trip that somebody gave to the library has no words in other languages: it is added as it is
      has = (it, l) => home(it) === l || !!it.in?.[l];
    // the card of a trip in the traveller's language
    const card = t => {
      const x = ui() !== t.lang && t.in?.[ui()];
      return x && typeof x === 'object' ? {...t, title: String(x.title || t.title), sub: String(x.sub || ''), desc: String(x.desc || ''), countries: (Array.isArray(x.countries) ? x.countries : t.countries).map(String), said: ui()} : {...t, said: home(t)};
    };
    const packs = {};
    // the words of a language: with the app, or next to the trip when the trip is newer than the app
    function pack(l, it) {
      const mine = own?.trips.some(t => t.id === it.id),
        k = l + mine;
      return (packs[k] ||= (async () => {
        const u = `library/lang/${l}.json`,
          r = mine ? await fetch(u) : await TCNet.fetch(RAW_() + u.slice(8));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })().catch(e => {
        delete packs[k];
        throw e;
      }));
    }
    // text of the trip's own file → in language l. Spanish, German and Italian are written from the English
    async function sayer(it, l) {
      const from = home(it);
      if (l === from) return s => s;
      const L = from === 'el' && l !== 'en' ? ['en', l] : [l];
      const F = [];
      for (const x of L) F.push(TCWords.engine(await pack(x, it), it.id));
      return F.length === 1 ? s => F[0](s) : s => F[1](F[0](s));
    }
    // the whole trip in the language of the app; when its words cannot be read, as it was written
    async function inMine(T, it, quiet) {
      const l = ui(),
        N = A.norm(T); // (first: the ticks are kept by the words that the trip was written with)
      if (!has(it, l)) return N;
      try {
        const N2 = TCWords.put(N, await sayer(it, l));
        N2.lib = {id: it.id, lang: l};
        return N2;
      } catch (e) {
        if (!quiet) A.toast(tr('Δεν φορτώθηκαν τα κείμενα στη γλώσσα σου. Το ταξίδι μπήκε στη γλώσσα που γράφτηκε.'));
        N.lib = {id: it.id, lang: home(it)};
        return N;
      }
    }
    // the question on Today
    let asked = {id: '', ui: '', it: null, T: null};
    const curLang = (T, it) => T.lib?.lang || home(it);
    // which ready trip is it? the new ones say it, the older ones by title and then by their texts
    async function whose(T) {
      const L = lib()?.trips || [];
      const L2 = T.lib ? L.filter(t => t.id === T.lib.id) : L.filter(t => t.title === T.title || (t.sub && t.sub === T.sub));
      for (const it of L2) {
        if (curLang(T, it) === ui() || !has(it, ui())) continue;
        const N = await turned(T, it).catch(() => null);
        if (N && N.n && (T.lib || N.n > N.own / 2)) return {it, T: N.T};
      }
      return null;
    }
    // the trip with the ready texts in the other language
    async function turned(T, it) {
      const base = A.norm(await tripFile(it)),
        one = await sayer(it, curLang(T, it)),
        two = await sayer(it, ui());
      let was = [];
      try {
        was = await (await fetch('library/lang/was.json')).json();
      } catch (e) {}
      const older = s => was.reduce((x, [a, b]) => x.replaceAll(b, a), s);
      const N = TCWords.swap(
        T,
        base,
        s => [one(s), s, older(s)].flatMap(x => [x, ...(window.TCServer?.shut() ? [honestly(x)] : [])]),
        s => (window.TCServer?.shut() ? honestly(two(s)) : two(s))
      );
      N.T.lib = {id: it.id, lang: ui()};
      return N;
    }
    function offer() {
      const T = A.T,
        id = A.curId;
      if (!T || !ready || (T.lib && T.lib.lang === ui()) || A.S.get('tc.lng.' + id, '') === ui()) return '';
      if (asked.id !== id || asked.ui !== ui()) {
        const me = (asked = {id, ui: ui(), it: null});
        whose(T)
          .then(x => {
            if (asked !== me || !x) return;
            asked.it = x.it;
            if (A.view === 'today') A.renderToday();
          })
          .catch(() => {});
        return '';
      }
      return asked.it
        ? `<div class="pad"><div class="note" id="lngbox"><p><b>${tr('Να γίνει στα ελληνικά;')}</b> ${tr('Αυτό το έτοιμο ταξίδι είναι σε άλλη γλώσσα. Αλλάζουν μόνο τα έτοιμα κείμενα: ό,τι έγραψες ή άλλαξες εσύ μένει όπως είναι.')}${part()}</p><div class="btns"><button class="btn small" type="button" data-act="lngyes">${tr('Ναι, άλλαξέ το')}</button><button class="btn small" type="button" data-act="lngno">${tr('Όχι')}</button></div></div></div>`
        : '';
    }
    const part = () => (['es', 'de', 'it'].includes(ui()) ? ' ' + tr('Κάποιες περιγραφές είναι στα αγγλικά.') : '');
    async function turn() {
      const id = A.curId,
        it = asked.it,
        was = A.T && A.sig(A.T);
      if (!it) return;
      const N = await turned(A.T, it).catch(() => null);
      if (A.curId !== id) return;
      if (A.sig(A.T) !== was) return turn(); // (something changed meanwhile)
      if (!N) return A.toast(tr('Δεν φορτώθηκαν τα κείμενα. Δοκίμασε ξανά με internet.'));
      const u = A.undoable(() => {
        const T = A.T;
        Object.keys(T).forEach(k => delete T[k]);
        Object.assign(T, N.T);
      });
      if (!u) return;
      window.TCTurn.words(id);
      asked = {id: '', ui: '', it: null};
      A.renderAll();
      A.toast(tr('Το ταξίδι είναι τώρα στα ελληνικά.'), {
        label: tr('Αναίρεση'),
        run: async () => {
          if (!(await A.undo(u))) return;
          asked = {id: '', ui: '', it: null};
        }
      });
    }
    // the ones that were written in the traveller's language first, the others after them in the same order
    // («Milan → Naples, 10 days»: the days are already written before it)
    const short = t => String(t.sub || '').replace(/(^|,\s*)\d+\s*(days|μέρες)$/i, '');
    const mineFirst = L => {
      const l = I18N.ui === 'el' ? 'el' : 'en';
      return [...L].sort((a, b) => (a.lang === l ? 0 : 1) - (b.lang === l ? 0 : 1));
    };
    async function refresh() {
      busy = true;
      err = '';
      render();
      try {
        await TCNet.run(
          tr('Έτοιμα ταξίδια'),
          async () => {
            const r = await TCNet.fetch(RAW_() + 'index.json', {cache: 'no-cache'});
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const j = await r.json();
            if (!Array.isArray(j.trips)) throw new Error('index');
            A.S.set('tc.lib', {...j, fetched: TCClock.real()});
          },
          {quiet: true}
        );
      } catch (e) {
        err = navigator.onLine
          ? tr('Δεν φορτώθηκε η βιβλιοθήκη.') + ' ' + (window.TCNet?.why?.(e) || '')
          : tr('Χρειάζεται internet για να φορτώσει η βιβλιοθήκη.');
      } finally {
        busy = false;
        render();
      }
    }
    // the ready trips say that the app looks at an estimated hour again: not true where the timetables are closed (Google Play)
    // i18n-off (the trip's own words, in the languages of the library)
    const HONEST = [
      ['the one of your day is checked again by the app.', 'for your own day look at the official page of the railway.'],
      ['της δικής σου μέρας το ξαναελέγχει η εφαρμογή.', 'για τη δική σου μέρα δες την επίσημη σελίδα του σιδηροδρόμου.'],
      ['la app vuelve a comprobar el de tu día.', 'para tu día mira la página oficial del ferrocarril.'],
      ['den deines Tages prüft die App noch einmal.', 'für deinen Tag schau auf die offizielle Seite der Bahn.'],
      ['quello del tuo giorno lo ricontrolla l’app.', 'per il tuo giorno guarda la pagina ufficiale della ferrovia.']
    ];
    const honestly = s => HONEST.reduce((x, [a, b]) => x.replaceAll(a, b), s);
    const honest = T =>
      window.TCServer?.shut()
        ? JSON.parse(honestly(JSON.stringify(T)))
        : T;
    // i18n-on
    // move every day so the trip starts on `start`
    function shift(T, start) {
      const d0 = T.days[0]?.date;
      if (!d0 || !start) return T;
      const n = A.dayDiff(d0, start);
      T.days.forEach(d => {
        d.date = A.addDays(d.date, n);
      });
      return T;
    }
    async function add(id, start) {
      const it = lib()?.trips.find(t => t.id === id);
      if (!it) return;
      if (adding) return;
      adding = true;
      const off = await A.cover(tr('Ετοιμάζω το ταξίδι…'), [
        tr('Βάζω τις μέρες στη σειρά…'),
        tr('Υπολογίζω τις ημερομηνίες…'),
        tr('Ετοιμάζω το «Σήμερα»…')
      ]);
      try {
        const file = await TCNet.run(card(it).title, () => tripFile(it), {retry: () => add(id, start)});
        const got = A.createTrip(A.norm(shift(honest(await inMine(file, it)), start)));
        if (!got) return;
        window.TCTurn.came(got, !!start && start !== A.addDays(A.today(), TCTurn.DEFAULT));
        A.done(tr('Το ταξίδι μπήκε στα ταξίδια σου'));
        open = null;
        location.hash = '#today';
      } catch (e) {
      } finally {
        adding = false;
        render();
        // (the first screen of the trip is drawn right after the address changes)
        setTimeout(off, 60);
      }
    }
    // the open trip, ready to give away
    function named() {
      const s = JSON.stringify({...A.T, people: []});
      return (A.T.people || []).filter(p => p.trim().length > 2 && new RegExp(`(?<!\\p{L})${p.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'iu').test(s));
    }
    function gift() {
      const T = JSON.parse(JSON.stringify(A.T));
      T.people = [];
      if (T.pass) T.pass.ref = '';
      (T.tickets || []).forEach(x => {
        x.code = '';
      });
      (T.stays || []).forEach(x => {
        x.code = '';
        x.phone = '';
      });
      if (T.sos) {
        T.sos.home = '';
        T.sos.calls = [];
      }
      // a phone may also stand in the words of the plan
      const tel = x =>
        typeof x === 'string'
          ? x.replace(/(?<![\d-])\+?\d(?:[ ().-]?\d){8,}(?!\d)/g, m => (/^\d{4}-\d\d-\d\d/.test(m) ? m : '•••'))
          : Array.isArray(x)
            ? x.map(tel)
            : x && typeof x === 'object'
              ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, ['geom', 'date', 'id'].includes(k) ? v : tel(v)]))
              : x;
      ['days', 'stays', 'tickets', 'lists'].forEach(k => (T[k] = tel(T[k])));
      return window.TCCodes.hide(T);
    }
    function render() {
      const el = A.$('#libbody');
      if (!el) return;
      stopW?.();
      stopW = null;
      if (open) return one(el);
      const L = lib();
      if (!L && (busy || !ready)) {
        el.innerHTML = '<div class="pad" id="libwait"></div>';
        return wait('#libwait', tr('Φορτώνω τα έτοιμα ταξίδια…'));
      }
      el.innerHTML = `${err && !L ? `<div class="pad"><p class="muted">${A.esc(err)}</p></div>` : ''}
      ${
        L
          ? `<ul class="libl">${mineFirst(L.trips)
              .map(card)
              .map(
                t => `<li><button type="button" class="libh" data-lib="${A.esc(t.id)}"><small>${t.days} ${trn(t.days, tr('μέρα'), tr('μέρες'))} · ${A.esc((t.countries || []).join(', '))}</small><b>${A.esc(t.title)}</b><span>${A.esc(t.desc || t.sub || '')}</span></button>
</li>`
              )
              .join('')}</ul>`
          : !busy
            ? `<div class="pad"><p class="muted">${tr('Πάτα «Ανανέωση» για να δεις τα ταξίδια της βιβλιοθήκης.')}</p></div>`
            : ''
      }
      <div class="pad"><div class="btns" style="margin-top:0"><button class="btn" type="button" data-act="libref" data-net ${busy ? 'disabled' : ''}>${busy ? tr('Φορτώνει…') : tr('Ανανέωση')}</button></div>
        ${err ? `<p class="muted">${A.esc(err)}</p>` : ''}${L ? `<p class="muted">${tr('Ενημερώθηκε')}: ${L.updated ? A.dm(L.updated) : ''} · ${L.trips.length} ${trn(L.trips.length, tr('ταξίδι'), tr('ταξίδια'))}</p>` : ''}</div>
      ${
        A.T
          ? `<div class="sec"><h3>${tr('Δώρισε το ταξίδι σου')}</h3><p class="muted">${tr('Το ταξίδι που έχεις ανοιχτό, χωρίς κωδικούς κρατήσεων, αριθμό πάσου, τηλέφωνα και ονόματα· τα έξοδα και το ημερολόγιο δεν μπαίνουν ποτέ. Μοιράσου το αρχείο και επισύναψέ το στο issue που ανοίγει (θέλει λογαριασμό GitHub, δωρεάν).')}</p>
        ${named().length ? `<p class="err">${tr('Μέσα στο πρόγραμμα υπάρχει ακόμα')}: ${A.esc(named().join(', '))}. ${tr('Αν δεν θέλεις να φαίνεται, σβήσ’ το πρώτα.')}</p>` : ''}
        <div class="btns"><button class="btn" type="button" data-act="libgive">${tr('Φτιάξε το αρχείο')}</button>${gave ? `<a class="btn pri" href="https://github.com/${REPO}/issues/new?title=${encodeURIComponent(tr('Νέο ταξίδι') + ': ' + plain(A.T.title))}&body=${encodeURIComponent(`${plain(A.T.title)} · ${A.T.days.length} ${trn(A.T.days.length, tr('μέρα'), tr('μέρες'))}\n\n${tr('Επισύναψε εδώ το αρχείο .json')}`)}" target="_blank" rel="noopener" data-net>${tr('Άνοιξε το issue στο GitHub')}</a>` : ''}</div></div>`
          : ''
      }
      <p class="muted pad">${tr('Η βιβλιοθήκη είναι δημόσια')}: ${window.TCPlat.play ? `<a href="https://github.com/${REPO}/tree/main/trips" target="_blank" rel="noopener">github.com/${REPO}</a>` : '<a href="https://dromolo-app.github.io/trip-library/" target="_blank" rel="noopener">dromolo-app.github.io/trip-library</a>'}</p>`;
    }
    // one trip: when, add, and what every day has
    const strip = s => A.esc(plain(String(s || '')));
    async function show(id) {
      if (A.view === 'library' && !open) listY = A.$('#main').scrollTop;
      if (A.view !== 'library') listY = 0;
      open = id;
      full = null;
      if (A.view === 'library') A.$('#main').scrollTop = 0;
      if (!ready) {
        render();
        await loadOwn();
        if (open !== id) return;
      }
      const it = lib()?.trips.find(t => t.id === id);
      render();
      if (!it) return;
      try {
        const T = await tripFile(it);
        const N = await inMine(T, it, true);
        if (open === id) full = N;
      } catch (e) {
        if (open === id) full = {err: true};
      }
      render();
    }
    function one(el) {
      const it = lib()?.trips.find(x => x.id === open),
        t = it && card(it);
      if (!t) {
        if (!ready || busy) {
          el.innerHTML = '<div class="pad" id="libwait"></div>';
          return wait('#libwait', tr('Φορτώνω τα έτοιμα ταξίδια…'));
        }
        open = null;
        return render();
      }
      start = start && start >= A.today() ? start : A.addDays(A.today(), window.TCTurn.DEFAULT);
      const T = full && !full.err ? full : null,
        sum = T ? T.budget.cats.reduce((n, c) => n + (c.plan || 0), 0) + (T.budget.reserve || 0) : 0,
        rows = T ? T.days.reduce((n, d) => n + d.rows.length, 0) : 0;
      el.innerHTML = `<div class="libone"><div class="pad"><h3 class="libt">${A.esc(t.title)}</h3><p>${A.esc(t.desc || t.sub || '')}</p>
        <p class="muted">${t.days} ${trn(t.days, tr('μέρα'), tr('μέρες'))}${T ? ` · ${rows} ${tr('στάσεις και οδηγίες')}` : ''}${sum ? ` · ~${A.esc(sum.toLocaleString(I18N.loc))} ${A.esc(T.currency)}` : ''}</p>
        <label class="fl"><span>${tr('Ξεκινάς στις')}</span><input type="date" id="libstart" value="${start}"></label>
        <p class="muted" id="libend"></p>
        <div class="btns"><button class="btn pri wide" type="button" data-libadd="${A.esc(t.id)}" ${adding ? 'disabled' : ''}>${tr('Πρόσθεσε στα ταξίδια μου')}</button></div>
        <p class="muted">${tr('Δεν έχει κρατήσεις: τα καταλύματα είναι προτάσεις και τα τρένα εκτίμηση. Η εφαρμογή ψάχνει τις ώρες για τη δική σου ημερομηνία.')}</p>${t.said !== home(it) && part() ? `<p class="muted" id="libpart">${part()}</p>` : t.lang && t.said !== ui() ? `<p class="muted" id="libpart">${tr(t.said === 'el' ? 'Αυτό το ταξίδι είναι στα ελληνικά.' : 'Αυτό το ταξίδι είναι στα αγγλικά.')}</p>` : ''}</div>
        ${
          T
            ? `<h3 class="cap">${tr('Μέρα με τη μέρα')}</h3><ol class="libdays">${T.days
                .map((d, i) => {
                  const L = d.rows.filter(r => /^<b>/.test(r.what)).map(r => strip(r.what));
                  return `<li><b>${i + 1}</b><div><small data-libday="${i}"></small><h4>${strip(d.title)}</h4><p>${(L.length ? L : d.rows.map(r => strip(r.what))).slice(0, 7).join(' · ')}</p></div></li>`;
                })
                .join('')}</ol>`
            : full?.err
              ? `<p class="muted pad">${tr('Χρειάζεται internet για να φορτώσει η βιβλιοθήκη.')}</p>`
              : '<div class="pad" id="libwait"></div>'
        }
        <div class="btns pad"><button class="btn" type="button" data-act="liblist">${tr('Όλα τα έτοιμα ταξίδια')}</button></div></div>`;
      dates(t.days);
      wait('#libwait', tr('Ανοίγω το ταξίδι…'));
    }
    // the dates of the days follow the chosen start
    function dates(n) {
      const e = A.$('#libend');
      if (e)
        e.textContent = `${A.wd(start)} ${A.dm(start)} – ${A.wd(A.addDays(start, n - 1))} ${A.dm(A.addDays(start, n - 1))}`;
      A.$$('#libbody [data-libday]').forEach(x => {
        const d = A.addDays(start, +x.dataset.libday);
        x.textContent = `${A.wd(d)} ${A.dm(d)}`;
      });
    }
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          if (e.target.id !== 'libstart' || !e.target.value) return;
          start = e.target.value;
          dates(lib()?.trips.find(t => t.id === open)?.days || 1);
        });
        loadOwn().then(() => {
          render();
          offer(); // (it draws Today again when there is something to ask)
          window.TCTurn.old(lib()?.trips);
        });
      },
      todayTop: () => offer(),
      removed(id) {
        A.S.del('tc.lng.' + id);
      },
      // the phone's Back: from a trip to the list
      back(v) {
        if (v !== 'library' || !open) return false;
        open = null;
        render();
        A.scrollBack(listY);
        return true;
      },
      views: {
        library: Object.assign(
          () => {
            render();
            const n = A.S.get('tc.lib', null);
            if (navigator.onLine && !busy && (!n || TCClock.real() - (n.fetched || 0) > 864e5)) refresh();
          },
          {noTrip: true}
        )
      },
      click(t, ds) {
        if (ds.libopen) {
          show(ds.libopen);
          return false;
        }
        if (ds.act === 'lngno') {
          A.S.set('tc.lng.' + A.curId, ui());
          A.renderToday();
          return true;
        }
        if (ds.act === 'lngyes') {
          turn();
          return true;
        }
        if (ds.act === 'libref') {
          refresh();
          return true;
        }
        if (ds.lib) {
          show(ds.lib);
          return true;
        }
        if (ds.act === 'liblist') {
          open = null;
          render();
          A.scrollBack(listY);
          return true;
        }
        if (ds.libadd) {
          add(ds.libadd, A.$('#libstart')?.value || '');
          return true;
        }
        if (ds.act === 'libgive') {
          A.shareFile(A.fileName(plain(A.T.title), 'json'), JSON.stringify(gift(), null, 1), 'application/json');
          gave = true;
          render();
          return true;
        }
        return false;
      },
      _test: {inMine, turned, card, lib, shift, honest, gift, refresh, setOwn: o => ((own = o), (ready = true))}
    };
  })()
);

/* Trip Companion — library of ready trips: a public GitHub repository (tripcompanion-app/trip-library, free,
   also on GitHub Pages) holds tripapp/1 files and an index. The list is kept on the phone (tc.lib) for offline viewing;
   each trip opens on a page of its own: the start date and «Add» first, then every day in short; it is added with the start
   date the user picks (all days shift, and f-times.js looks its trains up again for the new dates). «Δώρισε»: the open trip without booking codes,
   pass number, phones, people, expenses or journal, shared as a file + a prefilled GitHub issue to attach it to. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const REPO = 'tripcompanion-app/trip-library';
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
      return {...n, trips: [...own.trips.filter(t => !ids.has(t.id)), ...n.trips]};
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
    // the ones in the traveller's language first, the others after them in the same order
    // («Milan → Naples, 10 days»: the days are already written before it)
    const short = t => String(t.sub || '').replace(/(^|,\s*)\d+\s*(days|μέρες)$/i, '');
    const mineFirst = L => {
      const l = I18N.ui === 'el' ? 'el' : 'en';
      return [...L].sort((a, b) => (a.lang === l ? 0 : 1) - (b.lang === l ? 0 : 1));
    };
    // on the first screen: a few ready trips before anything has to be made
    function first() {
      const el = A.$('#newlib');
      if (!el) return;
      const L = mineFirst(lib()?.trips || []);
      el.hidden = !L.length;
      el.innerHTML = L.length
        ? `<h3 class="cap">${tr('Ξεκίνα από ένα έτοιμο ταξίδι')}</h3>${L.slice(0, 4)
            .map(
              t =>
                `<a class="golink" href="#library" data-libopen="${A.esc(t.id)}"><b>${A.esc(t.title)}</b><span>${t.days} ${trn(t.days, tr('μέρα'), tr('μέρες'))} · ${A.esc(short(t) || (t.countries || []).join(', '))}</span></a>`
            )
            .join(
              ''
            )}<div class="btns pad"><a class="btn wide" href="#library">${tr('Δες και τα')} ${L.length} ${trn(L.length, tr('έτοιμο ταξίδι'), tr('έτοιμα ταξίδια'))}</a></div><h3 class="cap">${tr('Ή φτιάξε δικό σου')}</h3>`
        : '';
    }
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
          ? tr('Δεν φορτώθηκε η βιβλιοθήκη.') + ' ' + (e.message || '')
          : tr('Χρειάζεται internet για να φορτώσει η βιβλιοθήκη.');
      } finally {
        busy = false;
        render();
      }
    }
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
        const T = shift(await TCNet.run(it.title, () => tripFile(it), {retry: () => add(id, start)}), start);
        const got = A.createTrip(A.norm(T));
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
      el.innerHTML = `<div class="pad"><div class="btns" style="margin-top:0"><button class="btn" type="button" data-act="libref" data-net ${busy ? 'disabled' : ''}>${busy ? tr('Φορτώνει…') : tr('Ανανέωση')}</button></div>
        ${err ? `<p class="muted">${A.esc(err)}</p>` : ''}${L ? `<p class="muted">${tr('Ενημερώθηκε')}: ${A.esc(L.updated || '')} · ${L.trips.length} ${trn(L.trips.length, tr('ταξίδι'), tr('ταξίδια'))}</p>` : ''}</div>
      ${
        L
          ? `<ul class="libl">${mineFirst(L.trips)
              .map(
                t => `<li><button type="button" class="libh" data-lib="${A.esc(t.id)}"><small>${t.days} ${trn(t.days, tr('μέρα'), tr('μέρες'))} · ${A.esc((t.countries || []).join(', '))}</small><b>${A.esc(t.title)}</b><span>${A.esc(t.desc || t.sub || '')}</span></button>
</li>`
              )
              .join('')}</ul>`
          : !busy
            ? `<div class="pad"><p class="muted">${tr('Πάτα «Ανανέωση» για να δεις τα ταξίδια της βιβλιοθήκης.')}</p></div>`
            : ''
      }
      ${
        A.T
          ? `<div class="sec"><h3>${tr('Δώρισε το ταξίδι σου')}</h3><p class="muted">${tr('Το ταξίδι που έχεις ανοιχτό, χωρίς κωδικούς κρατήσεων, αριθμό πάσου, τηλέφωνα και ονόματα· τα έξοδα και το ημερολόγιο δεν μπαίνουν ποτέ. Μοιράσου το αρχείο και επισύναψέ το στο issue που ανοίγει (θέλει λογαριασμό GitHub, δωρεάν).')}</p>
        ${named().length ? `<p class="err">${tr('Μέσα στο πρόγραμμα υπάρχει ακόμα')}: ${A.esc(named().join(', '))}. ${tr('Αν δεν θέλεις να φαίνεται, σβήσ’ το πρώτα.')}</p>` : ''}
        <div class="btns"><button class="btn" type="button" data-act="libgive">${tr('Φτιάξε το αρχείο')}</button>${gave ? `<a class="btn pri" href="https://github.com/${REPO}/issues/new?title=${encodeURIComponent(tr('Νέο ταξίδι') + ': ' + plain(A.T.title))}&body=${encodeURIComponent(`${plain(A.T.title)} · ${A.T.days.length} ${trn(A.T.days.length, tr('μέρα'), tr('μέρες'))}\n\n${tr('Επισύναψε εδώ το αρχείο .json')}`)}" target="_blank" rel="noopener" data-net>${tr('Άνοιξε το issue στο GitHub')}</a>` : ''}</div></div>`
          : ''
      }
      <p class="muted pad">${tr('Η βιβλιοθήκη είναι δημόσια')}: <a href="https://tripcompanion-app.github.io/trip-library/" target="_blank" rel="noopener">tripcompanion-app.github.io/trip-library</a></p>`;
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
        if (open === id) full = A.norm(T);
      } catch (e) {
        if (open === id) full = {err: true};
      }
      render();
    }
    function one(el) {
      const t = lib()?.trips.find(x => x.id === open);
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
        <p class="muted">${tr('Δεν έχει κρατήσεις: τα καταλύματα είναι προτάσεις και τα τρένα εκτίμηση. Η εφαρμογή ψάχνει τις ώρες για τη δική σου ημερομηνία.')}</p></div>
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
          first();
          render();
          window.TCTurn.old(lib()?.trips);
        });
      },
      // the phone's Back: from a trip to the list
      back(v) {
        if (v !== 'library' || !open) return false;
        open = null;
        render();
        A.scrollBack(listY);
        return true;
      },
      route(v) {
        if (v === 'new') first();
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
      _test: {shift, gift, refresh, first, setOwn: o => ((own = o), (ready = true))}
    };
  })()
);

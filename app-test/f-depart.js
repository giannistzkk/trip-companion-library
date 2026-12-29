/* Dromolo — the last hour before a train:
   · the right ticket is first on Today (from 60′ before until 15′ after the departure), as a picture; a tap makes it full screen
     with full brightness. Opened within 25′ of the departure, the app shows it full screen by itself, once per train.
     The document is found by its day and by the names in its title; «Another ticket» changes it (tc.tkpick.<id>).
   · delays: at 90, 45 and 20 minutes before, the live data of the railways are asked about this train (three small questions a
     train). Open app: a line on Today. Closed app: the phone itself asks (DelayReceiver) and notifies only when the train is late
     by 5′ or more, or cancelled; the notification opens «I missed the train» with the delay filled in.
     Not every railway gives live data: then it says so, and never «on time». */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const MIN = 6e4,
      BEFORE = [90, 45, 20],
      LATE = 5;
    let A,
      busy = '',
      pick = false,
      seq = 0;
    const plain = s => A.plain(s);
    const fold = s => A.fold(s);
    const N = () => window.TCX.find(x => x._test?.ends)?._test;
    const native = () => (window.Capacitor?.isNativePlatform?.() ? window.TCClock.plug('TCNative') : null);
    const keyOf = x => x.d.date + '|' + x.ri;
    const has = p => A.onMap(p);
    const on = () => A.S.get('tc.notif', {}).delay !== false;

    // ---------- the ticket
    // the train (bus, flight, ferry) that is about to leave or has just left
    function due(now = TCClock.now()) {
      return (N()?.list() || []).find(x => x.w - now <= 60 * MIN && now - x.w <= 15 * MIN) || null;
    }
    const words = s =>
      fold(s)
        .split(/[^\p{L}\d]+/u)
        .filter(w => w.length > 2 && !/^(hbf|gare|estacion|station|centrale|central|the|pdf|jpg|train|τρενο)$/.test(w));
    function tickets(x) {
      const e = N().ends(x),
        A1 = words(e.from),
        B1 = words(e.to),
        W = words(plain(x.r.what));
      const L = A.S.get('tc.docs.' + A.curId, []).filter(d => d.kind === 'ticket' && (!d.date || d.date === x.d.date));
      return L.map(d => {
        const t = new Set(words((d.title || '') + ' ' + (d.name || '')));
        const hit = l => l.some(w => t.has(w));
        return {d, s: (d.date === x.d.date ? 2 : 0) + (hit(A1) ? 3 : 0) + (hit(B1) ? 3 : 0) + (hit(W) ? 1 : 0)};
      })
        .filter(o => o.s > 0)
        .sort((a, b) => b.s - a.s || (b.d.ts || 0) - (a.d.ts || 0));
    }
    function ticketFor(x) {
      const L = tickets(x),
        p = A.S.get('tc.tkpick.' + A.curId, {})[keyOf(x)],
        me = L.find(o => o.d.id === p) || L[0];
      // sure: chosen by hand, or named after this train, or the only ticket of the day
      return me
        ? {doc: me.d, others: L.filter(o => o !== me).map(o => o.d), sure: me.d.id === p || me.s >= 5 || L.length === 1}
        : null;
    }
    // a booking code written in the trip, when there is no file
    function codeFor(x) {
      const e = N().ends(x),
        w = [...words(e.from), ...words(e.to)];
      return (A.T.tickets || []).find(t => t.code && words(t.title + ' ' + t.when).some(k => w.includes(k)));
    }
    // the pass stands right under the train it is for, also when Today is drawn again in pieces
    let undO;
    function under(root, box) {
      const put = () => {
        const nx = root.querySelector(':scope > .focus.train');
        if (!nx || !box.isConnected) return;
        box.classList.add('under');
        if (nx.nextElementSibling !== box) nx.after(box);
      };
      undO?.disconnect();
      undO = new MutationObserver(put);
      undO.observe(root, {childList: true});
      put();
    }
    function block() {
      A.$('#tknow')?.remove();
      const root = A.$('#today');
      if (!root || !A.T || A.T.days[A.sel - 1]?.date !== A.today()) return;
      const x = due();
      if (!x) return;
      const e = N().ends(x),
        t = ticketFor(x),
        c = !t && codeFor(x),
        pass = x.d.pass && A.T.pass?.name ? A.T.pass : null;
      if (!t && !c && !pass) return;
      const head = `<small>${tr('Το εισιτήριό σου')} · ${A.esc(A.short(x.r.t))}</small><b>${A.od(e.from, e.to)}</b>`;
      const h = t
        ? `<button type="button" class="tkpic" data-tkopen="${A.esc(t.doc.id)}" aria-label="${tr('Άνοιξε το εισιτήριο σε πλήρη οθόνη')}"><span class="tkcv"></span><em>${A.esc(t.doc.title || t.doc.name)} · ${tr('πλήρης οθόνη')}</em></button>
          ${t.others.length ? `<button type="button" class="lnk" data-act="tkother">${tr('Άλλο εισιτήριο')}</button>${pick ? `<div class="btns">${t.others.map(d => `<button type="button" class="btn small" data-tkpick="${A.esc(d.id)}">${A.esc(d.title || d.name)}</button>`).join('')}</div>` : ''}` : ''}`
        : c
          ? `<p class="tkcode">${A.esc(c.code)}</p><p class="muted">${A.esc(c.title)}</p>`
          : `<p class="tkcode">${A.esc(pass.ref || pass.name)}</p><p class="muted">${tr('Δείξε το πάσο με το σημερινό τρένο μέσα και την ταυτότητά σου.')}</p>`;
      const box = document.createElement('div');
      box.id = 'tknow';
      box.dataset.k = keyOf(x);
      box.innerHTML = head + h;
      root.insertBefore(box, root.firstChild);
      if (!t && !c)
        under(root, box);
      if (t) preview(box, t.doc);
      // near the departure: full screen by itself, once, and only when it is certainly the right one
      const left = x.w - TCClock.now(),
        seen = A.S.get('tc.tkshown', '');
      if (
        t?.sure &&
        left < 25 * MIN &&
        left > -5 * MIN &&
        seen !== A.curId + keyOf(x) &&
        A.view === 'today' &&
        !document.hidden &&
        !TCFiles.isOpen()
      ) {
        A.S.set('tc.tkshown', A.curId + keyOf(x));
        TCFiles.view(t.doc.id, t.doc.title, true).catch(() => {});
      }
    }
    async function preview(box, doc) {
      const my = ++seq;
      try {
        const r = await TCFiles.get(doc.id),
          c = r && (await TCFiles.firstPage(r, 900));
        const el = box.querySelector('.tkcv');
        if (my === seq && c && el) el.replaceChildren(c);
      } catch (e) {
        box.querySelector('.tkcv')?.remove();
      }
    }

    // ---------- the delay
    const url = x =>
      TCServer.base() && TCServer.base() + TCServer.planUrl(x.r.from, x.r.to, x.w - 25 * MIN, 8);
    const tol = x => (/~|περίπου|approx/i.test(x.r.t) ? 15 : 4);
    // this train among the answers: the ride whose planned departure is closest to ours
    function find(j, w, tolerance) {
      let best = null;
      (j.itineraries || []).forEach(I =>
        (I.legs || []).forEach(l => {
          if (l.mode === 'WALK' || !l.scheduledStartTime) return;
          const off = Math.abs(new Date(l.scheduledStartTime) - w) / MIN;
          if (off <= tolerance && (!best || off < best.off)) best = {off, l};
        })
      );
      if (!best) return {found: false};
      const l = best.l;
      return {
        found: true,
        live: !!l.realTime,
        cancelled: !!l.cancelled,
        late: l.realTime ? Math.round((new Date(l.startTime) - new Date(l.scheduledStartTime)) / MIN) : 0,
        track: l.from?.track || ''
      };
    }
    const store = () => A.S.get('tc.delay.' + A.curId, {});
    async function check(x) {
      const k = keyOf(x),
        id = A.curId;
      if (busy === k || TCClock.on || TCServer.shut() || !has(x.r.from) || !has(x.r.to)) return;
      busy = k;
      try {
        const r = await TCNet.run(
          tr('Καθυστερήσεις'),
          () => TCServer.plan(x.r.from, x.r.to, x.w - 25 * MIN, {n: 8}),
          {quiet: true, thin: true}
        );
        A.S.set('tc.delay.' + id, {[k]: {...find(r, x.w, tol(x)), ts: TCClock.now()}});
      } catch (e) {
      } finally {
        busy = '';
      }
      if (A.curId === id) line();
    }
    function tick() {
      if (!A.T || document.hidden) return;
      const now = TCClock.now(),
        x = (N()?.list() || []).find(y => y.w > now - 10 * MIN);
      if (x && x.w - now < 100 * MIN && on() && navigator.onLine) {
        const last = store()[keyOf(x)]?.ts || 0,
          left = (x.w - now) / MIN,
          mark = [...BEFORE].reverse().find(m => left <= m);
        // one question for every mark that has passed since the last one
        if (mark && last < x.w - mark * MIN) check(x);
      }
      if (A.view === 'today') {
        line();
        const d = due(),
          b = A.$('#tknow');
        if ((d ? keyOf(d) : '') !== (b?.dataset.k || '')) block();
      }
    }
    function line() {
      A.$('#dlnow')?.remove();
      const root = A.$('#today');
      if (!root || A.T.days[A.sel - 1]?.date !== A.today()) return;
      const x = (N()?.list() || []).find(y => y.w > TCClock.now() - 10 * MIN),
        s = x && store()[keyOf(x)];
      if (!s || x.w - TCClock.now() > 100 * MIN) return;
      const bad = s.cancelled || (s.live && s.late >= LATE),
        at = new Date(s.ts).toLocaleTimeString(I18N.loc, {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}),
        nw = A.mins(x.r.t) + s.late;
      const t = s.cancelled
        ? `<b>${tr('Το τρένο σου ακυρώθηκε')}</b>`
        : bad
          ? `<b>${tr('Το τρένο σου αργεί')} ${s.late}′ · ${tr('φεύγει')} ${String(Math.floor(nw / 60) % 24).padStart(2, '0')}:${String(nw % 60).padStart(2, '0')}</b>`
          : s.live
            ? `<b class="okt">${A.mark()}${tr('Το τρένο σου είναι στην ώρα του')}</b>`
            : `<span>${tr('Για αυτό το τρένο δεν υπάρχουν ζωντανά δεδομένα: κοίτα τον πίνακα του σταθμού.')}</span>`;
      const box = document.createElement('div');
      box.id = 'dlnow';
      box.className = bad ? 'bad' : '';
      box.innerHTML = `${t}<small>${s.live ? tr('Ζωντανά') + ' · ' : ''}${at}${s.track ? ` · ${tr('Αποβάθρα')} ${A.esc(s.track)}` : ''} · <a href="#sources">${tr('Πηγές')}</a></small>${bad ? `<button type="button" class="btn small pri" data-act="dlplan">${tr('Δες τι αλλάζει')}</button>` : ''}`;
      const tk = A.$('#tknow');
      if (tk) tk.after(box);
      else root.insertBefore(box, root.firstChild);
    }
    // the phone asks by itself while the app is closed
    let watchT = 0;
    function watch() {
      if (!native()?.watch) return;
      clearTimeout(watchT);
      watchT = setTimeout(tell, 1500);
    }
    // (the app is left before the pause is over, right after a trip was deleted: the phone hears it now)
    const leave = () => document.hidden && watchT && tell();
    function tell() {
      clearTimeout(watchT);
      watchT = 0;
      const P = native();
      if (!P?.watch) return;
      const now = TCClock.now(),
        c = A.S.get('tc.notif', {});
      const L =
        c.on && on() && !TCServer.shut()
          ? window.TCTurn.each(t =>
            (N()?.list() || [])
              .filter(x => x.w > now && x.w < now + 3 * 864e5 && has(x.r.from) && has(x.r.to))
              .slice(0, 6)
              .map(x => {
                const e = N().ends(x);
                return {
                  key: t.id + '~' + keyOf(x), // (the tap opens this trip)
                  own: TCServer.own(),
                  url: url(x),
                  dep: x.w,
                  tol: tol(x),
                  min: LATE,
                  at: BEFORE.map(m => x.w - m * MIN).filter(t => t > now + 6e4),
                  late: tr('Το τρένο σου αργεί') + ' {n}′',
                  gone: tr('Το τρένο σου ακυρώθηκε'),
                  body: `${A.short(x.r.t)} ${e.from} → ${e.to}. ${tr('Πάτα για να δεις τι αλλάζει.')}`
                };
              }))
              .sort((a, b) => a.dep - b.dep)
              .slice(0, 6)
          : [];
      P.watch({list: JSON.stringify(L)}).catch(() => {});
    }
    function openPlan(key, late) {
      window.TCPlanB?.open(key, late);
      location.hash = '#planb';
    }
    return {
      init(api) {
        A = api;
        setInterval(tick, 30e3);
        setTimeout(tick, 2500);
        document.addEventListener('visibilitychange', () => (document.hidden ? leave() : setTimeout(tick, 300)));
        document.addEventListener('change', e => e.target.dataset?.nf && watch());
        window.TCDepart = {
          open: (k, late) => {
            const [id, row] = /~/.test(k || '') ? k.split('~') : [A.curId, k];
            if (row && A.switchTo(id)) openPlan(row, +late || 0);
          }
        };
        setTimeout(watch, 4000);
      },
      todayAfter() {
        pick = false;
        block();
        line();
      },
      saved: watch,
      renew: watch,
      route(v) {
        if (v === 'today') setTimeout(tick, 0);
      },
      click(t, ds) {
        if (ds.tkopen) {
          TCFiles.view(ds.tkopen, t.querySelector('em')?.textContent.split(' · ')[0], true).catch(() => {});
          return true;
        }
        if (ds.act === 'tkother') {
          pick = !pick;
          block();
          return true;
        }
        if (ds.tkpick) {
          const x = due(),
            P = A.S.get('tc.tkpick.' + A.curId, {});
          if (x) P[keyOf(x)] = ds.tkpick;
          A.S.set('tc.tkpick.' + A.curId, P);
          pick = false;
          block();
          return true;
        }
        if (ds.act === 'dlplan') {
          const x = (N()?.list() || []).find(y => y.w > TCClock.now() - 10 * MIN),
            s = x && store()[keyOf(x)];
          if (x) openPlan(keyOf(x), s?.cancelled ? 0 : s?.late || 0);
          return true;
        }
        return false;
      },
      removed(id) {
        ['tkpick', 'delay'].forEach(k => A.S.del(`tc.${k}.${id}`));
      },
      _test: {watch, find, due, ticketFor, block, line, words}
    };
  })()
);

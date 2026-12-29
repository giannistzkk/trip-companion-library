/* Dromolo — seat reservations (#seats, window.TCSeats): every train of the plan with what it wants (compulsory, optional, not
   needed, unknown), where that is written and when it was read, and what has been done about it: to do / booked / cancelled, with
   code, coach, seat, price and the ticket. The plan check, the pass check, the timetable screen and Today read from here.
   What it wants: your own choice first, then rail-rules.js, then what the plan itself says about this train, else «unknown».
   Kept in tc.seats.<id>: {key: {man, st, code, coach, seat, price, free, doc, t, exp}}, key = date|from|to (not the time: a changed
   time is noticed). The price goes to Expenses once (exp = that entry). Reminders are part of the trip's notifications (f-alerts.js). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const DAYS = [60, 30, 14, 7, 2];
    const NEAR = 30; // days before, when a reservation that is missing turns red (here, in the plan check and in the pass check)
    let A,
      open = '';
    const plain = s => A.plain(s);
    const store = () => A.S.get('tc.seats.' + A.curId, {});
    const save = S => A.S.set('tc.seats.' + A.curId, S);
    const NEED = () => ({
      req: tr('Υποχρεωτική'),
      opt: tr('Προαιρετική'),
      none: tr('Δεν χρειάζεται'),
      '?': tr('Δεν το ξέρω')
    });
    const ST = () => ({todo: tr('Να γίνει'), done: tr('Κλείστηκε'), off: tr('Ακυρώθηκε')});
    const NOSEAT = /χωρίς κράτηση|κράτηση:?\s*όχι|no reservation|without reservation/i,
      MUST =
        /υποχρεωτικ\p{L}* κράτηση|κράτηση:?\s*υποχρεωτικ|compulsory reservation|reservation (is )?(compulsory|required|mandatory)/iu;

    // every train, in the order of the trip
    function list(T = A.T) {
      const S = T === A.T ? store() : {},
        seen = {};
      return (
        window.TCPass.trains(T)
          // (a ticket to buy or «change of train» is not a train)
          .filter(x => {
            const e = window.TCNext?.ends(x);
            return e?.from || e?.to || (x.r.mode === 'train' && x.r.t && x.b.name && !x.b.local);
          })
          .map(x => {
            const e = window.TCNext?.ends(x) || {from: '', to: ''};
            let k = [x.d.date, e.from || plain(x.r.what).slice(0, 40), e.to].join('|');
            seen[k] = (seen[k] || 0) + 1;
            if (seen[k] > 1) k += '|' + seen[k];
            const s = S[k] || {},
              own = x.bought && !x.d.pass,
              day = plain(x.d.passInfo),
              words = x.text + ' ' + (NOSEAT.test(day) && !MUST.test(day) ? day : '');
            let need = '?',
              why = 'none';
            if (own) [need, why] = ['none', 'ticket'];
            else if (x.b.name && x.b.res !== '?') [need, why] = [x.b.res, 'rule'];
            else if (NOSEAT.test(words)) [need, why] = ['none', 'plan'];
            else if (MUST.test(words)) [need, why] = ['req', 'plan'];
            if (s.man) [need, why] = [s.man, 'you'];
            const st = s.st || (need === 'req' ? 'todo' : '');
            return {
              ...x,
              k,
              from: e.from,
              to: e.to,
              need,
              why,
              st,
              s,
              left: A.dayDiff(A.today(), x.d.date),
              // booked for another time than the plan has now
              moved: s.st === 'done' && !!s.t && s.t !== plain(x.r.t)
            };
          })
      );
    }
    const pending = (L = list()) => L.filter(x => x.need === 'req' && x.st !== 'done' && x.left >= 0);
    // free reservations of the pass: what the pass note says, or the number the traveller gave
    function free(T = A.T) {
      const c = A.S.get('tc.seatfree.' + A.curId, null);
      if (c != null) return +c;
      const m = /(\d+)\s*(?:δωρεάν κρατήσ|free (?:seat )?reserv|credits?\b)/i.exec(plain(T.pass?.note));
      return m ? +m[1] : 0;
    }
    // the trains that a free reservation of the pass will cover: those the plan names («credit #1»), then all the rest when
    // there are enough for all. A plain number of keys: the price is not shown for them
    const CREDIT = /credit\s*#?\s*\d|δωρεάν κράτηση|free (?:seat )?reservation|με credit/i;
    function covered(L = list(), T = A.T) {
      const out = new Set(L.filter(x => x.s.free).map(x => x.k)),
        P = L.filter(x => x.need === 'req' && x.st !== 'done' && x.st !== 'off' && !x.s.free),
        named = x => CREDIT.test(x.text);
      let n = T.pass ? free(T) - used(L) : 0;
      L.filter(x => x.st !== 'done' && x.st !== 'off' && !x.s.free && x.need !== 'none' && named(x)).forEach(x => {
        if (n-- > 0) out.add(x.k);
      });
      const rest = P.filter(x => !out.has(x.k));
      if (rest.length && rest.length <= n) rest.forEach(x => out.add(x.k));
      return out;
    }
    let cov = new Set(); // of the screen, counted once for all its rows
    const used = L => L.filter(x => x.st === 'done' && x.s.free).length;
    // where the free ones save the most, when they are not enough
    function worth(L = list()) {
      const n = free() - used(L),
        P = pending(L).filter(x => x.b.n != null);
      return n > 0 && pending(L).length > n ? P.sort((a, b) => b.b.n - a.b.n).slice(0, n) : [];
    }

    const day = iso => iso.slice(8) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
    function source(x) {
      if (x.why === 'you') return tr('το όρισες εσύ');
      if (x.why === 'plan') return tr('από το δικό σου πλάνο');
      if (x.why === 'ticket') return tr('ταξιδεύεις με δικό σου εισιτήριο');
      if (x.why === 'rule')
        return `<a href="${A.esc(x.b.src)}" target="_blank" rel="noopener" data-net>Interrail</a>, ${tr('έλεγχος')} ${day(x.b.checked)}`;
      return tr('καμία πηγή δεν το λέει για αυτό το τρένο');
    }
    const when = x =>
      x.left < 0
        ? tr('πέρασε')
        : x.left === 0
          ? tr('σήμερα')
          : x.left === 1
            ? tr('αύριο')
            : tr('σε {n} μέρες').replace('{n}', x.left);
    const num = v => {
      const n = TCNum(v);
      return n != null && n >= 0 && n < 1e10 ? Math.round(n * 100) / 100 : null;
    };
    function where(x) {
      const B = window.TCRail.book,
        d = /discover\s?eu/i.test(plain(A.T.pass?.name));
      return d && free() > 0 ? B.discovereu : B.interrail;
    }
    function row(x) {
      const N = NEED(),
        s = x.s,
        o = open === x.k,
        red = x.need === 'req' && x.st !== 'done' && x.left >= 0 && x.left <= 30,
        seat = [s.coach && `${tr('βαγόνι')} ${s.coach}`, s.seat && `${tr('θέση')} ${s.seat}`]
          .filter(Boolean)
          .join(' · ');
      return `<li class="${red ? 'bad' : ''}" data-seat="${A.esc(x.k)}">
        <button type="button" class="sthd" data-stopen="${A.esc(x.k)}" aria-expanded="${o}">${A.leg({t: A.short(x.r.t), date: x.d.date, a: x.from || (x.to ? '' : plain(x.r.what).slice(0, 60)), b: x.to, more: `<small>${when(x)}</small><span class="stl"><i class="${x.need === 'req' ? 'must' : ''}">${N[x.need]}</i>${x.st ? `<i class="${x.st}${x.left > NEAR ? ' far' : ''}">${x.st === 'done' ? A.mark() : ''}${ST()[x.st]}</i>` : ''}${x.need === 'req' && cov.has(x.k) ? `<em>${tr('δωρεάν με το πάσο')}</em>` : ''}${seat ? `<em>${A.esc(seat)}</em>` : ''}</span>`})}</button>
        ${
          x.moved
            ? `<div class="ckq"><p>${tr(
                'Η ώρα άλλαξε από {a} σε {b}. Η κράτηση ίσως δεν ισχύει: έλεγξε με τον σιδηρόδρομο.'
              )
                .replace('{a}', A.esc(s.t))
                .replace(
                  '{b}',
                  A.esc(A.short(x.r.t))
                )}</p><div class="btns"><button type="button" class="btn small" data-stkeep="${A.esc(x.k)}">${tr('Το έλεγξα, ισχύει')}</button><button type="button" class="btn small" data-stagain="${A.esc(x.k)}">${tr('Θέλει νέα κράτηση')}</button></div></div>`
            : ''
        }
        ${o ? form(x) : ''}</li>`;
    }
    function form(x) {
      const s = x.s,
        docs = A.S.get('tc.docs.' + A.curId, []).filter(d => d.kind === 'ticket'),
        f = (k, l, t = 'text') =>
          `<label class="fl"><span>${l}</span><input type="text" ${t === 'text' ? '' : 'inputmode="decimal"'} data-sf="${k}" value="${A.esc(s[k] ?? '')}" autocomplete="off"></label>`,
        info = [
          x.need === 'none'
            ? ''
            : cov.has(x.k)
              ? tr('Δωρεάν με το πάσο')
              : x.b.fee
                ? `${tr('Κοστίζει')} ${A.esc(x.b.fee)}`
                : '',
          x.b.sup && x.why === 'rule' ? `${tr('Υποχρεωτικό συμπλήρωμα')} ${A.esc(x.b.sup)}` : '',
          x.b.low && x.need === 'req' ? tr('Λίγες θέσεις για κατόχους πάσου: κλείσε νωρίς.') : ''
        ].filter(Boolean);
      return `<div class="stf">
        ${info.length ? `<p>${info.join('. ')}</p>` : ''}
        <p class="muted">${tr('Πηγή')}: ${source(x)}</p>
        <label class="fl"><span>${tr('Κράτηση θέσης')}</span><select data-stman="${A.esc(x.k)}">${Object.entries(NEED())
          .map(([v, l]) => `<option value="${v}" ${v === x.need ? 'selected' : ''}>${l}</option>`)
          .join('')}</select></label>
        ${s.man ? `<button type="button" class="lnk" data-stauto="${A.esc(x.k)}">${tr('Πίσω σε αυτό που λέει η πηγή')}</button>` : ''}
        ${x.st === 'done' ? '' : `<div class="btns"><a class="btn small" href="${where(x)}" target="_blank" rel="noopener" data-net>${tr('Πού την κλείνω')}</a></div>`}
        <div class="g2">${f('code', tr('Κωδικός'))}${f('price', `${tr('Τιμή')} (${A.CUR})`, 'text')}${f('coach', tr('Βαγόνι'))}${f('seat', tr('Θέση'))}</div>
        <label class="fl"><span>${tr('Εισιτήριο (εικόνα ή PDF)')}</span><select data-sf="doc"><option value="">${tr('Κανένα')}</option>${docs.map(d => `<option value="${A.esc(d.id)}" ${d.id === s.doc ? 'selected' : ''}>${A.esc(d.title || d.name)}</option>`).join('')}</select></label>
        <div class="btns"><button type="button" class="btn small" data-stadd="${A.esc(x.k)}">${tr('Βάλε αρχείο')}</button>${s.doc ? `<button type="button" class="btn small" data-stdoc="${A.esc(s.doc)}">${tr('Άνοιξε το εισιτήριο')}</button>` : ''}</div>
        ${free() ? `<label class="sw"><input type="checkbox" data-sf="free" ${s.free ? 'checked' : ''}><span><b>${tr('Δωρεάν κράτηση του πάσου')}</b></span></label>` : ''}
        <div class="btns">${x.st === 'done' ? `<button type="button" class="btn pri" data-stsave="${A.esc(x.k)}">${tr('Αποθήκευση')}</button><button type="button" class="btn" data-stoff="${A.esc(x.k)}">${tr('Ακυρώθηκε')}</button>` : `<button type="button" class="btn pri" data-stdone="${A.esc(x.k)}">${tr('Κλείστηκε')}</button>`}</div></div>`;
    }
    function render() {
      const el = A.$('#seatsbody');
      if (!el || !A.T) return;
      const L = list(),
        P = pending(L),
        fr = free(),
        W = worth(L).filter(x => !covered(L).has(x.k)),
        // what is urgent first: compulsory and not booked by date, then the rest by date
        O = [...P, ...L.filter(x => !P.includes(x) && x.left >= 0), ...L.filter(x => x.left < 0)];
      cov = covered(L);
      const on = A.S.get('tc.notif', {}).on;
      el.innerHTML = !L.length
        ? `<p class="pad muted">${tr('Δεν υπάρχουν τρένα στο πρόγραμμα.')}</p>`
        : `<div class="stbig"><div><small>${tr('Να κλειστούν')}</small><b class="${P.some(x => x.left <= NEAR) ? 'over' : ''}">${P.length}</b></div><div><small>${tr('Κλεισμένες')}</small><b>${L.filter(x => x.st === 'done').length}</b></div>${A.T.pass ? `<div><small>${tr('Δωρεάν του πάσου')}</small><b><button type="button" class="lnk stf" data-act="stfree">${fr ? tr('{a} από {b}').replace('{a}', used(L)).replace('{b}', fr) : '—'}</button></b></div>` : ''}</div>
        ${fr && P.length > fr - used(L) ? `<div class="pad"><p>${tr('Οι υποχρεωτικές είναι περισσότερες από τις δωρεάν που μένουν.')} ${W.length ? `${tr('Αξίζουν περισσότερο εδώ:')} ${W.map(x => `<b>${A.esc(x.from)} → ${A.esc(x.to)}</b> (${A.esc(x.b.fee)})`).join(', ')}.` : ''}</p></div>` : ''}
        <ul class="stls">${O.map(row).join('')}</ul>
        <div class="sec"><h3>${tr('Υπενθυμίσεις')}</h3><p class="muted">${on ? tr('Μία ειδοποίηση για όλες μαζί, μόνο για υποχρεωτικές που δεν έκλεισαν.') : tr('Οι ειδοποιήσεις είναι κλειστές.')} ${on ? '' : `<a href="#alerts">${tr('Άνοιξέ τες')}</a>`}</p>
        <div class="chips">${DAYS.map(d => `<button type="button" class="chip" data-stday="${d}" aria-pressed="${days().includes(d)}">${tr('{n} μέρες πριν').replace('{n}', d)}</button>`).join('')}${window.TCServer.shut() ? '' : `<button type="button" class="chip" data-stday="0" aria-pressed="${days().includes(0)}">${tr('Όταν βγει το δρομολόγιο')}</button>`}</div></div>
        <p class="pad muted">${tr('Οι τιμές είναι για 2η θέση, όπως τις γράφει η σελίδα του Interrail. Η εφαρμογή Rail Planner έχει τον τελευταίο λόγο.')}</p>`;
    }

    // ---------- reminders
    const days = () => A.S.get('tc.seatdays', [...DAYS, 0]);
    const say = P =>
      P.slice(0, 4)
        .map(x => `${A.dm(x.d.date)} ${x.from} → ${x.to}`)
        .join(' · ') + (P.length > 4 ? ` +${P.length - 4}` : '');
    const title = n =>
      n === 1 ? tr('Μένει να κλείσεις θέση σε 1 τρένο') : tr('Μένει να κλείσεις θέση σε {n} τρένα').replace('{n}', n);
    // one notification a day at most, at 10:00, for all that are still open
    function notifs() {
      const P = pending(),
        D = days().filter(Boolean),
        by = new Map();
      P.forEach(x =>
        D.forEach(n => {
          const at = A.addDays(x.d.date, -n);
          if (!by.has(at)) by.set(at, true);
        })
      );
      const out = [...by.keys()].map(date => {
        const open = P.filter(x => x.d.date >= date);
        return {
          key: 'seat' + date,
          title: title(open.length),
          body: say(open),
          at: new Date(date + 'T10:00:00'),
          view: 'seats'
        };
      });
      // the timetable of a day came out: told once
      const V = A.S.get('tc.times.' + A.curId, {}),
        told = A.S.get('tc.seattold.' + A.curId, {});
      const fresh = days().includes(0)
        ? P.filter(x => {
            const v = Object.entries(V).find(
              ([k]) => k.startsWith(x.d.date + '|') && k.endsWith(`|${x.from}|${x.to}`)
            )?.[1];
            return v && ['ok', 'diff'].includes(v.st) && x.left > 2 && !told[x.k];
          })
        : [];
      if (fresh.length) {
        const at = new Date(TCClock.now() + 60e3);
        out.push({key: 'seatout', title: tr('Βγήκε το δρομολόγιο: κλείσε θέση'), body: say(fresh), at, view: 'seats'});
        fresh.forEach(x => (told[x.k] = +at));
        A.S.set('tc.seattold.' + A.curId, told);
      }
      return out;
    }

    // ---------- changes
    const find = k => list().find(x => x.k === k);
    function put(k, o) {
      const S = store();
      S[k] = {...(S[k] || {}), ...o};
      Object.keys(S[k]).forEach(q => (S[k][q] === '' || S[k][q] == null) && delete S[k][q]);
      if (!Object.keys(S[k]).length) delete S[k];
      save(S);
    }
    // the price is one entry in Expenses: made, changed or removed with the reservation
    function money(k) {
      const x = find(k),
        s = store()[k] || {},
        n = s.st === 'done' && !s.free ? num(s.price) : null,
        E = A.exp,
        i = E.findIndex(e => e.id === s.exp);
      if (n) {
        const e = {
          ...(E[i] || {id: A.uid(), ts: TCClock.real(), date: x.d.date, cat: moveCat(), fix: true}),
          amt: n,
          memo: `${tr('Κράτηση')} ${x.from} → ${x.to}`
        };
        if (i >= 0) E[i] = e;
        else E.push(e);
        A.exp = E;
        put(k, {exp: e.id});
      } else if (i >= 0 && s.st === 'done') {
        A.hook('expenseDeleted', E[i]); // (the group hears of it too)
        A.exp = E.filter(e => e.id !== s.exp);
        put(k, {exp: ''});
      }
    }
    const moveCat = () => (A.T.budget.cats.find(c => c.id === 'move') || A.T.budget.cats[0])?.id || 'move';
    function read(k) {
      const li = [...A.$$('#seatsbody [data-seat]')].find(q => q.dataset.seat === k),
        o = {};
      li?.querySelectorAll('[data-sf]').forEach(
        i => (o[i.dataset.sf] = i.type === 'checkbox' ? i.checked || '' : i.value.trim())
      );
      return o;
    }
    function after() {
      render();
      A.renderMoney();
      A.renderToday();
      window.TCAlerts?.reschedule();
    }
    async function cancel(k) {
      const s = store()[k] || {},
        has = A.exp.some(e => e.id === s.exp);
      put(k, {st: 'off'});
      after();
      // the money that was paid stays in the expenses, unless they say otherwise
      const id = A.curId;
      if (has)
        A.toast(tr('Το έξοδο της κράτησης έμεινε στα Έξοδα.'), {
          label: tr('Σβήσε το'),
          run() {
            if (A.curId !== id) return;
            A.hook('expenseDeleted', A.exp.find(e => e.id === s.exp));
            A.exp = A.exp.filter(e => e.id !== s.exp);
            put(k, {exp: ''});
            after();
          }
        });
    }
    async function addFile(k) {
      const f = (await TCFiles.pick({accept: 'image/*,application/pdf', doc: true}))?.[0];
      if (!f) return;
      put(k, read(k));
      const x = find(k),
        b = await TCFiles.shrink(f).catch(e => TCFiles.sorry([[f, e]])),
        id = b && (await TCFiles.put(b, f.name || 'ticket.jpg').catch(() => null));
      if (!id) return;
      const kept = A.S.set('tc.docs.' + A.curId, [
        ...A.S.get('tc.docs.' + A.curId, []),
        {
          id,
          name: f.name || 'ticket.jpg',
          title: `${x.from} → ${x.to}`,
          kind: 'ticket',
          date: x.d.date,
          type: b.type,
          size: b.size,
          ts: TCClock.real()
        }
      ]);
      if (!kept) return TCFiles.del(id);
      put(k, {doc: id});
      after();
    }
    window.TCSeats = {
      NEAR,
      list: T => list(T),
      pending: () => pending(),
      free: () => free(),
      // the page of the reservations, with this train open
      show(k) {
        open = k;
        location.hash = '#seats';
        setTimeout(() => [...A.$$('#seatsbody [data-stopen]')].find(b => b.dataset.stopen === k)?.scrollIntoView({block: 'center'}), 350);
      },
      covered: L => covered(L),
      // the reservation of a row, when there is one
      booked: (di, ri) => list().find(x => x.di === di && x.ri === ri && x.st === 'done') || null
    };
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          const k = e.target.dataset?.stman;
          if (!k) return;
          put(k, {...read(k), man: e.target.value});
          after();
        });
      },
      views: {seats: render},
      notifs,
      // on the day: coach, seat and the ticket with one tap
      todayTop(d) {
        const L = list().filter(x => x.d.date === d.date && x.st === 'done');
        if (!L.length) return '';
        return L.map(x => {
          const s = x.s;
          return `<div class="seatnow">${A.leg({t: A.short(x.r.t), a: x.from, b: x.to})}<b>${A.mark()}${[s.coach && `${tr('Βαγόνι')} ${A.esc(s.coach)}`, s.seat && `${tr('Θέση')} ${A.esc(s.seat)}`, !s.coach && !s.seat && s.code ? A.esc(s.code) : ''].filter(Boolean).join(' · ') || tr('Κλεισμένη θέση')}</b>${s.doc ? `<button type="button" class="btn small" data-stdoc="${A.esc(s.doc)}">${tr('Εισιτήριο')}</button>` : ''}${x.moved ? `<a class="bad" href="#seats">${tr('Η ώρα άλλαξε: έλεγξε την κράτηση')}</a>` : ''}</div>`;
        }).join('');
      },
      click(t, ds) {
        if (ds.stopen) {
          open = open === ds.stopen ? '' : ds.stopen;
          window.TCFold.redraw(A.$('#seatsbody'), 'li[data-seat]', x => x.dataset.seat, '.stf', render);
          return true;
        }
        if (ds.stdone || ds.stsave) {
          const k = ds.stdone || ds.stsave,
            x = find(k),
            o = read(k);
          const ok = A.atomic(() => {
            put(k, {...o, st: 'done', t: store()[k]?.st === 'done' ? store()[k].t : plain(x.r.t)});
            money(k);
          });
          if (!ok) return true; // (what was written stays in the form)
          open = '';
          after();
          window.TCMotion?.tick([...A.$$('[data-seat]')].find(x => x.dataset.seat === k)?.querySelector('.gtk'));
          A.done(tr('Η κράτηση γράφτηκε'));
          return true;
        }
        if (ds.stoff) {
          cancel(ds.stoff);
          return true;
        }
        if (ds.stkeep) {
          put(ds.stkeep, {t: plain(find(ds.stkeep).r.t)});
          after();
          return true;
        }
        if (ds.stagain) {
          put(ds.stagain, {st: 'todo', code: '', coach: '', seat: '', t: ''});
          after();
          return true;
        }
        if (ds.stauto) {
          put(ds.stauto, {man: ''});
          after();
          return true;
        }
        if (ds.stadd) {
          addFile(ds.stadd);
          return true;
        }
        if (ds.stdoc) {
          TCFiles.view(ds.stdoc, tr('Εισιτήριο'), true).catch(() => A.toast(tr('Το αρχείο δεν βρέθηκε')));
          return true;
        }
        if (ds.stday != null) {
          const n = +ds.stday,
            D = days();
          A.S.set('tc.seatdays', D.includes(n) ? D.filter(q => q !== n) : [...D, n]);
          render();
          window.TCAlerts?.reschedule();
          return true;
        }
        if (ds.act === 'stfree') {
          A.askText(tr('Πόσες δωρεάν κρατήσεις έχει το πάσο;'), 'number').then(v => {
            if (v === '') return;
            A.S.set('tc.seatfree.' + A.curId, Math.max(0, parseInt(v) || 0));
            render();
          });
          return true;
        }
        return false;
      },
      expenseDeleted(e) {
        const S = store(),
          k = Object.keys(S).find(q => S[q].exp === e.id);
        if (!k) return;
        const was = S[k].price;
        put(k, {exp: '', price: ''});
        return n => put(k, {exp: n.id, price: was});
      },
      removed(id) {
        ['seats', 'seatfree', 'seattold'].forEach(k => A.S.del(`tc.${k}.${id}`));
      },
      _test: {list, covered, pending, free, worth, notifs, put, money, store, seats: true}
    };
  })()
);

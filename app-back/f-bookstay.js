/* Dromolo — the booking of a stay (hostel, hotel, hut): the form of what stay-read.js or the AI found, and how it goes into the trip.
   · a stay that the plan already has on those nights is proposed, never replaced without a tap, and never written twice
   · a deposit that waits is not «booked»: it is seen on the day, in the lists and in the plan check, with its last day. A reminder only when
     it is asked for. Nothing goes to the expenses before «Την πλήρωσα»
   · on the trip: stays[i].room, .terms and .dep = {amt, cur, by, paid, rem} (SCHEMA.md)
   f-booking.js reads the text and asks; here window.TCBookStay = {state, html, input, problem, write, pending, line} */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const BEFORE = 3; // days before the last day of a deposit
    let A;
    const plain = s => A.plain(s),
      fold = s => A.fold(s),
      fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => o[k] ?? m),
      R = () => window.TCStayRead;
    const sign = c => (c === 'EUR' ? '€' : c || ''),
      amount = (n, c) => (n == null ? '' : `${TCNumText(n)} ${sign(c)}`.trim());
    // «92 €», «92», «1.200 CZK» as somebody writes it
    const money = s => {
      s = String(s || '').trim();
      if (!s) return null;
      const m = window.TCMoney?.parse(s, A.CUR);
      if (m) return {amt: m.amt, cur: m.cur || A.CUR};
      const n = TCNum(s);
      return n == null || !/^[\d.,\s]+$/.test(s) ? null : {amt: n, cur: A.CUR};
    };
    // what was found → what the form holds (all of it text, as it is seen)
    const state = f => ({
      name: f.name || '',
      from: f.from || '',
      to: f.to || '',
      room: f.room || '',
      meals: f.meals || '',
      total: amount(f.total, f.cur),
      dep: amount(f.dep, f.depcur || f.cur),
      due: f.due || '',
      paid: !!f.paid,
      terms: f.terms || '',
      code: f.code || '',
      addr: f.addr || '',
      phone: f.phone || '',
      time: f.time || '',
      said: f.said || 0,
      into: null, // null: not chosen yet · 'new' · the number of a stay of the trip
      rem: false
    });
    // the nights of the booking that the trip has, and the stays that are there now
    function nights(S) {
      const n = S.from && S.to ? R().diff(S.from, S.to) : 0,
        on = n > 0 ? A.T.days.map((d, i) => i).filter(i => A.T.days[i].date >= S.from && A.T.days[i].date < S.to) : [];
      return {n, on, there: [...new Set(on.map(i => A.T.days[i].stay).filter(x => typeof x === 'number' && A.T.stays[x]))]};
    }
    const code = s => fold(plain(s)).replace(/[^a-z0-9α-ω]/g, '');
    const same = (S, s) => {
      const a = fold(S.name).replace(/\b(hotel|hostel|the)\b/g, '').trim(),
        b = fold(plain(s.name)).replace(/\b(hotel|hostel|the)\b/g, '').trim();
      return (S.code && s.code && code(s.code).includes(code(S.code))) || (a.length > 2 && b.length > 2 && (a.includes(b) || b.includes(a)));
    };
    const into = S => {
      const N = nights(S);
      if (!N.there.length) return 'new';
      if (S.into === 'new' || N.there.includes(S.into)) return S.into;
      return N.there.find(i => same(S, A.T.stays[i])) ?? null;
    };
    const nm = s => plain(s?.name) || tr('χωρίς όνομα');
    // what a choice will change, in words, before it is tapped
    function changes(S, to) {
      const N = nights(S),
        out = [],
        s = to === 'new' ? null : A.T.stays[to];
      const put = (k, a, b) => a && b && fold(plain(a)) !== fold(b) && !/^\s*$/.test(plain(a)) && out.push(`${k}: ${plain(a)} → ${b}`);
      if (s) {
        put(tr('Όνομα'), s.name, S.name);
        if (!shut(s.code)[1]) put(tr('Κράτηση'), s.code, S.code);
        put(tr('Κόστος'), s.cost, S.total);
      }
      N.on.forEach(i => {
        const d = A.T.days[i];
        if (typeof d.stay === 'number' && d.stay !== to) out.push(`${A.dm(d.date)}: ${nm(A.T.stays[d.stay])} → ${s ? nm({name: S.name || s.name}) : S.name || tr('νέα διαμονή')}`);
      });
      if (s && A.T.days.some((d, i) => d.stay === to && !N.on.includes(i))) out.push(tr('Το πρόγραμμα έχει εκεί κι άλλες νύχτες: μένουν όπως είναι.'));
      gone(S, to).forEach(j => {
        const n = fold(nm(A.T.stays[j]));
        if (n.length > 3 && N.on.some(i => A.T.days[i].rows.some(r => fold(plain(r.what) + ' ' + plain(r.how)).includes(n)))) out.push(fill(tr('Οι γραμμές της μέρας γράφουν ακόμα «{x}»: άλλαξέ τες στην Επεξεργασία.'), {x: nm(A.T.stays[j])}));
      });
      return out;
    }
    // the stays that no night would have any more
    const gone = (S, to) => {
      const N = nights(S);
      return N.there.filter(j => j !== to && !A.T.days.some((d, i) => d.stay === j && !N.on.includes(i)));
    };
    // [the text without «not booked yet», whether it said that]
    const shut = s => window.TCCheck?.shut?.(s) || [plain(s), false];

    // ---------- the form
    const day = d => `${A.wd(d)} ${A.dm(d)}`;
    function pick(k, v, label, L) {
      const known = L.some(x => x.date === v);
      return `<label class="fl"><span>${label}</span><select data-bs="${k}"><option value="" ${v ? '' : 'selected'}>${tr('Διάλεξε μέρα')}</option>${L.map(x => `<option value="${x.date}" ${x.date === v ? 'selected' : ''} ${A.opt({n: x.n, date: x.date, a: x.a})}>${day(x.date)}</option>`).join('')}${v && !known ? `<option value="${v}" selected>${day(v)}/${v.slice(0, 4)} (${tr('εκτός ταξιδιού')})</option>` : ''}</select></label>`;
    }
    function html(S, done) {
      const T = A.T,
        N = nights(S),
        to = into(S),
        D = T.days.map((d, i) => ({date: d.date, n: i + 1, a: A.txt(d.title || d.route || '') || `${tr('Μέρα')} ${i + 1}`})),
        end = T.days.length ? {date: A.addDays(T.days.at(-1).date, 1), n: '', a: tr('Μετά το ταξίδι')} : null;
      const f = (k, label, more = '') => `<label class="fl"><span>${label}</span><input type="text" data-bs="${k}" value="${A.esc(S[k])}" ${more}></label>`;
      // (what may be long takes the whole width and grows: nothing is cut)
      const g = (k, label, more = '') => `<label class="fl"><span>${label}</span><textarea class="one" rows="1" data-bs="${k}" ${more}>${A.esc(S[k])}</textarea></label>`;
      const out = N.n > 0 ? N.n - N.on.length : 0,
        notes = [
          !S.name ? tr('Το κείμενο δεν γράφει το όνομα του καταλύματος. Γράψε το εσύ.') : '',
          S.said && N.n > 0 && S.said !== N.n ? trn(S.said, tr('Το κείμενο γράφει {n} νύχτα. Δες τις μέρες.'), tr('Το κείμενο γράφει {n} νύχτες. Δες τις μέρες.')) : '',
          S.from && S.to && N.n <= 0 ? tr('Η αναχώρηση πρέπει να είναι μετά την άφιξη.') : '',
          out && N.on.length ? trn(out, tr('{n} νύχτα είναι εκτός ταξιδιού και δεν μπαίνει.'), tr('{n} νύχτες είναι εκτός ταξιδιού και δεν μπαίνουν.')) : '',
          N.n > 0 && !N.on.length ? tr('Αυτές οι νύχτες είναι εκτός ταξιδιού. Δεν μπορεί να μπει.') : ''
        ].filter(Boolean);
      const way = (v, b, L) =>
        `<button type="button" data-bsinto="${v}" aria-pressed="${String(to) === String(v)}"><i aria-hidden="true"></i><span><b>${A.esc(b)}</b>${L.map(x => `<span>${A.esc(x)}</span>`).join('')}</span></button>`;
      const ask =
        N.there.length && !done
          ? `<div class="bsask"><h4>${tr('Το πρόγραμμα έχει ήδη διαμονή εκεί')}</h4>${N.there
              .map(i => way(i, fill(tr('Να συμπληρωθεί στο «{x}»'), {x: nm(T.stays[i])}), changes(S, i)))
              .join('')}${way('new', tr('Να μπει νέα διαμονή'), changes(S, 'new'))}</div>`
          : '';
      const dep = money(S.dep);
      return `<div class="bkleg bkstay">
      ${g('name', tr('Κατάλυμα'), `placeholder="${A.esc(tr('Όνομα καταλύματος'))}" autocomplete="off"`)}
      ${pick('from', S.from, tr('Μέρα άφιξης'), D)}${pick('to', S.to, tr('Μέρα αναχώρησης'), end ? [...D, end] : D)}
      ${N.n > 0 ? `<p class="bsn"><b class="num">${trn(N.n, tr('{n} νύχτα'), tr('{n} νύχτες'))}</b></p>` : ''}
      ${notes.map(x => `<p class="muted bsnote">${A.esc(x)}</p>`).join('')}
      ${g('room', tr('Δωμάτιο'))}${g('meals', tr('Γεύματα'))}
      <div class="bsg">${f('total', tr('Σύνολο'), 'inputmode="text"')}${f('code', tr('Κωδικός κράτησης'), 'autocapitalize="characters" autocomplete="off"')}</div>
      <div>${f('dep', tr('Προκαταβολή'))}<label class="fl"><span>${tr('Πληρωμή έως')}</span><input type="date" data-bs="due" value="${A.esc(S.due)}"></label></div>
      ${dep && !S.paid ? `<p class="bspend"><b>${A.esc(line({dep: {...dep, by: S.due}}))}</b></p>${can() && S.due ? `<label class="opt"><input type="checkbox" data-bs="rem" ${S.rem ? 'checked' : ''}> ${fill(tr('Θύμισέ μου {n} μέρες πριν'), {n: BEFORE})}</label>` : ''}` : dep ? `<p class="muted bsnote">${tr('Η προκαταβολή γράφει ότι πληρώθηκε.')}</p>` : ''}
      ${g('addr', tr('Διεύθυνση'))}<div class="bsg">${f('phone', tr('Τηλέφωνο'), 'inputmode="tel"')}${f('time', tr('Check-in από'), 'inputmode="numeric" placeholder="15:00"')}</div>
      ${g('terms', tr('Όροι ακύρωσης'))}
      ${ask}</div>`;
    }
    // a field changed. true: the form must be drawn again (days, amounts, choice)
    function input(S, k, v) {
      if (k === 'into') S.into = v === 'new' ? 'new' : +v;
      else S[k] = typeof v === 'boolean' ? v : String(v).replace(/\s+/g, ' ').trim();
      return /^(from|to|into|due|rem)$/.test(k);
    }
    // why it cannot go in yet, or ''
    function problem(S) {
      const N = nights(S);
      if (!S.from || !S.to) return tr('Διάλεξε μέρα άφιξης και αναχώρησης.');
      if (N.n <= 0) return tr('Η αναχώρηση πρέπει να είναι μετά την άφιξη.');
      if (!N.on.length) return tr('Αυτές οι νύχτες είναι εκτός ταξιδιού. Δεν μπορεί να μπει.');
      if (into(S) == null) return tr('Διάλεξε αν συμπληρώνεται η διαμονή που υπάρχει ή μπαίνει νέα.');
      if (into(S) === 'new' && !S.name) return tr('Γράψε το όνομα του καταλύματος.');
      if (S.dep && !money(S.dep)) return tr('Η προκαταβολή δεν διαβάζεται σαν ποσό.');
      return '';
    }
    // ---------- into the trip (inside A.undoable of f-booking.js)
    function write(S) {
      const T = A.T,
        N = nights(S),
        way = into(S),
        out = gone(S, way),
        old = N.there[0] != null ? T.stays[N.there[0]] : null;
      let at = way,
        s;
      if (way === 'new') {
        s = {name: '', city: plain(old?.city) || plain(T.days[N.on[0]].night) || '', nights: '', addr: '', phone: '', code: '', checkin: '', kitchen: '', cost: '', lat: null, lon: null};
        // what was to be paid at the desk of a stay that goes away is not for the new one
        N.on.forEach(i => out.includes(T.days[i].stay) && (T.days[i].checkin = null));
        T.stays.push(s);
        at = T.stays.length - 1;
      } else s = T.stays[way];
      const was = T.days.filter(d => d.stay === at).length;
      N.on.forEach(i => (T.days[i].stay = at));
      const n = T.days.filter(d => d.stay === at).length;
      // another house, or another address: the point on the map was of the old one
      if ((S.name && plain(s.name) && !same({name: S.name, code: ''}, s)) || (S.addr && plain(s.addr) && fold(S.addr) !== fold(plain(s.addr)))) {
        s.lat = s.lon = null;
        if (!S.addr) s.addr = '';
        if (!S.phone) s.phone = '';
      }
      if (S.name) s.name = S.name;
      if (n !== was || !plain(s.nights)) s.nights = trn(n, tr('{n} νύχτα'), tr('{n} νύχτες'));
      if (S.addr) s.addr = S.addr;
      if (S.phone) s.phone = S.phone;
      const [c] = shut(s.code),
        [ci] = shut(s.checkin);
      s.code = S.code || c;
      s.checkin = [ci === plain(s.checkin) ? s.checkin : ci, S.time && !plain(s.checkin).includes(S.time) ? fill(tr('από {t}'), {t: S.time}) : ''].filter(Boolean).join(' · ');
      if (S.total) s.cost = S.total;
      const room = [S.room, S.meals].filter(Boolean).join(' · ');
      if (room) s.room = room;
      if (S.terms) s.terms = S.terms;
      const d = money(S.dep);
      if (d) s.dep = {amt: d.amt, cur: d.cur, by: S.due || '', paid: !!S.paid, rem: !!S.rem && !S.paid && !!S.due};
      // the ones that no night has any more go: never two stays for one night, and none that is nowhere
      out.sort((a, b) => b - a).forEach(j => {
        T.stays.splice(j, 1);
        T.days.forEach(x => typeof x.stay === 'number' && x.stay > j && x.stay--);
      });
      return {firstDate: S.from, title: S.name || nm(s)};
    }

    // ---------- the deposits that wait
    const pending = (T = A.T) =>
      (T?.stays || [])
        .map((s, i) => ({s, i, d: s.dep}))
        .filter(x => x.d && !x.d.paid)
        .sort((a, b) => (a.d.by || '9').localeCompare(b.d.by || '9'));
    const late = d => !!d.by && d.by < A.today();
    const line = s => {
      const x = amount(s.dep.amt, s.dep.cur);
      return s.dep.by ? fill(late(s.dep) ? tr('Η προκαταβολή {x} ήταν έως {d}') : tr('Θέλει προκαταβολή {x} έως {d}'), {x, d: A.dm(s.dep.by)}) : fill(tr('Θέλει προκαταβολή {x}'), {x});
    };
    const can = () => !!window.TCAlerts?.can();
    const again = () => {
      A.renderAll();
      window.TCAlerts?.reschedule();
    };
    async function paid(i) {
      const s = A.T.stays[i],
        id = A.curId;
      if (!s?.dep || s.dep.paid) return;
      const {amt, cur} = s.dep;
      let own = amt,
        rate = null;
      if (cur !== A.CUR) {
        rate = await window.TCMoney?.ready(cur, A.CUR);
        if (A.curId !== id || A.T.stays[i] !== s) return;
        own = rate ? Math.round(amt * rate.rate * 100) / 100 : null;
      }
      const u = A.undoable(() => ((s.dep.paid = true), (s.dep.rem = false)));
      if (!u) return;
      let eid = null;
      const cat = A.catOf('stay')?.id || A.T.budget.cats[0]?.id;
      if (own != null && cat) {
        eid = A.uid();
        A.exp = [...A.exp, {id: eid, amt: own, cat, memo: `${tr('Προκαταβολή')} ${plain(s.name)}`.trim().slice(0, 80), date: A.today(), ts: TCClock.real(), ...(rate ? {orig: {amt, cur, rate: rate.rate, on: rate.on}} : {})}];
        A.renderMoney();
        if (!A.exp.some(e => e.id === eid)) eid = null; // (no room: it was said)
      }
      again();
      A.done(eid ? tr('Πληρώθηκε και μπήκε στα έξοδα') : tr('Σημειώθηκε. Δεν ξέρω την ισοτιμία: γράψε το ποσό στα Έξοδα.'), {
        label: tr('Αναίρεση'),
        run: async () => {
          if (!(await A.undo(u))) return;
          if (eid) {
            A.exp = A.exp.filter(e => e.id !== eid);
            A.renderMoney();
          }
          again();
        }
      });
    }
    async function remind(i) {
      const s = A.T.stays[i];
      if (!s?.dep) return;
      if (!s.dep.rem && !(await window.TCAlerts.allow())) return;
      if (!A.undoable(() => (s.dep.rem = !s.dep.rem))) return;
      again();
      A.done(s.dep.rem ? tr('Θα σου το θυμίσω') : tr('Δεν θα σου το θυμίσω'));
    }
    const item = ({s, i, d}) =>
      `<li class="${late(d) || (d.by && A.dayDiff(A.today(), d.by) <= 7) ? 'bad' : ''}"><small>${A.esc(nm(s))}</small><b>${A.esc(line(s))}</b><div class="btns"><button type="button" class="btn small pri" data-bspaid="${i}">${tr('Την πλήρωσα')}</button>${can() && d.by && !late(d) ? `<button type="button" class="btn small" data-bsrem="${i}" aria-pressed="${!!d.rem}">${d.rem ? tr('Θα σου το θυμίσω') : tr('Θύμισέ μου')}</button>` : ''}</div></li>`;

    window.TCBookStay = {state, html, input, problem, write, pending, line, late, into, changes};
    return {
      init(api) {
        A = api;
      },
      // at the top of the lists: what waits, with its day
      listsTop() {
        const P = A.over() ? [] : pending();
        return P.length ? `<div class="grp"><h4>${tr('Εκκρεμεί')}</h4><small>${P.length}</small></div><ul class="fnd bsdue">${P.map(item).join('')}</ul>` : '';
      },
      notifs() {
        return pending()
          .filter(x => x.d.rem && x.d.by && !late(x.d))
          .map(x => {
            let on = A.addDays(x.d.by, -BEFORE);
            if (+new Date(on + 'T10:00:00') < TCClock.now()) on = x.d.by; // (asked for in the last days: on the day itself)
            return {key: 'dep' + x.i + x.d.by, title: line(x.s), body: nm(x.s), at: new Date(on + 'T10:00:00'), view: 'lists', asked: true};
          });
      },
      click(t, ds) {
        if (ds.bspaid) return paid(+ds.bspaid), true;
        if (ds.bsrem) return remind(+ds.bsrem), true;
        return false;
      },
      _test: {stay: true, state, pending, write, into, changes, paid, remind}
    };
  })()
);

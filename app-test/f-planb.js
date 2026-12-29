/* Dromolo — Plan B: «I missed my train / my train is late».
   Shows what is at stake (the day's later connections and plans), what the pass and the seat reservation mean now,
   the next trains (f-server.js: a journey planner on the open timetables of the railways, when
   online; Google Maps transit link otherwise), and proposes the changed day, applied only with «Εφάρμοσε» and undoable (A.undoable / A.undo). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const FIXED = ['train', 'bus', 'flight', 'ferry'];
    let A,
      st = {key: null, mode: 'missed', delay: 30, alts: null, err: '', busy: false, pick: null, manual: ''};
    const plain = s => A.plain(s);
    const nameOf = p => (!p ? '' : typeof p === 'string' ? p : p.name || '');
    const hm = m => A.hhmm(m);
    const ARR =
      /(?:άφιξη|φτάνεις|arr(?:ival|\.)?|ankunft|an\b|arrivée|llegada|arrivo)\s*(?:στις|at|um|à|a las|alle)?\s*~?(\d{1,2})[:.](\d{2})/i;

    // the trains of the trip that Plan B can be about: the last one that left (≤ 4 h ago) and the next ones
    function candidates() {
      const N = window.TCX.find(x => x._test?.ends)?._test;
      if (!N) return [];
      const L = N.list(),
        now = TCClock.now();
      return L.filter(x => x.w > now - 4 * 3600e3).slice(0, 8);
    }
    const keyOf = x => x.d.date + '|' + x.ri;
    function current() {
      const C = candidates();
      if (!C.length) return null;
      let x = C.find(c => keyOf(c) === st.key);
      if (!x) {
        const now = TCClock.now();
        x = [...C].reverse().find(c => c.w <= now) || C[0];
        st.key = keyOf(x);
      }
      return x;
    }
    function ends(x) {
      const N = window.TCX.find(y => y._test?.ends)?._test;
      return N ? N.ends(x) : {from: nameOf(x.r.from), to: nameOf(x.r.to)};
    }
    // planned arrival in minutes of the day (from «άφιξη 21:30» in the text, or the next row of the day)
    function arrival(x) {
      const m = ARR.exec(plain(x.r.what) + ' ' + plain(x.r.how));
      if (m) {
        let a = +m[1] * 60 + +m[2];
        const dep = A.mins(x.r.t);
        if (a < dep) a += 1440;
        return a;
      }
      const next = x.d.rows
        .slice(x.ri + 1)
        .map(r => A.mins(r.t))
        .find(v => v != null);
      return next != null ? next : null;
    }
    // what happens to the rest of the day if we leave / arrive `shift` minutes later
    function impact(x, shift) {
      const dep = A.mins(x.r.t),
        arr = arrival(x),
        newArr = arr != null ? arr + shift : null;
      return x.d.rows
        .map((r, i) => ({r, i, m: A.mins(r.t)}))
        .filter(o => o.i > x.ri && o.m != null)
        .map(o => {
          const fixed = FIXED.includes(o.r.mode);
          const lost = fixed && newArr != null && o.m < newArr + 10;
          return {
            ...o,
            fixed,
            lost,
            newT: fixed
              ? o.r.t
              : newArr != null && o.m < newArr + 10
                ? hm(Math.max(o.m + shift, newArr + 10))
                : o.m < dep + shift
                  ? hm(o.m + shift)
                  : o.r.t
          };
        });
    }
    // what the pass / reservation means now
    function rules(x, missed, late) {
      const b = window.TCPass?.brand(plain(x.r.what)) || window.TCPass?.brand(plain(x.r.how)) || null,
        P = A.T.pass,
        out = [];
      if (P) {
        if (b?.cov === false)
          out.push(
            tr(
              'Αυτό το τρένο δεν καλυπτόταν από το πάσο: το εισιτήριό του ισχύει μόνο για εκείνο το δρομολόγιο. Ρώτα στο γκισέ αν αλλάζει· αλλιώς πάρε άλλο τρένο που καλύπτεται.'
            )
          );
        else if (b?.res === 'req')
          out.push(
            missed
              ? tr(
                  'Η κράτηση θέσης χάνεται μαζί με το τρένο. Για το επόμενο τρένο υψηλής ταχύτητας χρειάζεσαι νέα κράτηση (γκισέ ή εφαρμογή του σιδηρόδρομου). Αν το έχασες επειδή άργησε προηγούμενο τρένο, ζήτα στο γκισέ αλλαγή χωρίς χρέωση: σε πολλές χώρες γίνεται.'
                )
              : tr(
                  'Η κράτησή σου ισχύει για αυτό το τρένο ακόμα κι αν αργεί. Αν χάσεις ανταπόκριση με κράτηση εξαιτίας της καθυστέρησης, ζήτα δωρεάν αλλαγή στο γκισέ.'
                )
          );
        else
          out.push(
            tr(
              'Το πάσο καλύπτει και το επόμενο τρένο της ίδιας διαδρομής χωρίς κράτηση: απλώς ανεβαίνεις. Είναι η ίδια μέρα πάσου.'
            )
          );
        out.push(
          tr(
            'Αν η νέα διαδρομή περνά τα μεσάνυχτα, το τρένο μετά τις 00:00 μετράει νέα μέρα πάσου (εκτός από απευθείας νυχτερινό τρένο που φεύγει μετά τις 19:00).'
          )
        );
        if (late >= (window.TCCfg?.rules()?.compensation?.minMinutes || 60))
          out.push(
            tr(
              'Καθυστέρηση πάνω από 60 λεπτά: με τους κανόνες της ΕΕ μπορείς να ζητήσεις αποζημίωση· για πάσο μέσω της φόρμας του Interrail/Eurail. Φωτογράφισε τον πίνακα ή ζήτα βεβαίωση καθυστέρησης.'
            )
          );
      } else {
        out.push(
          missed
            ? tr(
                'Με απλό εισιτήριο: αν το έχασες λόγω καθυστέρησης προηγούμενου τρένου της ίδιας κράτησης, σε επανεκδίδουν δωρεάν. Με ξεχωριστά εισιτήρια, συνήθως χρειάζεσαι νέο.'
              )
            : tr(
                'Κράτα το εισιτήριο: για καθυστέρηση πάνω από 60 λεπτά δικαιούσαι αποζημίωση 25% (50% πάνω από 120 λεπτά) στην ΕΕ.'
              )
        );
      }
      return out;
    }
    // ---------- the next trains (open timetables, no key)
    const ll = p => (p && typeof p === 'object' && p.lat != null && p.lon != null ? {lat: +p.lat, lon: +p.lon} : null);
    async function geo(name) {
      const s = (await TCServer.find(name, {station: true}))[0];
      return s ? {lat: s.lat, lon: s.lon} : null;
    }
    function inTz(iso, tz) {
      const d = new Date(iso),
        o = {hourCycle: 'h23', ...(tz ? {timeZone: tz} : {})};
      try {
        return {
          t: new Intl.DateTimeFormat('en-GB', {...o, hour: '2-digit', minute: '2-digit'}).format(d),
          date: new Intl.DateTimeFormat('en-CA', {...o, year: 'numeric', month: '2-digit', day: '2-digit'}).format(d)
        };
      } catch (e) {
        return {t: d.toTimeString().slice(0, 5), date: A.ymd(d)};
      }
    }
    const findAlts = (x, quiet = false) =>
      TCNet.run(tr('Επόμενα τρένα'), () => findAlts0(x), {quiet, retry: () => findAlts(x)}).catch(() => {});
    async function findAlts0(x) {
      const e = ends(x);
      st.busy = true;
      st.err = '';
      st.fail = null;
      st.ends = null;
      st.alts = null;
      render();
      try {
        const [a, b] = await Promise.all([ll(x.r.from) || (e.from && geo(e.from)), ll(x.r.to) || (e.to && geo(e.to))]);
        if (!a || !b) throw new Error(tr('Δεν βρέθηκε ο σταθμός στα δεδομένα δρομολογίων.'));
        const add = st.mode === 'late' ? st.delay : 0,
          tz = window.TCTime?.zone(x.di, x.ri) || null,
          ask = ms => TCServer.plan(a, b, ms, {n: 6, mode: x.mode || x.r.mode || 'train', keep: true});
        let when = new Date(Math.max(TCClock.now(), x.w + add * 6e4) - 5 * 6e4),
          est = '',
          j;
        try {
          j = await ask(+when);
        } catch (err) {
          if (!err.unpub) throw err;
          // the timetable of that day is not out yet: the same weekday soon, clearly as an estimate
          est = TCTimes.nearDay(x.d.date);
          when = new Date(TCTimes.moment(est, Math.max(0, A.mins(x.r.t) + add - 5), tz || undefined));
          j = await ask(+when);
        }
        const days = est ? A.dayDiff(est, x.d.date) : 0,
          real = iso => {
            const d = new Date(iso + 'T12:00:00Z');
            d.setUTCDate(d.getUTCDate() + days);
            return d.toISOString().slice(0, 10);
          };
        st.est = est;
        st.kept = j.kept || 0;
        st.ends = [a, b];
        st.alts = (j.itineraries || [])
          .map(I => {
            const legs = I.legs.filter(l => l.mode !== 'WALK'),
              f = legs[0],
              l = legs[legs.length - 1];
            if (!f) return null;
            const D = inTz(f.startTime, f.from?.tz || tz),
              R = inTz(l.endTime, l.to?.tz || tz);
            const late = f.scheduledStartTime
              ? Math.round((new Date(f.startTime) - new Date(f.scheduledStartTime)) / 6e4)
              : 0;
            return {
              dep: D.t,
              arr: R.t,
              depDate: real(D.date),
              arrDate: real(R.date),
              est,
              changes: legs.length - 1,
              ms: +new Date(f.startTime),
              at: +new Date(f.startTime),
              to: +new Date(l.endTime),
              kept: j.kept || 0,
              // the number of another day's train is not the number of this one
              lines: est ? '' : legs
                .map(g => (TCServer.own() ? TCTimes.title(g) : g.routeShortName || g.displayName) || g.mode)
                .filter(Boolean)
                .join(' → '),
              late: !est && late > 0 ? late : 0,
              platform: (!est && f.from?.track) || '',
              from: f.from?.name || e.from,
              to: l.to?.name || e.to,
              via: legs
                .slice(0, -1)
                .map(g => g.to?.name)
                .filter(Boolean)
            };
          })
          .filter(Boolean)
          .filter(z => z.ms >= when.getTime() - 6e4)
          .sort((p, q) => p.ms - q.ms);
        if (!st.alts.length) st.err = tr('Δεν βρέθηκαν δρομολόγια για τις επόμενες ώρες.');
      } catch (err) {
        st.fail = err;
        st.err = TCNet.why(err) + ' ' + tr('Δοκίμασε τον σύνδεσμο του Google Maps.');
        throw err;
      } finally {
        st.busy = false;
        render();
      }
    }
    const estNote = (x, day) =>
      tr('Τα δρομολόγια για {a} δεν έχουν βγει ακόμα. Οι ώρες είναι από {b}, ίδια μέρα της εβδομάδας: εκτίμηση, θέλει έλεγχο.')
        .replace('{a}', A.dm(x.d.date))
        .replace('{b}', A.dm(day));
    // ---------- the proposed day
    function proposal(x) {
      const dep = A.mins(x.r.t);
      let shift = 0,
        row = null;
      if (st.mode === 'late') {
        shift = +st.delay || 0;
        row = {...x.r, how: `${tr('Καθυστέρηση')} ~${shift}′. ${plain(x.r.how)}`.trim()};
      } else {
        const a = st.pick != null ? st.alts?.[st.pick] : null,
          man = /^(\d{1,2})[:.](\d{2})$/.exec(st.manual.trim());
        if (!a && !man) return null;
        const t = a ? a.dep : `${man[1].padStart(2, '0')}:${man[2]}`,
          m = A.mins(t);
        shift = m - dep;
        if (shift < 0) shift += 1440;
        const what = a ? `${a.lines || tr('Τρένο')} ${a.from} → ${a.to}` : plain(x.r.what);
        const how = [
          a
            ? `${tr('Άφιξη')} ${a.arr}${a.changes ? ` · ${a.changes} ${a.changes === 1 ? tr('αλλαγή') : tr('αλλαγές')}${a.via.length ? ' (' + a.via.join(', ') + ')' : ''}` : ''}${a.platform ? ` · ${tr('Αποβάθρα')} ${a.platform}` : ''}.`
            : '',
          a?.est ? estNote(x, a.est) : '',
          `Plan B: ${tr('αντί για το')} ${A.short(x.r.t)}.`,
          plain(x.r.how)
        ]
          .filter(Boolean)
          .join(' ');
        row = {...x.r, t: a?.est ? '~' + t : t, what, how};
        if (a && a.depDate !== x.d.date) row.how = `${tr('Προσοχή: φεύγει')} ${A.dm(a.depDate)}. ` + row.how;
      }
      const I = impact(x, shift);
      const rows = x.d.rows.map((r, i) => {
        if (i === x.ri) return row;
        const o = I.find(y => y.i === i);
        if (!o) return r;
        if (o.lost)
          return {
            ...r,
            how: `${tr('ΠΡΟΣΟΧΗ: πιθανώς χάνεται λόγω Plan B — έλεγξε ή άλλαξέ το.')} ${plain(r.how)}`.trim()
          };
        return o.newT !== r.t ? {...r, t: o.newT} : r;
      });
      return {shift, rows, I};
    }
    // what the pass says about a journey that was found
    function passTag(a) {
      if (!A.T.pass || !window.TCPass) return '';
      const B = (a.lines || '')
        .split('→')
        .map(l => window.TCPass.brand(l.trim()))
        .filter(Boolean);
      if (B.some(b => b.cov === false)) return ` <em class="pt no">${tr('δεν καλύπτεται')}</em>`;
      if (B.some(b => b.res === 'req')) return ` <em class="pt res">${tr('θέλει κράτηση')}</em>`;
      return ` <em class="pt ok">${tr('με το πάσο')}</em>`;
    }
    // delays kept for the compensation form (tc.delays.<id>)
    const delays = () => A.S.get('tc.delays.' + A.curId, []);
    function logDelay(photo) {
      const x = current();
      if (!x) return;
      const e = ends(x);
      const L = delays();
      L.push({
        id: A.uid(),
        date: x.d.date,
        t: A.short(x.r.t),
        train: plain(x.r.what).slice(0, 80),
        from: e.from,
        to: e.to,
        min: +st.delay,
        photo: photo || '',
        ts: TCClock.now()
      });
      if (!A.S.set('tc.delays.' + A.curId, L)) return;
      A.done(tr('Καταγράφηκε'));
      render();
    }
    function delayLog() {
      const L = delays();
      if (!L.length) return '';
      return `<div class="sec"><h3>${tr('Ιστορικό καθυστερήσεων')}</h3><ul class="dlog">${L.map(d => `<li>${A.leg({t: d.t, date: d.date, a: d.from, b: d.to, more: `<small>${A.esc(d.train)}</small>`})}<b>+${d.min}′</b>${d.photo ? `<button type="button" class="lnk" data-dlph="${A.esc(d.photo)}">${tr('Φωτογραφία')}</button>` : ''}<button type="button" class="lnk" data-dldel="${A.esc(d.id)}" aria-label="${tr('Διαγραφή')}">×</button></li>`).join('')}</ul>
      <div class="btns"><button class="btn small" type="button" data-act="pblogcopy">${tr('Αντιγραφή για τη φόρμα')}</button><a class="btn small" href="https://www.interrail.eu/en/support" target="_blank" rel="noopener" data-net>${tr('Φόρμα αποζημίωσης')}</a></div></div>`;
    }
    function applyPlan(x, P) {
      const u = A.undoable(() => (A.T.days.find(y => y.date === x.d.date).rows = P.rows));
      if (!u) return;
      A.renderAll();
      A.done(tr('Το πρόγραμμα άλλαξε'));
      st.applied = u;
      render();
    }
    async function undo() {
      if (!(await A.undo(st.applied))) return;
      st.applied = null;
      render();
    }
    function gmaps(x) {
      const e = ends(x),
        c = p => (p && typeof p === 'object' && p.lat != null ? `${p.lat},${p.lon}` : '');
      return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(c(x.r.from) || e.from)}&destination=${encodeURIComponent(c(x.r.to) || e.to)}&travelmode=transit`;
    }
    function render() {
      const el = A.$('#planbbody');
      if (!el || !A.T) return;
      const C = candidates(),
        x = current();
      if (!x) {
        el.innerHTML = `<div class="pad"><p class="muted">${tr('Δεν υπάρχει τρένο τις επόμενες ώρες στο πρόγραμμα.')}</p></div>`;
        return;
      }
      const e = ends(x),
        missed = st.mode === 'missed',
        P = proposal(x),
        arr = arrival(x);
      const I = impact(x, missed ? (P?.shift ?? 60) : +st.delay),
        lost = I.filter(o => o.lost);
      el.innerHTML = `<div class="pad">
      <label class="fl"><span>${tr('Ποιο τρένο')}</span><select id="pbleg">${C.map(c => {
        const f = ends(c);
        return `<option value="${keyOf(c)}" ${keyOf(c) === st.key ? 'selected' : ''} ${A.opt({t: A.short(c.r.t), date: c.d.date, a: f.from && f.to ? f.from : plain(c.r.what).slice(0, 50), b: f.from && f.to})}>${A.dm(c.d.date)} ${A.short(c.r.t)} · ${A.esc(f.from && f.to ? f.from + ' → ' + f.to : plain(c.r.what).slice(0, 50))}</option>`;
      }).join('')}</select></label>
      <div class="seg" role="group"><button type="button" data-pbmode="missed" aria-pressed="${missed}">${tr('Το έχασα')}</button><button type="button" data-pbmode="late" aria-pressed="${!missed}">${tr('Καθυστερεί')}</button></div>
      ${
        !missed
          ? `<div class="xl">${tr('Πόσο;')}</div><div class="seg" role="group">${[
              ...new Set([15, 30, 60, 90, 120, st.delay])
            ]
              .sort((a, b) => a - b)
              .map(m => `<button type="button" data-pbdelay="${m}" aria-pressed="${+st.delay === m}">${m}′</button>`)
              .join('')}</div>`
          : ''
      }
    </div>
    ${
      missed
        ? `<div class="sec"><h3>${tr('Επόμενα δρομολόγια')}</h3>
      ${window.TCServer.shut() ? TCServer.note(x.r.from, x.r.to, [], {mode: x.mode || x.r.mode || 'train'}) : `<div class="btns"><button class="btn pri" type="button" data-act="pbfind" data-net ${st.busy ? 'disabled' : ''}>${st.busy ? tr('Ψάχνω…') : st.alts || st.err ? tr('Ανανέωση') : tr('Βρες τα επόμενα τρένα')}</button><a class="btn" href="${gmaps(x)}" target="_blank" rel="noopener" data-net>Google Maps</a></div>`}
      ${st.busy ? TCNet.wait(tr('Ψάχνω τα επόμενα τρένα…'), 3) : ''}
      ${st.err ? `<p class="muted">${A.esc(st.err)}</p>` : ''}
      ${!st.busy && (st.alts || st.fail) ? TCServer.note(st.ends?.[0] || x.r.from, st.ends?.[1] || x.r.to, st.alts || [], {err: st.fail}) : ''}
      ${st.alts?.length ? `${st.est ? `<p class="note" id="pbest">${A.esc(estNote(x, st.est))}</p>` : ''}<ul class="pba">${st.alts.map((a, i) => `<li><button type="button" data-pbpick="${i}" aria-pressed="${st.pick === i}"><span class="t">${a.est ? '~' : ''}${a.dep}</span><span><b>${A.esc(a.lines || tr('Τρένο'))}</b>${a.est ? '' : passTag(a)}<small>${tr('άφιξη')} ${a.est ? '~' : ''}${a.arr}${a.arrDate !== a.depDate ? ' (+1)' : ''} · ${a.changes ? a.changes + ' ' + (a.changes === 1 ? tr('αλλαγή') : tr('αλλαγές')) : tr('απευθείας')}${a.platform ? ' · ' + tr('αποβάθρα') + ' ' + A.esc(a.platform) : ''}${a.late ? ` · <em>+${a.late}′</em>` : ''}</small></span></button></li>`).join('')}</ul><p class="muted">${tr('Ώρες από ανοιχτά δεδομένα των σιδηροδρόμων. Επιβεβαίωσε στον πίνακα του σταθμού.')}</p>` : ''}
      <label class="fl"><span>${window.TCServer.shut() ? tr('Η ώρα του τρένου που θα πάρεις') : tr('Ή γράψε την ώρα του τρένου που θα πάρεις')}</span><input type="text" id="pbman" inputmode="numeric" placeholder="17:45" value="${A.esc(st.manual)}" maxlength="5"></label>
    </div>`
        : ''
    }
    <div class="sec"><h3>${tr('Νέο πρόγραμμα της μέρας')}</h3>
      ${
        P
          ? `<ul class="pbi">${P.rows
              .map((r, i) => {
                const o = x.d.rows[i];
                const ch = r !== o;
                return `<li class="${ch ? 'ch' : ''}"><span class="t">${A.esc(A.short(r.t))}</span><span>${A.esc(plain(r.what).slice(0, 80))}</span><b>${ch && o.t !== r.t ? tr('ήταν') + ' ' + A.esc(A.short(o.t)) : ch ? tr('σημείωση') : ''}</b></li>`;
              })
              .join('')}</ul>
        <div class="btns">${st.applied?.id === A.curId ? `<b class="okt">${A.mark()}${tr('Εφαρμόστηκε')}</b>${A.undoHere(st.applied) ? ` <button class="btn" type="button" data-act="pbundo">${tr('Αναίρεση')}</button>` : ''}` : `<button class="btn pri" type="button" data-act="pbapply">${tr('Εφάρμοσε')}</button>`}</div>`
          : `<p class="muted">${tr('Διάλεξε ένα δρομολόγιο ή γράψε την ώρα, για να δεις το νέο πρόγραμμα.')}</p>`
      }
      <div class="btns"><button class="btn" type="button" data-act="pbask" data-net>${tr('Ρώτα τον βοηθό AI')}</button></div>
    </div>
    <div class="sec"><h3>${tr('Τι επηρεάζεται')}</h3>
      <div class="legbox">${A.leg({t: A.short(x.r.t), date: x.d.date, a: e.from, b: e.to, more: arr != null ? `<small>${tr('άφιξη')} ${hm(arr)}</small>` : ''})}</div>
      ${I.length ? `<ul class="pbi">${I.map(o => `<li class="${o.lost ? 'lost' : ''}"><span class="t">${A.esc(A.short(o.r.t))}</span><span>${A.esc(plain(o.r.what).slice(0, 80))}</span><b>${o.lost ? tr('χάνεται;') : o.newT !== o.r.t ? '→ ' + A.esc(o.newT) : ''}</b></li>`).join('')}</ul>` : `<p>${tr('Τίποτα άλλο σήμερα μετά από αυτό.')}</p>`}
      ${lost.length ? `<p class="err">${lost.length} ${trn(lost.length, tr('ανταπόκριση κινδυνεύει. Δες τα επόμενα δρομολόγια και για αυτή.'), tr('ανταποκρίσεις κινδυνεύουν. Δες τα επόμενα δρομολόγια και για αυτές.'))}</p>` : ''}
    </div>
    ${!missed ? `<div class="sec"><h3>${tr('Για την αποζημίωση')}</h3><p class="muted">${tr('Κατέγραψε την καθυστέρηση με φωτογραφία του πίνακα: η φόρμα του Interrail/Eurail και οι σιδηρόδρομοι ζητούν ημερομηνία, τρένο και λεπτά.')}</p><div class="btns"><button class="btn small" type="button" data-act="pblog">${tr('Κατέγραψε')} +${st.delay}′</button><button class="btn small" type="button" data-act="pblogcam">${tr('Κατέγραψε με φωτογραφία')}</button></div></div>` : ''}
    ${delayLog()}
    <div class="sec"><h3>${tr('Πάσο και κράτηση')}</h3><ul class="pbr">${rules(x, missed, missed ? 0 : +st.delay)
      .map(s => `<li>${A.esc(s)}</li>`)
      .join('')}</ul></div>`;
    }
    // from a delay warning: this train, this delay (0 = cancelled or missed)
    // «I missed it»: the next trains are looked for by themselves
    function auto() {
      const x = A.view === 'planb' && st.mode === 'missed' && current();
      // (a train that is still far has not been missed: then it waits for the button)
      if (x && x.w < TCClock.now() + 3 * 3600e3 && !st.alts && !st.busy && !st.err && !TCServer.shut() && navigator.onLine !== false) findAlts(x, true); // (a failure is said on the page)
    }
    window.TCPlanB = {
      open(key, late) {
        st = {...st, key, mode: late ? 'late' : 'missed', delay: late || st.delay, alts: null, err: '', pick: null};
        if (A.view === 'planb') {
          render();
          auto();
        }
      }
    };
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          if (e.target.id === 'pbleg') {
            st = {...st, key: e.target.value, alts: null, pick: null, err: '', applied: false};
            render();
            auto();
          }
        });
        document.addEventListener('input', e => {
          if (e.target.id === 'pbman') {
            st.manual = e.target.value;
            st.pick = null;
            clearTimeout(st.t);
            st.t = setTimeout(() => {
              if (/^\d{1,2}[:.]\d{2}$/.test(st.manual.trim())) {
                render();
                const i = A.$('#pbman');
                i?.focus();
                i?.setSelectionRange(99, 99);
              }
            }, 500);
          }
        });
      },
      views: {
        planb() {
          if (A.view !== 'planb') st = {...st, alts: null, pick: null, err: '', applied: false, manual: ''};
          render();
          setTimeout(auto, 0); // (the view changes a moment later than it is drawn)
        }
      },
      click(t, ds) {
        if (ds.pbmode) {
          st.mode = ds.pbmode;
          st.applied = null;
          render();
          auto();
          return true;
        }
        if (ds.pbdelay) {
          st.delay = +ds.pbdelay;
          st.applied = null;
          render();
          return true;
        }
        if (ds.pbpick != null) {
          st.pick = +ds.pbpick;
          st.manual = '';
          st.applied = null;
          render();
          return true;
        }
        if (ds.act === 'pbfind') {
          const x = current();
          if (x) findAlts(x);
          return true;
        }
        if (ds.act === 'pbapply') {
          const x = current(),
            P = x && proposal(x);
          if (P) applyPlan(x, P);
          return true;
        }
        if (ds.act === 'pbundo') {
          undo();
          return true;
        }
        if (ds.act === 'pblog') {
          logDelay('');
          return true;
        }
        if (ds.act === 'pblogcam') {
          TCFiles.pick({accept: 'image/*', camera: true}).then(async f => {
            if (!f[0]) return;
            const b = await TCFiles.shrink(f[0], 1600, 0.8).catch(e => TCFiles.sorry([[f[0], e]]));
            const fid = b && (await TCFiles.put(b, 'delay.jpg').catch(() => null));
            if (fid) logDelay(fid);
          });
          return true;
        }
        if (ds.dlph) {
          TCFiles.view(ds.dlph, tr('Καθυστέρηση'));
          return true;
        }
        if (ds.dldel) {
          A.S.set(
            'tc.delays.' + A.curId,
            delays().filter(d => d.id !== ds.dldel)
          );
          render();
          return true;
        }
        if (ds.act === 'pblogcopy') {
          const s = [
            A.T.pass?.name ? `${tr('Πάσο')}: ${A.T.pass.name}${A.T.pass.ref ? ' ' + A.T.pass.ref : ''}` : '',
            ...delays().map(
              d => `${d.date} ${d.t} · ${d.train} · ${d.from} → ${d.to} · ${tr('καθυστέρηση')} ${d.min} min`
            )
          ]
            .filter(Boolean)
            .join('\n');
          A.copyText(s).then(ok => A.toast(ok ? tr('Αντιγράφηκε') : ''));
          return true;
        }
        if (ds.act === 'pbask') {
          const x = current();
          if (!x) return true;
          const e = ends(x);
          const q =
            st.mode === 'missed'
              ? `${tr('Έχασα το τρένο των')} ${A.short(x.r.t)} ${e.from} → ${e.to} (${A.dm(x.d.date)}). ${tr('Τι κάνω τώρα και πώς αλλάζω το υπόλοιπο πρόγραμμα της μέρας;')}`
              : `${tr('Το τρένο των')} ${A.short(x.r.t)} ${e.from} → ${e.to} ${tr('έχει καθυστέρηση')} ${st.delay}′. ${tr('Τι αλλάζει στο πρόγραμμα της μέρας;')}`;
          location.hash = '#ask';
          setTimeout(() => window.TCAsk?.send(q), 60);
          return true;
        }
        return false;
      },
      files: id =>
        A.S.get('tc.delays.' + id, [])
          .map(d => d.photo)
          .filter(Boolean),
      removed(id) {
        A.S.del('tc.delays.' + id);
      },
      _test: {candidates, impact, proposal, rules, arrival, passTag, logDelay, delays, st: () => st}
    };
  })()
);

/* Trip Companion — will the money last? (under the trip total in Expenses; window.TCForecast.run)
   left = budget − spent − fixed costs still to pay − pace × days that remain
   · fixed: what the plan says is paid on a known day (check-in amounts, tickets with a price, compulsory seats). Each one is «paid»
     when an expense fits it; «I paid it» writes that expense. Fixed expenses never count in the pace.
   · pace: the mean of the finished days, without fixed and «one-off» expenses. Until 3 days are known it is the plan's; then the
     real pace comes in little by little (all of it after 7 days). Today is not a finished day: only what is left of it counts.
   · a finished day without any expense is not counted until the user says if it was 0 or forgotten.
   · the reserve is always said apart. Amounts are rounded, with a range from how much the days differ.
   Kept: tc.fczero.<id> {date: true}, tc.fcst.<id> (for the one evening notification). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      open = false;
    const FEW = 3,
      FULL = 7;
    const sum = L => L.reduce((a, b) => a + b, 0),
      cents = n => Math.round(n * 100) / 100;
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    // «~€25», «1.200 CZK», «£8» → in the currency of the trip, with the kept rates. {amt, miss: 'CZK' when there is no rate}
    function cost(t, T) {
      const own = T?.currency || A.CUR,
        p = window.TCMoney.parse(plain(t), own);
      if (!p) return {amt: 0};
      const v = p.cur ? TCMoney.conv(p.amt, p.cur, own) : null;
      return v == null ? {amt: 0, miss: `${p.amt} ${p.cur || p.sign}`} : {amt: p.cur === own ? v : cents(v)};
    }
    const price = (t, T) => cost(t, T).amt;
    const STAY = /^stay$|διαμον|accommod|lodging|hotel|alojam|unterkunft|alloggi/i,
      MOVE = /^move$|μεταφ|μετακ|transport|transp|trasport/i;

    // the costs that the plan puts on a day: [{k, date, name, amt, cat}]
    function fixedItems(T, miss = []) {
      const cat = re => T.budget.cats.find(c => re.test(c.id) || re.test(c.name))?.id || '',
        stay = cat(STAY),
        move = cat(MOVE),
        L = [],
        seats = (T === A.T && window.TCSeats?.list?.()) || [],
        cov = seats.length ? window.TCSeats.covered(seats) : new Set(); // free with the pass: nothing to pay
      T.days.forEach((d, di) => {
        if (+d.checkin > 0)
          L.push({
            k: d.date + '|stay',
            date: d.date,
            name: plain(T.stays[d.stay]?.name) || tr('Διαμονή'),
            amt: +d.checkin,
            cat: stay
          });
        const c = cost(d.ticket, T),
          p = c.amt;
        if (c.miss) miss.push(`${A.dm(d.date)} · ${c.miss}`);
        if (p) L.push({k: d.date + '|ticket', date: d.date, name: plain(d.ticket).split(' · ')[0], amt: p, cat: move});
        (T === A.T ? seats : [])
          .filter(x => !cov.has(x.k) && x.di === di && x.need === 'req' && x.st !== 'done' && price(x.b?.fee, T))
          .forEach(x =>
            L.push({
              k: x.k,
              date: d.date,
              name: `${tr('Κράτηση θέσης')} ${x.from} → ${x.to}`,
              amt: price(x.b.fee, T),
              cat: move
            })
          );
      });
      return L;
    }

    // o: {today: 'YYYY-MM-DD', zero: {date}} → every number of the forecast, unrounded
    function calc(T, exp, o) {
      const B = T.budget,
        total = sum(B.cats.map(c => +c.plan || 0)),
        N = T.days.length;
      if (!total || !N) return null;
      const t0 = T.days[0].date,
        t1 = T.days[N - 1].date,
        today = o.today,
        when = today < t0 ? 'before' : today > t1 ? 'after' : 'on',
        miss = [],
        items = fixedItems(T, miss).map(x => ({...x, paid: false})),
        stayCat = B.cats.find(c => STAY.test(c.id) || STAY.test(c.name))?.id;
      // which expense paid which item: same category, on its day or before, close enough to its price
      const used = new Set();
      items.forEach(x => {
        const c =
          exp.find(e => e.fx === x.k) ||
          exp
            .filter(
              e =>
                !used.has(e.id) &&
                !e.once &&
                e.cat === x.cat &&
                e.date <= x.date &&
                Math.abs(e.amt - x.amt) <= x.amt * 0.35
            )
            .sort(
              (a, b) =>
                Math.abs(a.amt - x.amt) +
                (a.date === x.date ? 0 : 5) -
                Math.abs(b.amt - x.amt) -
                (b.date === x.date ? 0 : 5)
            )[0];
        if (c) {
          used.add(c.id);
          x.paid = true;
          x.real = c.amt;
        }
      });
      const kind = e =>
        e.once ? 'once' : e.fix || used.has(e.id) || e.cat === stayCat || e.date < t0 ? 'fixed' : 'daily';
      const spent = sum(exp.map(e => e.amt)),
        fixedPlan = sum(items.map(x => x.amt)),
        unpaid = sum(items.filter(x => !x.paid).map(x => x.amt)),
        // a category for the stays without amounts per day keeps what its plan says
        stayPlan = +B.cats.find(c => c.id === stayCat)?.plan || 0,
        loose =
          !items.some(x => x.cat === stayCat) && when !== 'after'
            ? Math.max(0, stayPlan - sum(exp.filter(e => e.cat === stayCat).map(e => e.amt)))
            : 0,
        planDay = Math.max(0, (total - fixedPlan - (items.some(x => x.cat === stayCat) ? 0 : stayPlan)) / N);
      const days = T.days.map(d => {
        const E = exp.filter(e => e.date === d.date);
        return {
          date: d.date,
          any: E.length > 0,
          daily: sum(E.filter(e => kind(e) === 'daily').map(e => e.amt)),
          all: sum(E.map(e => e.amt))
        };
      });
      const past = days.filter(d => d.date < today),
        ask = past.filter(d => !d.any && !o.zero?.[d.date]).map(d => d.date),
        known = past.filter(d => d.any || o.zero?.[d.date]),
        n = known.length,
        real = n ? sum(known.map(d => d.daily)) / n : 0,
        w = n < FEW ? 0 : Math.min(1, (n - FEW + 1) / (FULL - FEW + 1)),
        pace = planDay * (1 - w) + real * w,
        ti = days.findIndex(d => d.date === today),
        now = ti < 0 ? 0 : days[ti].daily,
        after = when === 'before' ? N : when === 'after' ? 0 : N - ti - 1,
        rest = when === 'on' ? Math.max(0, pace - now) : 0,
        coming = pace * after + rest,
        left = total - spent - unpaid - loose - coming;
      // how much the days differ from each other; with few data a fifth of what is still to come
      const dev = n > 1 ? Math.sqrt(sum(known.map(d => (d.daily - real) ** 2)) / (n - 1)) : 0,
        spread = coming ? Math.max(coming * (n < FEW ? 0.2 : 0.08), n < FEW ? 0 : dev * Math.sqrt(after + 0.5)) : 0,
        allow =
          when === 'after'
            ? 0
            : Math.max(0, (total - (spent - now) - unpaid - loose) / (after + (when === 'on' ? 1 : 0)));
      // day by day: plan, real, forecast (sums from the start)
      const line = {plan: [], real: [], fore: []},
        pre = sum(exp.filter(e => e.date < t0).map(e => e.amt));
      let p = 0,
        r = pre,
        f = null,
        out = '';
      days.forEach((d, i) => {
        const fx = items.filter(x => x.date === d.date);
        p += planDay + sum(fx.map(x => x.amt)) + stayPlanDay(i);
        line.plan.push(p);
        if (d.date <= today) {
          r += d.all;
          line.real.push(r);
        }
        if (d.date >= today) {
          if (f == null) f = when === 'on' ? r : spent;
          // what should have been paid on earlier days falls on the first one
          const due = items.filter(
            x => !x.paid && (x.date === d.date || (d.date === (when === 'on' ? today : t0) && x.date < d.date))
          );
          f +=
            (d.date === today ? rest : pace) +
            sum(due.map(x => x.amt)) +
            loose / Math.max(1, after + (when === 'on' ? 1 : 0));
          line.fore.push({i, v: f});
          if (!out && f > total + 0.005) out = d.date;
        }
      });
      function stayPlanDay() {
        return items.some(x => x.cat === stayCat) ? 0 : stayPlan / N;
      }
      // which category goes over its own daily share, when the money does not last
      const cats = B.cats
        .filter(c => c.id !== stayCat)
        .map(c => {
          const fixedC = sum(items.filter(x => x.cat === c.id).map(x => x.amt)),
            plan = Math.max(0, ((+c.plan || 0) - fixedC) / N),
            D = known.length
              ? sum(
                  exp
                    .filter(e => e.cat === c.id && kind(e) === 'daily' && known.some(d => d.date === e.date))
                    .map(e => e.amt)
                ) / n
              : 0;
          return {id: c.id, name: c.name, plan, real: D, over: D - plan};
        })
        .sort((a, b) => b.over - a.over);
      return {
        total,
        reserve: +B.reserve || 0,
        spent,
        unpaid: unpaid + loose,
        items,
        miss,
        planDay,
        real,
        n,
        w,
        pace,
        now,
        after,
        rest,
        coming,
        left,
        spread,
        allow,
        ask,
        when,
        out: out || (left < 0 ? today : ''),
        few: n < FEW,
        line,
        cats,
        kind,
        days,
        today
      };
    }

    const opts = () => ({
      today: A.today(),
      zero: A.S.get('tc.fczero.' + A.curId, {})
    });
    // no false precision: 5s from 20 up, whole units below
    const R = n => (Math.abs(n) >= 20 ? Math.round(n / 5) * 5 : Math.round(n)),
      M = n => A.money(Math.abs(n)).replace(/[.,]00(?=\D*$)/, ''),
      E2 = n => A.money(cents(n));
    function sentence(F) {
      const v = R(F.left);
      if (F.when === 'after')
        return F.left >= 0
          ? tr('Σου έμειναν {x}.').replace('{x}', E2(F.left))
          : tr('Ξεπέρασες το budget κατά {x}.').replace('{x}', E2(-F.left));
      const plan = F.few;
      if (v < 0)
        return `${tr('Θα σου λείψουν {x} από τις {d}.')
          .replace('{x}', M(v))
          .replace('{d}', A.dm(F.out || F.days.at(-1).date))}`;
      const t = plan ? tr('Με το σχέδιό σου θα μείνουν {x}') : tr('Με αυτόν τον ρυθμό θα σου μείνουν {x}');
      return t.replace('{x}', M(v)) + (F.reserve ? ` + ${M(F.reserve)} ${tr('αποθεματικό')}` : '') + '.';
    }
    // plan (thin dashes), real (solid), forecast (dots, with its range)
    function chart(F) {
      const W = 340,
        H = 132,
        N = F.days.length,
        end = F.line.fore.length ? F.line.fore.at(-1).v : F.line.real.at(-1) || 0,
        top = Math.max(F.total, end + F.spread, F.line.plan.at(-1)) * 1.06,
        x = i => ((i + 1) / N) * (W - 2) + 1,
        y = v => H - (v / top) * (H - 14) - 1,
        pts = L => L.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' '),
        real = [[1, H - 1], ...F.line.real.map((v, i) => [x(i), y(v)])],
        ti = F.line.real.length - 1,
        fore = F.line.fore.filter(q => q.i > ti || F.when === 'before' || q.i === ti),
        start = F.line.real.length ? [x(ti), y(F.line.real.at(-1))] : [1, y(F.spent)],
        fp = [start, ...fore.map(q => [x(q.i), y(q.v)])],
        band = fore.map((q, k) => [x(q.i), (F.spread * (k + 1)) / fore.length, q.v]);
      const alt = `${sentence(F)} ${tr('Budget')} ${M(F.total)}.`;
      return `<svg class="fcg" viewBox="0 0 ${W} ${H + 16}" role="img" aria-label="${A.esc(alt)}">
        <line class="g" x1="0" y1="${H}" x2="${W}" y2="${H}"/><line class="lim" x1="0" y1="${y(F.total).toFixed(1)}" x2="${W}" y2="${y(F.total).toFixed(1)}"/><text x="0" y="${(y(F.total) - 4).toFixed(1)}">${M(F.total)}</text>
        ${band.length ? `<polygon class="bd" points="${pts([start, ...band.map(b => [b[0], y(b[2] + b[1])]), ...band.reverse().map(b => [b[0], y(b[2] - b[1])])])}"/>` : ''}
        <polyline class="pl" points="${pts([[1, H - 1], ...F.line.plan.map((v, i) => [x(i), y(v)])])}"/>
        ${fp.length > 1 ? `<polyline class="fo${F.left < 0 ? ' bad' : ''}" points="${pts(fp)}"/>` : ''}
        ${F.line.real.length ? `<polyline class="re" points="${pts(real)}"/><circle class="nw" cx="${start[0].toFixed(1)}" cy="${start[1].toFixed(1)}" r="3.5"/>` : ''}
        <text x="0" y="${H + 13}">${A.dm(F.days[0].date)}</text><text x="${W}" y="${H + 13}" text-anchor="end">${A.dm(F.days.at(-1).date)}</text></svg>
        <p class="fcl"><span class="re">${tr('πραγματικά')}</span><span class="fo">${tr('πρόβλεψη')}</span><span class="pl">${tr('σχέδιο')}</span></p>`;
    }
    function why(F) {
      const row = (l, v, s = '') => `<tr class="${s}"><td>${l}</td><td>${v}</td></tr>`,
        up = F.items.filter(x => !x.paid);
      return `<details class="fcw" ${open ? 'open' : ''}><summary>${tr('Πώς βγήκε;')}</summary>
        <table>${row(tr('Budget χωρίς το αποθεματικό'), E2(F.total))}${row(tr('Όσα ξόδεψες'), '− ' + E2(F.spent))}${row(tr('Σταθερά που δεν πληρώθηκαν ακόμα'), '− ' + E2(F.unpaid))}
        ${F.when === 'on' ? row(tr('Υπόλοιπο της σημερινής μέρας'), '− ' + E2(F.rest)) : ''}${F.after ? row(`${E2(F.pace)} × ${F.after} ${F.after === 1 ? tr('μέρα') : tr('μέρες')}`, '− ' + E2(F.pace * F.after)) : ''}${row(tr('Μένουν'), (F.left < 0 ? '− ' : '') + E2(Math.abs(F.left)), 'tot')}</table>
        <p class="muted">${
          F.few
            ? tr('Ρυθμός: το σχέδιο, {p} τη μέρα. Ο δικός σου ρυθμός μετράει μετά από 3 μέρες.').replace(
                '{p}',
                E2(F.planDay)
              )
            : tr('Ρυθμός: {w}% ο δικός σου ({r} τη μέρα, από {n} μέρες) και {q}% το σχέδιο ({p}).')
                .replace('{w}', Math.round(F.w * 100))
                .replace('{r}', E2(F.real))
                .replace('{n}', F.n)
                .replace('{q}', Math.round((1 - F.w) * 100))
                .replace('{p}', E2(F.planDay))
        }</p>
        ${up.length ? `<h4>${tr('Σταθερά που μένουν')}</h4><ul class="fcx">${up.map(x => `<li><span><small>${A.dm(x.date)}</small> ${A.esc(x.name)}</span><b>${E2(x.amt)}</b><button type="button" class="btn small" data-fcpaid="${A.esc(x.k)}">${tr('Το πλήρωσα')}</button></li>`).join('')}</ul>` : ''}</details>`;
    }
    function render() {
      const el = A.$('#fcast');
      if (!el || !A.T) return;
      const F = calc(A.T, A.exp, opts());
      if (!F) {
        el.innerHTML = '';
        return;
      }
      remember(F);
      const lo = R(F.left - F.spread),
        hi = R(F.left + F.spread),
        sg = n => (n < 0 ? '−' : '') + M(n),
        short = R(F.left) < 0,
        c = F.cats[0],
        dn = F.after + (F.when === 'on' ? 1 : 0),
        cut = dn ? Math.ceil(-F.left / dn) : 0;
      el.innerHTML = `<div class="sec fc"><h3>${tr('Φτάνουν τα λεφτά;')}</h3>
        <p class="fch ${short ? 'bad' : ''}">${sentence(F)}</p>
        ${short && F.reserve ? `<p class="muted">${F.reserve + F.left >= 0 ? tr('Το αποθεματικό σου ({x}) τα καλύπτει.').replace('{x}', M(F.reserve)) : tr('Ούτε με το αποθεματικό ({x}) φτάνουν.').replace('{x}', M(F.reserve))}</p>` : ''}
        ${
          F.when === 'after'
            ? ''
            : `<p>${tr('Μπορείς να ξοδεύεις ως {x} τη μέρα.').replace('{x}', M(Math.floor(F.allow)))}${
                F.when === 'on'
                  ? ` ${tr('Σήμερα {a} από {b}.')
                      .replace('{a}', M(Math.round(F.now)))
                      .replace('{b}', M(Math.floor(F.allow)))}`
                  : ''
              }</p>
        ${F.few ? `<p class="muted">${tr('Ακόμα λίγα στοιχεία: μετράει το σχέδιο.')}</p>` : ''}${lo !== hi ? `<p class="muted">${tr('Πιθανό εύρος')}: ${sg(lo)} ${tr('ως')} ${sg(hi)}</p>` : ''}`
        }
        ${(F.when === 'after' ? [] : F.ask)
          .slice(0, 2)
          .map(
            d =>
              `<div class="fcq"><p>${A.wd(d)} ${A.dm(d)}: ${tr('0€ ή ξέχασες να γράψεις;')}</p><div class="btns"><button type="button" class="btn small" data-fczero="${d}">${tr('Ήταν 0')}</button><button type="button" class="btn small" data-fcday="${d}">${tr('Γράψε τα έξοδα')}</button></div></div>`
          )
          .join('')}
        ${short && F.when !== 'after' ? `<p>${!F.few && c?.over > 0.5 ? tr('{c}: {a} τη μέρα αντί για {b}.').replace('{c}', A.esc(c.name)).replace('{a}', E2(c.real)).replace('{b}', E2(c.plan)) + ' ' : ''}${tr('Φτάνουν με {x} λιγότερα τη μέρα.').replace('{x}', M(cut))}</p>` : ''}
        ${F.miss.length ? `<p class="note">${tr('Δεν μετρήθηκαν, γιατί δεν υπάρχει αποθηκευμένη ισοτιμία:')} ${A.esc(F.miss.join(', '))}. ${tr('Συνδέσου μία φορά στο internet.')}</p>` : ''}
        ${chart(F)}${why(F)}</div>`;
      el.querySelector('details').ontoggle = e => {
        open = e.target.open;
      };
    }
    // from «they last» to «they do not»: once, that evening
    function remember(F) {
      if (F.when !== 'on') return;
      const k = 'tc.fcst.' + A.curId,
        s = A.S.get(k, null),
        ok = R(F.left) >= 0,
        n = !s ? {d: F.today, base: ok, ok} : s.d !== F.today ? {d: F.today, base: s.ok, ok} : {...s, ok};
      if (s && s.d === n.d && s.ok === n.ok && s.base === n.base) return;
      A.S.set(k, n);
      window.TCAlerts?.reschedule?.();
    }
    window.TCForecast = {run: (T = A.T, E = A.exp, o) => calc(T, E, o || opts())};
    return {
      init(api) {
        A = api;
      },
      money: render,
      saved() {
        if (A.view === 'money') render();
      },
      notifs() {
        const s = A.S.get('tc.fcst.' + A.curId, null),
          F = s && s.base && !s.ok && s.d === A.today() ? calc(A.T, A.exp, opts()) : null;
        if (!F || R(F.left) >= 0) return [];
        const at = TCClock.date();
        at.setHours(20, 30, 0, 0);
        const c = F.cats[0];
        return [
          {
            key: 'money' + s.d,
            title: sentence(F),
            body: `${tr('Μπορείς να ξοδεύεις ως {x} τη μέρα.').replace('{x}', M(Math.floor(F.allow)))}${c?.over > 0.5 ? ` ${c.name}: ${E2(c.real)} / ${E2(c.plan)}` : ''}`,
            at,
            view: 'money'
          }
        ];
      },
      expRow(e) {
        const F = A.T && A.T.budget.cats.some(c => +c.plan) ? cached() : null;
        if (!F || (!e.once && (F.kind(e) !== 'daily' || e.amt < Math.max(10, F.planDay)))) return '';
        return ` <button type="button" class="rcpt" data-fconce="${A.esc(e.id)}" aria-pressed="${!!e.once}">${e.once ? tr('μία φορά') + ' ✓' : tr('ήταν μία φορά;')}</button>`;
      },
      click(t, ds) {
        const flip = (k, i) => {
          const o = A.S.get(k + A.curId, {});
          if (o[i]) delete o[i];
          else o[i] = true;
          A.S.set(k + A.curId, o);
          render();
          return true;
        };
        if (ds.fczero) return flip('tc.fczero.', ds.fczero);
        if (ds.fcpaid) {
          const x = fixedItems(A.T).find(q => q.k === ds.fcpaid);
          if (x) {
            const day = A.today() < x.date ? A.today() : x.date,
              id = A.uid();
            A.exp = [
              ...A.exp,
              {
                id,
                amt: x.amt,
                cat: x.cat || A.T.budget.cats[0].id,
                memo: x.name.slice(0, 80),
                date: day,
                fix: true,
                fx: x.k,
                ts: TCClock.real()
              }
            ];
            A.renderMoney();
            if (!A.exp.some(q => q.id === id)) return true; // (no room: it was said)
            A.done(tr('Μπήκε στα έξοδα'), {
              label: tr('Αναίρεση'),
              run: () => {
                A.exp = A.exp.filter(q => q.id !== id);
                A.renderMoney();
              }
            });
          }
          return true;
        }
        if (ds.fcday) {
          A.moneyDay(A.T.days.findIndex(d => d.date === ds.fcday));
          return true;
        }
        if (ds.fconce) {
          A.exp = A.exp.map(e => (e.id === ds.fconce ? {...e, once: !e.once} : e));
          A.renderMoney();
          return true;
        }
      },
      removed(id) {
        ['fczero', 'fcst'].forEach(k => A.S.del(`tc.${k}.${id}`));
      },
      _test: {calc, fixedItems, price, sentence, R}
    };
    // the rows of one drawing share one calculation
    function cached() {
      const c = cached;
      if (c.e !== A.exp || c.n !== A.exp.length || c.T !== A.T || TCClock.real() - c.t > 500)
        Object.assign(c, {e: A.exp, n: A.exp.length, T: A.T, t: TCClock.real(), F: calc(A.T, A.exp, opts())});
      return c.F;
    }
  })()
);

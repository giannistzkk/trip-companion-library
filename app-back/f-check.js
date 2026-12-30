/* Dromolo — plan check (#check, window.TCCheck): reads the whole trip and says what will go wrong, why, and what to do.
   Rules only, no AI and no internet: the same trip gives the same answer. Each rule is one function in RULES: (c) → list of
   {lvl: bad | todo | warn | ok | skip | info, k, di, ri, what, why, fix, href, book}. «todo» = something to book that still has time;
   it turns «bad» when the day comes near (book = 'stay' or 'seat': both are in the group «to be booked»). «skip» = something is missing, so nothing can be said (never «ok»).
   Trains and reservations are read from TCPass / TCSeats, opening hours from TCHours: no second opinion here.
   Limits: tc.checkcfg. Hidden findings: tc.checkhide.<id> {k: signature}; they come back only when their text changes.
   Last run: tc.checkts.<id>. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      memo = null,
      showHid = false;
    const DEF = {bad: 10, warn: 20, sleep: 6, heavy: 16, row: 3, air: 90, extra: 10, day: 0};
    const cfg = () => ({...DEF, ...A.S.get('tc.checkcfg', {})});
    const plain = s => A.plain(s);
    const hm = m => A.hhmm(m);
    const fill = (s, o) => A.fillIn(s, o);
    const has = p => A.onMap(p);
    const km = (a, b) => window.TCTimes.km(a, b);
    const about = r => /~|περίπου|approx|ca\./i.test(plain(r.t));
    const MAIN = ['train', 'bus', 'flight', 'ferry'];
    const name = r => plain(r.what).slice(0, 70);

    // how long a row takes, in minutes, when the plan says so
    function length(r) {
      const t = plain(r.t),
        g = /(\d{1,2})[:.](\d{2})\s*[–—-]\s*(\d{1,2})[:.](\d{2})/.exec(t),
        m = A.mins(t);
      if (g) return (+g[3] * 60 + +g[4] - (+g[1] * 60 + +g[2]) + 1440) % 1440;
      const w = plain(r.what),
        a =
          /(?:άφιξη|arriv\w*|llegada|ankunft|arrivo)\D{0,12}(\d{1,2})[:.](\d{2})/i.exec(w) ||
          /\d{1,2}[:.]\d{2}\s*(?:→|[–—-])\s*(\d{1,2})[:.](\d{2})/.exec(w);
      if (a && m != null) return (+a[1] * 60 + +a[2] - m + 1440) % 1440;
      const h =
        /(\d{1,2})(½)?\s*(?:[–-]\s*(\d{1,2})(½)?\s*)?(?:h(?![\p{L}])|ω(?![\p{L}])|ώρ\p{L}*|hours?|horas?|stunden?|ore)\s*(\d{1,2})?/iu.exec(
          w
        );
      if (h) return (+(h[3] || h[1]) + ((h[3] ? h[4] : h[2]) ? 0.5 : 0)) * 60 + (+h[5] || 0);
      const n = /(\d{1,3})\s*(?:[–-]\s*(\d{1,3})\s*)?(?:′|'|λεπτ|min)/i.exec(w);
      return n ? +(n[2] || n[1]) : null;
    }
    // a shuttle, a queue, a train every 15′, a city bus: the next one comes, so there is nothing to miss
    const often = r =>
      /shuttle|(?:κάθε|every|cada|alle|ogni)\s*\d+(?!\s*(?:ώρ|h|hour))|συχνά|ουρά|queue/i.test(
        plain(r.what) + ' ' + plain(r.how)
      ) ||
      (r.mode === 'bus' && has(r.from) && has(r.to) && km(r.from, r.to) < 9);
    // the rows of the trip with minutes since its first midnight, so that a night train or a late evening just goes on
    function read(trip) {
      const seats = window.TCSeats?.list(trip) || [];
      const days = trip.days.map((d, di) => {
        let last = -1;
        const rows = d.rows.map((r, ri) => {
          let m = A.mins(r.t);
          if (m != null && last >= 18 * 60 && m < 5 * 60) m += 1440; // after midnight
          if (m != null) last = Math.max(last, m);
          const got = A.arrives(plain(r.what)), // «you land», «you arrive»: the end of a journey
            len = got ? 0 : length(r);
          return {
            r,
            d,
            di,
            ri,
            m,
            len,
            end: m != null && len != null ? m + len : null,
            range: /\d[:.]\d{2}\s*[–—-]\s*\d/.test(plain(r.t)),
            move: r.move || (r.mode && r.mode !== 'walk'),
            got,
            often: often(r),
            main:
              MAIN.includes(r.mode) &&
              !!(r.from || r.to) &&
              !(r.mode === 'bus' && often(r) && !/shuttle/i.test(plain(r.what))),
            near: about(r) || /περίπου|~|approx|\d\s*[–-]\s*\d+\s*(?:′|')/i.test(plain(r.what)),
            seat: seats.find(s => s.di === di && s.ri === ri)
          };
        });
        // «Shuttle → Knittelfeld → train → Graz» with its train in the next row is one journey in legs, not two that must meet:
        // the second leg starts where the first ends, and the first row already names where the second goes, after the change
        rows.forEach((p, i) => {
          const q = rows[i + 1];
          if (!q?.main || !p.main || !has(p.r.to) || !has(q.r.from) || km(p.r.to, q.r.from) > 0.6) return;
          const at = n =>
            Math.min(
              ...plain(n)
                .split(/[^\p{L}]+/u)
                .filter(w => w.length > 3)
                .map(w => plain(p.r.what).indexOf(w))
                .filter(x => x >= 0)
            );
          const mid = at(p.r.to.name),
            to = at(q.r.to?.name);
          if (Number.isFinite(mid) && Number.isFinite(to) && to > mid && !p.part) {
            p.next = q;
            q.part = p;
          }
        });
        const w = A.mins(d.wake),
          s = A.mins(d.sleep);
        return {d, di, rows, wake: w, sleep: s != null && s < 12 * 60 ? s + 1440 : s};
      });
      return {T: trip, days, seats, cfg: cfg()};
    }

    // ---------- the rules
    // minutes to get from one stop to another in the same town (a tram or metro at about 15 km/h, and 5′ to find it)
    const ride = k => (k < 0.35 ? 0 : k < 1.2 ? Math.round(k * 14) : Math.round(5 + k * 4));
    // The least that a journey can take, whoever runs it: the straight line at the best average speed there is. Never shown as a time
    const BEST = {flight: 900, train: 300, bus: 100, ferry: 75};
    const OTHER = /εναλλακτικ|alternativ|plan b\b|(?:^|[\s(])(?:ή|or|oder|oppure)\s+(?:με|το|by|the|take|mit|der|die|con|il|la|el)(?![\p{L}])/iu;
    /* two journeys that nobody can take both, although no arrival is written: at the same moment, or the first one cannot be there yet. null = it may be */
    function impossible(D, x, y) {
      if (x.got || y.got || x.m == null || y.m == null || OTHER.test(plain(x.r.what)) || OTHER.test(plain(y.r.what))) return null;
      const T = window.TCTime,
        tz = p => (has(p) ? T.tzAt(+p.lat, +p.lon) : null),
        za = tz(x.r.from),
        zb = tz(y.r.from),
        n = za && zb && za !== zb ? Math.round((T.at(D.d.date, y.m, zb) - T.at(D.d.date, x.m, za)) / 6e4) : y.m - x.m,
        [a, b, gap] = n < 0 ? [y, x, -n] : [x, y, n];
      if (a.end != null) return null;
      const z = (a.next || a).r.to,
        d = has(a.r.from) && has(z) ? km(a.r.from, z) : 0,
        far = has(z) && has(b.r.from) ? km(z, b.r.from) : 0,
        least = (d / BEST[a.r.mode] + far / 900) * 60 + (a.near || b.near ? 15 : 0);
      if (gap === 0 ? !(a.often || b.often || a.near || b.near) || d + far > 60 : least > gap) return {a, b, gap, d: Math.round(d), far: (d / BEST[a.r.mode]) * 60 > gap ? 0 : Math.round(far)};
      return null;
    }
    function connections(c) {
      const out = [];
      c.days.forEach(D => {
        // (the change inside a journey cannot be checked: only the first leg has a time)
        D.rows
          .filter(x => x.next)
          .forEach(x =>
            out.push({
              lvl: 'skip',
              k: `${D.d.date}|${x.ri}-${x.next.ri}`,
              di: D.di,
              ri: x.ri,
              what: [x.r.from, x.r.to, x.next.r.to]
                .map(p => plain(p?.name))
                .filter(Boolean)
                .join(' → '),
              why: tr('Λείπει η ώρα της αλλαγής.')
            })
          );
        const L = D.rows.filter(x => x.main && !x.part);
        for (let i = 0; i < L.length - 1; i++) {
          const a = L[i],
            b = L[i + 1];
          const no = impossible(D, a, b);
          if (no) {
            const at = x => (x.near ? '~' : '') + hm(x.m),
              A1 = no.a,
              B1 = no.b;
            out.push({
              lvl: 'bad',
              k: `${D.d.date}|${a.ri}-${b.ri}`,
              di: D.di,
              ri: b.ri,
              what: no.gap ? `${at(A1)} ${name(A1.r)} · ${at(B1)} ${name(B1.r)}` : `${tr('Δύο διαδρομές την ίδια ώρα')}: ${at(A1)} ${name(A1.r)} · ${name(B1.r)}`,
              why: no.far
                ? fill(tr('Η δεύτερη φεύγει {n}′ μετά την πρώτη, {k} χλμ μακριά από εκεί που σε αφήνει η πρώτη: δεν προλαβαίνεις.'), {n: no.gap, k: no.far})
                : no.gap
                ? fill(tr('Η δεύτερη φεύγει {n}′ μετά την πρώτη, και η πρώτη είναι {k} χλμ σε ευθεία: δεν προλαβαίνεις.'), {n: no.gap, k: no.d})
                : tr('Δεν γίνεται να πάρεις και τις δύο.'),
              fix: tr('Διόρθωσε την ώρα στη μία, ή σβήσε όποια δεν ισχύει.')
            });
            continue;
          }
          if (b.r.mode === 'flight' || b.got) continue; // «flights» looks at the airport
          if (a.m == null || b.m == null) {
            out.push({
              lvl: 'skip',
              k: `${D.d.date}|${a.ri}-${b.ri}`,
              di: D.di,
              ri: (a.m == null ? a : b).ri,
              what: `${name(a.r)} → ${name(b.r)}`,
              why: tr('Λείπει η ώρα αναχώρησης.')
            });
            continue;
          }
          // a whole day in between is not a connection
          if (b.m - a.m > 6 * 60 && a.end == null) continue;
          if (a.end == null) {
            out.push({
              lvl: 'skip',
              k: `${D.d.date}|${a.ri}-${b.ri}`,
              di: D.di,
              ri: a.ri,
              what: `${name(a.r)} → ${name(b.r)}`,
              why: tr('Λείπει η ώρα άφιξης.')
            });
            continue;
          }
          const z = (a.next || a).r.to,
            d = has(z) && has(b.r.from) ? km(z, b.r.from) : 0;
          if (d > 60) continue; // another leg is missing: «places» looks at that
          const go = ride(d),
            gap = b.m - a.end,
            net = gap - go,
            tight = b.seat?.need === 'req',
            last = b === L[L.length - 1] && b.m >= 20 * 60,
            up = tight || last ? c.cfg.extra : 0;
          let lvl = net < c.cfg.bad + up ? 'bad' : net < c.cfg.warn + up ? 'warn' : 'ok';
          if (b.often && net >= 0) lvl = 'ok';
          if (lvl === 'bad' && net >= 0 && net >= c.cfg.bad && (a.near || b.near)) lvl = 'warn'; // times that are not exact
          out.push({
            lvl,
            k: `${D.d.date}|${a.ri}-${b.ri}`,
            di: D.di,
            ri: b.ri,
            what:
              fill(tr('Φτάνεις {a}, το επόμενο φεύγει {b}: {n}′'), {
                a: (a.near ? '~' : '') + hm(a.end),
                b: (b.near ? '~' : '') + hm(b.m),
                n: gap
              }) + (go ? ` (${fill(tr('και {n}′ ως τον άλλο σταθμό, εκτίμηση'), {n: go})})` : ''),
            why: [
              name(b.r),
              tight && b.seat?.need === 'req'
                ? tr('Έχει κράτηση θέσης: αν το χάσεις, χάνεται.')
                : last
                  ? tr('Είναι το τελευταίο της μέρας.')
                  : tr('Με μικρή καθυστέρηση το χάνεις.')
            ].join('. '),
            fix: tr('Πάρε νωρίτερο τρένο στο πρώτο κομμάτι, ή βρες το επόμενο και γράψ’ το δίπλα.')
          });
        }
      });
      return out;
    }
    function overlaps(c) {
      const out = [];
      c.days.forEach(D => {
        const L = D.rows.filter(x => x.m != null && !x.part);
        for (let i = 0; i < L.length - 1; i++) {
          const a = L[i],
            b = L[i + 1],
            k = `${D.d.date}|${a.ri}-${b.ri}`;
          if (a.main && b.main) continue; // a connection
          if (b.m < a.m) {
            out.push({
              lvl: 'warn',
              k,
              di: D.di,
              ri: b.ri,
              what: `${hm(a.m)} ${name(a.r)} · ${hm(b.m)} ${name(b.r)}`,
              why: tr('Οι ώρες δεν είναι στη σειρά.'),
              fix: tr('Διόρθωσε την ώρα ή άλλαξε τη σειρά.')
            });
            continue;
          }
          if (a.end == null) {
            if (a.main)
              out.push({
                lvl: 'skip',
                k,
                di: D.di,
                ri: a.ri,
                what: `${hm(a.m)} ${name(a.r)}`,
                why: tr('Λείπει η ώρα άφιξης.')
              });
            continue;
          }
          const late = a.end - b.m,
            // something small inside a long stay (a race day, an afternoon on the beach) is not a clash; a train to catch is
            inside = a.range && !a.move && (b.end == null || b.end <= a.end) && !b.main;
          if (late > (a.near || b.near ? 15 : 0) && !inside)
            out.push({
              lvl: b.main || late > 30 ? 'bad' : 'warn',
              k,
              di: D.di,
              ri: b.ri,
              what: fill(tr('Το «{a}» τελειώνει {t}, το «{b}» αρχίζει {s}: {n}′ πάνω του'), {
                a: name(a.r).slice(0, 40),
                t: hm(a.end),
                b: name(b.r).slice(0, 40),
                s: hm(b.m),
                n: late
              }),
              why: tr('Δεν γίνονται και τα δύο.'),
              fix: tr('Μίκρυνε το ένα ή πήγαινε το άλλο πιο αργά.')
            });
          else out.push({lvl: 'ok', k, di: D.di});
        }
      });
      return out;
    }
    function waking(c) {
      return c.days
        .map(D => {
          const f = D.rows.find(x => x.m != null && (x.move || x.r.mode));
          if (!f) return null;
          const k = D.d.date;
          if (D.wake == null)
            return {
              lvl: 'skip',
              k,
              di: D.di,
              ri: f.ri,
              what: `${hm(f.m)} ${name(f.r)}`,
              why: tr('Λείπει η ώρα που ξυπνάς.')
            };
          return f.m < D.wake
            ? {
                lvl: 'bad',
                k,
                di: D.di,
                ri: f.ri,
                what: fill(tr('Φεύγεις {a}, ξυπνάς {b}'), {a: hm(f.m), b: hm(D.wake)}),
                why: name(f.r),
                fix: tr('Βάλε νωρίτερο ξύπνημα.')
              }
            : {lvl: 'ok', k, di: D.di};
        })
        .filter(Boolean);
    }
    // a night on the way: a night train, coach or flight that arrives the next day
    const away = D => D.rows.some(x => x.main && (x.seat?.night || (x.end != null && x.end >= 1440 + 3 * 60)));
    function nights(c) {
      const out = [],
        by = {};
      c.T.stays.forEach((s, i) => dates(s.nights, c.T).forEach(d => (by[d] = by[d] || []).push(i)));
      c.days.forEach((D, i) => {
        if (i === c.days.length - 1) return;
        const k = D.d.date,
          st = D.d.stay != null ? c.T.stays[D.d.stay] : null,
          n = by[k] || [];
        if (n.length > 1)
          out.push({
            lvl: 'bad',
            k,
            di: i,
            what: fill(tr('Δύο καταλύματα το ίδιο βράδυ: {a}'), {a: n.map(q => plain(c.T.stays[q].name)).join(', ')}),
            why: tr('Πληρώνεις δύο φορές για την ίδια νύχτα.'),
            fix: tr('Διόρθωσε τις νύχτες του ενός.')
          });
        else if (st && n.length && !n.includes(D.d.stay))
          out.push({
            lvl: 'warn',
            k,
            di: i,
            what: fill(tr('Η μέρα λέει «{a}», η κράτηση για αυτό το βράδυ είναι στο «{b}»'), {
              a: plain(st.name),
              b: plain(c.T.stays[n[0]].name)
            }),
            why: tr('Τα δύο δεν συμφωνούν.'),
            fix: tr('Διόρθωσε το κατάλυμα της μέρας.')
          });
        else if (!st && !away(D))
          out.push({
            lvl: 'bad',
            k,
            di: i,
            what: tr('Δεν υπάρχει κατάλυμα για αυτό το βράδυ.'),
            why: plain(D.d.title || D.d.route),
            fix: tr('Βάλε κατάλυμα από την Επεξεργασία.')
          });
        else out.push({lvl: 'ok', k, di: i});
      });
      return out;
    }
    // «Πέμ 1/7–Παρ 2/7» → the dates of the nights
    function dates(s, trip) {
      const L = [...plain(s).matchAll(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/g)].map(m => {
        const y =
          m[3] || (trip.days.find(d => +d.date.slice(5, 7) === +m[2])?.date || trip.days[0]?.date || '').slice(0, 4);
        return `${y}-${A.pad(+m[2])}-${A.pad(+m[1])}`;
      });
      if (L.length < 2) return L;
      const out = [];
      if (L.length === 2 && /\/\d+\D*[–—-]/.test(plain(s))) {
        for (let d = L[0], n = 0; d <= L[1] && n < 60; d = A.addDays(d, 1), n++) out.push(d);
        return out;
      }
      return L;
    }
    function checkin(c) {
      const out = [];
      c.days.forEach((D, i) => {
        const s = D.d.stay;
        if (s == null || (i && c.days[i - 1].d.stay === s)) return;
        const st = c.T.stays[s];
        if (!st) return;
        const info = plain(st.checkin),
          open = /24\s?(?:ωρ|h|hour|ώρ|stund|ore|horas)/i.test(info),
          g = /check-?in\s*:?\s*(\d{1,2})[:.](\d{2})\s*[–—-]\s*(\d{1,2})[:.](\d{2})/i.exec(info),
          a = g || /(?:από|from|desde|ab|dalle)\s*(?:τις\s*)?(\d{1,2})[:.](\d{2})/i.exec(info),
          z = g
            ? [0, g[3], g[4]]
            : /(?:check-?in|reception|ρεσεψιόν)(?:(?!check-?out)[^.·]){0,40}?(?:ως|μέχρι|until|hasta|bis|fino)\s*(?:τις\s*)?(\d{1,2})[:.](\d{2})/i.exec(
                info
              ),
          at =
            D.rows.find(
              x => x.m != null && /check-?in/i.test(plain(x.r.what)) && !/online|check-?out/i.test(plain(x.r.what))
            ) || null,
          k = D.d.date;
        if (!at || (!a && !z && !open)) {
          out.push({
            lvl: 'skip',
            k,
            di: i,
            ri: at?.ri,
            what: plain(st.name),
            why: at ? tr('Λείπουν οι ώρες του check-in.') : tr('Λείπει η ώρα που φτάνεις στο κατάλυμα.')
          });
          return;
        }
        const A0 = a ? +a[1] * 60 + +a[2] : null,
          Z0 = z ? +z[1] * 60 + +z[2] : null;
        if (Z0 != null && !open && at.m > (Z0 < 300 ? Z0 + 1440 : Z0))
          out.push({
            lvl: 'bad',
            k,
            di: i,
            ri: at.ri,
            what: fill(tr('Φτάνεις {a}, το check-in κλείνει {b}'), {a: hm(at.m), b: hm(Z0)}),
            why: plain(st.name),
            fix: tr('Ειδοποίησε το κατάλυμα ότι θα αργήσεις.')
          });
        else if (A0 != null && at.m < A0)
          out.push({
            lvl: 'warn',
            k,
            di: i,
            ri: at.ri,
            what: fill(tr('Φτάνεις {a}, το check-in αρχίζει {b}'), {a: hm(at.m), b: hm(A0)}),
            why: plain(st.name),
            fix: tr('Άφησε τα πράγματα στη ρεσεψιόν και γύρνα αργότερα.')
          });
        else out.push({lvl: 'ok', k, di: i});
      });
      return out;
    }
    // where the day ends and where the bed is
    function town(c) {
      const out = [];
      c.days.forEach((D, i) => {
        const st = D.d.stay != null ? c.T.stays[D.d.stay] : null;
        if (!st || i === c.days.length - 1) return;
        const p = [...D.rows]
            .reverse()
            .map(x => x.r.to || x.r.from)
            .find(has),
          k = D.d.date;
        if (!p || !has(st)) {
          if (p || D.rows.length)
            out.push({
              lvl: 'skip',
              k,
              di: i,
              what: plain(st.name),
              why: has(st)
                ? tr('Λείπει το μέρος που τελειώνει η μέρα.')
                : tr('Λείπει η θέση του καταλύματος στον χάρτη.')
            });
          return;
        }
        const d = km(p, st);
        out.push(
          d > 25
            ? {
                lvl: 'bad',
                k,
                di: i,
                what: fill(tr('Η μέρα τελειώνει στο «{a}», το κατάλυμα είναι {n} χλμ. μακριά'), {
                  a: plain(p.name) || '?',
                  n: Math.round(d)
                }),
                why: plain(st.name),
                fix: tr('Λείπει μια μετακίνηση ή είναι λάθος το κατάλυμα.')
              }
            : {lvl: 'ok', k, di: i}
        );
      });
      return out;
    }
    function pass(c) {
      const P = c.T.pass;
      if (!P) return [];
      const out = [],
        L = window.TCPass.trains(c.T),
        marked = c.T.days.filter(d => d.pass),
        v = dates(P.valid, c.T);
      if (P.days && marked.length)
        out.push(
          marked.length > P.days
            ? {
                lvl: 'bad',
                k: 'days',
                what: fill(tr('{a} μέρες πάσου στο πλάνο, το πάσο δίνει {b}'), {a: marked.length, b: P.days}),
                why: tr('Στις παραπάνω μέρες το πάσο δεν ισχύει.'),
                fix: tr('Βγάλε εισιτήριο για την πιο φτηνή μέρα.'),
                href: '#pass'
              }
            : {lvl: 'ok', k: 'days'}
        );
      c.T.days.forEach((d, di) => {
        const X = L.filter(x => x.di === di && (x.r.from || x.r.to || x.b.name));
        if (d.pass) {
          if (v.length >= 2 && (d.date < v[0] || d.date > v[v.length - 1]))
            out.push({
              lvl: 'bad',
              k: 'valid' + d.date,
              di,
              what: fill(tr('Μέρα πάσου εκτός ισχύος ({a})'), {a: plain(P.valid)}),
              why: tr('Το πάσο δεν ισχύει αυτή τη μέρα.'),
              fix: tr('Άλλαξε τη μέρα ή βγάλε εισιτήριο.')
            });
          else if (v.length < 2 && d === marked[0])
            out.push({
              lvl: 'skip',
              k: 'valid',
              di,
              what: plain(P.name),
              why: tr('Λείπουν οι ημερομηνίες που ισχύει το πάσο.')
            });
          else if (v.length >= 2) out.push({lvl: 'ok', k: 'valid' + d.date, di});
          if (!X.some(x => x.b.cov !== false))
            out.push({
              lvl: 'warn',
              k: 'idle' + d.date,
              di,
              what: tr('Μέρα πάσου χωρίς τρένο.'),
              why: tr('Χάνεται μια μέρα ταξιδιού.'),
              fix: tr('Βγάλε τη μέρα από το πάσο.')
            });
          X.filter(x => x.b.cov === false && !x.bought).forEach(x =>
            out.push({
              lvl: 'bad',
              k: 'cov' + d.date + x.ri,
              di,
              ri: x.ri,
              what: `${x.b.name}: ${tr('δεν καλύπτεται από το πάσο')}`,
              why: name(x.r),
              fix: tr('Βγάλε εισιτήριο ή διάλεξε άλλο τρένο.')
            })
          );
        } else if (marked.length) {
          X.forEach(x => {
            out.push(
              x.bought
                ? {lvl: 'ok', k: 'free' + d.date + x.ri, di}
                : {
                    lvl: 'warn',
                    k: 'free' + d.date + x.ri,
                    di,
                    ri: x.ri,
                    what: tr('Τρένο χωρίς πάσο και χωρίς εισιτήριο στο πλάνο.'),
                    why: name(x.r),
                    fix: tr('Γράψε το εισιτήριο ή σημείωσε τη μέρα ως μέρα πάσου.')
                  }
            );
          });
        }
      });
      return out;
    }
    function seats(c) {
      const free = window.TCSeats.free(),
        cov = window.TCSeats.covered(c.seats),
        out = c.seats
          .filter(x => x.left >= 0)
          .map(x => {
            const o = {k: x.k, di: x.di, ri: x.ri, what: `${x.from} → ${x.to}`, href: '#seats'};
            if (x.moved)
              return {
                ...o,
                lvl: 'bad',
                what: `${o.what}: ${tr('η ώρα άλλαξε μετά την κράτηση')}`,
                why: tr('Η κράτηση ίσως δεν ισχύει.'),
                fix: tr('Έλεγξε με τον σιδηρόδρομο.')
              };
            if (x.need === 'req' && x.st !== 'done')
              return {
                ...o,
                lvl: x.left <= window.TCSeats.NEAR ? 'bad' : 'todo',
                book: 'seat',
                left: x.left,

                why: `${A.esc(x.b.name || name(x.r))}${cov.has(x.k) ? ' · ' + tr('δωρεάν με το πάσο') : x.b.fee ? ' · ' + x.b.fee : ''}`
              };
            if (x.need === '?') return {...o, lvl: 'skip', why: tr('Δεν ξέρω αν θέλει κράτηση θέσης.')};
            return {...o, lvl: 'ok'};
          });
      const n = c.seats.filter(x => x.need === 'req').length;
      if (free && n > free)
        out.push({
          lvl: 'warn',
          k: 'free',
          what: fill(tr('{a} υποχρεωτικές κρατήσεις, {b} δωρεάν από το πάσο'), {a: n, b: free}),
          why: tr('Τις υπόλοιπες τις πληρώνεις.'),
          fix: tr('Κράτα τις δωρεάν για τις πιο ακριβές.'),
          href: '#seats'
        });
      return out;
    }
    function budget(c) {
      const B = c.T.budget,
        E = c.E,
        plan = B.cats.reduce((a, q) => a + (+q.plan || 0), 0),
        out = [],
        sum = L => L.reduce((a, e) => a + e.amt, 0);
      if (!plan) return [{lvl: 'skip', k: 'none', what: tr('Budget'), why: tr('Λείπουν τα ποσά ανά κατηγορία.')}];
      const tot = sum(E),
        lim = plan + (+B.reserve || 0);
      out.push(
        tot > lim
          ? {
              lvl: 'bad',
              k: 'total',
              what: fill(tr('Ξόδεψες {a} από {b}'), {a: A.money(tot), b: A.money(lim)}),
              why: tr('Πέρασες και το αποθεματικό.'),
              fix: tr('Δες ποια κατηγορία φταίει.'),
              href: '#money'
            }
          : tot > plan
            ? {
                lvl: 'warn',
                k: 'total',
                what: fill(tr('Ξόδεψες {a} από {b}'), {a: A.money(tot), b: A.money(plan)}),
                why: tr('Τρως το αποθεματικό.'),
                fix: tr('Δες ποια κατηγορία φταίει.'),
                href: '#money'
              }
            : {lvl: 'ok', k: 'total'}
      );
      B.cats.forEach(q => {
        const n = sum(E.filter(e => e.cat === q.id));
        if (+q.plan)
          out.push(
            n > q.plan
              ? {
                  lvl: 'warn',
                  k: 'cat' + q.id,
                  what: `${plain(q.name)}: ${A.money(n)} / ${A.money(q.plan)}`,
                  why: tr('Η κατηγορία πέρασε το σχέδιο.'),
                  href: '#money'
                }
              : {lvl: 'ok', k: 'cat' + q.id}
          );
      });
      // what the days themselves plan
      const planned = (id, re, n, what) => {
        const q = B.cats.find(x => x.id === id) || B.cats.find(x => re.test(x.name));
        if (q && +q.plan && n)
          out.push(
            n > +q.plan * 1.02
              ? {
                  lvl: 'warn',
                  k: 'plan' + id,
                  what: `${what}: ${A.money(n)} / ${A.money(q.plan)}`,
                  why: tr('Οι μέρες μαζί ζητούν περισσότερα από την κατηγορία.'),
                  href: '#edit'
                }
              : {lvl: 'ok', k: 'plan' + id}
          );
      };
      planned(
        'food',
        /φαγ|food/i,
        c.T.days.reduce((a, d) => a + (+d.foodBudget || 0), 0),
        tr('Φαγητό στο πλάνο')
      );
      planned(
        'stay',
        /διαμ|stay/i,
        c.T.days.reduce((a, d) => a + (+d.checkin || 0), 0),
        tr('Πληρωμές στο check-in')
      );
      // a day over the limit (only the everyday categories)
      const daily = B.cats.filter(q => !/^(stay)$/.test(q.id)),
        lim1 = c.cfg.day || Math.ceil(daily.reduce((a, q) => a + (+q.plan || 0), 0) / Math.max(1, c.T.days.length)) * 2;
      c.T.days.forEach((d, di) => {
        const n = sum(E.filter(e => e.date === d.date && !e.fix && !e.once && daily.some(q => q.id === e.cat)));
        if (n)
          out.push(
            n > lim1
              ? {
                  lvl: 'warn',
                  k: 'day' + d.date,
                  di,
                  what: fill(tr('{a} σε μία μέρα, όριο {b}'), {a: A.money(n), b: A.money(lim1)}),
                  why: tr('Χωρίς τη διαμονή.'),
                  href: '#money'
                }
              : {lvl: 'ok', k: 'day' + d.date, di}
          );
      });
      return out;
    }
    function sleep(c) {
      const out = [];
      for (let i = 0; i < c.days.length - 1; i++) {
        const a = c.days[i],
          b = c.days[i + 1],
          k = a.d.date;
        if (away(a)) continue;
        if (a.sleep == null || b.wake == null) {
          out.push({
            lvl: 'skip',
            k,
            di: i,
            what: tr('Ύπνος'),
            why: tr('Λείπει η ώρα ύπνου ή το ξύπνημα της επόμενης.')
          });
          continue;
        }
        const n = (b.wake + 1440 - a.sleep) / 60;
        out.push(
          n < c.cfg.sleep
            ? {
                lvl: 'warn',
                k,
                di: i,
                what: trn(Math.round(n * 10) / 10, tr('Κοιμάσαι {a}, ξυπνάς {b}: {n} ώρα ύπνος'), tr('Κοιμάσαι {a}, ξυπνάς {b}: {n} ώρες ύπνος'), {
                  a: hm(a.sleep),
                  b: hm(b.wake)
                }),
                why: tr('Η επόμενη μέρα θα βγει δύσκολα.'),
                fix: tr('Βγάλε κάτι από το βράδυ.')
              }
            : {lvl: 'ok', k, di: i}
        );
      }
      return out;
    }
    function tired(c) {
      const out = [];
      let run = [];
      const end = () => {
        if (run.length > c.cfg.row)
          out.push({
            lvl: 'warn',
            k: run[0].d.date,
            di: run[0].di,
            what: fill(tr('{n} βαριές μέρες στη σειρά ({a} ως {b})'), {
              n: run.length,
              a: A.dm(run[0].d.date),
              b: A.dm(run[run.length - 1].d.date)
            }),
            why: fill(tr('Κάθε μία έχει πάνω από {n} ώρες όρθιος.'), {n: c.cfg.heavy}),
            fix: tr('Βάλε ένα ήσυχο απόγευμα στη μέση.')
          });
        run = [];
      };
      c.days.forEach(D => {
        if (D.wake != null && D.sleep != null && (D.sleep - D.wake) / 60 > c.cfg.heavy) run.push(D);
        else end();
      });
      end();
      return out.length ? out : c.days.length ? [{lvl: 'ok', k: 'all'}] : [];
    }
    const OPEN = /δεν έχει κλειστεί|να γίνει|εκκρεμ|not booked|pending|to do\b|sin reservar|nicht gebucht|non prenotato/i;
    // [the text without «not booked yet», whether it said that]
    const shut = s => {
      s = plain(s);
      if (!OPEN.test(s)) return [s, false];
      return [s.split(/\s*[·,;]\s*/).filter(x => x && !OPEN.test(x) && !/^(πρόταση|suggestion|sugerencia|vorschlag|suggerimento)$/i.test(x)).join(' · '), true];
    };
    const NEAR = 14; // days before, when «to be booked» becomes serious
    function complete(c) {
      const out = [];
      c.T.stays.forEach((s, i) => {
        const di = Math.max(
            0,
            c.T.days.findIndex(d => d.stay === i)
          ),
          k = plain(s.name) || String(i),
          no = [
            !plain(s.addr) && tr('διεύθυνση'),
            !/\d{5}/.test(plain(s.phone).replace(/\D/g, '')) && tr('τηλέφωνο')
          ].filter(Boolean);
        if (s.dep && !s.dep.paid && window.TCBookStay)
          out.push({
            lvl: s.dep.by && A.dayDiff(A.today(), s.dep.by) <= 7 ? 'bad' : 'warn',
            k: k + '|dep' + s.dep.by,
            di,
            what: k,
            why: TCBookStay.line(s),
            at: i,
            dep: true
          });
        if (OPEN.test(plain(s.code) + ' ' + plain(s.checkin))) {
          const n = c.T.days.filter(d => d.stay === i).length;
          out.push({
            lvl: A.dayDiff(A.today(), c.T.days[di].date) <= NEAR ? 'bad' : 'todo',
            book: 'stay',
            at: i,
            k: k + '|open',
            di,
            what: `${k}${s.city && !k.includes(plain(s.city)) ? ', ' + plain(s.city) : ''}`,
            why: n ? trn(n, tr('{n} νύχτα'), tr('{n} νύχτες')) : ''
          });
          return; // (its address and phone come with the booking)
        }
        if (!plain(s.code))
          out.push({
            lvl: 'warn',
            k: k + '|code',
            di,
            what: `${k}: ${tr('λείπει ο κωδικός κράτησης')}`,
            why: tr('Τον ζητούν στο check-in.'),
            at: i,
            code: true
          });
        else out.push({lvl: 'ok', k: k + '|code', di});
        if (no.length)
          out.push({
            lvl: 'warn',
            k: k + '|data',
            di,
            what: `${k}: ${tr('λείπει')} ${no.join(', ')}`,
            why: tr('Το χρειάζεσαι αν αργήσεις ή χαθείς.'),
            at: i
          });
        else out.push({lvl: 'ok', k: k + '|data', di});
      });
      c.T.tickets.forEach((t, i) => {
        const k = plain(t.title) || String(i);
        out.push(
          plain(t.code)
            ? {lvl: 'ok', k: k + '|t'}
            : {
                lvl: 'warn',
                k: k + '|t',
                what: `${k}: ${tr('κράτηση χωρίς κωδικό')}`,
                why: plain(t.when),
                fix: tr('Γράψε τον κωδικό.'),
                href: '#edit'
              }
        );
      });
      return out;
    }
    function flights(c) {
      const out = [];
      c.days.forEach(D =>
        D.rows
          .filter(x => x.r.mode === 'flight' && !x.got)
          .forEach(f => {
            const k = `${D.d.date}|${f.ri}`,
              p = D.rows.filter(x => x.ri < f.ri && x.m != null).pop();
            if (f.m == null || !p) {
              out.push({
                lvl: 'skip',
                k,
                di: D.di,
                ri: f.ri,
                what: name(f.r),
                why: f.m == null ? tr('Λείπει η ώρα αναχώρησης.') : tr('Λείπει η ώρα που φτάνεις στο αεροδρόμιο.')
              });
              return;
            }
            const n = f.m - (p.move && p.end != null ? p.end : p.m);
            out.push(
              n < c.cfg.air
                ? {
                    lvl: 'bad',
                    k,
                    di: D.di,
                    ri: f.ri,
                    what: fill(tr('Στο αεροδρόμιο {n}′ πριν την πτήση των {t}'), {n, t: hm(f.m)}),
                    why: tr('Θέλει χρόνο για βαλίτσα και έλεγχο.'),
                    fix: fill(tr('Υπολόγισε τουλάχιστον {n}′.'), {n: c.cfg.air})
                  }
                : {lvl: 'ok', k, di: D.di}
            );
          })
      );
      return out;
    }
    const RULES = {
      connections,
      overlaps,
      waking,
      nights,
      checkin,
      town,
      pass,
      seats,
      budget,
      sleep,
      tired,
      complete,
      flights,
      hours: c => window.TCHours?.check?.(c) || []
    };
    const NAMES = () => ({
      connections: tr('Ανταποκρίσεις'),
      overlaps: tr('Χρόνος'),
      waking: tr('Ξύπνημα'),
      nights: tr('Διαμονή'),
      checkin: 'Check-in',
      town: tr('Πόλη'),
      pass: tr('Πάσο'),
      seats: tr('Κρατήσεις'),
      budget: 'Budget',
      sleep: tr('Ύπνος'),
      tired: tr('Κούραση'),
      complete: tr('Στοιχεία'),
      flights: tr('Πτήσεις'),
      hours: tr('Ωράρια')
    });
    const RANK = {bad: 0, todo: 1, warn: 2, skip: 3, info: 4, ok: 5};
    function run(trip = A.T, exp = trip === A.T ? A.exp : []) {
      const c = {...read(trip), E: exp},
        items = [];
      Object.entries(RULES).forEach(([id, f]) => {
        try {
          f(c).forEach(x => items.push({...x, rule: id, id: id + '|' + x.k, sig: [x.lvl, x.what, x.why].join('|')}));
        } catch (e) {
          console.error('check ' + id, e);
          items.push({lvl: 'skip', rule: id, id, k: id, what: NAMES()[id], why: tr('Ο κανόνας απέτυχε.'), sig: 'err'});
        }
      });
      // one «cannot tell» for a row is enough
      const seen = new Set(),
        one = x =>
          x.lvl !== 'skip' ||
          x.ri == null ||
          !['connections', 'overlaps'].includes(x.rule) ||
          (!seen.has(x.di + '.' + x.ri) && seen.add(x.di + '.' + x.ri));
      return items.filter(one).sort((a, b) => RANK[a.lvl] - RANK[b.lvl] || (a.di ?? -1) - (b.di ?? -1));
    }
    // a day that is over is not corrected any more (a stay counts until its last night)
    function past(x) {
      const d = x.di != null && A.T.days[x.di];
      if (!d || x.lvl === 'ok') return false;
      const last = x.rule === 'complete' && d.stay != null ? A.T.days.findLast(q => q.stay === d.stay) : d;
      return last.date < A.today();
    }
    const hidden = () => A.S.get('tc.checkhide.' + A.curId, {});
    function state() {
      if (memo && memo.T === A.T) return memo;
      const L = A.over() ? [] : run().filter(x => !past(x)),
        H = hidden(),
        off = x => x.lvl !== 'ok' && H[x.id] === x.sig,
        on = L.filter(x => !off(x)),
        n = l => on.filter(x => x.lvl === l).length;
      A.S.set('tc.checkts.' + A.curId, TCClock.real());
      return (memo = {
        T: A.T,
        L: on,
        hid: L.filter(off),
        bad: on.filter(x => x.lvl === 'bad' && !x.book).length,
        book: on.filter(x => x.book),
        warn: n('warn'),
        ok: n('ok'),
        skip: n('skip'),
        info: n('info')
      });
    }
    const item = (x, hid) =>
      `<li class="${x.lvl}"><small>${NAMES()[x.rule]}${x.di != null ? ` · ${A.wd(A.T.days[x.di].date)} ${A.dm(A.T.days[x.di].date)}` : ''}</small><b>${A.odText(plain(x.what))}</b>${x.why ? `<p>${x.lvl === 'skip' ? tr('Δεν μπορώ να το ελέγξω.') + ' ' : ''}${A.esc(plain(x.why))}</p>` : ''}${x.fix ? `<p class="fix">${A.esc(x.fix)}</p>` : ''}<div class="btns">${hid ? '' : x.dep ? `<button type="button" class="btn small pri" data-bspaid="${x.at}">${tr('Την πλήρωσα')}</button>` : x.book === 'seat' ? `<button type="button" class="btn small pri" data-ckseat="${A.esc(x.k)}">${tr('Κλείσε θέση')}</button>` : x.book || x.code ? `<button type="button" class="btn small pri" data-ckbook="${x.at}">${x.book ? tr('Το έκλεισα') : tr('Γράψε τον κωδικό')}</button>` : x.at != null ? `<button type="button" class="btn small pri" data-ckat="${x.at}">${tr('Συμπλήρωσέ το')}</button>` : x.href ? `<a class="btn small" href="${x.href}">${tr('Πήγαινέ με εκεί')}</a>` : x.di != null ? `<button type="button" class="btn small" data-ckgo="${x.di}:${x.ri ?? ''}">${tr('Πήγαινέ με εκεί')}</button>` : ''}<button type="button" class="btn small" data-ckhide="${A.esc(x.id)}">${hid ? tr('Δείξ’ το ξανά') : tr('Το ξέρω, κρύψ’ το')}</button></div></li>`;
    function render() {
      const el = A.$('#checkbody');
      if (!el || !A.T) return;
      if (A.over()) {
        el.innerHTML = `<p class="pad">${tr('Το ταξίδι τελείωσε. Δεν υπάρχει κάτι να ελέγξεις.')}</p>`;
        return;
      }
      const R = state(),
        sec = (l, h) => {
          const L = l === 'book' ? R.book : R.L.filter(x => x.lvl === l && !x.book);
          return L.length
            ? `<div class="sec"><h3>${h}</h3><ul class="fnd">${L.map(x => item(x)).join('')}</ul></div>`
            : '';
        },
        c = cfg(),
        lim = (k, l, u) =>
          `<label class="fl"><span>${l}</span><input type="text" inputmode="numeric" data-cklim="${k}" value="${c[k] || ''}" placeholder="${u}"></label>`;
      el.innerHTML = `<div class="ckt"><b class="${R.bad ? 'bad' : ''}">${R.bad} ${trn(R.bad, tr('σοβαρό'), tr('σοβαρά'))}</b>${R.book.length ? `<b class="${R.book.some(x => x.lvl === 'bad') ? 'bad' : ''}">${R.book.length} ${tr('να κλειστούν')}</b>` : ''}<b>${R.warn} ${tr('προσοχή')}</b><b class="okt">${A.mark()}${R.ok} ${tr('σωστά')}</b></div>
      <p class="pad muted">${tr('Τελευταίος έλεγχος')}: ${new Date(A.S.get('tc.checkts.' + A.curId, TCClock.real())).toLocaleString(I18N.loc, {day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})}. ${tr('Ξανατρέχει μόνος του όταν αλλάζει το πλάνο.')}</p>
      ${sec('bad', tr('Σοβαρά'))}${sec('book', `${tr('Να κλειστούν')} (${R.book.length})`)}${sec('warn', tr('Προσοχή'))}
      ${!R.bad && !R.warn && !R.book.length ? `<p class="pad">${tr('Δεν βρέθηκε κάτι που να θέλει αλλαγή.')}</p>` : ''}
      ${
        R.skip
          ? `<details class="sec"><summary>${tr('Δεν μπόρεσα να ελέγξω')} (${R.skip})</summary><ul class="fnd">${R.L.filter(
              x => x.lvl === 'skip'
            )
              .map(x => item(x))
              .join('')}</ul></details>`
          : ''
      }
      ${
        R.info
          ? `<details class="sec"><summary>${tr('Καλό να ξέρεις')} (${R.info})</summary><ul class="fnd">${R.L.filter(
              x => x.lvl === 'info'
            )
              .map(x => item(x))
              .join('')}</ul></details>`
          : ''
      }
      ${R.hid.length ? `<details class="sec" ${showHid ? 'open' : ''}><summary>${tr('Κρυμμένα')} (${R.hid.length})</summary><ul class="fnd">${R.hid.map(x => item(x, true)).join('')}</ul></details>` : ''}
      <details class="sec"><summary>${tr('Όρια του ελέγχου')}</summary><div class="g2">${lim('bad', tr('Ανταπόκριση, σοβαρό κάτω από (λεπτά)'), 10)}${lim('warn', tr('Ανταπόκριση, προσοχή κάτω από (λεπτά)'), 20)}${lim('extra', tr('Επιπλέον για τρένο με κράτηση (λεπτά)'), 10)}${lim('sleep', tr('Ύπνος τουλάχιστον (ώρες)'), 6)}${lim('air', tr('Στο αεροδρόμιο πριν την πτήση (λεπτά)'), 90)}${lim('day', tr('Έξοδα μιας μέρας το πολύ'), tr('αυτόματα'))}</div></details>`;
    }
    // «I booked it»: the code goes where the check-in looks for it, and «not booked» leaves the stay
    async function booked(i) {
      const s = A.T.stays[i],
        id = A.curId;
      if (!s) return;
      const code = await A.askText(tr('Κωδικός κράτησης'), 'text', {text: plain(s.name), yes: tr('Αποθήκευση'), attr: 'autocapitalize="characters" maxlength="60"'});
      if (code == null || A.curId !== id || A.T.stays[i] !== s) return;
      const u = A.undoable(() => {
        s.checkin = shut(s.checkin)[1] ? shut(s.checkin)[0] : s.checkin;
        s.code = code.trim() || (OPEN.test(plain(s.code)) ? '' : s.code);
      });
      if (!u) return;
      again();
      A.done(tr('Αποθηκεύτηκε'), {label: tr('Αναίρεση'), run: async () => (await A.undo(u)) && again()});
    }
    // the day that has something serious says so
    function mark() {
      if (!A.T) return;
      const bad = new Set(
        state()
          .L.filter(x => x.lvl === 'bad' && x.di != null)
          .map(x => x.di)
      );
      A.$$('#strip [data-d]').forEach(b => b.classList.toggle('chkbad', bad.has(+b.dataset.d - 1)));
    }
    // the hours were read after the check had run
    function again() {
      memo = null;
      if (!A?.T) return;
      if (A.view === 'check') render();
      mark();
    }
    window.TCCheck = {read: T => read(T || A.T), run: (T, E) => run(T, E), state: () => state(), again, shut};
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          const k = e.target.dataset?.cklim;
          if (!k) return;
          const n = TCNum(e.target.value),
            c = A.S.get('tc.checkcfg', {});
          if (n > 0) c[k] = n;
          else delete c[k];
          A.S.set('tc.checkcfg', c);
          memo = null;
          render();
          mark();
        });
      },
      views: {
        check() {
          memo = null;
          render();
          if (!window.opening_hours) window.TCHours?.load().then(again);
        }
      },
      all() {
        memo = null;
      },
      saved() {
        memo = null;
        if (A.view === 'check') render();
      },
      money() {
        memo = null;
      },
      todayTop(d) {
        const n = state().L.filter(x => x.lvl === 'bad' && x.di != null && A.T.days[x.di] === d);
        setTimeout(mark, 0);
        return n.length
          ? `<a class="chkline" href="#check"><b>${n[0].book ? tr('Να κλειστεί') + ': ' : ''}${A.esc(plain(n[0].what))}</b><span>${n.length > 1 ? `+${n.length - 1} · ` : ''}${tr('Τι μπορεί να πάει στραβά')} ›</span></a>`
          : '';
      },
      click(t, ds) {
        if (ds.ckseat) {
          window.TCSeats.show(ds.ckseat);
          return true;
        }
        if (ds.ckat) {
          A.editAt('stays', +ds.ckat);
          return true;
        }
        if (ds.ckbook) {
          booked(+ds.ckbook);
          return true;
        }
        if (ds.ckhide) {
          const H = hidden(),
            x = [...state().L, ...state().hid].find(q => q.id === ds.ckhide);
          if (H[ds.ckhide] && H[ds.ckhide] === x?.sig) delete H[ds.ckhide];
          else if (x) H[ds.ckhide] = x.sig;
          showHid = !!t.closest('details');
          A.S.set('tc.checkhide.' + A.curId, H);
          memo = null;
          render();
          return true;
        }
        if (ds.ckgo) {
          const [di, ri] = ds.ckgo.split(':');
          A.sel = +di + 1;
          A.renderToday();
          location.hash = '#today';
          setTimeout(() => {
            const li = ri !== '' && A.$$('#today .rows > li')[+ri];
            if (!li) return;
            li.hidden = false;
            window.TCFold?.rows(li);
            li.classList.add('open', 'found');
            li.scrollIntoView({block: 'center'});
            setTimeout(() => li.classList.remove('found'), 2500);
          }, 350);
          return true;
        }
        return false;
      },
      removed(id) {
        ['checkhide', 'checkts'].forEach(k => A.S.del(`tc.${k}.${id}`));
      },
      _test: {run, rules: RULES, read, length, dates, state, checkRules: true}
    };
  })()
);

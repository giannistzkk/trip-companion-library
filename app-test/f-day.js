/* Trip Companion — every day of a new trip before it is saved (#days, window.TCDay): hours, stops, walking, cost and a small sketch, and
   the changes one makes with a tap: another sight, calmer, fuller, lock, drag, delete, a stop of one's own.
   A day = rows. Trains, bookings and what has its own hour are walls; stops and lunch are laid out again between the walls after every
   change (lay()). Nothing overlaps: a change that does not fit is refused with a word, never squeezed in.
   The draft {T, pools, no, first, un, re} lives in tc.wizday, so closing the app loses nothing; the trip is written only by «Save».
   Undo keeps whole days, so it always comes back exactly to what was there. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      D = null, // the draft
      sel = 0,
      alt = null, // {ri, L} alternatives on show
      busy = '',
      said = '',
      done = null; // what to do after saving
    const KEY = 'tc.wizday',
      DAWN = 9 * 60 + 30,
      DUSK = 21 * 60,
      c5 = m => Math.ceil(m / 5) * 5;
    const cp = x => JSON.parse(JSON.stringify(x));
    const has = p => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const hm = m => `${A.pad(Math.floor(m / 60) % 24)}:${A.pad(m % 60)}`;
    const fold = s =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    const fill = (s, o) => Object.entries(o).reduce((t, [k, v]) => t.split(`{${k}}`).join(v), s);
    const store = () => A.S.set(KEY, D);

    // ---------- a day as walls and stops
    const isStop = r => !!r._s || r._k === 'lunch' || r._k === 'rest';
    const range = r => {
      const z = [...plain(r.t).matchAll(/(\d{1,2}):(\d{2})/g)].map(m => +m[1] * 60 + +m[2]);
      return [z[0] ?? null, z[1] ?? null];
    };
    // rows of a trip that was not made by f-fill.js (AI) get the same marks: a sight has a place, an hour and is not a journey
    function mark(d) {
      d.rows.forEach((r, i) => {
        if (isStop(r)) return;
        const [a, b] = range(r);
        if (a == null || r.move || !has(r.to) || /check|σακίδιο|ξενοδοχ|hostel|hotel|luggage/i.test(plain(r.what)))
          return;
        const nx = d.rows
          .slice(i + 1)
          .map(x => range(x)[0])
          .find(x => x != null && x > a);
        const min = Math.max(15, b != null && b > a ? b - a : nx ? Math.min(90, nx - a - 10) : 60);
        Object.assign(r, {
          _m: a,
          _min: min,
          _at: has(r.from) ? {name: r.from.name, lat: r.from.lat, lon: r.from.lon} : null,
          _s: {
            name: r.to.name,
            lat: r.to.lat,
            lon: r.to.lon,
            title: '',
            desc: '',
            text: plain(r.how),
            rank: 20 + i,
            k: {i: -1, min, inside: false, late: true, name: '', note: ''}
          }
        });
      });
      return d;
    }
    const wall = r => !isStop(r) || r._lock || r._eve != null;
    // how long a wall takes
    function len(r) {
      if (isStop(r)) return r._min;
      const [a, b] = range(r);
      if (a == null) return 0;
      if (r.move) {
        const z = [...plain(r.what).matchAll(/(\d{1,2}):(\d{2})/g)].map(m => +m[1] * 60 + +m[2]).at(-1);
        return z == null ? (/train|flight|ferry/.test(r.mode) ? 240 : 45) : (z - a + 1440) % 1440;
      }
      return b != null && b > a ? b - a : 25;
    }
    const cityOf = i => {
      let k = 0;
      for (const c of D.pools) {
        if (i < k + c.n) return c;
        k += c.n;
      }
      return D.pools[D.pools.length - 1];
    };
    // (on the day one leaves, the morning belongs to the city of the night before)
    const cityAt = (i, ri) => {
      const d = D.T.days[i],
        mv = d.rows.findIndex(r => r.move && /train|flight|ferry|bus|car/.test(r.mode) && !r._s);
      return i && mv >= 0 && ri < mv ? cityOf(i - 1) : cityOf(i);
    };
    const bed = d => {
      const s = d.stay != null && D.T.stays[d.stay];
      return has(s) ? {name: s.name, lat: s.lat, lon: s.lon} : null;
    };
    // the hours of a day again. Returns the new rows, or null when something does not fit between its walls
    function lay(i, rows, gap) {
      const d = D.T.days[i],
        out = [];
      let at = bed(i && rows.findIndex(r => r.move && !r._s) >= 0 ? D.T.days[i - 1] : d) || null,
        t = null;
      gap ??= d._gap ?? 10;
      for (let j = 0; j < rows.length; j++) {
        const r = rows[j];
        if (wall(r)) {
          const m = isStop(r) ? r._m : range(r)[0];
          if (m != null) {
            // a locked stop keeps its hour: one has to be able to reach it
            const go = r._s ? TCFill.visit(r._s, m, at, cityAt(i, j), r._min)._go : 0;
            if (t != null && t - gap + go > m && out.some(isStop)) return null;
            t = m + len(r) + (isStop(r) ? gap : 0);
          }
          if (r._s) {
            const x = TCFill.visit(r._s, r._m, at, cityAt(i, j), r._min);
            out.push({...x, ...(r._lock ? {_lock: 1} : {}), ...(r._eve != null ? {_eve: r._eve, how: r.how} : {})});
            if (has(r._s)) at = r._s;
          } else {
            out.push(r);
            if (has(r.to)) at = r.to;
          }
          continue;
        }
        t ??= Math.max(DAWN, 0);
        if (r._k) {
          const m = r._k === 'lunch' ? Math.max(t, 12 * 60) : t;
          out.push(
            r._k === 'lunch'
              ? {...TCFill.lunchRow(c5(m), at)}
              : {...r, t: `${hm(c5(m))}–${hm(c5(m) + r._min)}`, _m: c5(m)}
          );
          t = c5(m) + r._min;
        } else {
          const c = cityAt(i, j),
            go = TCFill.visit(r._s, t, at, c, r._min)._go;
          t = c5(t + go);
          out.push({...TCFill.visit(r._s, t, at, c, r._min)});
          t += r._min + gap;
          if (has(r._s)) at = r._s;
        }
        if (t - gap > 24 * 60) return null;
      }
      // the last stops end before the next wall
      let next = null;
      for (let j = out.length - 1; j >= 0; j--) {
        const r = out[j],
          m = isStop(r) ? r._m : range(r)[0];
        if (m == null) continue;
        if (!wall(r) && m + r._min > (next ?? DUSK)) return null;
        next = m;
      }
      return out;
    }

    // ---------- what a day is worth, to say what changed
    function sum(i, rows = D.T.days[i].rows) {
      const S = rows.filter(r => r._s);
      let walk = 0,
        ride = 0,
        busyM = 0;
      rows.forEach(r => {
        if (r._s) {
          const g = r._go || 0;
          r.mode === 'bus' ? (ride += g) : (walk += g);
          busyM += g + r._min;
        } else if (isStop(r)) busyM += r._min;
        else if (range(r)[0] != null) busyM += len(r);
      });
      const M = rows.map(r => (isStop(r) ? r._m : range(r)[0])).filter(x => x != null),
        km = S.reduce(
          (s, r) => s + (r.mode === 'walk' && has(r._at) && has(r._s) ? TCFill.km(r._at, r._s) * 1.3 : 0),
          0
        );
      return {
        stops: S.length,
        walk,
        ride,
        km,
        free: M.length ? Math.max(0, Math.max(...M, 19 * 60) - Math.min(...M, DAWN) - busyM) : 0
      };
    }
    function diff(a, b) {
      const n = b.stops - a.stops,
        f = Math.round((b.free - a.free) / 5) * 5,
        w = Math.round((b.walk - a.walk) / 5) * 5,
        sg = x => (x > 0 ? '+' : '−') + Math.abs(x);
      return [
        n ? `${sg(n)} ${Math.abs(n) === 1 ? tr('στάση') : tr('στάσεις')}` : '',
        f ? `${sg(f)}′ ${tr('ελεύθερα')}` : '',
        w ? `${sg(w)}′ ${tr('περπάτημα')}` : ''
      ]
        .filter(Boolean)
        .join(', ');
    }

    // ---------- changes: each one is a new day, or a word why not
    const snap = i => cp({i, day: D.T.days[i], no: D.no});
    function put(i, rows, o = {}) {
      const before = sum(i),
        s = snap(i);
      D.un.push(s);
      if (D.un.length > 60) D.un.shift();
      D.re = [];
      D.T.days[i].rows = rows;
      Object.assign(D.T.days[i], o.day || {});
      if (o.no) D.no.push(...o.no);
      title(i);
      said = diff(before, sum(i)) || tr('Άλλαξε');
      alt = null;
      store();
      draw();
      return true;
    }
    const refuse = t => {
      A.toast(t);
      return false;
    };
    function title(i) {
      const d = D.T.days[i],
        c = cityOf(i);
      if (d.rows.some(r => r.move && !r._s) || !d._auto) return;
      const S = d.rows.filter(r => r._s && !(r._eve != null)).map(r => r._s.name);
      d.title = `${c.name}${S.length ? ': ' + S.slice(0, 2).join(', ') : ''}`;
    }
    // everywhere in the trip, and what was turned down
    const taken = () =>
      new Set([
        ...D.T.days.flatMap(d => d.rows.filter(r => r._s).flatMap(r => [fold(r._s.name), fold(r._s.title)])),
        ...D.no
      ]);
    const free = i => {
      const N = taken();
      return ri =>
        (cityAt(i, ri)?.pool || []).filter(s => has(s) && !N.has(fold(s.name)) && !(s.title && N.has(fold(s.title))));
    };
    // the hours of a place, when they are known
    const oh = s => D.oh?.[TCHours.keyOf(s)];
    const open = (s, i, m, min) => {
      const h = window.TCHours && oh(s);
      if (!h?.oh || !window.opening_hours) return {st: 'unknown'};
      return TCHours.read(h.oh, s, D.T.days[i].date, m, m + min, h.cc);
    };
    const shut = (rows, i) =>
      rows.some(r => r._s && !r._lock && ['closed', 'soon'].includes(open(r._s, i, r._m, r._min).st));
    async function hours(L) {
      if (!window.TCHours || navigator.onLine === false || TCClock.on) return;
      D.oh ||= {};
      const P = L.filter(s => has(s) && !(TCHours.keyOf(s) in D.oh)).slice(0, 12);
      if (!P.length) return;
      if (!(await Promise.race([TCHours.load(), new Promise(z => setTimeout(z, 5000))]))) return;
      const E = await Promise.race([
        TCHours.ask(P.map(s => ({...s, name: s.title || s.name}))),
        new Promise((_, no) => setTimeout(no, 9000, new Error('slow')))
      ]).catch(() => null);
      if (!E || !D) return;
      P.forEach(s => {
        const x = TCHours.match(s, E) || (s.title ? TCHours.match({...s, name: s.title}, E) : null);
        D.oh[TCHours.keyOf(s)] = x ? TCHours.pack(x, s) : null;
      });
      store();
    }
    async function pool(i, ri) {
      const c = cityAt(i, ri);
      if (c && !c.pool?.length && has(c) && navigator.onLine !== false) {
        c.pool = await TCFill.sights(c, 40, D.prefs).catch(() => []);
        store();
      }
      return c;
    }
    const replace = (rows, ri, s) => rows.map((r, j) => (j === ri ? {_s: s, _min: s.k.min, _m: r._m} : r));
    async function others(i, ri) {
      const r = D.T.days[i].rows[ri],
        near = has(r._s) ? r._s : r._at;
      busy = 'alt';
      draw();
      const c = await pool(i, ri);
      if (!D) return;
      const pick = () =>
        free(i)(ri)
          .filter(s => s.k.i !== 10 || r._eve != null)
          .map(s => ({s, km: has(near) ? TCFill.km(near, s) : 0}))
          .filter(x => x.km < 1.4)
          .sort((a, b) => a.km * 6 + (a.s.rank ?? 30) * 0.35 - (b.km * 6 + (b.s.rank ?? 30) * 0.35))
          .map(x => ({...x, rows: r._eve != null || r._lock ? null : lay(i, replace(D.T.days[i].rows, ri, x.s))}))
          .filter(x => x.rows)
          .slice(0, 8);
      let L = pick();
      await hours(L.map(x => x.s));
      if (!D) return;
      L = L.filter(x => !shut([x.rows[ri]], i)).slice(0, 3);
      if (L.length && I18N.ui) await TCFill.words(L.map(x => x.s)).catch(() => {});
      busy = '';
      alt = {ri, L: L.map(x => x.s), why: L.map(x => reason(x, c, i, ri))};
      draw();
    }
    function reason(x, c, i) {
      const [id, v] = window.TCLikes?.best(x.s, D.prefs) || ['', 0],
        h = open(x.s, i, x.rows.find(r => r._s?.name === x.s.name)._m, x.s.k.min);
      return [
        v > 0 ? TCLikes.WHY()[id] : (x.s.rank ?? 99) < 8 ? tr('Από τα πιο γνωστά της πόλης') : x.s.k.name,
        fill(tr('{n} μ. από εκεί'), {n: Math.max(50, Math.round((x.km * 1300) / 50) * 50)}),
        h.st === 'open' ? tr('ανοιχτό εκείνη την ώρα') : tr('ωράριο άγνωστο')
      ].join(' · ');
    }
    function swap(i, ri, s) {
      const d = D.T.days[i],
        old = d.rows[ri]._s,
        rows = lay(i, replace(d.rows, ri, s));
      return rows ? put(i, rows, {no: [fold(old.name)]}) : refuse(tr('Δεν χωράει σε αυτή την ώρα.'));
    }
    // how much a stop matters: asked for by name, then what is liked, then how well known
    const worth = s =>
      (s.mine ? 1000 : 0) + (window.TCLikes?.WEIGHTS.match[TCLikes.best(s, D.prefs)[1]] || 0) - (s.rank ?? 30);
    function calmer(i) {
      const d = D.T.days[i],
        S = d.rows.filter(r => r._s && !r._lock && r._eve == null),
        gap = Math.min(30, (d._gap ?? 10) + 10),
        rest = d.rows.some(r => r._k === 'rest');
      const all = d.rows.filter(r => r._s && r._eve == null).length;
      const go = (rows, g) => lay(i, rows, g);
      let rows = d.rows,
        did = false;
      if (all > 1 && S.length) {
        const w = S.reduce((a, b) => (worth(b._s) < worth(a._s) ? b : a));
        rows = rows.filter(r => r !== w);
        did = true;
      }
      if (!rest) {
        // a break after the middle stop
        const X = rows.map((r, j) => (r._s && r._eve == null ? j : -1)).filter(j => j >= 0),
          at = X[Math.floor(X.length / 2)];
        if (at != null) {
          const R = {t: '', what: tr('Διάλειμμα'), how: tr('Καφές ή παγκάκι, χωρίς πρόγραμμα.'), _k: 'rest', _min: 30},
            wide = [...rows.slice(0, at + 1), R, ...rows.slice(at + 1)];
          if (go(wide, d._gap ?? 10)) {
            rows = wide;
            did = true;
          }
        }
      }
      const g = [gap, d._gap ?? 10].find(x => go(rows, x));
      if (g == null || (!did && g === (d._gap ?? 10))) return refuse(tr('Η μέρα είναι ήδη όσο χαλαρή γίνεται.'));
      return put(i, go(rows, g), {day: {_gap: g}});
    }
    // the best place for one more stop: every spot of the day, the one with the least walking
    function insert(i, s, gap) {
      const R = D.T.days[i].rows;
      let best = null;
      for (let j = 0; j <= R.length; j++) {
        if (cityAt(i, j) !== cityAt(i, 0) && s._c && cityAt(i, j)?.name !== s._c) continue;
        const rows = lay(i, [...R.slice(0, j), {_s: s, _min: s.k.min}, ...R.slice(j)], gap);
        if (!rows || shut([rows[j]], i)) continue;
        const x = sum(i, rows),
          cost = x.walk + x.ride * 1.5;
        if (!best || cost < best.cost) best = {rows, cost};
      }
      return best?.rows || null;
    }
    async function fuller(i) {
      busy = 'full';
      draw();
      const mid = D.T.days[i].rows.findIndex(r => r._s);
      const ri = mid < 0 ? D.T.days[i].rows.length : mid;
      await pool(i, ri);
      if (!D) return;
      const L = free(i)(ri)
        .filter(s => s.k.i !== 10)
        .sort((a, b) => worth(b) - worth(a))
        .slice(0, 12);
      await hours(L);
      busy = '';
      if (!D) return;
      if (!L.length) {
        draw();
        return refuse(
          navigator.onLine === false
            ? tr('Χωρίς internet δεν έχω άλλα αξιοθέατα για εδώ.')
            : tr('Δεν βρήκα άλλο αξιοθέατο εδώ γύρω.')
        );
      }
      const g = D.T.days[i]._gap ?? 10;
      for (const gap of [...new Set([g, Math.min(g, 10)])])
        for (const s of L) {
          const rows = insert(i, s, gap);
          if (rows) {
            await TCFill.words([s]).catch(() => {});
            return D && put(i, lay(i, rows, gap) || rows, {day: {_gap: gap}});
          }
        }
      draw();
      return refuse(tr('Δεν χωράει άλλο χωρίς να τρέχεις.'));
    }
    function lock(i, ri) {
      const rows = cp(D.T.days[i].rows),
        r = rows[ri];
      r._lock ? delete r._lock : (r._lock = 1);
      D.un.push(snap(i));
      D.re = [];
      D.T.days[i].rows = rows;
      said = r._lock ? tr('Κλειδώθηκε: δεν την πειράζει κανένα κουμπί') : tr('Ξεκλειδώθηκε');
      store();
      draw();
    }
    function drop(i, ri) {
      const d = D.T.days[i],
        r = d.rows[ri],
        rows = d.rows.filter((_, j) => j !== ri);
      return put(i, lay(i, rows) || rows, {no: r._s ? [fold(r._s.name)] : []});
    }
    // from → to: positions in the list of rows
    function move(i, a, b) {
      const rows = D.T.days[i].rows.slice(),
        [r] = rows.splice(a, 1);
      rows.splice(b, 0, r);
      const L = a !== b && lay(i, rows);
      if (a === b) return draw();
      if (!L || shut([L[b]], i)) {
        draw();
        return refuse(
          L ? tr('Εκείνη την ώρα είναι κλειστό.') : tr('Δεν χωράει εκεί: κάτι θα έπεφτε πάνω σε κάτι άλλο.')
        );
      }
      return put(i, L);
    }
    async function add(i) {
      const name = (await A.askText(tr('Ποια στάση να προσθέσω;')))?.trim();
      if (!name || !D) return;
      const c = cityOf(i);
      busy = 'add';
      draw();
      const f =
        navigator.onLine === false ? null : await TCFill.locate(name, {...c, pool: c.pool || []}).catch(() => null);
      busy = '';
      if (!D) return;
      const s = cp(
        f || {
          name,
          title: '',
          desc: '',
          lat: null,
          lon: null,
          text: '',
          rank: 0,
          k: {i: -1, min: 60, inside: false, late: true, name: '', note: ''}
        }
      );
      s.mine = true;
      s.name = name;
      if (taken().has(fold(name)) && !D.no.includes(fold(name))) return draw(), refuse(tr('Υπάρχει ήδη στο ταξίδι.'));
      const g = D.T.days[i]._gap ?? 10,
        rows = insert(i, s, g) || insert(i, s, 5);
      if (!rows) return draw(), refuse(tr('Δεν χωράει σήμερα. Βγάλε κάτι ή βάλ’ το άλλη μέρα.'));
      put(i, rows);
      if (!f) A.toast(tr('Δεν τη βρήκα στον χάρτη: μπήκε χωρίς απόσταση.'));
    }
    function back(from, to) {
      const s = D[from].pop();
      if (!s) return;
      D[to].push(snap(s.i));
      D.T.days[s.i] = s.day;
      D.no = s.no;
      sel = s.i;
      said = from === 'un' ? tr('Όπως ήταν πριν') : tr('Ξανά');
      alt = null;
      store();
      draw();
    }
    function reset(i) {
      if (JSON.stringify(D.T.days[i]) === JSON.stringify(D.first[i])) return;
      const before = sum(i);
      D.un.push(snap(i));
      D.re = [];
      D.T.days[i] = cp(D.first[i]);
      said = [tr('Αρχική πρόταση'), diff(before, sum(i))].filter(Boolean).join(': ');
      alt = null;
      store();
      draw();
    }
    // the trip without the marks of the editor: what is saved is what is on the screen
    function clean() {
      const T = cp(D.T);
      T.days.forEach(d => {
        Object.keys(d).forEach(k => k[0] === '_' && delete d[k]);
        d.rows.forEach(r => Object.keys(r).forEach(k => k[0] === '_' && delete r[k]));
        const m = d.rows.map(r => A.mins(r.t)).find(x => x != null);
        if (m != null && d.leave && A.mins(d.leave) > m) d.leave = hm(Math.max(0, m - 15));
        if (m != null && d.wake && A.mins(d.wake) > m - 45) d.wake = hm(Math.max(0, m - 60));
      });
      return A.norm(T);
    }

    // ---------- the screen
    // places in order on a plain sketch (no map tiles, so it is there without internet)
    function sketch(d) {
      const P = d.rows.filter(r => r._s && has(r._s)).map(r => r._s);
      const B = bed(d);
      if (P.length < 2) return '';
      const all = B ? [B, ...P] : P,
        k = Math.cos((all[0].lat * Math.PI) / 180),
        X = all.map(p => p.lon * k),
        Y = all.map(p => -p.lat),
        W = 340,
        H = 170,
        x0 = Math.min(...X),
        y0 = Math.min(...Y),
        z = Math.min((W - 48) / (Math.max(...X) - x0 || 1e-6), (H - 48) / (Math.max(...Y) - y0 || 1e-6)),
        ox = (W - (Math.max(...X) - x0) * z) / 2,
        oy = (H - (Math.max(...Y) - y0) * z) / 2,
        pt = p => [ox + (p.lon * k - x0) * z, oy + (-p.lat - y0) * z].map(n => +n.toFixed(1));
      const Q = P.map(pt);
      return `<svg class="dsk" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tr('Σχέδιο της διαδρομής')}"><path d="M${(B ? [pt(B), ...Q] : Q).map(p => p.join(' ')).join('L')}"/>${B ? `<rect x="${pt(B)[0] - 5}" y="${pt(B)[1] - 5}" width="10" height="10"/>` : ''}${Q.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="10"/><text x="${p[0]}" y="${p[1] + 4}">${i + 1}</text>`).join('')}</svg>`;
    }
    const ICON = {
      lock: '<svg viewBox="0 0 24 24"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>',
      open: '<svg viewBox="0 0 24 24"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.6-1.6"/></svg>',
      drag: '<svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14"/></svg>',
      del: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
    };
    const est = () => `<span class="est">${tr('εκτίμηση')}</span>`;
    function draw() {
      const el = A.$('#daysbody');
      if (!el || !D) return;
      sel = Math.max(0, Math.min(sel, D.T.days.length - 1));
      const d = D.T.days[sel],
        S = sum(sel),
        paid = d.rows.filter(r => r._s && window.TCLikes?.PAID.includes(r._s.k.i)).length;
      let no = 0;
      const row = (r, j) => {
        const st = r._s;
        if (!isStop(r))
          return `<li class="wall"><span class="t">${A.esc(plain(r.t))}</span><div>${A.rich(r.what)}${r.move && r._s == null && /~/.test(r.t) ? ' ' + est() : ''}</div></li>`;
        const o = st ? open(st, sel, r._m, r._min) : null;
        return `<li data-ri="${j}" class="${r._lock ? 'locked' : ''}"><span class="t">${hm(r._m)}<small>${r._min}′</small></span><div>
          ${st && r._go ? `<small class="go">${fill(r.mode === 'bus' ? tr('{n}′ με μέσα μεταφοράς') : tr('{n}′ με τα πόδια'), {n: r._go})}</small>` : ''}
          <b>${st ? `<i class="n">${++no}</i> ` : ''}${st ? A.esc(st.name) : A.rich(r.what)}</b>
          ${st ? `<p>${A.rich(r.how.replace(/^~\d+′[^.]*\.\s*/, ''))}</p>` : ''}
          ${o && ['closed', 'soon'].includes(o.st) ? `<p class="harm">${o.st === 'closed' ? tr('Κλειστό εκείνη την ώρα') : tr('Κλείνει σε λιγότερο από 45′')}</p>` : ''}
          <div class="dact">${st && !r._lock && r._eve == null ? `<button type="button" class="lnk" data-dyalt="${j}">${tr('Άλλο αξιοθέατο')}</button>` : ''}</div>
          ${alt?.ri === j ? alts() : ''}</div>
          <span class="dbt">${st && r._eve == null ? `<button type="button" data-dylock="${j}" aria-pressed="${!!r._lock}" aria-label="${r._lock ? tr('Ξεκλείδωσε') : tr('Κλείδωσε')}">${r._lock ? ICON.lock : ICON.open}</button>` : ''}${r._lock ? '' : `<button type="button" data-dydel="${j}" aria-label="${tr('Διαγραφή')}">${ICON.del}</button>`}${r._lock || r._eve != null ? '' : `<button type="button" class="hnd" data-dydrag="${j}" aria-label="${tr('Σύρε για αλλαγή σειράς')}">${ICON.drag}</button>`}</span></li>`;
      };
      const alts = () =>
        `<div class="alts">${alt.L.length ? alt.L.map((s, n) => `<button type="button" data-dypick="${n}"><b>${A.esc(s.name)}</b><small>${A.esc(alt.why[n])}</small></button>`).join('') : `<p>${navigator.onLine === false ? tr('Χωρίς internet δεν έχω άλλα αξιοθέατα για εδώ.') : tr('Δεν βρήκα κάτι κοντά που να χωράει εδώ.')}</p>`}</div>`;
      const food = d.foodBudget,
        few = (D.few || []).filter(f => f.city === cityOf(sel)?.name).map(f => TCLikes.NAMES()[f.id]);
      el.innerHTML = `<div class="dstrip" data-noswipe>${D.T.days.map((x, i) => `<button type="button" data-dyday="${i}" aria-pressed="${i === sel}"><b>${i + 1}</b><small>${A.dm(x.date)}</small></button>`).join('')}</div>
        <div class="pad dhead"><small>${A.wd(d.date)} ${A.dm(d.date)}</small><h3>${A.esc(d.title)}</h3>
        <div class="dsum"><span><b>${S.stops}</b> ${S.stops === 1 ? tr('στάση') : tr('στάσεις')}</span><span><b>${S.walk}′</b> ${tr('περπάτημα')}${S.km ? ` (~${S.km.toFixed(1).replace('.', I18N.ui === 'en' ? '.' : ',')} km)` : ''}</span><span><b>${Math.floor(S.free / 60)}:${A.pad(Math.round(S.free % 60))}</b> ${tr('ελεύθερα')}</span></div>
        <p class="muted">${est()} ${tr('Ώρες, αποστάσεις και διάρκειες είναι υπολογισμός.')} ${food ? fill(tr('Φαγητό: περίπου {n} από το budget σου.'), {n: A.money(food)}) : ''} ${paid ? fill(paid === 1 ? tr('{n} στάση συνήθως έχει εισιτήριο· την τιμή δεν την ξέρω.') : tr('{n} στάσεις συνήθως έχουν εισιτήριο· τις τιμές δεν τις ξέρω.'), {n: paid}) : ''}</p>
        ${few.length ? `<p class="muted">${fill(tr('Εδώ βρήκα λίγα για: {x}.'), {x: few.join(', ')})}</p>` : ''}
        ${sketch(d)}
        <div class="btns dybig"><button type="button" class="btn" data-act="dycalm">${tr('Πιο χαλαρά')}</button><button type="button" class="btn" data-act="dyfull" ${busy ? 'disabled' : ''}>${busy === 'full' ? tr('Ψάχνω…') : tr('Πιο γεμάτα')}</button><button type="button" class="btn" data-act="dyadd" ${busy ? 'disabled' : ''}>+ ${tr('Στάση')}</button></div>
        <p class="dsaid" role="status">${busy === 'alt' ? tr('Ψάχνω κοντά…') : A.esc(said)}</p></div>
        <ul class="dls">${d.rows.map(row).join('')}</ul>
        <div class="dfoot"><div class="dun"><button type="button" class="lnk" data-act="dyundo" ${D.un.length ? '' : 'disabled'}>${tr('Αναίρεση')}</button><button type="button" class="lnk" data-act="dyredo" ${D.re.length ? '' : 'disabled'}>${tr('Επανάληψη')}</button><button type="button" class="lnk" data-act="dyfirst">${tr('Αρχική πρόταση')}</button></div>
        <div class="wzf"><button type="button" class="btn" data-act="dyleave">${tr('Πίσω')}</button><button type="button" class="btn pri" data-act="dysave">${tr('Αποθήκευση')}</button></div></div>`;
      const on = A.$(`#daysbody [data-dyday="${sel}"]`);
      if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.clientWidth / 2 + 26;
    }
    // dragging by the handle: the row follows the finger, the others make room
    function grab(e) {
      const h = e.target.closest?.('[data-dydrag]');
      if (!h || !D) return;
      e.preventDefault();
      const li = h.closest('li'),
        L = [...li.parentNode.children],
        a = L.indexOf(li),
        R = L.map(x => x.getBoundingClientRect()),
        y0 = e.clientY;
      let b = a;
      li.classList.add('drag');
      const mv = v => {
        const dy = v.clientY - y0,
          mid = R[a].top + R[a].height / 2 + dy;
        li.style.transform = `translateY(${dy}px)`;
        b = L.reduce(
          (n, _, j) =>
            j < a && mid < R[j].top + R[j].height / 2
              ? Math.min(n, j)
              : j > a && mid > R[j].top + R[j].height / 2
                ? Math.max(n, j)
                : n,
          a
        );
        L.forEach((x, j) => {
          if (x !== li)
            x.style.transform =
              j > a && j <= b ? `translateY(${-R[a].height}px)` : j < a && j >= b ? `translateY(${R[a].height}px)` : '';
        });
      };
      const up = v => {
        removeEventListener('pointermove', mv);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        L.forEach(x => (x.style.transform = ''));
        li.classList.remove('drag');
        if (v.type === 'pointerup' && b !== a) move(sel, a, b);
      };
      addEventListener('pointermove', mv);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    }
    window.TCDay = {
      // r: what TCFill.make gave ({trip, pools, few}), or a trip of the AI with its cities
      start({trip, pools, few, prefs, note}) {
        trip.days.forEach(d => {
          mark(d);
          d._auto = !d.rows.some(r => r.move && !r._s);
        });
        D = cp({
          T: trip,
          pools: pools || [],
          few: few || [],
          prefs: prefs || null,
          no: [],
          un: [],
          re: [],
          oh: {},
          note: note || ''
        });
        D.first = cp(D.T.days);
        sel = 0;
        said = '';
        alt = null;
        store();
      },
      waiting: () => !!(D || A?.S.get(KEY, null)),
      drop() {
        D = null;
        A.S.del(KEY);
      },
      onsave: f => (done = f)
    };
    async function save() {
      const T = clean(),
        prefs = D.prefs;
      TCDay.drop();
      done?.(T, prefs);
    }
    return {
      init(api) {
        A = api;
        document.addEventListener('pointerdown', grab);
      },
      views: {
        days: Object.assign(
          () => {
            D = D || A.S.get(KEY, null);
            if (!D) {
              location.hash = '#wizard';
              return;
            }
            draw();
            // hours of what is on show, quietly
            const L = D.T.days.flatMap(d => d.rows.filter(r => r._s && r._s.k.i >= 0).map(r => r._s));
            hours(L).then(() => D && A.view === 'days' && !alt && !busy && draw());
          },
          {noTrip: true}
        )
      },
      click(t, ds) {
        if (!D || A.view !== 'days') return false;
        const a = ds.act;
        if (ds.dyday) {
          sel = +ds.dyday;
          alt = null;
          said = '';
          draw();
        } else if (ds.dyalt) alt?.ri === +ds.dyalt ? ((alt = null), draw()) : others(sel, +ds.dyalt);
        else if (ds.dypick) swap(sel, alt.ri, alt.L[+ds.dypick]);
        else if (ds.dylock) lock(sel, +ds.dylock);
        else if (ds.dydel) drop(sel, +ds.dydel);
        else if (a === 'dycalm') calmer(sel);
        else if (a === 'dyfull') fuller(sel);
        else if (a === 'dyadd') add(sel);
        else if (a === 'dyundo') back('un', 're');
        else if (a === 'dyredo') back('re', 'un');
        else if (a === 'dyfirst') reset(sel);
        else if (a === 'dysave') save();
        else if (a === 'dyleave') {
          A.sure(tr('Να γυρίσω στα βήματα; Οι αλλαγές στις μέρες θα χαθούν.'), tr('Γύρνα'))?.then?.(ok => {
            if (!ok) return;
            TCDay.drop();
            location.hash = '#wizard';
          });
        } else return false;
        return true;
      },
      _test: {
        lay,
        sum,
        diff,
        calmer,
        fuller,
        swap,
        move,
        drop,
        lock,
        others,
        clean,
        undo: () => back('un', 're'),
        redo: () => back('re', 'un'),
        reset,
        day: () => D,
        alt: () => alt,
        go: i => (sel = i)
      }
    };
  })()
);

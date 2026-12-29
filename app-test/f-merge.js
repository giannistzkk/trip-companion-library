/* Dromolo — two copies of one trip become one (window.TCMerge). Used by the group (f-group.js) and by two tabs of the web app (app.js).
   Imports do not come here: they use merge() of app.js, where the day that is given replaces the one that was there.
   · A trip is a set of things (rows, meals, days, stays, tickets, list items …) and of fields (title, notes, cost of a day …). keys() gives
     every thing a name made of its own words, so the same row has the same name on every phone; the line on the map and the coordinates,
     which each phone finds by itself, are not part of it.
   · join() keeps what either copy has, except what is dead: a thing that somebody deleted. A changed row is a new row and a dead old one.
   · Two people changed the same row: both versions stay, and twins() finds them (each remembers which row it came from).
   · observe() writes the diary of a group: what was deleted or changed since the last exchange. {key: {d: 1 dead | 0 alive, ts, p: from
     which row, x: 1 deleted and not changed, c: 1 deleted by one and changed by another, so it stays}}, and {'=path': {ts}} for fields. Diaries are joined by the latest time, so the order in which packets come does not matter. */
window.TCMerge = (() => {
  const arr = x => (Array.isArray(x) ? x : []),
    cp = x => JSON.parse(JSON.stringify(x)),
    low = s =>
      String(s ?? '')
        .trim()
        .toLowerCase(),
    plain = s =>
      String(s ?? '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
  function hash(s) {
    let a = 0xdeadbeef,
      b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  const words = r => [r.t, r.what, r.how, r.mode, !!r.move, r.from?.name || '', r.to?.name || '', arr(r.via).map(p => p?.name || ''), r.outside ?? null],
    rowId = r => hash(JSON.stringify(words(r)));
  // the names of the things of a list; the second of two that are the same is another thing
  const named = (L, f) => {
    const n = {};
    return arr(L).map(x => {
      const k = f(x);
      n[k] = (n[k] || 0) + 1;
      return [n[k] > 1 ? k + '#' + n[k] : k, x];
    });
  };
  const OF = {
    row: d => x => `r|${d}|${rowId(x)}`,
    meal: d => x => `m|${d}|${hash(JSON.stringify([x.h, x.t, x.sub]))}`,
    day: x => 'd|' + x.date,
    stay: x => 's|' + (low(x.name) || hash(JSON.stringify([x.city, x.addr, x.nights]))),
    ticket: x => 't|' + (low(x.title) || hash(JSON.stringify(x))),
    person: x => 'p|' + low(x),
    cat: x => 'c|' + x.id,
    list: x => 'L|' + low(x.name),
    group: l => x => `G|${low(l)}|${low(x.h)}`,
    item: (l, g) => x => `i|${low(l)}|${low(g)}|${x.t}`,
    sec: w => x => `X|${w}|${low(x.h)}`,
    line: (w, h) => x => `x|${w}|${low(h)}|${x}`,
    call: x => 'k|' + (String(x.tel || '').replace(/[^\d+]/g, '') || low(x.label)),
    embassy: x => 'e|' + low(x.who || x.country)
  };
  const SECS = T => [
    ['transport', T, 'transport'],
    ['info', T, 'info'],
    ['sos', T.sos || {}, 'blocks'],
    ...arr(T.days).map(d => ['d' + d.date, d, 'sections']),
    ...arr(T.lists).map(l => ['l' + low(l.name), l, 'info'])
  ];
  function keys(T) {
    const M = new Map(),
      add = (L, f, x) => named(L, f).forEach(([k, v]) => M.set(k, {v, ...x}));
    add(T.days, OF.day);
    arr(T.days).forEach(d => {
      add(d.rows, OF.row(d.date), {date: d.date});
      add(d.meals, OF.meal(d.date), {date: d.date});
    });
    add(T.stays, OF.stay);
    add(T.tickets, OF.ticket);
    add(T.people, OF.person);
    add(T.budget?.cats, OF.cat);
    add(T.lists, OF.list);
    arr(T.lists).forEach(l => {
      add(l.groups, OF.group(l.name));
      arr(l.groups).forEach(g => add(g.items, OF.item(l.name, g.h)));
    });
    SECS(T).forEach(([w, o, k]) => {
      add(o[k], OF.sec(w));
      arr(o[k]).forEach(s => add(s.items, OF.line(w, s.h)));
    });
    add(T.sos?.calls, OF.call);
    add(T.sos?.embassies, OF.embassy);
    return M;
  }
  const DAY = ['title', 'route', 'how', 'country', 'night', 'checkin', 'pass', 'passInfo', 'ticket', 'tags', 'wake', 'leave', 'sleep', 'foodBudget', 'cost', 'wrong'];
  // every field that says something: path → [value, how to write it]
  function fields(T) {
    const M = new Map(),
      add = (o, p, L, map) =>
        o &&
        L.forEach(k => {
          const v = map?.[k] ?? o[k];
          if (v !== '' && v != null && v !== false && !(Array.isArray(v) && !v.length)) M.set(p + k, v);
        });
    add(T, 'T|', ['title', 'sub']);
    add(T.pass, 'P|', ['name', 'ref', 'valid', 'days', 'note', 'reminder']);
    add(T.budget, 'B|', ['reserve', 'note']);
    add(T.sos, 'S|', ['number', 'text', 'home']);
    const S = named(T.stays, OF.stay);
    S.forEach(([k, x]) => add(x, k + '|', ['city', 'nights', 'addr', 'phone', 'code', 'checkin', 'kitchen', 'cost', 'room', 'terms', 'dep']));
    named(T.tickets, OF.ticket).forEach(([k, x]) => add(x, k + '|', ['when', 'code', 'note']));
    named(T.budget?.cats, OF.cat).forEach(([k, x]) => add(x, k + '|', ['name', 'plan']));
    named(T.lists, OF.list).forEach(([k, x]) => add(x, k + '|', ['note', 'daily']));
    SECS(T).forEach(([w, o, k]) => named(o[k], OF.sec(w)).forEach(([p, x]) => add(x, p + '|', ['note'])));
    arr(T.days).forEach(d => {
      add(d, `d|${d.date}|`, DAY);
      if (typeof d.stay === 'number' && S[d.stay]) M.set(`d|${d.date}|stay`, S[d.stay][0]);
    });
    return M;
  }
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

  // ---------- one trip from two
  const mins = t => {
    const m = /(\d{1,2})[:.](\d{2})/.exec(t || '');
    return m ? +m[1] * 60 + +m[2] : null;
  };
  // the order of the first list; what only the second has goes after its own neighbour there, and after what is earlier than it
  function weave(a, b) {
    const R = a.slice();
    b.forEach(([k, x], i) => {
      if (R.some(y => y[0] === k)) return;
      let at = i ? R.findIndex(y => y[0] === b[i - 1][0]) + 1 : 0;
      const t = mins(x.t);
      while (at < R.length && t != null && (mins(R[at][1].t) ?? 0) <= t) at++;
      R.splice(at, 0, [k, x]);
    });
    return R;
  }
  /* mine, theirs: whole trips (norm). dead(key), pick(path, a, b) → the value that stays, first: whose order counts ('mine' | 'theirs') */
  function join(mine, theirs, {dead = () => false, pick = (p, a, b) => a ?? b, first = 'mine'} = {}) {
    const T = cp(mine),
      O = cp(theirs),
      flip = first === 'theirs';
    // things of two lists; one that both have stays as mine (keep() adds what mine is missing: the line on the map, the place)
    // (soft: a list that somebody deleted stays when the other has put something new in it, so the caller looks at what is inside first)
    const both = (a, b, f, keep, soft) => {
      const x = named(a, f),
        y = named(b, f),
        X = new Map(x);
      y.forEach(([k, v]) => X.has(k) && keep?.(X.get(k), v));
      return (flip ? weave(y.map(([k, v]) => [k, X.get(k) || v]), x) : weave(x, y)).filter(([k]) => soft || !dead(k));
    };
    const vals = L => L.map(x => x[1]),
      alive = (L, f) => vals(named(L, f).filter(([k]) => !dead(k)));
    const F1 = fields(T),
      F2 = fields(O),
      F = new Map();
    new Set([...F1.keys(), ...F2.keys()]).forEach(p => F.set(p, same(F1.get(p), F2.get(p)) ? F1.get(p) : pick(p, F1.get(p), F2.get(p))));
    const EMPTY = {pass: false, tags: [], checkin: null, foodBudget: null, daily: false, plan: 0, reserve: 0, days: null};
    const write = (o, p, L) => L.forEach(k => (o[k] = F.get(p + k) ?? (k in EMPTY ? cp(EMPTY[k]) : '')));
    const secs = (a, b, w) =>
      both(a, b, OF.sec(w), (x, y) => (x.items = vals(both(x.items, y.items, OF.line(w, x.h)))), true)
        .map(([k, s]) => {
          s.items = alive(s.items, OF.line(w, s.h));
          s.note = F.get(k + '|note') ?? '';
          return [k, s];
        })
        .filter(([k, s]) => !dead(k) || s.items.length)
        .map(x => x[1]);

    write(T, 'T|', ['title', 'sub']);
    if (T.pass || O.pass) {
      T.pass = T.pass || O.pass;
      write(T.pass, 'P|', ['name', 'ref', 'valid', 'days', 'note', 'reminder']);
    }
    write(T.budget, 'B|', ['reserve', 'note']);
    write(T.sos, 'S|', ['number', 'text', 'home']);
    const stays = both(T.stays, O.stays, OF.stay, (x, y) => {
      if (x.lat == null) [x.lat, x.lon] = [y.lat, y.lon];
    });
    stays.forEach(([k, x]) => write(x, k + '|', ['city', 'nights', 'addr', 'phone', 'code', 'checkin', 'kitchen', 'cost', 'room', 'terms', 'dep']));
    T.stays = vals(stays);
    const tickets = both(T.tickets, O.tickets, OF.ticket);
    tickets.forEach(([k, x]) => write(x, k + '|', ['when', 'code', 'note']));
    T.tickets = vals(tickets);
    T.people = vals(both(T.people, O.people, OF.person));
    // a category with the same name under another id is the same one (each phone made its own)
    const names = new Set(arr(T.budget.cats).map(c => low(c.name)));
    O.budget.cats = arr(O.budget?.cats).filter(c => T.budget.cats.some(x => x.id === c.id) || !names.has(low(c.name)));
    const cats = both(T.budget.cats, O.budget.cats, OF.cat);
    cats.forEach(([k, x]) => write(x, k + '|', ['name', 'plan']));
    if (cats.length) T.budget.cats = vals(cats);
    const lists = both(
      T.lists,
      O.lists,
      OF.list,
      (x, y) => {
        x.groups = vals(both(x.groups, y.groups, OF.group(x.name), (g, h) => (g.items = vals(both(g.items, h.items, OF.item(x.name, g.h)))), true));
        x.info = secs(x.info, y.info, 'l' + low(x.name));
      },
      true
    );
    T.lists = lists
      .filter(([k, l]) => {
        write(l, k + '|', ['note', 'daily']);
        l.groups = named(l.groups, OF.group(l.name))
          .filter(([q, g]) => {
            g.items = alive(g.items, OF.item(l.name, g.h));
            return !dead(q) || g.items.length;
          })
          .map(z => z[1]);
        return !dead(k) || l.groups.some(g => g.items.length);
      })
      .map(z => z[1]);
    T.transport = secs(T.transport, O.transport, 'transport');
    T.info = secs(T.info, O.info, 'info');
    T.sos.blocks = secs(T.sos.blocks, O.sos?.blocks, 'sos');
    T.sos.calls = vals(both(T.sos.calls, O.sos?.calls, OF.call));
    T.sos.embassies = vals(both(T.sos.embassies, O.sos?.embassies, OF.embassy));

    const D1 = new Map(arr(T.days).map(d => [d.date, d])),
      D2 = new Map(arr(O.days).map(d => [d.date, d]));
    T.days = [...new Set([...D1.keys(), ...D2.keys()])]
      .sort()
      .map(date => {
        const a = D1.get(date),
          b = D2.get(date),
          d = a || b;
        d.rows = vals(
          both(a?.rows, b?.rows, OF.row(date), (x, y) => {
            if (!x.geom && y.geom) Object.assign(x, {geom: y.geom, approx: y.approx, from: y.from || x.from, to: y.to || x.to});
            else
              ['from', 'to'].forEach(k => {
                if (x[k] && x[k].lat == null && y[k]?.lat != null) x[k] = y[k];
              });
          })
        );
        d.meals = vals(both(a?.meals, b?.meals, OF.meal(date)));
        d.sections = secs(a?.sections, b?.sections, 'd' + date);
        write(d, `d|${date}|`, DAY);
        const s = F.get(`d|${date}|stay`),
          i = s == null ? -1 : stays.findIndex(x => x[0] === s);
        d.stay = i < 0 ? null : i;
        return d;
      })
      // a deleted day comes back only when somebody has added something to it meanwhile
      .filter(d => !dead('d|' + d.date) || d.rows.length || d.meals.length);
    return T;
  }

  // ---------- the diary of a group
  const snap = T => ({
    k: [...keys(T).keys()],
    f: Object.fromEntries([...fields(T)].map(([p, v]) => [p, hash(JSON.stringify(v))]))
  });
  function alike(a, b) {
    if (a.mode && a.mode === b.mode && a.from?.name && a.from.name === b.from?.name && a.to?.name === b.to?.name) return 4;
    const x = low(plain(a.what)),
      y = low(plain(b.what));
    if (x && x === y) return 4;
    const X = x.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2),
      n = X.filter(w => y.includes(w)).length;
    return (X.length && n / X.length >= 0.5 ? 2 : 0) + (a.t && a.t === b.t ? 1 : 0);
  }
  // was: snap() of the last exchange, old: the trip as it was then, when it is known (to tell a changed row from a new one)
  function observe(log, was, T, ts, rowsWas = {}) {
    const L = {...log},
      now = keys(T);
    if (!was) return {log: L, snap: snap(T), rows: rowsOf(T)};
    const before = new Set(was.k),
      gone = was.k.filter(k => !now.has(k)),
      fresh = [...now.keys()].filter(k => !before.has(k));
    // (always later than what the diary already says about it: the clock of a friend may be ahead)
    const put = (k, o) => (L[k] = {...o, ts: Math.max(ts, (L[k]?.ts || 0) + 1), ...(L[k]?.p ? {p: L[k].p} : {})});
    gone.forEach(k => put(k, {d: 1}));
    fresh.forEach(k => L[k]?.d && put(k, {d: 0}));
    // which row a new one was before
    const left = gone.filter(k => k[0] === 'r' && rowsWas[k]);
    const pairs = [];
    fresh.filter(k => k[0] === 'r').forEach(k => {
      const {v, date} = now.get(k);
      left.forEach(o => {
        const old = rowsWas[o],
          n = alike(old, v) - (o.split('|')[1] === date ? 0 : 3);
        if (n > 0) pairs.push([n, k, o]);
      });
    });
    const used = new Set();
    pairs
      .sort((a, b) => b[0] - a[0])
      .forEach(([, k, o]) => {
        if (used.has(k) || used.has(o)) return;
        used.add(k).add(o);
        if (!line(L, o).includes(k)) L[k] = {d: 0, ts, ...L[k], p: o};
      });
    gone.forEach(k => k[0] === 'r' && !used.has(k) && (L[k].x = 1));
    const lost = new Set(gone);
    const S = snap(T);
    new Set([...Object.keys(was.f), ...Object.keys(S.f)]).forEach(p => {
      if (was.f[p] !== S.f[p] && !lost.has(p.slice(0, p.lastIndexOf('|')))) L['=' + p] = {ts: Math.max(ts, (L['=' + p]?.ts || 0) + 1)};
    });
    return {log: trim(L), snap: S, rows: rowsOf(T)};
  }
  // the few words of each row that tell which one it was
  const rowsOf = T => {
    const R = {};
    keys(T).forEach(({v}, k) => {
      if (k[0] === 'r') R[k] = {t: v.t, what: plain(v.what).slice(0, 80), mode: v.mode, from: v.from?.name && {name: v.from.name}, to: v.to?.name && {name: v.to.name}};
    });
    return R;
  };
  const trim = L => {
    const E = Object.entries(L);
    return E.length <= 3000 ? L : Object.fromEntries(E.sort((a, b) => b[1].ts - a[1].ts).slice(0, 2500));
  };
  // a time that no clock of a phone says (1e300) could never be passed by a later change
  const sane = ts => Math.min(+ts || 0, 4e12);
  function joinLogs(a, b) {
    const L = {...a};
    Object.entries(b || {}).forEach(([k, x]) => {
      if (!x || typeof x !== 'object' || !Number.isFinite(+x.ts) || k === '__proto__') return;
      x = {...x, ts: sane(x.ts)};
      const y = L[k];
      const z = !y || x.ts > y.ts || (x.ts === y.ts && x.d && !y.d) ? [x, y || {}] : [y, x];
      L[k] = {...z[0]};
      if (z[0].p || z[1].p) L[k].p = z[0].p || z[1].p;
      if (z[0].d && z[1].d && z[1].x) L[k].x = 1;
    });
    return trim(L);
  }
  /* a stay, a ticket, a list … that one deleted while the other, who did not know, was changing it: it stays, and it is said.
     Gives back what stayed. (A row that was changed is a new row: twins() finds that) */
  function revive(a, b, log) {
    const R = [];
    Object.keys(log).forEach(k => {
      if (k[0] === '=' || !log[k].d || !a[k]?.d === !b[k]?.d) return;
      const [del, oth] = a[k]?.d ? [a, b] : [b, a];
      if (!Object.keys(oth).some(q => q.startsWith('=' + k + '|') && oth[q].ts > (del[q]?.ts || 0))) return;
      log[k] = {d: 0, ts: log[k].ts + 1, c: 1};
      R.push(k);
    });
    return R;
  }
  // the versions of a row, from the last one back to the first
  function line(log, k) {
    const L = [k];
    while (log[k]?.p && !L.includes(log[k].p)) L.push((k = log[k].p));
    return L;
  }
  // rows of the trip that were one row and that two people changed, or that one changed and the other deleted: [{root, gone, rows: [{date, v, k}]}]
  function twins(T, log) {
    const G = {};
    keys(T).forEach(({v, date}, k) => {
      if (k[0] !== 'r') return;
      const w = line(log, k),
        r = w.at(-1);
      (G[r] = G[r] || []).push({date, v, k, gone: w.slice(1).some(o => log[o]?.d && log[o].x)});
    });
    return Object.entries(G)
      .filter(([, L]) => L.length > 1 || L[0].gone)
      .map(([r, rows]) => ({root: r, rows, gone: rows.length < 2}));
  }
  // two copies that both come from base (two tabs of one browser)
  function three(base, mine, theirs) {
    const K0 = keys(base),
      K1 = keys(mine),
      K2 = keys(theirs),
      F0 = fields(base),
      gone = new Set([...K0.keys()].filter(k => !K1.has(k) || !K2.has(k)));
    return join(mine, theirs, {dead: k => gone.has(k), pick: (p, a, b) => (same(a, F0.get(p)) ? b : a)});
  }
  // the trip without one thing, whatever it is (the stays keep their days)
  const without = (T, k) => join(T, T, {dead: q => q === k});
  return {sane, without, revive, keys, fields, join, observe, joinLogs, twins, three, hash, snap, same, _test: {weave, alike}};
})();

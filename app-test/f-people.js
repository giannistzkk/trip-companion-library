/* Trip Companion — the names of the group (window.TCPeople). An expense keeps who paid and for whom by name, so a name that changes or leaves
   must take its expenses with it.
   · tc.aka.<id> = {old name: {to: new name, ts}}: a person was renamed. It goes to the friends with the packet of the group (f-group.js), and
     final(name) follows it, always forwards in time, so «Anna → Anna K → Anna» ends where it should. A new person with an old name = {to: itself}.
   · tc.left.<id> = {name: ts}: somebody left the group, and what was shared until then stays as it was. −ts = somebody who came then in the place
     of another: what was shared before is not theirs.
   · split(e) → {by, for}: the only place that says whose an expense is. A name that nobody knows stays a name of its own, never the first one. */
window.TCPeople = (() => {
  const tr = window.I18N ? I18N.t : s => s;
  const K = (k, id = A.curId) => `tc.${k}.${id}`;
  let A,
    was = null; // the names before the traveller started to write in the box
  const low = s => String(s).trim().toLocaleLowerCase();
  const all = () => A.T?.people || [];
  const aka = () => A.S.get(K('aka'), {});
  const left = () => A.S.get(K('left'), {});
  function chain(n, M) {
    for (let t = -1, i = 0; i < 50 && Object.hasOwn(M, n) && M[n].ts > t && M[n].to !== n; i++) [n, t] = [M[n].to, M[n].ts];
    return n;
  }
  function final(n, M = aka()) {
    const r = chain(n, M),
      P = all();
    // (a trip that went back has the old name again)
    return P.includes(r) ? r : P.find(p => low(p) === low(r)) || P.find(p => chain(p, M) === r) || r;
  }
  function split(e) {
    const P = all(),
      L = left();
    return {
      by: e.by ? final(e.by) : P[0],
      for: e.for?.length ? [...new Set(e.for.map(p => final(p)))] : [...P.filter(p => !(-L[p] > (e.ts || 0))), ...Object.keys(L).filter(p => !P.includes(p) && L[p] > (e.ts || 0))]
    };
  }
  // names of expenses that are not in the group (any more): name → how many expenses
  function strangers(E = A.exp) {
    const P = all(),
      M = new Map();
    if (P.length || Object.keys(left()).length)
      E.forEach(e => {
        const s = split(e);
        new Set([s.by, ...s.for]).forEach(p => p && !P.includes(p) && M.set(p, (M.get(p) || 0) + 1));
      });
    return M;
  }
  // everything that is kept by a name, under the name it has now
  function apply() {
    const M = aka();
    if (!Object.keys(M).length) return;
    const f = n => chain(n, M),
      keys = o => {
        const r = {};
        Object.entries(o || {}).forEach(([k, v]) => {
          const n = f(k);
          if (!(n in r) || (v?.ts || 0) > (r[n]?.ts || 0)) r[n] = v;
        });
        return r;
      };
    const P = [...new Set(all().map(f))];
    if (P.join('\n') !== all().join('\n')) A.T.people = P;
    let n = 0;
    const E = A.exp.map(e => {
      const x = {...e};
      if (e.by) x.by = f(e.by);
      if (e.for) x.for = [...new Set(e.for.map(f))];
      if (x.by === e.by && String(x.for) === String(e.for)) return e;
      n++;
      return x;
    });
    if (n) A.exp = E;
    const me = A.S.get(K('me'), '');
    if (me && f(me) !== me) A.S.set(K('me'), f(me));
    const Q = A.S.get(K('polls'), null);
    if (Q) A.S.set(K('polls'), Q.map(q => ({...q, votes: keys(q.votes)})));
    const J = A.S.get(K('jrx'), null);
    if (J) A.S.set(K('jrx'), Object.fromEntries(Object.entries(J).map(([d, o]) => [d, keys(o)])));
  }
  // what a friend knows about the names
  function join(P) {
    const add = (k, ok) => {
      const M = A.S.get(K(k), {});
      let n = 0;
      Object.entries(P[k] && typeof P[k] === 'object' ? P[k] : {}).forEach(([a, v]) => {
        const at = x => Math.abs(+(x?.ts ?? x) || 0);
        if (!ok(v) || !at(v) || a === '__proto__' || at(M[a]) >= at(v)) return;
        M[a] = v;
        n++;
      });
      if (n) A.S.set(K(k), M);
    };
    add('aka', v => typeof v?.to === 'string' && !!v.to.trim());
    add('left', v => typeof v === 'number');
    apply();
  }
  // [[old, new], …]; what is not here does not change
  function rename(L) {
    const M = aka(),
      ts = TCClock.real();
    L.forEach(([a, b]) => (M[a] = {to: b, ts}));
    A.S.set(K('aka'), M);
    apply();
  }
  const near = (a, b) => {
    const [x, y] = [low(a), low(b)].map(s => s.normalize('NFD').replace(/\p{M}/gu, ''));
    return x === y || (Math.min(x.length, y.length) > 1 && (x.startsWith(y) || y.startsWith(x)));
  };
  const count = n => trn(n, tr('Ένα έξοδο'), tr('{n} έξοδα'));
  // the box of the names was left: what became of each name that is not there any more
  async function changed() {
    const old = was;
    was = null;
    if (!old || old.id !== A.curId) return;
    const id = A.curId,
      P = all(),
      gone = old.P.filter(p => !P.includes(p)),
      fresh = P.filter(p => !old.P.includes(p));
    const M = aka(),
      again = fresh.filter(p => Object.hasOwn(M, p));
    if (again.length && !gone.length) rename(again.map(p => [p, p])); // (a new person, with a name that somebody had before)
    if (!gone.length) return;
    const before = {exp: A.exp, ...Object.fromEntries(['left', 'me', 'polls', 'jrx'].map(k => [k, A.S.get(K(k), null)]))},
      names = aka(),
      pairs = [];
    let went = false;
    const uses = p => A.exp.filter(e => e.by === p || e.for?.includes(p)).length,
      shares = p => A.exp.filter(e => !e.for?.length || e.for.includes(p) || e.by === p).length;
    for (const p of gone) {
      const here = P[old.P.indexOf(p)],
        free = fresh.filter(x => !pairs.some(y => y[1] === x)),
        q = free.find(x => near(p, x)) || (free.includes(here) ? here : free.length === 1 && gone.length === 1 ? free[0] : '');
      if (q && near(p, q)) {
        pairs.push([p, q]);
        continue;
      }
      if (!shares(p) && A.S.get(K('me'), '') !== p) continue;
      const paid = A.exp.some(e => e.by === p),
        v = await A.choose(
          q ? tr('Ποιο άτομο είναι το όνομα «{b}»;').replace('{b}', q) : tr('Το όνομα «{a}» βγήκε από την παρέα').replace('{a}', p),
          trn(shares(p), tr('Ένα έξοδο έχει το όνομα {p}.'), tr('{n} έξοδα έχουν το όνομα {p}.'), {p}),
          [
            ...(q ? [['same', `${tr('Το ίδιο άτομο, άλλαξε το όνομα')}: ${p} → ${q}`]] : []),
            ['keep', tr('Έφυγε. Τα παλιά έξοδα μένουν όπως ήταν')],
            ...(paid ? [] : [['out', tr('Δεν ήταν ποτέ στην παρέα. Μοίρασέ τα στους άλλους')]]),
            ['back', tr('Βάλε το όνομα πίσω')]
          ]
        );
      if (id !== A.curId) return;
      if (v === 'same') pairs.push([p, q]);
      else if (v === 'out') {
        A.exp = A.exp.map(e => {
          if (!e.for?.includes(p)) return e;
          const x = {...e, for: e.for.filter(y => y !== p)};
          if (!x.for.length) x.for = [split(e).by];
          return x;
        });
        const L = left();
        delete L[p];
        A.S.set(K('left'), L);
      } else if (v === 'keep') A.S.set(K('left'), {...left(), [p]: TCClock.real()}), (went = true);
      else {
        // (also when the question was closed without an answer: nothing is lost)
        A.T.people = [...all()];
        A.T.people.splice(Math.min(old.P.indexOf(p), A.T.people.length), 0, p);
      }
    }
    if (went) {
      const L = left();
      fresh.filter(x => !pairs.some(y => y[1] === x)).forEach(x => (L[x] = -TCClock.real()));
      A.S.set(K('left'), L);
    }
    const moved = pairs.reduce((n, [p]) => n + uses(p), 0);
    if (pairs.length) rename(pairs);
    A.saveTrip();
    A.renderAll();
    A.renderEditor?.();
    if (pairs.length || JSON.stringify(A.exp) !== JSON.stringify(before.exp))
      A.done(
        pairs.length ? `${pairs.map(([a, b]) => `${a} → ${b}`).join(', ')}${moved ? ` · ${count(moved)}` : ''}` : tr('Τα έξοδα μοιράστηκαν ξανά'),
        {
          label: tr('Αναίρεση'),
          run: () => {
            if (id !== A.curId) return;
            A.T.people = old.P;
            A.exp = before.exp;
            ['left', 'me', 'polls', 'jrx'].forEach(k => (before[k] == null ? A.S.del(K(k)) : A.S.set(K(k), before[k])));
            back(names);
            A.saveTrip();
            A.renderAll();
            A.renderEditor?.();
          }
        }
      );
  }
  // the names as they were. The friends may have the new ones already: they are taken back with a newer word, not forgotten
  function back(names) {
    const M = aka(),
      ts = TCClock.real();
    Object.entries({...M}).forEach(([a, v]) => {
      if (v.to === a || names?.[a]?.ts === v.ts) return;
      M[v.to] = {to: a, ts};
      M[a] = {to: a, ts};
    });
    A.S.set(K('aka'), M);
  }
  // «who is it?» for a name of an expense that is not in the group
  async function who(p) {
    const P = all(),
      id = A.curId,
      v = await A.choose(tr('Ποιο άτομο είναι το όνομα «{b}»;').replace('{b}', p), tr('Το όνομα υπάρχει σε έξοδα, αλλά όχι στην παρέα.'), [
        ...P.map((x, i) => ['p' + i, `${tr('Είναι')}: ${x}`]),
        ['back', tr('Βάλε το όνομα πίσω')]
      ]);
    if (!v || id !== A.curId) return;
    if (v === 'back') A.T.people = [...P, p];
    else rename([[p, P[+v.slice(1)]]]);
    A.saveTrip();
    A.renderAll();
    window.TCGroup?.render();
    A.done(tr('Έγινε'));
  }
  (window.TCX = window.TCX || []).push({
    init(api) {
      A = api;
      // (every letter is saved, as in the other boxes; what it means for the expenses is asked when the box is left)
      document.addEventListener(
        'input',
        e => {
          if (e.target.dataset?.p === 'people' && was?.id !== A.curId) was = {id: A.curId, P: [...all()]};
        },
        true
      );
      document.addEventListener('change', e => {
        if (e.target.dataset?.p === 'people') setTimeout(changed, 0);
      });
    },
    click(t, ds) {
      if (ds.pwho == null) return false;
      who(ds.pwho);
      return true;
    },
    removed: id => ['aka', 'left'].forEach(k => A.S.del(K(k, id)))
  });
  return {final: n => final(n), split, strangers, join, rename, apply, back, changed, pack: () => ({aka: aka(), left: left()})};
})();

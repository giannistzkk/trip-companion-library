/* Dromolo — the words of a ready trip in another language (window.TCWords; also used by library-src/langs.js, which writes the words).
   A ready trip has one file, in the language it was written in. library/lang/<language>.json has its words: whole texts, sentences and patterns
   («{n}′ on foot from {x}.»), so hours, places, lines and amounts can never differ between languages.
   · engine(pack, id) → say(text, miss): a text in the other language; what has no words stays as it is and is written in miss.
   · put(T, say): a copy of the trip with the other words. A place keeps its first name in p.o, a day its first title in d.pics: the map and the
     photos are searched with them.
   · swap(T, base, one, two): the same for a trip that is in use: only the texts that are still exactly those of the ready trip change. */
(() => {
  const greek = s => /[α-ωά-ώ]/i.test(s || '');
  const CLASS = {n: '\\d[\\d.,]*', one: '1', c: '[A-Z]{3}', t: '~?\\d{1,2}:\\d{2}', d: '\\d\\d/\\d\\d/\\d{4}'};
  const END = /[.!?…;:·)>”»]$/;
  const lit = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function engine(pack, id, seen) {
    const D = {...pack.t, ...(pack.by?.[id] || {})},
      at = new Map(),
      pats = [];
    for (const k of Object.keys(D)) {
      if (/\{\w+\}/.test(k)) {
        const names = [];
        const src = k.split(/\{(\w+)\}/).map((s, i) => (i % 2 ? (names.push(s), CLASS[s.replace(/\d$/, '')] ? `(${CLASS[s.replace(/\d$/, '')]})` : '(.{#,}?)') : lit(s)));
        pats.push({k, names, src: src.join('') + '(?= |$)', free: names.some(n => n === 'x' || n === 'y'), len: k.replace(/\{\w+\}/g, '').length});
      } else if (END.test(k)) {
        const h = k.slice(0, 6);
        at.has(h) ? at.get(h).push(k) : at.set(h, [k]);
      }
    }
    at.forEach(L => L.sort((a, b) => b.length - a.length));
    pats.sort((a, b) => b.len - a.len);
    const own = k => Object.prototype.hasOwnProperty.call(D, k) && !/\{\w+\}/.test(k);
    const use = k => (seen?.(k), D[k]);
    // a name, a journey «A → B», a day «town: this, that»
    function name(s) {
      if (own(s)) return use(s);
      for (const by of [' → ', ' + ', ' / ', ', ']) {
        if (!s.includes(by)) continue;
        const L = s.split(by).map(name);
        if (L.every(x => x != null)) return L.join(by);
      }
      const m = /^([^:]+): (.+)$/.exec(s);
      if (m && own(m[1])) {
        const b = name(m[2]);
        if (b != null) return use(m[1]) + ': ' + b;
      }
      return null;
    }
    function pattern(s, i) {
      for (const p of pats)
        for (let min = 1; min < 90; ) {
          const re = new RegExp(p.src.replace(/#/g, min), 'y');
          re.lastIndex = i;
          const m = re.exec(s);
          if (!m) break;
          const V = {};
          let ok = true;
          p.names.forEach((n, j) => {
            V[n] = n === 'x' ? name(m[j + 1]) : m[j + 1];
            if (V[n] == null) ok = false;
          });
          if (ok) return [m[0].length, use(p.k).replace(/\{(\w+)\}/g, (a, n) => V[n])];
          if (!p.free) break;
          min = m[p.names.indexOf('x') + 1].length + 1;
        }
      return null;
    }
    const kept = new Map();
    function say(s, miss) {
      if (!s || typeof s !== 'string') return s;
      if (kept.has(s) && !seen) {
        const k = kept.get(s);
        miss?.push(...k.miss);
        return k.t;
      }
      const lost = [];
      let t = name(s);
      if (t == null) {
        const L = [];
        for (let i = 0; i < s.length; ) {
          const k = (at.get(s.slice(i, i + 6)) || []).find(k => s.startsWith(k, i) && (i + k.length === s.length || s[i + k.length] === ' ')),
            m = k ? [k.length, use(k)] : pattern(s, i);
          if (m) {
            L.push(m[1]);
            i += m[0] + 1;
            continue;
          }
          // nothing for this sentence: it stays, and the next one is looked at
          const e = /[.!?…;](?= )|(?<=<\/b>)(?= )|$/g;
          e.lastIndex = i + 1;
          const j = e.exec(s),
            end = j.index + j[0].length,
            x = s.slice(i, end);
          L.push(x);
          if (/\p{L}{2}/u.test(x)) lost.push(x);
          i = end + 1;
        }
        t = L.join(' ');
      }
      kept.set(s, {t, miss: lost});
      miss?.push(...lost);
      return t;
    }
    return say;
  }
  // every text of a trip that belongs to the trip itself: f(object, key, kind). Booking codes, addresses, phones and people are not words
  function each(T, f) {
    const go = (o, ks, kind) => o && ks.forEach(k => typeof o[k] === 'string' && o[k] && f(o, k, kind + k));
    const items = (a, kind) => (a || []).forEach((x, i) => (typeof x === 'string' ? x && f(a, i, kind) : go(x, ['t'], kind)));
    const secs = (a, kind) =>
      (a || []).forEach(b => {
        go(b, ['h', 'note'], kind);
        items(b?.items, kind);
      });
    go(T, ['title', 'sub'], '');
    go(T.pass, ['name', 'valid', 'note', 'reminder'], 'pass.');
    (T.tickets || []).forEach(x => go(x, ['title', 'note'], 'ticket.'));
    (T.stays || []).forEach(x => go(x, ['name', 'city', 'nights', 'checkin', 'kitchen', 'cost'], 'stay.'));
    (T.days || []).forEach(d => {
      go(d, ['title', 'route', 'how', 'country', 'night', 'passInfo', 'ticket', 'cost', 'wrong'], 'day.');
      (d.rows || []).forEach(r => {
        go(r, ['what', 'how'], 'row.');
        [r.from, r.to, ...(r.via || [])].forEach(p => go(p, ['name'], 'place.'));
      });
      (d.meals || []).forEach(m => go(m, ['h', 't', 'sub'], 'meal.'));
      secs(d.sections, 'day.');
    });
    go(T.budget, ['note'], 'budget.');
    (T.budget?.cats || []).forEach(c => go(c, ['name'], 'cat.'));
    (T.lists || []).forEach(l => {
      go(l, ['name', 'note'], 'list.');
      (l.groups || []).forEach(g => {
        go(g, ['h', 'w'], 'list.');
        items(g.items, 'item.');
      });
      secs(l.info, 'info.');
    });
    secs(T.transport, 'info.');
    secs(T.info, 'info.');
    go(T.sos, ['text'], 'info.');
    secs(T.sos?.blocks, 'info.');
  }
  // the first names: what is kept by the name of a place stays with it, and the services that do not know the Greek ones are asked with them
  function keep(o, k, kind, was, now) {
    if (kind === 'place.name') {
      const first = o.o || was;
      if (now !== first) o.o = first;
      else delete o.o;
    }
    if (kind === 'day.title') {
      const first = o.pics?.of === was ? o.pics.q : was;
      if (greek(now) && !greek(first)) o.pics = {of: now, q: first};
      else delete o.pics;
    }
  }
  const copy = x => JSON.parse(JSON.stringify(x));
  function put(T, say, miss) {
    const N = copy(T);
    each(N, (o, k, kind) => {
      const was = o[k],
        now = say(was, miss);
      if (now === was) return;
      keep(o, k, kind, was, now);
      o[k] = now;
    });
    return N;
  }
  // one, two: a text of the ready trip → in the language of the trip now, in the one that is wanted. → {T, n: texts that changed, own: those that are the traveller's}
  function swap(T, base, one, two) {
    const M = new Map();
    each(base, (o, k, kind) => {
      for (const s of one(o[k])) if (!M.has(kind + '|' + s)) M.set(kind + '|' + s, o[k]);
    });
    const N = copy(T);
    let n = 0,
      own = 0;
    each(N, (o, k, kind) => {
      const was = o[k],
        b = M.get(kind + '|' + was);
      if (b == null) return own++;
      const now = two(b);
      if (now === was) return;
      keep(o, k, kind, was, now);
      o[k] = now;
      n++;
    });
    return {T: N, n, own};
  }
  const langOf = T => (greek((T?.days || []).map(d => d.title).join(' ')) ? 'el' : 'en');
  const X = {engine, put, swap, each, langOf};
  if (typeof module === 'object' && module.exports) module.exports = X;
  else window.TCWords = X;
})();

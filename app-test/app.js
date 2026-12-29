'use strict';
(() => {
  // ================= language (see i18n.js)
  const tr = window.I18N ? I18N.t : s => s,
    LANG = window.I18N ? I18N.lang : 'el';
  // ================= utils
  const $ = s => document.querySelector(s),
    $$ = s => [...document.querySelectorAll(s)];
  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]
    );
  // Trip text may contain only <b>, <i>, <br> and https links; everything else becomes plain text.
  const RC = new Map();
  function rich(s) {
    s = String(s ?? '');
    if (!s) return '';
    if (RC.has(s)) return RC.get(s);
    const t = document.createElement('template');
    t.innerHTML = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    const walk = n =>
      [...n.childNodes]
        .map(c => {
          if (c.nodeType === 3) return esc(c.textContent);
          if (c.nodeType !== 1) return '';
          const tag = c.tagName,
            inner = walk(c);
          if (tag === 'B' || tag === 'STRONG') return '<b>' + inner + '</b>';
          if (tag === 'I' || tag === 'EM') return '<i>' + inner + '</i>';
          if (tag === 'BR') return '<br>';
          if (tag === 'A') {
            const h = c.getAttribute('href') || '';
            return /^https:\/\/[^\s"<>]+$/i.test(h)
              ? `<a href="${esc(h)}" target="_blank" rel="noopener" data-net>${inner}</a>`
              : inner;
          }
          return inner;
        })
        .join('');
    const out = ar(walk(t.content));
    RC.set(s, out);
    return out;
  }
  // ---------- «when, from where, to where», written in one way everywhere
  // the arrow between two names is lighter than the names
  const ar = h => h.replace(/ → /g, ' <span class="ar">→</span> ');
  // two stations, one under the other, with the marks of the map: a hollow dot where it starts, a full one where it ends
  // f: how a name is written (the search marks the letters it found)
  const od = (a, b, more = '', f = esc) =>
    a && b
      ? `<span class="od"><span>${f(a)}</span><i> → </i><span>${f(b)}</span></span>${more}`
      : `<span class="od one"><span>${f(a || b || '')}</span></span>${more}`;
  // a ready text («A → B → C», «A ↔ B · ticket», «City: sight, sight») in its parts: {a, via, b, back, note}. Only the look: nothing of the
  // text is lost, and what fits no rule is a name as it stands
  const odParts = s => {
    s = String(s || '').trim();
    const whole = {a: s},
      // where the small letters begin: at the first « · » or comma that is not inside brackets
      cut = x => {
        for (let i = 0, n = 0; i < x.length; i++) {
          if (x[i] === '(' || x[i] === '[') n++;
          else if (x[i] === ')' || x[i] === ']') n--;
          else if (!n && i) {
            const m = /^(?:\s+·\s+|,\s+)(?=\S)/.exec(x.slice(i, i + 8));
            if (m) return [x.slice(0, i).trim(), x.slice(i + m[0].length).trim()];
          }
        }
        return [x, ''];
      },
      both = s.split(/\s*(?:↔|<->)\s*/),
      way = s.split(/\s*(?:→|->)\s*/);
    if (both.length > 1) {
      if (both.length > 2 || way.length > 1 || both.some(x => !x)) return whole;
      const [b, note] = cut(both[1]);
      return {a: both[0], back: b, note};
    }
    if (way.length > 1) {
      if (way.some(x => !x)) return whole;
      const [b, note] = cut(way.pop());
      return {a: way[0], via: way.slice(1), b, note};
    }
    const c = /^([^:([]{2,40}):\s+(\S.*)$/.exec(s);
    if (c) return {a: c[1], note: c[2]};
    const [a, note] = cut(s);
    return {a, note};
  };
  // the same drawing from a ready text. all: also a text without «→» gets the mark of a stop (a line of a list); otherwise it stays a plain text
  const odText = (s, f = esc, all) => {
    const p = odParts(s);
    if (!p.b && !p.back && !all) return ar(f(s || ''));
    const note = [p.back ? `${f(p.back)} ${tr('και επιστροφή')}` : '', p.note ? f(p.note) : ''].filter(Boolean).join(' · '),
      more = note ? ` <small class="odm">${note}</small>` : '';
    return p.via?.length
      ? `<span class="od"><span>${f(p.a)}</span><i>, </i><span class="odv"><small>${tr('μέσω')} ${p.via.map(x => f(x)).join(', ')}</small></span><i> → </i><span>${f(p.b)}</span></span>${more}`
      : od(p.a, p.b, more, f);
  };
  // a line of a timetable: hour and day on the left, the stations on the right. date: YYYY-MM-DD, n: the number of a day in place of the hour
  const leg = ({t = '', n = '', date = '', a = '', b = '', more = '', f = esc}) =>
    `<span class="lgr"><span class="lgt">${t || n ? `<b${n ? ' class="n"' : ''}>${f(String(t || n))}</b> ` : ''}${date ? `<small>${wd(date)} ${dm(date)}</small> ` : ''}</span><span class="lgs">${a && !b ? odText(a, f, true) : od(a, b, '', f)}${more}</span></span>`;
  // …and as a choice of a list (f-pick.js draws it)
  const opt = o => `data-leg="${esc(JSON.stringify(o))}"`;
  // plain text of a value that may carry <b>, <i>, links: asked thousands of times, so plain text returns at once
  const txtC = new Map();
  const txt = s => {
    s = String(s ?? '');
    if (!/[<&]/.test(s)) return s.trim();
    let v = txtC.get(s);
    if (v == null) {
      const t = document.createElement('template');
      t.innerHTML = s;
      v = t.content.textContent.trim();
      if (txtC.size > 4000) txtC.clear();
      txtC.set(s, v);
    }
    return v;
  };
  const pad = n => String(n).padStart(2, '0');
  // ---------- the small tools that many files share (each has its answers in tests/shared.js)
  // on one line, without tags
  const plain = s => txt(s).replace(/\s+/g, ' ').trim();
  // small letters without accents, one kind of σ: to compare names
  const fold = s =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ς/g, 'σ');
  // «{n} μέρες» with {n: 3}
  const fillIn = (s, o) => Object.entries(o).reduce((t, [k, v]) => t.split(`{${k}}`).join(v), s);
  // minutes of the day → 09:05 (after midnight it starts again)
  const hhmm = m => `${pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${pad(((m % 60) + 60) % 60)}`;
  // «09:30–11:00» → [570, 660]; what is missing is null
  const fromTo = t => {
    const z = [...plain(t).matchAll(/(\d{1,2}):(\d{2})/g)].map(m => +m[1] * 60 + +m[2]);
    return [z[0] ?? null, z[1] ?? null];
  };
  // a place that has a point on the map
  const onMap = p => !!p && typeof p === 'object' && p.lat != null && p.lon != null;
  // a picture that is ready to be drawn; null when it does not open
  const loadImg = u =>
    new Promise(res => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = u;
    });
  // «Άφιξη στη Ρώμη», «Ankunft Graz»: the row is the end of a journey
  const arrives = s => /^[^\p{L}\d]*(?:προσγε[ιί]|[άα]φιξη|φτ[άα]νεις|arriv|landing|llegada|ankunft|arrivo|atterr)/iu.test(s);
  // ---------- (end of the shared tools)
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(TCClock.date());
  const addDays = (s, n) => {
    const d = new Date(s + 'T12:00');
    d.setDate(d.getDate() + n);
    return ymd(d);
  };
  const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
  const WD = [tr('Κυρ'), tr('Δευ'), tr('Τρί'), tr('Τετ'), tr('Πέμ'), tr('Παρ'), tr('Σάβ')];
  const dm = s => {
    const [, m, d] = String(s).split('-');
    return window.I18N?.ui === 'de' ? `${+d}.${+m}.` : +d + '/' + +m;
  };
  const wd = s => WD[new Date(s + 'T12:00').getDay()] || '';
  const mins = t => {
    const m = /(\d{1,2})[:.](\d{2})/.exec(txt(t));
    return m ? +m[1] * 60 + +m[2] : null;
  };
  const short = x => txt(x).replace(/\s*\(.*$/, '');
  const maps = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  const telOf = t => String(t).replace(/[^\d+]/g, '');
  const uid = () => TCClock.real().toString(36) + Math.random().toString(36).slice(2, 7);
  const native = !!window.Capacitor?.isNativePlatform?.();
  const MAXAMT = 1e10; // (more is a slip of the finger, in any currency)
  let CUR = 'EUR';
  const money = n => {
    n = +n || 0;
    try {
      return new Intl.NumberFormat(I18N.loc, {
        style: 'currency',
        currency: CUR,
        minimumFractionDigits: n % 1 ? 2 : 0,
        maximumFractionDigits: 2
      }).format(n);
    } catch (e) {
      return n.toFixed(2) + ' ' + CUR;
    }
  };
  // every window and small message is drawn by f-win.js; toastOk (A.done) = a message with a green tick: it is saved, it is in, it is ready
  const {choose, sheet, sure, askText, toast} = window.TCWin,
    toastOk = (m, act) => !lost && toast(m, act, 'ok'); // never «saved» when it was not

  // ================= feature modules (www/f-*.js register themselves in window.TCX before this file runs)
  const X = window.TCX || [];
  const hook = (name, ...a) =>
    X.map(x => {
      try {
        return x[name]?.(...a);
      } catch (e) {
        console.error(name, e);
        return '';
      }
    });
  const slot = (name, ...a) =>
    hook(name, ...a)
      .filter(v => typeof v === 'string')
      .join('');
  const XV = {};
  let navS = []; // the way back: tab → tool → tool
  X.forEach(x => Object.assign(XV, x.views || {}));
  // ================= storage (this phone only)
  // kept again by itself at the next chance: when these do not fit nothing of the traveller is lost
  const CACHE = /^tc\.(wx\.|hours\.|spot\.|delay\.|lib$|svc$|upd|cfgts$|ai(cool|last|models)$|chat\.|draft)/;
  let lost = false, // something did not fit since the last tap: nothing may be called «saved»
    txn = null; // what was there before, while a change of many things is being written
  const S = {
    get(k, d) {
      try {
        const s = localStorage.getItem(k),
          v = s == null ? d : JSON.parse(s);
        // where a list or an object is expected, nothing else is given (a broken copy must not close the app)
        return d && typeof d === 'object' && (!v || typeof v !== 'object' || Array.isArray(v) !== Array.isArray(d)) ? d : v;
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        meet(k, v);
        if (txn && !txn.has(k)) txn.set(k, localStorage.getItem(k));
        localStorage.setItem(k, JSON.stringify(v));
        look(k);
        return true;
      } catch (e) {
        if (CACHE.test(k)) return false;
        lost = true;
        if (!txn) noRoom();
        return false;
      }
    },
    del(k) {
      try {
        if (txn && !txn.has(k)) txn.set(k, localStorage.getItem(k));
        localStorage.removeItem(k);
        if (seen.has(k)) seen.set(k, null);
      } catch (e) {}
    }
  };
  /* ---------- two tabs of the web app with the same trip
     seen: what this tab last read or wrote, for the trip that is open and the list of trips. When something else is there, another tab
     wrote it: before this tab writes, the two are joined (from what both had), so neither loses what the other did */
  const seen = new Map(),
    SHARE = ['trip', 'exp', 'chk'].map(k => `tc.${k}.`),
    live = k => k === 'tc.trips' || (!!curId && SHARE.some(p => k === p + curId)),
    look = k => live(k) && seen.set(k, localStorage.getItem(k));
  // things with an id: what either added, without what either deleted; one that only one of them changed is as that one left it
  function joinIds(base, mine, theirs) {
    const by = L => new Map(L.map(x => [x.id, x])),
      B = by(base),
      M = by(mine),
      H = by(theirs),
      j = JSON.stringify,
      touched = (x, o) => j(x) !== j(o);
    return [
      ...theirs.filter(x => M.has(x.id) || !B.has(x.id) || touched(x, B.get(x.id))).map(x => (M.has(x.id) && touched(M.get(x.id), B.get(x.id)) ? M.get(x.id) : x)),
      ...mine.filter(x => !H.has(x.id) && (!B.has(x.id) || touched(x, B.get(x.id))))
    ];
  }
  function joinKeys(base, mine, theirs) {
    const o = {...theirs};
    new Set([...Object.keys(base), ...Object.keys(mine)]).forEach(k => {
      if (mine[k] === base[k]) return;
      if (k in mine) o[k] = mine[k];
      else delete o[k];
    });
    return o;
  }
  // v (what this tab has) also gets what another tab wrote meanwhile; the same object, because other parts of the app hold it
  function meet(k, v) {
    if (!live(k) || !seen.has(k)) return false;
    const raw = localStorage.getItem(k),
      was = seen.get(k);
    if (raw === was) return false;
    seen.set(k, raw);
    if (raw == null || !v) return false; // (deleted there: otherTab)
    try {
      const H = JSON.parse(raw),
        B = was == null ? null : JSON.parse(was),
        list = Array.isArray(v),
        clean = was === JSON.stringify(v); // nothing of this tab is waiting
      if (k.startsWith('tc.trip.')) {
        const N = clean || !B ? norm(H) : window.TCMerge.three(norm(B), norm(v), norm(H));
        const d1 = v.days[sel - 1]?.date,
          d2 = mDay == null ? null : v.days[mDay]?.date,
          at = d => N.days.findIndex(x => x.date === d);
        Object.keys(v).forEach(q => delete v[q]);
        Object.assign(v, N);
        if (v === T) {
          CUR = T.currency;
          sel = at(d1) >= 0 ? at(d1) + 1 : Math.min(sel, Math.max(1, T.days.length));
          if (d2) mDay = at(d2) >= 0 ? at(d2) : null;
        }
      } else if (list) {
        const L = A(H).filter(x => x?.id);
        v.splice(0, v.length, ...(clean ? L : joinIds(A(B), v, L)));
      } else {
        const N = clean ? H : joinKeys(B || {}, v, H);
        Object.keys(v).forEach(q => delete v[q]);
        Object.assign(v, N);
      }
    } catch (e) {
      window.TCLog?.log('tabs', k + ' ' + e.message);
      return false;
    }
    redraw(k);
    return true;
  }
  let stale = new Set(),
    tabT;
  const redraw = k => {
    stale.add(k);
    clearTimeout(tabT);
    tabT = setTimeout(otherTab, 30);
  };
  function otherTab() {
    if (txn) return redraw('');
    meet('tc.trips', trips);
    if (curId && T && localStorage.getItem('tc.trip.' + curId) == null) {
      // the trip was deleted in the other tab: it is not written back from here
      clearTimeout(saveT);
      saveT = null;
      T = null;
      curId = null;
      exp = [];
      checks = {};
      edNew = edSnap = null;
      stale.clear();
      if (trips[0]) openTrip(trips[0].id);
      if (T) renderAll();
      if (location.hash === '#trips') renderTrips();
      else location.hash = '#trips';
      toast(tr('Το ταξίδι σβήστηκε σε άλλη καρτέλα.'));
      return;
    }
    if (curId) [T, exp, checks].forEach((v, i) => meet(SHARE[i] + curId, v));
    clearTimeout(tabT);
    const S1 = stale;
    stale = new Set();
    if (S1.has('tc.trips') && prev === 'trips') renderTrips();
    if (!T || ![...S1].some(k => k.includes(curId))) return;
    draft(); // what is being written stays: the form is filled again from it
    if (!S1.has('tc.trip.' + curId)) {
      renderToday();
      renderMoney();
      renderLists();
      return;
    }
    renderAll();
    if (prev === 'edit') {
      const p = document.activeElement?.dataset?.p;
      renderEditor();
      if (p) $(`#v-edit [data-p="${CSS.escape(p)}"]`)?.focus({preventScroll: true});
    } else if (XV[prev] && ![...$$(`#v-${prev} input, #v-${prev} textarea`)].some(x => x.value && !/checkbox|radio/.test(x.type))) XV[prev]();
  }
  addEventListener('storage', e => e.key && live(e.key) && redraw(''));
  const noRoom = () =>
    toast(tr('Δεν αποθηκεύτηκε: γέμισε η μνήμη της εφαρμογής. Σβήσε ένα παλιό ταξίδι για να κάνεις χώρο.'), null, 'bad');
  // all or nothing: f changes the trip, the expenses, the ticks …; when one of them does not fit, everything is again as it was (false)
  function atomic(f) {
    if (txn) {
      f();
      return !lost;
    }
    flush();
    const was = {id: curId, T: T && JSON.stringify(T), exp: JSON.stringify(exp), checks: JSON.stringify(checks), trips: JSON.stringify(trips), sel};
    txn = new Map();
    const met = new Map(seen);
    lost = false;
    let err = null;
    try {
      f();
    } catch (e) {
      err = e;
    }
    const old = txn;
    txn = null;
    if (!lost && !err) return true;
    // first what gives room: what is new goes, what had grown shrinks. Nothing that was there is ever away, not even for a moment
    const grew = ([k, v]) => (v == null ? -Infinity : v.length - (localStorage.getItem(k) || '').length);
    [...old]
      .sort((a, b) => grew(a) - grew(b))
      .forEach(([k, v]) => {
        try {
          v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
        } catch (e) {
          window.TCLog?.log('store', k + ' ' + e.name);
        }
      });
    met.forEach((v, k) => seen.set(k, v));
    trips = JSON.parse(was.trips);
    exp = JSON.parse(was.exp);
    checks = JSON.parse(was.checks);
    curId = was.id;
    sel = was.sel;
    if (was.T) {
      // the same object: other parts of the app hold it
      const t = JSON.parse(was.T);
      T = T || t;
      Object.keys(T).forEach(k => delete T[k]);
      Object.assign(T, t);
      CUR = T.currency;
    } else T = null;
    if (err) throw err;
    noRoom();
    return false;
  }
  ['click', 'submit', 'change'].forEach(k => document.addEventListener(k, () => (lost = false), true));
  // ---------- one way back for every change that a tool makes in the trip (tc.undo.<id>: the last 3, {k, T, after})
  // f changes the trip (all or nothing). What it gives back goes to A.undo(); null = nothing changed
  const sig = t => window.TCChange.sig(t);
  function undoable(f) {
    flush();
    const id = curId,
      was = JSON.parse(JSON.stringify(T));
    if (
      !atomic(() => {
        f();
        saveTrip();
      })
    )
      return null;
    const old = S.get('tc.undo.' + id, []),
      u = {k: uid(), T: was, after: sig(T)},
      U = [...A(old), u].slice(-3);
    while (U.length) {
      try {
        localStorage.setItem('tc.undo.' + id, JSON.stringify(U));
        break;
      } catch (e) {
        U.shift(); // (no room: the oldest step goes, and without room for any there is no way back)
      }
    }
    return {id, k: u.k};
  }
  // the editor takes something out at once, and says it with the way back (no «are you sure?»)
  function takeOut(f, said) {
    const u = undoable(f);
    if (!u) return;
    renderEditor();
    toast(said, {label: tr('Αναίρεση'), run: async () => (await undo(u)) && prev === 'edit' && renderEditor()});
  }
  const undoOf = u => (u && A(S.get('tc.undo.' + u.id, [])).find(x => x.k === u.k)) || null;
  // the button is there only on the trip where the change was made
  const undoHere = u => !!u && u.id === curId && !!undoOf(u);
  async function undo(u) {
    if (txn) return false;
    flush();
    const e = undoOf(u),
      now = u && (u.id === curId ? T : S.get('tc.trip.' + u.id, null));
    if (!e || !now) {
      toast(tr('Αυτή η αλλαγή δεν αναιρείται πια.'));
      return false;
    }
    if (
      e.after !== sig(norm(JSON.parse(JSON.stringify(now)))) &&
      !(await sure(tr('Μετά από αυτή την αλλαγή άλλαξες κι άλλα στο ταξίδι. Αν γυρίσεις πίσω, χάνονται κι εκείνα.'), tr('Αναίρεση')))
    )
      return false;
    if (!undoOf(u)) return false; // (a second tap while the question was open)
    flush();
    // the trip where the change was made, also when another one is open now
    const here = curId,
      day = sel,
      other = u.id !== here;
    const ok = atomic(() => {
      if (other) openTrip(u.id);
      Object.keys(T).forEach(k => delete T[k]);
      Object.assign(T, norm(e.T));
      CUR = T.currency;
      sel = Math.min(sel, Math.max(1, T.days.length));
      const U = A(S.get('tc.undo.' + u.id, []));
      S.set('tc.undo.' + u.id, U.slice(0, U.findIndex(x => x.k === u.k)));
      saveTrip();
      if (other) {
        openTrip(here);
        sel = day;
      }
    });
    if (!ok) return false;
    renderAll();
    toast(tr('Αναιρέθηκε') + (other ? ' · ' + (trips.find(x => x.id === u.id)?.title || '') : ''));
    return true;
  }
  let trips = S.get('tc.trips', []).filter(t => t?.id); // [{id,title,from,to}]
  let curId = S.get('tc.cur', null);
  try {
    if (S.get('tc.trips', []).length > trips.length) localStorage.setItem('tc.trips', JSON.stringify(trips)); // (rows that are nothing, from a broken copy)
  } catch (e) {}
  look('tc.trips');
  let T = null,
    exp = [],
    checks = {},
    sel = 1,
    list = 0;

  // ================= trip format (tripapp/1) — see SCHEMA.md
  const A = x => (Array.isArray(x) ? x : []);
  const Sx = x => (x == null ? '' : typeof x === 'object' ? '' : String(x));
  const N = x => {
    const n = typeof x === 'number' ? x : parseFloat(String(x ?? '').replace(',', '.'));
    return isFinite(n) ? n : null;
  };
  const sec = x =>
    typeof x === 'string'
      ? {h: x, items: [], note: ''}
      : {h: Sx(x?.h), items: A(x?.items).map(Sx).filter(Boolean), note: Sx(x?.note)};
  const MODES = ['', 'train', 'metro', 'tram', 'bus', 'walk', 'flight', 'ferry', 'car', 'cable'];
  const place = p =>
    p && typeof p === 'object'
      ? Sx(p.name) || N(p.lat) != null
        ? {name: Sx(p.name), lat: N(p.lat), lon: N(p.lon), ...(p.o ? {o: Sx(p.o)} : {})} // (o: its first name, before the ready trip was put in another language)
        : null
      : typeof p === 'string' && p.trim()
        ? {name: p.trim(), lat: null, lon: null}
        : null;
  // hours are always 24-hour, also in a trip that somebody else wrote with «7:30 PM»
  const H24 = s => TCClock.h24(s);
  const normRow = r => {
    const mode = MODES.includes(r?.mode) ? r.mode : '';
    return {
      t: H24(Sx(r?.t)),
      what: H24(Sx(r?.what)),
      how: H24(Sx(r?.how)),
      move: r?.move != null ? !!r.move : !!mode && mode !== 'walk',
      mode,
      from: place(r?.from),
      to: place(r?.to),
      via: A(r?.via).map(place).filter(Boolean),
      geom: Sx(r?.geom),
      approx: !!r?.approx,
      // seen only from outside: yes / no by the traveller; missing = read from the words of the row (f-hours.js)
      ...(typeof r?.outside === 'boolean' ? {outside: r.outside} : {})
    };
  };
  const DEFAULT_CATS = () => [
    {id: 'food', name: tr('Φαγητό'), plan: 0},
    {id: 'move', name: tr('Μεταφορές'), plan: 0},
    {id: 'stay', name: tr('Διαμονή'), plan: 0},
    {id: 'see', name: tr('Αξιοθέατα'), plan: 0},
    {id: 'misc', name: tr('Διάφορα'), plan: 0}
  ];
  const normDay = d => ({
    date: Sx(d?.date).slice(0, 10),
    title: Sx(d?.title),
    ...(d?.pics?.q ? {pics: {of: Sx(d.pics.of), q: Sx(d.pics.q)}} : {}), // (the first title: its photos are searched with it)
    route: Sx(d?.route),
    how: Sx(d?.how),
    country: Sx(d?.country),
    night: Sx(d?.night),
    stay: d?.stay == null || d?.stay === '' ? null : /^\d+$/.test(String(d.stay)) ? +d.stay : Sx(d.stay),
    checkin: N(d?.checkin),
    pass: !!d?.pass,
    passInfo: Sx(d?.passInfo),
    ticket: Sx(d?.ticket),
    tags: A(d?.tags).map(Sx).filter(Boolean),
    wake: H24(Sx(d?.wake)),
    leave: H24(Sx(d?.leave)),
    sleep: H24(Sx(d?.sleep)),
    rows: A(d?.rows).map(normRow),
    meals: A(d?.meals).map(m => ({h: Sx(m?.h), t: Sx(m?.t), sub: Sx(m?.sub)})),
    foodBudget: N(d?.foodBudget),
    sections: A(d?.sections).map(sec),
    cost: Sx(d?.cost),
    wrong: Sx(d?.wrong)
  });
  // Every item of a list has a name of its own, so that its tick stays with it when a list or the item is written differently, and two items
  // with the same words are two. It is made of the words the item had when it was first seen: the same on every phone
  const itemId = s => {
    // (never to change: the ticks are kept by it)
    let a = 0x811c9dc5,
      b = 0x9747b28c;
    for (const c of s) {
      a = Math.imul(a ^ c.codePointAt(0), 0x01000193);
      b = Math.imul(b ^ c.codePointAt(0), 0x5bd1e995) ^ (b >>> 13);
    }
    return 'i' + (a >>> 0).toString(36).padStart(7, '0') + (b >>> 0).toString(36);
  };
  function itemIds(L) {
    const used = new Set(),
      each = f => A(L).forEach(l => l.groups.forEach((g, gi) => g.items.forEach(it => f(it, l, gi))));
    each(it => (used.has(it.id) ? delete it.id : it.id && used.add(it.id)));
    each((it, l, gi) => {
      for (let n = 1; !it.id; n++) {
        const id = itemId([l.name, gi, it.t, n].join('|'));
        if (!used.has(id)) used.add((it.id = id));
      }
    });
  }
  const tickKey = (l, it, date) => (l.daily ? date + '|' : '') + it.id;
  const ticked = (l, it, date, C = checks) => {
    const k = tickKey(l, it, date);
    return k in C ? !!C[k] : !!it.done;
  };
  // until 0.5.10.1 a tick was kept by «name of the list|place of the group|words»: it moves to the item. A list that was renamed since then had
  // lost them: they are found again when only one item fits
  function oldTicks(T, C) {
    const olds = Object.keys(C).filter(k => /\|\d+\|/.test(k));
    if (!olds.length) return false;
    const at = new Map(),
      add = (k, x) => at.set(k, [...(at.get(k) || []), x]);
    T.lists.forEach(l => l.groups.forEach((g, gi) => g.items.forEach(it => add(l.name + '|' + gi + '|' + it.t, [l, it]))));
    const names = T.lists.map(l => l.name);
    let moved = false;
    olds.forEach(k => {
      const m = /^(.*?)\|(?:(\d{4}-\d\d-\d\d)\|)?(\d+)\|([^]*)$/.exec(k);
      if (!m) return;
      const [, name, date, gi, t] = m;
      let L = (at.get(`${name}|${gi}|${t}`) || []).filter(([l]) => !!l.daily === !!date);
      if (!L.length && !names.includes(name)) {
        const F = T.lists.filter(l => !!l.daily === !!date && l.groups[gi]?.items.some(it => it.t === t));
        if (F.length === 1) L = F[0].groups[gi].items.filter(it => it.t === t).map(it => [F[0], it]);
        L = L.filter(([l, it]) => !(tickKey(l, it, date) in C) && !(`${l.name}|${date ? date + '|' : ''}${gi}|${t}` in C));
      }
      if (!L.length) return;
      L.forEach(([l, it]) => {
        const n = tickKey(l, it, date);
        if (!(n in C)) C[n] = C[k];
      });
      delete C[k];
      moved = true;
    });
    return moved;
  }
  const picsOf = d => txt((d.pics?.of === d.title && d.pics.q) || d.title || d.route);
  // raw: keep it as a partial trip (for merging) — no defaults, stay names unresolved
  function norm(j, raw) {
    j = j && typeof j === 'object' && !Array.isArray(j) ? j : {};
    const P = j.pass && typeof j.pass === 'object' ? j.pass : null,
      B = j.budget || {},
      SO = j.sos || {};
    const t = {
      schema: 'tripapp/1',
      title: Sx(j.title).trim() || (raw ? '' : tr('Ταξίδι')),
      sub: Sx(j.sub),
      people: A(j.people)
        .map(Sx)
        .map(x => x.trim())
        .filter(Boolean)
        .slice(0, 20),
      currency: /^[A-Z]{3}$/.test(j.currency) ? j.currency : raw ? '' : 'EUR',
      pass: P
        ? {
            name: Sx(P.name),
            ref: Sx(P.ref),
            valid: Sx(P.valid),
            days: N(P.days),
            note: Sx(P.note),
            reminder: Sx(P.reminder)
          }
        : null,
      tickets: A(j.tickets).map(x => ({title: Sx(x?.title), when: Sx(x?.when), code: Sx(x?.code), note: Sx(x?.note)})),
      stays: A(j.stays).map(x => ({
        name: Sx(x?.name),
        city: Sx(x?.city),
        nights: Sx(x?.nights),
        addr: Sx(x?.addr),
        phone: Sx(x?.phone),
        code: Sx(x?.code),
        checkin: Sx(x?.checkin),
        kitchen: Sx(x?.kitchen),
        cost: Sx(x?.cost),
        lat: N(x?.lat),
        lon: N(x?.lon),
        // from the booking of a stay (f-bookstay.js), only when there is something
        ...(Sx(x?.room) ? {room: Sx(x.room)} : {}),
        ...(Sx(x?.terms) ? {terms: Sx(x.terms)} : {}),
        ...(N(x?.dep?.amt) > 0 ? {dep: {amt: N(x.dep.amt), cur: /^[A-Z]{3}$/.test(x.dep.cur) ? x.dep.cur : Sx(j.currency) || 'EUR', by: /^\d{4}-\d\d-\d\d$/.test(x.dep.by) ? x.dep.by : '', paid: !!x.dep.paid, rem: !!x.dep.rem}} : {})
      })),
      days: A(j.days).map(normDay),
      budget: {
        reserve: N(B.reserve) || 0,
        note: Sx(B.note),
        cats: A(B.cats).map((c, i) => ({
          id: Sx(c?.id) || 'c' + i + uid(),
          name: Sx(c?.name) || tr('Κατηγορία'),
          plan: N(c?.plan) || 0
        }))
      },
      lists: A(j.lists).map(l => ({
        name: Sx(l?.name) || tr('Λίστα'),
        daily: !!l?.daily,
        note: Sx(l?.note),
        groups: A(l?.groups).map(g => ({
          h: Sx(g?.h),
          w: Sx(g?.w),
          items: A(g?.items)
            .map(it => (typeof it === 'string' ? {t: it, done: false} : {t: Sx(it?.t), done: !!it?.done, ...(/^i[a-z0-9]{4,20}$/.test(it?.id) ? {id: it.id} : {})}))
            .filter(it => it.t)
        })),
        info: A(l?.info).map(sec)
      })),
      transport: A(j.transport).map(sec),
      info: A(j.info).map(sec),
      sos: {
        number: Sx(SO.number) || (raw ? '' : '112'),
        text: Sx(SO.text),
        home: Sx(SO.home),
        calls: A(SO.calls).map(c => ({label: Sx(c?.label), tel: Sx(c?.tel)})),
        embassies: A(SO.embassies).map(e => ({
          country: Sx(e?.country),
          who: Sx(e?.who),
          when: Sx(e?.when),
          addr: Sx(e?.addr),
          tel: Sx(e?.tel),
          sos: Sx(e?.sos)
        })),
        blocks: A(SO.blocks).map(sec)
      }
    };
    if (raw) return t;
    // which ready trip it is, and in what language
    if (typeof j.lib?.id === 'string' && /^(el|en|es|de|it)$/.test(j.lib.lang)) t.lib = {id: j.lib.id, lang: j.lib.lang};
    if (!t.budget.cats.length) t.budget.cats = DEFAULT_CATS();
    let prev = null;
    t.days.forEach(d => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || isNaN(new Date(d.date + 'T12:00')))
        d.date = prev ? addDays(prev, 1) : today();
      prev = d.date;
      if (typeof d.stay === 'string') {
        const k = d.stay.toLowerCase();
        const i = t.stays.findIndex(s => s.name.toLowerCase() === k);
        d.stay = i < 0 ? null : i;
      }
      if (d.stay != null && !(d.stay >= 0 && d.stay < t.stays.length)) d.stay = null;
    });
    t.days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    itemIds(t.lists);
    return t;
  }

  // Accepts a file or an AI answer: finds the JSON object even with text or ``` around it.
  function parseTripText(s) {
    s = String(s || '')
      .replace(/^\uFEFF/, '')
      .trim();
    const a = s.indexOf('{'),
      b = s.lastIndexOf('}');
    // the end is missing (a download that stopped, half an answer): more is opened than closed
    let deep = 0,
      q = false;
    for (let i = a; a >= 0 && i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '\\') i++;
        else if (c === '"') q = false;
      } else if (c === '"') q = true;
      else if (c === '{' || c === '[') deep++;
      else if ((c === '}' || c === ']') && !--deep) break;
    }
    if (a >= 0 && deep > 0)
      throw new Error(tr('Το αρχείο είναι κομμένο: λείπει το τέλος του. Κατέβασέ το ή ζήτησέ το ξανά. Δεν άλλαξε τίποτα.'));
    if (a < 0 || b < a)
      throw new Error(
        tr('Δεν βρέθηκαν δεδομένα ταξιδιού. Πρέπει να υπάρχει κείμενο που ξεκινά με { και τελειώνει με }.')
      );
    const j = s.slice(a, b + 1);
    let o;
    try {
      o = JSON.parse(j);
    } catch (e) {
      try {
        o = JSON.parse(j.replace(/,\s*([}\]])/g, '$1'));
      } catch (e2) {
        window.TCLog?.log('import', e.message);
        throw new Error(tr('Το κείμενο δεν διαβάζεται: κάτι λείπει ή περισσεύει. Αν είναι από AI, ζήτα του «Δώσε μου μόνο το JSON, ολόκληρο».'));
      }
    }
    if (o && (o.overview || o.sched) && !o.schema)
      throw new Error(tr('Αυτό είναι αρχείο του παλιού πρωτοτύπου. Χρησιμοποίησε το αρχείο που βγάζει το to_app.py.'));
    return o;
  }

  function mergeSecs(a, b) {
    b.forEach(s => {
      const e = a.find(x => x.h.toLowerCase() === s.h.toLowerCase());
      if (e) {
        s.items.forEach(it => {
          if (!e.items.includes(it)) e.items.push(it);
        });
        if (s.note) e.note = s.note;
      } else a.push(s);
    });
  }
  const fill = (a, b) => {
    for (const k in b) if (b[k] !== '' && b[k] != null) a[k] = b[k];
  };
  // Adds a partial trip (raw) into an existing one. Same date = same day; same name = same stay/list.
  function merge(base, add) {
    const b = JSON.parse(JSON.stringify(base));
    if (add.sub && !b.sub) b.sub = add.sub;
    (add.people || []).forEach(n => {
      if (!b.people.some(x => x.toLowerCase() === n.toLowerCase())) b.people.push(n);
    });
    if (add.pass) {
      b.pass = b.pass || {name: '', ref: '', valid: '', days: null, note: '', reminder: ''};
      fill(b.pass, add.pass);
    }
    const map = {};
    add.stays.forEach((s, i) => {
      let j = s.name ? b.stays.findIndex(x => x.name.toLowerCase() === s.name.toLowerCase()) : -1;
      if (j < 0) {
        b.stays.push(s);
        j = b.stays.length - 1;
      } else fill(b.stays[j], s);
      map[i] = j;
    });
    add.days.forEach(d => {
      if (typeof d.stay === 'number') d.stay = map[d.stay] ?? null;
      else if (typeof d.stay === 'string') {
        const j = b.stays.findIndex(x => x.name.toLowerCase() === d.stay.toLowerCase());
        d.stay = j < 0 ? null : j;
      }
      const e = d.date && b.days.find(x => x.date === d.date);
      if (!e) {
        if (d.date) b.days.push(d);
        return;
      }
      [
        'title',
        'route',
        'how',
        'country',
        'night',
        'passInfo',
        'ticket',
        'wake',
        'leave',
        'sleep',
        'cost',
        'wrong'
      ].forEach(k => {
        if (d[k]) e[k] = d[k];
      });
      ['checkin', 'foodBudget', 'stay'].forEach(k => {
        if (d[k] != null) e[k] = d[k];
      });
      if (d.pass) e.pass = true;
      if (d.rows.length) e.rows = d.rows;
      if (d.meals.length) e.meals = d.meals;
      e.tags = [...new Set([...e.tags, ...d.tags])];
      mergeSecs(e.sections, d.sections);
    });
    add.tickets.forEach(x => {
      const e = b.tickets.find(y => y.title && y.title === x.title);
      e ? fill(e, x) : b.tickets.push(x);
    });
    if (add.budget.reserve) b.budget.reserve = add.budget.reserve;
    if (add.budget.note) b.budget.note = add.budget.note;
    add.budget.cats.forEach(c => {
      const e = b.budget.cats.find(x => x.id === c.id || x.name.toLowerCase() === c.name.toLowerCase());
      if (e) {
        if (c.plan) e.plan = c.plan;
      } else b.budget.cats.push(c);
    });
    add.lists.forEach(l => {
      const e = b.lists.find(x => x.name.toLowerCase() === l.name.toLowerCase());
      if (!e) {
        b.lists.push(l);
        return;
      }
      if (l.note) e.note = l.note;
      l.groups.forEach(g => {
        const eg = e.groups.find(x => x.h.toLowerCase() === g.h.toLowerCase());
        if (!eg) {
          e.groups.push(g);
          return;
        }
        g.items.forEach(it => {
          if (!eg.items.some(x => x.t === it.t)) eg.items.push(it);
        });
      });
      mergeSecs(e.info, l.info);
    });
    mergeSecs(b.transport, add.transport);
    mergeSecs(b.info, add.info);
    if (add.sos.number) b.sos.number = add.sos.number;
    if (add.sos.text) b.sos.text = add.sos.text;
    if (add.sos.home) b.sos.home = add.sos.home;
    add.sos.calls.forEach(c => {
      if (c.tel && !b.sos.calls.some(x => telOf(x.tel) === telOf(c.tel))) b.sos.calls.push(c);
    });
    add.sos.embassies.forEach(x => {
      const e = b.sos.embassies.find(y => y.who.toLowerCase() === x.who.toLowerCase());
      e ? fill(e, x) : b.sos.embassies.push(x);
    });
    mergeSecs(b.sos.blocks, add.sos.blocks);
    return norm(b);
  }

  // ================= trips
  /* the expenses of a trip. When what is kept is damaged (not a list, empty places, amounts that are no numbers) the good ones are used
     and the original value stays, as it was, in tc.expbad.<id> */
  const goodExp = e => !!e && typeof e === 'object' && Number.isFinite(e.amt) && Math.abs(e.amt) < MAXAMT && !!e.id;
  function readExp(id, fix) {
    const k = 'tc.exp.' + id;
    let raw = null,
      v = [];
    try {
      raw = localStorage.getItem(k);
      v = raw == null ? [] : JSON.parse(raw);
    } catch (e) {
      v = null;
    }
    if (Array.isArray(v) && v.every(goodExp)) return v;
    const L = (v && typeof v === 'object' ? Object.values(v) : [])
      .filter(e => e && typeof e === 'object')
      .map(e => ({...e, id: Sx(e.id) || uid(), amt: typeof e.amt === 'string' ? TCNum(e.amt) : e.amt, date: Sx(e.date), memo: Sx(e.memo), ts: +e.ts || 0}))
      .filter(goodExp);
    if (fix) {
      try {
        if (localStorage.getItem('tc.expbad.' + id) == null) localStorage.setItem('tc.expbad.' + id, raw);
        localStorage.setItem(k, JSON.stringify(L)); // (only after the copy is safe)
        window.TCLog?.log('store', `${k}: ${L.length} good`);
        setTimeout(() => toast(tr('Κάποια έξοδα ήταν χαλασμένα. Κράτησα όσα διαβάζονται, και αντίγραφο από όλα.')), 1500);
      } catch (e) {}
    }
    return L;
  }
  function openTrip(id) {
    const t = S.get('tc.trip.' + id, null);
    if (!t) return false;
    T = norm(t);
    curId = id;
    S.set('tc.cur', id);
    exp = readExp(id, true);
    checks = S.get('tc.chk.' + id, {});
    if (oldTicks(T, checks)) S.set('tc.chk.' + id, checks);
    SHARE.forEach(p => look(p + id));
    CUR = T.currency;
    list = 0;
    mDay = null;
    const i = dayIdx();
    sel = i >= 0 ? i + 1 : T.days.length && today() > T.days[T.days.length - 1].date ? T.days.length : 1;
    return true;
  }
  function saveTrip() {
    if (!T) return true;
    if (localStorage.getItem('tc.trip.' + curId) == null && seen.get('tc.trip.' + curId)) return otherTab(), false; // (deleted in another tab)
    itemIds(T.lists);
    meet('tc.trip.' + curId, T);
    window.TCChange?.rekey(curId, T); // what is kept by the place of a row follows the row
    if (!S.set('tc.trip.' + curId, T)) return false;
    const e = trips.find(x => x.id === curId);
    if (e) {
      e.title = T.title;
      e.from = T.days[0]?.date || '';
      e.to = T.days[T.days.length - 1]?.date || '';
    }
    if (!S.set('tc.trips', trips)) return false;
    hook('saved');
    return true;
  }
  let saveT;
  const saveSoon = () => {
    clearTimeout(saveT);
    saveT = setTimeout(saveTrip, 300);
  };
  const flush = () => {
    if (saveT) {
      clearTimeout(saveT);
      saveT = null;
      saveTrip();
    }
  };
  // the id of the new trip, or null: it did not fit and nothing of it was kept
  function createTrip(t) {
    const id = uid();
    const done = atomic(() => {
      trips.push({id, title: t.title});
      if (S.set('tc.trip.' + id, t) && S.set('tc.trips', trips)) openTrip(id) && saveTrip();
    });
    return done ? id : null;
  }
  function removeTrip(id) {
    hook('removed', id);
    ['trip', 'exp', 'expbad', 'chk', 'draft', 'spot'].forEach(k => S.del('tc.' + k + '.' + id));
    trips = trips.filter(x => x.id !== id);
    S.set('tc.trips', trips);
    if (curId === id) {
      T = null;
      curId = null;
      S.del('tc.cur');
      if (trips[0]) openTrip(trips[0].id);
    }
  }
  function blankTrip() {
    return norm({
      title: tr('Νέο ταξίδι'),
      days: [{date: today()}],
      lists: [
        {
          name: tr('Κάθε βράδυ'),
          daily: true,
          groups: [
            {
              h: '',
              items: [
                tr('Σακίδιο έτοιμο για αύριο'),
                tr('Κινητό και power bank στη φόρτιση'),
                tr('Ξυπνητήρι για αύριο'),
                tr('Έξοδα της μέρας γραμμένα'),
                tr('Μήνυμα στο σπίτι ότι έφτασες')
              ]
            }
          ]
        }
      ]
    });
  }

  // ================= day logic
  const dayIdx = () => (T ? T.days.findIndex(d => d.date === today()) : -1);
  const curDay = () => {
    const i = dayIdx();
    return i >= 0 ? i : Math.max(0, Math.min(sel - 1, T.days.length - 1));
  };
  function passNo(i) {
    if (!T.days[i]?.pass) return 0;
    let n = 0;
    for (let k = 0; k <= i; k++) if (T.days[k].pass) n++;
    return n;
  }
  function statusLine() {
    if (!T.days.length) return T.sub;
    const s = T.days[0].date,
      e = T.days[T.days.length - 1].date,
      t = today();
    if (t < s) {
      const n = dayDiff(t, s);
      return n === 1 ? tr('Φεύγεις αύριο') : tr('Φεύγεις σε ') + n + tr(' μέρες');
    }
    if (t > e) return tr('Το ταξίδι ολοκληρώθηκε');
    const i = dayIdx();
    return i >= 0 ? tr('Μέρα ') + (i + 1) + tr(' από ') + T.days.length : T.sub;
  }
  const empty = (msg, href, label) =>
    `<div class="empty"><p>${esc(msg)}</p>${href ? `<a class="btn pri" href="${href}">${esc(label)}</a>` : ''}</div>`;
  const secHtml = (s, tag = 'h3') =>
    `${s.h ? `<${tag} style="margin:14px 0 8px">${rich(s.h)}</${tag}>` : ''}${s.items.length ? `<ul class="plain">${s.items.map(x => `<li>${rich(x)}</li>`).join('')}</ul>` : ''}${s.note ? `<p class="muted">${rich(s.note)}</p>` : ''}`;

  // ================= Today
  function renderStrip() {
    $('#strip').innerHTML = T.days
      .map(
        (d, i) =>
          `<button type="button" data-d="${i + 1}" class="${d.pass ? 'pass' : ''}${d.date === today() ? ' now' : ''}" aria-pressed="${sel === i + 1}" aria-label="${tr('Μέρα')} ${i + 1}"><b>${i + 1}</b><small>${dm(d.date)}</small></button>`
      )
      .join('');
    centerDay();
  }
  // the chosen day in the middle of the strip. A screen that is still hidden has no width: route() asks again when it is shown
  function centerDay() {
    const s = $('#strip'),
      b = $('#strip [aria-pressed=true]');
    if (b && s.clientWidth)
      s.scrollLeft +=
        b.getBoundingClientRect().left - s.getBoundingClientRect().left - (s.clientWidth - b.offsetWidth) / 2;
  }
  let shownDay = null;
  // three photos of the day's places (Wikipedia / Wikimedia Commons), kept for offline use
  let photoTok = 0;
  async function dayPhotos(d, night) {
    if (!window.TCPhotos) return;
    const tok = ++photoTok,
      box = $('#dphotos');
    if (!box) return;
    // their three places, before they come (nothing moves when they do)
    box.innerHTML = '<a></a><a></a><a></a>';
    box.hidden = false;
    const none = () => {
      if (tok === photoTok) box.hidden = true;
    };
    const list = await TCPhotos.forDay(picsOf(d), night).catch(() => []);
    if (tok !== photoTok || !list.length) return none();
    const urls = (await Promise.all(list.map(x => TCPhotos.src(x.u))))
      .map((u, i) => u && {u, p: list[i].p})
      .filter(Boolean);
    if (tok !== photoTok || !urls.length) return none();
    box.innerHTML =
      urls
        .map(
          x =>
            `<a href="${esc(x.p)}" target="_blank" rel="noopener"><img src="${esc(x.u)}" alt="" loading="lazy"></a>`
        )
        .join('') + `<small>${tr('Φωτογραφίες: Wikipedia · Wikimedia Commons')}</small>`;
    box.querySelectorAll('img').forEach(i => i.addEventListener('error', () => i.parentNode.remove()));
    box.style.setProperty('--n', urls.length);
    box.hidden = false;
  }
  let photosPre = '';
  function prefetchPhotos() {
    if (!window.TCPhotos || !navigator.onLine || photosPre === curId) return;
    photosPre = curId;
    setTimeout(
      () =>
        T && // the trip may have been deleted meanwhile
        TCPhotos.prefetch(
          T.days.map(d => ({title: picsOf(d), night: d.night || T.stays[d.stay]?.city || ''}))
        ),
      4000
    );
  }
  // a title whose longest word is wider than its place gets smaller letters: no word (and no comma) goes to the next line by itself
  function whole(el) {
    if (!el) return;
    el.style.fontSize = '';
    el.style.overflowWrap = 'normal';
    const w = el.clientWidth,
      px = parseFloat(getComputedStyle(el).fontSize);
    if (w && el.scrollWidth > w) el.style.fontSize = Math.max(14, Math.floor((px * w) / el.scrollWidth)) + 'px';
    el.style.overflowWrap = '';
  }
  function renderToday() {
    if (!T.days.length) {
      $('#strip').innerHTML = '';
      $('#today').innerHTML = empty(tr('Δεν έχεις μέρες ακόμα.'), '#edit', tr('Πρόσθεσε μέρες'));
      return;
    }
    const i = sel - 1,
      d = T.days[i],
      st = d.stay != null ? T.stays[d.stay] : null;
    const anim = shownDay !== curId + '|' + sel;
    shownDay = curId + '|' + sel;
    const isToday = d.date === today();
    let cur = -1;
    if (isToday)
      d.rows.forEach((r, k) => {
        const w = window.TCTime?.when(i, k); // (in the hour of the station; 00:40 at the end is the next day)
        if (w && +w <= TCClock.now()) cur = k;
      });
    const tags = [];
    const pn = passNo(i);
    if (pn) tags.push(`<span class="tag inv">${tr('Μέρα πάσου')} ${pn}${T.pass?.days ? '/' + T.pass.days : ''}</span>`);
    d.tags.forEach(t => tags.push(`<span class="tag">${esc(t)}</span>`));
    if (d.checkin) tags.push(`<span class="tag">${tr('Check-in: πληρώνεις')} ${money(d.checkin)}</span>`);
    const night = d.night || st?.city || st?.name;
    if (night) tags.push(`<span class="tag">${tr('Κοιμάσαι:')} ${esc(night)}</span>`);
    let h = `<div class="dayhead${isToday ? ' today' : ''}${anim ? ' flip' : ''}"><div class="num">${sel}</div><div class="date">${tr('Μέρα')} ${sel}/${T.days.length} · ${wd(d.date)} ${dm(d.date)}${isToday ? tr(' · <em>σήμερα</em>') : ''}</div><h2>${rich(d.title || d.route || tr('Μέρα ') + sel)}</h2></div><div class="photos" id="dphotos" hidden></div>${slot('todayTop', d, i)}`;
    if (tags.length) h += `<div class="tags">${tags.join('')}</div>`;
    if (d.wake || d.leave || d.sleep)
      h += `<div class="clock"><div><small>${tr('Ξύπνημα')}</small><b>${esc(short(d.wake) || '—')}</b></div><div><small>${tr('Φεύγεις')}</small><b>${esc(short(d.leave) || '—')}</b></div><div><small>${tr('Ύπνος')}</small><b>${esc(short(d.sleep) || '—')}</b></div></div>`;
    if (pn && T.pass?.reminder)
      h += `<div class="sec" style="padding-bottom:0"><div class="note">${rich(T.pass.reminder)}</div></div>`;
    if (d.rows.length)
      h += `<div class="sec"><h3>${tr('Πρόγραμμα')}</h3><ul class="rows${anim ? ' stagger' : ''}">${d.rows.map((r, k) => `<li style="--i:${Math.min(k, 14)}" class="${k === cur ? 'now open' : ''}${isToday && k < cur ? ' done' : ''}"><button type="button" aria-expanded="${k === cur}"><span class="t">${rich(r.t)}</span><span>${rich(r.what)}${window.TCTimes?.tag(d, k) || ''}${window.TCHours?.tag(d, k) || ''}</span><span class="chev">${r.how ? '›' : ''}</span></button>${r.how ? `<div class="how"><div><div>${rich(r.how)}</div></div></div>` : ''}</li>`).join('')}</ul></div>`;
    else
      h += `<div class="sec"><p class="muted">${tr('Δεν υπάρχει πρόγραμμα για αυτή τη μέρα.')} <a href="#edit">${tr('Πρόσθεσε')}</a></p></div>`;
    h += slot('todayRows', d, i) + slot('todayMid', d, i);
    d.sections.forEach(s => {
      h += `<div class="sec">${s.h ? `<h3>${rich(s.h)}</h3>` : ''}${s.items.length ? `<ol class="steps">${s.items.map(x => `<li>${rich(x)}</li>`).join('')}</ol>` : ''}${s.note ? `<p class="muted">${rich(s.note)}</p>` : ''}</div>`;
    });
    if (d.meals.length || d.foodBudget)
      h += `<div class="sec"><h3>${tr('Φαγητό')} ${d.foodBudget ? `<span class="muted">~${money(d.foodBudget)}</span>` : ''}</h3><div class="meals">${d.meals.map(m => `<div><small>${esc(m.h)}</small><span>${rich(m.t)}${m.sub ? `<br><span class="muted">${rich(m.sub)}</span>` : ''}</span></div>`).join('')}</div></div>`;
    if (st) {
      const kv = [
        [tr('Διεύθυνση'), esc(st.addr)],
        [tr('Τηλέφωνο'), esc(st.phone)],
        [tr('Κράτηση'), esc(st.code)],
        [tr('Δωμάτιο'), rich(st.room)],
        ['Check-in', rich(st.checkin)],
        [tr('Προκαταβολή'), st.dep && window.TCBookStay ? (st.dep.paid ? tr('Πληρώθηκε') : `<b>${esc(window.TCBookStay.line(st))}</b>`) : ''],
        [tr('Όροι ακύρωσης'), rich(st.terms)],
        [tr('Κουζίνα'), rich(st.kitchen)],
        [tr('Κόστος'), rich(st.cost)]
      ].filter(x => x[1]);
      const q = [st.name, st.addr || st.city].filter(Boolean).join(', ');
      h += `<div class="sec"><h3>${tr('Απόψε')}</h3><div class="card"><h4>${esc(st.name || tr('Κατάλυμα'))}</h4><dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><div class="btns">${q ? `<a class="btn pri" href="${maps(q)}" target="_blank" rel="noopener" data-net>${tr('Χάρτης')}</a>` : ''}${telOf(st.phone).length > 5 ? `<a class="btn" href="tel:${telOf(st.phone)}">${tr('Κλήση')}</a>` : ''}${st.code ? `<button class="btn" type="button" data-copy="${esc(st.code)}">${tr('Αντιγραφή κράτησης')}</button>` : ''}</div></div></div>`;
    }
    if (d.wrong) h += `<div class="sec"><h3>${tr('Αν κάτι πάει στραβά')}</h3><p>${rich(d.wrong)}</p></div>`;
    if (d.cost) h += `<div class="sec"><h3>${tr('Έξοδα της μέρας')}</h3><p>${rich(d.cost)}</p></div>`;
    $('#today').innerHTML = h + '<div style="height:12px"></div>';
    whole($('#today .dayhead h2'));
    dayPhotos(d, night);
    hook('todayAfter', d, i);
  }

  // ================= Trains
  function renderPassbar() {
    const P = T.pass,
      pb = $('#passbar');
    pb.hidden = !P;
    if (!P) return;
    const pds = T.days.map((d, i) => [d, i]).filter(([d]) => d.pass);
    const info = [
      P.ref ? P.name : '',
      P.days ? trn(P.days, tr('{n} μέρα ταξιδιού'), tr('{n} μέρες ταξιδιού')) : '',
      P.valid ? tr('ισχύει ') + P.valid : ''
    ]
      .filter(Boolean)
      .join(' · ');
    pb.innerHTML =
      `<h2>${esc(P.ref ? tr('Πάσο ') + P.ref : P.name || tr('Πάσο'))}</h2><p>${esc(info)}${P.note ? (info ? '<br>' : '') + rich(P.note) : ''}</p>` +
      (pds.length
        ? `<div class="dots">${pds
            .map(([d], k) => {
              const key = 'pass:' + d.date;
              return `<button type="button" data-pass="${esc(key)}" aria-pressed="${!!checks[key]}" aria-label="${tr('Μέρα πάσου')} ${k + 1}, ${dm(d.date)}"><b>${k + 1}</b><small>${dm(d.date)}</small></button>`;
            })
            .join('')}</div><p style="margin:10px 0 0">${tr('Πάτα μια μέρα όταν την ενεργοποιήσεις στο πάσο.')}</p>`
        : tr('<p>Σημείωσε ποιες μέρες είναι μέρες πάσου από την Επεξεργασία.</p>'));
  }
  function renderTrains() {
    renderPassbar();
    const ti = dayIdx();
    $('#board').innerHTML = T.days
      .map((d, i) => {
        const pn = passNo(i),
          legs = d.rows.filter(r => r.move);
        const badge = pn
          ? `<span class="b inv">${tr('Πάσο')} ${pn}</span>`
          : d.tags[0]
            ? `<span class="b">${esc(d.tags[0])}</span>`
            : d.ticket
              ? tr('<span class="b">Εισιτήριο</span>')
              : '<span></span>';
        return `<li style="--i:${Math.min(i, 14)}" class="${i === ti ? 'today' : ''}"><button class="head" type="button" aria-expanded="false"><span class="d">${dm(d.date)}<small>${wd(d.date)}</small></span><span class="r">${/<a\b/.test(d.route || d.title) ? rich(d.route || d.title) : odText(txt(d.route || d.title) || tr('Μέρα ') + (i + 1), esc, true)}${d.how ? `<small>${rich(d.how)}</small>` : ''}</span>${badge}</button><div class="body"><div><div>
      ${pn && d.passInfo ? `<div class="note"><b>${tr('Μέρα πάσου')} ${pn}:</b> ${rich(d.passInfo)}</div>` : ''}
      ${d.ticket ? `<div class="note"><b>${tr('Πληρώνεις:')}</b> ${rich(d.ticket)}</div>` : ''}
      ${legs.length ? legs.map(r => `<div class="leg"><span class="t">${rich(r.t)}</span><div>${rich(r.what)}${window.TCTimes?.tag(d, d.rows.indexOf(r)) || ''}${r.how ? `<p>${rich(r.how)}</p>` : ''}</div></div>`).join('') : tr('<p class="muted">Καμία μετακίνηση σημειωμένη για αυτή τη μέρα.</p>')}
      <div class="btns"><a class="btn" href="#today" data-go="${i + 1}">${tr('Όλη η μέρα')} ${i + 1}</a></div></div></div></div></li>`;
      })
      .join('');
    let h = '';
    if (T.tickets.length)
      h += `<h3>${tr('Εισιτήρια και κρατήσεις')}</h3>${T.tickets
        .map(
          x =>
            `<div class="card"><h4>${rich(x.title)}</h4><dl class="kv">${[
              [tr('Πότε'), rich(x.when)],
              [tr('Κωδικός'), esc(x.code)],
              [tr('Σημείωση'), rich(x.note)]
            ]
              .filter(y => y[1])
              .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
              .join(
                ''
              )}</dl>${x.code ? `<div class="btns"><button class="btn small" type="button" data-copy="${esc(x.code)}">${tr('Αντιγραφή κωδικού')}</button></div>` : ''}</div>`
        )
        .join('')}`;
    T.transport.forEach(s => {
      h += secHtml(s);
    });
    $('#traintips').innerHTML = h;
  }

  // ================= motion helpers
  const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  function countTo(el, to) {
    const from = el._v ?? to;
    el._v = to;
    if (from === to || reduced()) {
      el.textContent = money(to);
      return;
    }
    const t0 = performance.now(),
      dur = 480;
    cancelAnimationFrame(el._raf);
    const step = t => {
      const k = Math.min(1, (t - t0) / dur),
        e = 1 - Math.pow(1 - k, 3);
      el.textContent = money(Math.round((from + (to - from) * e) * 100) / 100);
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }

  // ================= Money
  const catOf = id => T.budget.cats.find(c => c.id === id);
  // an expense whose category is gone is still money: it is seen under «Other»
  const catName = e => catOf(e.cat)?.name || tr('Άλλα'),
    strays = L => L.filter(e => !catOf(e.cat));
  let mDay = null; // day shown in Expenses (null = today / selected day)
  const mday = () => (mDay != null && mDay < T.days.length ? mDay : curDay());
  function saveExp(e) {
    exp.push(e);
    if (!S.set('tc.exp.' + curId, exp)) {
      exp.pop();
      return false;
    }
    renderMoney();
    window.TCMotion?.enter($(`#dlog [data-del="${e.id}"]`)?.closest('li'));
    return true;
  }
  let delAt = -Infinity; // (a page may be only an instant old at the first tap)
  function delExp(id) {
    const e = exp.find(x => x.id === id);
    if (!e) return;
    const trip = curId;
    let back = [];
    if (
      !atomic(() => {
        back = hook('expenseDeleted', e);
        exp = exp.filter(x => x.id !== id);
        S.set('tc.exp.' + curId, exp);
      })
    )
      return;
    delAt = performance.now();
    renderMoney();
    toast(tr('Το έξοδο σβήστηκε'), {label: tr('Αναίρεση'), run: () => undel(trip, e, back)});
  }
  // the expense returns with what belonged to it (receipt, reservation). In a group it returns as a new one: the friends may have
  // heard already that the old one is gone
  function undel(trip, e, back) {
    const here = curId === trip,
      L = here ? exp : readExp(trip);
    if (!S.get('tc.trip.' + trip, null) || L.some(x => x.id === e.id)) return;
    const n = S.get('tc.gid.' + trip, '') ? {...e, id: uid(), ts: TCClock.real()} : e;
    if (
      !atomic(() => {
        L.push(n);
        S.set('tc.exp.' + trip, L);
        back.forEach(f => typeof f === 'function' && f(n));
      })
    )
      return;
    renderMoney();
    toast(tr('Αναιρέθηκε'));
  }
  function setCheck(k, v) {
    const was = checks[k];
    checks[k] = v;
    if (!S.set('tc.chk.' + curId, checks)) checks[k] = was;
    renderPassbar();
  }
  // half an expense is kept (the phone may close the app while the camera or another app is open)
  let draftOf = null;
  function draft() {
    const amt = $('#amt').value,
      memo = $('#memo').value,
      x = Object.assign({}, ...hook('draft'));
    if (!curId) return;
    if (amt.trim() || memo.trim() || x.photo) S.set('tc.draft.' + curId, {amt, memo, cat: $('#cat').value, x});
    else S.del('tc.draft.' + curId);
  }
  ['input', 'change', 'click'].forEach(k => $('#addf').addEventListener(k, () => setTimeout(draft, 0)));
  function renderMoney() {
    renderMoney0();
    if (draftOf !== curId) {
      draftOf = curId;
      const d = S.get('tc.draft.' + curId, null);
      $('#amt').value = d?.amt || '';
      $('#memo').value = d?.memo || '';
      if (d?.cat && catOf(d.cat)) $('#cat').value = d.cat;
    }
    hook('money');
  }
  function renderMoney0() {
    const B = T.budget,
      plan = B.cats.reduce((a, c) => a + (+c.plan || 0), 0),
      lim = plan + (+B.reserve || 0);
    const tot = exp.reduce((a, e) => a + e.amt, 0);
    // the chosen day (‹ ›), then the whole trip
    const mi = mday(),
      md = T.days[mi],
      dDate = md?.date || today(),
      dTot = exp.filter(e => e.date === dDate).reduce((a, e) => a + e.amt, 0);
    const dExp = exp.filter(e => e.date === dDate).sort((a, b) => a.ts - b.ts);
    $('#mday').innerHTML = md
      ? `<b>${pad(mi + 1)}</b><span><small>${wd(md.date)} ${dm(md.date)}${md.date === today() ? ' · ' + tr('σήμερα') : ''}</small>${esc(txt(md.title || md.route) || tr('Μέρα') + ' ' + (mi + 1))}</span>`
      : '';
    $('#mday').classList.toggle('now', md?.date === today());
    $$('[data-mstep]').forEach(b => {
      b.disabled = +b.dataset.mstep < 0 ? mi <= 0 : mi >= T.days.length - 1;
    });
    countTo($('#spent'), dTot);
    // the day's real expenses: total, per category, and each one
    $('#spentof').textContent = dExp.length
      ? [...B.cats.map(c => [c.name, dExp.filter(e => e.cat === c.id).reduce((a, e) => a + e.amt, 0)]), [tr('Άλλα'), strays(dExp).reduce((a, e) => a + e.amt, 0)]]
          .filter(x => x[1])
          .map(([n, v]) => `${n} ${money(v)}`)
          .join(' · ')
      : tr('Κανένα έξοδο αυτή τη μέρα.');
    $('#dlog').innerHTML = dExp
      .map(
        e =>
          `<li><span>${esc(catName(e))}${e.memo ? ' · ' + esc(e.memo) : ''}${slot('expRow', e)}</span><b>${money(e.amt)}</b><button type="button" data-del="${esc(e.id)}" aria-label="${tr('Διαγραφή')}">×</button></li>`
      )
      .join('');
    countTo($('#tripsum'), tot);
    $('#tripof').textContent = lim
      ? `${tr('από')} ${money(plan)} budget${B.reserve ? ' + ' + money(B.reserve) + tr(' αποθεματικό') : ''} ${tr('· μένουν')} ${money(lim - tot)}`
      : tr('Δεν έχεις ορίσει budget. Βάλε ποσά στις κατηγορίες από την Επεξεργασία.');
    const tb = $('#tripbar');
    tb.style.width = (lim ? Math.min(100, (tot / lim) * 100) : 0) + '%';
    const within = !!plan && tot > 0 && tot <= plan;
    tb.className = plan && tot > plan ? 'over' : within ? 'okb' : '';
    if (within) $('#tripof').insertAdjacentHTML('beforeend', `<b class="okt in">${window.TCWin.svg('ok', 'gtk')}${tr('μέσα στο budget')}</b>`);
    const cv = $('#cat').value;
    $('#cat').innerHTML = B.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    if (cv && catOf(cv)) $('#cat').value = cv;
    const catRow = (name, s, goal) =>
      `<li><div class="top"><b>${esc(name)}</b><span>${money(s)}${goal ? ' / ' + money(goal) : ''}</span></div>${goal ? `<div class="bar"><i class="${s > goal ? 'over' : ''}" style="width:${Math.min(100, (s / goal) * 100)}%"></i></div>` : ''}</li>`;
    $('#cats').innerHTML = B.cats
      .map(c =>
        catRow(
          c.name,
          exp.filter(e => e.cat === c.id).reduce((a, e) => a + e.amt, 0),
          +c.plan || 0
        )
      )
      .concat(strays(exp).length ? catRow(tr('Άλλα'), strays(exp).reduce((a, e) => a + e.amt, 0), 0) : [])
      .join('');
    $('#prepaid').innerHTML = rich(B.note);
    const by = {};
    exp
      .slice()
      .sort((a, b) => b.ts - a.ts)
      .forEach(e => {
        (by[e.date] ??= []).push(e);
      });
    $('#log').innerHTML =
      Object.keys(by)
        .sort()
        .reverse()
        .map(k => {
          const s = by[k].reduce((a, e) => a + e.amt, 0),
            di = T.days.findIndex(d => d.date === k),
            day = T.days[di];
          const fd = by[k].filter(e => e.cat === 'food').reduce((a, e) => a + e.amt, 0);
          return (
            `<h5>${di >= 0 ? tr('Μέρα ') + (di + 1) + ' · ' : ''}${wd(k)} ${dm(k)} · ${money(s)}${day?.foodBudget ? ` ${tr('· φαγητό')} ${money(fd)} / ~${money(day.foodBudget)}` : ''}</h5>` +
            by[k]
              .map(
                e =>
                  `<li><span>${esc(catName(e))}${e.memo ? ' · ' + esc(e.memo) : ''}${slot('expRow', e)}</span><b>${money(e.amt)}</b><button type="button" data-del="${esc(e.id)}" aria-label="${tr('Διαγραφή')}">×</button></li>`
              )
              .join('')
          );
        })
        .join('') || tr('<li style="display:block;border:0;color:var(--mut);padding:12px 0">Ακόμα κανένα έξοδο.</li>');
    $('#expcsv').hidden = !exp.length;
    const d = T.days[mday()],
      st = d && d.stay != null ? T.stays[d.stay] : null;
    const q = [];
    if (d?.checkin && catOf('stay')) q.push({amt: d.checkin, cat: 'stay', memo: 'Check-in ' + (st?.name || '')});
    [
      {cat: 'food', memo: tr('Σούπερ μάρκετ')},
      {cat: 'move', memo: tr('Μετρό/λεωφορείο')},
      {cat: 'food', memo: tr('Καφές/φαγητό')}
    ].forEach(x => {
      if (catOf(x.cat)) q.push({amt: null, ...x});
    });
    $('#quick').innerHTML = q
      .map(
        (x, i) =>
          `<button type="button" data-q="${i}">${esc(x.memo.length > 26 ? x.memo.slice(0, 26) + '…' : x.memo)}${x.amt ? ' ' + money(x.amt) : ''}</button>`
      )
      .join('');
    $('#quick').q = q;
  }
  function expCsv() {
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const rows = [
      [tr('Ημερομηνία'), tr('Κατηγορία'), tr('Σημείωση'), tr('Ποσό'), tr('Νόμισμα')].map(q).join(',')
    ].concat(
      exp
        .slice()
        .sort((a, b) => a.ts - b.ts)
        .map(e => [e.date, catName(e), e.memo, String(e.amt).replace('.', ','), CUR].map(q).join(','))
    );
    shareFile(fileName(T.title + tr(' έξοδα'), 'csv'), '\uFEFF' + rows.join('\r\n'), 'text/csv');
  }

  // ================= Lists
  function renderLists() {
    const L = T.lists;
    if (!L.length) {
      $('#seg').innerHTML = '';
      $('#seg').hidden = true;
      $('#lists').innerHTML = slot('listsTop') + empty(tr('Δεν έχεις λίστες ακόμα.'), '#edit', tr('Φτιάξε λίστα'));
      return;
    }
    $('#seg').hidden = false;
    if (list >= L.length) list = 0;
    $('#seg').innerHTML = L.map(
      (l, i) => `<button type="button" data-l="${i}" aria-pressed="${i === list}">${esc(l.name)}</button>`
    ).join('');
    const l = L[list],
      di = curDay(),
      d = T.days[di];
    itemIds(L);
    const on1 = d?.date || today();
    let h = l.daily
      ? `<p class="muted">${tr('Για τη μέρα')} ${di + 1}${d ? ' (' + wd(d.date) + ' ' + dm(d.date) + ')' : ''}${tr('. Ξεκινάει από την αρχή κάθε μέρα.')}</p>`
      : '';
    h += l.groups
      .map((g, gi) => {
        const keys = g.items.map(it => tickKey(l, it, on1)),
          on = g.items.map(it => ticked(l, it, on1));
        const done = on.filter(Boolean).length;
        return (
          (g.h || g.w || l.groups.length > 1
            ? `<div class="grp"><h4>${esc(g.h)}</h4><small>${esc(g.w || done + '/' + g.items.length)}${done === g.items.length ? window.TCWin.svg('ok', 'gtk') : ''}</small></div>`
            : '') +
          `<ul class="chk">${g.items.map((it, k) => `<li><label><input type="checkbox" data-k="${esc(keys[k])}" ${on[k] ? 'checked' : ''}><svg class="tk" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M4.5 12.5l5 5L19.5 7"/></svg><span>${rich(it.t)}</span></label></li>`).join('')}</ul>`
        );
      })
      .join('');
    if (l.note) h += `<div class="note">${rich(l.note)}</div>`;
    l.info.forEach(s => {
      h += secHtml(s, 'h4');
    });
    $('#lists').innerHTML = slot('listsTop') + h;
  }

  // ================= SOS
  function renderSos() {
    renderSos0();
    hook('sos');
  }
  function renderSos0() {
    const O = T.sos;
    $('#sostop').innerHTML =
      `<div class="n">${esc(O.number)}</div><p>${rich(O.text || (O.number === '112' ? tr('Αριθμός έκτακτης ανάγκης σε όλη την Ευρώπη και σε πολλές άλλες χώρες, δωρεάν. Αλλού ισχύει ο τοπικός αριθμός (π.χ. 911 σε ΗΠΑ και Καναδά, 000 στην Αυστραλία, 119 στην Ιαπωνία)· βάλ’ τον στην Επεξεργασία.') : tr('Αριθμός έκτακτης ανάγκης. Πες πού είσαι και τι έγινε.')))}</p><div class="btns"><a class="btn" href="tel:${telOf(O.number)}">${tr('Κλήση')} ${esc(O.number)}</a>${O.calls
        .filter(c => telOf(c.tel))
        .map(c => `<a class="btn o" href="tel:${telOf(c.tel)}">${esc(c.label)} ${esc(c.tel)}</a>`)
        .join('')}</div>`;
    const di = curDay(),
      d = T.days[di],
      c = (d?.country || '').toLowerCase().trim();
    const call = t => {
      const m = /\+?\d[\d ()-]{5,}\d/.exec(t || '');
      return m ? `<a class="btn" href="tel:${telOf(m[0])}">${esc(m[0].trim())}</a>` : '';
    };
    const em = c
      ? O.embassies.filter(e => {
          const k = e.country.toLowerCase().trim();
          return k && (c.includes(k) || k.includes(c));
        })
      : [];
    $('#embnow').innerHTML = em.length
      ? `<h3>${tr('Πρεσβεία για τη μέρα')} ${di + 1} (${esc(d.country)})</h3>` +
        em
          .map(
            e =>
              `<div class="card"><h4>${esc(e.who)}</h4><dl class="kv">${[
                [tr('Πότε'), e.when],
                [tr('Διεύθυνση'), e.addr],
                [tr('Τηλέφωνο'), e.tel],
                [tr('Εκτός ωραρίου'), e.sos]
              ]
                .filter(x => x[1])
                .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
                .join(
                  ''
                )}</dl><div class="btns">${call(e.tel)}${call(e.sos)}${e.addr ? `<a class="btn" href="${maps(e.who + ', ' + e.addr)}" target="_blank" rel="noopener" data-net>${tr('Χάρτης')}</a>` : ''}</div></div>`
          )
          .join('')
      : '';
    let h = O.blocks
      .map(
        b =>
          `<details><summary>${rich(b.h)}</summary><div>${b.items.length ? `<ol class="steps">${b.items.map(x => `<li><span>${rich(x)}</span></li>`).join('')}</ol>` : ''}${b.note ? `<p class="muted">${rich(b.note)}</p>` : ''}</div></details>`
      )
      .join('');
    if (T.stays.length)
      h += `<details><summary>${tr('Όλα τα καταλύματα')}</summary><div><div class="scroll"><table class="tbl"><tr><th>${tr('Νύχτες')}</th><th>${tr('Κατάλυμα')}</th><th>${tr('Τηλέφωνο')}</th><th>${tr('Κράτηση')}</th></tr>${T.stays.map(s => `<tr><td>${esc(s.nights)}</td><td>${esc(s.name)}</td><td>${esc(s.phone)}</td><td>${esc(s.code)}</td></tr>`).join('')}</table></div></div></details>`;
    if (O.embassies.length)
      h += `<details><summary>${tr('Όλες οι πρεσβείες')}</summary><div><div class="scroll"><table class="tbl"><tr><th>${tr('Χώρα')}</th><th>${tr('Αρχή')}</th><th>${tr('Τηλέφωνο')}</th><th>${tr('Έκτακτη')}</th></tr>${O.embassies.map(s => `<tr><td>${esc(s.country)}${s.when ? '<br><small>' + esc(s.when) + '</small>' : ''}</td><td>${esc(s.who)}</td><td>${esc(s.tel)}</td><td>${esc(s.sos)}</td></tr>`).join('')}</table></div></div></details>`;
    if (T.tickets.length || T.pass)
      h += `<details><summary>${tr('Εισιτήρια και πάσο')}</summary><div>${T.tickets.map(f => `<p style="font-size:15px;margin:0 0 8px"><b>${rich(f.title)}</b>${f.when ? '<br>' + rich(f.when) : ''}${f.code ? tr('<br>Κωδικός ') + esc(f.code) : ''}${f.note ? '<br>' + rich(f.note) : ''}</p>`).join('')}${T.pass ? `<p style="font-size:15px">${tr('Πάσο')} <b>${esc(T.pass.ref || T.pass.name)}</b>${T.pass.ref ? ' · ' + esc(T.pass.name) : ''}${T.pass.valid ? tr(' · ισχύει ') + esc(T.pass.valid) : ''}</p>` : ''}</div></details>`;
    h += T.info
      .map(
        b =>
          `<details><summary>${rich(b.h || tr('Πληροφορίες'))}</summary><div>${b.items.length ? `<ul class="plain">${b.items.map(x => `<li>${rich(x)}</li>`).join('')}</ul>` : ''}${b.note ? `<p class="muted">${rich(b.note)}</p>` : ''}</div></details>`
      )
      .join('');
    if (O.home) h += `<div class="sec"><p class="muted">${rich(O.home)}</p></div>`;
    $('#sosmore').innerHTML = h;
  }

  // ================= files: share / download
  const fileName = (t, ext) =>
    (String(t)
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'trip') +
    '.' +
    ext;
  async function shareFile(name, text, mime) {
    if (native) return TCFiles.share(new Blob([text], {type: mime}), name).catch(() => toast(tr('Δεν έγινε η κοινοποίηση')));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], {type: mime}));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function copyText(s) {
    try {
      await navigator.clipboard.writeText(s);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = s;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e2) {}
      ta.remove();
      return ok;
    }
  }

  // ================= Trips screen
  function renderTrips() {
    $('#triplist').innerHTML =
      trips
        .map(
          t =>
            `<li class="${t.id === curId ? 'cur' : ''}"><div><b>${esc(t.title)}</b><small>${t.from ? wd(t.from) + ' ' + dm(t.from) + (t.to && t.to !== t.from ? ' – ' + dm(t.to) : '') + ' · ' + t.from.slice(0, 4) : ''}${t.id === curId ? tr(' · ανοιχτό') : ''}</small></div>${t.id === curId ? '' : `<button class="btn small" type="button" data-trip="${esc(t.id)}">${tr('Άνοιγμα')}</button>`}</li>`
        )
        .join('') || tr('<li><span class="muted">Κανένα ταξίδι ακόμα.</span></li>');
    const go = (h, l, d) => `<a class="golink" href="${h}"><b>${l}</b><span>${d}</span></a>`;
    $('#tripacts').innerHTML =
      `<div class="btns"><a class="btn pri wide" href="#new">${tr('+ Νέο ταξίδι')}</a></div>` +
      (T
        ? `<h3 class="cap">${esc(T.title)}</h3>${go('#edit', tr('Επεξεργασία'), tr('Μέρες, πρόγραμμα, καταλύματα, εισιτήρια, budget.'))}${go('#ai-add', tr('Πρόσθεσε ή άλλαξε με AI'), tr('Γράψε τι θέλεις να μπει ή να αλλάξει.'))}${go('#import', tr('Πρόσθεσε από αρχείο'), tr('PDF, Word ή αρχείο ταξιδιού.'))}${go('#export', tr('Μοίρασέ το'), tr('PDF, αρχείο ή κείμενο για φίλους, χωρίς τα έξοδά σου.'))}<button class="golink" type="button" data-act="delete"><b>${tr('Διαγραφή')}</b><span>${tr('Μαζί με τα έξοδα και τις λίστες του.')}</span></button>`
        : '');
  }

  // ================= Import (file / paste / AI answer)
  const pending = {};
  function summary(t) {
    const n = t.days.length,
      f = t.days
        .map(d => d.date)
        .filter(Boolean)
        .sort();
    const parts = [
      n
        ? `${n} ${n === 1 ? tr('μέρα') : tr('μέρες')}${f.length ? ' (' + dm(f[0]) + (f.length > 1 ? '–' + dm(f[f.length - 1]) : '') + ')' : ''}`
        : '',
      t.stays.length ? `${t.stays.length} ${trn(t.stays.length, tr('κατάλυμα'), tr('καταλύματα'))}` : '',
      t.lists.length ? `${t.lists.length} ${trn(t.lists.length, tr('λίστα'), tr('λίστες'))}` : '',
      t.tickets.length ? `${t.tickets.length} ${trn(t.tickets.length, tr('εισιτήριο'), tr('εισιτήρια'))}` : '',
      t.pass ? tr('πάσο') : '',
      t.sos.embassies.length ? `${t.sos.embassies.length} ${trn(t.sos.embassies.length, tr('πρεσβεία'), tr('πρεσβείες'))}` : ''
    ].filter(Boolean);
    return parts.join(' · ');
  }
  function checkImport(id) {
    let j;
    try {
      j = parseTripText($('#' + id).value);
    } catch (e) {
      $('#' + id + '-res').innerHTML = `<div class="note err">${esc(TCNet.why(e))}</div>`;
      return;
    }
    offer(id, j);
  }
  // shows what was found and the "new trip" / "add to the open trip" buttons
  function offer(id, j, draft) {
    const res = $('#' + id + '-res'),
      add = location.hash === '#ai-add';
    const raw = norm(j, true),
      sm = summary(raw);
    if (!sm) {
      res.innerHTML = `<div class="note err">${draft ? tr('Δεν βρέθηκαν ημερομηνίες ή πρόγραμμα. Δοκίμασε «Με AI», που καταλαβαίνει ελεύθερο κείμενο.') : tr('Το κείμενο διαβάστηκε, αλλά δεν περιέχει μέρες, καταλύματα ή λίστες.')}</div>`;
      return;
    }
    pending[id] = j;
    const bNew = `<button class="btn ${add ? '' : 'pri'}" type="button" data-imp="new" data-src="${id}">${tr('Νέο ταξίδι')}</button>`;
    const bAdd = T
      ? `<button class="btn ${add ? 'pri' : ''}" type="button" data-imp="merge" data-src="${id}">${tr('Πρόσθεσε στο «')}${esc(T.title)}»</button>`
      : '';
    // what to do next is seen at once: the boxes above it make room
    $('#v-import').classList.toggle('got', id === 'imptext');
    res.innerHTML = `<div class="note ok"><b>${esc(raw.title || tr('Χωρίς τίτλο'))}</b><br>${esc(sm)}${draft ? tr('<br>Πρόχειρο: έλεγξέ το και συμπλήρωσέ το στην Επεξεργασία.') : ''}</div><div class="btns">${add ? bAdd + bNew : bNew + bAdd}</div>${T ? tr('<p class="muted">Η προσθήκη κρατά ό,τι έχεις ήδη: μέρες με την ίδια ημερομηνία ενημερώνονται, όλα τα άλλα προστίθενται.</p>') : ''}`;
    if (id === 'aitext') res.insertAdjacentHTML('beforeend', window.TCFlag?.line('trip') || '');
    setTimeout(() => res.scrollIntoView?.({behavior: reduced() ? 'auto' : 'smooth', block: 'center'}), 60);
  }
  function doImport(kind, id) {
    const j = pending[id];
    if (!j) return;
    flush();
    if (kind === 'new') {
      if (!createTrip(norm(j))) return; // (what was read is still on the screen)
      if (id === 'aitext') window.TCFlag?.trip(curId);
      toastOk(tr('Το ταξίδι δημιουργήθηκε'));
    } else {
      const ok = atomic(() => {
        T = merge(T, norm(j, true));
        CUR = T.currency;
        saveTrip();
      });
      if (!ok) return;
      toastOk(tr('Προστέθηκαν στο ταξίδι'));
    }
    if (id === 'aitext') {
      $('#aiwish').value = '';
      S.del('tc.draftai');
      TCGen.forget();
    }
    if (id !== 'voice') $('#' + id).value = '';
    $('#' + id + '-res').innerHTML = '';
    $('#v-import').classList.remove('got');
    delete pending[id];
    if (id === 'doctext') $('#docbox').hidden = true;
    sel = Math.min(sel, Math.max(1, T.days.length));
    renderAll();
    location.hash = '#today';
  }

  // ================= AI prompt (user pastes it into any free chatbot; the app calls no API)
  // i18n-off (sample data and prompts exist in both languages)
  const EXAMPLE = {
    schema: 'tripapp/1',
    title: 'Interrail καλοκαίρι',
    sub: 'Μιλάνο → Βιέννη',
    currency: 'EUR',
    pass: {
      name: 'Interrail Global Pass',
      ref: '',
      valid: '1/7–31/7',
      days: 7,
      note: '',
      reminder: 'Πρόσθεσε το τρένο στο My Trip πριν ανέβεις.'
    },
    tickets: [{title: 'Πτήση πήγαινε', when: '1/7 · 06:55 Αθήνα → 08:40 Μιλάνο', code: '', note: 'Χειραποσκευή 10 kg'}],
    days: [
      {
        date: '2027-07-01',
        title: 'Μιλάνο',
        route: 'Αθήνα → Μιλάνο',
        how: '✈ 06:55–08:40',
        country: 'Ιταλία',
        stay: 0,
        night: '',
        checkin: 25.5,
        pass: false,
        passInfo: '',
        ticket: '',
        tags: [],
        wake: '04:30',
        leave: '05:00',
        sleep: '23:00',
        rows: [
          {
            t: '08:40',
            what: 'Malpensa Express ως Cadorna',
            how: '40′, εισιτήριο στο μηχάνημα',
            move: true,
            mode: 'train',
            from: {name: 'Malpensa Aeroporto T1', lat: 45.6276, lon: 8.711},
            to: {name: 'Milano Cadorna', lat: 45.4683, lon: 9.1755}
          },
          {
            t: '14:45',
            what: 'Περπάτημα στο hostel',
            how: '',
            move: false,
            mode: 'walk',
            from: {name: 'Milano Cadorna', lat: 45.4683, lon: 9.1755},
            to: {name: 'Hostel Centro', lat: 45.4655, lon: 9.18}
          },
          {t: '15:00', what: 'Check-in στο hostel', how: '', move: false, mode: '', from: null, to: null}
        ],
        meals: [
          {h: 'Πρωινό', t: 'στο αεροδρόμιο', sub: ''},
          {h: 'Βράδυ', t: 'pizza al taglio', sub: '20:30'}
        ],
        foodBudget: 15,
        sections: [{h: 'Τι να δεις', items: ['Duomo', 'Galleria Vittorio Emanuele II'], note: ''}],
        cost: 'Τρένο €13 · hostel €25,50',
        wrong: 'Αν χάσεις το τρένο, το επόμενο είναι σε 30′.'
      }
    ],
    stays: [
      {
        name: 'Hostel Centro',
        city: 'Μιλάνο',
        nights: '1/7',
        addr: 'Via Esempio 1, Milano',
        phone: '',
        code: '',
        checkin: 'από 14:00, πληρωμή στο check-in',
        kitchen: 'Ναι',
        cost: '€25,50',
        lat: 45.4655,
        lon: 9.18
      }
    ],
    budget: {
      reserve: 50,
      note: '',
      cats: [
        {id: 'food', name: 'Φαγητό', plan: 200},
        {id: 'move', name: 'Μεταφορές', plan: 150},
        {id: 'stay', name: 'Διαμονή', plan: 300},
        {id: 'see', name: 'Αξιοθέατα', plan: 40},
        {id: 'misc', name: 'Διάφορα', plan: 30}
      ]
    },
    lists: [
      {
        name: 'Σακίδιο',
        daily: false,
        note: '',
        groups: [{h: 'Ρούχα', w: '', items: ['3 μπλούζες', 'αδιάβροχο']}],
        info: []
      },
      {
        name: 'Κάθε βράδυ',
        daily: true,
        note: '',
        groups: [{h: '', w: '', items: ['Κινητό στη φόρτιση', 'Ξυπνητήρι για αύριο']}],
        info: []
      },
      {
        name: 'Προετοιμασία',
        daily: false,
        note: '',
        groups: [
          {
            h: 'Ένα μήνα πριν',
            w: '',
            items: [
              {t: 'Κράτηση hostel', done: true},
              {t: 'Ταξιδιωτική ασφάλεια', done: false}
            ]
          }
        ],
        info: []
      }
    ],
    transport: [{h: 'Πριν από κάθε τρένο', items: ['Έλεγξε αποβάθρα 20′ πριν'], note: ''}],
    info: [{h: 'Χρήματα', items: ['Πλήρωνε με κάρτα όπου γίνεται'], note: ''}],
    sos: {
      number: '112',
      text: '',
      home: '',
      calls: [{label: 'Υπουργείο Εξωτερικών', tel: ''}],
      embassies: [{country: 'Ιταλία', who: 'Πρεσβεία στη Ρώμη', when: '1–3/7', addr: '', tel: '', sos: ''}],
      blocks: [{h: 'Αν χάσεις το διαβατήριο', items: ['Δήλωση στην αστυνομία', 'Τηλεφώνησε στην πρεσβεία'], note: ''}]
    }
  };
  const EXAMPLE_EN = {
    schema: 'tripapp/1',
    title: 'Summer by rail',
    sub: 'Milan → Vienna',
    currency: 'EUR',
    pass: {
      name: 'Interrail Global Pass',
      ref: '',
      valid: '1/7–31/7',
      days: 7,
      note: '',
      reminder: 'Add the train to My Trip before boarding.'
    },
    tickets: [{title: 'Flight out', when: '1/7 · 06:55 London → 09:40 Milan', code: '', note: 'Cabin bag 10 kg'}],
    days: [
      {
        date: '2027-07-01',
        title: 'Milan',
        route: 'London → Milan',
        how: 'Flight 06:55–09:40',
        country: 'Italy',
        stay: 0,
        night: '',
        checkin: 25.5,
        pass: false,
        passInfo: '',
        ticket: '',
        tags: [],
        wake: '04:30',
        leave: '05:00',
        sleep: '23:00',
        rows: [
          {
            t: '09:40',
            what: 'Malpensa Express to Cadorna',
            how: '40′, ticket from the machine',
            move: true,
            mode: 'train',
            from: {name: 'Malpensa Aeroporto T1', lat: 45.6276, lon: 8.711},
            to: {name: 'Milano Cadorna', lat: 45.4683, lon: 9.1755}
          },
          {
            t: '14:45',
            what: 'Walk to the hostel',
            how: '',
            move: false,
            mode: 'walk',
            from: {name: 'Milano Cadorna', lat: 45.4683, lon: 9.1755},
            to: {name: 'Hostel Centro', lat: 45.4655, lon: 9.18}
          },
          {t: '15:00', what: 'Check-in at the hostel', how: '', move: false, mode: '', from: null, to: null}
        ],
        meals: [
          {h: 'Breakfast', t: 'at the airport', sub: ''},
          {h: 'Dinner', t: 'pizza al taglio', sub: '20:30'}
        ],
        foodBudget: 15,
        sections: [{h: 'What to see', items: ['Duomo', 'Galleria Vittorio Emanuele II'], note: ''}],
        cost: 'Train €13 · hostel €25.50',
        wrong: 'If you miss the train, the next one is in 30′.'
      }
    ],
    stays: [
      {
        name: 'Hostel Centro',
        city: 'Milan',
        nights: '1/7',
        addr: 'Via Esempio 1, Milano',
        phone: '',
        code: '',
        checkin: 'from 14:00, pay at check-in',
        kitchen: 'Yes',
        cost: '€25.50',
        lat: 45.4655,
        lon: 9.18
      }
    ],
    budget: {
      reserve: 50,
      note: '',
      cats: [
        {id: 'food', name: 'Food', plan: 200},
        {id: 'move', name: 'Transport', plan: 150},
        {id: 'stay', name: 'Accommodation', plan: 300},
        {id: 'see', name: 'Sights', plan: 40},
        {id: 'misc', name: 'Other', plan: 30}
      ]
    },
    lists: [
      {
        name: 'Backpack',
        daily: false,
        note: '',
        groups: [{h: 'Clothes', w: '', items: ['3 T-shirts', 'rain jacket']}],
        info: []
      },
      {
        name: 'Every evening',
        daily: true,
        note: '',
        groups: [{h: '', w: '', items: ['Phone charging', 'Alarm for tomorrow']}],
        info: []
      },
      {
        name: 'Preparation',
        daily: false,
        note: '',
        groups: [
          {
            h: 'One month before',
            w: '',
            items: [
              {t: 'Book the hostel', done: true},
              {t: 'Travel insurance', done: false}
            ]
          }
        ],
        info: []
      }
    ],
    transport: [{h: 'Before every train', items: ['Check the platform 20′ before'], note: ''}],
    info: [{h: 'Money', items: ['Pay by card where possible'], note: ''}],
    sos: {
      number: '112',
      text: '',
      home: '',
      calls: [{label: 'Foreign ministry', tel: ''}],
      embassies: [{country: 'Italy', who: 'Embassy in Rome', when: '1–3/7', addr: '', tel: '', sos: ''}],
      blocks: [{h: 'If you lose your passport', items: ['Report it to the police', 'Call the embassy'], note: ''}]
    }
  };
  const PROMPT = {
    el: {
      head: /*noi18n*/ `Είσαι βοηθός που μετατρέπει ταξιδιωτικά πλάνα σε αρχείο για μια εφαρμογή ταξιδιού στο κινητό.
Διάβασε το πλάνο μου (στο τέλος) και απάντησε ΜΟΝΟ με ένα αντικείμενο JSON, χωρίς άλλο κείμενο πριν ή μετά. Ακριβώς αυτή η μορφή (το παράδειγμα δείχνει όλα τα πεδία):

`,
      rules: /*noi18n*/ `

Κανόνες:
- Ημερομηνίες "YYYY-MM-DD". Μία εγγραφή στο "days" για κάθε μέρα του ταξιδιού, με τη σειρά.
- "stay": η θέση (0, 1, 2…) στη λίστα "stays" του καταλύματος όπου κοιμάσαι εκείνο το βράδυ, ή null.
- "rows": το πρόγραμμα της μέρας με ώρες. "move": true σε κάθε μετακίνηση με μέσο (τρένο, λεωφορείο, μετρό, πτήση, πλοίο).
- Για τον χάρτη: σε κάθε γραμμή που μετακινείσαι (και με τα πόδια) βάλε "mode" (train, metro, tram, bus, walk, flight, ferry, car, cable) και "from"/"to" με το όνομα του σταθμού ή του σημείου και κατά προσέγγιση "lat"/"lon". Βάλε "lat"/"lon" και σε κάθε κατάλυμα. Στις άλλες γραμμές "mode": "".
- "pass" (ρίζα): πάσο ή κάρτα μετακινήσεων αν έχω (π.χ. Interrail, Eurail, JR Pass, Swiss Travel Pass, εβδομαδιαία κάρτα μετρό)· αλλιώς null. Στις μέρες, "pass": true μόνο όταν η μέρα μετράει ως μέρα του πάσου (για πάσο με μετρημένες μέρες).
- "country": η χώρα όπου βρίσκεσαι εκείνη τη μέρα. Στο "sos.embassies" βάλε την πρεσβεία της χώρας της υπηκοότητάς μου σε κάθε χώρα της διαδρομής, με το ίδιο όνομα χώρας (αν δεν ξέρεις την υπηκοότητά μου, ρώτα με ή άφησέ το κενό).
- "sos.number": ο αριθμός έκτακτης ανάγκης της χώρας (ή των χωρών) του ταξιδιού (π.χ. 112 στην Ευρώπη, 911 στις ΗΠΑ).
- Το ταξίδι μπορεί να είναι με οποιοδήποτε μέσο (τρένο, αυτοκίνητο, πτήσεις, πλοίο, λεωφορείο, ποδήλατο) και σε οποιαδήποτε χώρα.
- Ποσά ως αριθμοί (π.χ. 24.5) στο νόμισμα "currency" (κωδικός 3 γραμμάτων, π.χ. EUR).
- Λίστες: φτιάξε χρήσιμες λίστες (σακίδιο, κάθε βράδυ με "daily": true, προετοιμασία) ταιριαστές στο ταξίδι.
- Μέσα στα κείμενα επιτρέπονται μόνο <b>, <i> και <a href="https://…">.
- Μην επινοείς κωδικούς κρατήσεων, τηλέφωνα, διευθύνσεις ή ώρες τρένων που δεν σου έδωσα. Ό,τι δεν ξέρεις, άφησέ το κενό ("" ή []). Για τηλέφωνα πρεσβειών γράψε μόνο ό,τι είσαι σίγουρος.
- Γράψε τα κείμενα στη γλώσσα που σου γράφω.
- Αν το JSON βγαίνει πολύ μεγάλο, κράτα τα κείμενα σύντομα αλλά δώσε το ΟΛΟΚΛΗΡΟ.`,
      add: /*noi18n*/ `
ΣΗΜΑΝΤΙΚΟ: Αυτό είναι ΣΥΜΠΛΗΡΩΜΑ σε ταξίδι που υπάρχει ήδη (σύνοψη παρακάτω). Επέστρεψε ΜΟΝΟ τα νέα ή αλλαγμένα στοιχεία, στην ίδια μορφή:
- Για να αλλάξεις ή να συμπληρώσεις μια μέρα, χρησιμοποίησε την ίδια "date" (τα κενά πεδία δεν σβήνουν τίποτα· αν δώσεις "rows", αντικαθιστούν το πρόγραμμα της μέρας).
- Για κατάλυμα που υπάρχει ήδη, γράψε στο "stay" το όνομά του αντί για αριθμό.
- Λίστα με το ίδιο όνομα συμπληρώνεται.

Υπάρχον ταξίδι (σύνοψη): `,
      tail: /*noi18n*/ `
ΤΟ ΠΛΑΝΟ ΜΟΥ:
`
    },
    en: {
      head: `You are an assistant that turns travel plans into a file for a travel app on a phone.
Read my plan (at the end) and reply ONLY with one JSON object, with no other text before or after. Exactly this format (the example shows every field):

`,
      rules: `

Rules:
- Dates "YYYY-MM-DD". One entry in "days" for each day of the trip, in order.
- "stay": the position (0, 1, 2…) in the "stays" list of the place where I sleep that night, or null.
- "rows": the day's schedule with times. "move": true on every journey by a means of transport (train, bus, metro, flight, ferry, car).
- For the map: on every row where I travel (walking too) set "mode" (train, metro, tram, bus, walk, flight, ferry, car, cable) and "from"/"to" with the name of the station or place and approximate "lat"/"lon". Put "lat"/"lon" on every stay too. On other rows "mode": "".
- "pass" (root): a travel pass or card if I have one (e.g. Interrail, Eurail, JR Pass, Swiss Travel Pass, weekly metro card); otherwise null. On days, "pass": true only when the day counts as a pass day (for passes with a set number of days).
- "country": the country I am in that day. In "sos.embassies" put the embassy of my country of citizenship in every country on the route, with the same country name (if you don't know my citizenship, ask me or leave it empty).
- "sos.number": the emergency number of the country (or countries) of the trip (e.g. 112 in Europe, 911 in the USA).
- The trip can use any means of transport (train, car, flights, ferry, bus, bicycle) in any country.
- Amounts as numbers (e.g. 24.5) in the "currency" (3-letter code, e.g. EUR, USD, JPY).
- Lists: make useful lists (backpack, every evening with "daily": true, preparation) that suit the trip.
- Inside texts only <b>, <i> and <a href="https://…"> are allowed.
- Do not invent booking codes, phone numbers, addresses or departure times I did not give you. Leave whatever you don't know empty ("" or []). For embassy phone numbers write only what you are sure of.
- Write the texts in the language I write to you in.
- If the JSON gets very long, keep texts short but give it ALL.`,
      add: `
IMPORTANT: This is an ADDITION to a trip that already exists (summary below). Return ONLY the new or changed items, in the same format:
- To change or complete a day, use the same "date" (empty fields delete nothing; if you give "rows", they replace the day's schedule).
- For a stay that already exists, write its name in "stay" instead of a number.
- A list with the same name is added to.

Existing trip (summary): `,
      tail: `
MY PLAN:
`
    }
  };
  function aiPrompt(add) {
    const P = PROMPT[LANG] || PROMPT.en;
    let p = P.head + JSON.stringify(LANG === 'el' ? EXAMPLE : EXAMPLE_EN) + P.rules;
    const other = {es: 'Spanish', de: 'German', it: 'Italian'}[window.I18N?.ui];
    if (other) p += `\n\nWrite every text of the trip in ${other}, unless my plan is in another language.`;
    if (add && T) {
      const sm = {
        title: T.title,
        currency: T.currency,
        days: T.days.map(d => ({
          date: d.date,
          title: txt(d.title || d.route),
          stay: T.stays[d.stay]?.name || null,
          pass: d.pass || undefined
        })),
        stays: T.stays.map(s => s.name),
        lists: T.lists.map(l => l.name),
        budget: T.budget.cats.map(c => c.name)
      };
      p += '\n\n' + P.add + JSON.stringify(sm);
    }
    return p + '\n\n' + P.tail + (aiPlan ? aiPlan.text + '\n' : '');
  }
  // i18n-on
  // text from a document or from the voice answers, appended to the AI message
  let aiPlan = null;
  const PLAN_MAX = 60000;
  function setPlan(text, from) {
    text = String(text).trim();
    aiPlan = text
      ? {text: text.length > PLAN_MAX ? text.slice(0, PLAN_MAX) + '\n[…]' : text, from, cut: text.length > PLAN_MAX}
      : null;
  }
  function renderAi(add) {
    $('#aip').innerHTML =
      add && T
        ? `${tr('Πες τι να μπει ή να αλλάξει στο «')}${esc(T.title)}».${TCHelp.q(tr('Π.χ. «συμπλήρωσε το πρόγραμμα της 3ης μέρας», «φτιάξε λίστα για το σακίδιο», ή επικόλλησε ένα νέο email κράτησης.'))}`
        : `${tr('Γράψε με δικά σου λόγια πού και πότε θέλεις να πας, έστω σε μία πρόταση.')}${TCHelp.q(tr('Το AI το κάνει ταξίδι, δωρεάν.'))}`;
    $('#aiaddbox').innerHTML = aiPlan
      ? `<div class="note">${tr('Στο τέλος του μηνύματος μπαίνει')} ${esc(aiPlan.from)} (${aiPlan.text.length.toLocaleString(I18N.loc)} ${tr('χαρακτήρες)')}${aiPlan.cut ? tr(', κομμένο στους ') + PLAN_MAX.toLocaleString(I18N.loc) : ''}${tr('. Στέλνεται μαζί με ό,τι γράψεις παρακάτω.')}<div class="btns"><button class="btn small" type="button" data-act="noplan">${tr('Αφαίρεση')}</button></div></div>`
      : '';
    // what was written before the app closed; a trip the AI had not finished goes on from there
    const left = !add && window.TCGen?.left?.();
    if (!$('#aiwish').value) $('#aiwish').value = S.get('tc.draftai', '') || (left ? left.wish : '');
    if (left && !aiBusy && !pending.aitext && !$('#aitext-res').innerHTML)
      $('#aitext-res').innerHTML = `<div class="note">${tr('Το AI δεν πρόλαβε να τελειώσει το ταξίδι. Πάτα «Φτιάξε το ταξίδι» και συνεχίζει από εκεί που έμεινε.')}</div>`;
    const key = gkey();
    $('#aikeystep').hidden = !!key;
    $('#aigen').textContent = add && T ? tr('Δες τι θα αλλάξει') : tr('Φτιάξε το ταξίδι');
    addDraw();
    fitAll();
  }
  $('#aiwish').addEventListener('input', e => (e.target.value.trim() ? S.set('tc.draftai', e.target.value) : S.del('tc.draftai')));
  const gkey = () => !!window.TCAI?.hasKey(); // any AI key
  // every AI call goes through the engine in f-ai.js (Gemini, OpenRouter, Groq; races the models)
  // (what has no waiting picture of its own shows in the line under the header; the caller shows the error)
  const gemini = (prompt, o = {}) =>
    o.stream || o.own ? window.TCAI.run(prompt, o) : TCNet.run('AI', () => window.TCAI.run(prompt, o), {quiet: true});
  // «The AI is writing your trip»: a small departure board filling itself in — split-flap times that settle one by one,
  // lines of text typing in, the phase of the work underneath and the seconds so far.
  function aiWriting(el, title, phrases) {
    const PH = phrases?.slice() || [
      tr('Διαβάζω τι θέλεις…'),
      tr('Χαράζω τη διαδρομή…'),
      tr('Βάζω τις μέρες στη σειρά…'),
      tr('Ψάχνω ώρες και μέσα…'),
      tr('Βρίσκω πού θα μείνεις…'),
      tr('Γράφω το πρόγραμμα κάθε μέρας…'),
      tr('Λογαριάζω το budget…'),
      tr('Ελέγχω ότι όλα ταιριάζουν…')
    ];
    const N = 5,
      t0 = TCClock.real(),
      still = reduced();
    el.innerHTML = `<div class="aiw" role="status"><div class="aiwh"><b>${title || tr('Το AI γράφει το ταξίδι…')}</b><span class="aiws">0″</span></div>
    <ol class="aiwb">${Array.from({length: N}, (_, i) => `<li><span class="flap">${'<i>0</i>'.repeat(2)}<em>:</em>${'<i>0</i>'.repeat(2)}</span><span class="ln"><u style="--w:${48 + ((i * 37) % 45)}%"></u></span></li>`).join('')}</ol>
    <div class="aiwp"><span></span></div><p class="aiwt">${PH[0]}</p><p class="aiwm"></p></div>`;
    const rows = [...el.querySelectorAll('.aiwb li')],
      sec = el.querySelector('.aiws'),
      ph = el.querySelector('.aiwt');
    // each row: digits keep flipping, then settle on a plausible time and its line types in; then the board starts over
    const times = () => {
      let m = 6 * 60 + Math.floor(Math.random() * 120);
      return rows.map(() => {
        m += 40 + Math.floor(Math.random() * 150);
        return pad(Math.floor(m / 60) % 24) + pad(m % 60);
      });
    };
    let T = times(),
      k = 0,
      cyc = 0,
      p = 0;
    const flip = setInterval(
      () => {
        rows.forEach((r, i) => {
          if (r.classList.contains('set')) return;
          if (i > k) return;
          r.querySelectorAll('.flap i').forEach((d, j) => {
            d.textContent = Math.floor(Math.random() * [3, 10, 6, 10][j]);
            d.classList.remove('f');
            void d.offsetWidth;
            d.classList.add('f');
          });
        });
      },
      still ? 100000 : 90
    );
    const settle = setInterval(
      () => {
        const r = rows[k];
        if (r) {
          r.querySelectorAll('.flap i').forEach((d, j) => {
            d.textContent = T[k][j];
          });
          r.classList.add('set');
          k++;
        } else if (++cyc > 1) {
          cyc = 0;
          k = 0;
          T = times();
          rows.forEach(x => x.classList.remove('set'));
        }
      },
      still ? 100000 : 900
    );
    const tick = setInterval(() => {
      const s = Math.round((TCClock.real() - t0) / 1000);
      sec.textContent = s + '″';
      if (s && s % 3 === 0 && PH.length > 1) {
        p = (p + 1) % PH.length;
        ph.classList.remove('in');
        void ph.offsetWidth;
        ph.textContent = PH[p];
        ph.classList.add('in');
      }
    }, 1000);
    let done = false;
    const stop = () => {
      if (done) return;
      done = true;
      clearInterval(flip);
      clearInterval(settle);
      clearInterval(tick);
      el.innerHTML = '';
    };
    // real progress from the streaming answer: which model writes, how much it has written
    let mdl = '',
      chars = 0;
    const foot = () => {
      const f = el.querySelector('.aiws');
      if (f && (mdl || chars))
        f.dataset.info = [
          mdl.replace(/^gemini-/, 'Gemini '),
          chars ? chars.toLocaleString(I18N.loc) + ' ' + tr('χαρακτήρες') : ''
        ]
          .filter(Boolean)
          .join(' · ');
      const p = el.querySelector('.aiwm');
      if (p) p.textContent = f?.dataset.info || '';
    };
    stop.progress = n => {
      chars = n;
      foot();
    };
    // a job in stages: what is being done now replaces the rotating phrases, and the bar is real
    stop.phase = (v, what, more) => {
      PH.splice(0, PH.length, [what, more].filter(Boolean).join(' '));
      ph.textContent = PH[0];
      const b = el.querySelector('.aiwp span');
      if (b) {
        b.style.animation = 'none';
        b.style.width = Math.round(v * 100) + '%';
      }
    };
    stop.model = m => {
      mdl = m;
      foot();
    };
    return stop;
  }
  // the whole screen waits (a trip that is opening): the same board. Resolves when it is on the glass, so that heavy work
  // may start; the answer takes it away
  function cover(title, phrases) {
    const el = document.createElement('div');
    el.className = 'waitcover';
    el.innerHTML = '<div></div>';
    document.body.appendChild(el);
    const stop = aiWriting(el.firstChild, title, phrases),
      off = () => {
        el.classList.add('off');
        setTimeout(() => {
          stop();
          el.remove();
        }, 180);
      };
    return new Promise(res => {
      const t = setTimeout(() => res(off), 120);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          clearTimeout(t);
          res(off);
        })
      );
    });
  }
  // «Change with AI» (#ai-add): the same words, the same box and the same undo as in the assistant (f-say.js)
  const addMsg = () => S.get('tc.chgadd.' + curId, null);
  function addDraw() {
    const el = $('#aichg');
    if (!el || !T || !window.TCSay) return;
    TCSay.hold('add', {get: addMsg, set: (i, m) => S.set('tc.chgadd.' + curId, m), draw: addDraw, work: addWork});
    const m = location.hash === '#ai-add' ? addMsg() : null;
    el.innerHTML = m ? `<p>${esc(m.text)}</p>${TCSay.box('add', 0, m.chg)}` : '';
  }
  async function addWork(fn) {
    const b = $('#aigen'),
      st = $('#aistat');
    aiBusy = true;
    b.disabled = true;
    $('#aichg').innerHTML = '';
    const stop = aiWriting(st, tr('Ετοιμάζω την αλλαγή'));
    try {
      return await TCSay.work(fn, (t, v) => stop.phase?.(v, t), '#ai-add');
    } finally {
      stop();
      aiBusy = false;
      b.disabled = false;
    }
  }
  async function addGenerate(wish) {
    const id = curId;
    $('#aitext-res').innerHTML = '';
    let m;
    try {
      m = await addWork(on => TCSay.answer(wish || tr('Βάλε στο ταξίδι ό,τι χρειάζεται από το κείμενο.'), {extra: aiPlan?.text || '', on}));
      if (m.off) m = {text: tr('Γράψε μια αλλαγή για αυτό το ταξίδι.')};
    } catch (e) {
      m = {text: `${TCNet.why(e)} ${tr('Δεν άλλαξε τίποτα.')}`};
    }
    if (curId !== id) return;
    S.set('tc.chgadd.' + id, m);
    addDraw();
    if (location.hash !== '#ai-add') toast(tr('Η πρόταση είναι έτοιμη: άνοιξε το «Πρόσθεσε ή άλλαξε με AI».'));
    else $('#aichg').scrollIntoView?.({block: 'start', behavior: reduced() ? 'auto' : 'smooth'});
  }
  let aiBusy = false;
  async function aiGenerate() {
    if (aiBusy) return;
    const wish = $('#aiwish').value.trim();
    if (!wish && !aiPlan) {
      toast(tr('Γράψε πρώτα τι ταξίδι θέλεις.'));
      $('#aiwish').focus();
      return;
    }
    const b = $('#aigen'),
      st = $('#aistat');
    // without a key: the free AI reads the words, and the step-by-step trip opens with them filled in
    if (location.hash === '#ai-add') return addGenerate(wish);
    if (!gkey()) {
      if (!(await TCAI.allow())) {
        document.querySelector('#aitext-res').innerHTML =
          `<div class="note">${tr('Χωρίς AI μπορώ να φτιάξω ένα πρόχειρο από όσα έγραψες, ή φτιάξ’ το βήμα βήμα.')}</div><div class="btns"><button class="btn pri" type="button" data-act="aidraft">${tr('Πρόχειρο χωρίς AI')}</button><a class="btn" href="#wizard">${tr('Βήμα βήμα')}</a></div>`;
        return;
      }
      aiBusy = true;
      b.disabled = true;
      $('#aitext-res').innerHTML = '';
      const stop = aiWriting(st, tr('Διαβάζω τι θέλεις…'));
      let err = '';
      try {
        const d = await TCWish.trip([wish, aiPlan?.text].filter(Boolean).join('\n\n'));
        if (!d) err = tr('Δεν κατάλαβα πού θέλεις να πας. Γράψε τουλάχιστον μία πόλη.');
        else if (location.hash === '#ai' && (await TCWizard.open(d))) {
          setPlan('');
          toast(d.start ? tr('Δες αν κατάλαβα σωστά και συνέχισε.') : tr('Διάλεξε μέρα αναχώρησης και συνέχισε.'));
        }
      } catch (e) {
        err = e instanceof SyntaxError ? tr('Το AI δεν έδωσε απάντηση. Δοκίμασε ξανά.') : TCNet.why(e);
      }
      stop();
      aiBusy = false;
      b.disabled = false;
      if (err)
        $('#aitext-res').innerHTML =
          `<div class="note err">${esc(err)}</div><div class="btns"><button class="btn pri" type="button" data-act="aigen">${tr('Δοκίμασε ξανά')}</button><a class="btn" href="#wizard">${tr('Βήμα βήμα')}</a><button class="btn" type="button" data-act="aidraft">${tr('Πρόχειρο χωρίς AI')}</button></div>`;
      return;
    }
    aiBusy = true;
    b.disabled = true;
    $('#aitext-res').innerHTML = '';
    const stopAnim = aiWriting(st);
    try {
        // a whole trip is written in stages (f-tripgen.js); it goes on while other screens are open
        const r = await TCNet.run(
          tr('Το AI γράφει το ταξίδι'),
          p =>
            TCGen.make([wish, aiPlan?.text].filter(Boolean).join('\n\n'), {
              ask: gemini,
              on: (v, what, more) => {
                stopAnim.phase(v, what, more);
                p(v, [what, more].filter(Boolean).join(' '));
              },
              onModel: m => stopAnim.model?.(m)
            }),
          {href: '#ai', quiet: true}
        );
        stopAnim();
        offer('aitext', r.trip);
        if (r.missing.length || !r.extra)
          $('#aitext-res').insertAdjacentHTML(
            'afterbegin',
            `<div class="note err">${r.missing.length ? `${r.missing.length} ${r.missing.length === 1 ? tr('μέρα έμεινε σύντομη') : tr('μέρες έμειναν σύντομες')}: ${r.missing.map(dm).join(', ')}.` : tr('Οι λίστες και οι συμβουλές δεν γράφτηκαν.')} ${r.why === 'net' ? tr('Κόπηκε το internet· όταν ξανασυνδεθείς, συνέχισε από εκεί που σταμάτησε.') : tr('Το AI έχει φόρτο· συνέχισε από εκεί που σταμάτησε.')}<div class="btns"><button class="btn small" type="button" data-act="aigen">${tr('Συμπλήρωσε ό,τι λείπει')}</button></div></div>`
          );
        if (prev !== 'ai') toast(tr('Το ταξίδι είναι έτοιμο: άνοιξε το «Με AI».'));
    } catch (e) {
      stopAnim();
      // never a dead end: again, a second key, or a draft without AI from the same words
      $('#aitext-res').innerHTML =
        `<div class="note err">${esc(TCNet.why(e))}</div><div class="btns">${e.fatal ? '' : `<button class="btn pri" type="button" data-act="aigen">${tr('Δοκίμασε ξανά')}</button>`}${e.fatal ? `<a class="btn" href="#aikeys">${tr('Δωρεάν AI')}</a>` : ''}<button class="btn" type="button" data-act="aidraft">${tr('Πρόχειρο χωρίς AI')}</button></div>`;
    } finally {
      stopAnim();
      aiBusy = false;
      b.disabled = false;
    }
  }

  // ================= Editor
  const OPEN = new Set(['basics']);
  const CURS = (() => {
    try {
      const a = Intl.supportedValuesOf('currency');
      if (a.length > 50) return a;
    } catch (e) {}
    return [
      'EUR',
      'USD',
      'GBP',
      'CHF',
      'JPY',
      'CNY',
      'KRW',
      'INR',
      'AUD',
      'NZD',
      'CAD',
      'MXN',
      'BRL',
      'ARS',
      'CLP',
      'COP',
      'PEN',
      'ZAR',
      'EGP',
      'MAD',
      'TRY',
      'AED',
      'ILS',
      'THB',
      'VND',
      'IDR',
      'MYR',
      'SGD',
      'PHP',
      'HKD',
      'TWD',
      'CZK',
      'HUF',
      'PLN',
      'SEK',
      'NOK',
      'DKK',
      'ISK',
      'RON',
      'BGN',
      'RSD',
      'UAH',
      'GEL'
    ];
  })();
  const MODE_NAME = {
    '': '—',
    train: tr('Τρένο'),
    metro: tr('Μετρό'),
    tram: tr('Τραμ'),
    bus: tr('Λεωφορείο'),
    walk: tr('Με τα πόδια'),
    flight: tr('Πτήση'),
    ferry: tr('Πλοίο'),
    car: tr('Αυτοκίνητο / ταξί'),
    cable: tr('Τελεφερίκ')
  };
  const FS = {
    basics: [
      ['title', tr('Τίτλος ταξιδιού')],
      ['sub', tr('Υπότιτλος (π.χ. Μαδρίτη → Βιέννη)')],
      ['currency', tr('Νόμισμα'), 'cur'],
      ['people', tr('Ποιοι ταξιδεύουν (ένας σε κάθε γραμμή, πρώτος εσύ) — για το μοίρασμα των εξόδων'), 'lines']
    ],
    pass: [
      ['name', tr('Όνομα πάσου ή κάρτας')],
      ['ref', tr('Κωδικός πάσου')],
      ['valid', tr('Ισχύει (π.χ. 21/6–20/7)')],
      ['days', tr('Μέρες ταξιδιού'), 'num'],
      ['note', tr('Σημείωση'), 'area'],
      ['reminder', tr('Υπενθύμιση σε κάθε μέρα πάσου'), 'area']
    ],
    ticket: [
      ['title', tr('Τίτλος (π.χ. Πτήση πήγαινε)')],
      ['when', tr('Πότε / διαδρομή')],
      ['code', tr('Κωδικός κράτησης')],
      ['note', tr('Σημείωση'), 'area']
    ],
    day: [
      ['date', tr('Ημερομηνία'), 'date'],
      ['title', tr('Τίτλος μέρας (π.χ. Βαρκελώνη)')],
      ['route', tr('Διαδρομή (π.χ. Μιλάνο → Βερόνα)')],
      ['how', tr('Με τι (π.χ. Frecciarossa 09:10)')],
      ['country', tr('Χώρα (για την πρεσβεία στο SOS)')],
      ['stay', tr('Κατάλυμα για το βράδυ'), 'stay'],
      ['night', tr('Πού κοιμάσαι (αν δεν υπάρχει κατάλυμα)')],
      ['checkin', tr('Πληρωμή στο check-in'), 'num'],
      ['pass', tr('Μετράει ως μέρα του πάσου'), 'chk'],
      ['passInfo', tr('Μετακινήσεις με το πάσο και κρατήσεις'), 'area'],
      ['ticket', tr('Εισιτήριο που πληρώνεις'), 'area'],
      ['tags', tr('Ετικέτες (χωρισμένες με κόμμα)'), 'tags'],
      ['wake', tr('Ξύπνημα')],
      ['leave', tr('Φεύγεις')],
      ['sleep', tr('Ύπνος')],
      ['foodBudget', tr('Budget φαγητού της μέρας'), 'num'],
      ['cost', tr('Έξοδα της μέρας'), 'area'],
      ['wrong', tr('Αν κάτι πάει στραβά'), 'area']
    ],
    row: [
      ['t', tr('Ώρα')],
      ['what', tr('Τι')],
      ['how', tr('Λεπτομέρειες'), 'area'],
      ['move', tr('Δείξε το στις Μετακινήσεις'), 'chk'],
      ['mode', tr('Μέσο (για τον χάρτη)'), 'mode'],
      ['from', tr('Από (σταθμός ή σημείο)'), 'place'],
      ['to', tr('Προς'), 'place'],
      ['outside', tr('Μόνο απ’ έξω (δεν μπαίνω, δεν μετράει το ωράριο)'), 'chk']
    ],
    meal: [
      ['h', tr('Γεύμα (π.χ. Πρωινό)')],
      ['t', tr('Τι τρως')],
      ['sub', tr('Πότε / πού')]
    ],
    sec: [
      ['h', tr('Τίτλος')],
      ['items', tr('Σημεία (ένα σε κάθε γραμμή)'), 'lines'],
      ['note', tr('Σημείωση'), 'area']
    ],
    stay: [
      ['name', tr('Όνομα')],
      ['city', tr('Πόλη')],
      ['nights', tr('Νύχτες (π.χ. 1–2/7)')],
      ['addr', tr('Διεύθυνση')],
      ['phone', tr('Τηλέφωνο')],
      ['code', tr('Κωδικός κράτησης')],
      ['checkin', tr('Check-in και πληρωμή'), 'area'],
      ['kitchen', tr('Κουζίνα')],
      ['cost', tr('Κόστος')]
    ],
    budget: [
      ['reserve', tr('Αποθεματικό'), 'num'],
      ['note', tr('Σημείωση (π.χ. τι έχεις ήδη πληρώσει)'), 'area']
    ],
    cat: [
      ['name', tr('Κατηγορία')],
      ['plan', 'Budget', 'num']
    ],
    list: [
      ['name', tr('Όνομα λίστας')],
      ['daily', tr('Ξεκινάει από την αρχή κάθε μέρα'), 'chk'],
      ['note', tr('Σημείωση'), 'area']
    ],
    group: [
      ['h', tr('Ομάδα (π.χ. Ρούχα)')],
      ['w', tr('Δεξιά (π.χ. βάρος)')],
      ['items', tr('Αντικείμενα (ένα σε κάθε γραμμή)'), 'items']
    ],
    sos: [
      ['number', tr('Αριθμός έκτακτης ανάγκης')],
      ['text', tr('Κείμενο κάτω από τον αριθμό'), 'area'],
      ['home', tr('Επαφή στο σπίτι'), 'area']
    ],
    call: [
      ['label', tr('Ποιος')],
      ['tel', tr('Τηλέφωνο')]
    ],
    emb: [
      ['country', tr('Χώρα (ίδια με τη χώρα της μέρας)')],
      ['who', tr('Αρχή (π.χ. Πρεσβεία στη Ρώμη)')],
      ['when', tr('Πότε')],
      ['addr', tr('Διεύθυνση')],
      ['tel', tr('Τηλέφωνο')],
      ['sos', tr('Εκτός ωραρίου')]
    ]
  };
  const NEW = {
    row: () => ({t: '', what: '', how: '', move: false}),
    meal: () => ({h: '', t: '', sub: ''}),
    sec: () => ({h: '', items: [], note: ''}),
    stay: () => ({name: '', city: '', nights: '', addr: '', phone: '', code: '', checkin: '', kitchen: '', cost: ''}),
    ticket: () => ({title: '', when: '', code: '', note: ''}),
    cat: () => ({id: 'c' + uid(), name: '', plan: 0}),
    list: () => ({name: tr('Νέα λίστα'), daily: false, note: '', groups: [{h: '', w: '', items: []}], info: []}),
    group: () => ({h: '', w: '', items: []}),
    call: () => ({label: '', tel: ''}),
    emb: () => ({country: '', who: '', when: '', addr: '', tel: '', sos: ''})
  };
  const gp = p => (p === '' ? T : p.split('.').reduce((o, k) => (o == null ? o : o[k]), T));
  const sp = (p, v) => {
    const ks = p.split('.'),
      l = ks.pop();
    gp(ks.join('.'))[l] = v;
  };
  function field(base, [k, label, type]) {
    const p = base ? base + '.' + k : k,
      v = k === 'outside' ? window.TCHours?.outside(gp(base)) : gp(p),
      a = `data-p="${p}" data-t="${type || 'text'}"`;
    if (type === 'chk')
      return `<label class="fl ck"><input type="checkbox" ${a} ${v ? 'checked' : ''}><span>${label}</span></label>`;
    let inp;
    if (type === 'area') inp = `<textarea ${a} rows="2">${esc(v)}</textarea>`;
    else if (type === 'lines') inp = `<textarea ${a} rows="3">${esc((v || []).join('\n'))}</textarea>`;
    else if (type === 'items') inp = `<textarea ${a} rows="4">${esc((v || []).map(x => x.t).join('\n'))}</textarea>`;
    else if (type === 'tags') inp = `<input type="text" ${a} value="${esc((v || []).join(', '))}">`;
    else if (type === 'num') inp = `<input type="text" inputmode="decimal" autocomplete="off" ${a} value="${TCNumText(v)}">`;
    else if (type === 'date') inp = `<input type="date" ${a} value="${esc(v)}">`;
    else if (type === 'cur')
      inp = `<select ${a}>${[...new Set([v, ...CURS])].map(c => `<option ${c === v ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;
    else if (type === 'mode')
      inp = `<select ${a}>${MODES.map(m => `<option value="${m}" ${m === v ? 'selected' : ''}>${MODE_NAME[m]}</option>`).join('')}</select>`;
    else if (type === 'place')
      inp = `<input type="text" ${a} value="${esc(v?.name || '')}" placeholder="${tr('π.χ. Milano Centrale')}">`;
    else if (type === 'stay')
      inp = `<select ${a}><option value="">—</option>${T.stays.map((s, i) => `<option value="${i}" ${v === i ? 'selected' : ''}>${esc(s.name || tr('Κατάλυμα ') + (i + 1))}${s.city ? ' · ' + esc(s.city) : ''}</option>`).join('')}</select>`;
    else inp = `<input type="text" ${a} value="${esc(v)}">`;
    return `<label class="fl"><span>${label}</span>${inp}</label>`;
  }
  const fields = (base, spec) => spec.map(f => field(base, f)).join('');
  function readField(el) {
    const t = el.dataset.t,
      v = el.value;
    if (t === 'chk') return el.checked;
    if (t === 'num') {
      const n = TCNum(v);
      return n >= 0 && n < MAXAMT ? n : null; // (nothing typed is null too)
    }
    if (t === 'lines')
      return v
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean);
    if (t === 'items') {
      const old = gp(el.dataset.p) || [],
        L = v
          .split('\n')
          .map(s => s.trim())
          .filter(Boolean),
        free = new Set(old),
        got = L.map(x => {
          const o = [...free].find(o => o.t === x);
          free.delete(o);
          return o;
        });
      // a line that is written differently is the same item: the one that was there, after the item of the line above
      return L.map((x, i) => {
        if (!got[i]) {
          const o = old[i ? old.indexOf(got[i - 1]) + 1 : 0];
          if (o && free.delete(o) && (i === 0 || got[i - 1])) got[i] = o;
        }
        return got[i] ? {...got[i], t: x} : {t: x, done: false};
      });
    }
    if (t === 'tags')
      return v
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
    if (t === 'stay') return v === '' ? null : +v;
    if (t === 'place') return v.trim() ? {name: v.trim(), lat: null, lon: null} : null;
    return v;
  }
  function cards(p, spec, newKey, addLabel) {
    const arr = gp(p) || [];
    return (
      arr
        .map(
          (x, i) =>
            `<div class="ecard"><div class="ebar"><span>${i + 1}</span><button type="button" data-mv="${p}|${i}|-1" aria-label="${tr('Πάνω')}" ${i ? '' : 'disabled'}>↑</button><button type="button" data-mv="${p}|${i}|1" aria-label="${tr('Κάτω')}" ${i < arr.length - 1 ? '' : 'disabled'}>↓</button><button type="button" data-rm="${p}|${i}" aria-label="${tr('Διαγραφή')}">✕</button></div>${typeof spec === 'function' ? spec(p + '.' + i, x, i) : fields(p + '.' + i, spec)}</div>`
        )
        .join('') +
      `<button class="btn small" type="button" data-add="${p}" data-new="${newKey}">+ ${esc(addLabel)}</button>`
    );
  }
  const box = (key, title, body) =>
    `<details data-o="${key}" ${OPEN.has(key) ? 'open' : ''}><summary>${typeof title === 'string' ? esc(title) : title.html}</summary><div>${OPEN.has(key) ? body() : ''}</div></details>`;
  const sub = t => `<div class="sub">${esc(t)}</div>`;
  function renderEditor() {
    if (!T) return;
    const st = $('#main').scrollTop;
    const dayLabel = (d, i) => ({html: leg({n: i + 1, date: d.date || '', a: txt(d.title || d.route || '')})});
    let h = `<div class="hero"><h2>${tr('Επεξεργασία')}</h2><p>${tr('Οι αλλαγές σώζονται αμέσως. Άφησε κενό ό,τι δεν χρειάζεσαι.')}</p></div>`;
    h += box(
      'basics',
      tr('Βασικά'),
      () =>
        fields('', FS.basics) +
        `<label class="fl ck"><input type="checkbox" data-haspass ${T.pass ? 'checked' : ''}><span>${tr('Έχω πάσο ή κάρτα μετακινήσεων (π.χ. Interrail, Eurail, JR Pass, Swiss Travel Pass, κάρτα μετρό)')}</span></label>` +
        (T.pass ? fields('pass', FS.pass) : '')
    );
    h += box(
      'days',
      `${tr('Μέρες (')}${T.days.length})`,
      () =>
        T.days
          .map((d, i) =>
            box(
              'day.' + i,
              dayLabel(d, i),
              () =>
                fields('days.' + i, FS.day) +
                sub(tr('Πρόγραμμα της μέρας')) +
                cards('days.' + i + '.rows', FS.row, 'row', tr('Γραμμή προγράμματος')) +
                sub(tr('Φαγητό')) +
                cards('days.' + i + '.meals', FS.meal, 'meal', tr('Γεύμα')) +
                sub(tr('Επιπλέον ενότητες')) +
                cards('days.' + i + '.sections', FS.sec, 'sec', tr('Ενότητα')) +
                `<div class="btns"><button class="btn small" type="button" data-dup="${i}">${tr('Αντίγραφο της μέρας')}</button><button class="btn small" type="button" data-rmday="${i}">${tr('Διαγραφή μέρας')}</button></div>`
            )
          )
          .join('') + `<button class="btn pri" type="button" data-addday>${tr('+ Νέα μέρα')}</button>`
    );
    h += box(
      'stays',
      `${tr('Καταλύματα (')}${T.stays.length})`,
      () =>
        tr('<p class="muted" style="margin-top:0">Σε κάθε μέρα διαλέγεις μετά σε ποιο κατάλυμα κοιμάσαι.</p>') +
        cards('stays', FS.stay, 'stay', tr('Κατάλυμα'))
    );
    h += box('tickets', `${tr('Εισιτήρια και κρατήσεις (')}${T.tickets.length})`, () =>
      cards('tickets', FS.ticket, 'ticket', tr('Εισιτήριο'))
    );
    h += box(
      'budget',
      'Budget',
      () => fields('budget', FS.budget) + sub(tr('Κατηγορίες')) + cards('budget.cats', FS.cat, 'cat', tr('Κατηγορία'))
    );
    h += box('lists', `${tr('Λίστες (')}${T.lists.length})`, () =>
      cards(
        'lists',
        p =>
          fields(p, FS.list) +
          sub(tr('Ομάδες')) +
          cards(p + '.groups', FS.group, 'group', tr('Ομάδα')) +
          sub(tr('Πληροφορίες κάτω από τη λίστα')) +
          cards(p + '.info', FS.sec, 'sec', tr('Ενότητα')),
        'list',
        tr('Λίστα')
      )
    );
    h += box('transport', tr('Συμβουλές για μετακινήσεις'), () => cards('transport', FS.sec, 'sec', tr('Ενότητα')));
    h += box('info', tr('Πρακτικές πληροφορίες'), () => cards('info', FS.sec, 'sec', tr('Ενότητα')));
    h += box(
      'sos',
      'SOS',
      () =>
        fields('sos', FS.sos) +
        sub(tr('Τηλέφωνα')) +
        cards('sos.calls', FS.call, 'call', tr('Τηλέφωνο')) +
        sub(tr('Πρεσβείες και προξενεία')) +
        cards('sos.embassies', FS.emb, 'emb', tr('Αρχή')) +
        sub(tr('Τι κάνεις αν…')) +
        cards('sos.blocks', FS.sec, 'sec', tr('Οδηγία'))
    );
    h += `<div class="pad"><a class="btn pri wide" href="#today">${tr('Τέλος')}</a>${edNew?.id === curId ? '' : `<button class="btn wide" type="button" data-act="edundo">${tr('Αναίρεσε τις αλλαγές')}</button>`}</div>`;
    $('#ed').innerHTML = h;
    $('#main').scrollTop = st;
  }
  // keep "stay" indexes in days right when stays are moved/removed
  function remapStays(f) {
    T.days.forEach(d => {
      if (d.stay != null) d.stay = f(d.stay);
    });
  }
  function finishEdit() {
    flush();
    edNew = edSnap = null;
    T = norm(T);
    CUR = T.currency;
    saveTrip();
    RC.clear();
    sel = Math.min(Math.max(1, sel), Math.max(1, T.days.length));
    renderAll();
  }

  // ================= Voice: short guided questions, answered by speech or typing
  const VQ = [
    ['title', tr('Πώς να λέγεται το ταξίδι;'), tr('π.χ. Interrail καλοκαίρι')],
    ['from', tr('Από πού ξεκινάς;'), tr('π.χ. Αθήνα')],
    [
      'route',
      tr('Ποια μέρη θα δεις, με τη σειρά, και πόσες νύχτες στο καθένα;'),
      tr('π.χ. Μιλάνο δύο νύχτες, Βενετία μία, Βιέννη τρεις')
    ],
    ['dates', tr('Πότε φεύγεις και πότε γυρίζεις;'), tr('π.χ. 1 Ιουλίου έως 10 Ιουλίου 2027')],
    ['pass', tr('Έχεις πάσο ή κάρτα μετακινήσεων;'), tr('π.χ. Interrail 7 μέρες, JR Pass, ή όχι')],
    ['budget', tr('Πόσα θέλεις να ξοδέψεις συνολικά επί τόπου;'), tr('π.χ. 600 ευρώ')],
    ['stays', tr('Έχεις κλείσει καταλύματα; Πες τα ονόματα.'), tr('π.χ. Hostel Centro, a&o Wien')],
    ['extra', tr('Κάτι άλλο; Πτήσεις, ώρες τρένων, ιδέες.'), tr('π.χ. πτήση 06:55 για Μιλάνο')]
  ];
  let VA = S.get('tc.voice', {}),
    vBusy = false;
  const micSvg =
    '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/></svg>';
  const sttPlugin = () => window.Capacitor?.Plugins?.SpeechRecognition;
  const hasSpeech = () => !!((native && sttPlugin()) || window.SpeechRecognition || window.webkitSpeechRecognition);
  function renderVoice() {
    $('#vqs').innerHTML = VQ.map(
      ([k, q, ph], i) =>
        `<div class="vq" data-vq="${i}"><span class="no">${String(i + 1).padStart(2, '0')}</span><div><label for="vq-${k}">${esc(q)}</label><textarea id="vq-${k}" rows="2" placeholder="${esc(ph)}">${esc(VA[k] || '')}</textarea></div>${hasSpeech() ? `<button class="mic" type="button" data-mic="${i}" aria-label="${tr('Απάντηση με φωνή')}" data-w="${tr('Φωνή')}">${micSvg}</button>` : '<span></span>'}</div>`
    ).join('');
    $('#vhint').innerHTML = hasSpeech()
      ? tr('Η καθοδήγηση διαβάζει κάθε ερώτηση και ακούει την απάντηση.') + TCHelp.q(tr('Η αναγνώριση γίνεται από το κινητό (Google)· αν δεν έχεις κατεβάσει τα ελληνικά για χρήση χωρίς internet, θέλει σύνδεση.'))
      : tr(
          'Σε αυτή τη συσκευή δεν υπάρχει αναγνώριση φωνής για εφαρμογές. Πάτα το μικρόφωνο του πληκτρολογίου σου και μίλα· γράφει το ίδιο.'
        );
    $('[data-act=vguide]').hidden = !hasSpeech();
  }
  function readVoice() {
    VQ.forEach(([k]) => {
      const el = $('#vq-' + k);
      if (el) VA[k] = el.value.trim();
    });
    S.set('tc.voice', VA);
  }
  const voiceText = () =>
    VQ.map(([k, q]) => (VA[k] ? q + '\n' + VA[k] : ''))
      .filter(Boolean)
      .join('\n\n');
  function say(text) {
    const ss = window.speechSynthesis;
    if (!ss || !window.SpeechSynthesisUtterance) return Promise.resolve();
    return new Promise(res => {
      try {
        ss.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = I18N.speech;
        u.rate = 1.05;
        u.onend = u.onerror = res;
        ss.speak(u);
        setTimeout(res, 9000);
      } catch (e) {
        res();
      }
    });
  }
  async function listen(prompt) {
    const P = sttPlugin();
    if (native && P) {
      const av = await P.available();
      if (!av?.available) throw new Error(tr('Η αναγνώριση φωνής δεν είναι διαθέσιμη σε αυτό το κινητό.'));
      let st = await P.checkPermissions();
      if (st.speechRecognition !== 'granted') st = await P.requestPermissions();
      if (st.speechRecognition !== 'granted') throw new Error(tr('Χρειάζεται άδεια για το μικρόφωνο.'));
      const r = await P.start({language: I18N.speech, maxResults: 1, prompt, partialResults: false, popup: true});
      return r?.matches?.[0] || '';
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) throw new Error(tr('Δεν υπάρχει αναγνώριση φωνής.'));
    return new Promise((res, rej) => {
      const s = new SR();
      let got = '';
      s.lang = I18N.speech;
      s.interimResults = false;
      s.maxAlternatives = 1;
      s.onresult = e => {
        got = e.results[0][0].transcript;
      };
      s.onerror = e => (e.error === 'no-speech' ? res('') : rej(new Error(e.error)));
      s.onend = () => res(got);
      s.start();
    });
  }
  async function askOne(i, speak) {
    if (vBusy) return false;
    vBusy = true;
    const [k, q] = VQ[i],
      box = $(`[data-vq="${i}"]`),
      mic = box?.querySelector('.mic');
    $$('.vq.cur').forEach(x => x.classList.remove('cur'));
    box?.classList.add('cur');
    box?.scrollIntoView?.({behavior: reduced() ? 'auto' : 'smooth', block: 'center'});
    let heard = '';
    try {
      if (speak) await say(q);
      mic?.classList.add('on');
      heard = (await listen(q)).trim();
      if (heard) {
        const ta = $('#vq-' + k);
        ta.value = ta.value.trim() && !speak ? ta.value.trim() + ' ' + heard : heard;
        fit(ta);
        readVoice();
      }
    } catch (e) {
      toast(I18N.ours(e.message) ? e.message : tr('Δεν άκουσα· δοκίμασε ξανά ή γράψε την απάντηση'));
      vBusy = false;
      mic?.classList.remove('on');
      return null;
    }
    mic?.classList.remove('on');
    vBusy = false;
    return heard;
  }
  async function guide() {
    readVoice();
    for (let i = 0; i < VQ.length; i++) {
      if (location.hash !== '#voice') return;
      const r = await askOne(i, true);
      if (r === null || r === false) return;
    }
    $$('.vq.cur').forEach(x => x.classList.remove('cur'));
    await say(tr('Τέλος. Πάτα «Φτιάξε πρόχειρο» ή «Συνέχεια με AI».'));
    $('[data-act=vdraft]').scrollIntoView?.({behavior: reduced() ? 'auto' : 'smooth', block: 'center'});
  }

  // ================= Map (OpenFreeMap tiles + MapLibre; lines computed once and kept in the trip)
  let mapAgain = 0,
    mapDay = null,
    mapBusy = false;
  function mapMsg(html, err) {
    const m = $('#mapmsg');
    m.classList.remove('big');
    m.hidden = !html;
    m.innerHTML = html || '';
    m.classList.toggle('err', !!err);
    delete m.dataset.own;
  }
  function renderMap() {
    if (!TCMap.order(T, mapDay).some(l => l.key === legKey)) legKey = null;
    legBar();
    const L = TCMap.legs(T),
      missing = L.filter(l => l.missing || !l.r.geom).length,
      rough = L.filter(l => !l.missing && !l.local && l.r.geom && l.r.approx).length,
      again = L.filter(l => l.r.approx && lineDue(l.r));
    if (mapDay != null && mapDay >= T.days.length) mapDay = null;
    const per = i => L.filter(l => l.di === i).length;
    const d = mapDay != null ? T.days[mapDay] : null;
    $('#mapk').textContent = d ? pad(mapDay + 1) : '∑';
    $('#mapv').innerHTML = d
      ? `<small>${wd(d.date)} ${dm(d.date)} · ${per(mapDay)} ${trn(per(mapDay), tr('μετακίνηση'), tr('μετακινήσεις'))}</small>${ar(esc(txt(d.title || d.route)))}`
      : `<small>${T.days.length} ${trn(T.days.length, tr('μέρα'), tr('μέρες'))} · ${L.length} ${trn(L.length, tr('μετακίνηση'), tr('μετακινήσεις'))}</small>${tr('Όλο το ταξίδι')}`;
    $('[data-mapstep="-1"]').disabled = mapDay == null;
    $('[data-mapstep="1"]').disabled = mapDay === T.days.length - 1;
    $('#maplist').innerHTML =
      `<li><button type="button" role="option" data-mapday="" aria-selected="${mapDay == null}"><b>∑</b><span>${tr('Όλο το ταξίδι')}</span><em>${L.length}</em></button></li>` +
      T.days
        .map(
          (x, i) =>
            `<li><button type="button" role="option" data-mapday="${i}" aria-selected="${mapDay === i}" class="${x.date === today() ? 'now' : ''}"><b>${pad(i + 1)}</b><span><small>${wd(x.date)} ${dm(x.date)}</small>${odText(txt(x.title || x.route), esc, true)}</span><em>${per(i) || ''}</em></button></li>`
        )
        .join('');
    // the lines are looked for by themselves, once for the same journeys; the button is only for what was not found
    const sig =
        curId +
        L.filter(l => l.missing || !l.r.geom).map(l => `|${l.di}.${l.ri}.${l.r.from?.name}>${l.r.to?.name}`),
      net = navigator.onLine !== false,
      auto = net && !mapBusy && ((missing && mapTried !== sig) || again.length > 0);
    $('#mapcalc').hidden = !(missing + rough) || auto || mapBusy || !net;
    $('#mapcalc').textContent = `${tr('Δοκίμασε ξανά')} (${missing + rough})`;
    if (!L.length)
      mapMsg(
        tr(
          'Δεν υπάρχουν ακόμα μετακινήσεις για τον χάρτη. Στην Επεξεργασία, σε κάθε γραμμή του προγράμματος που μετακινείσαι, διάλεξε «Μέσο (για τον χάρτη)» και γράψε «Από» και «Προς». Η γραμμή στον χάρτη μπαίνει μόνη της.'
        )
      );
    else if (missing && (auto || mapBusy) && !TCMap.frame(T, mapDay)?.legs.length) {
      // nothing to draw yet: it says so in the middle, and it moves
      mapMsg('');
      $('#mapmsg').hidden = false;
      $('#mapmsg').classList.add('big');
      $('#mapmsg').innerHTML = TCNet.wait(tr('Φτιάχνω τον χάρτη σου'), 0);
    } else if (missing)
      mapMsg(
        auto || mapBusy
          ? tr('Υπολογίζω διαδρομές…')
          : net
            ? `${missing} ${trn(missing, tr('μετακίνηση δεν βρέθηκε στον χάρτη. Δες αν είναι σωστά το «Από» και το «Προς».'), tr('μετακινήσεις δεν βρέθηκαν στον χάρτη. Δες αν είναι σωστά το «Από» και το «Προς».'))}`
            : `${missing} ${trn(missing, tr('μετακίνηση δεν έχει ακόμα γραμμή. Θα μπει μόνη της όταν έχεις internet.'), tr('μετακινήσεις δεν έχουν ακόμα γραμμή. Θα μπουν μόνες τους όταν έχεις internet.'))}`
      );
    else if (rough)
      mapMsg(
        auto || mapBusy
          ? tr('Υπολογίζω διαδρομές…')
          : tr('Κατά προσέγγιση, με γκρι τελείες: {n}. Δεν βρέθηκε ακόμα η πραγματική γραμμή· δοκιμάζω ξανά μόνη μου αργότερα.').replace('{n}', rough)
      );
    else mapMsg('');
    if (auto)
      setTimeout(() => {
        if (prev === 'map') calcRoutes(sig);
      }, 0);
    TCMap.show($('#mapel'), T, {
      day: mapDay,
      onLeg: k => {
        legKey = k;
        legBar();
      },
      onMeErr: e =>
        toast(
          e === 'denied'
            ? tr('Δεν επιτράπηκε η τοποθεσία. Άνοιξέ τη από τις ρυθμίσεις του κινητού.')
            : tr('Δεν βρέθηκε η θέση σου. Δοκίμασε σε ανοιχτό χώρο.')
        )
    })
      .then(() => {
        if (TCMap.bare)
          mapMsg(
            tr(
              'Ο χάρτης δεν έχει κρατηθεί ακόμα στο κινητό. Βλέπεις τις διαδρομές σου σε απλό φόντο· ο υπόλοιπος έρχεται μόλις έχεις internet.'
            )
          );
        if (legKey) TCMap.focus(legKey);
        window.TCNear?.dots?.();
      })
      .catch(e => {
        window.TCLog?.log('map', e?.message || e);
        clearTimeout(mapAgain);
        mapAgain = setTimeout(() => prev === 'map' && T && navigator.onLine !== false && renderMap(), 3e4);
        mapMsg(tr('Οι δρόμοι του χάρτη δεν κατέβηκαν ακόμα. Βλέπεις τη διαδρομή σου· ξαναδοκιμάζω μόλις έχεις καλό internet.'));
      });
  }
  // the routes one by one, in the order they are travelled (the same numbers as on the map)
  let legKey = null;
  function legBar() {
    const L = T ? TCMap.order(T, mapDay) : [],
      i = L.findIndex(l => l.key === legKey),
      name = p => esc(p?.name || '');
    $('#legbar').hidden = !L.length;
    if (!L.length) return;
    const l = L[i];
    $('#legnow').innerHTML = l
      ? `<small><i>${l.n}</i>${[mapDay == null ? `${tr('Μέρα')} ${l.di + 1}` : '', esc(txt(l.r.t)), esc(MODE_NAME[l.r.mode] || ''), l.r.approx ? tr('κατά προσέγγιση') : ''].filter(Boolean).join(' · ')}</small><b>${ar(`${name(l.r.from)} → ${name(l.r.to)}`)}</b>`
      : `<small>${L.length === 1 ? tr('Μία διαδρομή') : `${L.length} ${tr('διαδρομές με τη σειρά')}`}</small><b>${tr('Πάτα › για να τις δεις μία μία')}</b>`;
    $('[data-legstep="-1"]').disabled = i < 0;
    $('[data-legstep="1"]').disabled = i === L.length - 1;
  }
  function legStep(n) {
    const L = TCMap.order(T, mapDay),
      i = L.findIndex(l => l.key === legKey) + n;
    legKey = L[Math.min(i, L.length - 1)]?.key || null;
    TCMap.focus(legKey);
    legBar();
  }
  function mapKey() {
    const has = new Set(TCMap.legs(T).flatMap(l => [l.r.mode, l.r.approx ? 'approx' : ''])),
      row = (cls, l) => `<li><i class="lg ${cls}"></i><span>${l}</span></li>`;
    sheet(
      tr('Τι σημαίνουν οι γραμμές'),
      `<ul class="legl"><li><b class="num">1</b><span>${tr('Η σειρά: το 1 είναι η πρώτη διαδρομή.')}</span></li><li><b class="arr">›</b><span>${tr('Προς τα πού πηγαίνεις.')}</span></li>${[
        ['train', tr('Τρένο')],
        ['bus', tr('Λεωφορείο')],
        ['metro', tr('Μετρό · τραμ'), 'tram'],
        ['walk', tr('Με τα πόδια')],
        ['flight', tr('Πτήση')],
        ['ferry', tr('Πλοίο')],
        ['approx', tr('Κατά προσέγγιση: δεν βρέθηκε ακόμα η πραγματική γραμμή')]
      ]
        .filter(([m, , x]) => has.has(m) || has.has(x))
        .map(([m, l]) => row(m, l))
        .join(
          ''
        )}${$('#mappoi').hidden ? '' : `<li><i class="lg dot"></i><span>${tr('Κουκίδες: αξιοθέατα, φαγητό, καφέ και μαγαζιά κοντά στη διαδρομή. Πάτα μία για το όνομα.')}</span></li>`}</ul><p>${tr('Με τα βελάκια ‹ › κάτω από τον χάρτη βλέπεις τις διαδρομές μία μία.')}</p><p class="muted">© OpenStreetMap · OpenFreeMap · OpenRailRouting · OSRM</p>`
    );
  }
  // a line that is only approximate is looked for again by itself: soon when a service did not answer (10′, 40′, 3 h… a day at most),
  // every week when there was simply no way (tc.lines.<id>: {journey: [times, when]})
  const lineKey = r => [r.mode, r.from?.name, r.to?.name].join('|'),
    lineDue = (r, id = curId) => TCClock.real() >= (S.get('tc.lines.' + id, {})[lineKey(r)]?.[1] || 0);
  const lineTried = id => (r, busy) => {
    const L = S.get('tc.lines.' + id, {}),
      k = lineKey(r),
      n = (L[k]?.[0] || 0) + 1;
    if (busy == null) delete L[k];
    else L[k] = [n, TCClock.real() + (busy ? Math.min(864e5, 6e5 * 4 ** (n - 1)) : 7 * 864e5)];
    S.set('tc.lines.' + id, L);
  };
  let mapTried = ''; // the journeys without a line that were already looked for
  addEventListener('online', () => prev === 'map' && T && renderMap());
  async function calcRoutes(auto) {
    if (mapBusy) return;
    mapBusy = true;
    flush();
    // the lines belong to this trip, whatever is opened meanwhile
    const T0 = T,
      id = curId,
      mine = () => curId === id && T === T0;
    const keep = () => {
      if (mine()) S.set('tc.trip.' + id, T0);
      else if (curId !== id && trips.some(x => x.id === id)) S.set('tc.trip.' + id, T0);
    };
    const b = $('#mapcalc');
    b.disabled = true;
    try {
      const res = await TCNet.run(
        tr('Διαδρομές'),
        p =>
          TCMap.compute(T0, (d, n) => {
            if (d && d % 10 === 0) keep();
            if (!mine()) return p(d / Math.max(1, n), `${d}/${n}`);
            p(d / Math.max(1, n), `${d}/${n}`);
            b.textContent = `${d}/${n}`;
            mapMsg(`${tr('Υπολογίζω διαδρομές…')} ${d} ${tr('από')} ${n}`);
          }, {again: r => !auto || lineDue(r, id), tried: lineTried(id)}),
        {retry: () => calcRoutes(), thin: !!auto}
      );
      if (mine()) saveTrip();
      else keep();
      if (!auto || res.fail)
        toast(
          res.fail
            ? `${tr('Έτοιμο·')} ${res.fail} ${trn(res.fail, tr('μετακίνηση μπήκε κατά προσέγγιση (ευθεία)'), tr('μετακινήσεις μπήκαν κατά προσέγγιση (ευθεία)'))}`
            : tr('Οι διαδρομές αποθηκεύτηκαν στο ταξίδι')
        );
    } catch (e) {
      toast(tr('Δεν ολοκληρώθηκε· δοκίμασε ξανά'));
    }
    b.disabled = false;
    mapBusy = false;
    // what is still without a line was looked for: not again by itself (unless the internet went away)
    if (navigator.onLine !== false && mine())
      mapTried =
        id +
        TCMap.legs(T0)
          .filter(l => l.missing || !l.r.geom)
          .map(l => `|${l.di}.${l.ri}.${l.r.from?.name}>${l.r.to?.name}`);
    if (prev === 'map') renderMap();
  }
  function mapList(open) {
    const l = $('#maplist');
    l.hidden = !open;
    $('#mapsel').setAttribute('aria-expanded', open);
    if (open) l.querySelector('[aria-selected=true]')?.scrollIntoView?.({block: 'nearest'});
  }

  // ================= settings: language + theme (dark is the default)
  const theme = () => S.get('tc.theme', 'dark'); // the choice: dark, light, sun (big, thick, white) or auto (by the hour)
  const themeNow = x =>
    x === 'auto' ? (TCClock.realDate().getHours() >= 7 && TCClock.realDate().getHours() < 19 ? 'light' : 'dark') : x;
  setInterval(() => {
    if (theme() === 'auto' && document.documentElement.dataset.theme !== themeNow('auto')) setTheme('auto');
  }, 5 * 60e3);
  // the phone's own bars (clock, gesture line) in the colour of the page
  function barsLike() {
    if (!native) return;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0d0d0d',
      hex = bg.length === 4 ? '#' + [...bg.slice(1)].map(c => c + c).join('') : bg;
    window.TCClock.plug('TCNative')
      ?.theme?.({bg: hex})
      .catch(() => {});
  }
  function setTheme(x) {
    S.set('tc.theme', x);
    x = themeNow(x);
    document.documentElement.dataset.theme = x;
    $('meta[name=theme-color]')?.setAttribute('content', x === 'dark' ? '#0d0d0d' : '#ffffff');
    barsLike();
    window.TCMap?.reset?.();
    if (prev === 'map' && T) renderMap();
    renderPrefs();
  }
  function renderPrefs() {
    const seg = (k, opts, cur) =>
      `<div class="opts" role="group">${opts.map(([v, l]) => `<button type="button" data-pref="${k}:${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;
    const row = (label, body) => `<div class="prefrow"><h4>${label}</h4>${body}</div>`;
    const langs = seg(
      'lang',
      [
        ['el', 'Ελληνικά'], // each one in its own language, so that everyone finds theirs
        ['en', 'English'],
        ['es', 'Español'],
        ['de', 'Deutsch'],
        ['it', 'Italiano']
      ],
      I18N.ui || LANG
    );
    const lang = row((I18N.ui || LANG) === 'en' ? 'Language' : tr('Γλώσσα · Language'), langs);
    $$('[data-prefs]').forEach(el => {
      el.innerHTML =
        el.dataset.prefs === 'langtop'
          ? langs
          : el.dataset.prefs === 'lang'
          ? lang
          : lang +
            row(
              tr('Θέμα'),
              seg(
                'theme',
                [
                  ['dark', tr('Σκούρο')],
                  ['light', tr('Φωτεινό')],
                  ['sun', tr('Ήλιος')],
                  ['auto', tr('Αυτόματο')]
                ],
                theme()
              )
            ) +
            row(
              tr('Μέγεθος γραμμάτων'),
              seg(
                'fs',
                [
                  ['', tr('Κανονικά')],
                  ['l', tr('Μεγάλα')],
                  ['xl', tr('Πολύ μεγάλα')]
                ],
                S.get('tc.fs', '')
              )
            ) +
            row(
              tr('Αντίθεση'),
              seg(
                'hc',
                [
                  ['', tr('Κανονική')],
                  ['1', tr('Υψηλή')]
                ],
                S.get('tc.hc', '') ? '1' : ''
              )
            );
    });
  }

  // ================= routing
  const TABS = ['today', 'moves', 'map', 'money', 'tools'],
    CORE = ['lists', 'sos'], // drawn here, opened like tools
    OTHER = ['trips', 'new', 'import', 'voice', 'ai', 'ai-add', 'edit', ...CORE, ...Object.keys(XV)].filter(
      v => !TABS.includes(v)
    ),
    NOTABS = ['new', 'import', 'voice', 'ai', 'ai-add', 'edit', 'ask', 'aikeys', 'wizard', 'days']; // full screen: something is being written
  let prev = null;
  const parent = () => navS[navS.length - 2] || (T ? 'today' : trips.length ? 'trips' : 'new');
  function setHeader(v) {
    const tab = TABS.includes(v),
      root = !T && (v === 'new' || (v === 'trips' && trips.length));
    const own = !T || ['trips', 'new', 'import', 'voice', 'ai', 'settings', 'aikeys', 'wizard', 'days'].includes(v); // screens not about this trip
    $('#htitle').textContent = own ? 'Dromolo' : T.title.trim() || tr('Ταξίδι');
    $('#stxt').textContent = !own ? statusLine() : tr('Ο ταξιδιωτικός σου βοηθός, χωρίς internet');
    const b = $('#hbtn');
    b.hidden = tab || root;
    b.href = '#' + parent();
    $('#hsos').hidden = !T || v === 'sos' || v === 'edit';
    $('#hdone').hidden = v !== 'edit';
    $('#htt').toggleAttribute('data-open', tab);
  }
  // one step back: closes what is open on top, then the tool, then the tab; false = nothing left (the app may close)
  function closeTop() {
    if (window.TCWin.back()) return true;
    const top = $('.cam, .viewer, .phbig, .tour, .bigstamp, .fabink');
    if (top) {
      if (top.matches('.bigstamp')) top.remove();
      const x = top.matches('.fabink, .bigstamp')
        ? null
        : top.querySelector('[data-x], .vx, .px, [data-tour=skip]');
      if (x) x.click();
      else if (top.isConnected && top.onclick) top.click();
      return true;
    }
    if (!$('#maplist').hidden && prev === 'map') {
      mapList(false);
      return true;
    }
    return false;
  }
  function back() {
    if (closeTop()) return true;
    if (X.some(x => x.back?.(prev))) return true;
    if (prev === 'edit') {
      leaveEdit();
      return true;
    }
    if (TABS.includes(prev)) {
      // «go there» from a list of a tool opened this tab: back to that list
      if (ret) {
        navS = ret;
        ret = null;
        location.hash = '#' + navS[navS.length - 1];
        return true;
      }
      if (prev === 'today') return false;
      location.hash = '#today';
      return true;
    }
    if (!T && !trips.length && prev === 'new') return false; // (also after the last trip was deleted: there is no screen before this one)
    if (navS.length < 2 && !T && (prev === 'trips' || prev === 'new') && !(prev === 'new' && trips.length))
      return false;
    location.hash = '#' + parent();
    return true;
  }
  window.TCBack = back; // the phone's back gesture / button (MainActivity)
  // ---- leaving the editor: a trip just started can be dropped, changes to an old one can be undone
  let edNew = null,
    edSnap = null;
  async function leaveEdit() {
    flush();
    const now = JSON.stringify(T);
    if (edNew && edNew.id === curId) {
      const same = edNew.json === now;
      const a = same
        ? 'drop'
        : await choose(tr('Να κρατηθεί το ταξίδι;'), tr('Έχεις γράψει κάτι σε αυτό το νέο ταξίδι.'), [
            ['keep', tr('Κράτησέ το')],
            ['drop', tr('Σβήσε το')],
            ['', tr('Συνέχισε να γράφεις')]
          ]);
      if (!a) return;
      if (a === 'keep') {
        location.hash = '#today';
        return;
      }
      const was = edNew.was;
      edNew = edSnap = null;
      removeTrip(curId);
      if (was && was !== curId) openTrip(was);
      prev = null;
      navS = navS.filter(v => v !== 'edit');
      renderAll();
      location.hash = '#new';
      return;
    }
    location.hash = '#' + (parent() === 'new' ? 'today' : parent());
  }
  function undoEdit() {
    if (!edSnap) return;
    T = norm(JSON.parse(edSnap));
    CUR = T.currency;
    saveTrip();
    renderEditor();
    toast(tr('Οι αλλαγές αναιρέθηκαν'));
  }
  // ---- where a list was left: «back» returns to the same height
  const left = {};
  let ret = null, // the tools behind a tab that was opened from one of their lists
    jump = null;
  document.addEventListener(
    'click',
    e => {
      const a = e.target.closest?.('.view a[href^="#"], .view [data-go]');
      jump =
        a && prev && !TABS.includes(prev) && !NOTABS.includes(prev) && prev !== 'trips' && prev !== 'library'
          ? {S: [...navS], ts: TCClock.real()}
          : null;
    },
    true
  );
  function scrollBack(y) {
    const m = $('#main'),
      at = location.hash;
    m.scrollTop = y;
    if (!y) return;
    // a list that fills up a moment later is brought to the same place, until a finger touches it
    let n = 0;
    const EV = ['touchstart', 'pointerdown', 'wheel'],
      end = () => {
        n = 99;
        EV.forEach(x => m.removeEventListener(x, end));
      };
    EV.forEach(x => m.addEventListener(x, end, {passive: true}));
    const go = () => {
      if (++n > 12 || location.hash !== at) return end();
      if (Math.abs(m.scrollTop - y) > 1) m.scrollTop = y;
      setTimeout(go, 50);
    };
    setTimeout(go, 30);
  }
  function route() {
    let v = location.hash.slice(1) || 'today';
    if (v === 'trains') v = 'moves';
    if (![...TABS, ...OTHER].includes(v)) v = 'today';
    if (!T && (TABS.includes(v) || CORE.includes(v) || v === 'edit' || v === 'ai-add' || (XV[v] && !XV[v].noTrip)))
      v = trips.length ? 'trips' : 'new';
    if (prev === 'edit' && v !== 'edit' && T) finishEdit();
    // another trip was opened, added or deleted while its screens were not showing: none of the old one may stay
    if (T && drawn !== curId) {
      Object.keys(left).forEach(k => delete left[k]);
      renderAll();
    }
    let was = 0;
    if (prev !== v) {
      if (prev) left[prev] = $('#main').scrollTop;
      const from = jump && TABS.includes(v) && TCClock.real() - jump.ts < 800 ? jump.S : null;
      if (!from && navS.includes(v)) was = left[v] || 0;
      if (from || TABS.includes(v)) ret = from;
      jump = null;
      if (TABS.includes(v)) navS = [v];
      else {
        const at = navS.indexOf(v);
        if (at >= 0) navS.length = at + 1;
        else navS.push(v);
      }
      if (v === 'edit') edSnap = JSON.stringify(T);
    }
    const view = v === 'ai-add' ? 'ai' : v;
    const ORDER = [
      ...TABS,
      'trips',
      ...CORE,
      ...Object.keys(XV).filter(x => x !== 'tools'),
      'new',
      'import',
      'voice',
      'ai',
      'ai-add',
      'edit'
    ];
    $('#main').dataset.dir = prev && ORDER.indexOf(v) < ORDER.indexOf(prev) ? 'back' : 'fwd';
    $$('.view').forEach(x => {
      const on = x.id === 'v-' + view;
      x.classList.toggle('on', on);
      if (on && prev && prev !== v) {
        x.classList.remove('enter');
        void x.offsetWidth;
        x.classList.add('enter');
      }
    });
    // the bar stays while a tool is open, on the tab it was opened from
    const tab = TABS.includes(navS[0]) ? navS[0] : null;
    if (tab) $('#tabs .ind').style.transform = `translateX(${TABS.indexOf(tab) * 100}%)`;
    $('#tabs').hidden = !T || NOTABS.includes(v);
    $$('nav.tabs a').forEach(a => {
      if (tab && a.getAttribute('href') === '#' + tab) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    // tabs that depend on the selected day are redrawn when opened
    if (T && prev !== v) ({moves: renderTrains, money: renderMoney, lists: renderLists, sos: renderSos})[v]?.();
    if (T && v === 'today' && prev !== v) centerDay();
    if (T && v === 'today') whole($('#today .dayhead h2')); // (measured only when it can be seen)
    if (v === 'trips') renderTrips();
    if (v === 'edit') renderEditor();
    if (v === 'map' && T) renderMap();
    if (v === 'voice') renderVoice();
    if (view === 'ai') renderAi(v === 'ai-add');
    if (XV[v]) XV[v]();
    hook('route', v, prev);
    if (v === 'new') {
      // the first time the language is asked at the top; later it stays at the end
      $('#v-new .langtop').hidden = !!trips.length;
      $('#v-new .prefs').hidden = !trips.length;
      $('#newh').textContent = trips.length ? tr('Νέο ταξίδι') : tr('Καλώς ήρθες');
      $('#newp').textContent = trips.length ? tr('Διάλεξε πώς θα το φτιάξεις.') : tr('Όλο το ταξίδι σου στο κινητό, και χωρίς internet.');
      $('#newsafe').hidden = !!trips.length;
    }
    setHeader(v);
    if (prev !== v) scrollBack(was);
    prev = v;
  }
  let opening = false;
  let drawn = null; // the trip the screens show now
  function renderAll() {
    RC.clear();
    if (!T) return;
    drawn = curId;
    if (prev) setHeader(prev); // (the title of the trip may have changed)
    renderStrip();
    renderToday();
    const rest = [renderTrains, renderMoney, renderLists, renderSos, prefetchPhotos, () => hook('all')];
    // while the app opens only the first screen is drawn; a tab that is opened meanwhile draws itself (route)
    if (opening && window.TCBoot) {
      const id = curId;
      rest.forEach(f => TCBoot.after(() => T && curId === id && f()));
    } else rest.forEach(f => f());
  }

  // ================= events
  document.addEventListener('click', e => {
    const t = e.target.closest('button,a');
    if (!t) return;
    const ds = t.dataset;
    if (
      X.some(x => {
        try {
          return x.click?.(t, ds, e);
        } catch (err) {
          console.error(err);
          toast(TCNet.why(err));
          return true;
        }
      })
    )
      return;
    // external links open in the phone's browser / apps
    if (native && t.tagName === 'A' && t.target === '_blank' && /^https?:/i.test(t.getAttribute('href') || '')) {
      e.preventDefault();
      location.href = t.href;
      return;
    }
    if (ds.d) {
      sel = +ds.d;
      renderStrip();
      renderToday();
      $('#main').scrollTop = 0;
      return;
    }
    if (ds.go) {
      sel = +ds.go;
      renderStrip();
      renderToday();
    }
    if (t.closest('.rows') && t.tagName === 'BUTTON') {
      const li = t.parentElement;
      window.TCFold?.rows(li);
      li.classList.toggle('open');
      t.setAttribute('aria-expanded', li.classList.contains('open'));
      return;
    }
    if (t.classList.contains('head')) {
      const li = t.parentElement;
      window.TCFold?.rows(li);
      li.classList.toggle('open');
      t.setAttribute('aria-expanded', li.classList.contains('open'));
      return;
    }
    if (ds.pass) {
      setCheck(ds.pass, !checks[ds.pass]);
      $$('#passbar [data-pass]')
        .find(b => b.dataset.pass === ds.pass)
        ?.classList.add('flap');
      return;
    }
    if (ds.copy) {
      copyText(ds.copy).then(ok => toast(ok ? tr('Αντιγράφηκε') : ds.copy));
      return;
    }
    if (ds.del) {
      // (a second fast tap falls on the next one, which has just come under the finger)
      if (performance.now() - delAt < 700) return;
      const f = () => delExp(ds.del);
      window.TCMotion ? TCMotion.out(t.closest('li'), f) : f();
      return;
    }
    if (ds.q != null) {
      const x = $('#quick').q[+ds.q];
      $('#cat').value = x.cat;
      $('#memo').value = x.memo;
      if (x.amt) $('#amt').value = x.amt;
      $('#amt').focus();
      return;
    }
    if (ds.l != null && t.closest('#seg')) {
      list = +ds.l;
      renderLists();
      return;
    }
    if (t.id === 'expcsv') {
      expCsv();
      return;
    }
    if (ds.trip) {
      flush();
      openTrip(ds.trip);
      renderAll();
      location.hash = '#today';
      return;
    }
    if (ds.act === 'blank') {
      const was = curId;
      if (!createTrip(blankTrip())) return;
      edNew = {id: curId, was, json: JSON.stringify(T)};
      OPEN.clear();
      OPEN.add('basics');
      OPEN.add('days');
      OPEN.add('day.0');
      renderAll();
      location.hash = '#edit';
      return;
    }
    if (ds.act === 'back') {
      e.preventDefault();
      back();
      return;
    }
    if (ds.act === 'edundo') {
      undoEdit();
      return;
    }
    if (ds.act === 'delete') {
      const id = curId;
      sure(`${tr('Διαγραφή του «')}${T.title}${tr('» με τα έξοδα και τις λίστες του; Δεν αναιρείται.')}`).then(y => {
        if (!y || id !== curId) return;
        removeTrip(curId);
        renderAll();
        renderTrips();
        setHeader('trips');
        toast(tr('Διαγράφηκε'));
        if (!T) location.hash = '#new';
      });
      return;
    }
    if (ds.pref) {
      const [k, v] = ds.pref.split(':');
      if (k === 'fs' || k === 'hc') {
        S.set('tc.' + k, v);
        if (v) document.documentElement.dataset[k] = v;
        else delete document.documentElement.dataset[k];
        renderPrefs();
        fitAll();
        return;
      }
      if (k === 'theme') setTheme(v);
      else if (v !== (I18N.ui || LANG)) {
        flush();
        I18N.set(v);
        location.reload();
      }
      return;
    }
    if (ds.check) {
      checkImport(ds.check);
      return;
    }
    if (ds.act === 'docdraft') {
      const tx = $('#doctext').value;
      if (!tx.trim()) return;
      let j;
      try {
        j = TCDocs.textToTrip(tx);
      } catch (err) {
        j = {};
      }
      offer('doctext', j, true);
      return;
    }
    if (ds.act === 'docai') {
      setPlan($('#doctext').value, tr('το κείμενο του εγγράφου'));
      location.hash = T ? '#ai-add' : '#ai';
      return;
    }
    if (ds.act === 'aidraft') {
      let j;
      try {
        j = TCDocs.textToTrip([$('#aiwish').value, aiPlan?.text].filter(Boolean).join('\n'));
      } catch (err) {
        j = {};
      }
      // a few words without dates are no draft yet: the step-by-step trip opens with what they do say
      const wish = $('#aiwish').value.trim();
      if (!j?.days?.length && !aiPlan && wish && location.hash === '#ai') {
        TCNet.run(tr('Διαβάζω τι θέλεις…'), () => TCWish.plain(wish), {quiet: true})
          .then(async r => {
            if (await TCWizard.open(r.draft)) toast(r.found ? tr('Δες αν κατάλαβα σωστά και συνέχισε.') : tr('Δεν κατάλαβα πού θέλεις να πας. Γράψε τουλάχιστον μία πόλη.'));
          })
          .catch(e => toast(TCNet.why(e)));
        return;
      }
      offer('aitext', j, true);
      return;
    }
    if (ds.act === 'aigen') {
      aiGenerate();
      return;
    }
    if (ds.act === 'gkeysave') {
      const k = $('#gkey').value.trim();
      if (!/^[\w-]{20,}$/.test(k)) {
        toast(tr('Αυτό δεν μοιάζει με κλειδί Gemini.'));
        return;
      }
      TCAI.save('gemini', k);
      $('#gkey').value = '';
      toastOk(tr('Το κλειδί αποθηκεύτηκε'));
      renderAi(location.hash === '#ai-add');
      return;
    }
    if (ds.act === 'gkeydel') {
      window.TCKeys ? TCKeys.set('gemini', '') : S.set('tc.gemini', '');
      renderAi(location.hash === '#ai-add');
      return;
    }
    if (ds.act === 'noplan') {
      aiPlan = null;
      renderAi(location.hash === '#ai-add');
      return;
    }
    if (ds.act === 'vdraft') {
      readVoice();
      let j;
      try {
        j = TCDocs.voiceToTrip(VA);
      } catch (err) {
        j = {};
      }
      offer('voice', j, true);
      return;
    }
    if (ds.act === 'vai') {
      readVoice();
      setPlan(voiceText(), tr('ό,τι απάντησες με φωνή'));
      location.hash = '#ai';
      return;
    }
    if (ds.act === 'vclear') {
      VA = {};
      S.set('tc.voice', VA);
      renderVoice();
      return;
    }
    if (ds.act === 'vguide') {
      guide();
      return;
    }
    if (ds.mic != null) {
      askOne(+ds.mic);
      return;
    }
    if (ds.act === 'mapcalc') {
      calcRoutes();
      return;
    }
    if (ds.mstep) {
      mDay = Math.max(0, Math.min(T.days.length - 1, mday() + +ds.mstep));
      renderMoney();
      return;
    }
    if (t.id === 'mapsel') {
      mapList($('#maplist').hidden);
      return;
    }
    if (ds.mapday != null) {
      legKey = null;
      mapDay = ds.mapday === '' ? null : +ds.mapday;
      mapList(false);
      renderMap();
      return;
    }
    if (ds.legstep) {
      legStep(+ds.legstep);
      return;
    }
    if (ds.act === 'mapnorth') {
      TCMap.north();
      return;
    }
    if (ds.act === 'mapkey') {
      mapKey();
      return;
    }
    if (ds.mapstep) {
      const n = mapDay == null ? (+ds.mapstep > 0 ? 0 : null) : mapDay + +ds.mapstep;
      legKey = null;
      mapDay = n == null || n < 0 ? null : Math.min(n, T.days.length - 1);
      mapList(false);
      renderMap();
      return;
    }
    if (ds.imp) {
      doImport(ds.imp, ds.src);
      return;
    }
    // editor
    if (ds.add != null && ds.new) {
      gp(ds.add).push(NEW[ds.new]());
      saveSoon();
      renderEditor();
      return;
    }
    if (ds.rm) {
      const [p, i] = ds.rm.split('|'),
        arr = gp(p),
        k = +i;
      const it = arr[k],
        id = curId,
        hasData =
          it &&
          JSON.stringify(it)
            .replace(/"[^"]*":/g, '')
            .replace(/[\[\]{}",\s]|false|null|0/g, '').length > 0;
      const f = () => {
        if (id !== curId || gp(p)?.[k] !== it) return; // (a second tap while it was leaving)
        const cut = () => {
          gp(p).splice(k, 1);
          if (p === 'stays') remapStays(s => (s === k ? null : s > k ? s - 1 : s));
        };
        if (hasData) return takeOut(cut, tr('Διαγράφηκε'));
        cut();
        saveSoon();
        renderEditor();
      };
      window.TCMotion ? TCMotion.out(t.closest('.ecard'), f) : f();
      return;
    }
    if (ds.mv) {
      const [p, i, dir] = ds.mv.split('|'),
        arr = gp(p),
        a = +i,
        b = a + +dir;
      if (b < 0 || b >= arr.length) return;
      [arr[a], arr[b]] = [arr[b], arr[a]];
      if (p === 'stays') remapStays(s => (s === a ? b : s === b ? a : s));
      saveSoon();
      renderEditor();
      return;
    }
    if (ds.addday != null) {
      const last = T.days[T.days.length - 1];
      T.days.push(normDay({date: last ? addDays(last.date, 1) : today(), country: last?.country || ''}));
      OPEN.add('day.' + (T.days.length - 1));
      saveSoon();
      renderEditor();
      return;
    }
    if (ds.dup != null) {
      const k = +ds.dup,
        c = JSON.parse(JSON.stringify(T.days[k]));
      c.date = addDays(c.date, 1);
      T.days.splice(k + 1, 0, c);
      OPEN.add('day.' + (k + 1));
      saveSoon();
      renderEditor();
      return;
    }
    if (ds.rmday != null) {
      const k = +ds.rmday;
      takeOut(() => {
        T.days.splice(k, 1);
        OPEN.delete('day.' + k);
      }, `${tr('Διαγράφηκε η μέρα')} ${k + 1}`);
      return;
    }
  });
  // another currency for a trip that has expenses: the amounts are not left with a sign that is not theirs
  async function askCurrency(to) {
    const from = T.currency,
      id = curId,
      M = window.TCMoney,
      r = await M.ready(from, to),
      n = exp.length;
    if (curId !== id || T.currency !== from) return;
    const v = await choose(
      tr('Άλλο νόμισμα για το ταξίδι;'),
      `${trn(n, tr('Έχεις ήδη ένα έξοδο σε {c}.'), tr('Έχεις ήδη {n} έξοδα σε {c}.')).replace('{n}', n).replace('{c}', from)} ${
        r
          ? tr('Μετατρέπονται με την ισοτιμία {r}, μαζί με το budget.').replace('{r}', `1 ${from} = ${M.fmt(r.rate, to)}${r.on ? ` (${r.on})` : ''}`)
          : tr('Δεν υπάρχει αποθηκευμένη ισοτιμία, άρα δεν μπορώ να τα μετατρέψω. Συνδέσου μία φορά στο internet.')
      }`,
      [
        ...(r ? [['conv', tr('Μετέτρεψέ τα')]] : []),
        ['sign', tr('Τα ποσά είναι ήδη σε {c}').replace('{c}', to)],
        ['', tr('Μένει {c}').replace('{c}', from)]
      ]
    );
    if (curId !== id || T.currency !== from) return;
    if (v) {
      const cents = x => Math.round(x * 100) / 100;
      const ok = atomic(() => {
        if (v === 'conv') {
          exp = exp.map(e => {
            if (e.orig?.cur === to) {
              const {orig, ...x} = e;
              return {...x, amt: orig.amt};
            }
            return {...e, amt: Math.max(0.01, cents(e.amt * r.rate)), orig: e.orig || {amt: e.amt, cur: from, rate: r.rate, on: r.on}};
          });
          S.set('tc.exp.' + curId, exp);
          const B = T.budget,
            whole = x => (x == null ? x : Math.round(x * r.rate));
          B.cats.forEach(c => (c.plan = whole(c.plan)));
          B.reserve = whole(B.reserve);
          T.days.forEach(d => {
            d.foodBudget = whole(d.foodBudget);
            if (d.checkin != null) d.checkin = cents(d.checkin * r.rate);
          });
        }
        T.currency = to;
        CUR = to;
        saveTrip();
      });
      if (ok) toastOk(tr('Το νόμισμα άλλαξε'));
    }
    renderEditor();
    renderMoney();
  }
  function onField(e) {
    const el = e.target;
    if (el.dataset?.p === 'currency' && exp.length) {
      if (e.type === 'change' && el.value !== T.currency) askCurrency(el.value);
      return;
    }
    if (/^days\.\d+\.date$/.test(el.dataset?.p || '')) {
      if (e.type === 'change') moveDay(+el.dataset.p.split('.')[1], el.value);
      return;
    }
    if (el.dataset?.p) {
      sp(el.dataset.p, readField(el));
      if (/\.rows\.\d+\.(mode|from|to)$/.test(el.dataset.p)) {
        const r = gp(el.dataset.p.replace(/\.(mode|from|to)$/, ''));
        r.geom = '';
        r.approx = false;
      }
      saveSoon();
      if (el.dataset.p === 'title') $('#htitle').textContent = T.title.trim() || tr('Ταξίδι');
      return;
    }
    if (el.dataset?.k && e.type === 'change') {
      const k = el.dataset.k,
        on = el.checked;
      setCheck(k, on);
      renderLists();
      if (on && checks[k]) window.TCMotion?.tick([...$$('#lists [data-k]')].find(x => x.dataset.k === k)?.nextElementSibling);
      return;
    }
    if (el.hasAttribute?.('data-haspass') && e.type === 'change') {
      T.pass = el.checked ? T.pass || {name: '', ref: '', valid: '', days: null, note: '', reminder: ''} : null;
      saveSoon();
      renderEditor();
    }
  }
  // Another date for a day: only this one or more of them, and what is written on these days goes along only if the traveller says so
  async function moveDay(i, v) {
    const L = T.days,
      old = L[i]?.date,
      id = curId;
    if (!old || v === old) return;
    if (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(new Date(v + 'T12:00'))) return renderEditor();
    const n = dayDiff(old, v),
      all = L.map(d => addDays(d.date, n)),
      fits = (!i || L[i - 1].date < v) && (i === L.length - 1 || v < L[i + 1].date);
    let to = L.map((d, k) => (k === i ? v : d.date));
    if (L.length > 1 && (!i || !fits)) {
      const a = await window.TCWin.choose(
        tr('Ποιες μέρες αλλάζουν;'),
        `${dm(old)} → ${dm(v)}`,
        [
          ['all', tr('Όλο το ταξίδι')],
          ...(i && i < L.length - 1 ? [['next', tr('Αυτή και οι επόμενες')]] : []),
          ['one', tr('Μόνο αυτή η μέρα')]
        ],
        tr('Αλλαγή ημερομηνίας')
      );
      if (!a || id !== curId) return renderEditor();
      if (a === 'all') to = all;
      if (a === 'next') to = L.map((d, k) => (k < i ? d.date : all[k]));
    }
    const X = window.TCChange.onDays(to);
    let along = true;
    if (X.n || X.j) {
      const what = [X.n && `${X.n} ${trn(X.n, tr('έξοδο'), tr('έξοδα'))}`, X.j && `${X.j} ${trn(X.j, tr('μέρα ημερολογίου'), tr('μέρες ημερολογίου'))}`].filter(Boolean).join(' · ');
      const a = await window.TCWin.choose(
        tr('Να μετακινηθούν μαζί;'),
        `${tr('Στις μέρες που αλλάζουν υπάρχουν')}: ${what}.`,
        [
          ['yes', tr('Ναι, μαζί με τις μέρες')],
          ['no', tr('Όχι, μένουν στις ημερομηνίες τους')]
        ],
        tr('Αλλαγή ημερομηνίας')
      );
      if (!a || id !== curId) return renderEditor();
      along = a === 'yes';
    }
    const u = window.TCChange.dates(to, along);
    if (OPEN.delete('day.' + i)) OPEN.add('day.' + Math.max(0, T.days.findIndex(d => d.date === (u ? v : old))));
    renderEditor();
    if (u)
      toast(tr('Οι ημερομηνίες άλλαξαν.'), {
        label: tr('Αναίρεση'),
        run: async () => id === curId && (await window.TCChange.undo(u)) && renderEditor()
      });
  }
  document.addEventListener('input', onField);
  // Greek in capitals has no accents. Some WebViews keep them with CSS uppercase, so strip them from text
  // shown in uppercase (the disjunctive «ή» keeps its accent, as Greek spelling wants).
  // i18n-off
  const TONOS = {
    ά: 'α',
    έ: 'ε',
    ή: 'η',
    ί: 'ι',
    ό: 'ο',
    ύ: 'υ',
    ώ: 'ω',
    ΐ: 'ϊ',
    ΰ: 'ϋ',
    Ά: 'Α',
    Έ: 'Ε',
    Ή: 'Η',
    Ί: 'Ι',
    Ό: 'Ο',
    Ύ: 'Υ',
    Ώ: 'Ω'
  };
  const capsText = t =>
    t
      .replace(/(^|[^\p{L}])ή(?![\p{L}])/gu, '$1\u0000')
      .replace(/[άέήίόύώΐΰΆΈΉΊΌΎΏ]/g, c => TONOS[c])
      .replace(/\u0000/g, 'ή');
  // i18n-on
  function decap(n) {
    const el = n.nodeType === 3 ? n.parentElement : n;
    if (!el || el.closest('input,textarea,select,script,style')) return;
    const walk = node => {
      if (node.nodeType === 3) {
        if (
          /[άέήίόύώΐΰΆΈΉΊΌΎΏ]/.test(node.data) &&
          getComputedStyle(node.parentElement).textTransform === 'uppercase'
        ) {
          const v = capsText(node.data);
          if (v !== node.data) node.data = v;
        }
      } else if (node.nodeType === 1) node.childNodes.forEach(walk);
    };
    walk(n);
  }
  const capsQ = new Set();
  let capsT = 0;
  const capsRun = () => {
    capsT = 0;
    capsQ.forEach(n => n.isConnected && decap(n));
    capsQ.clear();
  };
  new MutationObserver(m => {
    m.forEach(r => {
      if (r.type === 'characterData') capsQ.add(r.target);
      else r.addedNodes.forEach(n => capsQ.add(n));
    });
    if (!capsT) capsT = requestAnimationFrame(capsRun);
  }).observe(document.body, {childList: true, subtree: true, characterData: true});
  addEventListener('load', () => decap(document.body));
  // the big rows of Expenses stay as they were left: the one that was open (older versions kept many)
  $$('details[data-keep]').forEach((d, i, L) => {
    const k = d.dataset.keep;
    d.open = L.find(x => S.get('tc.keep', {})[x.dataset.keep]) === d;
    d.addEventListener('toggle', () => {
      if (d.classList.contains('closing')) return;
      if (d.open) S.set('tc.keep', {[k]: true});
      else if (S.get('tc.keep', {})[k]) S.set('tc.keep', {});
    });
  });
  // text boxes keep their size and grow only when the text no longer fits (also when filled by code)
  function fit(ta) {
    if (!ta.offsetParent) return;
    ta.style.height = '';
    const base = ta.offsetHeight,
      need = ta.scrollHeight + (ta.offsetHeight - ta.clientHeight);
    const max = parseFloat(getComputedStyle(ta).maxHeight) || Infinity,
      h = Math.min(Math.max(base, need), max);
    ta.style.height = h + 'px';
    ta.classList.toggle('scrolls', need > max);
  }
  let fitting = 0;
  const fitAll = () => {
    if (!fitting)
      fitting = requestAnimationFrame(() => {
        fitting = 0;
        document.querySelectorAll('textarea').forEach(fit);
      });
  };
  document.addEventListener('input', e => {
    if (e.target.tagName === 'TEXTAREA') fit(e.target);
  });
  addEventListener('hashchange', fitAll);
  addEventListener('resize', fitAll);
  document.addEventListener('toggle', fitAll, true);
  new MutationObserver(m => {
    if (
      m.some(r =>
        [...r.addedNodes].some(n => n.nodeType === 1 && (n.tagName === 'TEXTAREA' || n.querySelector?.('textarea')))
      )
    )
      fitAll();
  }).observe(document.body, {childList: true, subtree: true});
  document.addEventListener('change', e => {
    if (
      e.target.dataset?.p &&
      e.target.dataset.t !== 'chk' &&
      e.target.tagName !== 'SELECT' &&
      e.target.type !== 'date'
    )
      return;
    onField(e);
  });
  document.addEventListener(
    'toggle',
    e => {
      const d = e.target;
      if (!d.dataset?.o || d.classList.contains('closing') || d.open === OPEN.has(d.dataset.o)) return;
      openBox(d.dataset.o, d.open);
      renderEditor();
    },
    true
  );
  // the lists of the editor: one section at a time, and one day inside the days (f-fold.js)
  function openBox(k, open) {
    const day = k => /^day\./.test(k);
    if (open) [...OPEN].forEach(x => day(x) === day(k) && OPEN.delete(x));
    if (open) OPEN.add(k);
    else OPEN.delete(k);
  }
  document.addEventListener('tcfold', e => {
    const k = e.target.dataset.o;
    if (!k) return;
    e.preventDefault();
    openBox(k, e.detail);
    window.TCFold.redraw($('#ed'), '[data-o]', x => x.dataset.o, 'div', renderEditor);
  });
  $('#addf').addEventListener('submit', e => {
    e.preventDefault();
    const a = Math.round(TCNum($('#amt').value) * 100) / 100;
    if (!(a > 0) || a >= MAXAMT) {
      toast(a > 0 ? tr('Το ποσό είναι πολύ μεγάλο. Έλεγξέ το.') : tr('Γράψε ένα ποσό μεγαλύτερο από το 0.'));
      $('#amt').focus();
      return;
    }
    const ex = {
      id: uid(),
      amt: a,
      cat: $('#cat').value,
      memo: $('#memo').value.trim().slice(0, 80),
      date: T.days[mday()]?.date || today(),
      ts: TCClock.real()
    };
    if (hook('expense', ex).some(r => r === false)) return;
    if (!saveExp(ex)) return; // (the form stays as it was written)
    $('#amt').value = '';
    $('#memo').value = '';
    hook('expenseSaved', ex);
    draft();
    toastOk(tr('Καταχωρήθηκε'));
  });
  $('#impfile').addEventListener('change', async e => {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = '';
    if (f.size > 25e6) {
      toast(tr('Το αρχείο είναι πολύ μεγάλο'));
      return;
    }
    toast(tr('Διαβάζω το αρχείο…'));
    $('#v-import').classList.remove('got');
    let r;
    try {
      r = await TCDocs.extract(f);
    } catch (err) {
      $('#docbox').hidden = true;
      $('#imptext-res').innerHTML =
        `<div class="note err">${tr('Δεν διαβάστηκε:')} ${escTCNet.why(err)}</div>`;
      return;
    }
    if (r.kind === 'json') {
      $('#docbox').hidden = true;
      $('#imptext').value = r.text;
      fitAll();
      checkImport('imptext');
      return;
    }
    if (!r.text.trim()) {
      $('#docbox').hidden = true;
      $('#imptext-res').innerHTML = tr(
        '<div class="note err">Δεν βρέθηκε κείμενο στο αρχείο. Αν είναι σκαναρισμένο PDF (φωτογραφία), αντίγραψε το κείμενο με το χέρι ή άνοιξέ το σε ένα δωρεάν AI.</div>'
      );
      return;
    }
    $('#imptext-res').innerHTML = '';
    $('#docname').textContent = r.name || tr('Έγγραφο');
    $('#doctext').value = r.text;
    $('#doctext-res').innerHTML = '';
    $('#docbox').hidden = false;
    fitAll();
    $('#docbox').scrollIntoView?.({behavior: reduced() ? 'auto' : 'smooth', block: 'start'});
  });
  addEventListener('hashchange', route);
  // network: offline always works; buttons that need the internet are disabled while offline
  function setNet() {
    const off = navigator.onLine === false;
    document.body.classList.toggle('offline', off);
    $('#net').hidden = !off;
  }
  addEventListener('online', setNet);
  addEventListener('offline', setNet);
  setNet();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      flush();
      return;
    }
    otherTab();
    if (T && prev !== 'edit') {
      const i = dayIdx();
      if (i >= 0) sel = i + 1;
      renderAll();
      setHeader(prev);
    }
  });
  // midnight with the app open: Today and Expenses go to the new day at once. A day that they chose themselves stays, and so does
  // everything that is being written (only these two screens are drawn again, and not under somebody's fingers)
  let dayNow = today(),
    midT;
  function newDay() {
    clearTimeout(midT);
    const t = TCClock.date(),
      left = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1) - t;
    midT = setTimeout(newDay, Math.min(left + 300, 6 * 3600e3));
    if (today() === dayNow) return;
    if (document.activeElement?.closest?.('#v-today') && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      midT = setTimeout(newDay, 2000);
      return;
    }
    const was = dayNow;
    dayNow = today();
    if (!T) return;
    const old = T.days.findIndex(d => d.date === was),
      i = dayIdx();
    if (mDay != null && mDay === old) mDay = null;
    if (i >= 0 && (old < 0 || sel === old + 1)) sel = i + 1;
    renderStrip();
    renderToday();
    renderMoney();
    setHeader(prev);
    hook('newday');
  }
  newDay();
  ['focus', 'pageshow'].forEach(k => addEventListener(k, newDay));
  setInterval(newDay, 20e3); // (a phone that slept is late with its timers, and the rehearsal changes the day)
  setInterval(() => {
    if (T && dayIdx() >= 0 && TABS.includes(prev) && prev !== 'money') {
      renderToday();
      setHeader(prev);
    }
  }, 5 * 60e3);

  // ================= boot
  const API = {
    get mapBusy() {
      return mapBusy;
    },
    listen: p => listen(p),
    hasSpeech: () => hasSpeech(),
    get T() {
      return T;
    },
    get curId() {
      return curId;
    },
    get trips() {
      return trips;
    },
    get sel() {
      return sel;
    },
    set sel(v) {
      sel = v;
    },
    get exp() {
      return exp;
    },
    set exp(v) {
      exp = v;
      if (!S.set('tc.exp.' + curId, exp)) exp = readExp(curId);
    },
    // f as if another trip was the open one (reminders, widget); only reads, only at once: nothing of the screen changes
    as(id, f) {
      if (id === curId) return f();
      const t = S.get('tc.trip.' + id, null);
      if (!t) return undefined;
      const was = [T, curId, exp, checks, sel, mDay, CUR];
      try {
        T = norm(t);
        curId = id;
        exp = readExp(id);
        checks = S.get('tc.chk.' + id, {});
        oldTicks(T, checks);
        CUR = T.currency;
        return f();
      } finally {
        [T, curId, exp, checks, sel, mDay, CUR] = was;
      }
    },
    // another trip on the screen (a tap on its notification). false: it is not there any more
    switchTo(id) {
      if (id === curId) return true;
      flush();
      if (!openTrip(id)) return false;
      renderAll();
      return true;
    },
    ticked: (l, it, date) => ticked(l, it, date),
    expOf: id => (id === curId ? exp : readExp(id)),
    // expenses and ticks were written by another part of the app
    reload() {
      exp = readExp(curId);
      checks = S.get('tc.chk.' + curId, {});
      if (oldTicks(T, checks)) S.set('tc.chk.' + curId, checks);
      look('tc.exp.' + curId);
      look('tc.chk.' + curId);
      CUR = T.currency;
      sel = Math.min(sel, Math.max(1, T.days.length));
    },
    lines: () => navigator.onLine !== false && calcRoutes(true),
    get CUR() {
      return CUR;
    },
    MAXAMT,
    get view() {
      return prev;
    },
    S,
    tr,
    LANG,
    $,
    $$,
    esc,
    ar,
    od,
    odText,
    odParts,
    leg,
    opt,
    rich,
    txt,
    pad,
    ymd,
    today,
    addDays,
    dayDiff,
    dm,
    wd,
    mins,
    short,
    maps,
    telOf,
    uid,
    native,
    money,
    toast,
    saveTrip,
    atomic,
    undoable,
    undo,
    undoHere,
    sig,
    saveSoon,
    flush,
    renderAll,
    renderToday,
    renderEditor: () => prev === 'edit' && renderEditor(),
    // the editor, open at one card (A.editAt('stays', 2))
    editAt(k, i) {
      OPEN.clear();
      OPEN.add(k);
      location.hash = '#edit';
      setTimeout(() => $(`[data-rm="${k}|${i}"]`)?.closest('.ecard')?.scrollIntoView({block: 'start'}), 350);
    },
    renderMoney,
    draft,
    // Expenses on a day of the trip
    moneyDay(i) {
      mDay = i;
      renderMoney();
      $('#main').scrollTop = 0;
      $('#amt')?.focus();
    },
    renderSos,
    renderTrips,
    setHeader,
    back,
    choose,
    sheet,
    done: toastOk,
    mark: () => window.TCWin.svg('ok', 'gtk'), // the green tick, always next to a word
    sure,
    askText,
    aiWriting,
    cover,
    scrollBack,
    route,
    curDay,
    // the trip has ended: nobody is asked any more to prepare, book or correct something in it
    over: () => !!T?.days.length && T.days.at(-1).date < today(),
    dayIdx,
    catOf,
    gemini,
    gkey,
    norm,
    merge,
    capsText,
    parseTripText,
    createTrip,
    blankTrip,
    openTrip,
    shareFile,
    fileName,
    plain,
    fold,
    fillIn,
    hhmm,
    fromTo,
    onMap,
    loadImg,
    arrives,
    copyText,
    fitAll,
    reduced,
    countTo,
    MODE_NAME,
    slot,
    hook
  };
  X.forEach(x => {
    try {
      x.init?.(API);
    } catch (e) {
      console.error(e);
    }
  });
  document.documentElement.lang = I18N.ui || LANG;
  window.I18N?.apply(document.body);
  renderPrefs();
  if (curId && !openTrip(curId)) curId = null;
  if (!T && trips[0]) openTrip(trips[0].id);
  opening = true;
  renderAll();
  opening = false;
  route();
  window.TCBoot ? TCBoot.done(barsLike) : barsLike();
  window.TCApp = {aiPrompt, checkImport, toast, choose}; // for tests, debugging and files.js
})();

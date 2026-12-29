/* Trip Companion → Dromolo: the first name of the app was Trip Companion (com.tripcompanion.app). Android holds Dromolo (com.dromolo.app)
   for another app, so everything has to go from the one to the other, on the same phone. This file and Move.java are the same in both
   (window.TCMove); each one knows from Android which side it is.
   · old: one tap makes a copy of everything in its own private folder, opens the door (Move.java) and brings Dromolo to the front.
   · new: reads it, checks every file (SHA-256) and every text, counts again, and only then says «I have everything».
   · old: then stops its notifications and its group. Nothing of the user is deleted; it offers to be uninstalled, with the numbers of both.
   Cut in the middle at any point: the old one still has everything and the new one takes it again from the beginning, or finishes.
   The phone writes localStorage to its disk some seconds later. So the texts are kept once more as a file (m~ls) before «done» is said, and
   if the app dies in those seconds they are put back from there.
   tc.moving (old): a copy waits · tc.moved (old): the trips live in Dromolo · tc.move (new): {st: 'check' | 'taken' | 'no', counts, trips, files}.
   tc.mvtold, and the same in Move.java: which window has already come by itself. Each one comes once, and once more for every change
   that is made in the old app after the move. The small line of the old app opens it again. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const PART = 3e6, // (divides by three: the pieces of base64 stand one after the other)
      V = 1,
      KEPT = 'm~ls';
    let A,
      S = null, // what Android says
      busy = false,
      w = null;
    const N = () => (window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.TCMove : null);
    const get = k => {
      try {
        return JSON.parse(localStorage.getItem(k));
      } catch (e) {
        return null;
      }
    };
    const hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
    const sum = async x => hex(typeof x === 'string' ? new TextEncoder().encode(x) : await new Response(x).arrayBuffer());

    // ---------- the numbers: the same count on both sides, from what is really kept
    // ls: {key: text}, files: [{enc}], ids: the trips that count (without it all)
    function tally(ls, files, ids) {
      const val = k => {
          try {
            return JSON.parse(ls[k]);
          } catch (e) {
            return null;
          }
        },
        L = (val('tc.trips') || []).filter(t => !ids || ids.includes(t.id)),
        n = f => L.reduce((s, t) => s + (f(t.id) || 0), 0),
        len = x => (Array.isArray(x) ? x.length : 0);
      return {
        trips: L.length,
        days: n(id => len(val('tc.trip.' + id)?.days)),
        exp: n(id => len(val('tc.exp.' + id))),
        ticks: n(id => Object.values(val('tc.chk.' + id) || {}).filter(Boolean).length),
        journal: n(id => Object.values(val('tc.jr.' + id) || {}).filter(e => e?.text || e?.photos?.length).length),
        files: files.length,
        locked: files.filter(f => f.enc).length,
        groups: n(id => (val('tc.glive.' + id) || val('tc.gid.' + id) ? 1 : 0))
      };
    }
    const NAMES = () => ({
      trips: tr('Ταξίδια'),
      days: tr('Μέρες'),
      exp: tr('Έξοδα'),
      ticks: tr('Τικ στις λίστες'),
      journal: tr('Μέρες που έγραψες'),
      files: tr('Φωτογραφίες και έγγραφα'),
      locked: tr('Έγγραφα με PIN'),
      groups: tr('Παρέες')
    });
    const same = (a, b) => !!a && !!b && Object.keys(NAMES()).every(k => a[k] === b[k]);
    const table = (a, b) =>
      `<table class="mvt num"><thead><tr><th></th><th>Trip Companion</th><th>Dromolo</th></tr></thead><tbody>${Object.entries(NAMES())
        .filter(([k]) => a[k] || b[k] || k === 'trips')
        .map(([k, l]) => `<tr${a[k] === b[k] ? '' : ' class="over"'}><td>${A.esc(l)}</td><td>${+a[k] || 0}</td><td>${+b[k] || 0}</td></tr>`)
        .join('')}</tbody></table>`;
    const NOT = () =>
      `<p class="muted">${tr('Δεν περνούν: το κλειδί AI, το δακτυλικό (το PIN μένει το ίδιο), ο κωδικός του αυτόματου αντιγράφου, οι χάρτες χωρίς internet, το widget και οι άδειες του κινητού.')}</p>`;

    const texts = () => {
      const ls = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (/^tc\./.test(k) && !window.TCCopy.SKIP.test(k)) ls[k] = localStorage.getItem(k);
      }
      const P = window.TCSecure?.pin();
      if (P) ls['tc.pin'] = JSON.stringify({...P, bio: false}); // (the fingerprint belongs to the app that asked for it)
      return ls;
    };
    // the texts that say whether something changed since the copy (what the app writes by itself does not count)
    const mine = ls => Object.entries(ls).filter(([k]) => /^tc\.(trips|(trip|exp|chk|jr|docs|prefs)\..+)$/.test(k)).sort();
    const stamp = async ls => sum(JSON.stringify(mine(ls)));

    // ---------- a window that comes by itself comes once, however it is closed. Written the moment it is shown, on the disk (Move.java) and here
    const TOLD = 'tc.mvtold';
    const toldKey = () => [S?.told, get(TOLD)].filter(Boolean);
    async function tell(key) {
      if (S) S.told = key;
      try {
        localStorage.setItem(TOLD, JSON.stringify(key));
      } catch (e) {}
      await N().told?.({key}).catch(() => {});
    }

    // ---------- windows
    function show(o) {
      w?.close('');
      const me = window.TCWin.open({kind: 'info', cls: 'choose mvw', ...o});
      me.stay = true;
      me.onclose = () => ((w = w === me ? null : w), o.after?.());
      return (w = me);
    }
    const act = L =>
      `<div class="wact">${L.map(([a, l], i) => `<button class="btn wide${i ? '' : ' pri'}" type="button" ${a ? `data-act="${a}"` : 'data-c=""'}>${A.esc(l)}</button>`).join('')}</div>`;
    const step = (t, n, all) => {
      if (!w?.el.querySelector('#mvn'))
        show({icon: 'down', drag: false, title: tr('Μεταφορά στο Dromolo'), html: `<div class="wtxt pad"><h2 id="mvt"></h2><p id="mvn" class="num" role="status"></p><p class="muted">${tr('Μην κλείσεις την εφαρμογή. Αν κλείσει, δεν χάνεται τίποτα: ξεκινά από την αρχή.')}</p></div>`});
      w.el.querySelector('#mvt').textContent = t;
      w.el.querySelector('#mvn').textContent = all ? `${n} / ${all}` : '';
    };
    const fail = (why, again) =>
      show({
        kind: 'danger',
        icon: 'warn',
        title: tr('Η μεταφορά δεν ολοκληρώθηκε'),
        html: `<div class="wtxt pad"><h2>${tr('Η μεταφορά δεν ολοκληρώθηκε')}</h2><p>${A.esc(why)}</p><p>${tr('Στο Trip Companion είναι όλα όπως ήταν.')}</p></div>${act([[again, tr('Ξανά')], ['', tr('Κλείσιμο')]])}`
      });

    // ---------- the old app
    async function give() {
      if (busy) return;
      if (TCClock.on) return A.toast(tr('Κλείσε πρώτα την πρόβα.'));
      busy = true;
      try {
        await look();
        if (!S?.here) return offer();
        if (!S.ours) return fail(tr('Το Dromolo σε αυτό το κινητό δεν είναι το δικό μας. Κατέβασέ το ξανά από το κουμπί.'), 'mvget');
        A.flush?.();
        await window.TCSecure?.ready;
        step(tr('Ετοιμάζω τα δεδομένα…'));
        await N().cancel(); // (an older copy goes)
        await N().begin();
        const keys = await TCFiles.keys(),
          files = [];
        for (const k of keys) {
          step(tr('Ετοιμάζω τα δεδομένα…'), files.length + 1, keys.length);
          const r = await TCFiles.getRaw(k);
          if (!r?.blob) continue;
          const n = 'f' + files.length;
          for (let at = 0; at === 0 || at < r.blob.size; at += PART) await N().write({name: n, data: await TCFiles.b64(r.blob.slice(at, at + PART))});
          files.push({k, n, name: r.name, type: r.type, ts: r.ts, size: r.blob.size, sum: await sum(r.blob), ...(r.enc ? {enc: r.enc} : {})});
        }
        A.flush?.();
        const ls = texts(),
          bell = (await window.TCClock.plug('LocalNotifications')?.checkPermissions?.().catch(() => null))?.display === 'granted', // (Dromolo then asks for the same)
          body = JSON.stringify({v: V, bell, from: window.TC_VERSION, ts: TCClock.real(), ls, files, counts: tally(ls, files), stamp: await stamp(ls)}),
          b = new Blob([body]);
        for (let at = 0; at < b.size; at += PART) await N().write({name: 'all', data: await TCFiles.b64(b.slice(at, at + PART))});
        await N().write({name: 'sum', data: btoa(await sum(b))});
        localStorage.setItem('tc.moving', '1');
        window.TCSync?.pause?.();
        await window.TCClock.plug('TCNative')?.cancelOngoing?.(); // (an expense typed there now would not be in the copy)
        await N().ready();
        waiting();
        await N().open({why: 'move'});
      } catch (e) {
        window.TCLog?.log('move', e?.message || e);
        await N().cancel().catch(() => {});
        localStorage.removeItem('tc.moving');
        fail(/ENOSPC|space|Quota/i.test(e?.message || '') ? tr('Δεν υπάρχει αρκετός χώρος στο κινητό. Ελευθέρωσε λίγο και δοκίμασε ξανά.') : tr('Κάτι σταμάτησε την αντιγραφή.'), 'mvgive');
      } finally {
        busy = false;
      }
    }
    const waiting = () =>
      show({
        icon: 'down',
        title: tr('Μεταφορά στο Dromolo'),
        html: `<div class="wtxt pad"><h2>${tr('Συνέχισε στο Dromolo')}</h2><p>${tr('Όλα είναι έτοιμα και το Dromolo τα παίρνει. Μην αλλάξεις κάτι εδώ μέχρι να τελειώσει.')}</p></div>${act([['mvopen', tr('Άνοιξε το Dromolo')], ['mvback', tr('Ακύρωση, μένω εδώ')]])}`
      });
    const WHAT = () => `<p>${tr('Περνούν όλα: ταξίδια, έξοδα, τικ, ημερολόγιο, φωτογραφίες, έγγραφα με PIN, παρέα και ρυθμίσεις. Μένουν μέσα στο κινητό σου και καμία άλλη εφαρμογή δεν τα βλέπει.')}</p>${NOT()}`;
    function offer() {
      const here = S?.here;
      show({
        icon: 'down',
        title: tr('Νέο όνομα: Dromolo'),
        html: `<div class="wtxt pad"><h2>${tr('Το Trip Companion γίνεται Dromolo')}</h2><p>${here ? tr('Ίδια εφαρμογή, νέο όνομα. Το Dromolo είναι ήδη στο κινητό σου: με ένα πάτημα περνούν όλα.') : tr('Ίδια εφαρμογή, νέο όνομα. Κατέβασε το Dromolo, άνοιξέ το και πάτα «Φέρε τα ταξίδια μου». Από εκεί και πέρα οι ενημερώσεις βγαίνουν μόνο εκεί.')}</p>${WHAT()}</div>${act(here ? [['mvgive', tr('Πέρασέ τα στο Dromolo')], ['mvlater', tr('Αργότερα')]] : [['mvget', tr('Κατέβασε το Dromolo')], ['mvlater', tr('Αργότερα')]])}`
      });
    }
    // the new one has everything: the numbers of both, and only then the way out
    async function given(alone) {
      if (document.hidden) return; // nobody would see it, and it would count as seen: it comes when the app is on the screen again (visibilitychange)
      let d = {};
      try {
        d = JSON.parse(S.done);
      } catch (e) {}
      const ls = texts(),
        all = same(d.before, d.after),
        now = await stamp(ls),
        still = now === d.stamp;
      // by itself: once after the move, and once more for each change made here since
      if (alone && (still ? toldKey().some(k => k.startsWith(`${d.at}:`)) : toldKey().includes(`${d.at}:${now}`))) return;
      await tell(`${d.at}:${now}`);
      show({
        icon: 'ok',
        title: tr('Όλα είναι στο Dromolo'),
        html: `<div class="wtxt pad"><h2>${tr('Όλα είναι στο Dromolo')}</h2>${d.before ? table(d.before, d.after || {}) : ''}<p>${tr('Εδώ δεν σβήστηκε τίποτα. Οι ειδοποιήσεις και η παρέα δουλεύουν πια μόνο στο Dromolo.')}</p>${still ? '' : `<p class="over">${tr('Μετά τη μεταφορά άλλαξε κάτι εδώ. Αν το θέλεις, πέρασέ τα ξανά πριν σβήσεις αυτή την εφαρμογή.')}</p>`}</div>${act([
          ['mvsee', tr('Άνοιξε το Dromolo')],
          ...(all && still && S.here ? [['mvbye', tr('Απεγκατάσταση του Trip Companion')]] : []),
          ...(still ? [] : [['mvgive', tr('Πέρασέ τα ξανά')]]),
          ['mvstay', tr('Συνέχισε εδώ, χωρίς το Dromolo')]
        ])}`
      });
    }
    async function back(quiet) {
      if (!quiet && !(await A.sure(tr('Οι ειδοποιήσεις και η παρέα γυρίζουν εδώ. Αν έχεις και το Dromolo, θα χτυπούν και οι δύο.'), tr('Συνέχισε εδώ')))) return;
      await N().cancel();
      localStorage.removeItem('tc.moving');
      localStorage.removeItem('tc.moved');
      w?.close('');
      if (quiet) return window.TCSync?.pause?.(false), A.renderAll?.();
      location.reload();
    }

    // ---------- the new app
    async function text(name) {
      const L = [];
      for (let at = 0; ; ) {
        const r = await N().read({name, at, max: PART});
        if (!r.n) break;
        L.push(TCFiles.unb64(r.data));
        at += r.n;
        if (r.n < PART) break;
      }
      return new Blob(L);
    }
    async function take() {
      if (busy) return;
      if (TCClock.on) return A.toast(tr('Κλείσε πρώτα την πρόβα.'));
      busy = true;
      let why = '';
      try {
        await look();
        if (S?.state !== 'ready') {
          // nothing waits there yet: the old one makes it, and comes back here by itself
          busy = false;
          return S?.can ? await N().open({why: 'move'}) : offer2();
        }
        step(tr('Φέρνω τα ταξίδια σου…'));
        const b = await text('all');
        if ((await sum(b)) !== (await (await text('sum')).text())) throw new Error('sum');
        const M = JSON.parse(await b.text());
        if (M.v > V) return fail((why = tr('Το Dromolo θέλει ενημέρωση για να τα διαβάσει.')), 'mvtake');
        A.flush?.();
        const P = await plan(M);
        if (P.pin) return fail((why = tr('Και οι δύο εφαρμογές έχουν έγγραφα με διαφορετικό PIN. Βγάλε το PIN στα Έγγραφα του Dromolo και δοκίμασε ξανά. Μετά βάζεις ό,τι θέλεις.')), 'mvtake');
        await window.TCCopy.sweep();
        let n = 0;
        for (const f of P.files) {
          step(tr('Φέρνω τα ταξίδια σου…'), ++n, P.files.length);
          const blob = new Blob([await text(f.n)], {type: f.type});
          await TCFiles.putRec(window.TCCopy.NEW + f.to, {blob, name: f.name, type: f.type, ts: f.ts, ...(f.enc ? {enc: f.enc} : {})});
          // read back from where it was written, not from what was in the hand
          const r = await TCFiles.getRaw(window.TCCopy.NEW + f.to);
          if (!r?.blob || r.blob.size !== f.size || (await sum(r.blob)) !== f.sum) throw new Error('file ' + f.n);
        }
        const at = TCClock.real(),
        st = {st: 'check', id: String(at), counts: M.counts, stamp: M.stamp, from: M.from, at, trips: P.trips, files: P.all.map(f => [f.to, f.sum, f.n]), notif: !!P.notif};
        await TCFiles.putRec(KEPT, {blob: new Blob([JSON.stringify({...P.ls, 'tc.move': JSON.stringify(st)})])});
        put({...P.ls, 'tc.move': JSON.stringify(st), 'tc.restored': JSON.stringify([...P.keep, ...P.files.map(f => f.to)])}, P.empty);
        for (const [k, v] of Object.entries(P.ls)) if (localStorage.getItem(k) !== v) throw new Error('text ' + k);
        await window.TCCopy.settle();
        await finish(st);
        location.reload();
      } catch (e) {
        window.TCLog?.log('move', e?.message || e);
        if (get('tc.move')?.st !== 'check') {
          await window.TCCopy.sweep().catch(() => {});
          await TCFiles.del(KEPT).catch(() => {});
        }
        why ||= /Quota|space|exceed/i.test(`${e?.name} ${e?.message}`) ? tr('Δεν υπάρχει αρκετός χώρος στο κινητό. Ελευθέρωσε λίγο και δοκίμασε ξανά.') : tr('Κάτι σταμάτησε την αντιγραφή.');
        fail(why, get('tc.move')?.st === 'check' ? 'mvretry' : 'mvtake');
      } finally {
        busy = false;
      }
    }
    // what goes where. Nothing that is already here is ever written over: a trip that is in both and differs comes as a second one
    async function plan(M) {
      const here = texts(),
        old = get('tc.trips') || [],
        keys = await TCFiles.keys(),
        empty = !old.length && !keys.length,
        L = JSON.parse(M.ls['tc.trips'] || '[]'),
        my = get('tc.pin'),
        their = M.ls['tc.pin'] && JSON.parse(M.ls['tc.pin']);
      const recs = await Promise.all(keys.map(k => TCFiles.getRaw(k)));
      const lockedHere = recs.some(r => r?.enc),
        lockedThere = M.files.some(f => f.enc);
      if (my && their && lockedHere && lockedThere && JSON.stringify({...my, bio: 0}) !== JSON.stringify({...their, bio: 0})) return {pin: true};
      const uid = () => Math.random().toString(36).slice(2, 10) + TCClock.real().toString(36),
        part = (k, id) => k.split('.').slice(2).includes(id),
        ids = {},
        ren = {},
        skip = new Set();
      for (const t of L) {
        ids[t.id] = t.id;
        if (!old.some(x => x.id === t.id)) continue;
        if (['trip', 'exp', 'chk', 'jr', 'docs'].every(k => (here[`tc.${k}.${t.id}`] ?? null) === (M.ls[`tc.${k}.${t.id}`] ?? null))) skip.add(t.id);
        else {
          ids[t.id] = 'm' + uid();
          // (its own files too, so that deleting one trip never takes a photo of the other)
          const txt = Object.entries(M.ls).filter(([k]) => part(k, t.id)).map(x => x[1]).join('\n');
          for (const f of M.files) if (keys.includes(f.k) && txt.includes(f.k)) ren[f.k] = 'f' + uid();
        }
      }
      const change = v => Object.entries(ren).reduce((s, [a, b]) => s.split(a).join(b), v);
      const all = M.files.map(f => ({...f, to: ren[f.k] || f.k})),
        files = all.filter(f => !keys.includes(f.to));
      // a file with the same name and something else inside (it does not happen by itself): better stop than lose one of the two
      for (const f of all) if (keys.includes(f.to) && (await sum((await TCFiles.getRaw(f.to)).blob)) !== f.sum) throw new Error('two files ' + f.k);
      const ls = {},
        group = new Set(old.map(t => get('tc.gid.' + t.id)).filter(Boolean));
      for (const [k, v] of Object.entries(M.ls)) {
        if (!/^tc\./.test(k) || typeof v !== 'string' || (window.TCCopy.SKIP.test(k) && k !== 'tc.pin') || k === 'tc.trips') continue;
        const id = L.find(t => part(k, t.id))?.id;
        if (id && skip.has(id)) continue;
        if (id && ids[id] !== id && /^tc\.(gid|glive)\./.test(k) && group.has(get('tc.gid.' + id))) continue; // already in this group here: never twice
        const to = id ? k.split('.').map((x, i) => (i > 1 && x === id ? ids[id] : x)).join('.') : k;
        if (to === 'tc.pin') {
          if (!my || (lockedThere && !lockedHere)) ls[to] = v;
        } else if (empty || localStorage.getItem(to) === null) ls[to] = change(v);
      }
      ls['tc.trips'] = JSON.stringify([...old, ...L.filter(t => !skip.has(t.id)).map(t => ({...t, id: ids[t.id], ...(ids[t.id] !== t.id ? {title: `${t.title} (Trip Companion)`} : {})}))]);
      return {ls, files, all, empty, keep: keys, trips: L.map(t => ids[t.id]), notif: !!M.bell};
    }
    // all the texts or none
    function put(ls, empty) {
      const was = Object.keys(ls).map(k => [k, localStorage.getItem(k)]);
      try {
        for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v);
      } catch (e) {
        was.forEach(([k]) => localStorage.removeItem(k));
        was.forEach(([k, v]) => v !== null && localStorage.setItem(k, v));
        throw e;
      }
      if (empty && !('tc.cur' in ls)) localStorage.removeItem('tc.cur');
    }
    // everything is counted again from where it is kept; the old one hears «done» only when it is all here
    // late: after a new start. The app may already have put its own hand on the texts, so then only what cannot change by itself must agree
    async function finish(st, late) {
      const ls = {};
      for (let i = 0; i < localStorage.length; i++) ls[localStorage.key(i)] = localStorage.getItem(localStorage.key(i));
      const recs = [];
      for (const [k, s] of st.files) {
        const r = await TCFiles.getRaw(k);
        if (!r?.blob || (await sum(r.blob)) !== s) throw new Error('lost ' + k);
        recs.push(r);
      }
      const after = tally(ls, recs, st.trips);
      // (a second copy of a group trip is not a second member: it does not count as a missing group)
      if (after.groups < st.counts.groups && st.counts.groups <= tally(ls, []).groups) after.groups = st.counts.groups;
      if (late ? ['trips', 'files', 'locked'].some(k => after[k] !== st.counts[k]) : !same(st.counts, after)) throw Object.assign(new Error('numbers'), {after});
      await N().done({counts: JSON.stringify({before: st.counts, after: st.counts, stamp: st.stamp, by: window.TC_VERSION, at: TCClock.real()})});
      localStorage.setItem('tc.move', JSON.stringify({st: 'taken', id: st.id, at: TCClock.real(), counts: st.counts, after, notif: st.notif, tell: true}));
    }
    // a file of the list that is not whole here comes again
    async function mend(st) {
      const M = JSON.parse(await (await text('all')).text());
      for (const [to, s, n] of st.files) {
        const r = await TCFiles.getRaw(to);
        if (r?.blob && (await sum(r.blob)) === s) continue;
        const f = M.files.find(x => x.n === n);
        await TCFiles.putRec(to, {blob: new Blob([await text(n)], {type: f.type}), name: f.name, type: f.type, ts: f.ts, ...(f.enc ? {enc: f.enc} : {})});
      }
    }
    // the app died before the phone wrote the texts down: they are put back from the file
    async function heal() {
      const r = await TCFiles.getRaw(KEPT);
      if (!r) return false;
      const m = get('tc.move');
      if (m) {
        if (m.st === 'taken' && TCClock.real() - m.at > 6e5) await TCFiles.del(KEPT); // (read from the disk after a new start)
        return false;
      }
      const ls = JSON.parse(await r.blob.text());
      for (const [k] of JSON.parse(ls['tc.move']).files) if (!(await TCFiles.getRaw(k))?.blob) return TCFiles.del(KEPT), false; // not whole: the old one still has it all
      put(ls, !get('tc.trips')?.length);
      location.reload();
      return true;
    }
    async function taken(alone) {
      if (document.hidden) return; // (the same)
      const m = get('tc.move'),
        seen = toldKey();
      if (alone && m.id && seen.some(k => k.startsWith(m.id))) {
        localStorage.setItem('tc.move', JSON.stringify({...m, tell: false}));
        if (!seen.includes(m.id + ':bell')) await bell(m); // (the app was closed on that window)
        return;
      }
      if (m.id && !seen.some(k => k.startsWith(m.id))) await tell(m.id);
      localStorage.setItem('tc.move', JSON.stringify({...m, tell: false}));
      show({
        after: () => bell(m),
        icon: 'ok',
        title: tr('Ήρθαν όλα'),
        html: `<div class="wtxt pad"><h2>${tr('Ήρθαν όλα')}</h2>${table(m.counts, m.after || m.counts)}<p>${tr('Το Trip Companion δεν χτυπά πια ειδοποιήσεις. Άνοιξέ το μία φορά για να δεις τους αριθμούς και να το σβήσεις.')}</p>${NOT()}</div>${act([['mvfine', tr('Εντάξει')], ...(S?.here ? [['mvsee', tr('Άνοιξε το Trip Companion')]] : [])])}`
      });
    }
    // the permission belongs to each app: without it nobody would remind now. Asked once, whichever button is tapped
    let asking = null;
    const bell = m => (asking ||= ring(m));
    async function ring(m) {
      if (!m?.notif || toldKey().includes(m.id + ':bell')) return;
      const LN = window.TCClock.plug('LocalNotifications');
      try {
        // first it is asked, then it is written that it was: an app that closes in between asks at its next start, and never forgets it
        const q = (await LN?.checkPermissions())?.display !== 'granted' && LN?.requestPermissions();
        if (m.id) await tell(m.id + ':bell');
        await q;
        A.renderAll?.();
      } catch (e) {}
    }
    function offer2() {
      const L = [];
      if (S.can) L.push(['mvtake', tr('Φέρε τα ταξίδια μου')]);
      // github-only {
      if (!S.can) L.push(['mvget', tr('Κατέβασε την τελευταία έκδοσή του')]);
      // } github-only
      show({
        icon: 'down',
        title: tr('Βρήκα το Trip Companion'),
        html: `<div class="wtxt pad"><h2>${tr('Βρήκα το Trip Companion')}</h2><p>${S.can ? tr('Είναι η ίδια εφαρμογή με το παλιό όνομα. Με ένα πάτημα έρχονται όλα εδώ.') : tr('Είναι η ίδια εφαρμογή με το παλιό όνομα. Για να έρθουν τα ταξίδια σου, ενημέρωσέ το πρώτα στην τελευταία του έκδοση και γύρνα εδώ.')}</p>${WHAT()}</div>${act([...L, ['mvlater', tr('Αργότερα')], ['mvno', tr('Όχι, ξεκινώ από την αρχή')]])}`
      });
    }

    // ---------- when
    const look = async () => (S = await N().state());
    const off = () => !!(localStorage.getItem('tc.moving') || localStorage.getItem('tc.moved'));
    const LATER = 2 * 864e5;
    async function start(why) {
      if (!N() || busy || TCClock.on) return;
      const asked = why === 'move';
      try {
        await look();
      } catch (e) {
        return;
      }
      paint();
      if (S.old) {
        if (asked) return give();
        if (S.state === 'done') {
          localStorage.setItem('tc.moved', '1');
          localStorage.removeItem('tc.moving');
          window.TCSync?.pause?.();
          paint();
          return given(why !== 'look' && (!w || !!w.el.querySelector('[data-act="mvstay"]'))); // (a tap in Dromolo, or a window that waits for this, shows it)
        }
        if (S.state === 'ready') return localStorage.setItem('tc.moving', '1'), waiting();
        if (localStorage.getItem('tc.moving')) return back(true); // (closed while it was getting ready: from the beginning)
        if (w?.el.querySelector('[data-act="mvget"]') && S.here) return offer(); // it has just been installed
      } else {
        await window.TCCopy.ready;
        if (await heal()) return;
        const m = get('tc.move');
        if (m?.st === 'check') {
          // closed after it was written and before the old one heard it
          busy = true;
          try {
            step(tr('Φέρνω τα ταξίδια σου…'));
            if (why === 'again') await mend(m);
            await finish(m, true);
          } catch (e) {
            window.TCLog?.log('move', e?.message || e);
            return fail(tr('Κάτι σταμάτησε την αντιγραφή.'), 'mvretry');
          } finally {
            busy = false;
          }
          w?.close('');
          return taken(true);
        }
        if (m?.tell || (m?.id && m.notif && m.st === 'taken' && !toldKey().includes(m.id + ':bell'))) return taken(true);
        if (!S.here || !S.ours) return;
        if (S.state === 'ready' && (asked || !m)) return take();
        if (asked) return m?.counts ? taken() : offer2();
        if (m) return;
        if (w?.el.querySelector('[data-act="mvget"]') && S.can) return offer2();
      }
      const t = get('tc.mvask') || 0;
      if (TCClock.real() < t + LATER || document.hidden) return;
      const ask = (n = 0) => (window.TCWin.busy() && n < 60 ? setTimeout(ask, 1000, n + 1) : w || busy || (S.old ? offer() : offer2()));
      ask();
    }
    // one line, always at the same place, until it is over
    function paint() {
      const el = A.$('#mvbar');
      if (!el || !S) return;
      const m = get('tc.move'),
        t = S.old
          ? S.state === 'done'
            ? tr('Τα ταξίδια σου είναι πια στο Dromolo')
            : tr('Το Trip Companion γίνεται Dromolo')
          : S.here && S.ours && !m
            ? tr('Φέρε τα ταξίδια σου από το Trip Companion')
            : '';
      el.hidden = !t;
      el.innerHTML = t ? `<button type="button" data-act="mvwin">${window.TCWin.svg('down')}<b>${A.esc(t)}</b><span aria-hidden="true">›</span></button>` : '';
    }
    // in the settings, for the one who said no and thought again
    const line = () =>
      S && !S.old && S.here && S.ours && get('tc.move')?.st === 'no'
        ? `<button class="golink" type="button" data-act="mvwin"><b>${tr('Φέρε τα ταξίδια σου από το Trip Companion')}</b><span>${tr('Είναι η ίδια εφαρμογή με το παλιό όνομα.')}</span></button>`
        : '';
    // a copy of the old app that was put here by hand (the web page of the iPhone: another address is another storage, nobody can carry it over)
    // counts: what the copy holds, kept by restore() (f-tools.js). Counted again from where everything is now, and both are shown once
    const all = async () => (await Promise.all((await TCFiles.keys()).map(k => TCFiles.getRaw(k)))).filter(Boolean);
    async function came() {
      const m = get('tc.bknum');
      if (!m) return;
      localStorage.removeItem('tc.bknum');
      const now = tally(texts(), await all()),
        ok = same(m, now),
        t = ok ? tr('Ήρθαν όλα') : tr('Δεν ήρθαν όλα');
      show({
        kind: ok ? 'info' : 'danger',
        icon: ok ? 'ok' : 'warn',
        title: t,
        html: `<div class="wtxt pad"><h2>${t}</h2>${table(m, now)}<p>${ok ? tr('Στο παλιό Trip Companion δεν σβήστηκε τίποτα. Σβήσ’ το μόνο αφού δεις εδώ τα ταξίδια σου.') : tr('Μη σβήσεις το παλιό Trip Companion: τα έχει ακόμα. Φτιάξε εκεί νέο αντίγραφο και δοκίμασε ξανά.')}</p></div>${act([['', tr('Εντάξει')]])}`
      });
    }
    window.TCMove = {off, go: start, line, tally, table, texts, all, names: () => Object.entries(NAMES()), _test: {tally, plan, give, take, start, stamp, state: () => S}};
    return {
      init(api) {
        A = api;
        if (get('tc.bknum')) Promise.resolve(window.TCCopy?.ready).then(() => setTimeout(() => came().catch(e => window.TCLog?.log('move', e?.message || e)), 900));
        if (!N()) return;
        setTimeout(start, 900);
        document.addEventListener('visibilitychange', () => document.hidden || setTimeout(start, 400));
      },
      click(t, ds) {
        const f = {
          mvwin: () => (S.old ? (S.state === 'done' ? given() : offer()) : offer2()),
          mvgive: give,
          mvtake: take,
          mvretry: () => start('again'),
          mvno: () => {
            localStorage.setItem('tc.move', JSON.stringify({st: 'no'}));
            w?.close('');
            paint();
          },
          mvsee: async () => {
            if (!S.old) {
              const m = get('tc.move');
              w?.close('');
              await bell(m); // (the question of the phone first, then the other app)
            }
            N().open({why: 'look'}).catch(() => {});
          },
          mvopen: () => N().open({why: 'move'}).catch(() => A.toast(tr('Δεν άνοιξε. Άνοιξέ το από την αρχική οθόνη του κινητού.'))),
          mvback: () => back(true),
          mvstay: () => back(),
          mvbye: () => N().uninstall(),
          mvfine: () => w?.close(''),
          mvlater: () => {
            localStorage.setItem('tc.mvask', JSON.stringify(TCClock.real()));
            w?.close('');
          },
          // github-only {
          mvget: () => {
            const a = document.createElement('a');
            a.href = `https://github.com/dromolo-app/trip-library/releases/latest/download/${S.old ? 'TripPlanner-Dromolo' : 'TripCompanion'}.apk`;
            a.target = '_blank';
            a.rel = 'noopener';
            document.body.append(a);
            a.click();
            a.remove();
          }
          // } github-only
        }[ds.act];
        if (!f) return false;
        f();
        return true;
      },
      _test: {tally}
    };
  })()
);

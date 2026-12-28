/* Trip Companion — group trip without a server. The trip gets a group id (tc.gid.<id>); the friends share it as a file
   (the Android share sheet: Quick Share / Bluetooth / Wi-Fi Direct, WhatsApp, Viber…) or, offline face to face, as
   QR codes (one or more, scanned with the camera of the other phone). Expenses merge by id, deletions travel as
   tombstones (tc.expdel.<id>), the plan merges row by row (f-merge.js) with a diary of what was deleted or changed (tc.glog.<id>: {log, snap, rows,
   peers}); a friend with an older version sends no diary, so what vanished since their last packet is found from what they had sent then. «Who owes whom» from
   f-money's balances. window.TCGroup = {receive, packet, pack, unpack, gid, render}; live sync is f-sync.js. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const CH = 700; // characters per QR code
    let A,
      qr = null,
      scan = {},
      last = null,
      badSaid = '',
      qrTo = '',
      qrInfo = null;
    const K = (k, id = A.curId) => `tc.${k}.${id}`;
    const gid = () => {
      let g = A.S.get(K('gid'), '');
      if (!g) {
        g = A.uid() + A.uid();
        A.S.set(K('gid'), g);
      }
      return g;
    };
    const me = () => A.S.get(K('me'), '');
    const dels = (id = A.curId) => A.S.get(K('expdel', id), []);
    // ---------- packing (deflate + base64url; plain when the browser cannot compress)
    const b64u = u8 => {
      let s = '';
      for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    const unb64u = s => {
      s = s.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      const b = atob(s),
        u = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return u;
    };
    async function pack(o) {
      const s = new TextEncoder().encode(JSON.stringify(o));
      if (window.CompressionStream) {
        try {
          const z = new Uint8Array(
            await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()
          );
          return 'z' + b64u(z);
        } catch (e) {}
      }
      return 'j' + b64u(s);
    }
    async function unpack(s) {
      const u = unb64u(s.slice(1));
      if (s[0] === 'z') return JSON.parse(new TextDecoder().decode(await window.TCDocs.inflateRaw(u, 20e6)));
      return JSON.parse(new TextDecoder().decode(u));
    }
    function packet(withTrip, since = 0) {
      A.flush?.();
      return {
        t: 'tc-sync',
        v: 1,
        gid: gid(),
        title: A.T.title,
        cur: A.T.currency,
        from: me(),
        ts: TCClock.real(),
        tsave: A.S.get(K('tsave'), 0),
        ...(since ? {since} : {}),
        exp: A.exp
          .filter(e => !since || (e.ts || 0) > since)
          .map(e => {
            const {photo, ...x} = e;
            return x;
          }),
        del: dels(),
        polls: polls(),
        ...window.TCPeople.pack(),
        notes: myNotes(),
        ...(withTrip ? {trip: JSON.parse(JSON.stringify(A.T)), rlog: diary().log} : {})
      };
    }
    // the diary of this trip, with what I changed since the last exchange
    function diary() {
      const s = A.S.get(K('glog'), {}),
        o = TCMerge.observe(s.log || {}, s.snap, A.T, A.S.get(K('tsave'), 0) || TCClock.real(), s.rows),
        n = {log: o.log, snap: o.snap, rows: o.rows, peers: s.peers || {}};
      if (JSON.stringify(n) !== JSON.stringify(s)) A.S.set(K('glog'), n);
      return n;
    }
    const twins = () => {
      const ok = A.S.get(K('gok'), []);
      const log = A.S.get(K('glog'), {}).log || {},
        now = TCMerge.keys(A.T);
      return [
        ...TCMerge.twins(A.T, log),
        // a stay, a ticket, a list …
        ...Object.keys(log)
          .filter(k => log[k].c && now.has(k))
          .map(k => ({root: k, gone: true, thing: now.get(k).v, rows: []}))
      ].filter(x => !ok.includes(okKey(x)));
    };
    const okKey = x => x.root + x.rows.length + (x.gone ? 'x' : '');
    const stamp = () => A.sig(A.T) + TCMerge.hash(JSON.stringify(A.exp));
    // ---------- merging what a friend sent
    // quiet: came by live sync — no change of screen, and a message only when something of mine went or needs an answer. true = everything of it is in
    async function receive(src, quiet) {
      let P;
      try {
        P = typeof src === 'string' ? JSON.parse(src) : src;
      } catch (e) {
        A.toast(tr('Το αρχείο δεν είναι αρχείο παρέας.'));
        return;
      }
      if (P?.t !== 'tc-sync' || !P.gid) {
        A.toast(tr('Το αρχείο δεν είναι αρχείο παρέας.'));
        return;
      }
      if (damaged(P)) {
        window.TCLog?.log('group', 'damaged packet');
        if (!quiet) A.toast(tr('Το αρχείο της παρέας είναι χαλασμένο. Δεν άλλαξε τίποτα. Ζήτα να σου το ξαναστείλουν.'), null, 'bad');
        return quiet; // (a live packet that cannot be read is not asked for again and again)
      }
      // which of my trips is this?
      let id = A.trips.find(t => A.S.get(K('gid', t.id), '') === P.gid)?.id;
      if (!id) {
        if (!P.trip) {
          A.toast(tr('Δεν έχεις αυτό το ταξίδι ακόμα: ζήτα από τον φίλο σου να σου στείλει το αρχείο με το ταξίδι.'));
          return;
        }
        id = A.createTrip(A.norm(P.trip));
        if (!id) return;
        A.S.set(K('gid', id), P.gid);
        A.S.set(K('tsave', id), TCMerge.sane(P.tsave) || TCClock.real());
        A.S.set(K('glog', id), {log: TCMerge.joinLogs({}, P.rlog), ...(({snap, rows}) => ({snap, rows}))(TCMerge.observe({}, null, A.T, 0)), peers: {}});
      } else if (id !== A.curId) A.openTrip(id);
      const before = {id: A.curId, trip: JSON.stringify(A.T), exp: JSON.stringify(A.exp), del: JSON.stringify(dels()), names: window.TCPeople.pack().aka},
        had = new Set(twins().map(x => x.root)),
        mine = [...TCMerge.keys(A.T).keys()];
      let r;
      if (!A.atomic(() => (r = mix(P)))) return; // nothing came in half, and it was said
      const {added, removed, planned, bad, other} = r;
      if (added || removed || planned) {
        // (also when it came by itself; without room for it the exchange still counts)
        try {
          localStorage.setItem('tc.gundo', JSON.stringify({...before, now: stamp()}));
        } catch (e) {
          A.S.del('tc.gundo');
        }
      }
      const now = TCMerge.keys(A.T),
        see = {label: tr('Δες'), run: () => (location.hash = '#group')},
        two = twins().find(x => !had.has(x.root)),
        say = two
          ? two.gone
            ? tr('Ο ένας έσβησε κάτι που ο άλλος άλλαξε. Κρατήθηκε.')
            : tr('Αλλάξατε και οι δύο την ίδια γραμμή. Κρατήθηκαν και οι δύο.')
          : quiet && planned && mine.some(k => !now.has(k))
            ? tr('Η παρέα άλλαξε ή έσβησε κάτι από το πρόγραμμα.')
            : bad && !(quiet && badSaid === A.curId)
              ? other && window.TCMoney.conv(1, other, A.T.currency) == null
                ? trn(bad, tr('Ένα έξοδο είναι σε {c} και δεν υπάρχει ισοτιμία: δεν μπήκε.'), tr('{n} έξοδα είναι σε {c} και δεν υπάρχει ισοτιμία: δεν μπήκαν.'), {c: other})
                : trn(bad, tr('Ένα έξοδο του αρχείου είναι λάθος και δεν μπήκε.'), tr('{n} έξοδα του αρχείου είναι λάθος και δεν μπήκαν.'))
              : '';
      if (bad) badSaid = A.curId;
      if (quiet) {
        A.renderAll();
        render();
        if (say) A.toast(say, see);
        return true;
      }
      A.renderAll();
      location.hash = '#group';
      render();
      A.toast(
        say || `${tr('Συγχρονίστηκε')}: +${added} ${trn(added, tr('έξοδο'), tr('έξοδα'))}${removed ? `, −${removed}` : ''}${planned ? ' · ' + tr('νέο πρόγραμμα') : ''}`
      );
      return true;
    }
    // what is not even of the right kind: nothing of it is used
    const SUMS = /\|(?:plan|reserve|foodBudget)$|^d\|.*\|checkin$/;
    const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
    const damaged = P =>
      ['exp', 'del', 'polls'].some(k => P[k] != null && !Array.isArray(P[k])) ||
      ['trip', 'notes', 'rlog'].some(k => P[k] != null && !obj(P[k])) ||
      (P.trip && !Array.isArray(P.trip.days)) ||
      typeof P.gid !== 'string';
    // an expense of a friend passes the same limits as the form. null = it does not
    const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(new Date(s + 'T12:00')) && A.ymd(new Date(s + 'T12:00')) === s;
    function clean(e, cur) {
      if (!obj(e) || !e.id || typeof e.amt !== 'number' || !(e.amt > 0) || !(e.amt < A.MAXAMT) || !isDay(e.date)) return null;
      const x = {
        id: String(e.id),
        amt: e.amt,
        cat: String(e.cat ?? ''),
        memo: String(e.memo ?? '').slice(0, 80),
        date: e.date,
        ts: Number.isFinite(e.ts) ? e.ts : 0
      };
      if (typeof e.by === 'string') x.by = e.by;
      if (Array.isArray(e.for) && e.for.length) x.for = e.for.map(String);
      if (obj(e.orig) && e.orig.amt > 0 && /^[A-Z]{3}$/.test(e.orig.cur)) x.orig = e.orig;
      ['fix', 'once'].forEach(k => e[k] && (x[k] = true));
      if (typeof e.fx === 'string') x.fx = e.fx;
      // the friend's trip counts in another currency
      if (cur && cur !== A.T.currency) {
        const v = window.TCMoney.conv(x.amt, cur, A.T.currency);
        if (v == null) return null;
        x.orig = x.orig || {amt: x.amt, cur, rate: v / x.amt, on: ''};
        x.amt = Math.max(0.01, Math.round(v * 100) / 100);
      }
      return x;
    }
    // everything of one packet, written together
    function mix(P) {
      window.TCPeople.join(P); // (first the names, so that nobody is there twice)
      P = {...P, from: typeof P.from === 'string' && P.from ? window.TCPeople.final(P.from) : ''};
      const myDel = new Set(dels()),
        theirDel = new Set(P.del || []);
      let added = 0,
        removed = 0,
        planned = false;
      const have = new Map(A.exp.map(e => [e.id, e]));
      const pcur = /^[A-Z]{3}$/.test(P.cur || P.trip?.currency) ? P.cur || P.trip.currency : '',
        other = !!pcur && pcur !== A.T.currency;
      let bad = 0;
      (P.exp || []).forEach(e => {
        if (e?.id && (have.has(e.id) || myDel.has(e.id))) return;
        const x = clean(e, pcur);
        if (!x) return void bad++;
        have.set(x.id, x);
        added++;
      });
      theirDel.forEach(i => {
        if (have.delete(i)) removed++;
      });
      A.exp = [...have.values()].sort(
        (a, b) => (a.date || '').localeCompare(b.date || '') || (a.ts || 0) - (b.ts || 0)
      );
      A.S.set(K('expdel'), [...new Set([...myDel, ...theirDel])]);
      if (P.trip) {
        const M = window.TCMerge,
          mine = A.S.get(K('tsave'), 0),
          D = diary(),
          they = A.norm(P.trip),
          s2 = M.snap(they),
          who = P.from || '?',
          theirs = M.sane(P.tsave),
          newer = theirs > mine;
        // an older version has no diary: what it had sent before and is not there now, was deleted
        const old = !P.rlog && D.peers[who],
          L2 = P.rlog ? M.joinLogs({}, P.rlog) : old ? M.observe({}, old, they, theirs, {...D.rows, ...old.rows}).log : {},
          log = M.joinLogs(D.log, L2),
          kept = new Set(M.revive(D.log, L2, log)),
          at = (L, p) => L['=' + p]?.ts || 0;
        const T = A.norm(
          M.join(A.T, they, {
            dead: k => !!log[k]?.d,
            first: newer ? 'theirs' : 'mine',
            // (the amounts of the plan are in the friend's own currency: each keeps their own)
            pick: (p, a, b) => (other && SUMS.test(p) ? a : kept.has(a ?? b) ? (a ?? b) : at(D.log, p) !== at(L2, p) ? (at(D.log, p) > at(L2, p) ? a : b) : a == null || b == null ? (a ?? b) : newer ? b : a)
          })
        );
        planned = A.sig(T) !== A.sig(A.T);
        // (or only a line of the map that I did not have)
        if (planned || JSON.stringify(T) !== JSON.stringify(A.T)) {
          Object.keys(A.T).forEach(k => delete A.T[k]);
          Object.assign(A.T, T);
          A.saveTrip();
        }
        // when mine now has something that theirs does not, it is the newest of all and the others must get it too. (An older version
        // never lets go of what I deleted: that is no reason to send again, or it would never end)
        const o = M.observe({}, null, A.T, 0),
          s1 = o.snap,
          K1 = new Set(s1.k),
          K2 = new Set(s2.k),
          more =
            s1.k.some(k => !K2.has(k)) ||
            Object.keys(s1.f).some(p => s1.f[p] !== s2.f[p] && !(other && SUMS.test(p))) ||
            (!!P.rlog && (s2.k.some(k => !K1.has(k)) || Object.keys(s2.f).some(p => !(p in s1.f))));
        A.S.set(K('tsave'), Math.max(mine, theirs) + (more ? 1 : 0));
        A.S.set(K('glog'), {log, snap: s1, rows: o.rows, peers: P.rlog ? D.peers : {...D.peers, [who]: {...s2, rows: M.observe({}, null, they, 0).rows}}});
      }
      last = {from: P.from || tr('φίλο'), added, removed, planned, ts: TCClock.real()};
      if (P.from) {
        const M = A.S.get(K('gsyncp'), {});
        M[P.from] = Math.min(TCClock.real(), P.ts || TCClock.real());
        A.S.set(K('gsyncp'), M);
      }
      // polls: same id = same poll; each person's latest vote wins
      const PL = polls();
      polls(P.polls || []).forEach(q => {
        const e = PL.find(x => x.id === q.id);
        if (!e) {
          PL.push(q);
          return;
        }
        Object.entries(q.votes || {}).forEach(([who, v]) => {
          if (!e.votes[who] || (v.ts || 0) > (e.votes[who].ts || 0)) e.votes[who] = v;
        });
      });
      A.S.set(K('polls'), PL);
      // the friend's journal notes, kept apart from mine
      if (P.from && P.notes) {
        const X = A.S.get(K('jrx'), {});
        Object.entries(P.notes).forEach(([d, t]) => {
          if (!isDay(d) || typeof t !== 'string') return; // (the key comes from somebody else: «__proto__» would reach every object)
          X[d] = X[d] || {};
          if (t) X[d][P.from] = t;
          else delete X[d][P.from];
        });
        A.S.set(K('jrx'), X);
      }
      const names = String(A.T.people);
      window.TCPeople.apply();
      if (names !== String(A.T.people)) A.saveTrip();
      A.S.set(K('gsync'), last);
      return {added, removed, planned, bad, other: other && pcur};
    }
    // going back is a change like any other: the friends get it too, or the next exchange would bring everything again
    async function undo() {
      const b = A.S.get('tc.gundo', null);
      if (!b || b.id !== A.curId) return;
      A.flush?.();
      if (b.now !== stamp() && !(await A.sure(tr('Μετά από αυτή την αλλαγή άλλαξες κι άλλα στο ταξίδι. Αν γυρίσεις πίσω, χάνονται κι εκείνα.'), tr('Αναίρεση')))) return;
      if (b.id !== A.curId || !A.S.get('tc.gundo', null)) return;
      const ok = A.atomic(() => {
        diary();
        Object.keys(A.T).forEach(k => delete A.T[k]);
        Object.assign(A.T, A.norm(JSON.parse(b.trip)));
        A.exp = JSON.parse(b.exp);
        A.S.set(K('expdel'), JSON.parse(b.del));
        window.TCPeople.back(b.names);
        A.S.del('tc.gundo');
        A.S.del(K('gsync'));
        A.saveTrip();
      });
      if (!ok) return;
      A.renderAll();
      last = null;
      render();
      A.toast(tr('Αναιρέθηκε'));
    }
    // ---------- QR: show mine / scan the friend's
    const load = (src, name) =>
      window[name]
        ? Promise.resolve()
        : new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = res;
            s.onerror = () => rej(new Error('lib'));
            document.head.appendChild(s);
          });
    async function showQR(to = qrTo, all = false) {
      await load('lib/qrcode.js', 'qrcode');
      qrTo = to;
      const since = all || !to ? 0 : A.S.get(K('gsyncp'), {})[to] || 0,
        pk = packet(false, since);
      const data = await pack(pk),
        id = A.uid().slice(0, 4),
        n = Math.max(1, Math.ceil(data.length / CH));
      qrInfo = {since, n: pk.exp.length};
      qr = {
        i: 0,
        codes: Array.from({length: n}, (_, k) => `TCS1:${k + 1}/${n}:${id}:${data.slice(k * CH, (k + 1) * CH)}`)
      };
      render();
    }
    function qrSvg(text) {
      const q = window.qrcode(0, 'L');
      q.addData(text);
      q.make();
      return q.createSvgTag({cellSize: 6, margin: 3, scalable: true});
    }
    async function scan1() {
      // the camera reads the codes live, one after the other
      const f = await window.TCCam?.open({
        mode: 'qr',
        onCode: async t => {
          if (window.TCSync?.join(t)) return {done: true};
          return part(t);
        }
      });
      if (f) return;
      // no camera for the page: a photo from the phone's own
      const p = (await TCFiles.pick({accept: 'image/*', camera: true}))[0];
      if (!p) return;
      const t = await window.TCCam.fromImage(p).catch(() => null);
      if (!t) A.toast(tr('Δεν διαβάστηκε ο κωδικός. Φωτογράφισε πιο κοντά, χωρίς αντανάκλαση.'));
      else {
        const r = await part(t);
        if (r?.text) A.toast(r.text);
      }
    }
    async function part(s) {
      const m = /^TCS1:(\d+)\/(\d+):(\w+):(.+)$/s.exec(s);
      if (!m) return {text: tr('Δεν είναι κωδικός της εφαρμογής.')};
      const [, k, n, id, chunk] = m;
      scan[id] = scan[id] || {n: +n, got: {}};
      scan[id].got[k] = chunk;
      const S = scan[id],
        got = Object.keys(S.got).length;
      if (got < S.n) {
        render();
        return {text: `${tr('Πήρα')} ${got}/${S.n} · ${tr('σκάναρε τον επόμενο κωδικό')}`};
      }
      const data = Array.from({length: S.n}, (_, i) => S.got[i + 1]).join('');
      delete scan[id];
      try {
        await receive(await unpack(data));
        return {done: true};
      } catch (e) {
        return {text: e.message || String(e)};
      }
    }
    // ---------- view
    function render() {
      const el = A.$('#groupbody');
      if (!el) return;
      if (!A.T) {
        el.innerHTML = window.TCSync?.html() || '';
        return;
      }
      const P = A.T.people || [],
        bal = window.TCX.find(x => x._test?.balances)?._test.balances(),
        L = last || A.S.get(K('gsync'), null);
      const pending = Object.values(scan)[0];
      el.innerHTML = `<div class="sec"><h3>${tr('Η παρέα')}</h3>${
        P.length >= 2
          ? `<p>${A.esc(P.join(', '))}</p>
        <label class="fl"><span>${tr('Εγώ είμαι')}</span><select id="gme"><option value="">—</option>${P.map(p => `<option ${p === me() ? 'selected' : ''}>${A.esc(p)}</option>`).join('')}</select></label>`
          : `<p class="muted">${tr('Βάλε τα ονόματα της παρέας στην Επεξεργασία (Βασικά → Ποιοι ταξιδεύουν).')}</p><div class="btns"><a class="btn small" href="#edit">${tr('Επεξεργασία')}</a></div>`
      }</div>
      ${twinHtml()}
      ${window.TCSync?.html() || ''}
      <div class="sec"><h3>${tr('Μοιραστείτε το ταξίδι')}</h3>
        <p class="muted">${tr('Στείλε το ταξίδι μαζί με τα έξοδα. Στη λίστα κοινοποίησης διάλεξε Quick Share ή Bluetooth (χωρίς internet), ή WhatsApp, Viber κ.λπ. Ο φίλος το ανοίγει με την εφαρμογή.')}</p>
        <div class="btns"><button class="btn pri" type="button" data-act="gsend">${tr('Στείλε το ταξίδι στην παρέα')}</button><button class="btn" type="button" data-act="gopen">${tr('Άνοιξε αρχείο παρέας')}</button></div></div>
      <div class="sec"><h3>${tr('Συγχρονισμός με QR')}</h3>
        <p class="muted">${tr('Όταν είστε μαζί, χωρίς internet: ο ένας δείχνει τον κωδικό του, ο άλλος τον σκανάρει. Μετά αλλάζετε ρόλους.')}</p>
        ${qr ? `<div class="qrbox">${qrSvg(qr.codes[qr.i])}<div class="qrnav">${qr.codes.length > 1 ? `<button type="button" class="btn small" data-qr="-1" ${qr.i ? '' : 'disabled'}>‹</button><b>${qr.i + 1}/${qr.codes.length}</b><button type="button" class="btn small" data-qr="1" ${qr.i < qr.codes.length - 1 ? '' : 'disabled'}>›</button>` : ''}<button type="button" class="btn small" data-act="gqrclose">${tr('Κλείσιμο')}</button></div></div>` : ''}
        ${
          P.length >= 2
            ? `<label class="fl"><span>${tr('Για ποιον')}</span><select id="gqrto"><option value="">${tr('Όλοι (όλα τα έξοδα)')}</option>${P.filter(
                p => p !== me()
              )
                .map(p => `<option ${p === qrTo ? 'selected' : ''}>${A.esc(p)}</option>`)
                .join('')}</select></label>`
            : ''
        }
        ${qr && qrInfo ? `<p class="muted">${qrInfo.since ? `${tr('Μόνο οι αλλαγές από')} ${new Date(qrInfo.since).toLocaleString(I18N.loc, {dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23'})}: ${qrInfo.n} ${trn(qrInfo.n, tr('έξοδο'), tr('έξοδα'))}. <button class="lnk" type="button" data-act="gqrall">${tr('Στείλε όλα')}</button>` : `${tr('Όλα τα έξοδα')}: ${qrInfo.n}`} · ${qr.codes.length} ${qr.codes.length === 1 ? tr('κωδικός') : tr('κωδικοί')}</p>` : ''}
        <div class="btns"><button class="btn" type="button" data-act="gqr">${tr('Δείξε τον κωδικό μου')}</button><button class="btn" type="button" data-act="gscan">${tr('Σκάναρε τον κωδικό του φίλου')}</button></div>
        ${pending ? `<p class="muted">${tr('Πήρα')} ${Object.keys(pending.got).length}/${pending.n}…</p>` : ''}</div>
      ${L ? `<div class="sec"><h3>${tr('Τελευταίος συγχρονισμός')}</h3><p>${A.esc(L.from)} · ${new Date(L.ts).toLocaleString(I18N.loc, {dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23'})} · +${L.added} ${trn(L.added, tr('έξοδο'), tr('έξοδα'))}${L.removed ? ', −' + L.removed : ''}${L.planned ? ' · ' + tr('νέο πρόγραμμα') : ''}</p>${A.S.get('tc.gundo', null)?.id === A.curId ? `<div class="btns"><button class="btn small" type="button" data-act="gundo">${tr('Αναίρεση')}</button></div>` : ''}</div>` : ''}
      ${P.length >= 2 ? budgetHtml() : ''}
      ${P.length >= 2 ? pollHtml() : ''}
      <div class="sec"><h3>${tr('Ποιος χρωστάει σε ποιον')}</h3>${!bal ? `<p class="muted">${tr('Χρειάζονται τουλάχιστον δύο άτομα στην παρέα.')}</p>` : bal.moves.length ? `<ul class="settle">${bal.moves.map(([a, b, x]) => `<li><span>${A.esc(a)} → ${A.esc(b)}</span><b>${A.money(x)}</b></li>`).join('')}</ul><div class="btns"><button class="btn small" type="button" data-act="gbill">${tr('Στείλε τον λογαριασμό')}</button></div>` : `<p>${tr('Είστε πάτσι.')}</p>`}</div>`;
    }
    // ---------- polls («where do we eat tonight?»)
    // the same thing in two versions, or deleted by one and changed by the other: which one is right, only the people know
    function twinHtml() {
      const L = twins();
      if (!L.length) return '';
      const row = r =>
          `<p><b>${A.esc(A.short(r.v.t) || '—')}</b> <small>${A.wd(r.date)} ${A.dm(r.date)}</small><br>${A.esc(A.txt(r.v.what))}${r.v.how ? `<br><small>${A.esc(A.txt(r.v.how)).slice(0, 160)}</small>` : ''}</p>`,
        btn = (d, t) => `<button type="button" class="btn small" ${d}>${t}</button>`,
        name = v => A.esc(A.txt(v.name || v.title || v.city || v.h || (v.date ? A.wd(v.date) + ' ' + A.dm(v.date) : '')));
      return `<div class="sec" id="gtwin"><h3>${tr('Αλλάξατε και οι δύο το ίδιο')}</h3>${L.map(x =>
        x.gone
          ? `<p class="muted">${tr('Ο ένας το έσβησε και ο άλλος το άλλαξε. Μένει;')}</p><ul class="gtw"><li>${x.thing ? `<p><b>${name(x.thing)}</b></p>` : row(x.rows[0])}</li></ul><div class="btns">${btn(`data-gboth="${A.esc(okKey(x))}"`, tr('Κράτα το'))}${btn(`data-gdrop="${A.esc(x.thing ? x.root : x.rows[0].k)}"`, tr('Σβήσ’ το'))}</div>`
          : `<p class="muted">${tr('Κρατήθηκαν όλες οι εκδοχές. Διάλεξε ποια ισχύει.')}</p><ul class="gtw">${x.rows.map(r => `<li>${row(r)}${btn(`data-gkeep="${A.esc(r.k)}" data-root="${A.esc(x.root)}"`, tr('Κράτα αυτή'))}</li>`).join('')}</ul><div class="btns">${btn(`data-gboth="${A.esc(okKey(x))}"`, tr('Κράτα όλες'))}</div>`
      ).join('')}</div>`;
    }
    function drop(keys) {
      const u = A.undoable(() => {
        const T = A.norm(keys.reduce((T, k) => TCMerge.without(T, k), A.T));
        Object.keys(A.T).forEach(k => delete A.T[k]);
        Object.assign(A.T, T);
      });
      if (u) {
        A.renderAll();
        A.toast(tr('Το πρόγραμμα άλλαξε'), {label: tr('Αναίρεση'), run: () => A.undo(u).then(ok => ok && render())});
      }
      render();
    }
    // only what is really a poll: one that is not would close the page of the group for everybody
    const poll = q =>
      obj(q) && typeof q.id === 'string' && Array.isArray(q.opts)
        ? {
            ...q,
            q: String(q.q ?? ''),
            opts: q.opts.slice(0, 10).map(String),
            votes: Object.fromEntries(Object.entries(obj(q.votes) ? q.votes : {}).filter(([, v]) => Number.isInteger(v?.i)))
          }
        : null;
    function polls(L = A.S.get(K('polls'), [])) {
      return (Array.isArray(L) ? L : []).map(poll).filter(Boolean);
    }
    function myNotes() {
      const J = A.S.get('tc.jr.' + A.curId, {}),
        o = {};
      Object.entries(J).forEach(([d, e]) => {
        if (e.text) o[d] = e.text.slice(0, 4000);
      });
      return o;
    }
    function pollHtml() {
      const PL = polls().slice().reverse(),
        who = me();
      return `<div class="sec"><h3>${tr('Ψηφοφορία')}</h3>
      ${PL.map(q => {
        const n = q.opts.map((_, i) =>
          Object.entries(q.votes)
            .filter(([, v]) => v.i === i)
            .map(([p]) => p)
        );
        const max = Math.max(1, ...n.map(x => x.length));
        return `<div class="poll"><b>${A.esc(q.q)}</b>${q.opts.map((o, i) => `<button type="button" class="popt${q.votes[who]?.i === i ? ' mine' : ''}" data-vote="${A.esc(q.id)}:${i}" ${who ? '' : 'disabled'}><span>${A.esc(o)}</span><i style="--p:${((n[i].length / max) * 100).toFixed(0)}%"></i><small>${n[i].length ? n[i].map(A.esc).join(', ') : ''}</small></button>`).join('')}</div>`;
      }).join('')}
      ${
        who
          ? `<details class="pnew"><summary>${tr('Νέα ψηφοφορία')}</summary><label class="fl"><span>${tr('Ερώτηση')}</span><input type="text" id="pq" maxlength="80" placeholder="${tr('Πού τρώμε απόψε;')}"></label>${[1, 2, 3].map(i => `<label class="fl"><span>${tr('Επιλογή')} ${i}</span><input type="text" class="po" maxlength="40"></label>`).join('')}<div class="btns"><button class="btn small pri" type="button" data-act="pnew">${tr('Φτιάξε')}</button></div></details>
        <p class="muted">${tr('Οι ψήφοι ταξιδεύουν με το αρχείο ή το QR της παρέας.')}</p>`
          : `<p class="muted">${tr('Διάλεξε πρώτα ποιος είσαι («Εγώ είμαι»).')}</p>`
      }</div>`;
    }
    // budget per person: the trip's budget split equally, against what each one has spent (their shares)
    function budgetHtml() {
      const P = A.T.people,
        B = A.T.budget,
        total = B.cats.reduce((s, c) => s + (c.plan || 0), 0) + (B.reserve || 0);
      if (!total) return '';
      const each = total / P.length,
        spent = Object.fromEntries(P.map(p => [p, 0]));
      A.exp.forEach(e => {
        const fw = window.TCPeople.split(e).for;
        fw.forEach(p => {
          if (p in spent) spent[p] += e.amt / fw.length;
        });
      });
      const days = A.T.days.length,
        done = Math.max(1, A.T.days.filter(d => d.date <= A.today()).length),
        pace = Math.min(1, done / days);
      return `<div class="sec"><h3>${tr('Budget ανά άτομο')} · ${A.money(each)}</h3><ul class="pbud">${P.map(p => {
        const pc = (spent[p] / each) * 100;
        return `<li class="${pc > 100 ? 'over' : pc > pace * 100 + 10 ? 'fast' : ''}"><span>${A.esc(p)}</span><i style="--p:${Math.min(100, pc).toFixed(0)}%"><em style="left:${(pace * 100).toFixed(0)}%"></em></i><b>${Math.round(pc)}%</b><small>${A.money(spent[p])}</small></li>`;
      }).join('')}</ul>
      <p class="muted">${tr('Η γραμμή δείχνει πόσο θα έπρεπε να έχει ξοδευτεί μέχρι σήμερα.')}</p></div>`;
    }
    function bill() {
      const bal = window.TCX.find(x => x._test?.balances)?._test.balances();
      if (!bal) return '';
      return [
        A.T.title,
        tr('Ποιος χρωστάει σε ποιον') + ':',
        ...bal.moves.map(([a, b, x]) => `${a} → ${b}: ${A.money(x)}`),
        '',
        `${tr('Σύνολο εξόδων')}: ${A.money(A.exp.reduce((s, e) => s + e.amt, 0))}`
      ].join('\n');
    }
    window.TCGroup = {receive: (s, q) => receive(s, q), packet, pack, unpack, gid, render};
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          if (e.target.id === 'gme') {
            A.S.set(K('me'), e.target.value);
          }
          if (e.target.id === 'gqrto') {
            qrTo = e.target.value;
            if (qr) showQR(qrTo).catch(() => {});
          }
        });
      },
      views: {
        group: Object.assign(() => render(), {noTrip: true})
      },
      route(v) {
        if (v !== 'group') qr = null;
      },
      saved() {
        // (never behind what a friend with a fast clock had sent)
        if (A.curId) A.S.set(K('tsave'), Math.max(TCClock.real(), A.S.get(K('tsave'), 0) + 1));
      },
      expenseDeleted(e) {
        if (e?.id) A.S.set(K('expdel'), [...new Set([...dels(), e.id])]);
      },
      click(t, ds) {
        if (ds.act === 'gsend') {
          const p = packet(true);
          TCFiles.share(
            new Blob([JSON.stringify(p)], {type: 'application/json'}),
            A.fileName(A.T.title + '-parea', 'json')
          ).catch(e => A.toast(e.message || String(e)));
          return true;
        }
        if (ds.act === 'gopen') {
          TCFiles.pick({accept: 'application/json,.json'}).then(async f => {
            if (f[0]) receive(await f[0].text());
          });
          return true;
        }
        if (ds.act === 'gqr') {
          showQR(A.$('#gqrto')?.value || '').catch(e => A.toast(e.message || String(e)));
          return true;
        }
        if (ds.act === 'gqrall') {
          showQR(qrTo, true).catch(e => A.toast(e.message || String(e)));
          return true;
        }
        if (ds.qr) {
          qr.i = Math.max(0, Math.min(qr.codes.length - 1, qr.i + +ds.qr));
          render();
          return true;
        }
        if (ds.act === 'gqrclose') {
          qr = null;
          render();
          return true;
        }
        if (ds.act === 'gscan') {
          scan1().catch(e => A.toast(e.message || String(e)));
          return true;
        }
        if (ds.act === 'gundo') {
          undo();
          return true;
        }
        if (ds.gkeep) {
          drop((twins().find(q => q.root === ds.root)?.rows || []).map(r => r.k).filter(k => k !== ds.gkeep));
          return true;
        }
        if (ds.gdrop) {
          drop([ds.gdrop]);
          return true;
        }
        if (ds.gboth) {
          A.S.set(K('gok'), [...A.S.get(K('gok'), []), ds.gboth].slice(-50));
          render();
          return true;
        }
        if (ds.vote) {
          const [id, i] = ds.vote.split(':'),
            PL = polls(),
            q = PL.find(x => x.id === id);
          if (q && me()) {
            q.votes[me()] = {i: +i, ts: TCClock.real()};
            A.S.set(K('polls'), PL);
            render();
          }
          return true;
        }
        if (ds.act === 'pnew') {
          const q = A.$('#pq').value.trim(),
            o = A.$$('.po')
              .map(x => x.value.trim())
              .filter(Boolean);
          if (!q || o.length < 2) {
            A.toast(tr('Γράψε ερώτηση και τουλάχιστον δύο επιλογές.'));
            return true;
          }
          const PL = polls();
          PL.push({id: A.uid(), q, opts: o, votes: {}, by: me(), ts: TCClock.real()});
          A.S.set(K('polls'), PL);
          render();
          return true;
        }
        if (ds.act === 'gbill') {
          const s = bill();
          TCFiles.shareText(s).then(y => y || A.copyText(s).then(ok => ok && A.toast(tr('Αντιγράφηκε'))));
          return true;
        }
        return false;
      },
      removed(id) {
        ['gid', 'me', 'expdel', 'tsave', 'gsync', 'polls', 'jrx', 'gsyncp', 'glog', 'gok'].forEach(k => A.S.del(K(k, id)));
      },
      _test: {pack, unpack, packet, receive, part, gid}
    };
  })()
);

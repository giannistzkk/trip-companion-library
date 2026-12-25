/* Trip Companion — group trip without a server. The trip gets a group id (tc.gid.<id>); the friends share it as a file
   (the Android share sheet: Quick Share / Bluetooth / Wi-Fi Direct, WhatsApp, Viber…) or, offline face to face, as
   QR codes (one or more, scanned with the camera of the other phone). Expenses merge by id, deletions travel as
   tombstones (tc.expdel.<id>), the plan merges with merge() when the friend's copy is newer. «Who owes whom» from
   f-money's balances. window.TCGroup = {receive, packet, pack, unpack, gid, render}; live sync is f-sync.js. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const CH = 700; // characters per QR code
    let A,
      qr = null,
      scan = {},
      last = null,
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
      if (s[0] === 'z')
        return JSON.parse(
          await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
        );
      return JSON.parse(new TextDecoder().decode(u));
    }
    function packet(withTrip, since = 0) {
      A.flush?.();
      return {
        t: 'tc-sync',
        v: 1,
        gid: gid(),
        title: A.T.title,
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
        notes: myNotes(),
        ...(withTrip ? {trip: JSON.parse(JSON.stringify(A.T))} : {})
      };
    }
    // ---------- merging what a friend sent
    // quiet: came by live sync — no change of screen, no message, no undo step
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
      // which of my trips is this?
      let id = A.trips.find(t => A.S.get(K('gid', t.id), '') === P.gid)?.id;
      if (!id) {
        if (!P.trip) {
          A.toast(tr('Δεν έχεις αυτό το ταξίδι ακόμα: ζήτα από τον φίλο σου να σου στείλει το αρχείο με το ταξίδι.'));
          return;
        }
        A.createTrip(A.norm(P.trip));
        id = A.curId;
        A.S.set(K('gid', id), P.gid);
        A.S.set(K('tsave', id), P.tsave || TCClock.real());
      } else if (id !== A.curId) A.openTrip(id);
      const before = {trip: JSON.stringify(A.T), exp: JSON.stringify(A.exp), del: JSON.stringify(dels())};
      const myDel = new Set(dels()),
        theirDel = new Set(P.del || []);
      let added = 0,
        removed = 0,
        planned = false;
      const have = new Map(A.exp.map(e => [e.id, e]));
      (P.exp || []).forEach(e => {
        if (e?.id && !have.has(e.id) && !myDel.has(e.id) && typeof e.amt === 'number') {
          have.set(e.id, e);
          added++;
        }
      });
      theirDel.forEach(i => {
        if (have.delete(i)) removed++;
      });
      A.exp = [...have.values()].sort(
        (a, b) => (a.date || '').localeCompare(b.date || '') || (a.ts || 0) - (b.ts || 0)
      );
      A.S.set(K('expdel'), [...new Set([...myDel, ...theirDel])]);
      let stamp = 0;
      if (P.trip && (P.tsave || 0) > A.S.get(K('tsave'), 0)) {
        const merged = A.merge(A.T, A.norm(P.trip, true));
        Object.assign(A.T, A.norm(merged));
        planned = true;
        // my copy is now as new as theirs; newer only when it has things that theirs does not
        const more = JSON.stringify(A.T).length > JSON.stringify(A.norm(P.trip)).length;
        stamp = P.tsave + (more ? 1 : 0);
      }
      (P.trip?.people || []).forEach(n => {
        if (!A.T.people.includes(n)) {
          A.T.people.push(n);
          planned = true;
        }
      });
      if (planned) A.saveTrip();
      if (stamp) A.S.set(K('tsave'), stamp);
      last = {from: P.from || tr('φίλο'), added, removed, planned, ts: TCClock.real()};
      if (P.from) {
        const M = A.S.get(K('gsyncp'), {});
        M[P.from] = Math.min(TCClock.real(), P.ts || TCClock.real());
        A.S.set(K('gsyncp'), M);
      }
      // polls: same id = same poll; each person's latest vote wins
      const PL = polls();
      (P.polls || []).forEach(q => {
        if (!q?.id) return;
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
          X[d] = X[d] || {};
          if (t) X[d][P.from] = t;
          else delete X[d][P.from];
        });
        A.S.set(K('jrx'), X);
      }
      A.S.set(K('gsync'), last);
      if (quiet) {
        A.renderAll();
        render();
        return;
      }
      A.S.set('tc.gundo', before);
      A.renderAll();
      location.hash = '#group';
      render();
      A.toast(
        `${tr('Συγχρονίστηκε')}: +${added} ${trn(added, tr('έξοδο'), tr('έξοδα'))}${removed ? `, −${removed}` : ''}${planned ? ' · ' + tr('νέο πρόγραμμα') : ''}`
      );
    }
    function undo() {
      const b = A.S.get('tc.gundo', null);
      if (!b) return;
      Object.keys(A.T).forEach(k => delete A.T[k]);
      Object.assign(A.T, A.norm(JSON.parse(b.trip)));
      A.exp = JSON.parse(b.exp);
      A.S.set(K('expdel'), JSON.parse(b.del));
      A.S.del('tc.gundo');
      A.S.del(K('gsync'));
      A.saveTrip();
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
      const t = await window.TCCam.fromImage(p);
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
      ${L ? `<div class="sec"><h3>${tr('Τελευταίος συγχρονισμός')}</h3><p>${A.esc(L.from)} · ${new Date(L.ts).toLocaleString(I18N.loc, {dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23'})} · +${L.added} ${trn(L.added, tr('έξοδο'), tr('έξοδα'))}${L.removed ? ', −' + L.removed : ''}${L.planned ? ' · ' + tr('νέο πρόγραμμα') : ''}</p>${A.S.get('tc.gundo', null) ? `<div class="btns"><button class="btn small" type="button" data-act="gundo">${tr('Αναίρεση')}</button></div>` : ''}</div>` : ''}
      ${P.length >= 2 ? budgetHtml() : ''}
      ${P.length >= 2 ? pollHtml() : ''}
      <div class="sec"><h3>${tr('Ποιος χρωστάει σε ποιον')}</h3>${!bal ? `<p class="muted">${tr('Χρειάζονται τουλάχιστον δύο άτομα στην παρέα.')}</p>` : bal.moves.length ? `<ul class="settle">${bal.moves.map(([a, b, x]) => `<li><span>${A.esc(a)} → ${A.esc(b)}</span><b>${A.money(x)}</b></li>`).join('')}</ul><div class="btns"><button class="btn small" type="button" data-act="gbill">${tr('Στείλε τον λογαριασμό')}</button></div>` : `<p>${tr('Είστε πάτσι.')}</p>`}</div>`;
    }
    // ---------- polls («where do we eat tonight?»)
    function polls() {
      return A.S.get(K('polls'), []);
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
        const fw = (e.for && e.for.length ? e.for : P).filter(p => P.includes(p));
        fw.forEach(p => {
          spent[p] += e.amt / fw.length;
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
        if (A.curId) A.S.set(K('tsave'), TCClock.real());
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
          const s = bill(),
            C = window.Capacitor;
          if (C?.isNativePlatform?.()) C.Plugins.Share.share({text: s}).catch(() => {});
          else if (navigator.share) navigator.share({text: s}).catch(() => {});
          else A.copyText(s).then(ok => A.toast(ok ? tr('Αντιγράφηκε') : ''));
          return true;
        }
        return false;
      },
      removed(id) {
        ['gid', 'me', 'expdel', 'tsave', 'gsync', 'polls', 'jrx', 'gsyncp'].forEach(k => A.S.del(K(k, id)));
      },
      _test: {pack, unpack, packet, receive, part, gid}
    };
  })()
);

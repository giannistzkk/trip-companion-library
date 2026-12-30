/* Dromolo — the group in step by itself, without an account and without a server of ours.
   · Off until somebody turns it on. That phone makes a random key (AES-256), which leaves it only inside the invitation
     (QR or text) that the friends open. Everything is encrypted with it on the phone, before it is sent.
   · It travels through free public Nostr relays (list: config.json «nostr»). They keep the last version of each phone's packet,
     so a friend who was offline gets it later. A relay sees: an unreadable packet, its size and time, a random number per phone
     and, like every site, the IP address. It does not see names, trip, amounts, or which app user it is.
   · Each phone signs with its own random key (BIP-340, lib/secp256k1.js). Events: kind 30078, replaceable per phone and part
     (d = topic-t0… the plan, topic-d0… expenses, votes, notes), with an expiry 30 days after the trip.
   · Merging is the same as with file and QR (TCGroup.receive): deletions travel, the newer plan wins, nothing of mine is lost.
   State: tc.glive.<trip> = {key, sk, seen, sent, last}. window.TCSync = {join, html}. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const KIND = 30078,
      PART = 48000, // characters of an event's content: well under the smallest relay limit
      MAXP = 12;
    const RELAYS = ['wss://relay.primal.net', 'wss://relay.snort.social', 'wss://relay.nostr.net'];
    let A,
      lib = null,
      cur = null, // the running connection {id, key, pub, topic, socks}
      parts = {},
      invite = false,
      qr = '',
      wait = null, // an invitation just accepted: {gid, key, sk}
      queue = Promise.resolve();
    const K = (id = A.curId) => 'tc.glive.' + id;
    const G = (id = A.curId) => A.S.get(K(id), null);
    const put = (o, id = A.curId) => A.S.set(K(id), {...G(id), ...o});
    const enc = new TextEncoder();
    const hex = u => [...u].map(b => b.toString(16).padStart(2, '0')).join('');
    const unhex = s => Uint8Array.from(s.match(/../g) || [], h => parseInt(h, 16));
    const b64 = u => {
      let s = '';
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
      return btoa(s);
    };
    const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const sha = async s =>
      new Uint8Array(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s));
    const rnd = () => hex(crypto.getRandomValues(new Uint8Array(32)));
    const aes = k => crypto.subtle.importKey('raw', unhex(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const secp = async () => (lib = lib || (await import('./lib/secp256k1.js')));
    async function seal(k, text) {
      const iv = crypto.getRandomValues(new Uint8Array(12)),
        c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await aes(k), enc.encode(text))),
        u = new Uint8Array(12 + c.length);
      u.set(iv);
      u.set(c, 12);
      return b64(u);
    }
    async function open(k, s) {
      const u = unb64(s);
      return new TextDecoder().decode(
        await crypto.subtle.decrypt({name: 'AES-GCM', iv: u.subarray(0, 12)}, await aes(k), u.subarray(12))
      );
    }
    async function event(c, d, content, at, until) {
      const S = await secp(),
        tags = [
          ['d', d],
          ['expiration', String(until)]
        ];
      const id = await sha(JSON.stringify([0, c.pub, at, KIND, tags, content]));
      return {
        id: hex(id),
        pubkey: c.pub,
        created_at: at,
        kind: KIND,
        tags,
        content,
        sig: hex(await S.schnorr.signAsync(id, unhex(c.sk)))
      };
    }
    async function creds(g) {
      const S = await secp();
      return {
        key: g.key,
        sk: g.sk,
        pub: hex(S.schnorr.getPublicKey(unhex(g.sk))),
        topic: hex(await sha('tc-topic:' + g.key)).slice(0, 32)
      };
    }
    // ---------- sending: only what changed, as one replaceable set of parts
    async function send(c, kind, obj, until) {
      const body = await window.TCGroup.pack(obj),
        s = TCClock.real(),
        n = Math.max(1, Math.ceil(body.length / PART));
      if (n > MAXP) throw new Error(tr('Το ταξίδι είναι πολύ μεγάλο για ζωντανό συγχρονισμό. Στείλ’ το ως αρχείο.'));
      // seconds only, and always later than my previous one (relays keep the latest)
      const at = Math.max(Math.floor(s / 1000), (G(c.id)?.at || 0) + 1);
      put({at}, c.id);
      for (let i = 0; i < n; i++) {
        const e = await event(
          c,
          `${c.topic}-${kind}${i}`,
          await seal(c.key, JSON.stringify({s, i, n, by: c.pub, p: body.slice(i * PART, (i + 1) * PART)})),
          at,
          until
        );
        c.out[e.id] = false;
        c.socks.forEach(w => w.readyState === 1 && w.send(JSON.stringify(['EVENT', e])));
        if (!(await took(c, e.id))) throw new Error(tr('Η υπηρεσία δεν απαντά.'));
      }
    }
    // at least one relay said that it kept it
    const took = (c, id) =>
      new Promise(res => {
        const t0 = TCClock.real(),
          t = setInterval(() => {
            if (c.out[id] || TCClock.real() - t0 > 9000) {
              clearInterval(t);
              res(c.out[id]);
              delete c.out[id];
            }
          }, 80);
      });
    const sign = o => {
      const {ts, tsave, ...x} = o;
      let h = 5381;
      for (const ch of JSON.stringify(x)) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
      return h.toString(36);
    };
    async function push() {
      const c = cur;
      if (!c || c.busy || !c.up || A.curId !== c.id || !navigator.onLine) return;
      const g = G(c.id),
        P = window.TCGroup.packet(false),
        h = sign(P),
        ts = A.S.get('tc.tsave.' + c.id, 0),
        last = A.T.days[A.T.days.length - 1]?.date,
        until = Math.floor(Math.max(TCClock.real(), last ? +new Date(last) : 0) / 1000) + 30 * 86400;
      if (g.sent?.d === h && g.sent?.t === ts) return;
      c.busy = true;
      try {
        if (g.sent?.t !== ts) {
          await send(c, 't', {...window.TCGroup.packet(true), exp: [], polls: [], notes: {}}, until);
          put({sent: {...G(c.id).sent, t: ts}}, c.id);
        }
        if (g.sent?.d !== h) {
          await send(c, 'd', P, until);
          put({sent: {...G(c.id).sent, d: h}}, c.id);
        }
        c.err = '';
      } catch (e) {
        c.err = TCNet.why(e);
      }
      c.busy = false;
      paint();
    }
    // ---------- receiving
    async function got(c, e) {
      if (e.kind !== KIND || e.pubkey === c.pub) return;
      const d = e.tags?.find(t => t[0] === 'd')?.[1] || '',
        m = /^(\w+)-([td])(\d+)$/.exec(d);
      if (!m || m[1] !== c.topic) return;
      let o;
      try {
        o = JSON.parse(await open(c.key, e.content));
      } catch (x) {
        return; // not made with our key
      }
      // the phone that made it is written inside too: a relay cannot give an old message again as somebody else's (older versions do not write it)
      if (o.by && o.by !== e.pubkey) return;
      if (!Number.isInteger(o.i) || o.i < 0 || o.i >= o.n || typeof o.p !== 'string') return;
      const k = e.pubkey + m[2],
        seen = (c.id ? G(c.id)?.seen : c.seen) || {};
      if ((seen[k] || 0) >= o.s || !(o.n >= 1 && o.n <= MAXP)) return;
      const q = (parts[k] = parts[k]?.s === o.s ? parts[k] : parts[k]?.s > o.s ? parts[k] : {s: o.s, n: o.n, p: {}});
      if (q.s !== o.s) return;
      q.p[o.i] = o.p;
      if (Object.keys(q.p).length < q.n) return;
      delete parts[k];
      const P = await window.TCGroup.unpack(Array.from({length: q.n}, (_, i) => q.p[i]).join(''));
      queue = queue.then(() => apply(c, P, k, q.s)).catch(x => window.TCLog?.log('sync', x.message));
      await queue;
    }
    const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    async function apply(c, P, k, s) {
      // nothing is redrawn under somebody's fingers
      while (typing()) await new Promise(r => setTimeout(r, 700));
      if (cur !== c) return;
      if (c.id && (G(c.id)?.seen?.[k] || 0) >= s) return; // the same packet from another relay, while this one waited
      if (!c.id) {
        // the first plan after an invitation makes the trip
        if (!P.trip) {
          c.later.push([P, k, s]);
          return;
        }
        if (!(await window.TCGroup.receive(P, true))) return;
        c.id = A.curId;
        A.S.set(K(c.id), {key: c.key, sk: c.sk, seen: {}, last: null, sent: {t: A.S.get('tc.tsave.' + c.id, 0)}});
        wait = null;
        A.S.del('tc.gjoin');
        A.done(tr('Μπήκες στην παρέα'));
        for (const [p, kk, ss] of c.later.splice(0)) await apply(c, p, kk, ss);
      } else {
        if (A.curId !== c.id) return;
        if (!(await window.TCGroup.receive(P, true))) return; // (it will be asked for again)
      }
      const g = G(c.id) || {},
        ts = A.S.get('tc.tsave.' + c.id, 0);
      // what came from them is not sent back to them (unless my copy has more: then receive() made it newer)
      put(
        {
          seen: {...g.seen, [k]: s},
          last: {from: P.from || '', ts: TCClock.real()},
          ...(ts === P.tsave ? {sent: {...g.sent, t: ts}} : {})
        },
        c.id
      );
      paint();
    }
    // ---------- the connection: only while the app is on screen
    const relays = () =>
      (window.TCCfg?.list('nostr') || [])
        .filter(u => /^wss:\/\//.test(u))
        .concat(RELAYS)
        .filter((u, i, L) => L.indexOf(u) === i)
        .slice(0, 4);
    async function connect() {
      const g = wait || (A.T && G());
      if (!g?.key || document.hidden || !navigator.onLine || window.TCMove?.off()) return drop();
      if (cur && cur.key === g.key && cur.socks.some(w => w.readyState < 2)) return;
      drop();
      const c = (cur = {
        id: wait ? '' : A.curId,
        socks: [],
        out: {},
        seen: {},
        later: [],
        up: 0,
        tries: (connect.tries = (connect.tries || 0) + 1),
        err: ''
      });
      Object.assign(c, await creds(g));
      if (cur !== c) return;
      const ds = ['t', 'd'].flatMap(x => Array.from({length: MAXP}, (_, i) => `${c.topic}-${x}${i}`));
      relays().forEach(u => {
        let w;
        try {
          w = new WebSocket(u);
        } catch (e) {
          return;
        }
        c.socks.push(w);
        w.onopen = () => {
          c.up++;
          connect.tries = 0;
          w.send(JSON.stringify(['REQ', 'tc', {kinds: [KIND], '#d': ds}]));
          paint();
          setTimeout(push, 1500); // first what the others have, then mine
        };
        w.onmessage = m => {
          let j;
          try {
            j = JSON.parse(m.data);
          } catch (e) {
            return;
          }
          if (j[0] === 'EVENT' && cur === c) got(c, j[2]).catch(() => {});
          else if (j[0] === 'OK' && j[1] in c.out && j[2]) c.out[j[1]] = true;
          else if (j[0] === 'OK' && !j[2]) window.TCLog?.log('sync', `${u}: ${j[3]}`);
        };
        w.onclose = () => {
          if (w.up) return;
          w.up = true;
          if (cur !== c) return;
          c.up = c.socks.filter(x => x.readyState === 1).length;
          paint();
          if (!c.socks.some(x => x.readyState < 2))
            setTimeout(() => cur === c && connect(), Math.min(60e3, 3000 * 2 ** Math.min(5, connect.tries)));
        };
      });
      paint();
    }
    function drop() {
      const c = cur;
      cur = null;
      parts = {};
      c?.socks.forEach(w => {
        try {
          w.close();
        } catch (e) {}
      });
    }
    // ---------- turning on, inviting, joining, leaving
    const code = () => `TCJ1:${A.S.get('tc.gid.' + A.curId, '')}:${G().key}`;
    function start() {
      window.TCGroup.gid();
      if (!A.S.get('tc.tsave.' + A.curId, 0)) A.S.set('tc.tsave.' + A.curId, TCClock.real());
      A.S.set(K(), {key: rnd(), sk: rnd(), seen: {}, sent: {}, last: null});
      invite = true;
      connect();
      drawQr();
    }
    function join(s, yes) {
      const m = /TCJ1:(\w+):([0-9a-f]{64})/.exec(String(s));
      if (!m) return false;
      const mine = A.trips.find(t => A.S.get('tc.gid.' + t.id, '') === m[1]);
      if (mine) {
        const was = G(mine.id);
        // it would leave the friends of now without a word, and the trip would go to whoever made this invitation
        if (was?.key && was.key !== m[2] && !yes) {
          A.sure(tr('Αυτή η πρόσκληση αλλάζει την παρέα του ταξιδιού: δεν θα λαμβάνεις πια από τους τωρινούς φίλους και το ταξίδι θα πηγαίνει σε όποιον έφτιαξε την πρόσκληση.'), tr('Αλλαγή παρέας')).then(y => y && join(s, true));
          return true;
        }
        if (mine.id !== A.curId) A.openTrip(mine.id);
        A.S.set(K(mine.id), {key: m[2], sk: was?.sk || rnd(), seen: {}, sent: {}, last: null});
        wait = null;
        A.done(tr('Μπήκες στην παρέα'));
      } else {
        wait = {gid: m[1], key: m[2], sk: rnd()};
        A.S.set('tc.gjoin', wait);
      }
      drop();
      connect();
      location.hash = '#group';
      window.TCGroup.render();
      return true;
    }
    // my packets on the relays are replaced by empty ones that expire at once
    async function wipe() {
      const c = cur;
      if (!c?.up || !G()?.sent) return;
      const at = Math.max(Math.floor(TCClock.real() / 1000), (G()?.at || 0) + 1);
      for (const k of ['t0', 't1', 't2', 'd0', 'd1']) {
        const e = await event(c, `${c.topic}-${k}`, '', at, at + 60);
        c.socks.forEach(w => w.readyState === 1 && w.send(JSON.stringify(['EVENT', e])));
      }
      await new Promise(r => setTimeout(r, 400));
    }
    // Somebody left: another key, so whoever has the old invitation gets nothing more. The trip keeps its number (tc.gid): the friends who
    // stay open the new invitation and go on with the same trip and expenses, also with an older version of the app.
    async function renew() {
      const id = A.curId;
      if (!(await A.sure(tr('Φτιάχνεται νέο κλειδί. Όποιος έφυγε κρατά ό,τι είχε ήδη πάρει, αλλά δεν παίρνει πια τίποτα καινούργιο. Στείλε τη νέα πρόσκληση σε όσους μένουν: μέχρι να την ανοίξουν δεν παίρνουν αλλαγές. Τα έξοδα και το πρόγραμμα μένουν όπως είναι.'), tr('Νέα παρέα')))) return;
      if (A.curId !== id || !G()) return;
      await wipe().catch(() => {});
      A.S.set(K(id), {key: rnd(), sk: rnd(), seen: {}, sent: {}, last: null});
      drop();
      invite = true;
      connect();
      await drawQr();
      A.done(tr('Έτοιμη η νέα πρόσκληση'));
    }
    async function leave() {
      await wipe();
      A.S.del(K());
      drop();
      invite = false;
      qr = '';
      window.TCGroup.render();
    }
    async function drawQr() {
      if (!window.qrcode)
        await new Promise((res, rej) => {
          const s = document.createElement('script');
          s.src = 'lib/qrcode.js';
          s.onload = res;
          s.onerror = rej;
          document.head.appendChild(s);
        });
      const q = window.qrcode(0, 'M');
      q.addData(code());
      q.make();
      qr = q.createSvgTag({cellSize: 6, margin: 3, scalable: true});
      window.TCGroup.render();
    }
    const state = () => {
      const c = cur,
        g = A.T && G();
      if (!navigator.onLine) return tr('Εκτός σύνδεσης: θα συγχρονιστεί μόλις βρεθεί δίκτυο.');
      if (!c?.up)
        return connect.tries > 2 ? tr('Δεν απαντά κανένας κόμβος· ξαναδοκιμάζει μόνο του.') : tr('Συνδέεται…');
      if (c.err) return c.err;
      if (c.busy) return tr('Στέλνει τις αλλαγές…');
      return (
        tr('Συνδεδεμένο') +
        (g?.last
          ? ` · ${tr('τελευταία αλλαγή')} ${new Date(g.last.ts).toLocaleTimeString(I18N.loc, {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})}${g.last.from ? ' ' + tr('από') + ' ' + g.last.from : ''}`
          : '')
      );
    };
    function paint() {
      const e = A.$('#glstate');
      if (e) e.textContent = state();
      else if (wait && A.view === 'group') window.TCGroup.render();
    }
    function html() {
      if (wait)
        return `<div class="sec glive"><h3>${tr('Μπαίνεις στην παρέα')}</h3><p id="glstate" role="status">${A.esc(state())}</p><p class="muted">${tr('Το ταξίδι έρχεται μόλις το στείλει το κινητό που σε κάλεσε. Ζήτα να έχει την εφαρμογή ανοιχτή.')}</p><div class="btns"><button class="btn small" type="button" data-act="glcancel">${tr('Ακύρωση')}</button></div></div>`;
      const g = A.T && G();
      if (!g)
        return `<div class="sec glive"><h3>${tr('Ζωντανός συγχρονισμός')}</h3><p>${tr('Έξοδα, πρόγραμμα και ψήφοι περνούν μόνα τους σε όλη την παρέα, όσο έχετε internet.')}</p>
        <details class="kguide"><summary>${tr('Ποιος βλέπει τα δεδομένα μας;')}</summary><ul><li>${tr('Μόνο όποιος έχει την πρόσκλησή σου. Όλα κλειδώνονται στο κινητό πριν φύγουν.')}</li><li>${tr('Περνούν από δωρεάν δημόσιους κόμβους (Nostr). Αυτοί βλέπουν ένα κλειδωμένο πακέτο, την ώρα, το μέγεθός του και τη διεύθυνση IP, όχι ονόματα, ταξίδι ή ποσά.')}</li><li>${tr('Πηγαίνουν και οι σημειώσεις του ημερολογίου σου. Δεν πηγαίνουν φωτογραφίες, έγγραφα και κλειδιά.')}</li><li>${tr('Χωρίς λογαριασμό. Το κλείνεις όποτε θέλεις· μένουν το αρχείο και το QR.')}</li></ul></details>
        <div class="btns"><button class="btn pri" type="button" data-act="glon" data-net>${tr('Άνοιξέ τον')}</button><button class="btn" type="button" data-act="gljoin">${tr('Έχω πρόσκληση')}</button></div></div>`;
      return `<div class="sec glive"><h3>${tr('Ζωντανός συγχρονισμός')}</h3><p id="glstate" role="status">${A.esc(state())}</p>
      ${invite && qr ? `<div class="qrbox">${qr}</div><p class="muted">${tr('Ο φίλος πατάει «Έχω πρόσκληση» και σκανάρει. Δείξε ή στείλε την πρόσκληση μόνο σε όσους ταξιδεύουν: όποιος την έχει βλέπει τα πάντα.')}</p><div class="btns"><button class="btn small" type="button" data-act="glshare">${tr('Στείλε την ως μήνυμα')}</button><button class="btn small" type="button" data-act="glinvite">${tr('Κλείσιμο')}</button></div>` : `<div class="btns"><button class="btn pri" type="button" data-act="glinvite">${tr('Κάλεσε φίλο')}</button><button class="btn" type="button" data-act="gloff">${tr('Σταμάτησέ τον')}</button></div>
      <div class="glnew"><p class="muted">${tr('Έφυγε κάποιος από την παρέα; Ένας από εσάς φτιάχνει νέα, για να μη βλέπει πια τις αλλαγές.')}</p><div class="btns"><button class="btn small" type="button" data-act="glnew">${tr('Νέα παρέα')}</button></div></div>`}</div>`;
    }
    async function askCode() {
      const f = await window.TCCam?.open({
        mode: 'qr',
        title: tr('Πρόσκληση παρέας'),
        onCode: t => (join(t) ? {done: true} : {text: tr('Δεν είναι πρόσκληση της εφαρμογής.')})
      });
      if (f === null) A.toast(tr('Άνοιξε το μήνυμα με την πρόσκληση και κάνε κοινοποίηση στην εφαρμογή.'));
    }
    return {
      init(api) {
        A = api;
        window.TCSync = {
          join,
          html,
          pause: (on = true) => (on ? drop() : connect()), // (while the trips go to the other app, f-move.js)
          _test: {seal, open, creds, event, start, push, connect, got, G, cur: () => cur, code, leave, renew, relays}
        };
        wait = A.S.get('tc.gjoin', null);
        addEventListener('online', connect);
        addEventListener('offline', paint);
        document.addEventListener('visibilitychange', () =>
          document.hidden ? setTimeout(() => document.hidden && drop(), 20e3) : connect()
        );
        setTimeout(connect, 2500);
        setInterval(() => cur?.up && push(), 4000);
      },
      all() {
        // another trip was opened
        if (cur && cur.id && cur.id !== A.curId) drop();
        if (!cur && A.T && G()) connect();
      },
      click(t, ds) {
        const f = {
          glon: start,
          gljoin: () =>
            A.choose(tr('Πρόσκληση παρέας'), '', [
              ['scan', tr('Σκάναρε QR')],
              ['paste', tr('Επικόλλησε το μήνυμα')]
            ]).then(async v => {
              if (v === 'scan') askCode();
              if (v === 'paste') {
                let s = '';
                try {
                  s = await navigator.clipboard.readText();
                } catch (e) {}
                if (!join(s)) A.toast(tr('Δεν βρήκα πρόσκληση. Αντίγραψε πρώτα όλο το μήνυμα.'));
              }
            }),
          glcancel: () => {
            wait = null;
            A.S.del('tc.gjoin');
            drop();
            window.TCGroup.render();
            connect();
          },
          glinvite: () => {
            invite = !invite;
            if (invite) drawQr();
            else window.TCGroup.render();
          },
          glshare: () => {
            const text = `${tr('Έλα στο ταξίδι μας')} «${A.T.title}»: ${tr('αντίγραψε όλο το μήνυμα και στην εφαρμογή Dromolo άνοιξε Παρέα → Έχω πρόσκληση.')}\n${code()}`;
            if (window.Capacitor?.isNativePlatform?.()) TCFiles.shareText(text);
            else A.copyText(text).then(ok => ok && A.toast(tr('Αντιγράφηκε')));
          },
          glnew: () => renew(),
          gloff: () => leave()
        }[ds.act];
        if (!f) return false;
        f();
        return true;
      },
      removed(id) {
        if (cur?.id === id) drop();
        A.S.del('tc.glive.' + id);
      }
    };
  })()
);

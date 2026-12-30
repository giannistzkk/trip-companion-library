/* Dromolo — «something is wrong» (#report, #reports; the small button in the header of every screen).
   The picture of the screen is taken before the form opens, with private things already covered. The text says where the user was and
   what they pressed (names of buttons and screens only), never what is in the trip. Nothing leaves by itself: the user sees exactly
   the text and the picture, and sends them with the phone's share sheet. Offline it waits in «My reports».
   Privacy: a pressed button is written with its words only when they are the app's own (in the dictionary), otherwise with its code
   name; errors lose addresses, numbers, quotes and everything that is written in the trip, the documents and the expenses.
   Kept past a rehearsal's copy: tc.reports [{id, ts, kind, did, want, facts, img, sent}]. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s,
      C = window.TCClock;
    let A,
      acts = [], // the last 30 actions
      cur = null, // the report that is being written
      form = {};
    const KINDS = () => ({
      bug: tr('Δεν δουλεύει'),
      wrong: tr('Λάθος πληροφορία'),
      lost: tr('Μπερδεύτηκα'),
      idea: tr('Ιδέα'),
      ...(window.TCFlag?.on() ? {ai: tr('Κείμενο από AI')} : {})
    });
    // (written past the copy of a rehearsal: a report made in it must stay)
    const read = () => {
      try {
        return JSON.parse(C.raw.get('tc.reports')) || [];
      } catch (e) {
        return [];
      }
    };
    const write = L => C.raw.set('tc.reports', JSON.stringify(L.slice(-20)));
    const view = () => (/^#?([a-z-]*)/.exec(location.hash)?.[1] || 'today').replace(/^$/, 'today');
    const code = () =>
      'TC-' +
      [...crypto.getRandomValues(new Uint8Array(4))].map(b => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b % 32]).join('');

    // ---------- what must never leave
    const digits = s => (String(s).match(/\d/g) || []).length;
    // every text of the trip, the documents, the expenses and the keys that could say who, where or how much
    function secrets() {
      const L = new Set(),
        add = (v, k = '') => {
          if (v == null || typeof v === 'boolean') return;
          if (typeof v === 'object')
            return Object.entries(v).forEach(([q, x]) =>
              add(x, Array.isArray(v) ? (k === 'people' || k === 'for' ? 'name' : k) : q)
            );
          const s = String(v)
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (!s || /^(lat|lon|date|t|mode|schema|cat|currency|id|ts|wx)$/.test(k)) return;
          if (
            /^(code|ref|phone|addr|address|title|name|city|memo|by|serial|seat|coach|price|who|email)$/.test(k) &&
            s.length > 1
          )
            L.add(s);
          // codes, phones, cards inside longer texts
          (s.match(/[A-Za-z0-9][\w-]{3,}/g) || [])
            .filter(w => digits(w) >= 2 || /^[A-Z]{5,}$/.test(w))
            .forEach(w => L.add(w));
          (s.match(/\+?\d[\d ().\/-]{5,}\d/g) || []).forEach(w => L.add(w.trim()));
        };
      const id = A.curId;
      add(A.T);
      ['exp', 'docs', 'seats', 'jr', 'me'].forEach(k => add(A.S.get(`tc.${k}.${id}`, null), k === 'me' ? 'name' : ''));
      ['gemini', 'groq', 'openrouter'].forEach(p => add(window.TCKeys?.get(p) || A.S.get('tc.' + p, ''), 'code'));
      return [...L].filter(s => s.length > 1).sort((a, b) => b.length - a.length);
    }
    const MONEY = /(?:€|\$|£|CHF|EUR)\s?\d[\d.,]*|\d[\d.,]*\s?(?:€|\$|£|CHF|EUR\b|Kč|zł|Ft\b)/g,
      PHONE = /\+?\d[\d ()\/.-]{6,}\d/g,
      MAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g,
      CODE = /\b(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[A-Za-z0-9-]{5,}\b/g;
    // for texts that the app itself writes (errors)
    function scrub(s) {
      s = String(s || '')
        .replace(/https?:\/\/([^\s/?#'")]+)[^\s'")]*/g, '$1')
        .replace(/(["'«“`]).*?(["'»”`])/g, '«…»');
      for (const x of secrets()) if (x.length > 2) s = s.split(x).join('•••');
      return s
        .replace(MAIL, '•••')
        .replace(MONEY, '•••')
        .replace(/-?\d+\.\d{3,}/g, '•••')
        .replace(PHONE, '•••')
        .replace(CODE, '•••')
        .replace(/\d{5,}/g, '•••')
        .replace(/[\u0370-\u03ff\u1f00-\u1fff]{3,}[^:]*/g, m => (known(m.trim()) ? m : '…'))
        .slice(0, 160);
    }

    // ---------- the last actions: names of buttons and screens
    let words = null;
    function known(s) {
      words ||= new Set(window.I18N?.words?.() || []);
      return words.has(s);
    }
    function nameOf(el) {
      const t = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (t && t.length < 60 && known(t)) return `«${t}»`;
      const b = [...el.querySelectorAll('b, span')]
        .map(x => x.textContent.trim())
        .find(x => x && x.length < 60 && known(x));
      if (b) return `«${b}»`;
      const d = el.dataset || {};
      if (d.act) return d.act;
      const k = Object.keys(d)[0];
      if (k) return k;
      const h = el.getAttribute('href') || '';
      if (/^#[a-z-]+$/.test(h)) return h;
      return el.id || el.name || el.tagName.toLowerCase();
    }
    function act(s) {
      const d = C.realDate();
      acts.push(`${A.pad(d.getHours())}:${A.pad(d.getMinutes())}:${A.pad(d.getSeconds())} ${s}`);
      if (acts.length > 30) acts.shift();
    }

    // the phone: Android and its model, or iPhone with its system (new Safari versions keep saying an old iOS, so its own number is written too)
    let room = '';
    async function measure() {
      try {
        const e = await navigator.storage.estimate();
        room = `${Math.round((e.usage || 0) / 1e6)} / ${Math.round((e.quota || 0) / 1e6)} MB`;
      } catch (e) {}
    }
    function phone(u, m) {
      const P = window.TCPlat,
        size = `${innerWidth}×${innerHeight}`;
      if (P.native || m[1]) return `${m[2] || '?'} · Android ${m[1] || '?'}${m[3] ? ` · ${m[3]}` : ''} · ${size}`;
      const os = / OS ([\d_]+) like Mac/.exec(u)?.[1].replace(/_/g, '.'),
        v = /Version\/([\d.]+)/.exec(u)?.[1];
      return P.ios
        ? `${/iPhone/.test(u) ? 'iPhone' : 'iPad'} · iOS ${os || '?'}${v ? ` · Safari ${v}` : ''} · ${size}`
        : `${/Windows|Macintosh|Linux/.exec(u)?.[0] || '?'} · ${size}`;
    }
    function facts(where) {
      const u = navigator.userAgent,
        m = /Android ([\d.]+)(?:; ([^;)]+?))?(?: Build\/([^;)]+))?[;)]/.exec(u) || [],
        d = document.documentElement.dataset,
        E = (window.TCLog?.list() || []).slice(-6);
      return [
        `${tr('Οθόνη')}: ${where}`,
        `${tr('Έκδοση')}: ${window.TC_VERSION || '?'}${window.TC_BUILD ? ` (${window.TC_BUILD})` : ''}`,
        `${tr('Κινητό')}: ${phone(u, m)}`,
        ...(window.TCPlat.web
          ? [
              `Web app: ${window.TCPlat.installed ? tr('εγκατεστημένη') : tr('μέσα στον browser')}`,
              `${tr('Χώρος αποθήκευσης')}: ${room || '?'}`
            ]
          : []),
        `${tr('Γλώσσα')}: ${window.I18N?.ui} · ${tr('Θέμα')}: ${d.theme || '?'} · ${tr('Γράμματα')}: ${d.fs || 'm'}${d.hc ? ' · hc' : ''}`,
        `Internet: ${navigator.onLine ? tr('ναι') : tr('όχι')} · ${tr('Πρόβα')}: ${C.on ? tr('ναι') : tr('όχι')}`,
        '',
        `${tr('Τελευταίες ενέργειες')}:`,
        ...(acts.length ? acts : ['—']),
        '',
        `${tr('Τελευταία σφάλματα')}:`,
        ...(E.length
          ? E.map(l =>
              `${String(l.t).slice(5, 16)} ${l.kind} ${String(l.view || '').replace(/[^#a-z-].*/, '')} ${scrub(l.msg)} ${scrub(String(l.at).replace(/^.*\//, ''))}`.trim()
            )
          : ['—'])
      ].join('\n');
    }
    const text = r =>
      [
        `Dromolo · ${r.id} · ${KINDS()[r.kind] || ''}`.replace(/ · $/, ''),
        '',
        `${r.kind === 'ai' ? tr('Τι δεν πάει καλά;') : tr('Τι έκανες;')} ${r.did}`,
        ...(r.want ? [`${tr('Τι περίμενες;')} ${r.want}`] : []),
        '',
        r.facts
      ].join('\n');

    // ---------- the picture
    // what to cover: rectangles of the page (texts with codes, phones, addresses, amounts; typed fields; photos; my place on the map)
    function cover() {
      const S = secrets(),
        L = [],
        put = r =>
          r.width > 1 &&
          r.bottom > 0 &&
          r.top < innerHeight &&
          L.push([r.left - 2, r.top - 1, r.width + 4, r.height + 2]);
      const W = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (W.nextNode()) {
        const n = W.currentNode,
          s = n.nodeValue,
          p = n.parentElement;
        if (!s.trim() || !p || /SCRIPT|STYLE/.test(p.tagName)) continue;
        const b = p.getBoundingClientRect();
        if (!b.width || b.bottom < 0 || b.top > innerHeight) continue;
        const hit = [];
        for (const x of S)
          for (let i = s.indexOf(x); i >= 0; i = s.indexOf(x, i + x.length)) hit.push([i, i + x.length]);
        for (const re of [MONEY, PHONE, MAIL, CODE])
          for (const m of s.matchAll(re)) hit.push([m.index, m.index + m[0].length]);
        for (const [a, z] of hit) {
          const g = document.createRange();
          g.setStart(n, a);
          g.setEnd(n, z);
          [...(g.getClientRects?.() || [])].forEach(put);
        }
      }
      document.querySelectorAll('.fig, #tripsum, #spent, [data-secret]').forEach(e => put(e.getBoundingClientRect()));
      document
        .querySelectorAll('input, textarea')
        .forEach(e => e.value && !/checkbox|radio|range|button/.test(e.type) && put(e.getBoundingClientRect()));
      document
        .querySelectorAll(
          '.viewer img, .viewer canvas, .jr img, .tml img, .qr img, .qr canvas, video, #mapel .me, #mapel .maplibregl-user-location-dot'
        )
        .forEach(e => {
          const r = e.getBoundingClientRect();
          put(
            /me|dot/.test(e.className)
              ? {
                  left: r.left - 60,
                  top: r.top - 60,
                  width: r.width + 120,
                  height: r.height + 120,
                  bottom: r.bottom + 60
                }
              : r
          );
        });
      return L;
    }
    async function shot() {
      const P = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins.TCNative;
      if (!P?.shot) return null;
      const L = cover(),
        w = innerWidth;
      const {data} = await P.shot();
      const im = new Image();
      await new Promise((ok, no) => {
        im.onload = ok;
        im.onerror = no;
        im.src = 'data:image/jpeg;base64,' + data;
      });
      const c = document.createElement('canvas');
      c.width = im.width;
      c.height = im.height;
      const g = c.getContext('2d'),
        k = im.width / w;
      g.drawImage(im, 0, 0);
      g.fillStyle = '#000';
      L.forEach(r => g.fillRect(r[0] * k, r[1] * k, r[2] * k, r[3] * k));
      return c.toDataURL('image/jpeg', 0.72);
    }
    let taking = false;
    // about: {why, text} of something that an AI wrote (f-flag.js): it is in the report, and the user sees it there
    async function begin(kind, about) {
      if (taking) return;
      taking = true;
      const where = view(),
        img = await shot().catch(e => (window.TCLog?.log('shot', e.message || e), null));
      if (window.TCPlat.web) await measure();
      taking = false;
      cur = {id: code(), ts: C.real(), kind: kind || '', facts: (about ? `${tr('Κείμενο από AI')}:\n${about.text}\n\n` : '') + facts(where), img, undo: [], open: !!about};
      form = about ? {did: about.why} : {};
      if (view() === 'report') draw();
      else location.hash = '#report';
    }

    function draw() {
      const el = A.$('#reportbody');
      if (!el) return;
      cur ||= {id: code(), ts: C.real(), kind: '', facts: facts('report'), img: null, undo: []};
      const K = KINDS();
      el.innerHTML = `<div class="pad"><label class="fl"><span>${cur.open ? tr('Τι δεν πάει καλά;') : tr('Τι έκανες;')}</span><textarea id="rpdid" rows="2" maxlength="600">${A.esc(form.did || '')}</textarea></label>
      <label class="fl"><span>${tr('Τι περίμενες; (αν θες)')}</span><textarea id="rpwant" rows="2" maxlength="600">${A.esc(form.want || '')}</textarea></label>
      <div class="chips">${Object.entries(K)
        .map(([k, l]) => `<button type="button" data-rpkind="${k}" aria-pressed="${cur.kind === k}">${l}</button>`)
        .join('')}</div>
      ${cur.img ? `<div class="rpimg"><canvas id="rpcv" data-noswipe></canvas><p class="muted">${cur.own ? tr('Κάλυψε με το δάχτυλο ό,τι δεν θες να φανεί.') : tr('Κάλυψα κωδικούς, τηλέφωνα και ποσά. Έλεγξέ το, και κάλυψε ό,τι άλλο θες με το δάχτυλο.')}</p><div class="btns"><button type="button" class="btn small" data-act="rpundo">${tr('Αναίρεση')}</button><button type="button" class="btn small" data-act="rpnoimg">${tr('Χωρίς εικόνα')}</button></div></div>` : window.TCPlat.web ? `<div class="btns"><button type="button" class="btn" data-act="rppick">${tr('Πρόσθεσε στιγμιότυπο οθόνης')}</button></div>` : ''}
      <details class="fcw" ${cur.open ? 'open' : ''}><summary>${tr('Τι ακριβώς θα σταλεί')}</summary><pre class="logv" id="rptext"></pre></details>
      ${ways()}
      <p class="muted">${tr('Κωδικός')}: <b>${cur.id}</b>. ${tr('Διαλέγεις εσύ πού θα σταλεί. Τίποτα δεν φεύγει μόνο του.')}</p><a class="lnk" href="#reports">${tr('Οι αναφορές μου')}</a></div>`;
      preview();
      if (cur.img) paint();
    }
    // where it can go: our address first, when there is one
    function ways() {
      const {to, issues} = window.TCCfg?.report?.() || {};
      return `<div class="btns">${to ? `<button type="button" class="btn pri wide" data-act="rpsend" data-way="mail">${tr('Στείλε με email')}</button>` : ''}<button type="button" class="btn ${to ? '' : 'pri '}wide" data-act="rpsend">${to ? tr('Στείλε αλλιώς') : tr('Στείλε την αναφορά')}</button>${issues ? `<button type="button" class="btn wide" data-act="rpsend" data-way="issue" data-net>${tr('Γράψε τη δημόσια στο GitHub')}</button>` : ''}</div>${to ? `<p class="muted">${tr('Πηγαίνει στο')} ${A.esc(to)}.${window.TCPlat.web ? ' ' + tr('Το email παίρνει μόνο κείμενο, έως 1.500 χαρακτήρες. Για όλα μαζί με την εικόνα πάτα «Στείλε αλλιώς».') : ''}</p>` : ''}${issues ? `<p class="muted">${tr('Στο GitHub τη βλέπουν όλοι, θέλει λογαριασμό και δεν παίρνει την εικόνα.')}</p>` : ''}`;
    }
    const grab = () => {
      form = {did: A.$('#rpdid')?.value.trim() || '', want: A.$('#rpwant')?.value.trim() || ''};
      return {id: cur.id, ts: cur.ts, kind: cur.kind, ...form, facts: cur.facts, img: cur.img};
    };
    function preview() {
      const p = A.$('#rptext');
      if (p) p.textContent = text(grab());
    }
    function paint() {
      const c = A.$('#rpcv'),
        im = new Image();
      im.onload = () => {
        c.width = im.width;
        c.height = im.height;
        c.getContext('2d').drawImage(im, 0, 0);
      };
      im.src = cur.img;
      let on = null;
      const at = e => {
        const r = c.getBoundingClientRect();
        return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height];
      };
      c.onpointerdown = e => {
        cur.undo.push(cur.img);
        on = at(e);
        c.setPointerCapture?.(e.pointerId);
        stroke(on, on);
      };
      const stroke = (a, b) => {
        const g = c.getContext('2d');
        g.strokeStyle = '#000';
        g.lineWidth = c.width / 14;
        g.lineCap = 'square';
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0] + 0.1, b[1]);
        g.stroke();
      };
      c.onpointermove = e => {
        if (!on) return;
        const p = at(e);
        stroke(on, p);
        on = p;
      };
      c.onpointerup = c.onpointercancel = () => {
        if (!on) return;
        on = null;
        cur.img = c.toDataURL('image/jpeg', 0.72);
      };
    }
    async function share(r) {
      const t = text(r),
        y = r.img ? ((await window.TCFiles.share(await (await fetch(r.img)).blob(), r.id + '.jpg', t)) === false ? 'closed' : true) : await TCFiles.shareText(t, r.id);
      if (y === 'closed') throw new Error('cancel'); // (it is not marked as sent)
      if (!y) {
        await A.copyText(t);
        A.toast(tr('Αντιγράφηκε'));
      }
    }
    // an email to the address of config.json, with the picture attached; the user still sees it and presses «send» in the mail app
    async function mail(r, to) {
      const P = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.TCNative;
      if (P?.mail)
        await P.mail({
          to,
          subject: `Dromolo ${r.id}`,
          text: text(r),
          name: r.id + '.jpg',
          img: r.img?.split(',')[1] || ''
        });
      else {
        // a link that is tapped, not a new window: an installed web app would open an empty page
        const a = document.createElement('a');
        a.href = `mailto:${to}?subject=${encodeURIComponent('Dromolo ' + r.id)}&body=${encodeURIComponent(text(r).slice(0, 1500))}`;
        document.body.append(a);
        a.click();
        a.remove();
      }
    }
    const issue = (r, url) =>
      open(
        `${url}?title=${encodeURIComponent(r.id + ' ' + r.did.slice(0, 60))}&body=${encodeURIComponent(text(r).slice(0, 4000))}`,
        '_blank'
      );
    async function send(r, way = '') {
      if (!navigator.onLine) {
        A.toast(tr('Χωρίς internet: η αναφορά κρατήθηκε. Στείλ’ την από «Οι αναφορές μου».'));
        return;
      }
      try {
        const C0 = window.TCCfg?.report?.() || {};
        if (way === 'mail' && C0.to) await mail(r, C0.to).catch(() => share(r));
        else if (way === 'issue' && C0.issues) issue(r, C0.issues);
        else await share(r);
        write(read().map(x => (x.id === r.id ? {...x, sent: C.real()} : x)));
      } catch (e) {
        if (!/cancel|abort/i.test(`${e?.name} ${e?.message}`))
          A.toast(tr('Δεν άνοιξε η κοινοποίηση. Η αναφορά κρατήθηκε.'));
      }
      if (view() === 'reports') list();
    }
    function list() {
      const el = A.$('#reportsbody');
      if (!el) return;
      const L = read().slice().reverse(),
        K = KINDS();
      el.innerHTML = `${L.length ? `<ul class="fnd">${L.map(r => `<li><small>${r.id} · ${new Date(r.ts).toLocaleString(I18N.loc, {day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})}${r.kind ? ' · ' + K[r.kind] : ''} · ${r.sent ? tr('άνοιξε για αποστολή') : tr('δεν στάλθηκε')}</small><b>${A.esc(r.did)}</b><details class="fcw"><summary>${tr('Τι ακριβώς θα σταλεί')}</summary><pre class="logv">${A.esc(text(r))}</pre>${r.img ? `<img src="${r.img}" alt="">` : ''}</details><div class="btns"><button type="button" class="btn small" data-rpgo="${r.id}">${tr('Στείλε')}</button><button type="button" class="btn small" data-rpdel="${r.id}">${tr('Διαγραφή')}</button></div></li>`).join('')}</ul>` : `<p class="pad muted">${tr('Δεν έχεις γράψει αναφορά.')}</p>`}
      <div class="pad"><button type="button" class="btn wide" data-act="report">${tr('Νέα αναφορά')}</button></div>`;
    }

    window.TCReport = {begin};
    return {
      init(api) {
        A = api;
        act('▶ ' + view());
        document.addEventListener(
          'click',
          e => {
            const b = e.target.closest?.('button, a, summary, [role=option], select');
            if (b && b.id !== 'hbug') act(nameOf(b));
          },
          true
        );
        addEventListener('hashchange', () => act('→ ' + view()));
        document.addEventListener('input', e => {
          if (/^rp(did|want)$/.test(e.target.id)) preview();
        });
        // was the app cut while it was on the screen?
        // (a new version closes the app too, and so does the way to the app with the new name: only the same version was cut)
        const ON = JSON.stringify(window.TC_VERSION || ''),
          mark = on => C.raw.set('tc.alive', on ? ON : '0'),
          cut = C.raw.get('tc.alive') === ON;
        mark(!document.hidden);
        document.addEventListener('visibilitychange', () => mark(!document.hidden));
        addEventListener('pagehide', () => mark(false));
        if (cut && window.Capacitor?.isNativePlatform?.()) {
          act(tr('έκλεισε απότομα'));
          // never over the buttons of a window: it waits until that is closed
          const say = () => (window.TCWin?.busy() ? setTimeout(say, 1000) : A.toast(tr('Έκλεισε απότομα. Θες να στείλεις αναφορά;'), {label: tr('Ναι'), run: () => begin('bug')}));
          setTimeout(say, 2500);
        }
      },
      views: {report: Object.assign(draw, {noTrip: true}), reports: Object.assign(list, {noTrip: true})},
      click(t, ds) {
        if (ds.act === 'report') {
          begin();
          return true;
        }
        if (ds.rpkind) {
          grab();
          cur.kind = cur.kind === ds.rpkind ? '' : ds.rpkind;
          A.$$('[data-rpkind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rpkind === cur.kind));
          preview();
          return true;
        }
        if (ds.act === 'rppick') {
          grab();
          window.TCFiles.pick({accept: 'image/*'}).then(async f => {
            if (!f[0]) return;
            cur.img = 'data:image/jpeg;base64,' + (await TCFiles.b64(await TCFiles.shrink(f[0], 1200, 0.8)));
            cur.own = true;
            draw();
          }).catch(e => A.toast(`${tr('Δεν διαβάστηκε:')} ${TCNet.why(e)}`));
          return true;
        }
        if (ds.act === 'rpundo') {
          if (cur.undo.length) cur.img = cur.undo.pop();
          paint();
          return true;
        }
        if (ds.act === 'rpnoimg') {
          grab();
          cur.img = null;
          draw();
          return true;
        }
        if (ds.act === 'rpsend') {
          const r = grab();
          if (!r.did) {
            A.toast(tr('Γράψε με δυο λόγια τι έκανες.'));
            A.$('#rpdid').focus();
            return true;
          }
          try {
            write([...read().filter(x => x.id !== r.id), r]);
          } catch (e) {
            write([
              ...read()
                .slice(-3)
                .map(x => ({...x, img: null})),
              r
            ]); // no room: the old pictures go
          }
          cur = null;
          form = {};
          location.hash = '#reports';
          send(r, ds.way);
          return true;
        }
        if (ds.rpgo) {
          send(
            read().find(r => r.id === ds.rpgo),
            window.TCCfg?.report?.().to ? 'mail' : ''
          );
          return true;
        }
        if (ds.rpdel) {
          const was = read();
          write(was.filter(r => r.id !== ds.rpdel));
          list();
          A.toast(tr('Διαγράφηκε'), {
            label: tr('Αναίρεση'),
            run: () => {
              write(was);
              list();
            }
          });
          return true;
        }
      },
      _test: {scrub, secrets, facts, reports: read, text, acts: () => acts, cover}
    };
  })()
);

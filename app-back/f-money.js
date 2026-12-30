/* Dromolo — Expenses extras:
   · other currencies: rates from the ECB (frankfurter.dev, free, no key; exchangerate-api open access for the rest), kept for offline
   · a receipt photo per expense (TCFiles)
   · splitting with friends: who paid, for whom; balances and who pays whom (trip.people) */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      cur = '',
      photo = null,
      of = null, // the trip that the form belongs to
      payer = '',
      forWho = null;
    // ---------- rates (everything relative to EUR)
    let FX = null;
    try {
      FX = JSON.parse(localStorage.getItem('tc.fx')) || null;
    } catch (e) {}
    // only real numbers: a rate from the network counts money and is written into the page
    const numbers = R => Object.fromEntries(Object.entries(R && typeof R === 'object' ? R : {}).filter(([k, v]) => /^[A-Z]{3}$/.test(k) && Number.isFinite(v) && v > 0));
    if (FX) FX = {...FX, rates: numbers(FX.rates)};
    const saveFx = () => {
      try {
        localStorage.setItem('tc.fx', JSON.stringify(FX));
      } catch (e) {}
    };
    let fxBusy = null;
    async function loadFx(force) {
      if (!navigator.onLine) return FX;
      if (!force && FX && TCClock.real() - FX.ts < 12 * 3600e3) return FX;
      if (fxBusy) return fxBusy;
      fxBusy = TCNet.run(
        tr('Ισοτιμίες'),
        async () => {
          const rates = {EUR: 1};
          let date = '',
            src = [],
            more = []; // (only these come from the second service)
          try {
            const r = await (await TCNet.fetch('https://api.frankfurter.dev/v1/latest?base=EUR')).json();
            Object.assign(rates, numbers(r.rates));
            date = r.date || '';
            src.push('ECB');
          } catch (e) {}
          try {
            const r = await (await TCNet.fetch('https://open.er-api.com/v6/latest/EUR')).json();
            if (r.result === 'success') {
              for (const [k, v] of Object.entries(numbers(r.rates))) if (!(k in rates)) (rates[k] = v), more.push(k);
              if (!date) date = (r.time_last_update_utc || '').slice(5, 16);
              src.push('ExchangeRate-API');
            }
          } catch (e) {}
          if (Object.keys(rates).length > 3) {
            FX = {rates, date, src: src.join(' + '), more, ts: TCClock.real()};
            saveFx();
          } else throw new Error(tr('Δεν απάντησε καμία υπηρεσία ισοτιμιών.'));
          fxBusy = null;
          return FX;
        },
        {thin: !force, quiet: !force, retry: () => loadFx(true)}
      ).catch(() => {
        fxBusy = null;
        return FX;
      });
      return fxBusy;
    }
    const rate = c => (c === 'EUR' ? 1 : FX?.rates?.[c]);
    const conv = (amt, from, to) => {
      if (from === to) return amt;
      const a = rate(from),
        b = rate(to);
      return a && b ? (amt / a) * b : null;
    };
    const fmt = (n, c) => {
      try {
        return new Intl.NumberFormat(I18N.loc, {style: 'currency', currency: c}).format(n);
      } catch (e) {
        return n.toFixed(2) + ' ' + c;
      }
    };
    // an amount written in words: «1.200 CZK», «£8», «30 USD», «¥1500» → {amt, cur} or null. cur '' = a sign that many countries share
    // i18n-off
    const SIGN = [['US\\$', 'USD'], ['A\\$|AU\\$', 'AUD'], ['C\\$|CA\\$', 'CAD'], ['HK\\$', 'HKD'], ['NZ\\$', 'NZD'], ['R\\$', 'BRL'], ['€|euros?|ευρώ|ευρω', 'EUR'], ['£|pounds?|λίρες', 'GBP'], ['\\$|dollars?|δολάρια', 'USD'], ['¥|円', 'JPY'], ['Kč|Kc', 'CZK'], ['Ft', 'HUF'], ['zł|zl', 'PLN'], ['₺', 'TRY'], ['₴', 'UAH'], ['₹', 'INR'], ['₩', 'KRW'], ['₪', 'ILS'], ['฿', 'THB'], ['лв\\.?', 'BGN'], ['lei', 'RON'], ['SFr\\.?|Fr\\.', 'CHF'], ['kr\\.?', '']];
    // i18n-on
    let RE = null;
    const DOLLARS = ['USD', 'AUD', 'CAD', 'NZD', 'HKD', 'SGD'],
      KRONER = ['SEK', 'NOK', 'DKK', 'ISK'];
    const parse = (text, own) => amounts(text, own)[0] || null;
    // «all 12», «try 5», «top 3» are words: a code in small letters counts only when it is one of the well known, and no word of a language
    const SMALLOK = /^(?:eur|usd|gbp|chf|jpy|czk|huf|pln|sek|nok|dkk|isk|ron|bgn|rsd|aud|cad|nzd)$/;
    // every amount with its currency, in the order it is written
    function amounts(text, own = A.CUR) {
      if (!RE) {
        let all = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY', 'CZK', 'HUF', 'PLN', 'SEK', 'NOK', 'DKK', 'ISK', 'RON', 'BGN', 'RSD', 'TRY', 'AUD', 'CAD', 'NZD'];
        try {
          all = [...new Set([...all, ...Intl.supportedValuesOf('currency')])];
        } catch (e) {}
        const u = `(${all.join('|')}|${SIGN.map(x => x[0]).join('|')})`,
          n = `(\\d{1,3}(?:[ \\u00a0\\u202f’']\\d{3})+(?:[.,]\\d{1,2})?|\\d[\\d.,]*)`;
        RE = new RegExp(`(?<![\\p{L}])${u}\\s*${n}(?![\\d:])|(?<![\\p{L}\\d:.,])${n}\\s*${u}(?![\\p{L}])`, 'giu');
      }
      return [...String(text || '').matchAll(RE)].map(m => amount(m, own)).filter(Boolean);
    }
    function amount(m, own) {
      const s = m[1] || m[4],
        amt = TCNum(m[2] || m[3]);
      if (!(amt > 0) || (/^[a-z]{3}$/.test(s) && !SMALLOK.test(s) && s !== 'lei')) return null;
      let c = /^[a-z]{3}$/i.test(s) && !/^(lei)$/i.test(s) ? s.toUpperCase() : (SIGN.find(([r]) => new RegExp(`^(?:${r})$`, 'iu').test(s))?.[1] ?? '');
      if (s === '$' && DOLLARS.includes(own)) c = own;
      if (s === '¥' && own === 'CNY') c = own;
      if (!c && KRONER.includes(own)) c = own;
      return {amt, cur: c, sign: s, text: m[0]};
    }
    /* an expense in a few words («Metro 2 tickets 4.50», «3 beers 12€», «200 CZK dinner») → {amt, cur, memo, sure, all}. What says that a number is
       the amount: its currency, then cents, then the last place of the text after things that are counted. When it does not come out of the
       words, sure = false and all = the numbers that it may be: the traveller is asked */
    // i18n-off
    const NOTPRICE = /(?<!\p{L})(?:for|για|für|para|per|line|bus|tram|metro|train|platform|track|room|seat|no\.?|nr\.?|n[º°]|#|gate|day|γραμμ[ήη]|λεωφορε[ίι]ο|τραμ|μετρ[όο]|τρ[έε]νο|αποβ[άα]θρα|δωμ[άα]τιο|θ[έε]ση|μ[έε]ρα|linie|gleis|zimmer|platz|l[íi]nea|and[ée]n|habitaci[óo]n|asiento|linea|binario|camera|posto)\s*$/iu;
    // i18n-on
    function spoken(text, own = A.CUR) {
      const s = String(text || '')
          .replace(/(\d+)\s?€\s?(\d\d)(?!\d)/g, '$1.$2€') // («12€50»)
          .replace(/(?<!\d)(?:[01]?\d|2[0-3]):[0-5]\d(?!\d)/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
        out = (amt, cur, cut, sure, all = [amt]) => ({
          amt: Math.round(amt * 100) / 100,
          cur,
          sure,
          all: [...new Set(all)],
          memo: s.replace(cut, ' ').replace(/[€$£]/g, '').replace(/\s+/g, ' ').replace(/^[\s,.:;–-]+|[\s,:;–-]+$/g, '').slice(0, 80)
        }),
        M = amounts(s, own);
      if (/(?:^|\s)[-−]\s?\d/.test(s) && !M.length) return out(0, own, '', false, []);
      if (M.length) return out(M[0].amt, M[0].cur, M[0].text, !!M[0].cur && new Set(M.map(x => x.amt + x.cur)).size === 1, M.map(x => x.amt));
      const N = [...s.matchAll(/(?<![\p{L}\d.,])\d[\d.,]*(?![\p{L}\d])/gu)]
          .map(m => ({t: m[0].replace(/[.,]+$/, ''), v: TCNum(m[0]), at: m.index}))
          .filter(x => x.v > 0),
        cents = N.filter(x => /[.,]\d{1,2}$/.test(x.t)),
        all = N.map(x => x.v);
      if (cents.length) return out(cents.at(-1).v, own, cents.at(-1).t, cents.length === 1, cents.map(x => x.v));
      if (!N.length) return out(0, own, '', false, []);
      const free = N.filter(x => !NOTPRICE.test(s.slice(0, x.at))),
        last = N.at(-1),
        ends = last.at + last.t.length >= s.length;
      if (free.length === 1) return out(free[0].v, own, free[0].t, N.length === 1 || free[0] === last || free[0].at === 0, all);
      // «3 beers 12», «2 coffees and 1 tea 9»
      if (ends && free.includes(last) && free.slice(0, -1).every(x => /^\s*x?\s*\p{L}/u.test(s.slice(x.at + x.t.length)))) return out(last.v, own, last.t, true, all);
      return out(last.v, own, last.t, false, all);
    }
    const recent = () => A.S.get('tc.fxrecent', []);
    function curList() {
      const base = A.CUR,
        r = recent().filter(c => c !== base);
      const common = [
        'EUR',
        'USD',
        'GBP',
        'CHF',
        'CZK',
        'HUF',
        'PLN',
        'SEK',
        'NOK',
        'DKK',
        'RON',
        'BGN',
        'TRY',
        'JPY'
      ].filter(c => c !== base && !r.includes(c));
      let all = [];
      try {
        all = Intl.supportedValuesOf('currency');
      } catch (e) {}
      return [base, ...r, ...common, ...all.filter(c => c !== base && !r.includes(c) && !common.includes(c))];
    }
    // ---------- split
    const people = () => A.T?.people || [];
    function balances() {
      const P = people();
      if (P.length < 2 && !(P.length && window.TCPeople.strangers().size)) return null;
      const out = [...window.TCPeople.strangers().keys()], // (somebody who left still owes or is owed)
        bal = Object.fromEntries([...P, ...out].map(p => [p, 0]));
      A.exp.forEach(e => {
        const {by, for: fw} = window.TCPeople.split(e);
        bal[by] += e.amt;
        fw.forEach(p => {
          bal[p] -= e.amt / fw.length;
        });
      });
      // who pays whom: greedy, largest debtor to largest creditor
      const d = [...P, ...out].map(p => ({p, v: Math.round(bal[p] * 100) / 100})),
        moves = [];
      for (let k = 0; k < 50; k++) {
        d.sort((a, b) => a.v - b.v);
        const lo = d[0],
          hi = d[d.length - 1];
        if (lo.v > -0.01 || hi.v < 0.01) break;
        const x = Math.min(-lo.v, hi.v);
        moves.push([lo.p, hi.p, x]);
        lo.v += x;
        hi.v -= x;
      }
      return {bal, moves, out};
    }
    // receipts of expenses that were deleted a while ago (or before the app closed)
    function clean() {
      const L = A.S.get('tc.fgone', []);
      if (!L.length) return;
      const used = new Set(A.trips.flatMap(t => A.expOf(t.id).map(e => e.photo)));
      L.filter(f => !used.has(f)).forEach(f => TCFiles.del(f));
      A.S.del('tc.fgone');
    }
    window.TCMoney = {
      conv,
      fmt,
      parse,
      spoken,
      // the kept rate between two currencies (asked now when there is internet), or null
      async ready(from, to) {
        if (conv(1, from, to) == null || TCClock.real() - (FX?.ts || 0) > 12 * 3600e3) await Promise.race([loadFx(), new Promise(r => setTimeout(r, 6000))]);
        const rate = conv(1, from, to);
        return rate ? {rate, on: FX?.date || ''} : null;
      }
    };
    // ---------- form extras (inside the add-expense form)
    function renderForm() {
      const box = A.$('#addx');
      if (!box || !A.T) return;
      if (!cur) cur = A.CUR;
      const P = people();
      if (payer) payer = window.TCPeople.final(payer);
      if (P.length >= 2 && !P.includes(payer)) payer = mine();
      if (forWho) forWho = [...new Set(forWho.map(p => window.TCPeople.final(p)))].filter(p => P.includes(p));
      const fw = forWho && forWho.length ? forWho : P;
      box.innerHTML =
        `<div class="xrow"><label class="xl" for="xcur">${tr('Νόμισμα')}</label><select id="xcur">${curList()
          .map(c => `<option ${c === cur ? 'selected' : ''}>${c}</option>`)
          .join('')}</select><span class="xconv" id="xconv"></span></div>` +
        (P.length >= 2
          ? `<div class="xrow"><label class="xl" for="xby">${tr('Πλήρωσε')}</label><select id="xby">${P.map(p => `<option ${p === payer ? 'selected' : ''}>${A.esc(p)}</option>`).join('')}</select></div>
        <div class="xrow wrap"><span class="xl">${tr('Για')}</span><div class="xfor">${P.map(p => `<button type="button" data-xfor="${A.esc(p)}" aria-pressed="${fw.includes(p)}">${A.esc(p)}</button>`).join('')}</div></div>`
          : '') +
        `<div class="xrow"><span class="xl">${tr('Απόδειξη')}</span>${photo ? `<button type="button" class="xph on" data-act="xphview">${tr('Φωτογραφία')} ✓</button>${window.TCKeys?.get('gemini') || A.S.get('tc.gemini', '') ? `<button type="button" class="xph" data-act="xphread" data-net>${tr('Διάβασέ τη')}</button>` : ''}<button type="button" class="xph" data-act="xphdel" aria-label="${tr('Αφαίρεση')}">×</button>` : `<button type="button" class="xph" data-act="xphcam">${tr('Φωτογράφισε')}</button><button type="button" class="xph" data-act="xphpick">${tr('Από αρχείο')}</button>`}</div>`;
      upConv();
    }
    // what is chosen is seen also when «More» is closed: the currency next to the amount, the people under «More»
    function upLine(t, bad, src = '') {
      const el = document?.getElementById?.('fxline'),
        P = people(),
        sm = A.$('#addmore small');
      if (!el) return;
      el.hidden = cur === A.CUR;
      el.innerHTML = el.hidden ? '' : `<b>${A.esc(cur)}</b><span class="${bad ? 'err' : ''}">${A.esc(t)}${src}</span><button type="button" class="btn small" data-act="xbase">${tr('Σε')} ${A.esc(A.CUR)}</button>`;
      if (!smWas) smWas = sm.textContent;
      const who = P.length >= 2 && [
        payer !== mine() && `${tr('Πλήρωσε')}: ${payer}`,
        forWho?.length && forWho.length < P.length && `${tr('Για')}: ${forWho.join(', ')}`
      ].filter(Boolean).join(' · ');
      sm.textContent = who || smWas;
      sm.classList.toggle('on', !!who);
    }
    let smWas = '';
    function mine() {
      const P = people(),
        me = A.S.get('tc.me.' + A.curId, '');
      return P.includes(me) ? me : P[0];
    }
    function upConv() {
      const el = document?.getElementById?.('xconv');
      if (!el) return;
      const a = TCNum(A.$('#amt')?.value);
      if (cur === A.CUR) {
        el.textContent = '';
        upLine('');
        return;
      }
      const r = conv(1, cur, A.CUR);
      if (r == null) {
        el.textContent = navigator.onLine ? tr('ισοτιμία…') : tr('χωρίς ισοτιμία (χρειάζεται internet μία φορά)');
        el.classList.add('err');
        upLine(el.textContent, true);
        return;
      }
      el.classList.remove('err');
      el.textContent =
        (a > 0 ? '= ' + fmt(a * r, A.CUR) + ' · ' : '') +
        `1 ${cur} = ${fmt(r, A.CUR)}${FX?.date ? ' (' + FX.date + ')' : ''}`;
      upLine(el.textContent, false, source());
    }
    // where the rate comes from (the second service asks for this link in these words)
    const source = () =>
      [cur, A.CUR].some(c => FX?.more?.includes(c))
        ? ' · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener" data-net>Rates By Exchange Rate API</a>'
        : /ECB/.test(FX?.src || '')
          ? ' · ECB'
          : '';
    // the receipt read by Gemini (the user's key): amount, currency, what, category
    async function readReceipt(btn) {
      if (!photo) return;
      btn.disabled = true;
      const was = btn.textContent;
      btn.textContent = tr('Διαβάζω…');
      try {
        const {blob} = await TCFiles.get(photo),
          cats = A.T.budget.cats.map(c => `${c.id}=${c.name}`).join(', ');
        // i18n-off
        const prompt = `This is a photo of a receipt. Return ONLY JSON: {"amount": total paid as a number, "currency": "ISO code like EUR, CHF, CZK", "memo": "shop or what was bought, 2-4 words", "cat": one id from [${cats}]}. Use the final total (with tax), not a subtotal.`;
        // i18n-on
        const out = await A.gemini('', {
          contents: [
            {
              role: 'user',
              parts: [
                {text: prompt},
                {inline_data: {mime_type: blob.type || 'image/jpeg', data: await TCFiles.b64(blob)}}
              ]
            }
          ],
          temperature: 0.1
        });
        const j = JSON.parse(String(out).replace(/^```(?:json)?|```$/g, ''));
        if (j.amount > 0) {
          const a = A.$('#amt');
          if (a) {
            a.value = TCNumText(Math.round(j.amount * 100) / 100);
            a.dispatchEvent(new Event('input', {bubbles: true}));
          }
        }
        if (j.currency && curList().includes(String(j.currency).toUpperCase())) {
          cur = String(j.currency).toUpperCase();
        }
        if (j.memo) {
          const m = A.$('#memo');
          if (m && !m.value) m.value = String(j.memo).slice(0, 80);
        }
        if (j.cat && A.T.budget.cats.some(c => c.id === j.cat)) {
          const c = A.$('#cat');
          if (c) c.value = j.cat;
        }
        renderForm();
        A.toast(tr('Η απόδειξη διαβάστηκε· έλεγξε το ποσό'));
      } catch (e) {
        A.toast(TCNet.why(e));
      } finally {
        btn.disabled = false;
        btn.textContent = was;
      }
    }
    async function takePhoto(camera) {
      const f = (await TCFiles.pick({accept: 'image/*', camera, doc: true}))[0];
      if (!f) return;
      const b = await TCFiles.shrink(f, 1400, 0.75).catch(e => TCFiles.sorry([[f, e]]));
      const fid = b && (await TCFiles.put(b, 'receipt.jpg').catch(() => null));
      if (!fid) return; // (the photo that was there stays)
      if (photo) TCFiles.del(photo);
      photo = fid;
      A.draft();
      renderForm();
    }
    // (somebody who left is known; any other name is asked)
    const whoBox = out => {
      const L = A.S.get('tc.left.' + A.curId, {});
      return out
        .filter(p => !(L[p] > 0))
        .map(p => `<div class="note"><p>${tr('Υπάρχουν έξοδα με το όνομα «{b}», που δεν είναι στην παρέα.').replace('{b}', A.esc(p))}</p><div class="btns"><button class="btn small" type="button" data-pwho="${A.esc(p)}">${tr('Πες ποιο άτομο είναι')}</button></div></div>`)
        .join('');
    };
    function renderSplit() {
      const el = A.$('#split');
      if (!el) return;
      const r = balances();
      if (!r) {
        el.innerHTML = `<p class="muted pad">${tr('Γράψε στο ομαδικό ταξίδι ποιοι ταξιδεύετε και η εφαρμογή υπολογίζει ποιος χρωστάει σε ποιον.')}</p>`;
        return;
      }
      el.innerHTML =
        `<div class="sec"><h3>${tr('Μοίρασμα εξόδων')}</h3><ul class="cats">${Object.entries(r.bal)
          .map(
            ([p, v]) =>
              `<li><div class="top"><b>${A.esc(p)}${r.out.includes(p) ? ` <small>${tr('δεν είναι πια στην παρέα')}</small>` : ''}</b><span class="${v < -0.005 ? 'neg' : ''}">${v > 0.005 ? tr('παίρνει') + ' ' + A.money(v) : v < -0.005 ? tr('δίνει') + ' ' + A.money(-v) : tr('εντάξει')}</span></div></li>`
          )
          .join('')}</ul>` +
        whoBox(r.out) +
        (r.moves.length
          ? `<h3 style="margin-top:16px">${tr('Για να κλείσουν οι λογαριασμοί')}</h3><ul class="settle">${r.moves.map(([a, b, x]) => `<li><span>${A.esc(a)} → ${A.esc(b)}</span><b>${A.money(x)}</b></li>`).join('')}</ul>`
          : `<p class="muted">${tr('Είστε όλοι εντάξει.')}</p>`) +
        `<p class="muted">${tr('Όσα έξοδα δεν έχουν «Πλήρωσε» μετράνε ως δικά σου (ο πρώτος της λίστας), για όλους.')}</p></div>`;
    }
    return {
      init(api) {
        A = api;
        document.addEventListener('input', e => {
          if (e.target.id === 'amt') upConv();
        });
        document.addEventListener('change', e => {
          if (e.target.id === 'xcur') {
            cur = e.target.value;
            if (cur !== A.CUR) {
              const r = recent().filter(c => c !== cur);
              r.unshift(cur);
              A.S.set('tc.fxrecent', r.slice(0, 5));
              loadFx().then(upConv);
            }
            upConv();
          }
          if (e.target.id === 'xby') {
            payer = e.target.value;
            upConv();
          }
        });
        addEventListener('online', () => loadFx());
        setTimeout(clean, 5e3);
      },
      all() {
        const x = A.S.get('tc.draft.' + A.curId, null)?.x || {};
        cur = x.cur || '';
        forWho = x.for || null;
        if (x.by) payer = x.by;
        if (of !== A.curId) {
          // (the receipt of an expense that was not saved yet)
          of = A.curId;
          photo = null;
          if (x.photo)
            TCFiles.getRaw(x.photo)
              .then(r => r && of === A.curId && ((photo = x.photo), renderForm()))
              .catch(() => {});
        }
        renderForm();
      },
      draft: () => ({
        ...(cur && cur !== A.CUR ? {cur} : {}),
        ...(people().length >= 2 && payer ? {by: payer} : {}),
        ...(forWho ? {for: forWho} : {}),
        ...(photo ? {photo} : {})
      }),
      money() {
        renderForm();
        renderSplit();
        if (A.view === 'money') loadFx().then(upConv);
      },
      route(v) {
        if (v === 'money') loadFx().then(upConv);
      },
      expense(e) {
        if (cur && cur !== A.CUR) {
          const v = conv(e.amt, cur, A.CUR);
          if (v == null) {
            A.toast(tr('Δεν υπάρχει ισοτιμία για') + ' ' + cur + '. ' + tr('Συνδέσου μία φορά στο internet.'));
            return false;
          }
          e.orig = {amt: e.amt, cur, rate: conv(1, cur, A.CUR), on: FX?.date || ''}; // the rate of that day stays with the expense
          e.amt = Math.max(0.01, Math.round(v * 100) / 100); // (100 dong are less than a cent, not nothing)
        }
        const P = people();
        if (P.length >= 2) {
          e.by = payer || P[0];
          const fw = forWho && forWho.length ? forWho : P;
          if (fw.length !== P.length) e.for = fw.slice();
        }
        if (photo) e.photo = photo;
      },
      expenseSaved() {
        photo = null;
        forWho = null; // the next one is for everybody again; the currency stays, and it is seen next to the amount
        renderForm();
      },
      // the receipt goes later: the deletion can be taken back
      expenseDeleted(e) {
        if (!e.photo) return;
        A.S.set('tc.fgone', [...A.S.get('tc.fgone', []), e.photo]);
        setTimeout(clean, 20e3);
        return () => A.S.set('tc.fgone', A.S.get('tc.fgone', []).filter(f => f !== e.photo));
      },
      expRow(e) {
        const P = people();
        return (
          (e.orig ? ` <span class="muted">(${A.esc(fmt(e.orig.amt, e.orig.cur))})</span>` : '') +
          (P.length >= 2 && e.by
            ? ` <span class="muted">· ${A.esc(window.TCPeople.final(e.by))}${e.for && e.for.length < P.length ? ' → ' + window.TCPeople.split(e).for.map(A.esc).join(', ') : ''}</span>`
            : '') +
          (e.photo
            ? ` <button type="button" class="rcpt" data-rcpt="${A.esc(e.photo)}">${tr('απόδειξη')}</button>`
            : '')
        );
      },
      click(t, ds) {
        if (ds.xfor) {
          const P = people();
          const fw = forWho && forWho.length ? forWho.slice() : P.slice();
          const i = fw.indexOf(ds.xfor);
          if (i >= 0) {
            if (fw.length > 1) fw.splice(i, 1);
          } else fw.push(ds.xfor);
          forWho = fw;
          renderForm();
          return true;
        }
        if (ds.act === 'xbase') {
          cur = A.CUR;
          renderForm();
          A.draft();
          return true;
        }
        if (ds.act === 'xphcam') {
          takePhoto(true);
          return true;
        }
        if (ds.act === 'xphpick') {
          takePhoto(false);
          return true;
        }
        if (ds.act === 'xphview') {
          TCFiles.view(photo, tr('Απόδειξη'));
          return true;
        }
        if (ds.act === 'xphread') {
          readReceipt(t);
          return true;
        }
        if (ds.act === 'xphdel') {
          TCFiles.del(photo);
          photo = null;
          renderForm();
          return true;
        }
        if (ds.rcpt) {
          TCFiles.view(ds.rcpt, tr('Απόδειξη'));
          return true;
        }
        return false;
      },
      files: id =>
        A.expOf(id)
          .map(e => e.photo)
          .filter(Boolean),
      _test: {
        conv,
        loadFx,
        balances,
        setFx(f) {
          FX = f;
        }
      }
    };
  })()
);

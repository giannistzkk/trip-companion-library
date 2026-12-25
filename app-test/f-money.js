/* Trip Companion — Expenses extras:
   · other currencies: rates from the ECB (frankfurter.dev, free, no key; exchangerate-api open access for the rest), kept for offline
   · a receipt photo per expense (TCFiles)
   · splitting with friends: who paid, for whom; balances and who pays whom (trip.people) */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      cur = '',
      photo = null,
      payer = '',
      forWho = null;
    // ---------- rates (everything relative to EUR)
    let FX = null;
    try {
      FX = JSON.parse(localStorage.getItem('tc.fx')) || null;
    } catch (e) {}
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
            src = [];
          try {
            const r = await (await TCNet.fetch('https://api.frankfurter.dev/v1/latest?base=EUR')).json();
            Object.assign(rates, r.rates || {});
            date = r.date || '';
            src.push('ECB');
          } catch (e) {}
          try {
            const r = await (await TCNet.fetch('https://open.er-api.com/v6/latest/EUR')).json();
            if (r.result === 'success') {
              for (const k in r.rates) if (!(k in rates)) rates[k] = r.rates[k];
              if (!date) date = (r.time_last_update_utc || '').slice(5, 16);
              src.push('ExchangeRate-API');
            }
          } catch (e) {}
          if (Object.keys(rates).length > 3) {
            FX = {rates, date, src: src.join(' + '), ts: TCClock.real()};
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
      if (P.length < 2) return null;
      const bal = Object.fromEntries(P.map(p => [p, 0]));
      A.exp.forEach(e => {
        const by = P.includes(e.by) ? e.by : P[0],
          fw = (e.for && e.for.length ? e.for : P).filter(p => P.includes(p));
        if (!fw.length) return;
        bal[by] += e.amt;
        fw.forEach(p => {
          bal[p] -= e.amt / fw.length;
        });
      });
      // who pays whom: greedy, largest debtor to largest creditor
      const d = P.map(p => ({p, v: Math.round(bal[p] * 100) / 100})),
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
      return {bal, moves};
    }
    // ---------- form extras (inside the add-expense form)
    function renderForm() {
      const box = A.$('#addx');
      if (!box || !A.T) return;
      if (!cur) cur = A.CUR;
      const P = people();
      if (P.length >= 2 && !P.includes(payer)) {
        const me = A.S.get('tc.me.' + A.curId, '');
        payer = P.includes(me) ? me : P[0];
      }
      if (forWho) forWho = forWho.filter(p => P.includes(p));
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
    function upConv() {
      const el = document?.getElementById?.('xconv');
      if (!el) return;
      const a = parseFloat(String(A.$('#amt')?.value || '').replace(',', '.'));
      if (cur === A.CUR) {
        el.textContent = '';
        return;
      }
      const r = conv(1, cur, A.CUR);
      if (r == null) {
        el.textContent = navigator.onLine ? tr('ισοτιμία…') : tr('χωρίς ισοτιμία (χρειάζεται internet μία φορά)');
        el.classList.add('err');
        return;
      }
      el.classList.remove('err');
      el.textContent =
        (a > 0 ? '= ' + fmt(a * r, A.CUR) + ' · ' : '') +
        `1 ${cur} = ${fmt(r, A.CUR)}${FX?.date ? ' (' + FX.date + ')' : ''}`;
    }
    // the receipt read by Gemini (the user's key): amount, currency, what, category
    async function readReceipt(btn) {
      if (!photo) return;
      btn.disabled = true;
      const was = btn.textContent;
      btn.textContent = tr('Διαβάζω…');
      try {
        const blob = await TCFiles.get(photo),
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
            a.value = String(j.amount).replace('.', (I18N.ui || A.LANG) === 'en' ? '.' : ',');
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
        A.toast(e.message || String(e));
      } finally {
        btn.disabled = false;
        btn.textContent = was;
      }
    }
    async function takePhoto(camera) {
      const f = (await TCFiles.pick({accept: 'image/*', camera, doc: true}))[0];
      if (!f) return;
      const b = await TCFiles.shrink(f, 1400, 0.75);
      if (photo) TCFiles.del(photo);
      photo = await TCFiles.put(b, 'receipt.jpg');
      renderForm();
    }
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
              `<li><div class="top"><b>${A.esc(p)}</b><span class="${v < -0.005 ? 'neg' : ''}">${v > 0.005 ? tr('παίρνει') + ' ' + A.money(v) : v < -0.005 ? tr('δίνει') + ' ' + A.money(-v) : tr('εντάξει')}</span></div></li>`
          )
          .join('')}</ul>` +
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
          if (e.target.id === 'xby') payer = e.target.value;
        });
        addEventListener('online', () => loadFx());
      },
      all() {
        cur = '';
        forWho = null;
      },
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
          e.amt = Math.round(v * 100) / 100;
        }
        const P = people();
        if (P.length >= 2) {
          e.by = payer || P[0];
          const fw = forWho && forWho.length ? forWho : P;
          if (fw.length !== P.length) e.for = fw.slice();
        }
        if (photo) {
          e.photo = photo;
          photo = null;
        }
      },
      expenseSaved() {
        renderForm();
      },
      expenseDeleted(e) {
        if (e.photo) TCFiles.del(e.photo);
      },
      expRow(e) {
        const P = people();
        return (
          (e.orig ? ` <span class="muted">(${A.esc(fmt(e.orig.amt, e.orig.cur))})</span>` : '') +
          (P.length >= 2 && e.by
            ? ` <span class="muted">· ${A.esc(e.by)}${e.for && e.for.length < P.length ? ' → ' + e.for.map(A.esc).join(', ') : ''}</span>`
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
        A.S.get('tc.exp.' + id, [])
          .map(e => e.photo)
          .filter(Boolean),
      _test: {
        conv,
        balances,
        setFx(f) {
          FX = f;
        }
      }
    };
  })()
);

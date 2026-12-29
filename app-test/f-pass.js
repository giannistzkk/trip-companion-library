/* Dromolo — pass assistant (Interrail / Eurail / DiscoverEU): reads every train of the plan and warns, offline:
   trains the pass does not cover, trains that need a seat reservation, night trains (only the departure day counts),
   how many travel days the plan uses against the pass, and cheap short legs where a ticket would save a pass day.
   window.TCPass = {brand, check}. Rules are general (2026); the Rail Planner app has the final word. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const plain = s => A.plain(s);
    // what the pass says about a train: rail-rules.js, read top-down, the first line that fits the name and the countries.
    // rules.json of the public repo wins when it is newer: a railway that changes is fixed there, without a new APK
    const land = p => (p?.lat != null && window.TCLand?.at(+p.lat, +p.lon).replace('MC', 'FR')) || '';
    // (\b does not know Greek or accented letters)
    const word = re => new RegExp(`(?<![\\p{L}\\d])(?:${re})(?![\\p{L}\\d])`, 'iu');
    let table = null,
      from = null;
    function rules() {
      const R = window.TCCfg?.rules();
      if (table && from === R) return table;
      from = R;
      const own = window.TCRail.rules.map(r => ({
        ...r,
        rx: word(r.re),
        src: window.TCRail.src[r.src],
        checked: window.TCRail.checked
      }));
      const web = [];
      if (Array.isArray(R?.brands) && String(R.updated) > window.TCRail.checked)
        R.brands.forEach(r => {
          try {
            web.push({
              ...r,
              rx: word(r.re),
              src: r.src || R.sources?.interrail || '',
              checked: R.updated,
              low: r.low || r.quota
            });
          } catch (e) {}
        });
      return (table = [...web, ...own]);
    }
    const both = (r, a, b) =>
      r.in
        ? a === r.in && b === r.in
        : r.end
          ? a === r.end || b === r.end
          : r.x
            ? r.x.split('|').some(p => p.split(',').includes(a) && p.split(',').includes(b) && a !== b)
            : true;
    // the train that a text talks about; row gives the countries, date the season
    function brand(s, row, date) {
      s = plain(s);
      const a = land(row?.from),
        b = land(row?.to);
      const r = rules().find(q => q.rx.test(s) && both(q, a, b));
      if (!r) return null;
      const md = String(date || '').slice(5),
        must = r.season && md >= r.season[0] && md <= r.season[1];
      return {
        name: r.name === 'night' ? tr('Νυχτερινό') : r.name === 'local' ? tr('Τοπικό') : r.name,
        cov: r.cov !== false,
        res: must ? 'req' : r.res || 'none',
        fee: r.fee || '',
        n: r.n ?? null,
        sup: r.sup || '',
        night: !!r.night,
        local: !!r.local,
        quota: !!r.low,
        low: !!r.low,
        src: r.src,
        checked: r.checked
      };
    }
    const rulesLine = () => {
      const R = window.TCCfg?.rules();
      return `${tr('Κανόνες')}: ${tr('ενημερωμένοι στις') + ' ' + A.esc([R?.updated || '', window.TCRail.checked].sort().pop())} · <a href="${A.esc(window.TCRail.src.all)}" target="_blank" rel="noopener" data-net>${tr('επίσημη πηγή')}</a>`;
    };
    const RESERVED =
      /κράτηση|κρατημέν|reserv(?!e\b)|θέση\s*\d|seats?\s*\d|platz|sitzpl|place\s*\d|posto|asiento|plaza|βαγόνι|coach\s*\d|wagen|voiture|carrozza|coche|εισιτήριο κλεισμέν|booked|κλεισμέν/i;
    const PRICE = /(?:€\s?(\d[\d.,]*)|(\d[\d.,]*)\s?€|(\d[\d.,]*)\s?eur\b)/i;
    const BOUGHT =
      /εισιτήρι[οα](?![^.]*πάσο)|\btickets?\b(?![^.]*\bpass\b)|πληρώνεις|χωρίς πάσο|not covered|δεν καλύπτ|κλεισμένο από πριν/i; // (no \b: it does not work with Greek letters)

    // every train of the plan with what the pass says about it
    function trains(T = A.T) {
      const out = [];
      T.days.forEach((d, di) =>
        d.rows.forEach((r, ri) => {
          if (r.mode !== 'train' && !(r.move && !r.mode)) return;
          const text = plain(r.what) + ' ' + plain(r.how),
            b = brand(r.what, r, d.date) || brand(r.how, r, d.date) || {name: '', cov: true, res: '?'}; // the train's own name first; the notes may mention alternatives
          const m = PRICE.exec(text),
            price = m ? TCNum(m[1] || m[2] || m[3]) : null;
          const night =
            b.night ||
            (A.mins(r.t) >= 19 * 60 && /→.*(?:επόμεν|next|πρωί|morning)|άφιξη.*(?:0[0-9]|10):\d\d.*επόμεν/i.test(text));
          out.push({d, di, r, ri, b, text, price, night, reserved: RESERVED.test(text), bought: BOUGHT.test(text)});
        })
      );
      // a ticket for the whole day, or the way back of a train that has one
      const nm = p => plain(p?.name || p);
      out
        .filter(x => !x.bought && !x.d.pass)
        .forEach(x => {
          x.bought =
            !!plain(x.d.ticket) ||
            out.some(
              y =>
                y !== x &&
                y.di === x.di &&
                y.bought &&
                nm(x.r.from) &&
                nm(x.r.from) === nm(y.r.to) &&
                nm(x.r.to) === nm(y.r.from)
            );
        });
      return out;
    }
    function check(T = A.T) {
      const P = T.pass,
        L = trains(T),
        S = window.TCSeats?.list(T) || [],
        cov = S.length ? window.TCSeats.covered(S) : new Set(),
        gratis = new Set(S.filter(x => cov.has(x.k)).map(x => x.di + '.' + x.ri)),
        booked = new Set(S.filter(x => x.st === 'done').map(x => x.di + '.' + x.ri)),
        items = [];
      const add = (lvl, x, msg, fix) =>
        items.push({
          lvl,
          di: x?.di ?? null,
          ri: x?.ri ?? null,
          t: x ? A.short(x.r.t) : '',
          what: x ? plain(x.r.what).slice(0, 90) : '',
          msg,
          fix: fix || null,
          fee: x?.b?.fee || '',
          brand: x?.b?.name || ''
        });
      // what each train wants and whether it is booked is said in one place, by the reservations (f-seats.js): the three pages agree
      const by = new Map(S.map(s => [s.di + '.' + s.ri, s]));
      L.forEach(x => {
        const at = by.get(x.di + '.' + x.ri),
          must = at ? at.need === 'req' : x.b.res === 'req';
        if (at) x.reserved = booked.has(x.di + '.' + x.ri);
        if (P && x.b.sup) add('info', x, `${x.b.name}: ${tr('θέλει συμπλήρωμα')} ${x.b.sup}.`);
        if (P && x.b.cov === false && !x.bought)
          add(
            'warn',
            x,
            `${x.b.name}: ${tr('δεν καλύπτεται από το πάσο. Χρειάζεσαι κανονικό εισιτήριο (ή διάλεξε άλλο τρένο της ίδιας διαδρομής).')}`,
            'ticket'
          );
        else if (P && x.b.cov === false)
          add('ok', x, `${x.b.name}: ${tr('δεν καλύπτεται από το πάσο· το πρόγραμμα λέει ήδη εισιτήριο.')}`);
        if (P && must && x.b.cov !== false && !x.reserved)
          add(
            'warn',
            x,
            `${x.b.name}: ${tr('χρειάζεται υποχρεωτική κράτηση θέσης')}${gratis.has(x.di + '.' + x.ri) ? ` (${tr('δωρεάν με το πάσο')})` : x.b.fee ? ` (${x.b.fee})` : ''}.${x.b.quota ? ' ' + tr('Οι θέσεις για κατόχους πάσου είναι λίγες: κλείσε νωρίς.') : ''}`,
            'reserve'
          );
        if (P && must && x.reserved)
          add('ok', x, `${x.b.name}: ${tr('θέλει κράτηση, και το πρόγραμμα την αναφέρει.')}`);
        if (x.night)
          add(
            'info',
            x,
            tr(
              'Νυχτερινό τρένο: μετράει μόνο η μέρα αναχώρησης, αν το τρένο φεύγει μετά τις 19:00 και δεν αλλάζεις τρένο μετά τα μεσάνυχτα.'
            )
          );
      });
      // travel days the plan needs (one per date with a covered train; a night train counts on its departure date only)
      // when the plan marks its pass days, those are the plan's choice; otherwise every date with a covered train counts
      const marked = new Set(T.days.filter(d => d.pass).map(d => d.date));
      const dates = new Map();
      L.filter(x => x.b.cov !== false && !x.bought && (!marked.size || marked.has(x.d.date))).forEach(x => {
        const k = x.d.date;
        if (!dates.has(k)) dates.set(k, []);
        dates.get(k).push(x);
      });
      const need = marked.size || dates.size,
        have = P?.days || null;
      // cheap legs: a pass day used only for one cheap or local train
      const cheap = [...dates.values()]
        .filter(l => l.length === 1 && (l[0].b.local || (l[0].price != null && l[0].price <= 15)) && !l[0].night)
        .map(l => l[0]);
      if (P && have) {
        if (need > have)
          add(
            'warn',
            null,
            `${tr('Το πρόγραμμα χρειάζεται')} ${need} ${tr('μέρες πάσου, αλλά το πάσο έχει')} ${have}. ${cheap.length ? tr('Πλήρωσε εισιτήριο στις φτηνές διαδρομές παρακάτω.') : tr('Βγάλε εισιτήριο για τις πιο φτηνές διαδρομές.')}`
          );
        else if (need === have)
          add(
            'info',
            null,
            trn(have, tr('Χρησιμοποιείς τη {n} μέρα του πάσου. Μην προσθέσεις άλλη διαδρομή με πάσο.'), tr('Χρησιμοποιείς και τις {n} μέρες του πάσου. Μην προσθέσεις άλλη διαδρομή με πάσο.'))
          );
        else
          add(
            'ok',
            null,
            trn(have - need, tr('Το πρόγραμμα χρησιμοποιεί {a} από τις {b} μέρες. Σου μένει {n}.'), tr('Το πρόγραμμα χρησιμοποιεί {a} από τις {b} μέρες. Σου μένουν {n}.'), {a: need, b: have})
          );
      }
      if (P)
        cheap.forEach(x =>
          add(
            need >= (have || 99) ? 'warn' : 'info',
            x,
            `${tr('Μόνο αυτό το τρένο τη μέρα')} ${A.dm(x.d.date)}${x.price != null ? ` (~${x.price} €)` : ''}: ${tr('συμφέρει εισιτήριο, για να μη χαλάσεις μέρα πάσου.')}`,
            'cheap'
          )
        );
      // pass days marked in the plan vs. what the trains need
      if (P) {
        // a long-distance train on a day not marked as a pass day: needs a ticket or one more pass day
        if (marked.size)
          L.filter(
            x => !marked.has(x.d.date) && x.b.cov !== false && !x.bought && !x.b.local && x.b.name && x.b.res !== 'none'
          ).forEach(x =>
            add(
              'info',
              x,
              tr('Τρένο σε μέρα που δεν είναι σημειωμένη ως μέρα πάσου: θέλει εισιτήριο ή άλλη μία μέρα πάσου.'),
              'markpass'
            )
          );
      }
      return {items, need, have, trains: L.length, cheap: cheap.length, pass: !!P};
    }
    function render() {
      const el = A.$('#passbody');
      if (!el || !A.T) return;
      const R = check(),
        W = R.items.filter(x => x.lvl === 'warn'),
        far = x => x.fix === 'reserve' && x.di != null && A.dayDiff(A.today(), A.T.days[x.di].date) > window.TCSeats.NEAR, // (something to do, with time for it)
        I = R.items.filter(x => x.lvl !== 'warn');
      const li = x =>
        `<li class="${far(x) ? 'far' : x.lvl}">${x.di != null ? `<a href="#today" data-go="${x.di + 1}">${A.leg({t: x.t || '', date: A.T.days[x.di].date, a: x.what || ''})}</a>` : ''}<p>${A.esc(x.msg)}</p>${x.fix && x.di != null ? `<div class="btns"><button class="btn small" type="button" data-pfix="${x.fix}:${x.di}:${x.ri ?? ''}:${A.esc(x.brand)}:${A.esc(x.fee)}">${FIXL()[x.fix]}</button></div>` : ''}</li>`;
      el.innerHTML = !R.pass
        ? `<div class="pad"><p class="muted">${tr('Το ταξίδι δεν έχει πάσο. Βάλε το πάσο σου (όνομα, μέρες ταξιδιού) στην Επεξεργασία και ο έλεγχος θα δείξει τι χρειάζεται κράτηση και πόσες μέρες χρησιμοποιείς.')}</p></div>`
        : `
      ${A.undoHere(lastFix) ? `<div class="pad"><div class="btns" style="margin-top:0"><b class="okt">${A.mark()}${tr('Εφαρμόστηκε')}</b> <button class="btn small" type="button" data-act="pfixundo">${tr('Αναίρεση')}</button></div></div>` : ''}
      <div class="stbig"><div><small>${tr('Τρένα')}</small><b>${R.trains}</b></div><div><small>${tr('Μέρες πάσου')}</small><b class="${R.have && R.need > R.have ? 'over' : ''}">${R.need}${R.have ? '/' + R.have : ''}</b></div><div><small>${tr('Προσοχή')}</small><b class="${W.some(x => !far(x)) ? 'over' : ''}">${W.length}</b></div></div>
      ${W.length ? `<div class="sec"><h3>${tr('Θέλουν προσοχή')}</h3><ul class="pchk">${W.map(li).join('')}</ul></div>` : `<div class="pad"><p>${A.mark()}${tr('Δεν βρέθηκε πρόβλημα στο πρόγραμμα.')}</p></div>`}
      ${I.length ? `<div class="sec"><h3>${tr('Καλό να ξέρεις')}</h3><ul class="pchk">${I.map(li).join('')}</ul></div>` : ''}
      <p class="muted pad">${tr('Γενικοί κανόνες για Interrail / Eurail / DiscoverEU· οι τιμές κράτησης είναι ενδεικτικές. Επιβεβαίωσε στην εφαρμογή Rail Planner.')}<br>${rulesLine()}</p>`;
    }
    const FIXL = () => ({
      reserve: tr('Εφάρμοσε: σημείωσε κράτηση να γίνει'),
      ticket: tr('Εφάρμοσε: σημείωσε εισιτήριο'),
      cheap: tr('Εφάρμοσε: εισιτήριο αντί για μέρα πάσου'),
      markpass: tr('Εφάρμοσε: σημείωσε μέρα πάσου')
    });
    let lastFix = null;
    // a fix chosen by the user (undo with A.undo, as everywhere)
    function fix(kind, di, ri, brandName, fee) {
      const u = A.T.days[+di] && A.undoable(() => write(kind, di, ri, brandName, fee));
      if (!u) return;
      A.renderAll();
      lastFix = u;
      render();
      A.done(tr('Το πρόγραμμα άλλαξε'));
    }
    function write(kind, di, ri, brandName, fee) {
      const d = A.T.days[+di],
        r = ri !== '' ? d.rows[+ri] : null;
      const addHow = (row, txt) => {
        if (row) row.how = [plain(row.how), txt].filter(Boolean).join(' ');
      };
      if (kind === 'reserve') {
        addHow(r, `${tr('Χρειάζεται κράτηση θέσης')}${fee ? ' (~' + fee + ')' : ''}: ${tr('να γίνει.')}`);
        A.T.tickets.push({
          title: `${tr('Κράτηση')}: ${brandName} ${plain(r?.what).slice(0, 50)}`,
          when: `${A.dm(d.date)} ${A.short(r?.t || '')}`,
          code: '',
          note: tr('να γίνει')
        });
      }
      if (kind === 'ticket') addHow(r, tr('Χρειάζεται κανονικό εισιτήριο (δεν καλύπτεται από το πάσο).'));
      if (kind === 'cheap') {
        d.pass = false;
        addHow(r, tr('Εισιτήριο αντί για μέρα πάσου.'));
      }
      if (kind === 'markpass') d.pass = true;
    }
    window.TCPass = {brand: (s, r, d) => brand(s, r, d), check: T => check(T), trains: T => trains(T)};
    return {
      init(api) {
        A = api;
      },
      click(t, ds) {
        if (ds.pfix) {
          const [k, di, ri, b, fee] = ds.pfix.split(':');
          fix(k, di, ri, b, fee);
          return true;
        }
        if (ds.act === 'pfixundo') {
          A.undo(lastFix).then(ok => ok && render());
          return true;
        }
        return false;
      },
      views: {
        pass() {
          render();
        }
      },
      all() {
        // one line under the pass box of «Μετακινήσεις»
        const pb = A.$('#passbar');
        if (!pb || !A.T?.pass) return;
        const R = check(),
          n = R.items.filter(x => x.lvl === 'warn').length;
        pb.insertAdjacentHTML(
          'beforeend',
          `<a class="pline${n ? ' warn' : ''}" href="#pass"><span>${tr('Τι καλύπτει το πάσο μου')}</span><b>${n ? `${n} ${trn(n, tr('προειδοποίηση'), tr('προειδοποιήσεις'))}` : `<span class="okt">${A.mark()}${tr('όλα εντάξει')}</span>`}</b><i>›</i></a>`
        );
      },
      _test: {check, brand, trains}
    };
  })()
);

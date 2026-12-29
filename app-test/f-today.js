/* Dromolo — Today that keeps only what matters now, and finding things:
   · past rows of today fold into one line; secondary blocks (food, documents, journal…) open with a tap; the choice is
     remembered (tc.fold);
   · change day by swiping the day's header with one finger, or anywhere on Today with two fingers (the tab swipe stays one
     finger elsewhere);
   · a big «new stamp» when you reach a new country (tc.ppseen.<id>);
   · search across the whole trip (#search): rows, stays, tickets, documents, expenses, journal, lists;
   · a short tour the first time (tc.tour), again from the tools. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    // (the blocks at the bottom: one is open at a time; at first the one for tonight)
    let A,
      q = '',
      tourI = 0,
      tourEl = null,
      tourW = null,
      sw = null;
    const plain = s => A.plain(s);
    const fold = s => A.fold(s);
    // ---------- folding
    function foldToday() {
      const root = A.$('#today');
      if (!root) return;
      // past rows of today → one line
      const rows = root.querySelector('.rows'),
        done = rows ? [...rows.querySelectorAll(':scope > li.done')] : [];
      if (done.length >= 2) {
        done.forEach(li => li.classList.add('past'));
        done[0].insertAdjacentHTML(
          'beforebegin',
          `<li class="pastfold"><button type="button" data-act="pastshow"><span class="t">${A.esc(plain(done[0].querySelector('.t')?.textContent))}–${A.esc(plain(done[done.length - 1].querySelector('.t')?.textContent))}</span><span>${done.length} ${tr('έγιναν')}</span><i>${tr('δείξε')}</i></button></li>`
        );
      }
      // secondary blocks: big rows that say what is inside; a tap opens one
      const open = A.S.get('tc.fold1', ''),
        L = [];
      root.querySelectorAll(':scope > .sec').forEach(sec => {
        const h = sec.querySelector(':scope > h3');
        if (!h || sec.querySelector('.rows')) return;
        const key = plain(h.firstChild?.textContent || h.textContent)
          .replace(/:.*$/, '')
          .trim();
        if (!key) return;
        const folded = key !== open;
        sec.classList.add('foldable');
        sec.classList.toggle('folded', folded);
        h.setAttribute('role', 'button');
        h.tabIndex = 0;
        h.dataset.fold = key;
        h.setAttribute('aria-expanded', String(!folded));
        if (!h.querySelector('.ft')) {
          const box = document.createElement('span'),
            sub = about(sec, h);
          box.className = 'ft';
          box.append(...h.childNodes);
          if (sub) box.insertAdjacentHTML('beforeend', `<small>${A.esc(sub)}</small>`);
          h.append(box);
        }
        L.push(sec);
      });
      // together, under one heading, in the order one needs them
      if (L.length && !root.querySelector(':scope > .morecap')) {
        const first = [tr('Απόψε'), tr('Φαγητό'), tr('Αν κάτι πάει στραβά')],
          last = [tr('Έξοδα της μέρας'), tr('Το ημερολόγιό μου')],
          at = s => {
            const k = s.querySelector('h3').dataset.fold;
            return first.includes(k) ? first.indexOf(k) : last.includes(k) ? 20 + last.indexOf(k) : 10;
          };
        const cap = document.createElement('h3');
        cap.className = 'cap morecap';
        cap.textContent = tr('Περισσότερα για τη μέρα');
        root.append(
          cap,
          ...L.map((s, i) => [s, i])
            .sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1])
            .map(x => x[0])
        );
        const gap = document.createElement('div');
        gap.className = 'endgap';
        root.append(gap);
      }
      glance(root);
      // approximate times («~11:00») read as approximate
      root.querySelectorAll('.rows > li').forEach(li => {
        const t = li.querySelector('.t');
        if (t && /^\s*~/.test(t.textContent)) li.classList.add('approx');
      });
      // the day's header can be swiped to change day
      const dh = root.querySelector('.dayhead');
      if (dh) dh.dataset.noswipe = '1';
    }
    // the first words of a closed block
    function about(sec, h) {
      const x = [...sec.querySelectorAll('.xfer > li')];
      if (x.length) {
        const li = x.find(y => y.classList.contains('bad')) || x[0];
        return (
          tr('{a}: {n} για αλλαγή')
            .replace('{a}', plain(li.querySelector('b').textContent))
            .replace('{n}', plain(li.querySelector('.t').textContent)) + (x.length > 1 ? ` · +${x.length - 1}` : '')
        );
      }
      const m = [...sec.querySelectorAll('.meals small')].map(x => plain(x.textContent));
      if (m.length) return m.join(' · ');
      const el = [...sec.querySelectorAll('.card h4, p, li, dd, textarea')].find(
        x => !h.contains(x) && plain(x.placeholder || x.textContent)
      );
      const t = plain(el?.placeholder || (el?.children.length ? el.innerHTML.replace(/<\/(b|small|span|div|em)>/g, '</$1> ') : el?.textContent)).replace(/\s+/g, ' ');
      return t.length > 64 ? t.slice(0, 62).replace(/\s+\S*$/, '') + '…' : t;
    }
    // the day at a glance: weather, wake-up, leaving and sleep side by side, everything visible
    function glance(root) {
      const d = A.T.days[A.sel - 1],
        w = window.TCWeather?.get(d.date),
        clock = root.querySelector(':scope > .clock'),
        alarm = root.querySelector(':scope > .clock + .pad [data-alarm]'),
        tags = root.querySelector(':scope > .tags'),
        nx = root.querySelector(':scope > .nxline'),
        night = plain(d.night || A.T.stays[d.stay]?.city || ''),
        cells = [];
      const cell = (label, value, sub = '', tag = 'div', attr = '') =>
        cells.push(
          `<${tag} ${attr}><small>${label}</small><b>${value}</b>${sub ? `<span>${sub}</span>` : ''}</${tag}>`
        );
      if (w) {
        const wet = w.kind !== 'clim' && w.pp >= 60;
        cell(
          tr('Καιρός'),
          `${Math.round(w.tmin)}–${Math.round(w.tmax)}°`,
          w.kind === 'clim'
            ? tr('Συνήθως')
            : wet
              ? `<em>${tr('βροχή')} ${w.pp}%</em>`
              : A.esc(window.TCWeather.WMO(w.code)),
          'a',
          'href="#wx"'
        );
      }
      if (d.wake)
        alarm
          ? cell(
              tr('Ξύπνημα'),
              A.esc(A.short(d.wake)),
              `<u>${tr('Ξυπνητήρι')}</u>`,
              'button',
              `type="button" data-alarm="${alarm.dataset.alarm}" data-alabel="${A.esc(alarm.dataset.alabel)}"`
            )
          : cell(tr('Ξύπνημα'), A.esc(A.short(d.wake)));
      if (d.leave) cell(tr('Φεύγεις'), A.esc(A.short(d.leave)));
      if (d.sleep) cell(tr('Ύπνος'), A.esc(A.short(d.sleep)), A.esc(night));
      if (cells.length) {
        const box = document.createElement('div');
        box.className = 'glance';
        box.style.setProperty('--n', cells.length);
        box.innerHTML = cells.join('');
        (root.querySelector(':scope > .wxline') || nx || tags || clock).before(box);
        // said once: tonight's city is under «Sleep»
        if (d.sleep && night) tags?.lastElementChild?.remove();
        if (tags && !tags.children.length) tags.remove();
        if (tags?.isConnected) box.after(tags);
      }
      root.querySelector(':scope > .wxline')?.remove();
      alarm?.closest('.pad').remove();
      clock?.remove();
      // a train of another day comes after what is about this day
      const cd = nx?.querySelector('[data-ncd]');
      if (cells.length && nx && (!cd || +cd.dataset.ncd - TCClock.now() > 12 * 36e5))
        (tags?.isConnected ? tags : root.querySelector('.glance')).after(nx);
    }
    // one block at a time, with the movement of every list of the app (f-fold.js)
    function slide(sec, fold) {
      sec.querySelector(':scope > h3').setAttribute('aria-expanded', String(!fold));
      window.TCFold.slide(sec, v => sec.classList.toggle('folded', !v), !fold);
    }
    function toggleSec(h) {
      const sec = h.closest('.sec'),
        fold = !sec.classList.contains('folded') && !sec.classList.contains('closing');
      if (!fold) A.$$('#today > .sec.foldable:not(.folded)').forEach(x => x !== sec && slide(x, true));
      slide(sec, fold);
      A.S.set('tc.fold1', fold ? '' : h.dataset.fold);
      if (!fold) window.TCFold.keep(h);
    }
    // ---------- day swipe
    function step(dir) {
      const n = A.sel + dir;
      if (n < 1 || n > A.T.days.length) {
        const dh = A.$('#today .dayhead');
        dh?.animate?.([{transform: 'none'}, {transform: `translateX(${-dir * 14}px)`}, {transform: 'none'}], {
          duration: 260
        });
        return;
      }
      A.$(`#strip [data-d="${n}"]`)?.click();
      const dh = A.$('#today .dayhead');
      dh?.animate?.(
        [
          {opacity: 0.2, transform: `translateX(${dir * 40}px)`},
          {opacity: 1, transform: 'none'}
        ],
        {duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)'}
      );
    }
    function onStart(e) {
      if (A.view !== 'today' || !A.T) return;
      const two = e.touches.length === 2,
        head = e.target.closest?.('#today .dayhead');
      if (!two && !head) {
        sw = null;
        return;
      }
      const x = [...e.touches].reduce((s, t) => s + t.clientX, 0) / e.touches.length,
        y = [...e.touches].reduce((s, t) => s + t.clientY, 0) / e.touches.length;
      sw = {x, y, two};
    }
    function onEnd(e) {
      if (!sw) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sw.x,
        dy = t.clientY - sw.y;
      const s = sw;
      sw = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
    }
    // ---------- new country stamp
    function stampCheck() {
      if (!A.T) return;
      const P = window.TCX.find(x => x._test?.countries)?._test;
      if (!P) return;
      const reached = P.countries()
          .filter(c => c.reached)
          .map(c => c.name),
        seen = A.S.get('tc.ppseen.' + A.curId, null);
      if (seen == null) {
        A.S.set('tc.ppseen.' + A.curId, reached);
        return;
      } // first time: no fanfare for the past
      const fresh = reached.filter(c => !seen.includes(c));
      if (!fresh.length) return;
      A.S.set('tc.ppseen.' + A.curId, reached);
      const el = document.createElement('div');
      el.className = 'bigstamp';
      el.setAttribute('role', 'status');
      el.innerHTML = `<div class="bs"><small>${A.esc(A.dm(A.today()))}</small><b>${A.esc(A.capsText(fresh[fresh.length - 1]).toUpperCase())}</b><span>${tr('Νέα σφραγίδα')}</span></div>`;
      el.onclick = () => {
        el.remove();
        location.hash = '#passport';
      };
      document.body.appendChild(el);
      setTimeout(() => {
        el.classList.add('out');
        setTimeout(() => el.remove(), 400);
      }, 3200);
      if (document.hidden)
        window.TCClock.plug('LocalNotifications')
          ?.schedule({
            notifications: [
              {
                id: 8800,
                title: `${tr('Νέα σφραγίδα')}: ${fresh[fresh.length - 1]}`,
                body: tr('Άνοιξε το διαβατήριο του ταξιδιού.'),
                channelId: 'trip',
                smallIcon: 'ic_stat_trip',
                schedule: {at: new Date(TCClock.real() + 500)}
              }
            ]
          })
          .catch(() => {});
    }
    // ---------- search
    function index() {
      const T = A.T,
        out = [],
        add = (kind, text, sub, go) => {
          const t = plain(text);
          if (t) out.push({kind, t, sub: plain(sub), go, f: fold(t + ' ' + plain(sub))});
        };
      T.days.forEach((d, i) => {
        add(
          tr('Μέρα'),
          `${tr('Μέρα')} ${i + 1} · ${plain(d.title || d.route)}`,
          `${A.wd(d.date)} ${A.dm(d.date)} · ${plain(d.country)} ${plain(d.how)}`,
          {day: i + 1}
        );
        const e = out[out.length - 1];
        if (e?.go.day === i + 1) {
          e.leg = {n: i + 1, date: d.date, a: plain(d.title || d.route) || `${tr('Μέρα')} ${i + 1}`};
          e.sub = `${plain(d.country)} ${plain(d.how)}`.trim(); // (the date is on the left)
        }
        d.rows.forEach(r =>
          add(tr('Πρόγραμμα'), `${A.short(r.t)} ${plain(r.what)}`, `${tr('Μέρα')} ${i + 1} · ${plain(r.how)}`, {
            day: i + 1
          })
        );
        (d.sections || []).forEach(s =>
          add(
            tr('Πρόγραμμα'),
            plain(s.h) || plain(s.items[0]),
            `${tr('Μέρα')} ${i + 1} · ${s.items.map(plain).join(' · ')}`,
            {day: i + 1}
          )
        );
      });
      T.stays.forEach(s =>
        add(tr('Κατάλυμα'), s.name, [s.city, s.addr, s.phone, s.code, plain(s.checkin)].filter(Boolean).join(' · '), {
          hash: '#today',
          day: T.days.findIndex(d => T.stays[d.stay] === s) + 1 || null
        })
      );
      T.tickets.forEach(x =>
        add(tr('Εισιτήριο'), x.title, [x.when, x.code, x.note].filter(Boolean).join(' · '), {hash: '#moves'})
      );
      if (T.pass)
        add(tr('Πάσο'), T.pass.name, [T.pass.ref, T.pass.valid].filter(Boolean).join(' · '), {hash: '#moves'});
      A.S.get('tc.docs.' + A.curId, []).forEach(x =>
        add(tr('Έγγραφο'), x.title || x.name, x.date ? A.dm(x.date) : '', {doc: x.id})
      );
      A.exp.forEach(e =>
        add(tr('Έξοδο'), `${A.money(e.amt)} · ${e.memo || ''}`, `${A.dm(e.date)}${e.by ? ' · ' + e.by : ''}`, {
          hash: '#money'
        })
      );
      Object.entries(A.S.get('tc.jr.' + A.curId, {})).forEach(([d, e]) => {
        if (e.text) add(tr('Το ημερολόγιό μου'), e.text.slice(0, 120), A.dm(d), {hash: '#journal'});
      });
      T.lists.forEach(l =>
        l.groups.forEach(g =>
          g.items.forEach(it =>
            add(tr('Λίστα'), typeof it === 'string' ? it : it.t, `${l.name}${g.h ? ' · ' + g.h : ''}`, {hash: '#lists'})
          )
        )
      );
      return out;
    }
    function results() {
      const words = fold(q).split(/\s+/).filter(Boolean);
      if (!words.length) return [];
      return index()
        .filter(x => words.every(w => x.f.includes(w)))
        .slice(0, 60);
    }
    function mark(s) {
      let h = A.esc(s);
      fold(q)
        .split(/\s+/)
        .filter(w => w.length > 1)
        .forEach(w => {
          const f = fold(s),
            i = f.indexOf(w);
          if (i >= 0) {
            const raw = s.slice(i, i + w.length);
            h = h.replace(A.esc(raw), `<mark>${A.esc(raw)}</mark>`);
          }
        });
      return h;
    }
    // «10:59 Milano → Verona, arrival 11:28» as a line of the timetable
    const found = (s, leg) => {
      if (leg) return A.leg({...leg, f: mark});
      const m = /^(~?\d{1,2}:\d{2}(?:[–-]\d{1,2}:\d{2})?) (.+)$/.exec(s);
      return m ? A.leg({t: m[1], a: m[2], f: mark}) : `<b>${A.ar(mark(s))}</b>`;
    };
    function renderSearch(keepFocus) {
      const el = A.$('#searchbody');
      if (!el || !A.T) return;
      const R = results(),
        tools = window.TCHub?.find(q) || [];
      const list = !q.trim()
        ? `<p class="muted pad">${tr('Γράψε π.χ. «κωδικός», ένα όνομα πόλης, ξενοδοχείου ή τρένου.')}</p><div class="chips pad sqc">${[...new Set(A.T.days.flatMap(d => plain(d.title || d.route).split(/ → | \+ |: /)))].slice(0, 12).map(c => `<button type="button" data-sq="${A.esc(c)}">${A.esc(c)}</button>`).join('')}</div>`
        : R.length || tools.length
          ? `${tools.length ? `<h3 class="cap">${tr('Εργαλεία και ρυθμίσεις')}</h3><div class="tls">${tools.join('')}</div>` : ''}${R.length ? `${tools.length ? `<h3 class="cap">${tr('Στο ταξίδι')}</h3>` : ''}<ul class="srch">${R.map((x, i) => `<li style="--i:${Math.min(i, 12)}"><button type="button" data-sgo="${A.esc(JSON.stringify(x.go))}"><small>${A.esc(x.kind)}</small>${found(x.t, x.leg)}${x.sub ? `<span>${mark(x.sub.slice(0, 160))}</span>` : ''}</button></li>`).join('')}</ul>` : ''}`
          : `<p class="pad">${tr('Δεν βρέθηκε τίποτα.')}</p>`;
      if (!A.$('#sq'))
        el.innerHTML = `<div class="pad"><input type="search" id="sq" placeholder="${tr('Ψάξε οτιδήποτε…')}" autocomplete="off" value="${A.esc(q)}"></div><div id="sres"></div>`;
      A.$('#sres').innerHTML = list;
      if (keepFocus) {
        const i = A.$('#sq');
        i.focus();
      }
    }
    // ---------- tour
    const TOUR = () => [
      [
        'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
        tr('Σήμερα'),
        tr('Ό,τι χρειάζεσαι τώρα: το τρένο σου, το πρόγραμμα, πού κοιμάσαι. Σύρε την κεφαλίδα της μέρας για άλλη μέρα.')
      ],
      [
        'M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4',
        tr('Μετακινήσεις'),
        tr('Όλα τα τρένα, λεωφορεία και πτήσεις σου με τη σειρά. Πάτα μια μέρα για ώρες, πάσο και εισιτήρια.')
      ],
      [
        'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
        tr('Χάρτης'),
        tr('Η διαδρομή σου. Διάλεξε μέρα και πάτα μια γραμμή για να δεις από πού πού πας.')
      ],
      [
        'M17 6a7 7 0 100 12M4 10h9M4 14h8',
        tr('Έξοδα'),
        tr('Γράψε ποσό και πάτα «Πρόσθεσε έξοδο». Βλέπεις πόσα ξόδεψες σήμερα και πόσα σου μένουν.')
      ],
      [
        'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
        tr('Εργαλεία'),
        tr(
          'Όλα τα εργαλεία σε μία καρτέλα, κάτω δεξιά: στο τρένο, στην πόλη, εισιτήρια, παρέα, αναμνήσεις. Το καθένα λέει τι κάνει.'
        )
      ],
      ['M12 3l9 16H3zM12 10v4M12 17v.5', 'SOS', tr('Πάντα πάνω δεξιά: 112, πρεσβείες, χαμένη ταυτότητα ή κινητό.')],
      [
        'M12 3v11M7 10l5 5 5-5M4 17v4h16v-4',
        tr('Χωρίς internet'),
        tr(
          'Κατέβασε τον χάρτη, τις στάσεις και τα μέρη γύρω από τα καταλύματα όσο έχεις Wi-Fi. Μετά όλα δουλεύουν χωρίς σήμα.'
        )
      ]
    ];
    function tour(start = 0) {
      tourI = start;
      tourW?.close('');
      const me = (tourW = window.TCWin.open({kind: 'info', title: tr('Περιήγηση της εφαρμογής'), cls: 'tour'}));
      me.stay = true; // (the first screen may still be changing under it)
      tourEl = me.el;
      me.onclose = () => {
        if (tourW === me) tourEl = tourW = null;
        A.S.set('tc.tour29', true);
      };
      const draw = () => {
        const T = TOUR(),
          [p, h, b] = T[tourI];
        tourEl.querySelector('.phead b').textContent = `${tourI + 1} / ${T.length}`;
        tourEl.querySelector('.wbody').innerHTML = `<div class="tbox"><div class="tslide"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}" pathLength="1"/></svg><h2>${A.esc(h)}</h2><p>${A.esc(b)}</p></div>
        <div class="tdots">${T.map((_, i) => `<i class="${i === tourI ? 'on' : ''}"></i>`).join('')}</div>
        <div class="btns"><button class="btn pri" type="button" data-tour="next">${tourI < T.length - 1 ? tr('Επόμενο') : tr('Ξεκίνα')}</button>${tourI ? `<button class="btn" type="button" data-tour="back">${tr('Πίσω')}</button>` : ''}<button class="btn" type="button" data-tour="skip">${tr('Παράλειψη')}</button></div></div>`;
      };
      draw();
      // to the next or the previous one, with a button or by sliding
      const turn = n => {
        const to = tourI + n;
        if (to < 0 || to >= TOUR().length) return;
        tourI = to;
        draw();
        A.reduced?.() ||
          tourEl.querySelector('.tslide')?.animate?.(
            [
              {opacity: 0, transform: `translateX(${n * 60}px)`},
              {opacity: 1, transform: 'none'}
            ],
            {duration: 240, easing: 'cubic-bezier(.2,.75,.25,1)'}
          );
      };
      let x0 = null,
        y0 = 0;
      const slideEl = () => tourEl?.querySelector('.tslide');
      tourEl.addEventListener(
        'touchstart',
        e => {
          x0 = e.touches.length === 1 ? e.touches[0].clientX : null;
          y0 = e.touches[0].clientY;
        },
        {passive: true}
      );
      tourEl.addEventListener(
        'touchmove',
        e => {
          const s = slideEl();
          if (x0 == null || !s) return;
          const dx = e.touches[0].clientX - x0,
            end = (dx > 0 && !tourI) || (dx < 0 && tourI === TOUR().length - 1);
          s.style.transform = `translateX(${end ? dx / 4 : dx}px)`;
        },
        {passive: true}
      );
      const drop = e => {
        const s = slideEl(),
          t = e.changedTouches[0];
        if (x0 == null || !s) return;
        const dx = t.clientX - x0,
          far = Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(t.clientY - y0) && e.type === 'touchend';
        x0 = null;
        s.style.transform = '';
        if (far) turn(dx < 0 ? 1 : -1);
      };
      tourEl.addEventListener('touchend', drop);
      tourEl.addEventListener('touchcancel', drop);
      tourEl.addEventListener('click', e => {
        const b = e.target.closest('[data-tour]');
        if (!b) return;
        if (b.dataset.tour === 'back') return turn(-1);
        if (b.dataset.tour === 'next' && tourI < TOUR().length - 1) return turn(1);
        me.close('');
      });
    }
    // ---------- the live notification (next train, countdown) and expenses typed into it or the widget
    const NAT = () => (window.Capacitor?.isNativePlatform?.() ? window.TCClock.plug('TCNative') : null);
    const CATK = [
      [
        /καφ|coffee|café|cafe|φαγ|food|πίτσ|pizza|burger|σουβλ|ψωμ|bakery|super|μάρκετ|lunch|dinner|breakfast|μεσημ|βραδιν|πρωιν|νερ|water|μπύρ|beer/i,
        'food'
      ],
      [/εισιτ|ticket|μετρό|metro|bus|λεωφ|tram|ταξί|taxi|uber|τρέν|train|κράτησ|reserv/i, 'move'],
      [/hostel|ξενοδ|hotel|airbnb|κατάλυμ|δωμάτ|room/i, 'stay']
    ];
    // the trip that the live notification is of, or was of when this was typed
    function tripAt(ts) {
      const d = A.ymd(new Date(ts)),
        L = window.TCTurn.real();
      return (L.find(x => x.a <= d && d <= x.b) || L[0])?.id || A.curId;
    }
    /* What was typed into the notification waits in the phone until it is an expense here: only then the phone is told that it is done ({done: [ts]}).
       An amount that does not come out of the words is asked, a currency without a rate waits for the internet; neither is lost. tc.quickdone =
       what became an expense already (the app may close between the two steps) */
    let pulling = false;
    const later = new Set(); // asked and left for another time: not again until the app opens anew
    async function pullQuick() {
      const N = NAT();
      if (!N?.quick || !A.T || pulling) return;
      pulling = true;
      try {
        let L = [];
        try {
          L = JSON.parse((await N.quick({keep: true})).list || '[]');
        } catch (e) {}
        const was = A.S.get('tc.quickdone', []),
          seen = L.filter(q => was.includes(q.ts)),
          done = [],
          wait = [];
        for (const q of L.filter(q => !was.includes(q.ts) && !later.has(q.ts))) {
          const r = await one(q).catch(e => (window.TCLog?.log('quick', e.message || String(e)), null));
          if (r?.id) done.push(r);
          else {
            later.add(q.ts);
            if (r?.wait) wait.push(r.wait);
          }
        }
        const out = [...seen.map(q => q.ts), ...L.filter(q => A.S.get('tc.quickdone', []).includes(q.ts)).map(q => q.ts)];
        if (out.length) await N.quick({done: [...new Set(out)]});
        if (wait.length) A.toast(`${tr('Περιμένει ισοτιμία, θα μπει όταν έχεις internet')}: ${wait.join(' · ').slice(0, 80)}`);
        else if (done.length)
          A.toast(done.length === 1 ? `${tr('Μπήκε')}: ${done[0].say}` : `${tr('Μπήκαν')}: ${done.map(x => x.say).join(' + ')}`.slice(0, 120), {
            label: tr('Δες'),
            run: () => A.switchTo(done[0].trip) && (location.hash = '#money')
          });
      } finally {
        pulling = false;
      }
    }
    // one of them → {id, trip, say} | {wait} | null (left for later)
    async function one(q) {
      const id = tripAt(q.ts),
        T = id === A.curId ? A.T : A.S.get('tc.trip.' + id, null);
      if (!T) return null;
      const M = window.TCMoney,
        r = M.spoken(q.text, T.currency);
      let amt = r.amt,
        cur = r.cur;
      const known = () => A.S.set('tc.quickdone', [...A.S.get('tc.quickdone', []), q.ts].slice(-60));
      if (!r.sure || !(amt > 0) || amt >= A.MAXAMT) {
        const c = cur || T.currency,
          // («45 kr» in a trip in euros: whose kroner?)
          L = r.all
            .filter(x => x > 0 && x < A.MAXAMT)
            .slice(-4)
            .flatMap(x => (cur === '' ? ['SEK', 'NOK', 'DKK'] : [c]).map(k => [x, k])),
          v = await A.choose(tr('Πόσο ήταν;'), `«${q.text}»`, [
            ...L.map(([x, k]) => [`=${x}|${k}`, M.fmt(x, k)]),
            ['other', tr('Άλλο ποσό')],
            ['drop', tr('Μην το γράψεις')]
          ], tr('Έξοδο από την ειδοποίηση'));
        if (v === 'drop') return known(), null;
        if (!v) return null;
        if (v === 'other') {
          const x = M.spoken(await A.askText(tr('Πόσο ήταν;'), 'text', {text: `«${q.text}»`, label: tr('Ποσό'), attr: 'inputmode="decimal"'}), c);
          if (!(x.amt > 0) || x.amt >= A.MAXAMT) return null;
          amt = x.amt;
          if (x.cur !== T.currency) cur = x.cur;
        } else [amt, cur] = [+v.slice(1).split('|')[0], v.split('|')[1]];
        cur = cur || T.currency;
      }
      const e = {id: 'q' + q.ts.toString(36), amt, cat: '', memo: r.memo, date: '', ts: q.ts};
      if (cur !== T.currency) {
        const x = await M.ready(cur, T.currency);
        if (!x) return {wait: q.text};
        e.orig = {amt, cur, rate: x.rate, on: x.on};
        e.amt = Math.max(0.01, Math.round(amt * x.rate * 100) / 100);
      }
      const C = T.budget?.cats || [],
        cat = CATK.find(([re]) => re.test(r.memo))?.[1],
        d = A.ymd(new Date(q.ts)),
        me = A.S.get('tc.me.' + id, '');
      e.cat = C.some(c => c.id === cat) ? cat : C[0]?.id || cat || 'food';
      e.date = T.days.some(x => x.date === d) ? d : d < T.days[0].date ? T.days[0].date : T.days.at(-1).date;
      if (T.people?.length >= 2 && T.people.includes(me)) e.by = me;
      if (A.expOf(id).some(x => x.id === e.id)) return known(), {id: e.id, trip: id, say: M.fmt(e.amt, T.currency)};
      const ok = A.atomic(() => {
        if (id === A.curId) A.exp = [...A.exp, e];
        else A.S.set('tc.exp.' + id, [...A.expOf(id), e]);
        known();
      });
      if (!ok || !A.expOf(id).some(x => x.id === e.id)) return null; // (no room, and it was said: it stays in the phone)
      A.renderMoney?.();
      return {id: e.id, trip: id, say: `${M.fmt(e.amt, T.currency)}${e.memo ? ' · ' + e.memo : ''}`};
    }
    async function live() {
      const N = NAT();
      if (!N?.ongoing) return;
      const c = A.S.get('tc.notif', {}),
        id = window.TCTurn.main();
      if (!c.on || c.live === false || !id) {
        N.cancelOngoing?.().catch(() => {});
        return;
      }
      A.as(id, () => liveOf(N));
    }
    function liveOf(N) {
      const Nx = window.TCX.find(x => x._test?.ends)?._test,
        n = Nx?.next(),
        x = n?.x,
        soon = x && x.w - TCClock.now() < 4 * 3600e3; // (22:40, and the train is at 00:30)
      if (!x || (![x.d.date, TCTime.dateOf(x.di, x.ri)].includes(A.today()) && !soon) || x.w - TCClock.now() > 14 * 3600e3) {
        N.cancelOngoing().catch(() => {});
        return;
      }
      const e = Nx.ends(x),
        st = A.S.get('tc.stops.' + A.curId, {})[x.d.date + '|' + x.ri],
        pf = st?.stops?.[0]?.track;
      N.ongoing({
        title: `${A.short(x.r.t)} · ${e.from || ''}${e.to ? ' → ' + e.to : ''}`,
        text: [plain(x.r.what).slice(0, 60), pf ? `${tr('αποβάθρα')} ${pf}` : ''].filter(Boolean).join(' · '),
        when: x.w,
        action: '+ ' + (A.CUR === 'EUR' ? '€' : A.CUR),
        hint: tr('π.χ. 4,50 καφές')
      }).catch(() => {});
    }
    return {
      init(api) {
        A = api;
        setTimeout(() => {
          pullQuick();
          live();
        }, 1500);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) {
            pullQuick();
            live();
          }
        });
        setInterval(live, 10 * 60e3);
        const m = document.getElementById('main');
        m?.addEventListener('touchstart', onStart, {passive: true});
        m?.addEventListener('touchend', onEnd, {passive: true});
        document.addEventListener('input', e => {
          if (e.target.id === 'sq') {
            q = e.target.value;
            renderSearch();
          }
        });
        document.addEventListener('keydown', e => {
          if (e.key === 'Enter' && e.target.dataset?.fold) toggleSec(e.target);
        });
        document.addEventListener('click', e => {
          const h = e.target.closest?.('#today h3[data-fold]');
          if (h && !e.target.closest('a,button')) toggleSec(h);
        });
      },
      todayAfter() {
        foldToday();
        setTimeout(stampCheck, 400);
      },
      route(v) {
      },
      renew: () => live(),
      views: {
        search() {
          renderSearch(true);
        }
      },
      click(t, ds) {
        if (ds.sq) {
          q = ds.sq;
          A.$('#sq').value = q;
          renderSearch();
          return true;
        }
        if (ds.act === 'pastshow') {
          A.$('#today .rows')?.classList.toggle('showpast');
          t.querySelector('i').textContent = A.$('#today .rows.showpast') ? tr('κρύψε') : tr('δείξε');
          return true;
        }
        if (ds.sgo) {
          const g = JSON.parse(ds.sgo);
          if (g.doc) {
            TCFiles.view(g.doc, '');
            return true;
          }
          if (g.day) {
            location.hash = '#today';
            setTimeout(() => A.$(`#strip [data-d="${g.day}"]`)?.click(), 30);
            return true;
          }
          if (g.hash) location.hash = g.hash;
          return true;
        }
        if (ds.act === 'tour') {
          tour(0);
          return true;
        }
        return false;
      },
      _test: {
        index,
        results,
        set: v => {
          q = v;
        },
        tour,
        stampCheck,
        step
      }
    };
  })()
);

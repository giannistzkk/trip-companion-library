/* Dromolo — the rehearsal: a day of the trip lived at home, on a copy (see f-clock.js).
   #rehearse: which day and hour. While it runs, a striped bar under the header: the pretended time, pause, speed, next event,
   «what if» (late train, missed, cancelled, no internet), «I found a mistake» and the end. Notes are kept with the real trip. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s,
      C = window.TCClock,
      SPEEDS = [1, 60, 300];
    let A,
      ev = [],
      shown = '',
      last = 0,
      tock = 0,
      seen = '',
      day = null,
      note = null;
    const mod = k => window.TCX.find(x => x._test && k in x._test)?._test;
    const plain = s => A.plain(s);
    const NK = () => 'tc.rehnotes.' + A.curId;
    // the notes stay with the real trip: they are written past the copy
    const notes = () => {
      try {
        return JSON.parse(C.raw.get(NK())) || [];
      } catch (e) {
        return [];
      }
    };
    const setNotes = L => (L.length ? C.raw.set(NK(), JSON.stringify(L)) : C.raw.del(NK()));

    // what will happen from now on: the phone's notifications and the rows of the plan
    function events() {
      const T = window.TCTime,
        L = (window.TCAlerts?.plan() || []).map(n => ({w: +n.at, n: {title: n.title, body: n.body}, k: 'n' + n.id}));
      A.T.days.forEach((d, di) => {
        if (Math.abs(A.dayDiff(d.date, A.today())) > 2) return;
        d.rows.forEach((r, ri) => {
          const w = T.when(di, ri);
          if (w) L.push({w: +w, r, di, ri, k: `r${di}.${ri}`});
        });
      });
      return L.filter(x => x.w > C.now()).sort((a, b) => a.w - b.w);
    }
    async function fire(n) {
      note = {...n, t: C.now()};
      paint();
      // the real notification of the phone, marked, with an id of its own
      try {
        const P = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins.LocalNotifications;
        if (P && (await P.checkPermissions()).display === 'granted')
          await P.schedule({
            notifications: [
              {
                id: 990000000 + (Math.floor(C.real() / 1000) % 1000000),
                title: `[${tr('Πρόβα')}] ${n.title}`,
                body: n.body || '',
                channelId: 'trip',
                smallIcon: 'ic_stat_trip',
                schedule: {at: new Date(C.real() + 300)}
              }
            ]
          });
      } catch (e) {}
    }
    const clock = () => {
      const d = C.date();
      return `${A.wd(A.ymd(d))} ${A.dm(A.ymd(d))} · ${A.pad(d.getHours())}:${A.pad(d.getMinutes())}`;
    };
    function bar() {
      let b = A.$('#rehbar');
      if (!b) {
        b = document.createElement('div');
        b.id = 'rehbar';
        document.getElementById('netbar').before(b);
        document.body.classList.add('reh');
      }
      return b;
    }
    function paint() {
      if (!C.on) return;
      const s = C.state,
        b = bar(),
        k = [s.paused, s.speed, s.offline, note?.t].join();
      if (shown !== k) {
        shown = k;
        document.body.classList.toggle('rehfast', s.speed > 1); // no movement on every change of a number
        b.innerHTML = `<div class="rhl"><b>${tr('ΠΡΟΒΑ')} · <span id="rehclk"></span></b><button type="button" data-reh="end">${tr('Τέλος')}</button></div>
        <div class="rhb"><button type="button" data-reh="pause">${s.paused ? tr('Συνέχεια') : tr('Παύση')}</button><button type="button" data-reh="speed" aria-label="${tr('Ταχύτητα')}">${s.speed}×</button><button type="button" data-reh="next">${tr('Επόμενο γεγονός')}</button><button type="button" data-reh="what">${tr('Τι γίνεται αν…')}</button><button type="button" data-reh="note">${tr('Βρήκα λάθος')}</button></div>
        ${note ? `<div class="rhn"><b>[${tr('Πρόβα')}] ${A.esc(note.title)}</b>${note.body ? `<span>${A.esc(note.body)}</span>` : ''}${note.href ? `<a href="${note.href}">${tr('Δες τι αλλάζει')} ›</a>` : ''}</div>` : ''}`;
      }
      const c = A.$('#rehclk');
      if (c) c.textContent = clock();
    }
    // the screen follows the pretended time
    function refresh(force) {
      const d = A.today();
      if (d !== day) {
        const i = A.T.days.findIndex(x => x.date === d);
        if (i >= 0) {
          A.sel = i + 1;
          const z = window.TCTime.tzOf(i);
          if (z && z !== C.state.tz) C.set({tz: z});
          ev = events();
        }
        day = d;
        A.renderAll();
        return;
      }
      // an hour of the plan has passed, or the hour of the day changed: drawn again. In between only the countdowns move,
      // or the whole screen would blink every second
      const live = ['next', 'onboard'].includes(A.view),
        s = [A.view, new Date(C.now()).getUTCHours(), ev.length].join();
      if (!force && s === seen && !(A.view === 'onboard' && C.real() - last > 5000)) {
        if (C.real() - tock > 900) {
          tock = C.real();
          window.TCX.forEach(x => x.tick?.());
        }
        return;
      }
      if (!force && !live && A.view !== 'today') return;
      seen = s;
      last = tock = C.real();
      if (A.view === 'today') A.renderToday();
      else window.TCX.forEach(x => ['next', 'onboard'].includes(A.view) && x.views?.[A.view]?.());
    }
    function tick() {
      if (!C.on || !A.T || document.hidden) return;
      const t = C.now();
      while (ev.length && ev[0].w <= t) {
        const e = ev.shift();
        if (e.n) fire(e.n);
      }
      paint();
      refresh();
    }
    function next() {
      const t = C.now(),
        e = ev.find(x => x.w > t);
      if (!e) {
        A.toast(tr('Δεν υπάρχει άλλο γεγονός. Τέλος της πρόβας;'));
        return;
      }
      C.set({sim: e.w + 1000});
      if (e.r) note = {title: `${A.short(e.r.t)} ${plain(e.r.what).slice(0, 90)}`, body: '', t: e.w};
      tick();
      refresh(true);
    }
    // the next train, to try what the app says when it goes wrong
    function train() {
      const L = mod('ends')?.list() || [];
      return L.find(x => x.w > C.now() - 10 * 6e4);
    }
    async function what() {
      const x = train(),
        k = x && x.d.date + '|' + x.ri;
      const v = await A.choose(
        tr('Τι γίνεται αν…'),
        x ? `${tr('Επόμενο')}: ${A.short(x.r.t)} ${plain(x.r.what).slice(0, 60)}` : '',
        [
          ...(x
            ? [
                // (only what the app will really say on the trip)
                ...(window.TCServer.shut() ? [] : [['late', tr('Το τρένο αργεί 20′')]]),
                ['miss', tr('Έχασα το τρένο')],
                ...(window.TCServer.shut() ? [] : [['gone', tr('Ακυρώθηκε')]])
              ]
            : []),
          ['net', C.state.offline ? tr('Ξανά με internet') : tr('Χωρίς internet')]
        ]
      );
      if (v === 'net') {
        const off = !C.state.offline;
        C.set({offline: off});
        dispatchEvent(new Event(off ? 'offline' : 'online'));
        paint();
        return;
      }
      if (!v) return;
      if (v === 'miss') {
        if (C.now() < x.w) C.set({sim: x.w + 2 * 6e4});
        window.TCPlanB?.open(k, 0);
        location.hash = '#planb';
        return;
      }
      // as if the railway had said so: shortly before the departure
      if (x.w - C.now() > 45 * 6e4) C.set({sim: x.w - 45 * 6e4});
      const late = v === 'late' ? 20 : 0;
      A.S.set('tc.delay.' + A.curId, {[k]: {found: true, live: true, cancelled: v === 'gone', late, ts: C.now()}});
      window.TCPlanB?.open(k, late);
      ev = events();
      fire({
        title: v === 'gone' ? tr('Το τρένο σου ακυρώθηκε') : `${tr('Το τρένο σου αργεί')} 20′`,
        body: `${A.short(x.r.t)} ${plain(x.r.what).slice(0, 80)}`,
        href: '#planb'
      });
      location.hash = '#today';
      refresh(true);
    }
    async function mistake() {
      const was = C.state.paused,
        v = A.view,
        at = {date: A.today(), t: clock().split(' · ')[1], view: v, sel: A.sel};
      C.set({paused: true});
      const text = await A.askText(tr('Τι λάθος βρήκες;'));
      C.set({paused: was});
      if (!text) return;
      setNotes([...notes(), {id: A.uid(), text, ...at}]);
      A.done(tr('Κρατήθηκε. Θα το βρεις στο τέλος της πρόβας.'));
    }
    const NAME = v => {
      const h = document.querySelector(`#v-${v} h2`),
        t = document.querySelector(`#tabs a[href="#${v}"]`);
      return (h || t)?.textContent.trim() || v;
    };
    function render() {
      const el = A.$('#rehbody');
      if (!el || !A.T) return;
      const L = notes(),
        i0 = Math.max(0, A.sel - 1);
      el.innerHTML = `${
        C.on
          ? `<div class="pad"><p>${tr('Η πρόβα τρέχει. Έξοδα, τικ και αλλαγές μένουν στο αντίγραφο και σβήνονται στο τέλος.')}</p></div>`
          : `<div class="pad"><label class="fl"><span>${tr('Μέρα')}</span><select id="rehday">${A.T.days.map((d, i) => `<option value="${i}" ${i === i0 ? 'selected' : ''} ${A.opt({n: i + 1, date: d.date, a: plain(d.title || d.route)})}>${i + 1} · ${A.wd(d.date)} ${A.dm(d.date)} · ${A.esc(plain(d.title || d.route))}</option>`).join('')}</select></label>
        <label class="fl"><span>${tr('Ώρα έναρξης')}</span><input type="time" id="rehtime" value="${startOf(i0)}"></label>
        <div class="btns"><button type="button" class="btn pri wide" data-reh="start">${tr('Ξεκίνα την πρόβα')}</button></div>
        <p class="muted">${tr('Δουλεύει σε αντίγραφο: το αληθινό ταξίδι και οι ειδοποιήσεις του δεν αλλάζουν.')}${TCHelp.q(tr('Με το «Επόμενο γεγονός» περνάς όλη τη μέρα σε δύο λεπτά.'))}</p></div>`
      }
      ${
        L.length
          ? `<div class="sec"><h3>${tr('Λάθη που βρήκες')} (${L.length})</h3><ul class="fnd">${L.map(n => {
              const i = A.T.days.findIndex(d => d.date === n.date);
              return `<li><small>${A.wd(n.date)} ${A.dm(n.date)} · ${A.esc(n.t)} · ${A.esc(NAME(n.view))}</small><p>${A.esc(n.text)}</p><div class="btns">${i >= 0 ? `<a class="btn small" href="#today" data-go="${i + 1}">${tr('Πήγαινέ με εκεί')}</a>` : ''}<button type="button" class="btn small" data-rehdel="${A.esc(n.id)}">${tr('Διορθώθηκε')}</button></div></li>`;
            }).join('')}</ul></div>`
          : ''
      }`;
    }
    const startOf = i => {
      const d = A.T.days[i],
        m = A.mins(d.wake) ?? A.mins(d.rows.find(r => A.mins(r.t) != null)?.t) ?? 480;
      const x = Math.max(0, m - 5);
      return `${A.pad(Math.floor(x / 60))}:${A.pad(x % 60)}`;
    };
    function begin(i, hm) {
      A.flush?.();
      const T = window.TCTime,
        z = T.tzOf(i) || '';
      C.start({trip: A.curId, tz: z, sim: +T.at(A.T.days[i].date, A.mins(hm) ?? 480, z), day: i});
    }
    return {
      init(api) {
        A = api;
        if (!C.on) return;
        // all the reminders are heard in a rehearsal (in the copy only)
        const c = A.S.get('tc.notif', {});
        if (!c.on) A.S.set('tc.notif', {...c, on: true});
        setTimeout(async () => {
          if (!A.T) return C.end();
          day = A.today();
          const i = A.T.days.findIndex(d => d.date === day);
          if (i >= 0) A.sel = i + 1;
          ev = events();
          if (!C.cut && location.hash !== '#today') location.hash = '#today';
          A.renderAll();
          paint();
          setInterval(tick, 500);
          if (C.cut) {
            C.set({paused: true});
            const v = await A.choose(tr('Η πρόβα έμεινε στη μέση'), clock(), [
              ['go', tr('Συνέχεια')],
              ['end', tr('Τέλος')]
            ]);
            if (v === 'end') C.end();
            else {
              C.set({paused: false});
              paint();
            }
          }
        }, 0);
        document.addEventListener('change', e => {
          if (e.target.id === 'rehday') {
            const t = A.$('#rehtime');
            if (t) t.value = startOf(+e.target.value);
          }
        });
      },
      views: {rehearse: render},
      click(t, ds) {
        if (ds.rehdel) {
          setNotes(notes().filter(n => n.id !== ds.rehdel));
          render();
          return true;
        }
        const f = {
          start: () => begin(+A.$('#rehday').value, A.$('#rehtime').value),
          pause() {
            C.set({paused: !C.state.paused});
            paint();
          },
          speed() {
            C.set({speed: SPEEDS[(SPEEDS.indexOf(C.state.speed) + 1) % SPEEDS.length]});
            paint();
          },
          next,
          what,
          note: mistake,
          end() {
            if (notes().length) location.hash = '#rehearse';
            C.end();
          }
        }[ds.reh];
        if (!f) return false;
        f();
        return true;
      },
      removed(id) {
        C.raw.del('tc.rehnotes.' + id);
      },
      _test: {events, tick, nextEvent: next, notes, begin, ev: () => ev}
    };
  })()
);

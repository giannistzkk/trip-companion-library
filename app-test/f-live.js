/* Trip Companion — «live» day: with the user's OK (switch on Today, tc.live), the phone's GPS is read while the app is
   open, and the day reacts to where you are: at the station of your next train it shows the train, the time, the
   platform and the countdown; near tonight's place it opens the check-in card (address, code, check-in, phone).
   One local notification per arrival when the app is in the background. Nothing leaves the phone. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const NEAR_STATION = 400,
      NEAR_STAY = 200,
      NEAR_CITY = 15000;
    let A,
      watch = null,
      pos = null,
      last = {},
      err = '';
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const on = () => !!A.S.get('tc.live', false);
    function dist(a, b) {
      const R = 6371e3,
        r = Math.PI / 180,
        dl = (b.lat - a.lat) * r,
        dn = (b.lon - a.lon) * r;
      const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    }
    const pt = p =>
      p && typeof p === 'object' && p.lat != null && p.lon != null
        ? {lat: +p.lat, lon: +p.lon, name: p.name || ''}
        : null;
    // what to show for this position: {kind: 'station'|'stay'|'city', ...}
    function where(p = pos) {
      if (!p || !A.T) return null;
      const N = window.TCX.find(x => x._test?.ends)?._test,
        now = TCClock.now();
      // 1. at the departure station of a train leaving in the next 3 hours (or that left ≤ 10′ ago)
      if (N)
        for (const x of N.list().filter(x => x.w > now - 10 * 6e4 && x.w < now + 3 * 3600e3)) {
          const s = pt(x.r.from);
          if (!s) continue;
          const m = dist(p, s);
          if (m <= NEAR_STATION) return {kind: 'station', x, m, name: s.name || N.ends(x).from, to: N.ends(x).to};
        }
      // 2. near tonight's place (today's stay)
      const di = A.T.days.findIndex(d => d.date === A.today()),
        d = A.T.days[di];
      const s = d && d.stay != null ? A.T.stays[d.stay] : null;
      if (s && s.lat != null) {
        const m = dist(p, {lat: s.lat, lon: s.lon});
        if (m <= NEAR_STAY) return {kind: 'stay', s, d, di, m};
      }
      // 3. the nearest place of the trip, when in town
      let best = null;
      A.T.stays.forEach(x => {
        if (x.lat == null) return;
        const m = dist(p, {lat: x.lat, lon: x.lon});
        if (m < NEAR_CITY && (!best || m < best.m)) best = {kind: 'city', name: x.city || x.name, m};
      });
      return best;
    }
    const dur = ms => {
      const m = Math.round(ms / 6e4);
      if (m < 1) return tr('τώρα');
      if (m < 60) return `${tr('σε')} ${m}′`;
      return `${tr('σε')} ${Math.floor(m / 60)}${tr('ω')} ${String(m % 60).padStart(2, '0')}′`;
    };
    const PF = /(?:πλατφόρμα|αποβάθρα|platform|gleis|binario|voie|v[ií]a|and[eé]n|track)\s*([0-9]{1,2}[a-z]?)/i;
    function panel() {
      if (!on()) return ''; // turned on from the settings
      const w = where();
      let h = '';
      if (err) h = `<p class="err">${A.esc(err)}</p>`;
      else if (!pos) h = `<p class="muted">${tr('Ψάχνω τη θέση σου…')}</p>`;
      else if (!w) h = `<p class="muted">${tr('Δεν είσαι κοντά σε σταθμό ή κατάλυμα του ταξιδιού.')}</p>`;
      else if (w.kind === 'station') {
        const pf = PF.exec(plain(w.x.r.what) + ' ' + plain(w.x.r.how));
        h = `<p class="lv"><b>${tr('Είσαι στο')} ${A.esc(w.name)}.</b> ${tr('Το τρένο σου για')} ${A.esc(w.to || '…')} ${tr('φεύγει στις')} <b>${A.esc(A.short(w.x.r.t))}</b> · <b data-ncd="${w.x.w}">${dur(w.x.w - TCClock.real())}</b>${pf ? ` · ${tr('αποβάθρα')} <b>${A.esc(pf[1])}</b>` : ` · ${tr('η αποβάθρα θα φανεί στους πίνακες')}`}.</p>
        <div class="btns"><a class="btn small" href="#next">${tr('Λεπτομέρειες')}</a><a class="btn small" href="#planb">${tr('Έχασα το τρένο / Καθυστερεί')}</a></div>`;
      } else if (w.kind === 'stay') {
        const s = w.s;
        h = `<p class="lv"><b>${tr('Έφτασες στο κατάλυμα')}: ${A.esc(s.name)}</b></p><dl class="kv">${[
          [tr('Διεύθυνση'), A.esc(s.addr)],
          [tr('Κράτηση'), A.esc(s.code)],
          ['Check-in', A.rich(s.checkin)],
          [tr('Τηλέφωνο'), s.phone ? `<a href="tel:${A.esc(A.telOf(s.phone))}">${A.esc(s.phone)}</a>` : '']
        ]
          .filter(x => x[1])
          .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
          .join('')}</dl>`;
      } else
        h = `<p class="muted">${tr('Είσαι στην περιοχή')}: ${A.esc(w.name)} · ${(w.m / 1000).toLocaleString(I18N.loc, {maximumFractionDigits: 1})} km</p>`;
      return `<div class="live"><div class="lvh"><small>${tr('Ζωντανή μέρα')}</small><button type="button" class="lnk" data-act="liveoff">${tr("Σβήσ' το")}</button></div>${h}</div>`;
    }
    function paint() {
      const el = A.$('#livebox');
      if (el) el.innerHTML = panel();
    }
    function notify(w) {
      if (!document.hidden) return;
      const key = w.kind === 'station' ? 'st:' + w.x.d.date + w.x.ri : w.kind === 'stay' ? 'sy:' + w.d.date : '';
      if (!key || last[key]) return;
      last[key] = 1;
      const LN = window.TCClock.plug('LocalNotifications');
      if (!LN) return;
      const title =
        w.kind === 'station' ? `${tr('Είσαι στο')} ${w.name}` : `${tr('Έφτασες στο κατάλυμα')}: ${w.s.name}`;
      const body =
        w.kind === 'station'
          ? `${tr('Το τρένο σου φεύγει στις')} ${A.short(w.x.r.t)}`
          : [w.s.addr, w.s.code].filter(Boolean).join(' · ');
      LN.schedule({
        notifications: [
          {
            id: 9000 + Math.floor(Math.random() * 900),
            title,
            body,
            channelId: 'trip',
            smallIcon: 'ic_stat_trip',
            schedule: {at: new Date(TCClock.real() + 500)}
          }
        ]
      }).catch(() => {});
    }
    function start() {
      if (watch != null || !navigator.geolocation) {
        if (!navigator.geolocation) err = tr('Το κινητό δεν δίνει θέση.');
        return;
      }
      err = '';
      watch = navigator.geolocation.watchPosition(
        p => {
          pos = {lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy};
          const w = where();
          if (w && w.kind !== 'city') notify(w);
          paint();
        },
        e => {
          err =
            e.code === 1
              ? tr('Δεν δόθηκε άδεια για τη θέση. Άνοιξέ την από τις ρυθμίσεις του κινητού.')
              : tr('Δεν βρέθηκε θέση.');
          paint();
        },
        {enableHighAccuracy: true, maximumAge: 30000, timeout: 60000}
      );
    }
    function stop() {
      if (watch != null) navigator.geolocation.clearWatch(watch);
      watch = null;
      pos = null;
    }
    return {
      init(api) {
        A = api;
      },
      todayTop(d) {
        if (d.date !== A.today()) return '';
        if (on()) setTimeout(start, 0);
        return on() ? `<div id="livebox">${panel()}</div>` : '';
      },
      route(v) {
        if (v !== 'today' && !document.hidden) {
          /* keep watching only while Today is open */ if (v !== 'next' && v !== 'planb') stop();
        }
      },
      click(t, ds) {
        if (ds.act === 'liveon') {
          A.S.set('tc.live', true);
          // before the trip there is nothing to follow: only the permission is asked, the GPS stays off
          if (A.T?.days.some(d => d.date === A.today())) start();
          else navigator.geolocation?.getCurrentPosition?.(() => {}, () => {}, {maximumAge: 36e5, timeout: 2e4});
          paint();
          return true;
        }
        if (ds.act === 'liveoff') {
          A.S.set('tc.live', false);
          stop();
          paint();
          return true;
        }
        return false;
      },
      _test: {
        where,
        dist,
        set: p => {
          pos = p;
        }
      }
    };
  })()
);

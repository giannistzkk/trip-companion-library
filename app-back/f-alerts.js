/* Dromolo — on the road:
   · «Now / Next» bar on Today with a live countdown
   · local notifications (no internet, no server): before every departure, wake-up, «time to leave», rain in the forecast
   · a real alarm in the phone's Clock app for the wake-up time (native TCNative plugin)
   · data for the home-screen widget (native TCNative plugin) */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      tick = 0;
    const LN = () => window.TCClock.plug('LocalNotifications');
    const NAT = () => window.TCClock.plug('TCNative');
    const DEF = {delay: true, on: false, before: 30, wake: true, leave: true, rain: true, eve: true, live: true};
    const cfg = () => ({...DEF, ...A.S.get('tc.notif', {})});
    const setCfg = c => A.S.set('tc.notif', c);
    const TRANSPORT = ['train', 'metro', 'tram', 'bus', 'flight', 'ferry', 'car', 'cable'];
    const isMove = r => r.move || TRANSPORT.includes(r.mode);
    const plain = s => A.plain(s);

    // ---------- the day's time zone (plans are written in local time; the phone may still be at home)
    const TZ = [
      [/ισπαν|spain|espa|canar|καναρ/i, 'Europe/Madrid'],
      [/πορτογαλ|portugal/i, 'Europe/Lisbon'],
      [/γαλλ|france|μονακ|monaco/i, 'Europe/Paris'],
      [/ιταλ|ital|βατικ|vatican|σαν μαρ/i, 'Europe/Rome'],
      [/γερμαν|german|deutsch/i, 'Europe/Berlin'],
      [/αυστρ(?!αλ)|austria|österr/i, 'Europe/Vienna'],
      [/σλοβακ|slovak/i, 'Europe/Bratislava'],
      [/τσεχ|czech/i, 'Europe/Prague'],
      [/ουγγαρ|hungar/i, 'Europe/Budapest'],
      [/πολων|poland|polska/i, 'Europe/Warsaw'],
      [/ελβετ|switz|schweiz|suisse/i, 'Europe/Zurich'],
      [/βέλγ|βελγ|belgi/i, 'Europe/Brussels'],
      [/ολλανδ|netherl|holland/i, 'Europe/Amsterdam'],
      [/λουξεμβ|luxemb/i, 'Europe/Luxembourg'],
      [/δαν[ιί]|denmark/i, 'Europe/Copenhagen'],
      [/σουηδ|sweden/i, 'Europe/Stockholm'],
      [/νορβηγ|norway/i, 'Europe/Oslo'],
      [/φινλανδ|finland/i, 'Europe/Helsinki'],
      [/εσθον|estonia/i, 'Europe/Tallinn'],
      [/λετον|latvia/i, 'Europe/Riga'],
      [/λιθουαν|lithuan/i, 'Europe/Vilnius'],
      [/ιρλανδ|ireland/i, 'Europe/Dublin'],
      [/βρετ|αγγλ|σκωτ|ουαλ|ηνωμένο βασ|united kingdom|\buk\b|england|scotland|wales|britain/i, 'Europe/London'],
      [/ελλ[αά]δ|greece/i, 'Europe/Athens'],
      [/κ[υύ]προ|cyprus/i, 'Asia/Nicosia'],
      [/βουλγαρ|bulgar/i, 'Europe/Sofia'],
      [/ρουμαν|romani/i, 'Europe/Bucharest'],
      [/σερβ|serbia/i, 'Europe/Belgrade'],
      [/κροατ|croat/i, 'Europe/Zagreb'],
      [/σλοβεν|sloven/i, 'Europe/Ljubljana'],
      [/βοσν|bosni/i, 'Europe/Sarajevo'],
      [/μαυροβ|monteneg/i, 'Europe/Podgorica'],
      [/αλβαν|albani/i, 'Europe/Tirane'],
      [/μακεδον|σκόπια|macedon/i, 'Europe/Skopje'],
      [/τουρκ|turk/i, 'Europe/Istanbul'],
      [/ισλανδ|iceland/i, 'Atlantic/Reykjavik'],
      [/μάλτα|μαλτα|malta/i, 'Europe/Malta'],
      [/ιαπων|japan/i, 'Asia/Tokyo'],
      [/ταϊλανδ|ταιλανδ|thailand/i, 'Asia/Bangkok'],
      [/βιετν|vietnam/i, 'Asia/Ho_Chi_Minh'],
      [/κίνα|κινα|china/i, 'Asia/Shanghai'],
      [/κορέα|κορεα|korea/i, 'Asia/Seoul'],
      [/ινδ[ιί]α|india/i, 'Asia/Kolkata'],
      [/εμιρ|emirat|dubai|ντουμπ/i, 'Asia/Dubai'],
      [/αίγυπτ|αιγυπτ|egypt/i, 'Africa/Cairo'],
      [/μαρόκ|μαροκ|morocc/i, 'Africa/Casablanca'],
      [/ισραήλ|ισραηλ|israel/i, 'Asia/Jerusalem'],
      [/ιορδαν|jordan/i, 'Asia/Amman'],
      [/σιγκαπ|singap/i, 'Asia/Singapore'],
      [/ινδονησ|indones|μπαλι|bali/i, 'Asia/Jakarta'],
      [/μεξικ|mexic/i, 'America/Mexico_City'],
      [/αργεντιν|argentin/i, 'America/Argentina/Buenos_Aires'],
      [/περού|περου|peru/i, 'America/Lima'],
      [/χιλ[ήη]|chile/i, 'America/Santiago'],
      [/κολομβ|colomb/i, 'America/Bogota'],
      [/ν(έα|εα) ζηλανδ|new zealand/i, 'Pacific/Auckland'],
      [/ν(ότια|οτια) αφρικ|south africa/i, 'Africa/Johannesburg']
    ];
    // time zone from coordinates, offline: US/Canada by longitude bands, elsewhere the nearest of these places (many sit on the
    // borders where the clock changes: Spain/Portugal, Greece/Albania, Romania/Hungary, Poland/Ukraine/Lithuania…)
    const ZP = [
      ['Europe/Lisbon', 38.72, -9.14],
      ['Europe/Lisbon', 41.15, -8.61],
      ['Europe/Lisbon', 37.02, -7.93],
      ['Europe/Lisbon', 40.2, -8.41],
      ['Europe/Madrid', 40.42, -3.7],
      ['Europe/Madrid', 38.88, -6.97],
      ['Europe/Madrid', 42.24, -8.72],
      ['Europe/Madrid', 37.39, -5.98],
      ['Europe/Madrid', 40.96, -5.66],
      ['Europe/Madrid', 41.39, 2.17],
      ['Europe/London', 51.5, -0.12],
      ['Europe/London', 55.95, -3.19],
      ['Europe/London', 54.6, -5.93],
      ['Europe/Dublin', 53.35, -6.26],
      ['Europe/Dublin', 51.9, -8.47],
      ['Europe/Paris', 48.86, 2.35],
      ['Europe/Paris', 43.3, 5.37],
      ['Europe/Paris', 47.22, -1.55],
      ['Europe/Brussels', 50.85, 4.35],
      ['Europe/Amsterdam', 52.37, 4.9],
      ['Europe/Berlin', 52.52, 13.4],
      ['Europe/Berlin', 48.14, 11.58],
      ['Europe/Zurich', 47.37, 8.54],
      ['Europe/Vienna', 48.21, 16.37],
      ['Europe/Rome', 41.9, 12.5],
      ['Europe/Rome', 45.46, 9.19],
      ['Europe/Rome', 38.12, 13.36],
      ['Europe/Prague', 50.08, 14.44],
      ['Europe/Warsaw', 52.23, 21.01],
      ['Europe/Warsaw', 50.06, 19.94],
      ['Europe/Warsaw', 50.04, 22.0],
      ['Europe/Warsaw', 53.13, 23.16],
      ['Europe/Budapest', 47.5, 19.04],
      ['Europe/Budapest', 46.25, 20.15],
      ['Europe/Budapest', 47.53, 21.63],
      ['Europe/Bratislava', 48.15, 17.11],
      ['Europe/Bratislava', 48.72, 21.26],
      ['Europe/Ljubljana', 46.06, 14.51],
      ['Europe/Zagreb', 45.81, 15.98],
      ['Europe/Zagreb', 42.65, 18.09],
      ['Europe/Belgrade', 44.79, 20.45],
      ['Europe/Belgrade', 43.32, 21.9],
      ['Europe/Sarajevo', 43.86, 18.41],
      ['Europe/Podgorica', 42.44, 19.26],
      ['Europe/Tirane', 41.33, 19.82],
      ['Europe/Skopje', 41.99, 21.43],
      ['Europe/Skopje', 41.12, 20.8],
      ['Europe/Athens', 37.98, 23.73],
      ['Europe/Athens', 40.64, 22.94],
      ['Europe/Athens', 39.66, 20.85],
      ['Europe/Athens', 41.12, 25.4],
      ['Europe/Sofia', 42.7, 23.32],
      ['Europe/Sofia', 42.15, 24.75],
      ['Europe/Sofia', 43.2, 27.91],
      ['Europe/Bucharest', 44.43, 26.1],
      ['Europe/Bucharest', 45.75, 21.23],
      ['Europe/Bucharest', 47.05, 21.93],
      ['Europe/Bucharest', 46.77, 23.6],
      ['Europe/Chisinau', 47.01, 28.86],
      ['Europe/Istanbul', 41.01, 28.98],
      ['Europe/Istanbul', 39.93, 32.86],
      ['Europe/Istanbul', 41.68, 26.56],
      ['Europe/Copenhagen', 55.68, 12.57],
      ['Europe/Oslo', 59.91, 10.75],
      ['Europe/Stockholm', 59.33, 18.07],
      ['Europe/Stockholm', 65.58, 22.15],
      ['Europe/Helsinki', 60.17, 24.94],
      ['Europe/Helsinki', 65.01, 25.47],
      ['Europe/Tallinn', 59.44, 24.75],
      ['Europe/Riga', 56.95, 24.11],
      ['Europe/Vilnius', 54.69, 25.28],
      ['Europe/Kaliningrad', 54.71, 20.51],
      ['Europe/Kyiv', 50.45, 30.52],
      ['Europe/Kyiv', 49.84, 24.03],
      ['Europe/Kyiv', 48.62, 22.3],
      ['Europe/Minsk', 53.9, 27.56],
      ['Europe/Minsk', 52.1, 23.7],
      ['Europe/Moscow', 55.76, 37.62],
      ['Atlantic/Reykjavik', 64.15, -21.94],
      ['Europe/Malta', 35.9, 14.51],
      ['Asia/Nicosia', 35.17, 33.36],
      ['Europe/Luxembourg', 49.61, 6.13],
      ['Asia/Tokyo', 35.68, 139.69],
      ['Asia/Seoul', 37.57, 126.98],
      ['Asia/Shanghai', 39.9, 116.4],
      ['Asia/Bangkok', 13.75, 100.5],
      ['Asia/Ho_Chi_Minh', 10.82, 106.63],
      ['Asia/Singapore', 1.35, 103.82],
      ['Asia/Jakarta', -6.2, 106.85],
      ['Asia/Kolkata', 28.61, 77.21],
      ['Asia/Dubai', 25.2, 55.27],
      ['Asia/Jerusalem', 32.08, 34.78],
      ['Asia/Amman', 31.95, 35.93],
      ['Africa/Cairo', 30.04, 31.24],
      ['Africa/Casablanca', 33.57, -7.59],
      ['Australia/Sydney', -33.87, 151.21],
      ['Australia/Perth', -31.95, 115.86],
      ['Pacific/Auckland', -36.85, 174.76],
      ['America/Mexico_City', 19.43, -99.13],
      ['America/Bogota', 4.71, -74.07],
      ['America/Lima', -12.05, -77.04],
      ['America/Santiago', -33.45, -70.67],
      ['America/Argentina/Buenos_Aires', -34.6, -58.38],
      ['America/Sao_Paulo', -23.55, -46.63]
    ];
    function tzAt(lat, lon) {
      if (lat > 24 && lat < 50 && lon > -125 && lon < -66) {
        if (lat > 31 && lat < 37.1 && lon > -114.8 && lon < -109) return 'America/Phoenix';
        return lon < -114.5
          ? 'America/Los_Angeles'
          : lon < -102
            ? 'America/Denver'
            : lon < -86.5
              ? 'America/Chicago'
              : 'America/New_York';
      }
      if (lat >= 49 && lat < 72 && lon > -141 && lon < -52)
        return lon < -120
          ? 'America/Vancouver'
          : lon < -110
            ? 'America/Edmonton'
            : lon < -90
              ? 'America/Winnipeg'
              : lon < -64
                ? 'America/Toronto'
                : 'America/Halifax';
      // near a border the closest capital may be another country's (Vigo is not on Portuguese time)
      const land = lon > -10 && lon < 40 && window.TCLand?.at(+lat, +lon),
        own = {
          ES: 'Madrid',
          PT: 'Lisbon',
          FR: 'Paris',
          IT: 'Rome',
          AT: 'Vienna',
          DE: 'Berlin',
          CH: 'Zurich',
          GB: 'London',
          IE: 'Dublin',
          GR: 'Athens',
          BG: 'Sofia',
          RO: 'Bucharest',
          RS: 'Belgrade',
          HR: 'Zagreb',
          SI: 'Ljubljana',
          HU: 'Budapest',
          SK: 'Bratislava',
          CZ: 'Prague',
          PL: 'Warsaw',
          NL: 'Amsterdam',
          BE: 'Brussels',
          LU: 'Luxembourg',
          DK: 'Copenhagen',
          SE: 'Stockholm',
          NO: 'Oslo',
          FI: 'Helsinki',
          EE: 'Tallinn',
          LV: 'Riga',
          LT: 'Vilnius',
          TR: 'Istanbul',
          MK: 'Skopje',
          AL: 'Tirane',
          ME: 'Podgorica',
          BA: 'Sarajevo',
          MD: 'Chisinau',
          UA: 'Kiev'
        }[land];
      if (own) return 'Europe/' + own;
      let best = null,
        bd = 1e9;
      for (const [z, a, o] of ZP) {
        const d = (a - lat) ** 2 + ((o - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
        if (d < bd) {
          bd = d;
          best = z;
        }
      }
      return Math.sqrt(bd) * 111 < 1500 ? best : null;
    }
    // the coordinates of a day: its first place with coordinates, else tonight's stay
    function coordOf(d) {
      for (const r of d?.rows || [])
        for (const p of [r.from, r.to]) if (p && typeof p === 'object' && p.lat != null) return p;
      const s = d && d.stay != null ? A.T.stays[d.stay] : null;
      return s && s.lat != null ? s : null;
    }
    function tzOf(di) {
      const c = coordOf(A.T.days[di]);
      if (c) {
        const z = tzAt(+c.lat, +c.lon);
        if (z) return z;
      }
      for (let i = di; i >= 0; i--) {
        const c = A.T.days[i]?.country;
        if (c) {
          const m = TZ.find(([re]) => re.test(c));
          return m ? m[1] : null;
        }
      }
      return null;
    }
    // The zone of one row: where it leaves from (a landing: where it lands), else the last place before it on that day, else the first
    // one after it. A day that starts with a flight from Athens to Madrid goes on in the time of Madrid.
    const lands = row => A.arrives(plain(row?.what)),
      zp = p => (p && typeof p === 'object' && p.lat != null && p.lon != null ? tzAt(+p.lat, +p.lon) : null);
    function zone(di, ri) {
      const R = A.T.days[di]?.rows || [],
        own = R[ri];
      if (!own) return tzOf(di);
      let z = lands(own) ? zp(own.to) : zp(own.from);
      for (let i = ri - 1; !z && i >= 0; i--) z = zp(R[i].to) || zp(R[i].from);
      for (let i = ri + (lands(own) ? 1 : 0); !z && i < R.length; i++) z = zp(R[i].from);
      return z || tzOf(di);
    }
    // its minutes since the midnight that starts its day: after an evening row, 00:40 is the next day
    function minute(di, ri) {
      const R = A.T.days[di].rows,
        m = A.mins(R[ri].t);
      if (m == null || m >= 5 * 60) return m;
      for (let i = 0; i < ri; i++) if ((A.mins(R[i].t) ?? 0) >= 18 * 60) return m + 1440;
      return m;
    }
    // the day on which a row really is: 00:40 at the end of a day is already the next one
    const dateOf = (di, ri) => A.addDays(A.T.days[di].date, Math.floor((minute(di, ri) ?? 0) / 1440));
    // where the trip is now, or null when no day of it is today: the clock of the app goes by it (TCClock.date)
    let zn = {};
    function zoneNow() {
      const now = TCClock.now(),
        k = Math.floor(now / 2e4);
      if (zn.k === k && zn.T === A.T) return zn.z;
      zn = {k, T: A.T, z: null}; // (also stops a question inside the question)
      const near = TCClock.day(new Date(now));
      (A.T?.days || []).some((d, di) => {
        if (!d.date || Math.abs(A.dayDiff(near, d.date)) > 1) return false;
        let z = tzOf(di);
        d.rows.forEach((r, ri) => {
          const w = when(di, ri);
          if (w && +w <= now && minute(di, ri) < 1440) z = (isMove(r) && zp(r.to)) || zone(di, ri) || z;
        });
        if (!z || +at(d.date, 0, z) > now || +at(A.addDays(d.date, 1), 0, z) <= now) return false;
        zn.z = z;
        return true;
      });
      return zn.z;
    }
    // the real moment of a row, or null when it has no time
    function when(di, ri) {
      const m = minute(di, ri);
      return m == null ? null : at(A.T.days[di].date, m, zone(di, ri));
    }
    // in the evening of a day: where you sleep
    function evening(di) {
      const d = A.T.days[di],
        s = d.stay != null ? A.T.stays[d.stay] : null;
      return zp(s) || (d.rows.length ? zone(di, d.rows.length - 1) : tzOf(di));
    }
    // wall time (date + minutes) in a zone → a real moment
    const dtf = {},
      moments = new Map(); // the same departures are asked again on every screen
    function at(date, m, tz) {
      const k = date + '|' + m + '|' + tz;
      let v = moments.get(k);
      if (v == null) {
        v = +moment(date, m, tz);
        if (moments.size > 5000) moments.clear();
        moments.set(k, v);
      }
      return new Date(v);
    }
    function moment(date, m, tz) {
      const [y, mo, d] = date.split('-').map(Number),
        h = Math.floor(m / 60),
        mi = m % 60;
      if (!tz) return new Date(y, mo - 1, d, h, mi);
      try {
        const guess = Date.UTC(y, mo - 1, d, h, mi);
        const off = t => {
          const p = Object.fromEntries(
            (dtf[tz] ??= new Intl.DateTimeFormat('en-US', {
              timeZone: tz,
              hourCycle: 'h23',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit'
            }))
              .formatToParts(new Date(t))
              .map(x => [x.type, x.value])
          );
          return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - t;
        };
        let t = guess - off(guess);
        t = guess - off(t);
        return new Date(t);
      } catch (e) {
        return new Date(y, mo - 1, d, h, mi);
      }
    }
    // all timed things from now on: [{when: Date, day, row, kind}]
    function upcoming(days = 10) {
      const out = [],
        now = TCClock.now(),
        until = now + days * 864e5;
      A.T.days.forEach((d, di) => {
        d.rows.forEach((r, ri) => {
          const w = when(di, ri);
          if (!w) return;
          if (+w > now - 6 * 3600e3 && +w < until) out.push({when: w, di, ri, r, d});
        });
      });
      return out.sort((a, b) => a.when - b.when);
    }

    // ---------- Now / Next
    const dur = ms => {
      const m = Math.round(ms / 6e4);
      if (m < 1) return tr('τώρα');
      if (m < 60) return `${tr('σε')} ${m}′`;
      const h = Math.floor(m / 60);
      return `${tr('σε')} ${h}${tr('ω')} ${String(m % 60).padStart(2, '0')}′`;
    };
    function nowNext(d, di) {
      if (d.date !== A.today()) return '';
      const now = TCClock.now();
      const rows = d.rows
        .map((r, ri) => ({r, ri, m: A.mins(r.t)}))
        .filter(x => x.m != null)
        .map(x => ({...x, w: +when(di, x.ri)}));
      if (!rows.length) return '';
      let cur = null,
        next = null;
      rows.forEach(x => {
        if (x.w <= now) cur = x;
        else if (!next) next = x;
      });
      // tomorrow's first thing when the day is over
      let tomorrow = null;
      if (!next) {
        const d2 = A.T.days[di + 1];
        if (d2) {
          const ri = d2.rows.findIndex(r => A.mins(r.t) != null);
          if (ri >= 0) tomorrow = {r: d2.rows[ri], w: +when(di + 1, ri)};
        }
      }
      const line = (lab, x, extra) =>
        `<div class="nn${extra || ''}"><small>${lab}</small><span class="t">${A.esc(A.short(x.r.t))}</span><span class="w">${A.esc(plain(x.r.what)).slice(0, 90)}</span></div>`;
      let h = '';
      if (cur && (!next || now - cur.w < 6 * 3600e3)) h += line(tr('Τώρα'), cur, ' cur');
      if (next)
        h += line(
          `${tr('Επόμενο')} · <b data-cd="${next.w}">${dur(next.w - now)}</b>`,
          next,
          isMove(next.r) ? ' move' : ''
        );
      else if (tomorrow) h += line(tr('Αύριο'), tomorrow);
      return h ? `<div class="nownext" id="nownext">${h}</div>` : '';
    }
    function tickNow() {
      A.$$('#nownext [data-cd]').forEach(el => {
        el.textContent = dur(+el.dataset.cd - TCClock.now());
      });
    }

    // ---------- notifications
    const hash = s => {
      let h = 2166136261;
      for (const c of s) {
        h ^= c.charCodeAt(0);
        h = Math.imul(h, 16777619);
      }
      return ((h >>> 1) % 2000000000) + 1000;
    };
    async function ensureChannel() {
      try {
        await LN().createChannel({
          id: 'trip',
          name: tr('Ταξίδι'),
          description: tr('Αναχωρήσεις, ξύπνημα, καιρός'),
          importance: 5,
          visibility: 1,
          vibration: true
        });
      } catch (e) {}
    }
    function plan() {
      const c = cfg(),
        out = [],
        now = TCClock.now();
      if (!A.T) return out;
      const items = upcoming(10);
      items.forEach(x => {
        if (!isMove(x.r)) return;
        const w = +x.when - c.before * 6e4;
        if (w < now + 30e3) return;
        out.push({
          id: hash(A.curId + 'm' + x.d.date + x.r.t + x.ri),
          title: `${c.before}′ · ${A.short(x.r.t)} ${plain(x.r.what).slice(0, 70)}`,
          body: plain(x.r.how).slice(0, 220) || `${tr('Μέρα')} ${x.di + 1} · ${plain(x.d.title || x.d.route)}`,
          at: new Date(w),
          extra: {day: x.di + 1}
        });
      });
      A.T.days.forEach((d, di) => {
        const tz = tzOf(di);
        const wk = A.mins(d.wake),
          lv = A.mins(d.leave);
        if (c.wake && wk != null) {
          const w = +at(d.date, wk, tz);
          if (w > now + 30e3 && w < now + 10 * 864e5) {
            const first = d.rows.find(r => A.mins(r.t) != null);
            out.push({
              id: hash(A.curId + 'w' + d.date),
              title: `${tr('Καλημέρα')} · ${tr('Μέρα')} ${di + 1}: ${plain(d.title || d.route)}`.slice(0, 90),
              body: first ? `${A.short(first.t)} ${plain(first.what)}`.slice(0, 200) : '',
              at: new Date(w),
              extra: {day: di + 1}
            });
          }
        }
        if (c.leave && lv != null) {
          const w = +at(d.date, lv, tz);
          if (w > now + 30e3 && w < now + 10 * 864e5) {
            const mv = d.rows.find(r => isMove(r) && A.mins(r.t) != null && A.mins(r.t) >= lv);
            out.push({
              id: hash(A.curId + 'l' + d.date),
              title: tr('Ώρα να φύγεις'),
              body: mv ? `${A.short(mv.t)} ${plain(mv.what)}`.slice(0, 200) : plain(d.title || d.route),
              at: new Date(w),
              extra: {day: di + 1}
            });
          }
        }
        // the evening before: tomorrow in one notification
        if (c.eve && di > 0) {
          const w = +at(A.T.days[di - 1].date, 21 * 60, evening(di - 1));
          if (w > now + 30e3 && w < now + 10 * 864e5) {
            const mv = d.rows.find(r => isMove(r) && A.mins(r.t) != null),
              wx = window.TCWeather?.get(d.date);
            const pf =
              mv &&
              (/(?:πλατφόρμα|αποβάθρα|platform|gleis|binario|voie|v[ií]a|and[eé]n|track)\s*([0-9]{1,2}[a-z]?)/i.exec(
                plain(mv.what) + ' ' + plain(mv.how)
              )?.[1] ||
                A.S.get('tc.stops.' + A.curId, {})[d.date + '|' + d.rows.indexOf(mv)]?.stops?.[0]?.track);
            const body = [
              wk != null ? `${tr('Ξύπνημα')} ${A.short(d.wake)}` : '',
              mv ? `${A.short(mv.t)} ${plain(mv.what).slice(0, 60)}${pf ? ` · ${tr('αποβάθρα')} ${pf}` : ''}` : '',
              wx
                ? `${Math.round(wx.tmin)}–${Math.round(wx.tmax)}°${wx.pp >= 40 ? ` · ${tr('βροχή')} ${wx.pp}%` : ''}`
                : '',
              tr('Φόρτισε κινητό και powerbank.')
            ]
              .filter(Boolean)
              .join(' · ');
            out.push({
              id: hash(A.curId + 'e' + d.date),
              title: `${tr('Αύριο')}: ${tr('Μέρα')} ${di + 1} · ${plain(d.title || d.route).slice(0, 60)}`,
              body,
              at: new Date(w),
              extra: {day: di + 1}
            });
          }
        }
        if (c.rain && window.TCWeather) {
          const wx = TCWeather.get(d.date);
          if (wx && wx.kind === 'fc' && wx.pp >= 50) {
            const w = +at(d.date, wk != null ? Math.max(0, wk - 5) : 7 * 60, tz);
            if (w > now + 30e3)
              out.push({
                id: hash(A.curId + 'r' + d.date),
                title: `${tr('Βροχή σήμερα')} (${wx.pp}%) · ${wx.place || ''}`.trim(),
                body: d.wrong ? plain(d.wrong).slice(0, 220) : `${Math.round(wx.tmin)}–${Math.round(wx.tmax)}°`,
                at: new Date(w),
                extra: {day: di + 1}
              });
          }
        }
      });
      // what other tools want to say (seat reservations, forecast): {key, title, body, at, view}
      window.TCX.forEach(m =>
        (m.notifs?.() || []).forEach(n => {
          if (+n.at > now + 30e3) out.push({...n, id: hash(A.curId + n.key), extra: {view: n.view}});
        })
      );
      return out.sort((a, b) => a.at - b.at).slice(0, MOST);
    }
    let schedT = 0;
    window.TCAlerts = {plan: () => (cfg().on ? planAll() : []), render: () => renderView(), reschedule: () => reschedule(), on: () => cfg().on, can: () => !!LN(), turnOn: () => setOn(), allow: () => allow()};
    // one reminder that was asked for by itself (a deposit): the phone's permission, without turning on all the others
    async function allow() {
      if (cfg().on) return true;
      if (!(await turnOn())) return false;
      setCfg({...cfg(), asked: true});
      schedule();
      return true;
    }
    const reschedule = () => {
      clearTimeout(schedT);
      schedT = setTimeout(schedule, 800);
    };
    // Android keeps up to 500 alarms of an app: 60 here, and f-depart.js + f-times.js set up to about 230 more. The soonest win
    const MOST = 60;
    const planAll = () =>
      window.TCTurn.each(plan)
        .sort((a, b) => a.at - b.at)
        .slice(0, MOST);
    // 7000–9999: «get off in 10′», sights, the preparation (f-onboard.js, f-focus.js, f-live.js). They are not written again from here, so
    // they are not thrown away either, unless there is no trip left
    const foreign = id => id >= 7000 && id < 10000;
    let doing = null,
      again = false;
    async function schedule() {
      if (doing) return void (again = true); // (two together would leave the reminders of both)
      doing = write();
      await doing;
      doing = null;
      if (again) {
        again = false;
        schedule();
      }
    }
    async function write() {
      const P = LN();
      if (!P) return;
      try {
        const pend = (await P.getPending()).notifications || [],
          gone = pend.filter(n => !A.trips.length || !foreign(n.id));
        if (gone.length) await P.cancel({notifications: gone.map(n => ({id: n.id}))});
        const c = cfg();
        if (!(c.on || c.asked) || !A.trips.length) return;
        const perm = await P.checkPermissions();
        if (perm.display !== 'granted') return;
        await ensureChannel();
        const L = planAll().filter(n => c.on || n.asked);
        if (L.length)
          await P.schedule({
            notifications: L.map(n => ({
              id: n.id,
              title: n.title,
              body: n.body,
              channelId: 'trip',
              schedule: {at: n.at, allowWhileIdle: true},
              extra: {...n.extra, trip: n.trip},
              smallIcon: 'ic_stat_trip'
            }))
          });
      } catch (e) {
        console.warn('notif', e);
      }
    }
    async function turnOn() {
      const P = LN();
      if (!P) {
        A.toast(tr('Οι ειδοποιήσεις δουλεύουν στην εφαρμογή στο κινητό.'));
        return false;
      }
      let p = await P.checkPermissions();
      if (p.display !== 'granted') p = await P.requestPermissions();
      if (p.display !== 'granted') {
        A.toast(tr('Δεν επιτράπηκαν οι ειδοποιήσεις. Άνοιξέ τες από τις ρυθμίσεις του κινητού.'));
        return false;
      }
      return true;
    }
    async function setOn() {
      const ok = await turnOn(),
        c = cfg();
      c.on = ok;
      setCfg(c);
      renderView();
      schedule();
      return ok;
    }
    async function renderView() {
      const el = A.$('#alertsbody');
      if (!el) return;
      if (window.TCPlat.web) {
        A.$('#v-alerts .hero p')?.remove(); // (it promises reminders)
        el.innerHTML = `<div class="sec" data-webalerts><p>${tr('Εδώ η εφαρμογή δεν μπορεί να στείλει ειδοποιήσεις όταν είναι κλειστή. Για το ξύπνημα και τις αναχωρήσεις βάλε ξυπνητήρι στο Ρολόι του κινητού.')}</p><p class="muted">${tr('Όσο είναι ανοιχτή, το «Επόμενο τρένο» δείχνει σε πόση ώρα φεύγεις.')}</p><div class="btns"><a class="btn" href="#next">${tr('Επόμενο τρένο')}</a></div></div>`;
        return;
      }
      const c = cfg(),
        P = LN();
      let exact = null;
      try {
        exact = (await P?.checkExactNotificationSetting?.())?.exact_alarm;
      } catch (e) {}
      const L = planAll(),
        names = window.TCTurn.real();
      const sw = (k, label, sub) =>
        `<label class="sw"><input type="checkbox" data-nf="${k}" ${c[k] ? 'checked' : ''} ${k !== 'on' && !c.on ? 'disabled' : ''}><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
      el.innerHTML = `<div class="sec">${sw('on', tr('Ειδοποιήσεις ταξιδιού'), tr('Δουλεύουν χωρίς internet. Προγραμματίζονται για τις επόμενες 10 μέρες κάθε φορά που ανοίγεις την εφαρμογή.'))}
      <div class="xrow" style="margin-top:4px"><label class="xl" for="nfbefore">${tr('Πριν από κάθε αναχώρηση')}</label><select id="nfbefore" ${c.on ? '' : 'disabled'}>${[10, 15, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${m === c.before ? 'selected' : ''}>${m}′</option>`).join('')}</select></div>
      ${sw('wake', tr('Ξύπνημα'), tr('Στην ώρα «Ξύπνημα» της μέρας, με το πρώτο πράγμα του προγράμματος.'))}
      ${sw('leave', tr('Ώρα να φύγεις'), tr('Στην ώρα «Φεύγεις» της μέρας.'))}
      ${window.TCServer.shut() ? '' : sw('delay', tr('Αν αργεί το τρένο μου'), tr('Τρεις έλεγχοι πριν από κάθε τρένο (90′, 45′, 20′). Θέλει internet, και δουλεύει στις χώρες που δίνουν ζωντανά δεδομένα.'))}
      ${sw('live', tr('Μόνιμη ειδοποίηση με αντίστροφη μέτρηση'), tr('Τη μέρα που ταξιδεύεις: το επόμενο τρένο με αντίστροφη μέτρηση, και «+ €» για έξοδο χωρίς να ανοίξεις την εφαρμογή.'))}
      ${sw('eve', tr('Σύνοψη το βράδυ (21:00)'), tr('Το αυριανό ξύπνημα, το πρώτο τρένο με την αποβάθρα αν είναι γνωστή, ο καιρός και «φόρτισε το powerbank».'))}
      ${sw('rain', tr('Βροχή'), tr('Το πρωί, αν η πρόγνωση δίνει βροχή 50% ή πάνω, με το «Αν κάτι πάει στραβά» της μέρας.'))}
      ${P && exact === 'denied' && c.on ? `<div class="note urgent">${tr('Οι υπενθυμίσεις μπορεί να έρχονται λίγα λεπτά αργότερα. Για να έρχονται στην ώρα τους, επίτρεψε «Ξυπνητήρια και υπενθυμίσεις».')}<div class="btns"><button class="btn small" type="button" data-act="nfexact">${tr('Άνοιγμα ρυθμίσεων')}</button></div></div>` : ''}
      ${c.on ? `<div class="btns"><button class="btn small" type="button" data-act="nftest">${tr('Δοκιμαστική ειδοποίηση')}</button></div>` : ''}</div>
      ${c.on ? window.TCTurn.box() : ''}
      ${
        c.on && L.length
          ? `<div class="sec"><h3>${tr('Οι επόμενες')}</h3>${names.length > 1 || (names[0] && !names[0].open) ? `<p class="muted">${tr('Για τα ταξίδια')}: ${A.esc(names.map(x => x.title).join(' · '))}</p>` : ''}<ul class="nlist">${L.slice(0, 12)
              .map(
                n =>
                  `<li><span class="t">${A.wd(A.ymd(n.at))} ${A.pad(n.at.getHours())}:${A.pad(n.at.getMinutes())}</span><span>${A.esc(n.title)}</span></li>`
              )
              .join(
                ''
              )}</ul><p class="muted">${tr('Οι ώρες είναι στην ώρα του κινητού σου τώρα· η εφαρμογή λογαριάζει τη διαφορά ώρας της χώρας κάθε μέρας.')}</p></div>`
          : ''
      }
      ${NAT() ? `<div class="sec"><h3>${tr('Widget στην αρχική οθόνη')}</h3><p class="muted">${tr('Πάτα παρατεταμένα σε κενό σημείο της αρχικής οθόνης → Widgets → Dromolo. Δείχνει την επόμενη μετακίνηση χωρίς να ανοίξεις την εφαρμογή.')}</p></div>` : ''}`;
    }
    // ---------- widget + alarm (native)
    function pushWidget() {
      const N = NAT();
      if (!N?.widget) return;
      if (!A.trips.length) return void N.widget({data: ''}).catch(() => {});
      const id = window.TCTurn.main() || A.curId;
      if (id) A.as(id, () => widgetOf(N));
    }
    function widgetOf(N) {
      const i0 = Math.max(
        0,
        A.T.days.findIndex(d => d.date >= A.addDays(A.today(), -1)) // (a train after midnight belongs to the day before)
      );
      const days = A.T.days.slice(i0, i0 + 4).map((d, k) => ({
        date: d.date,
        n: i0 + k + 1,
        title: plain(d.title || d.route).slice(0, 60),
        tz: tzOf(i0 + k) || '',
        rows: d.rows
          .map((r, ri) => ({at: +(when(i0 + k, ri) || 0), t: A.short(r.t), m: A.mins(r.t), text: plain(r.what).slice(0, 80), move: isMove(r)}))
          .filter(r => r.m != null)
      }));
      const before = A.T.days[0] && A.T.days[0].date > A.today() ? A.dayDiff(A.today(), A.T.days[0].date) : 0;
      N.widget({
        data: JSON.stringify({title: A.T.title, before, total: A.T.days.length, lang: I18N.ui || A.LANG, days})
      }).catch(() => {});
    }
    window.TCTime = {at: (...x) => at(...x), tzOf: di => tzOf(di), tzAt: (a, o) => tzAt(a, o), zone, when, dateOf, lands}; // shared with f-next.js (next train)
    return {
      init(api) {
        A = api;
        TCClock.zone(zoneNow);
        ensureChannel(); // (a notification for a channel that does not exist is dropped by Android without a word)
        clearInterval(tick);
        tick = setInterval(() => {
          tickNow();
        }, 30e3);
        setInterval(pushWidget, 15 * 60e3);
        LN()?.addListener?.('localNotificationActionPerformed', a => {
          const d = +a?.notification?.extra?.day,
            v = a?.notification?.extra?.view;
          if (a?.notification?.extra?.trip && !A.switchTo(a.notification.extra.trip)) return; // (deleted meanwhile)
          if (v) location.hash = '#' + v;
          if (d && A.T) {
            A.sel = d;
            A.renderAll();
            location.hash = '#today';
          }
        });
        document.addEventListener('change', e => {
          const t = e.target;
          if (t.dataset?.nf) {
            const c = cfg();
            const k = t.dataset.nf;
            if (k === 'on' && t.checked) {
              setOn();
              return;
            }
            c[k] = t.checked;
            if (k === 'on') c.asked = false; // (all of them off: also the ones asked for by themselves)
            setCfg(c);
            renderView();
            reschedule();
          }
          if (t.id === 'nfbefore') {
            const c = cfg();
            c.before = +t.value;
            setCfg(c);
            renderView();
            reschedule();
          }
        });
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) {
            reschedule();
            pushWidget();
          }
        });
      },
      views: {
        alerts() {
          renderView();
        }
      },
      tick: tickNow, // the clock of the rehearsal
      todayTop(d, di) {
        return nowNext(d, di);
      },
      todayAfter(d, di) {
        // alarm button next to the wake-up time
        const N = NAT(),
          wk = A.mins(d.wake),
          clock = A.$('#today .clock');
        if (!N?.alarm || wk == null || !clock) return;
        // the clock of the phone knows an hour, not a day: only what rings within 24 hours, in the phone's own hour
        const w = +at(d.date, wk, tzOf(di));
        if (w <= TCClock.now() || w > TCClock.now() + 864e5) return;
        clock.insertAdjacentHTML(
          'afterend',
          `<div class="pad" style="padding-top:0"><button class="btn small" type="button" data-alarm="${w}" data-alabel="${A.esc(plain(d.title || d.route).slice(0, 40))}">${tr('Βάλε ξυπνητήρι')} ${A.pad(Math.floor(wk / 60))}:${A.pad(wk % 60)}</button></div>`
        );
      },
      renew() {
        reschedule();
        pushWidget();
      },
      all() {
        reschedule();
        pushWidget();
      },
      saved() {
        reschedule();
        pushWidget();
      },
      click(t, ds) {
        if (ds.alarm) {
          const w = new Date(+ds.alarm),
            m = w.getHours() * 60 + w.getMinutes();
          NAT()
            .alarm({hour: Math.floor(m / 60), minute: m % 60, message: `${tr('Ταξίδι')}: ${ds.alabel || ''}`})
            .then(() => A.done(tr('Το ξυπνητήρι μπήκε στο ρολόι')))
            .catch(e => A.toast(I18N.ours(e.message) ? e.message : tr('Δεν μπήκε το ξυπνητήρι')));
          return true;
        }
        if (ds.act === 'nfexact') {
          LN()
            ?.changeExactNotificationSetting?.()
            .then(() => {
              schedule(); // (what is already planned was planned without it)
              renderView();
            });
          return true;
        }
        if (ds.act === 'nftest') {
          (async () => {
            await ensureChannel();
            await LN().schedule({
              notifications: [
                {
                  id: 999,
                  title: tr('Δοκιμή') + ' · Dromolo',
                  body: tr('Έτσι θα έρχονται οι ειδοποιήσεις του ταξιδιού.'),
                  channelId: 'trip',
                  schedule: {at: new Date(TCClock.real() + 5000), allowWhileIdle: true},
                  smallIcon: 'ic_stat_trip'
                }
              ]
            });
            A.toast(tr('Σε 5 δευτερόλεπτα'));
          })().catch(e => A.toast(TCNet.why(e)));
          return true;
        }
        return false;
      },
      _test: {at, tzOf, zone, when, evening, plan, planAll, schedule, pushWidget, upcoming, nowNext}
    };
  })()
);

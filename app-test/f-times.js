/* Dromolo — are the times of my trains right? (window.TCTimes, #times)
   Every time and train number here comes from one source: the open timetables of the railways, asked through f-server.js. No AI writes or guesses them. Everything that asks for a timetable goes through here:
   · options(): the real departures between two places on a day (AI trips, step-by-step trip). When that day is not published yet:
     the same weekday now, marked est (the day they are from) and shown as «estimate», without train numbers in the trip;
   · check(): one train of the trip → ok / diff (a question, never a silent change) / none (not found) / unpub (not published yet);
   · sweep(): when the app is open, each train once a week, every day in the last two weeks; the phone itself does the same for trains
     that were confirmed once, with the app closed (TCNative.watchTimes → DelayReceiver);
   · tag(): the few words next to a train's time.
   Before anything is offered it must pass: it leaves from and arrives at the stations of the trip (≤ 3 km), the trip record of each
   train really has these two stops, it is not much faster than the usual journey, and its day is covered by a published timetable.
   The planner leaves out a slow train when a faster one arrives earlier, so a missing train is looked up in the station's departures.
   Kept in tc.times.<id>: {key: {v, st, ts, dep, arr, line, src, off, sure}}; key = date, time and stations, so moved or edited rows
   never carry an old answer; answers of older versions (no v: 2) are ignored. «Keep mine» is kept in tc.timesno.<id>. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const MIN = 6e4,
      DAY = 864e5,
      NEAR = 45, // a departure this close (minutes) is offered as «became»
      // a regional train is never «replaced» by a high-speed one: another price, often a compulsory seat
      SLOW = /\b(TER|RE|REX|RB|RV|S\d*)\b|region|περιφερειακ|προαστιακ/i,
      FAST = /\b(TGV|INOUI|OUIGO|FR|FA|ICE|AVE|AVLO|IRYO|ITA|ITALO|RJX?|EST|THA)\b|frecci/i,
      LOCAL = /WALK|SUBWAY|TRAM|BIKE|CAR|FUNICULAR|RENTAL|FLEX/, // (METRO is the suburban railway, S-Bahn)
      ENDS = /WALK|SUBWAY|METRO|TRAM|BUS|COACH|BIKE|CAR|FUNICULAR|RENTAL|FLEX/,
      V = 2,
      HERE = 3, // km: this is the same station or the same small town
      // feeds that the railway or its country publishes itself; what others put together is shown as an estimate
      OFFICIAL =
        /_(at-Railway|at-|de-DELFI|es-(RENFE|Renfe|Cercan|Ouigo)|fr-|eu-eurostar|hr-hz|sk-zsr|ch-|nl-|be-|cz-|si-|dk-|se-|no-|fi-|gb-|lu-)/;
    let A,
      busy = false,
      timer = 0,
      cache = null;
    const arr = x => (Array.isArray(x) ? x : []);
    const has = p =>
      p && typeof p === 'object' && Number.isFinite(+p.lat) && Number.isFinite(+p.lon) && (+p.lat || +p.lon);
    const N = () => window.TCX.find(x => x._test?.ends)?._test;
    const plain = s => A.plain(s);
    const hm = (t, z) =>
      new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: z || undefined
      }).format(new Date(t));
    const ymd = (t, z) =>
      new Intl.DateTimeFormat('en-CA', {year: 'numeric', month: '2-digit', day: '2-digit', timeZone: z || undefined}).format(new Date(t));
    const plus = (iso, n) => {
      const d = new Date(iso + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    };
    // the days that the service has loaded: it says so itself when asked for a later one
    const win = () => A.S.get('tc.timeswin', null);
    const beyond = date => {
      const w = win();
      return !!w && TCClock.real() - w.ts < 12 * 36e5 && date >= w.to;
    };
    // is the timetable of that day still to come? (an old answer counts only for a day that is far away)
    const late = date => {
      if (TCServer.shut()) return false;
      const w = win();
      return !!w && date >= w.to && (beyond(date) || (new Date(date + 'T12:00:00Z') - TCClock.real()) / DAY > 14);
    };
    const ask = path => TCServer.ask(path);
    // who runs it, in the words people know
    const NAMES = [
      [/OEBB|ÖBB|Österreichische Bundesbahn/i, 'ÖBB'],
      [/trenitalia/i, 'Trenitalia'],
      [/SNCF/i, 'SNCF'],
      [/DB (Fern|Regio)|deutsche bahn/i, 'Deutsche Bahn'],
      [/renfe/i, 'Renfe'],
      [/MÁV/i, 'MÁV'],
      [/ZSSK|slovensk/i, 'ZSSK'],
      [/^(České dráhy|Ceske Drahy)/i, 'České dráhy'],
      [/Schweizerische Bundesbahnen/i, 'SBB'],
      [/Chemins de fer Fran/i, 'SNCF'],
      [/^Nederlandse Spoorwegen/i, 'NS'],
      [/^FlixBus/i, 'FlixBus'],
      [/^FlixTrain/i, 'FlixTrain'],
      [/WESTbahn/i, 'WESTbahn']
    ];
    const who = l => {
      const n = l.agencyName || '';
      return (
        NAMES.find(x => x[0].test(n))?.[1] || n.replace(/\s+(AG|GmbH|Zrt|S\.?p\.?A|S\.?A|\w+_\d+)\b.*$/, '').trim()
      );
    };
    // the name on the board: «RJX 562», «TGV INOUI 6609». Our server gives the number of the line («29», «601A») and the name of
    // the train apart; the other one has them together («RJX 269 (269)»)
    function title(l) {
      const d = (l.displayName || l.routeShortName || '').replace(/\s*\(\d+\)$/, '').replace(/^xpress\b/i, 'RJX');
      if (!TCServer.own() || !/RAIL|LONG_DISTANCE|SUBURBAN|METRO/.test(l.mode)) return d;
      const n = (l.tripShortName || '').trim(),
        sncf = /StopPoint:OCE(.+?)-\d+$/.exec(l.from?.stopId || ''),
        no = +(/\d+/.exec(n)?.[0] || /OCES[NA](\d+)/.exec(l.tripId || '')?.[1] || 0);
      if (sncf) return `${sncf[1].replace(/^Train /, '')} ${no || ''}`.trim();
      if (/^\p{L}{1,6} ?\d+$/u.test(n)) return n.replace(/^\p{L}+/u, q => q.toUpperCase());
      if (/^\p{L}+$/u.test(d) && d.length < 6 && !/^(NTV|DRF)$/.test(d)) return no && /^\d/.test(n) ? `${d} ${no}` : d; // AVE 3093
      if (/^\d+[A-Z]$/.test(d) && no) return `${who(l)} ${no}`; // «601A» is the line of a TGV, 6619 the train
      if (/^\d{2,}$/.test(d) && !n) return `${who(l)} ${d}`; // Sweden: SJ 276
      if (!d || d.length > 14 || /[/>_]/.test(d) || /^(\d+|NTV|DRF)$/.test(d)) return `${who(l)} ${no || ''}`.trim() || d; // Italo 8977
      return d;
    }
    const own = id => TCServer.official(id) ?? OFFICIAL.test(id || '');
    // the journeys of an answer: first real departure, last arrival, what it is called
    function journeys(j, z) {
      return arr(j?.itineraries)
        .map(I => {
          const all = arr(I.legs).filter(l => l.mode !== 'WALK'),
            road = l => /BUS|COACH/.test(l.mode),
            mins = l =>
              (new Date(l.scheduledEndTime || l.endTime) - new Date(l.scheduledStartTime || l.startTime)) / MIN,
            A0 = I.legs?.[0]?.from,
            B0 = I.legs?.[I.legs.length - 1]?.to,
            by = p => has(p) && Number.isFinite(+p.lat);
          // the metro or city bus to the main station and back is not the journey, but only when the train itself stops right there:
          // a train to another town with a local ride to ours is a journey with a change, and is shown as one
          let L = all;
          if (all.some(l => !LOCAL.test(l.mode) && !road(l))) {
            while (L.length > 1 && ENDS.test(L[0].mode) && by(A0) && by(L[1].from) && km(L[1].from, A0) <= HERE + 1)
              L = L.slice(1);
            while (
              L.length > 1 &&
              ENDS.test(L[L.length - 1].mode) &&
              by(B0) &&
              by(L[L.length - 2].to) &&
              km(L[L.length - 2].to, B0) <= HERE + 1
            )
              L = L.slice(0, -1);
          } else if (all.some(l => l.mode === 'COACH')) {
            // the same for a coach: its stop is often a few metro stations away from the centre
            const town = l => l.mode !== 'COACH' && ENDS.test(l.mode);
            while (L.length > 1 && town(L[0]) && by(A0) && by(L[1].from) && km(L[1].from, A0) <= HERE * 2) L = L.slice(1);
            while (L.length > 1 && town(L[L.length - 1]) && by(B0) && by(L[L.length - 2].to) && km(L[L.length - 2].to, B0) <= HERE * 2)
              L = L.slice(0, -1);
          }
          if (!L.length) return null;
          const f = L[0],
            e = L[L.length - 1],
            s = l => l.scheduledStartTime || l.startTime,
            at = +new Date(s(f)),
            to = +new Date(e.scheduledEndTime || e.endTime);
          return {
            at,
            to,
            dep: hm(at, f.from?.tz || z),
            arr: hm(to, e.to?.tz || z),
            line: L.map(title)
              .filter(Boolean)
              .join(' + '),
            nums: L.map(l => (TCServer.own() ? title(l) + ' ' : '') + (l.tripShortName || l.routeShortName || '')).join(' '),
            changes: L.length - 1,
            src: [...new Set(L.map(who).filter(Boolean))].join(', '),
            off: !L.flatMap(l => l.rides || [l]).every(l => own(l.tripId)), // put together by others: an estimate
            sea: L.some(l => /FERRY/.test(l.mode)),
            next: Math.round((Date.parse(ymd(to, e.to?.tz || z)) - Date.parse(ymd(at, f.from?.tz || z))) / DAY), // arrives on the next day
            parts: L.flatMap(l => l.rides || [l]).map(l => ({
              id: l.tripId || '',
              a: l.from,
              b: l.to,
              at: +new Date(s(l)),
              to: +new Date(l.scheduledEndTime || l.endTime)
            })),
            via: L.slice(0, -1).map(l => l.to?.name || ''),
            from: f.from?.name || '',
            end: e.to?.name || '',
            stop: f.from?.stopId || '',
            bus: L.every(road),
            air: L.some(l => /AIR/.test(l.mode)),
            // mostly by coach is not a train journey, even with a short train in it
            train:
              L.filter(l => !road(l)).reduce((n, l) => n + mins(l), 0) * 2 >= L.reduce((n, l) => n + mins(l), 0) &&
              !L.every(road),
            fromP: f.from && {name: f.from.name, lat: f.from.lat, lon: f.from.lon},
            endP: e.to && {name: e.to.name, lat: e.to.lat, lon: e.to.lon}
          };
        })
        .filter(Boolean);
    }
    const tzAt = p => window.TCTime?.tzAt?.(+p.lat, +p.lon) || undefined;
    function moment(date, m, z) {
      return window.TCTime
        ? +TCTime.at(date, m, z)
        : +new Date(`${date}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`);
    }
    // (the timetable also knows flights: a flight with an airport train is neither a train nor a bus journey)
    const fits = (L, mode) =>
      mode === 'train' ? L.filter(o => o.train && !o.air) : mode === 'bus' ? L.filter(o => o.bus) : mode === 'ferry' ? L.filter(o => o.sea) : L;
    // real departures from → to on a day, from the wanted time on. When the timetable of that day is not out yet: the same weekday
    // in one or two weeks, marked est with that day (shown with «~» and «estimate»)
    async function options(from, to, date, at = '09:00', n = 5, mode = 'train') {
      if (!has(from) || !has(to) || TCServer.shut()) return [];
      const z = tzAt(from),
        m = /^~?(\d{1,2})[:.](\d{2})/.exec(at) || [0, 9, 0],
        q = async (day, min = +m[1] * 60 + +m[2]) => {
          const w = moment(day, min, z);
          const j = await TCServer.plan(from, to, w - 15 * MIN, {
              n: n + 3,
              mode,
              keep: true,
              good: x => fits(journeys(x, z), mode).length > 0
            }),
            all = fits(journeys(j, z), mode),
            L = all
              // the trains of the next morning are not those of this day
              .filter(o => ymd(o.at, z) === day)
              .map(o => (j.kept ? {...o, kept: j.kept} : o));
          // the last one has left: the ones before it
          if (!L.length && all.length && min > 60 && min === +m[1] * 60 + +m[2]) return (await q(day, Math.max(0, min - 360))).slice(-n);
          const seen = new Set();
          return L.filter(
            o =>
              o.to > o.at &&
              km(o.parts[0].a, o.parts[o.parts.length - 1].b) / ((o.to - o.at) / 36e5) < (o.train ? 280 : 110)
          )
            .filter(o => {
              // the same train to two stations of the town, once: the first is the one that ends nearest
              const ids = o.parts.map(p => p.id).join();
              if (seen.has(o.dep + o.arr) || (ids.length > 6 && seen.has(ids))) return false;
              return seen.add(o.dep + o.arr).add(ids);
            })
            .slice(0, min === +m[1] * 60 + +m[2] ? n : 99);
        };
      const away = (new Date(date + 'T12:00:00Z') - TCClock.real()) / DAY;
      let L = [];
      try {
        if (!beyond(date)) L = await q(date);
      } catch (e) {
        if (!e.unpub) throw e;
      }
      if (L.length || away < 20) return L;
      const day = nearDay(date);
      return (await q(day)).map(o => ({...o, est: day}));
    }
    // the same weekday, one to two weeks from now
    function nearDay(date) {
      let day = date;
      const soon = plus(TCClock.day(TCClock.realDate()), 8);
      while (plus(day, -7) >= soon) day = plus(day, -7);
      return day;
    }

    // ---------- is it believable?
    // minutes that the plan itself gives for this journey («περίπου 1h15», «25′», «άφιξη 11:52»), or null
    function said(r) {
      const t = plain(r.what) + ' ' + plain(r.how).slice(0, 80),
        a = /(?:άφιξη|arrives|arrival)\D{0,12}(\d{1,2})[:.](\d{2})/i.exec(t),
        d = A.mins(r.t);
      if (a && d != null) return (+a[1] * 60 + +a[2] - d + 1440) % 1440;
      const h = /(\d{1,2})\s*(?:h|ω|ώρ\p{L}*)\s*(\d{1,2})?/iu.exec(t);
      if (h) return +h[1] * 60 + (+h[2] || 0);
      const m = /(\d{2,3})\s*(?:′|'|λεπτ|min)/i.exec(t);
      return m ? +m[1] : null;
    }
    // reasons to throw a journey away. usual: minutes of the fastest known journey on this line, when there is one
    function wrong(o, r, usual) {
      const P = o.parts,
        a = P[0].a,
        b = P[P.length - 1].b,
        n = (o.to - o.at) / MIN;
      if (!has(a) || !has(b)) return 'where';
      if (km(a, r.from) > HERE || km(b, r.to) > HERE) return 'station';
      const d = km(a, b);
      if (n <= 0 || d / (n / 60) > (o.train ? 280 : 110)) return 'speed';
      if (usual && n < usual * 0.6) return 'fast';
      const mine = said(r);
      if (mine >= 15 && n < mine * 0.6) return 'fast';
      return '';
    }
    // the trip record of the train itself: does it stop at both stations, in this order, at these times?
    async function stops(o) {
      for (const p of o.parts.slice(0, 4)) {
        if (!p.id) return false;
        const l = (await ask('/trip?tripId=' + encodeURIComponent(p.id)))?.legs?.[0];
        if (!l) return false;
        const S = [
          {...l.from, d: l.scheduledStartTime},
          ...arr(l.intermediateStops).map(q => ({...q, d: q.scheduledDeparture, a: q.scheduledArrival})),
          {...l.to, a: l.scheduledEndTime}
        ];
        const i = S.findIndex(q => q.d && has(q) && km(q, p.a) < 1 && Math.abs(new Date(q.d) - p.at) <= MIN),
          k = S.findIndex((q, n) => n > i && q.a && has(q) && km(q, p.b) < 1 && Math.abs(new Date(q.a) - p.to) <= MIN);
        if (i < 0 || k < 0) return false;
      }
      return true;
    }

    // ---------- one train of the trip
    const store = id =>
      Object.fromEntries(Object.entries(A.S.get('tc.times.' + (id || A.curId), {})).filter(([, v]) => v?.v === V));
    const refused = () => A.S.get('tc.timesno.' + A.curId, {});
    const keyOf = x => {
      const e = N().ends(x);
      return [x.d.date, plain(x.r.t), e.from, e.to].join('|');
    };
    const approx = t => /~|περίπου|approx|ca\./i.test(t);
    // the trains of the trip, once a second at most (a tag is asked for every row)
    function trains() {
      if (cache && cache.T === A.T && TCClock.real() - cache.ts < 1000) return cache.L;
      // (a trip without trains gets its coaches or flights from there: those have no place here)
      const L = (N()?.list() || []).filter(x => (x.mode || x.r.mode) === 'train');
      cache = {T: A.T, ts: TCClock.real(), L};
      return L;
    }
    // what the timetable's answer means for this train. L: journeys · seen: a train in the station's departures at that very minute
    function judge(x, L, seen) {
      const loose = approx(x.r.t),
        w = x.w,
        by = L.map(o => ({...o, gap: Math.abs(o.at - w) / MIN})).sort((a, b) => a.gap - b.gap),
        hit = by[0];
      const pick = o => ({
        dep: o.dep,
        arr: o.arr,
        line: o.line,
        src: o.src,
        est: o.off,
        changes: o.changes,
        via: o.via,
        o
      });
      if (hit && hit.gap <= 1) return {st: 'ok', sure: true, ...pick(hit)};
      if (seen) return {st: 'ok', dep: x.r.t, line: seen.line || '', src: seen.src, est: seen.off, arr: ''};
      // the same train number at another time is the surest answer
      const no = [...plain(x.r.what).matchAll(/\b\d{2,5}\b/g)].map(m => m[0]).filter(s => !/^(19|20)\d\d$/.test(s));
      const same = by.find(o => o.gap <= 180 && no.some(k => new RegExp(`(^|\\D)0*${k}(\\D|$)`).test(o.nums)));
      if (same) return {st: 'diff', same: true, ...pick(same)};
      const slow = SLOW.test(plain(x.r.what)) && !FAST.test(plain(x.r.what)),
        // near in time, but a direct train a little later beats an earlier one with a change
        long = o => (A.mins(o.arr) - A.mins(o.dep) + 1440) % 1440,
        quick = Math.min(...by.map(long)),
        // a pass is no good on the low-cost ones
        extra = o =>
          A.T?.pass &&
          (/italo|flix/i.test(o.line + ' ' + o.src) ||
            (/ouigo/i.test(o.line + ' ' + o.src) && o.fromP && window.TCLand?.at(+o.fromP.lat, +o.fromP.lon) !== 'FR'))
            ? 90
            : 0,
        cost = o => o.gap + 20 * o.changes + (long(o) - quick) / 2 + extra(o),
        close = by
          .filter(o => o.gap <= (loose ? 60 : NEAR) && !(slow && FAST.test(o.line)))
          .sort((a, b) => cost(a) - cost(b))[0];
      if (close) return {st: 'diff', loose, ...pick(close)};
      return {st: 'none'};
    }
    // is there a train at exactly this minute that goes to our station?
    async function board(x, L) {
      const stop = L.find(o => o.stop)?.stop;
      if (!stop) return null;
      const j = await ask(
        `/stoptimes?stopId=${encodeURIComponent(stop)}&time=${encodeURIComponent(new Date(x.w - MIN).toISOString())}&n=40`
      );
      const c = arr(j.stopTimes).filter(
        s =>
          !/BUS|COACH/.test(s.mode) &&
          !LOCAL.test(s.mode) &&
          Math.abs(new Date(s.place?.scheduledDeparture) - x.w) <= MIN
      );
      for (const s of c.slice(0, 3)) {
        const t = await ask('/trip?tripId=' + encodeURIComponent(s.tripId)).catch(() => null);
        const l = t?.legs?.[0],
          P = [...arr(l?.intermediateStops), l?.to].filter(has);
        if (P.some(p => km(p, x.r.to) < 2.5))
          return {line: title({...s, from: s.place}), src: who(s), off: !own(s.tripId)};
      }
      return null;
    }
    function km(a, b) {
      const r = Math.PI / 180,
        h =
          Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
          Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
      return 12742 * Math.asin(Math.sqrt(h));
    }
    // checks that got no answer: {key: when}
    const errs = id => A.S.get('tc.timeserr.' + (id || A.curId), {});
    function failed(k, on, id) {
      const E = errs(id);
      if (on) E[k] = TCClock.real();
      else if (!(k in E)) return;
      else delete E[k];
      A.S.set('tc.timeserr.' + (id || A.curId), E);
    }
    // timetables that came out in this sweep: one notification for all of them
    let fresh = [];
    function tell() {
      const n = fresh.length;
      fresh = [];
      if (!n || A.view === 'times') return;
      const S = store(),
        all = trains().filter(checkable),
        df = asks().length;
      A.S.set('tc.timesnew.' + A.curId, {
        at: TCClock.now() + 90e3,
        title: trn(all.length, tr('Βγήκε το δρομολόγιο για το τρένο σου'), tr('Βγήκαν δρομολόγια για {a} από τα {b} τρένα σου'), {
          a: all.filter(x => ['ok', 'diff', 'none'].includes(S[keyOf(x)]?.st)).length,
          b: all.length
        }),
        body: df
          ? df === 1
            ? tr('1 διαφέρει. Πάτα για να διαλέξεις.')
            : tr('{n} διαφέρουν. Πάτα για να διαλέξεις.').replace('{n}', df)
          : tr('Συμφωνούν με το πλάνο σου.')
      });
      window.TCAlerts?.reschedule();
    }
    async function check(x) {
      const id = A.curId,
        k = keyOf(x),
        v = beyond(x.d.date)
          ? {st: 'unpub'}
          : await answer(x).catch(e => {
              if (e.unpub) return {st: 'unpub'};
              throw e;
            });
      const S = store(id);
      // it was in the timetable the last time: then it did move
      if (v.st === 'diff' && (S[k]?.sure || S[k]?.moved)) v.moved = true;
      delete v.o;
      const was = S[k]?.st;
      S[k] = {...v, v: V, ts: TCClock.real()};
      A.S.set('tc.times.' + id, S);
      failed(k, false, id);
      if (was === 'unpub' && v.st !== 'unpub') fresh.push(k);
      return S[k];
    }
    async function answer(x) {
      const z = tzAt(x.r.from),
        far = x.w - TCClock.now() > 14 * DAY,
        get = async t => fits(
            journeys(
              await TCServer.plan(x.r.from, x.r.to, t, {
                mode: x.r.mode,
                good: j => fits(journeys(j, z), x.r.mode).length > 0
              }),
              z
            ),
            x.r.mode
          ).filter(o => !rival(x, o));
      let L = await get(x.w - 5 * MIN),
        near = [];
      const dur = o => (o.to - o.at) / MIN,
        good = (M, u) => M.filter(o => !wrong(o, x.r, u));
      if (far) {
        // the same journey next week: what is usual, and whether the timetable of our day is complete
        const day = nearDay(x.d.date);
        near = good(await get(x.w - Math.round((Date.parse(x.d.date) - Date.parse(day)) / DAY) * DAY - 5 * MIN));
      }
      const all = near.length ? near : good(L),
        usual = all.length > 1 ? Math.min(...all.map(dur)) : 0;
      const U = near.length ? usual : 0;
      L = good(L, U);
      let v = judge(x, L, null);
      if (v.st !== 'ok' && far && near.length && L.length < near.length / 2) return {st: 'unpub'};
      // countries publish at different times: when the railway that runs this train next week has nothing on our day, its timetable is not out
      if (v.st !== 'ok' && far && near.length) {
        const off = o => Math.abs((((((o.at - x.w) / MIN) % 1440) + 2160) % 1440) - 720),
          mine = [...near].sort((a, b) => off(a) - off(b))[0]?.src;
        if (mine && !L.some(o => o.src === mine)) return {st: 'unpub'};
      }
      if (v.st !== 'ok') {
        const seen = approx(x.r.t) ? null : await board(x, L.length ? L : near).catch(() => null);
        if (seen) return judge(x, L, seen);
        // perhaps it now leaves earlier
        v = judge(x, L.concat(good(await get(x.w - 50 * MIN), U)), null);
      }
      // the railway of this train is not in the timetables we have: the nearest train of another one is no answer
      if (v.st !== 'ok' && !v.same && TCServer.gap(x.r.from, x.r.to).length) return {st: 'none', gap: true};
      // nothing is offered before the train's own record agrees
      if (v.st === 'diff' && !(await stops(v.o))) return {st: 'none'};
      return v;
    }
    // a Trenitalia train of the plan is never confirmed by an Italo that leaves at the same minute
    const rival = (x, o) =>
      TCServer.own() &&
      /^italo/i.test(o.line) &&
      !/italo/i.test(plain(x.r.what)) &&
      /frecc|trenitalia|intercity|regional|\b(FR|FA|FB|IC|ICN|RV|REG|R)\s?\d/i.test(plain(x.r.what));
    const checkable = x => has(x.r.from) && has(x.r.to);
    const every = x => (x.w - TCClock.real() < 14.5 * DAY ? 20 * 36e5 : 6.5 * DAY);
    function due() {
      const S = store(),
        now = TCClock.now();
      return trains().filter(x => x.w > now && checkable(x) && now - (S[keyOf(x)]?.ts || 0) > every(x));
    }
    // all that are due, one after the other; the first failure ends it and what was known stays
    async function sweep(all, p) {
      if (busy || !A.T || navigator.onLine === false || TCClock.on || TCServer.shut()) return false;
      const id = A.curId,
        L = all ? trains().filter(x => x.w > TCClock.now() && checkable(x)) : due();
      if (!L.length) return true;
      busy = true;
      paint();
      try {
        for (let i = 0; i < L.length && A.curId === id; i++) {
          p?.(i / L.length, `${i + 1}/${L.length}`);
          await check(L[i])
            .catch(async e => {
              // over the limit of our server (many phones on one Wi-Fi): a minute later it goes on from the same train
              if (e.status !== 429 || !TCServer.own()) throw e;
              await new Promise(r => setTimeout(r, sweep.rest));
              return check(L[i]);
            })
            .catch(e => {
            failed(keyOf(L[i]), true, id);
            throw e;
          });
          if (i < L.length - 1) await new Promise(r => setTimeout(r, sweep.pause));
        }
        return true;
      } finally {
        busy = false;
        if (A.curId === id) {
          tell();
          paint();
          if (A.view === 'today') A.renderToday();
          watch();
        }
      }
    }
    sweep.pause = 500;
    sweep.rest = 61e3;
    function soon(ms = 6000) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!document.hidden) sweep().catch(() => {});
      }, ms);
    }

    // ---------- what is said
    function ago(ts) {
      const n = A.dayDiff(A.ymd(new Date(ts)), A.today());
      return n <= 0
        ? tr('ελέγχθηκε σήμερα')
        : n === 1
          ? tr('ελέγχθηκε χθες')
          : tr('ελέγχθηκε πριν {n} μέρες').replace('{n}', n);
    }
    const day = iso => iso.slice(8) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
    // «ÖBB, έλεγχος 23/12/2026» and, when the data were put together by others, «estimate»
    const from = s =>
      `<small class="src">${A.esc(s.src || TCServer.host() || tr('Δρομολόγιο'))}${s.src ? A.esc(TCServer.via()) : ''}, ${tr('έλεγχος')} ${day(A.ymd(new Date(s.ts)))}${s.est ? ` <span class="est">${tr('εκτίμηση')}</span>` : ''}</small>`;
    // the railways' own planners, open at this journey
    function links(x) {
      const e = N().ends(x),
        t = A.short(plain(x.r.t)).replace(/[^\d:]/g, ''),
        [y, m, d] = x.d.date.split('-'),
        q = o => new URLSearchParams(o).toString().replace(/\+/g, '%20');
      return `<span class="lks"><a href="https://fahrplan.oebb.at/bin/query.exe/en?${q({S: e.from, Z: e.to, date: `${d}.${m}.${y}`, time: t, start: 1})}" target="_blank" rel="noopener" data-net>ÖBB Scotty</a><a href="https://int.bahn.de/en" target="_blank" rel="noopener" data-net>DB Navigator</a></span>`;
    }
    // for a time taken from another day
    const estimate = o =>
      `${tr('Εκτίμηση από το δρομολόγιο της')} ${day(o.est)}${o.src ? ` (${A.esc(o.src + (TCServer.host() ? `, ${tr('μέσω')} ${TCServer.host()}` : ''))})` : ''}: ${tr('της δικής σου μέρας δεν έχει δημοσιευτεί ακόμα.')}`;
    // questions that wait for an answer
    function asks() {
      if (TCServer.shut()) return [];
      const S = store(),
        no = refused(),
        now = TCClock.now();
      return trains()
        .filter(x => x.w > now)
        .map(x => ({x, k: keyOf(x), s: S[keyOf(x)]}))
        .filter(o => o.s?.st === 'diff' && no[o.k] !== o.s.dep);
    }
    function words(x) {
      const s = store()[keyOf(x)],
        dl = A.S.get('tc.delay.' + A.curId, {})[x.d.date + '|' + x.ri];
      if (dl && [x.d.date, TCTime.dateOf(x.di, x.ri)].includes(A.today()) && TCClock.now() - dl.ts < 3 * 36e5) {
        if (dl.cancelled) return ['bad', tr('ακυρώθηκε')];
        if (dl.live && dl.late >= 5) return ['bad', `${tr('αργεί')} ${dl.late}′`];
        if (dl.live) return ['ok live', tr('ζωντανά: στην ώρα του')];
      }
      if (s?.st === 'ok') return ['ok', ago(s.ts)];
      if (TCServer.shut()) return ['no', ''];
      if (s?.st === 'diff' && refused()[keyOf(x)] !== s.dep)
        return s.loose ? ['no', `${tr('δρομολόγιο')} ${s.dep}`] : ['bad', `${tr('μήπως')} ${s.dep};`];
      if (s?.st === 'unpub') return ['no', tr('δεν έχει βγει δρομολόγιο ακόμα')];
      return [
        'no',
        s?.st === 'none'
          ? s.gap
            ? tr('δεν έχουμε αυτόν τον σιδηρόδρομο')
            : tr('δεν βρέθηκε στο δρομολόγιο')
          : errs()[keyOf(x)]
            ? tr('ο έλεγχος απέτυχε')
            : tr('δεν έχει ελεγχθεί ακόμα')
      ];
    }
    function tag(d, ri) {
      if (!A?.T || d.date < A.today()) return '';
      const x = trains().find(y => y.d === d && y.ri === ri);
      if (!x) return '';
      const [c, t] = words(x);
      return !t ? '' : `<small class="ck ${c}">${A.esc(t)}</small>`;
    }
    function question(o) {
      const e = N().ends(o.x),
        s = o.s,
        t = A.esc(A.short(o.x.r.t));
      const said =
        s.same || s.moved
          ? `${tr('Το')} ${t} ${tr('έγινε')} <b>${s.dep}</b>.`
          : s.loose
            ? `${tr('Έχεις γράψει')} ${t}. ${tr('Στο δρομολόγιο φεύγει')} <b>${s.dep}</b>.`
            : `${tr('Στο δρομολόγιο δεν βρήκα τρένο στις')} ${t}. ${tr('Το πιο κοντινό φεύγει')} <b>${s.dep}</b>.`;
      return `<div class="ckq" data-ckk="${A.esc(o.k)}">${A.leg({t: A.short(o.x.r.t), date: o.x.d.date, a: e.from, b: e.to})}<p>${said}${s.line ? ` <span class="muted">${A.esc(s.line)}${s.arr ? ` · ${tr('άφιξη')} ${s.arr}` : ''}${s.changes ? ` · ${tr('αλλαγή')}: ${A.esc(arr(s.via).join(', '))}` : ''}</span>` : ''} ${tr('Να το αλλάξω;')}</p>${from(s)}<div class="btns"><button type="button" class="btn small pri" data-ckyes="${A.esc(o.k)}">${tr('Άλλαξέ το')}</button><button type="button" class="btn small" data-ckno="${A.esc(o.k)}">${tr('Κράτα το δικό μου')}</button></div></div>`;
    }
    // ---------- the screen of differences: nothing changes before «Save»
    let pick = {}; // key → 'new' | 'keep'
    const long = (d, a) => (a ? (A.mins(a) - A.mins(d) + 1440) % 1440 : null);
    const span = n => (n == null ? '—' : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`);
    const booked = o => {
      const di = A.T.days.indexOf(o.x.d);
      return !!window.TCSeats?.booked(di, o.x.ri);
    };
    // what the new time would break: the plan check of a copy with the change, against the plan as it is
    function harm(o) {
      if (!window.TCCheck) return [];
      const C = JSON.parse(JSON.stringify(A.T)),
        di = A.T.days.indexOf(o.x.d),
        look = T =>
          window.TCCheck.run(T).filter(
            q =>
              ['bad', 'warn'].includes(q.lvl) &&
              ['connections', 'overlaps', 'checkin', 'waking', 'flights'].includes(q.rule)
          ),
        was = new Set(look(A.T).map(q => q.id + q.lvl));
      place(C.days[di], C.days[di].rows[o.x.ri], o.s);
      return look(C).filter(q => !was.has(q.id + q.lvl) && !(q.lvl === 'warn' && was.has(q.id + 'bad')));
    }
    function diff(o) {
      const e = N().ends(o.x),
        s = o.s,
        d0 = A.short(plain(o.x.r.t)),
        n0 = said(o.x.r),
        a0 = n0 == null || A.mins(d0) == null ? '' : (approx(o.x.r.what) ? '~' : '') + clock(A.mins(d0) + n0),
        dif = A.mins(d0) == null ? 0 : ((A.mins(s.dep) - A.mins(d0) + 2160) % 1440) - 720,
        H = harm(o),
        bk = booked(o),
        p = pick[o.k],
        tr3 = (l, a, b) => `<tr><th>${l}</th><td>${a || '—'}</td><td>${b || '—'}</td></tr>`;
      return `<div class="tdf" data-k="${A.esc(o.k)}">${A.leg({t: A.short(o.x.r.t), date: o.x.d.date, a: e.from, b: e.to})}
        <table><tr><th></th><th>${tr('Δικό σου')}</th><th>${tr('Δρομολόγιο')}</th></tr>
        ${tr3(tr('Φεύγει'), A.esc(d0), `<b>${s.dep}</b>${dif ? ` <i>${dif > 0 ? '+' : '−'}${Math.abs(dif)}′</i>` : ''}`)}${tr3(tr('Φτάνει'), a0, s.arr)}${tr3(tr('Διάρκεια'), span(n0), span(long(s.dep, s.arr)))}${tr3(tr('Αλλαγές'), '', s.changes ? `${s.changes} (${A.esc(arr(s.via).join(', '))})` : tr('καμία'))}${tr3(tr('Τρένο'), A.esc((plain(o.x.r.what).match(/\b(?:[A-Z]{1,4}\s?\d{1,5}|TGV|AVE|Railjet|Intercity\s?\d*|TER|REX)\b/) || [''])[0]), A.esc(s.line || ''))}</table>
        ${from(s)}
        ${H.map(q => `<p class="harm">${A.esc(plain(q.what))}</p>`).join('')}
        ${bk ? `<p class="harm">${tr('Έχεις κράτηση, έλεγξε με τον σιδηρόδρομο.')}</p>` : ''}
        <div class="seg2" role="group"><button type="button" data-ckpick="keep" aria-pressed="${p === 'keep'}">${tr('Κράτα το δικό μου')}</button>${bk ? '' : `<button type="button" data-ckpick="new" aria-pressed="${p === 'new'}">${tr('Άλλαξε')}</button>`}</div>${links(o.x)}</div>`;
    }
    const clock = m => A.hhmm(m);
    function page() {
      const el = A.$('#timesbody');
      if (!el || !A.T) return;
      const L = trains().filter(x => x.w > TCClock.now()),
        Q = asks(),
        S = store(),
        E = errs(),
        n = {ok: 0, diff: Q.length, unpub: 0, err: 0, none: 0};
      L.forEach(x => {
        const s = S[keyOf(x)];
        if (E[keyOf(x)]) n.err++;
        if (s?.st === 'ok' || (s?.st === 'diff' && !Q.some(o => o.k === keyOf(x)))) n.ok++;
        else if (s?.st === 'unpub') n.unpub++;
        else if (s?.st === 'none') n.none++;
      });
      // nothing is compared: the hours are the traveller's own, and each train has the page of its railway
      if (TCServer.shut()) {
        el.innerHTML = L.length
          ? `<p class="pad">${tr('Τις ώρες τις γράφεις εσύ, από το εισιτήριό σου. Εδώ βρίσκεις την επίσημη σελίδα για κάθε τρένο.')}</p><ul class="cklist">${L.map(x => {
              const e = N().ends(x);
              return `<li><span class="lgt"><b>${A.esc(A.short(x.r.t))}</b> <small>${A.wd(x.d.date)} ${A.dm(x.d.date)}</small></span> <div>${A.od(e.from, e.to)}${TCServer.doors(x.r.from, x.r.to)}</div></li>`;
            }).join('')}</ul>`
          : `<p class="pad muted">${tr('Δεν υπάρχουν τρένα με ώρα στο υπόλοιπο ταξίδι.')}</p>`;
        return;
      }
      const head = [
        n.ok && `${n.ok} ${trn(n.ok, tr('συμφωνεί'), tr('συμφωνούν'))}`,
        n.diff && `<b class="bad">${n.diff} ${trn(n.diff, tr('διαφέρει'), tr('διαφέρουν'))}</b>`,
        n.none && `${n.none} ${trn(n.none, tr('δεν βρέθηκε'), tr('δεν βρέθηκαν'))}`,
        n.unpub && `${n.unpub} ${trn(n.unpub, tr('δεν βγήκε ακόμα'), tr('δεν βγήκαν ακόμα'))}`,
        n.err && trn(n.err, tr('{n} έλεγχος δεν πέτυχε'), tr('{n} έλεγχοι δεν πέτυχαν'))
      ].filter(Boolean);
      const li = x => {
        const e = N().ends(x),
          [c, t] = words(x),
          s = S[keyOf(x)];
        return `<li><span class="lgt"><b>${A.esc(A.short(x.r.t))}</b> <small>${A.wd(x.d.date)} ${A.dm(x.d.date)}</small></span> <div>${A.od(e.from, e.to)}${s?.st === 'ok' && s.line ? `<small>${A.esc(s.line)}</small>` : ''}${s?.st === 'unpub' ? `<small class="ck no">${tr('Δεν έχουν δημοσιευτεί ακόμα τα δρομολόγια για αυτή την ημερομηνία — έλεγξε ξανά αργότερα.')}</small>${links(x)}` : `<small class="ck ${c}">${A.esc(t)}</small>${s?.st === 'ok' ? from(s) : s?.st === 'none' ? (s.gap && TCServer.note(x.r.from, x.r.to)) || links(x) : ''}${E[keyOf(x)] && s ? `<small class="ck no">${tr('ο έλεγχος απέτυχε')}</small>` : ''}`}</div></li>`;
      };
      const yes = Q.filter(o => pick[o.k] === 'new' && !booked(o)).length,
        no = Q.filter(o => pick[o.k] === 'keep').length;
      el.innerHTML = `${head.length ? `<p class="pad cnts">${head.join(' · ')}</p>` : ''}
      ${Q.length > 1 ? `<div class="pad"><button type="button" class="btn wide" data-act="ckall">${tr('Διάλεξε όλα όσα δεν χαλάνε κάτι')}</button></div>` : ''}
      ${Q.map(diff).join('')}
      ${Q.length ? `<div class="pad"><p class="muted">${yes || no ? tr('Αλλάζουν {a}, μένουν {b}.').replace('{a}', yes).replace('{b}', no) : tr('Διάλεξε για κάθε τρένο. Τίποτα δεν αλλάζει πριν την αποθήκευση.')}</p><button type="button" class="btn pri wide" data-act="cksave" ${yes || no ? '' : 'disabled'}>${tr('Αποθήκευση')}</button></div>` : ''}
      ${L.length ? `<div class="pad"><button type="button" class="btn wide${Q.length ? '' : ' pri'}" data-act="cknow" data-net ${busy ? 'disabled' : ''}>${busy ? tr('Ελέγχω…') : tr('Έλεγξε τώρα')}</button></div><ul class="cklist">${L.map(li).join('')}</ul>` : `<p class="pad muted">${tr('Δεν υπάρχουν τρένα με ώρα στο υπόλοιπο ταξίδι.')}</p>`}
      ${win()?.to ? `<p class="pad muted">${tr('Η πηγή έχει σήμερα δρομολόγια ως')} ${day(plus(win().to, -1))}.</p>` : ''}
      <details class="pad kguide"><summary>${tr('Πώς γίνεται ο έλεγχος')}</summary><p class="muted">${tr('Οι ώρες έρχονται από τα δρομολόγια που δημοσιεύουν οι σιδηρόδρομοι. Δεν τις γράφει AI. Ελέγχονται μία φορά την εβδομάδα, και κάθε μέρα τις τελευταίες 14.')}</p><p class="muted">${tr('Με κλειστή εφαρμογή το Android μπορεί να καθυστερήσει ή να παραλείψει έναν έλεγχο, ειδικά με εξοικονόμηση μπαταρίας. Γι’ αυτό ελέγχω και κάθε φορά που ανοίγεις την εφαρμογή.')}</p></details>`;
    }
    function banner() {
      const root = A.$('#today');
      A.$('#ckbar')?.remove();
      const Q = root ? asks().filter(o => !o.s.loose) : [];
      if (!Q.length) return;
      const box = document.createElement('div');
      box.id = 'ckbar';
      box.innerHTML =
        (booked(Q[0])
          ? `<div class="ckq"><p>${tr('Άλλαξε η ώρα σε τρένο με κράτηση. Έλεγξε με τον σιδηρόδρομο.')}</p><a class="btn small" href="#times">${tr('Δες τη διαφορά')}</a></div>`
          : question(Q[0])) +
        (Q.length > 1 ? `<a class="lnk" href="#times">${tr('Και άλλα')} ${Q.length - 1} ›</a>` : '');
      const at = root.querySelector('.dayhead');
      at ? at.after(box) : root.prepend(box);
    }
    function paint() {
      if (A.view === 'times') page();
      banner(); // (also while another screen is open: Today is not drawn again on the way back)
    }

    // ---------- the change, only when asked
    // the new time in a day of a trip (this one or a copy); rows stay in time order
    function place(d, r, s) {
      const t0 = A.mins(plain(r.t)),
        t1 = A.mins(s.dep);
      r.t = s.dep;
      if (s.arr)
        r.what = r.what.replace(
          /((?:άφιξη|arrives|arrival|arr\.?)\s*(?:περίπου\s*|~\s*)?)\d{1,2}[:.]\d{2}/i,
          `$1${s.arr}`
        );
      if (t0 != null && t1 != null) {
        const R = d.rows,
          i = R.indexOf(r);
        let j = i;
        while (j > 0 && A.mins(R[j - 1].t) != null && A.mins(R[j - 1].t) > t1) j--;
        if (j === i) while (j < R.length - 1 && A.mins(R[j + 1].t) != null && A.mins(R[j + 1].t) < t1) j++;
        R.splice(j, 0, R.splice(i, 1)[0]);
      }
    }
    function put(o) {
      const r = o.x.r,
        s = o.s;
      place(o.x.d, r, s);
      // the answer is known already: the new time was just read from the timetable
      const S = store();
      cache = null;
      S[keyOf({...o.x, r})] = {
        st: 'ok',
        sure: true,
        dep: s.dep,
        arr: s.arr,
        line: s.line,
        src: s.src,
        est: s.est,
        v: V,
        ts: s.ts
      };
      A.S.set('tc.times.' + A.curId, S);
    }
    function change(L) {
      if (!L.length) return;
      const u = A.undoable(() => L.forEach(put));
      cache = null;
      if (!u) return page();
      A.renderAll();
      page();
      A.toast(L.length === 1 ? `${tr('Έγινε')} ${L[0].s.dep}` : tr('Οι ώρες άλλαξαν'), {
        label: tr('Αναίρεση'),
        async run() {
          if (!(await A.undo(u))) return;
          cache = null;
          page();
        }
      });
    }

    // ---------- the same with the app closed: only trains that the simple question confirmed once, so that a change is a change
    function watch() {
      const P = window.Capacitor?.isNativePlatform?.() ? window.TCClock.plug('TCNative') : null;
      // (what the phone was asked to do before is taken back too)
      if (P?.watchTimes && TCServer.shut()) return void P.watchTimes({list: '[]'}).catch(() => {});
      if (!P?.watchTimes || !TCServer.base()) return;
      const now = TCClock.now(),
        on = A.S.get('tc.notif', {}).on;
      const L = !on
        ? []
        : window.TCTurn.each(t => {
            const S = store();
            return trains()
            .filter(x => x.w > now + DAY / 2 && S[keyOf(x)]?.sure)
            .slice(0, 25)
            .map(x => {
              const e = N().ends(x),
                at = [];
              for (let d = 1; d < 8; d++) at.push(x.w - d * DAY);
              for (let d = 14; d < 120; d += 7) at.push(x.w - d * DAY);
              const next = at.filter(t => t > now + 36e5).sort((a, b) => a - b);
              return {
                key: t.id + '~' + keyOf(x),
                own: TCServer.own(),
                url: TCServer.base() + TCServer.planUrl(x.r.from, x.r.to, x.w - 5 * MIN, 6, 'train'),
                dep: x.w,
                // the phone keeps a few alarms per train; opening the app sets the next ones
                at: next.slice(0, 8),
                title: `${tr('Άλλαξε η ώρα του τρένου;')} ${A.short(x.r.t)}`,
                body: `${A.dm(x.d.date)} · ${e.from} → ${e.to}. ${tr('Πάτα για να δεις τη νέα ώρα.')}`
              };
            });
          })
            .sort((a, b) => a.dep - b.dep)
            .slice(0, 25);
      // and one question a week: is the timetable of the first unpublished train out? (one notification, then the app looks at all)
      const u = on && window.TCTurn.each(t => {
        const S = store();
        return trains()
          .filter(x => x.w > now + DAY && S[keyOf(x)]?.st === 'unpub')
          .slice(0, 1)
          .map(x => ({w: x.w, r: x.r, key: 'out|' + t.id + '~' + keyOf(x)}));
      })[0];
      if (u)
        L.push({
          key: u.key,
          own: TCServer.own(),
          out: true,
          url: TCServer.base() + TCServer.planUrl(u.r.from, u.r.to, u.w - 5 * MIN, 6, 'train'),
          dep: u.w,
          at: Array.from({length: 10}, (_, i) => now + (i + 1) * 7 * DAY).filter(t => t < u.w),
          title: tr('Βγήκαν δρομολόγια για το ταξίδι σου'),
          body: tr('Πάτα για να δεις ποια τρένα συμφωνούν και ποια άλλαξαν.')
        });
      P.watchTimes({list: JSON.stringify(L)}).catch(() => {});
    }
    window.TCTimes = {
      // trains whose hour changed and wait for an answer
      changed: () => asks().length,
      // what is known about a row's time: {src, ts, est, arr}, only while it still says the time that was checked
      known(d, ri) {
        const x = trains().find(y => y.d === d && y.ri === ri),
          s = x && store()[keyOf(x)];
        return s && s.v === V && s.st === 'ok' ? s : null;
      },
      options,
      ask,
      title,
      nearDay,
      moment,
      late,
      // the last day with a timetable, as far as we know
      until: () => (win() ? plus(win().to, -1) : ''),
      tag: (d, ri) => {
        try {
          return tag(d, ri);
        } catch (e) {
          return '';
        }
      },
      sweep,
      km,
      day,
      estimate
    };
    return {
      init(api) {
        A = api;
        soon(5000);
        if (TCServer.shut()) setTimeout(watch, 4000);
        addEventListener('online', () => soon(3000));
        document.addEventListener('visibilitychange', () => !document.hidden && soon(3000));
      },
      views: {
        times() {
          page();
          soon(400);
        }
      },
      renew: watch,
      todayAfter: banner,
      notifs() {
        const n = A.S.get('tc.timesnew.' + A.curId, null);
        return n ? [{key: 'timesout' + n.at, title: n.title, body: n.body, at: new Date(n.at), view: 'times'}] : [];
      },
      all() {
        cache = null;
        soon();
      },
      saved() {
        cache = null;
        soon();
        watch();
      },
      click(t, ds) {
        const one = k => asks().filter(o => o.k === k);
        if (ds.ckyes) {
          change(one(ds.ckyes));
          return true;
        }
        if (ds.ckpick) {
          const k = t.closest('[data-k]').dataset.k;
          pick[k] = pick[k] === ds.ckpick ? '' : ds.ckpick;
          page();
          return true;
        }
        if (ds.act === 'ckall') {
          asks().forEach(o => (pick[o.k] = booked(o) || harm(o).length ? pick[o.k] || '' : 'new'));
          page();
          return true;
        }
        if (ds.act === 'cksave') {
          const Q = asks(),
            no = refused();
          Q.filter(o => pick[o.k] === 'keep').forEach(o => (no[o.k] = o.s.dep));
          A.S.set('tc.timesno.' + A.curId, no);
          const L = Q.filter(o => pick[o.k] === 'new' && !booked(o));
          pick = {};
          if (L.length) change(L);
          else {
            page();
            banner();
            A.done(tr('Αποθηκεύτηκε'));
          }
          return true;
        }
        if (ds.ckno) {
          const o = one(ds.ckno)[0],
            no = refused();
          if (o) no[o.k] = o.s.dep;
          A.S.set('tc.timesno.' + A.curId, no);
          const box = t.closest('.ckq');
          (window.TCMotion?.out || ((e, f) => f()))(box, () => {
            page();
            banner();
          });
          return true;
        }
        if (ds.act === 'cknow') {
          TCNet.run(tr('Ώρες τρένων'), p => sweep(true, p), {
            retry: () => A.$('[data-act=cknow]')?.click(),
            href: ''
          }).catch(() => {});
          return true;
        }
        return false;
      },
      removed(id) {
        A.S.del('tc.times.' + id);
        ['timesno', 'timeserr', 'timesnew'].forEach(k => A.S.del(`tc.${k}.${id}`));
      },
      _test: {watch, change, harm, judge, journeys, check, wrong, said, links, asks, trainsNow: trains, keyOf, sweepAll: sweep, page}
    };
  })()
);

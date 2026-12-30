/* Dromolo — on the train:
   · «Βαγόνι» (#onboard): the next stops with their times, «you get off at the 3rd stop», a notification 10′ before;
     where you are comes from the GPS projected on the route of the map (or from the clock, without GPS).
     Stops come from the open timetables (f-server.js) and are kept on the phone (tc.stops.<id>) for offline use.
   · What you see from the window: Wikipedia places along the route (lakes, mountains, castles, towns), with «in 12′, on the
     right» — fetched once before leaving (tc.win.<id>).
   · Changing trains: the margin of every connection and how big the station is, with what to do (Today + #onboard).
   · «Will I make it?»: on #next, the walk to the station from the GPS against the departure, a live bar that turns red. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const KEEP = ['waterbody', 'mountain', 'landmark', 'river', 'isle', 'glacier', 'pass', 'forest'];
    let A,
      sel = null,
      watch = null,
      pos = null,
      busy = false,
      err = '',
      board = null, // what is shown while stops and sights come: {el, stop}
      tried = {}, // key → when it was last asked for by itself
      mk = {watch: null, pos: null};
    const plain = s => A.plain(s);
    const KEY = x => x.d.date + '|' + x.ri;
    const store = k => A.S.get(`tc.${k}.${A.curId}`, {});
    const put = (k, key, v) => {
      const o = store(k);
      o[key] = v;
      A.S.set(`tc.${k}.${A.curId}`, o);
    };
    const N = () => window.TCX.find(x => x._test?.ends)?._test;
    const ll = p => (p && typeof p === 'object' && p.lat != null && p.lon != null ? {lat: +p.lat, lon: +p.lon} : null);
    const km = (a, b) => window.TCTimes.km(a, b);
    const hm = (ms, tz) => {
      try {
        return new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
          ...(tz ? {timeZone: tz} : {})
        }).format(new Date(ms));
      } catch (e) {
        return new Date(ms).toTimeString().slice(0, 5);
      }
    };
    const mins = ms => Math.round(ms / 6e4);
    const inMin = ms => {
      const m = mins(ms);
      if (m <= 0) return tr('τώρα');
      if (m < 60) return `${tr('σε')} ${m}′`;
      if (m >= 2880) return tr('σε {n} μέρες').replace('{n}', Math.floor(m / 1440));
      return `${tr('σε')} ${Math.floor(m / 60)}${tr('ω')} ${String(m % 60).padStart(2, '0')}′`;
    };
    const ARR =
      /(?:άφιξη|φτάνεις|arr(?:ival|\.)?|ankunft|arrivée|llegada|arrivo)\s*(?:στις|at|um|à|a las|alle)?\s*~?(\d{1,2})[:.](\d{2})/i;

    // ---------- the trains, their path, stops and arrival
    function trains() {
      return (N()?.list() || []).filter(x => x.mode === 'train');
    }
    function current() {
      const L = trains(),
        now = TCClock.now();
      if (!L.length) return null;
      if (sel) {
        const x = L.find(y => KEY(y) === sel);
        if (x) return x;
      }
      // the train you are on (left, not yet arrived) or the next one
      const on = L.filter(x => x.w <= now + 20 * 6e4 && arrMs(x) > now);
      return on[on.length - 1] || L.find(x => x.w > now) || L[L.length - 1];
    }
    function arrMs(x) {
      const S = store('stops')[KEY(x)];
      if (S?.stops?.length) return S.stops[S.stops.length - 1].arr;
      const m = ARR.exec(plain(x.r.what) + ' ' + plain(x.r.how));
      const dep = A.mins(x.r.t);
      if (m) {
        let a = +m[1] * 60 + +m[2];
        if (a < dep) a += 1440;
        return x.w + (a - dep) * 6e4;
      }
      const nx = x.d.rows
        .slice(x.ri + 1)
        .map(r => A.mins(r.t))
        .find(v => v != null && v > dep);
      return nx != null ? x.w + (nx - dep) * 6e4 : x.w + 2 * 3600e3;
    }
    function path(x, routed) {
      const L = window.TCMap?.legs(A.T) || [];
      const l = L.find(y => y.di === x.di && y.ri === x.ri && y.path && (!routed || y.routed));
      return l ? l.path.map(p => ({lon: p[0], lat: p[1]})) : null;
    }
    function cum(P) {
      const c = [0];
      for (let i = 1; i < P.length; i++) c.push(c[i - 1] + km(P[i - 1], P[i]));
      return c;
    }
    function along(P, C, p) {
      let b = 0,
        bd = 1e9;
      P.forEach((q, i) => {
        const d = km(q, p);
        if (d < bd) {
          bd = d;
          b = i;
        }
      });
      return {k: C[b], off: bd, i: b};
    }
    // ---------- fetch stops and window sights (Wikipedia) for a train, keep them
    async function prepare(x, step) {
      let stops = [],
        bad = null;
      // no timetable to ask (Google Play, for now): the line of the map, or nothing
      if (TCServer.shut()) {
        if (!path(x, true)) throw Object.assign(new Error(tr('Δεν έχω τη γραμμή αυτού του τρένου στον χάρτη.')), {none: true});
        return void (await fetchSights(x, [], step));
      }
      try {
        stops = await fetchStops(x);
        step?.(0.1);
      } catch (e) {
        // without a timetable the line of the map is enough for what is seen from the window
        if (!path(x, true)) throw e;
        bad = e;
      }
      await fetchSights(x, stops, step);
      if (bad) throw bad;
    }
    async function fetchStops(x) {
      const e = N().ends(x),
        a = ll(x.r.from),
        b = ll(x.r.to);
      const geo = async n => {
        const s = (await TCServer.find(n, {station: true}))[0];
        return s ? {lat: s.lat, lon: s.lon} : null;
      };
      const A1 = a || (e.from && (await geo(e.from))),
        B1 = b || (e.to && (await geo(e.to)));
      if (!A1 || !B1) throw new Error(tr('Δεν βρέθηκε ο σταθμός στα δεδομένα δρομολογίων.'));
      const j = await TCServer.plan(A1, B1, x.w - 10 * 6e4, {n: 5, mode: x.mode || x.r.mode || ''});
      const its = (j.itineraries || [])
        .map(I => ({I, legs: I.legs.filter(l => l.mode !== 'WALK')}))
        .filter(z => z.legs.length);
      its.sort(
        (p, q) =>
          Math.abs(new Date(p.legs[0].startTime) - x.w) - Math.abs(new Date(q.legs[0].startTime) - x.w) ||
          p.legs.length - q.legs.length
      );
      const best = its[0],
        name = l => (TCServer.own() ? TCTimes.title(l) : l.routeShortName || l.displayName || '');
      // another train of the day is not this one
      if (!best || Math.abs(new Date(best.legs[0].startTime) - x.w) > 90 * 6e4)
        throw Object.assign(new Error(tr('Το δρομολόγιο αυτού του τρένου δεν υπάρχει ακόμα στα ανοιχτά δεδομένα.')), {none: true});
      const stops = [];
      best.legs.forEach((l, li) => {
        const add = (s, arr, dep, change) =>
          stops.push({
            name: s.name,
            lat: s.lat,
            lon: s.lon,
            arr: arr ? +new Date(arr) : null,
            dep: dep ? +new Date(dep) : null,
            track: s.track || s.scheduledTrack || '',
            tz: s.tz || '',
            imp: s.importance ?? null,
            change: !!change,
            line: name(l)
          });
        if (!li) add(l.from, null, l.startTime);
        (l.intermediateStops || []).forEach(s => add(s, s.arrival, s.departure));
        add(l.to, l.endTime, best.legs[li + 1]?.startTime || null, li < best.legs.length - 1);
      });
      put('stops', KEY(x), {
        stops,
        ts: TCClock.real(),
        lines: best.legs.map(name).filter(Boolean)
      });
      return stops;
    }
    // sights along the line
    async function fetchSights(x, stops, step) {
      const P = path(x, true) || stops.map(s => ({lat: s.lat, lon: s.lon})),
        C = cum(P),
        total = C[C.length - 1] || 1,
        seen = new Set(),
        out = [];
      const samples = [];
      for (let k = 5; k < total; k += 18) {
        const i = Math.max(
            1,
            C.findIndex(c => c >= k)
          ),
          f = (k - C[i - 1]) / Math.max(1e-6, C[i] - C[i - 1]);
        samples.push({
          lat: +(P[i - 1].lat + (P[i].lat - P[i - 1].lat) * f).toFixed(4),
          lon: +(P[i - 1].lon + (P[i].lon - P[i - 1].lon) * f).toFixed(4)
        });
      }
      // three places of the line at a time; step(part) as they come
      const todo = samples.slice(0, 40),
        n = todo.length;
      let did = 0,
        lost = 0;
      const one = async s => {
        try {
          const lang = A.LANG === 'el' ? 'el' : 'en';
          for (const wl of [lang, 'en']) {
            const g = await (
              await TCNet.fetch(
                `${(window.TCCfg?.first('wikipedia') || 'https://{lang}.wikipedia.org/w/api.php').replace('{lang}', wl)}?action=query&list=geosearch&gscoord=${s.lat}%7C${s.lon}&gsradius=10000&gslimit=12&gsprop=type%7Cdim&format=json&origin=*`
              )
            ).json();
            (g.query?.geosearch || [])
              .filter(p => KEEP.includes(p.type) || (p.type === 'city' && (p.dim || 0) >= 20000))
              .forEach(p => {
                if (seen.has(p.title.toLowerCase())) return;
                seen.add(p.title.toLowerCase());
                const at = along(P, C, p);
                if (at.off > 12) return;
                // side: sign of the cross product of the line direction and the place
                const q0 = P[Math.max(0, at.i - 1)],
                  q1 = P[Math.min(P.length - 1, at.i + 1)];
                const cr = (q1.lon - q0.lon) * (p.lat - q0.lat) - (q1.lat - q0.lat) * (p.lon - q0.lon);
                out.push({
                  t: p.title,
                  type: p.type,
                  k: Math.round(at.k * 10) / 10,
                  side: cr > 0 ? 'L' : 'R',
                  lang: wl,
                  lat: p.lat,
                  lon: p.lon
                });
              });
            if (wl === lang && (g.query?.geosearch || []).length >= 3) break;
          }
        } catch (e) {
          lost++;
        }
        step?.(0.1 + (0.9 * ++did) / n);
      };
      const work = async () => {
        while (todo.length) await one(todo.shift());
      };
      await Promise.all([work(), work(), work()]);
      // nobody answered: that is not «nothing to see»
      if (n && lost === n) throw new Error(tr('Η Wikipedia δεν απαντά.'));
      out.sort((p, q) => p.k - q.k);
      put('win', KEY(x), {list: out.slice(0, 60), total, ts: TCClock.real()});
    }
    // ---------- where am I on this train
    function progress(x) {
      const S = store('stops')[KEY(x)],
        arr = arrMs(x),
        now = TCClock.now();
      let frac = Math.min(1, Math.max(0, (now - x.w) / Math.max(1, arr - x.w))),
        how = 'time';
      const P = path(x);
      if (pos && P) {
        const C = cum(P),
          at = along(P, C, pos);
        if (at.off < 3) {
          frac = at.k / (C[C.length - 1] || 1);
          how = 'gps';
        }
      }
      let next = null,
        idx = -1;
      if (S?.stops) {
        if (how === 'gps') {
          const C = cum(S.stops),
            tot = C[C.length - 1] || 1;
          idx = C.findIndex(c => c / tot > frac + 0.002);
        } else idx = S.stops.findIndex(s => (s.arr || s.dep) > now);
        next = S.stops[idx] || null;
      }
      return {frac, how, idx, next, arr, S};
    }
    // ---------- connections of a day: margin and station
    const BIG =
      /hbf|hauptbahnhof|centrale|termini|gare de |gare du |gare d'|sants|atocha|chamart|keleti|hl\.? ?n|hl\.? ?st|zürich hb|santa lucia|st[- ]charles|part[- ]dieu|porta nuova|central|centraal|główny|glavni/i;
    function transfers(d) {
      const di = A.T.days.indexOf(d),
        L = trains().filter(x => x.di === di),
        out = [];
      for (let i = 0; i + 1 < L.length; i++) {
        const a = L[i],
          b = L[i + 1],
          arr = arrMs(a),
          gap = mins(b.w - arr);
        if (gap > 180 || gap < -30) continue;
        const e = N().ends(a),
          stA = store('stops')[KEY(a)]?.stops,
          last = stA?.[stA.length - 1];
        const big = (last?.imp ?? 0) > 0.6 || BIG.test(e.to || '');
        const tz = window.TCTime?.zone(b.di, b.ri),
          pfB = store('stops')[KEY(b)]?.stops?.[0]?.track,
          pfA = last?.track;
        const lvl = gap < 5 ? 'bad' : gap < (big ? 12 : 7) ? 'tight' : 'ok';
        const tip =
          lvl === 'bad'
            ? tr('Πολύ σφιχτό: δες εναλλακτικό τρένο από τώρα (Plan B). Κάτσε στο βαγόνι κοντά στην έξοδο.')
            : lvl === 'tight'
              ? big
                ? tr(
                    'Μεγάλος σταθμός: κάτσε στη μέση του τρένου, κατέβα πρώτος και ακολούθησε τις πινακίδες για την αποβάθρα.'
                  )
                : tr('Λίγος χρόνος: έχε έτοιμο το σακίδιο πριν φτάσεις.')
              : big
                ? tr('Άνετα· στους μεγάλους σταθμούς η αλλαγή αποβάθρας θέλει 5–10′.')
                : tr('Άνετα.');
        out.push({
          a,
          b,
          gap,
          big,
          lvl,
          tip,
          at: e.to || last?.name || '',
          arr: hm(arr, tz),
          dep: A.short(b.r.t),
          pf: pfB,
          pfA
        });
      }
      return out;
    }
    // ---------- will I make it to the station?
    function makeIt(x) {
      const st = ll(x.r.from);
      if (!st)
        return `<p class="muted">${tr('Δεν ξέρω πού είναι ο σταθμός (λείπουν συντεταγμένες). Άνοιξε τον χάρτη μία φορά με internet.')}</p>`;
      if (!mk.pos) return `<p class="muted">${tr('Ψάχνω τη θέση σου…')}</p>`;
      const d = km(mk.pos, st),
        walk = Math.ceil((d * 1.25) / 0.075) + 3,
        left = mins(x.w - TCClock.now()),
        spare = left - walk;
      const p = Math.max(0, Math.min(100, (walk / Math.max(1, left)) * 100));
      return `<div class="mkb ${spare < 0 ? 'late' : spare < 5 ? 'tight' : ''}"><div class="mkh"><b>${spare < 0 ? tr('Δεν προλαβαίνεις με τα πόδια') : spare < 5 ? tr('Φύγε τώρα') : tr('Προλαβαίνεις')}</b><span>${d.toFixed(1)} km · ~${walk}′ ${tr('περπάτημα')} · ${tr('το τρένο')} ${inMin(x.w - TCClock.now())}</span></div><div class="mkbar"><i style="width:${p.toFixed(0)}%"></i></div>
      <p class="muted">${spare >= 0 ? `${tr('Φύγε το αργότερο')} ${hm(x.w - walk * 6e4, window.TCTime?.zone(x.di, x.ri))}` : tr('Πάρε ταξί ή συγκοινωνία, ή δες το Plan B.')}</p></div>`;
    }
    function mkStart() {
      if (mk.watch != null || !navigator.geolocation) return;
      mk.watch = navigator.geolocation.watchPosition(
        p => {
          mk.pos = {lat: p.coords.latitude, lon: p.coords.longitude};
          const el = A.$('#mkbox');
          const x = N()?.next().x;
          if (el && x) el.innerHTML = makeIt(x);
        },
        () => {},
        {enableHighAccuracy: true, maximumAge: 20000, timeout: 60000}
      );
    }
    function mkStop() {
      if (mk.watch != null) navigator.geolocation.clearWatch(mk.watch);
      mk.watch = null;
      mk.pos = null;
    }
    // ---------- stops and sights come by themselves when the screen opens
    const lacks = x => !store('stops')[KEY(x)] || !store('win')[KEY(x)];
    async function load(x) {
      if (busy || !x) return;
      const k = KEY(x),
        id = A.curId;
      tried[id + k] = TCClock.real();
      busy = true;
      err = '';
      const el = document.createElement('div');
      board = {
        el,
        stop: A.aiWriting(el, tr('Κατεβάζω στάσεις και αξιοθέατα…'), [
          tr('Βρίσκω το τρένο σου…'),
          tr('Γράφω τις στάσεις…')
        ])
      };
      render();
      try {
        await prepare(x, v => {
          if (v <= 0.1) render(); // the stops are here
          board?.stop.phase(v, tr('Ψάχνω τι φαίνεται από το παράθυρο…'));
        });
      } catch (e) {
        if (A.curId === id) err = TCNet.why(e);
      } finally {
        board.stop();
        board = null;
        busy = false;
        const y = A.curId === id && A.T && current();
        render();
        // another train was chosen meanwhile
        if (y && KEY(y) !== k) auto();
      }
    }
    function auto() {
      const x = A.T && current();
      if (!x || busy || A.over() || navigator.onLine === false || A.view !== 'onboard') return;
      const k = A.curId + KEY(x);
      err = '';
      if (lacks(x) && TCClock.real() - (tried[k] || 0) > 10 * 6e4) load(x);
    }
    function render() {
      const el = A.$('#onbody');
      if (!el || !A.T) return;
      const x = current();
      // (what was kept while they travelled is still there to look at)
      if (A.over() && (!x || lacks(x))) {
        el.innerHTML = `<div class="pad"><p>${tr('Το ταξίδι τελείωσε. Δεν υπάρχει τρένο μπροστά σου.')}</p></div>`;
        return;
      }
      if (!x) {
        el.innerHTML = `<div class="pad"><p class="muted">${tr('Δεν υπάρχουν τρένα στο πρόγραμμα.')}</p></div>`;
        return;
      }
      const e = N().ends(x),
        P = progress(x),
        W = store('win')[KEY(x)],
        tz = window.TCTime?.zone(x.di, x.ri),
        now = TCClock.now(),
        L = trains();
      const stops = P.S?.stops || [],
        getOff = stops.length - 1,
        left = P.idx >= 0 ? getOff - P.idx + 1 : null;
      const speed = W?.total ? W.total / Math.max(1, (P.arr - x.w) / 6e4) : null,
        doneK = W?.total ? P.frac * W.total : 0;
      const sights = (W?.list || []).filter(s => s.k >= doneK - 1).slice(0, 8);
      const notif = A.S.get('tc.offalarm', {})[KEY(x)];
      el.innerHTML = `<div class="pad"><label class="fl"><span>${tr('Τρένο')}</span><select id="onsel">${L.map(y => `<option value="${KEY(y)}" ${KEY(y) === KEY(x) ? 'selected' : ''} ${A.opt({t: A.short(y.r.t), date: y.d.date, a: N().ends(y).from, b: N().ends(y).to})}>${A.dm(y.d.date)} ${A.short(y.r.t)} · ${A.esc((N().ends(y).from || '') + ' → ' + (N().ends(y).to || ''))}</option>`).join('')}</select></label></div>
      <div class="onh"><div class="onr"><span class="t">${A.esc(A.short(x.r.t).split(/[–-]/)[0])}</span><b>${A.esc(e.from)}</b></div><div class="ontrack"><i style="width:${(P.frac * 100).toFixed(1)}%"></i><em style="left:${(P.frac * 100).toFixed(1)}%"></em></div><div class="onr"><span class="t">${hm(P.arr, tz)}</span><b>${A.esc(e.to)}</b></div>
        <p class="muted">${P.how === 'gps' ? tr('Θέση από GPS πάνω στη διαδρομή') : tr('Θέση από το ρολόι')} · ${now < x.w ? tr('φεύγει') + ' ' + inMin(x.w - now) : now > P.arr ? tr('έφτασε') : tr('φτάνεις') + ' ' + inMin(P.arr - now)}</p>
        <div class="btns"><button class="btn small" type="button" data-act="ongps">${watch != null ? tr('GPS: ανοιχτό') : tr('Θέση με GPS')}</button><button class="btn small" type="button" data-act="onalarm" ${notif ? 'aria-pressed="true"' : ''}>${window.TCPlat.web ? (notif ? tr('Θα σου το θυμίσω 10′ πριν') : tr('Θύμισέ μου 10′ πριν κατέβω')) : notif ? tr('Θα σε ειδοποιήσω 10′ πριν') : tr('Ειδοποίησέ με 10′ πριν κατέβω')}</button></div>${window.TCPlat.web ? `<p class="muted" data-webrem>${ONLYOPEN()}</p>` : ''}</div>
      ${board ? '<div class="pad" data-board></div>' : ''}
      ${miniMap(x, P)}
      ${
        stops.length
          ? `<div class="sec"><h3>${left != null && left > 0 ? `${tr('Κατεβαίνεις σε')} ${left} ${left === 1 ? tr('στάση') : tr('στάσεις')}` : tr('Στάσεις')}</h3><ol class="onst">${stops.map((s, i) => `<li class="${i < P.idx ? 'past' : i === P.idx ? 'next' : ''}${i === getOff ? ' off' : ''}${s.change ? ' chg' : ''}"><span class="t">${s.arr || s.dep ? hm(s.arr || s.dep, s.tz || tz) : ''}</span><span class="n">${A.esc(s.name)}${s.change ? ` <small>${tr('αλλαγή')}${s.track ? ' · ' + tr('αποβάθρα') + ' ' + A.esc(s.track) : ''}</small>` : ''}${i === getOff ? ` <small>${tr('κατεβαίνεις')}</small>` : ''}</span></li>`).join('')}</ol></div>`
          : board
            ? ''
            : `<div class="pad"><p class="muted">${navigator.onLine === false ? tr('Χωρίς internet: οι στάσεις και τα αξιοθέατα κατεβαίνουν μόνα τους μόλις συνδεθείς.') : A.esc(err) || tr('Δεν έχω στάσεις για αυτό το τρένο.')}</p></div>`
      }
      ${TCServer.shut() ? '' : snapBox(x, P)}
      <div class="sec"><h3>${tr('Από το παράθυρο')}</h3>${
        sights.length
          ? `<ul class="win">${sights
              .map(s => {
                const m = speed ? Math.max(0, Math.round((s.k - doneK) / speed)) : null;
                return `<li><span class="t">${m != null ? (m <= 1 ? tr('τώρα') : m + '′') : Math.round(s.k) + ' km'}</span><a href="https://${s.lang}.wikipedia.org/wiki/${encodeURIComponent(s.t)}" target="_blank" rel="noopener" data-net>${A.esc(s.t)}</a><b class="side">${s.side === 'L' ? tr('αριστερά') : tr('δεξιά')}</b></li>`;
              })
              .join(
                ''
              )}</ul><p class="muted">${tr('Αριστερά/δεξιά ως προς την κατεύθυνση του τρένου. Από τη Wikipedia.')}</p><div class="btns"><button class="btn small" type="button" data-act="onwin" ${A.S.get('tc.winalarm', {})[KEY(x)] ? 'aria-pressed="true"' : ''}>${window.TCPlat.web ? (A.S.get('tc.winalarm', {})[KEY(x)] ? tr('Θα σου θυμίζω τη θέα') : tr('Θύμισέ μου λίγο πριν από κάθε θέα')) : A.S.get('tc.winalarm', {})[KEY(x)] ? tr('Θα σε ειδοποιώ για τη θέα') : tr('Ειδοποίησέ με λίγο πριν από κάθε θέα')}</button></div>`
          : W
            ? `<p class="muted">${tr('Τίποτα σημαντικό κοντά στη γραμμή.')}</p>`
            : board
              ? ''
              : `<p class="muted">${tr('Δεν έχουν κατέβει ακόμα.')}</p>`
      }</div>
      <div class="pad"><div class="btns"><button class="btn" type="button" data-act="onprep" data-net ${busy ? 'disabled' : ''}>${busy ? tr('Κατεβάζω…') : lacks(x) ? tr('Δοκίμασε ξανά') : TCServer.shut() ? tr('Ανανέωση') : tr('Ανανέωση στάσεων')}</button><button class="btn" type="button" data-act="onprepall" data-net ${busy ? 'disabled' : ''}>${tr('Για όλα τα τρένα του ταξιδιού')}</button></div>${err && stops.length ? `<p class="muted">${A.esc(err)}</p>` : ''}${TCServer.shut() ? '' : `<p class="muted">${tr('Ώρες από τα ανοιχτά δεδομένα των σιδηροδρόμων.')} <a class="btn small" href="#sources">${tr('Πηγές')}</a></p>`}</div>`;
      // the same board goes on through every redraw
      if (board) el.querySelector('[data-board]')?.append(board.el);
    }
    async function prepAll(step) {
      busy = true;
      err = '';
      render();
      const L = trains().filter(y => y.w > TCClock.now() - 864e5),
        have = store('stops'),
        sights = store('win'),
        todo = L.filter(x => (!have[KEY(x)] && !TCServer.shut()) || !sights[KEY(x)]),
        id = A.curId;
      let n = L.length - todo.length;
      const work = async p => {
        let fail = 0;
        for (const x of todo) {
          const e = N().ends(x),
            tell = v => (step || p)((n + v) / Math.max(1, L.length), `${n + 1}/${L.length} · ${e.from} → ${e.to}`);
          tell(0);
          try {
            await prepare(x, tell);
            n++;
          } catch (e) {
            // a timetable that is not out yet, or a train that is not in it: nothing went wrong, and pressing again does not help
            if (e.unpub || e.none) n++;
            else fail++;
          }
          if (A.curId !== id) return;
        }
        if (fail) throw new Error(trn(fail, tr('{n} από {x} δεν κατέβηκε'), tr('{n} από {x} δεν κατέβηκαν'), {x: L.length}));
      };
      try {
        await (step ? work() : TCNet.run(tr('Στάσεις και αξιοθέατα'), work, {retry: () => prepAll()}));
        if (!step) A.toast(`${trn(n, tr('Έτοιμο'), tr('Έτοιμα'))}: ${n} ${trn(n, tr('τρένο'), tr('τρένα'))}`);
      } catch (e) {
        if (step) throw e;
      } finally {
        busy = false;
        err = '';
        render();
      }
    }
    // in a browser nothing can ring while the app is closed: the reminders are shown inside the app, and the screen says so
    const ONLYOPEN = () =>
      tr('Η υπενθύμιση δουλεύει μόνο όσο η εφαρμογή είναι ανοιχτή στην οθόνη. Βάλε και ξυπνητήρι στο Ρολόι.');
    const REM = 'tc.webrem';
    const remind = L => A.S.set(REM, A.S.get(REM, []).concat(L));
    const forget = ids =>
      A.S.set(
        REM,
        A.S.get(REM, []).filter(r => !ids.includes(r.id))
      );
    function remTick() {
      if (window.TCPlat.native || document.hidden) return;
      const L = A.S.get(REM, []),
        now = TCClock.now(),
        due = L.filter(r => r.at <= now);
      if (!due.length) return;
      A.S.set(
        REM,
        L.filter(r => r.at > now)
      );
      const r = due.filter(r => r.until > now).pop(); // (one that is too late says nothing)
      if (r?.stay) A.choose(r.title, r.body, [['ok', tr('Κατάλαβα')]]);
      else if (r) A.toast(r.title);
    }
    function alarm(x) {
      const LN = window.TCClock.plug('LocalNotifications'),
        M = A.S.get('tc.offalarm', {}),
        k = KEY(x);
      if (M[k]) {
        delete M[k];
        A.S.set('tc.offalarm', M);
        LN?.cancel({notifications: [{id: 7000 + (Math.abs(hash(k)) % 900)}]}).catch(() => {});
        forget([7000 + (Math.abs(hash(k)) % 900)]);
        render();
        return;
      }
      const at = arrMs(x) - 10 * 6e4;
      if (at < TCClock.now()) {
        A.toast(tr('Φτάνεις σε λιγότερο από 10′.'));
        return;
      }
      M[k] = at;
      A.S.set('tc.offalarm', M);
      if (window.TCPlat.web) {
        remind([
          {
            id: 7000 + (Math.abs(hash(k)) % 900),
            at,
            until: arrMs(x),
            stay: 1,
            title: `${tr('Σε 10′ κατεβαίνεις')}: ${N().ends(x).to}`,
            body: tr('Μάζεψε τα πράγματά σου.')
          }
        ]);
        A.toast(ONLYOPEN());
        render();
        return;
      }
      LN?.schedule({
        notifications: [
          {
            id: 7000 + (Math.abs(hash(k)) % 900),
            title: `${tr('Σε 10′ κατεβαίνεις')}: ${N().ends(x).to}`,
            body: tr('Μάζεψε τα πράγματά σου.'),
            channelId: 'trip',
            smallIcon: 'ic_stat_trip',
            schedule: {at: new Date(at), allowWhileIdle: true}
          }
        ]
      }).catch(() => {});
      A.done(tr('Θα σε ειδοποιήσω 10′ πριν'));
      render();
    }
    const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
    // the exact times of the timetable into the plan («~11:00» → «11:04», arrival written in), with undo
    function snapTimes(x) {
      const S = store('stops')[KEY(x)]?.stops;
      if (!S?.length) return null;
      const tz = window.TCTime?.zone(x.di, x.ri),
        dep = S[0].dep ? hm(S[0].dep, S[0].tz || tz) : null,
        arr = S[S.length - 1].arr ? hm(S[S.length - 1].arr, S[S.length - 1].tz || tz) : null;
      const cur = plain(x.r.t).replace('~', ''),
        m = ARR.exec(plain(x.r.what) + ' ' + plain(x.r.how)),
        curArr = m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
      const changed = (dep && (dep !== cur || /~/.test(x.r.t))) || (arr && arr !== curArr);
      return changed ? {dep, arr, cur, curArr} : null;
    }
    function snapBox(x) {
      const s = snapTimes(x);
      if (!s) return '';
      return `<div class="sec snap"><h3>${tr('Ακριβείς ώρες από το δρομολόγιο')}</h3><p>${tr('Αναχώρηση')} <b>${A.esc(s.dep || s.cur)}</b>${s.cur && s.dep !== s.cur ? ` <small>(${tr('στο πρόγραμμα')} ${A.esc(x.r.t)})</small>` : ''}${s.arr ? ` · ${tr('άφιξη')} <b>${A.esc(s.arr)}</b>${s.curArr && s.curArr !== s.arr ? ` <small>(${tr('στο πρόγραμμα')} ${A.esc(s.curArr)})</small>` : ''}` : ''}</p>
      <div class="btns"><button class="btn small pri" type="button" data-act="onsnap">${tr('Εφάρμοσε στο πρόγραμμα')}</button></div></div>`;
    }
    function applySnap(x) {
      const s = snapTimes(x);
      if (!s) return;
      const u = A.undoable(() => writeSnap(x, s));
      if (!u) return;
      A.renderAll();
      sel = null;
      render();
      A.done(tr('Οι ώρες μπήκαν στο πρόγραμμα'), {label: tr('Αναίρεση'), run: () => A.undo(u).then(ok => ok && render())});
    }
    function writeSnap(x, s) {
      const d = A.T.days[x.di],
        r = d.rows[x.ri];
      if (s.dep) r.t = s.dep;
      if (s.arr) {
        const h = plain(r.how);
        r.how = ARR.test(h)
          ? h.replace(ARR, `${tr('Άφιξη')} ${s.arr}`)
          : [`${tr('Άφιξη')} ${s.arr}.`, h].filter(Boolean).join(' ');
      }
      d.rows.sort((a, b) => (A.mins(a.t) ?? 9999) - (A.mins(b.t) ?? 9999));
    }
    // a small drawing of the line: path, stops, and you
    function miniMap(x, P) {
      const S = P.S?.stops || [],
        path0 = path(x) || S.map(s => ({lat: s.lat, lon: s.lon}));
      if (path0.length < 2) return '';
      const la = path0.map(p => p.lat),
        lo = path0.map(p => p.lon),
        mx = Math.cos((((Math.min(...la) + Math.max(...la)) / 2) * Math.PI) / 180);
      const W = 340,
        H = 150,
        pad = 14,
        x0 = Math.min(...lo) * mx,
        x1 = Math.max(...lo) * mx,
        y0 = Math.min(...la),
        y1 = Math.max(...la);
      const k = Math.min((W - 2 * pad) / Math.max(1e-6, x1 - x0), (H - 2 * pad) / Math.max(1e-6, y1 - y0));
      const X = p => (pad + (p.lon * mx - x0) * k + (W - 2 * pad - (x1 - x0) * k) / 2).toFixed(1),
        Y = p => (pad + (y1 - p.lat) * k + (H - 2 * pad - (y1 - y0) * k) / 2).toFixed(1);
      const C = cum(path0),
        tot = C[C.length - 1] || 1,
        at = P.frac * tot;
      let i = C.findIndex(c => c >= at);
      if (i <= 0) i = 1;
      const f = (at - C[i - 1]) / Math.max(1e-6, C[i] - C[i - 1]),
        me = {
          lat: path0[i - 1].lat + (path0[i].lat - path0[i - 1].lat) * f,
          lon: path0[i - 1].lon + (path0[i].lon - path0[i - 1].lon) * f
        };
      const step = Math.max(1, Math.floor(path0.length / 300)),
        pts = path0.filter((_, j) => j % step === 0 || j === path0.length - 1);
      return `<div class="minimap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${tr('Χάρτης της γραμμής')}"><polyline points="${pts.map(p => X(p) + ',' + Y(p)).join(' ')}" class="ml"/>${S.map((s, j) => `<rect x="${X(s) - 3}" y="${Y(s) - 3}" width="6" height="6" class="${j === S.length - 1 ? 'end' : ''}"/>`).join('')}<circle cx="${X(me)}" cy="${Y(me)}" r="6" class="me"/></svg></div>`;
    }
    // a notification shortly before each sight, from the timetable
    function winAlarms(x) {
      const LN = window.TCClock.plug('LocalNotifications'),
        M = A.S.get('tc.winalarm', {}),
        k = KEY(x),
        W = store('win')[k];
      const ids = (W?.list || []).slice(0, 12).map((_, i) => 7500 + (Math.abs(hash(k + i)) % 400));
      if (M[k]) {
        delete M[k];
        A.S.set('tc.winalarm', M);
        LN?.cancel({notifications: ids.map(id => ({id}))}).catch(() => {});
        forget(ids);
        render();
        return;
      }
      if (!W?.list?.length) {
        A.toast(tr('Κατέβασε πρώτα στάσεις και αξιοθέατα.'));
        return;
      }
      const arr = arrMs(x),
        dur = arr - x.w,
        now = TCClock.now();
      const N = W.list
        .slice(0, 12)
        .map((s, i) => ({id: ids[i], at: x.w + dur * (s.k / W.total) - 2 * 6e4, s}))
        .filter(n => n.at > now + 30e3);
      if (window.TCPlat.web)
        remind(
          N.map(n => ({
            id: n.id,
            at: n.at,
            until: n.at + 3 * 6e4,
            title: `${tr('Σε 2′')} ${n.s.side === 'L' ? tr('αριστερά') : tr('δεξιά')}: ${n.s.t}`
          }))
        );
      LN?.schedule({
        notifications: N.map(n => ({
          id: n.id,
          title: `${tr('Σε 2′')} ${n.s.side === 'L' ? tr('αριστερά') : tr('δεξιά')}: ${n.s.t}`,
          body: tr('Από το παράθυρο'),
          channelId: 'trip',
          smallIcon: 'ic_stat_trip',
          schedule: {at: new Date(n.at), allowWhileIdle: true}
        }))
      }).catch(() => {});
      M[k] = 1;
      A.S.set('tc.winalarm', M);
      A.toast(window.TCPlat.web ? ONLYOPEN() : `${N.length} ${trn(N.length, tr('ειδοποίηση θέας'), tr('ειδοποιήσεις θέας'))}`);
      render();
    }
    // with Wi-Fi, quietly prepare the trains of the next 36 hours (once every 6 hours)
    async function autoPrep() {
      if (!A.T || !navigator.onLine || busy || TCClock.on) return;
      if (TCNet.wifi() === false || !A.S.get('tc.auto', true)) return;
      const last = A.S.get('tc.autoprep.' + A.curId, 0);
      if (TCClock.real() - last < 6 * 3600e3) return;
      A.S.set('tc.autoprep.' + A.curId, TCClock.real());
      const have = store(TCServer.shut() ? 'win' : 'stops'),
        now = TCClock.now();
      for (const x of trains().filter(y => y.w > now && y.w < now + 36 * 3600e3 && !have[KEY(y)])) {
        try {
          await prepare(x);
        } catch (e) {}
      }
    }
    window.TCOnboard = {prepAll: step => prepAll(step), prepare: x => prepare(x), trains: () => trains(),
      // what can be downloaded now for a train: 0 nothing, 1 something. A timetable that is not out yet does not count
      lacks: x => {
        const e = TCTimes.late(x.d.date),
          k = KEY(x);
        if (TCServer.shut()) return !store('win')[k] && !!path(x, true);
        return !store('stops')[k] && !(e && (store('win')[k] || !path(x, true)));
      },
      waits: x => !store('stops')[KEY(x)] && TCTimes.late(x.d.date)
    };
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          if (e.target.id === 'onsel') {
            sel = e.target.value;
            render();
            auto();
          }
        });
        setInterval(() => {
          if (A.view === 'onboard') render();
        }, 30000);
        setInterval(remTick, 15000);
        setTimeout(autoPrep, 8000);
        addEventListener('online', () => {
          tried = {};
          setTimeout(auto, 500);
          setTimeout(autoPrep, 3000);
        });
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) setTimeout(autoPrep, 3000);
          remTick();
        });
      },
      // a deleted trip takes its «get off» and sight reminders with it
      removed(id) {
        const K = A.as(id, () => trains().map(KEY)) || [];
        ['offalarm', 'winalarm'].forEach(n => {
          const M = A.S.get('tc.' + n, {}),
            ids = K.filter(k => M[k]).flatMap(k => (n === 'offalarm' ? [7000 + (Math.abs(hash(k)) % 900)] : Array.from({length: 12}, (_, i) => 7500 + (Math.abs(hash(k + i)) % 400))));
          if (!ids.length) return;
          K.forEach(k => delete M[k]);
          A.S.set('tc.' + n, M);
          window.TCClock.plug('LocalNotifications')?.cancel?.({notifications: ids.map(i => ({id: i}))}).catch(() => {});
          forget(ids);
        });
      },
      views: {
        onboard() {
          render();
          // (the view changes a moment later than it is drawn)
          setTimeout(auto, 0);
        }
      },
      route(v) {
        if (v !== 'onboard' && watch != null) {
          navigator.geolocation.clearWatch(watch);
          watch = null;
          pos = null;
        }
        if (v !== 'next') mkStop();
        if (v === 'next')
          setTimeout(() => {
            const nb = A.$('#nextbody .nxt');
            const x = N()?.next().x;
            if (!nb || !x || A.$('#mkwrap')) return;
            nb.insertAdjacentHTML(
              'afterend',
              `<div class="sec" id="mkwrap"><h3>${tr('Φτάνω στην ώρα;')}</h3><div id="mkbox">${mk.watch != null ? makeIt(x) : `<div class="btns"><button class="btn small" type="button" data-act="mkgo">${tr('Μέτρα το περπάτημα ως τον σταθμό')}</button></div>`}</div>
          <div class="btns"><a class="btn small" href="#onboard">${tr('Μέσα στο τρένο: στάσεις και θέα')}</a></div></div>`
            );
          }, 0);
      },
      click(t, ds) {
        if (ds.act === 'onprep') {
          load(current());
          return true;
        }
        if (ds.act === 'onprepall') {
          prepAll();
          return true;
        }
        if (ds.act === 'ongps') {
          if (watch != null) {
            navigator.geolocation.clearWatch(watch);
            watch = null;
            pos = null;
            render();
            return true;
          }
          if (!navigator.geolocation) return true;
          watch = navigator.geolocation.watchPosition(
            p => {
              pos = {lat: p.coords.latitude, lon: p.coords.longitude};
              render();
            },
            () => {
              A.toast(tr('Δεν βρέθηκε θέση.'));
            },
            {enableHighAccuracy: true, maximumAge: 15000, timeout: 60000}
          );
          render();
          return true;
        }
        if (ds.act === 'onalarm') {
          const x = current();
          if (x) alarm(x);
          return true;
        }
        if (ds.act === 'onwin') {
          const x = current();
          if (x) winAlarms(x);
          return true;
        }
        if (ds.act === 'onsnap') {
          const x = current();
          if (x) applySnap(x);
          return true;
        }
        if (ds.act === 'mkgo') {
          mkStart();
          const b = A.$('#mkbox');
          if (b) b.innerHTML = `<p class="muted">${tr('Ψάχνω τη θέση σου…')}</p>`;
          return true;
        }
        return false;
      },
      todayMid(d) {
        const T = transfers(d);
        if (!T.length) return '';
        return `<div class="sec"><h3>${tr('Αλλαγές τρένου σήμερα')}</h3><ul class="xfer">${T.map(x => `<li class="${x.lvl}"><span class="t">${x.gap}′</span><div><b>${A.esc(x.at)}</b> <small>${x.arr} → ${A.esc(x.dep)}${x.big ? ' · ' + tr('μεγάλος σταθμός') : ''}</small>${x.pfA || x.pf ? `<p class="pfs">${x.pfA ? `${tr('φτάνεις στην')} <b>${A.esc(x.pfA)}</b>` : ''}${x.pfA && x.pf ? ' · ' : ''}${x.pf ? `${tr('φεύγεις από την')} <b>${A.esc(x.pf)}</b>` : ''}</p>` : ''}<p>${A.esc(x.tip)}</p></div></li>`).join('')}</ul></div>`;
      },
      _test: {
        transfers,
        progress,
        prepare,
        arrMs,
        current,
        miniMap,
        autoPrep,
        set: p => {
          pos = p;
        }
      }
    };
  })()
);

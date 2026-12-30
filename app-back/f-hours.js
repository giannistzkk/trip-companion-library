/* Dromolo — is it open when I get there? (#hours, window.TCHours)
   Source: the opening_hours that OpenStreetMap has for the place, read by opening_hours.js (LGPL, lib/opening_hours.min.js, loaded
   only here). A place of the plan and a place of the map are the same only when the name AND the distance (200 m) agree; when in
   doubt nothing is shown. «A / B» is one stop with two places: each is looked up, and the stop is closed only when both are.
   No door, no hours: open-air places by name or by what the map says they are, places on a hike, and rows «only from outside»
   (row.outside: true / false by hand, else read from the words of the row). One request for the whole trip (Overpass, free), kept for offline and asked again after 30 days.
   What the user writes wins and is shown as «yours». Unknown stays unknown; squares, bridges, parks and streets need no hours.
   Kept: tc.hours.<id> {v, ts, asked, air: {key: 1}, m: {key: {oh, n, id, ts, web, cc, more: [the same]}}}, tc.hoursown.<id> {key: opening_hours text}.
   The plan check (f-check.js) and the day builder (f-day.js) read from here. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      busy = false,
      err = '',
      edit = '',
      lib = null;
    const DAY = 864e5,
      NEAR = 200,
      SOON = 45,
      V = 2; // how places are matched: kept answers of an older way are asked again
    const plain = s => A.plain(s);
    const has = p => p && typeof p === 'object' && p.lat != null && p.lon != null && Number.isFinite(+p.lat);
    const hm = m =>
      m === 1440 ? '24:00' : `${A.pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${A.pad(((m % 60) + 60) % 60)}`;
    const fold = s =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ß/g, 'ss')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    // always open, or not a place that opens
    const FREE =
        /πλατεία|γέφυρα|μονοπάτι|πάρκο|κήπο|παραλία|λιμάνι|δρόμο|γειτονι|λίμνη|λόφο|βουν|\b(plaza|plaça|placa|piazza|platz|place (?:de|du|des)|square|bridge|pont|ponte|brücke|most|lago|lac|laghi|trail|path|sentiero|sentier|sendero|wanderweg|park|parc|parque|parco|garden|jardin|jardí|beach|platja|playa|plage|strand|harbour|port|vell|street|stra(ß|ss)e|rue|calle|carrer|via|avenue|avinguda|quarter|old town|hill|lake|see|promenade|quai|quay|kai|lungomare|paseo|seafront|barri|rambla|viewpoint|bunkers|fuente|fountain|colline|cours|námestie|trg|tér|panier|vieux|stare|graben|cemetery|friedhof)\b|(platz|gasse|straße|strasse|brücke|berg|höhe|hügel|garten|strand|ufer|markt|plein|gracht)\b|^σημείο/iu,
      PARK = /πάρκο|κήπο|park|garden|jard|garten|colline|cemetery|friedhof|λόφο/iu,
      // open air as a rule, but some of them do have hours: free only when the map knows none
      SPOT =
        /μνημείο|άγαλμα|αψίδα|\b(arco|arch|arc de|monument|monumento|memorial|obelisk|obelisco|statue|denkmal)\b/iu,
      // a door whatever the rest of the name says
      DOOR =
        /μουσείο|εκκλησία|ναός|παλάτι|\b(museum|museo|musée|musee|museu|gallery|galerie|galleria|church|kirche|iglesia|chiesa|église|palace|palais|palacio|palazzo|schloss)\b/iu,
      HIKE =
        /πεζοπορ|μονοπάτι|\b(hike|hiking|trail|trek|trekking|wanderung|wanderweg|senderismo|escursione|sentiero|randonnée)\b/iu,
      OUT =
        /απ.? έξω|(?:only|just) (?:from )?(?:the )?outside|from (?:the )?outside|(?:the )?outside only|por fuera|desde fuera|von außen|da fuori|dall.esterno|de l.extérieur/iu,
      // what the map calls a place without a door
      AIR =
        'beach|water|peak|wood|bay|cape|cliff|spring|glacier|saddle|valley|river|stream|waterfall|square|hamlet|locality|island|islet|neighbourhood|suburb|quarter|village|park|garden|nature_reserve|viewpoint|artwork|monument|memorial|triumphal_arch|pedestrian|path|footway|pier',
      AIRKEY = 'natural|waterway|place|leisure|tourism|historic|highway|man_made',
      NOT =
        /σταθμ|αεροδρ|στάση|κατάλυμα|\b(hostel|hotel|station|stazione|gare|bahnhof|hbf|hauptbahnhof|airport|aeropuerto|terminal|bus stop|metro)\b/iu;
    // words that many places share: they never make a match by themselves
    const COMMON = new Set(
      'the of and de la le les el los las del della di da do du des der die das den und et y i e a al am an museum museo musee museu cathedral catedral cathedrale dom duomo church iglesia kirche chiesa basilica palace palacio palazzo palais schloss castle castillo castello tower torre tour market mercado mercat mercato marche markt national nacional nazionale saint sant santa san st gallery galleria galerie house casa haus royal real city municipal old new centre center μουσειο καθεδρικος ναος παλατι αγορα εκκλησια καστρο πυργος'.split(
        ' '
      )
    );
    const words = s =>
      fold(s)
        .split(' ')
        .filter(w => w.length > 1);
    // 0 … 1: how much the two names are the same place
    function same(a, b) {
      const X = words(a),
        Y = words(b);
      if (!X.length || !Y.length) return 0;
      if (fold(a) === fold(b)) return 1;
      const x = new Set(X),
        y = new Set(Y),
        both = [...x].filter(w => y.has(w)),
        own = both.filter(w => !COMMON.has(w) && w.length > 3),
        all = new Set([...x, ...y]);
      if (!own.length) return 0;
      // every distinctive word of the shorter name is in the longer one
      const d = L => L.filter(w => !COMMON.has(w)),
        s = d(X).length <= d(Y).length ? d(X) : d(Y);
      return s.every(w => x.has(w) && y.has(w)) ? 0.5 + (0.5 * both.length) / all.size : 0;
    }
    const parts = n =>
      plain(n)
        .split(/\s*\/\s*/)
        .filter(Boolean);
    // «Place du Palais» is a square, whatever stands on it
    const SQUARE =
      /^(place|plaza|plaça|piazza|platz|square|πλατεία|jardin|garden|κήπο\p{L}*|parc|park|parque|parco|πάρκο)(?!\p{L})/iu;
    const airName = (n, all) => SQUARE.test(n.trim()) || ((FREE.test(n) || (all && SPOT.test(n))) && !DOOR.test(n));
    // the map's own word for it: a beach, a lake, a square, a hamlet, a pavilion without walls
    const airTag = g =>
      new RegExp(`^(${AIR})$`).test(
        AIRKEY.split('|')
          .map(k => g[k])
          .find(v => v && new RegExp(`^(${AIR})$`).test(v)) || ''
      ) || /^(pavilion|roof)$/.test(g.building || '');
    // seen only from outside: what the traveller set, else what the row says about this very place
    function outside(r) {
      if (typeof r.outside === 'boolean') return r.outside;
      const what = plain(r.what),
        how = plain(r.how);
      if (!OUT.test(what + ' ' + how)) return false;
      const W = words(r.to?.name).filter(w => w.length > 3),
        about = s => words(s).some(w => W.includes(w)),
        said = what.split(/\s*(?:[,;·]|→)\s*/);
      if (OUT.test(what)) return said.some(s => OUT.test(s) && about(s)) || !said.some(s => !OUT.test(s) && about(s));
      // in the notes: a sentence about this place, or about no place by name
      return how
        .split(/[.;·]\s*/)
        .some(s => OUT.test(s) && (about(s) || !/\p{Lu}/u.test(s.trim().replace(/^\P{L}*\p{L}/u, ''))));
    }
    // a ready trip in another language: the map knows a place by its first name
    const first = p => (p?.o ? {...p, name: p.o} : p);
    const keyOf = p => `${fold(p.name).slice(0, 40)}|${(+p.lat).toFixed(3)}|${(+p.lon).toFixed(3)}`;

    // the places of the trip and when one is there: [{di, ri, p, k, a, b, free}]
    function stops(T = A.T) {
      const L = [],
        rail = new Set(
          T.days.flatMap(d =>
            d.rows
              .filter(r => /train|flight|ferry|metro/.test(r.mode || ''))
              .flatMap(r => [plain(r.from?.name), plain(r.to?.name)])
          )
        );
      T.days.forEach((d, di) =>
        d.rows.forEach((r, ri) => {
          if (!has(r.to) || /train|flight|ferry|bus|metro|tram/.test(r.mode || '') || r.move) return;
          const n = plain(r.to.name),
            st = T.stays[d.stay];
          if (!n || NOT.test(n) || rail.has(n) || (st && has(st) && window.TCTimes.km(st, r.to) < 0.08)) return;
          const m = A.mins(r.t),
            z = /[–—-]\s*(\d{1,2})[:.](\d{2})/.exec(plain(r.t)),
            w = /^[^\p{L}\d]*(?:περπάτημα|με τα πόδια|walk)/iu.test(plain(r.what))
              ? +(/(\d{1,2})\s*(?:′|'|λεπτ|min)/.exec(plain(r.what))?.[1] || 0)
              : 0,
            nx = d.rows
              .slice(ri + 1)
              .map(x => A.mins(x.t))
              .find(x => x != null);
          const a = m == null ? null : m + w,
            out = outside(r),
            q = d.rows[ri + 1],
            // I walk here to catch the bus of the next row
            ride = /bus|tram|cable/.test(q?.mode || '') && plain(q.from?.name) === n;
          L.push({
            di,
            ri,
            p: first(r.to),
            n,
            k: keyOf(first(r.to)),
            a,
            b: a == null ? null : z ? +z[1] * 60 + +z[2] : nx != null && nx > a ? Math.min(nx, a + 120) : a + 60,
            out,
            free: out || airName(plain(first(r.to).name), true) || ((ride || HIKE.test(plain(r.what) + ' ' + plain(r.how))) && !DOOR.test(plain(first(r.to).name)))
          });
        })
      );
      // the way back over the same place is the same place
      L.forEach(s => {
        if (!s.free && L.some(x => x.di === s.di && x.k === s.k && x.free && !x.out)) s.free = true;
      });
      return L;
    }
    // the same place twice in a day is said once, when there is nothing about the time to say
    function once(L) {
      const seen = new Set();
      return L.filter(({s, i}) => {
        if (i.st !== 'free' && i.st !== 'unknown') return true;
        const k = s.di + '|' + s.k;
        return !seen.has(k) && seen.add(k);
      });
    }

    // ---------- the map's answer
    const query = P =>
      `[out:json][timeout:25];(${P.map(p => `nwr(around:${NEAR},${(+p.lat).toFixed(5)},${(+p.lon).toFixed(5)})["opening_hours"]["name"]["shop"!~"."]["office"!~"."]["amenity"!~"^(cafe|restaurant|bar|pub|fast_food|ice_cream|pharmacy|parking|bank|atm|fuel|clinic|dentist|doctors)$"];nwr(around:${NEAR},${(+p.lat).toFixed(5)},${(+p.lon).toFixed(5)})["name"][~"^(${AIRKEY})$"~"^(${AIR})$"];`).join('')});out tags center meta;`;
    const OTHER =
      /^(cafe|restaurant|bar|pub|fast_food|ice_cream|pharmacy|parking|bank|atm|fuel|bicycle_rental|toilets|clinic|dentist|doctors|school|kindergarten)$/;
    async function ask(P) {
      let e;
      for (const u of window.TCCfg?.list('overpass') || []) {
        try {
          const r = await TCNet.fetch(
            u,
            {
              method: 'POST',
              body: 'data=' + encodeURIComponent(query(P)),
              headers: {'Content-Type': 'application/x-www-form-urlencoded'}
            },
            15000
          );
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return ((await r.json()).elements || []).filter(x => x.tags?.opening_hours || (x.tags && airTag(x.tags)));
        } catch (x) {
          e = x;
        }
      }
      throw e || new Error('Overpass');
    }
    // when Overpass is too busy: the same map through Nominatim, one place a second as its rules ask. It does not say when the
    // hours were written, so they are shown as «may have changed»
    async function look(p, name = p.name.replace(/\s*[,(·].*/, '')) {
      const d = 0.006,
        u = window.TCCfg?.first?.('nominatim') || 'https://nominatim.openstreetmap.org/search';
      const r = await TCNet.fetch(
        `${u}?format=jsonv2&extratags=1&namedetails=1&limit=5&bounded=1&viewbox=${[+p.lon - d, +p.lat + d, +p.lon + d, +p.lat - d].map(x => x.toFixed(4)).join()}&q=${encodeURIComponent(name)}`,
        {},
        12000
      );
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return ((await r.json()) || [])
        .map(x => ({
          type: x.osm_type,
          id: x.osm_id,
          lat: +x.lat,
          lon: +x.lon,
          tags: {
            ...x.extratags,
            ...x.namedetails,
            name: x.namedetails?.name || x.name,
            [x.category]: x.type,
            ...(x.addresstype && !x.extratags?.place ? {place: x.addresstype} : {})
          }
        }))
        .filter(x => x.tags.opening_hours || airTag(x.tags));
    }
    // a place without a door, by what the map says it is
    const air = (p, E) =>
      !DOOR.test(p.name) &&
      E.some(x => {
        const at = {lat: x.lat ?? x.center?.lat, lon: x.lon ?? x.center?.lon};
        return (
          airTag(x.tags) &&
          !x.tags.railway &&
          has(at) &&
          window.TCTimes.km(p, at) * 1000 < (x.type === 'node' ? 400 : 1200) &&
          Object.entries(x.tags).some(([k, v]) => /^(name|alt_name|short_name)(:|$)/.test(k) && same(p.name, v) >= 0.6)
        );
      });
    // every place of a stop: «Fort Saint-Jean / MuCEM» is two, each with its own hours
    const matches = (p, E) => {
      const L = [
        ...new Set(
          parts(p.name)
            .map(n => match({...p, name: n}, E))
            .filter(Boolean)
        )
      ];
      return L.length ? L : [match(p, E)].filter(Boolean);
    };
    // the element that is this place, or null (no name, too far, or two that disagree)
    function match(p, E) {
      const L = E.filter(x => x.tags.opening_hours)
        .map(x => {
          const g = x.tags,
            at = {lat: x.lat ?? x.center?.lat, lon: x.lon ?? x.center?.lon},
            names = Object.entries(g)
              .filter(([k]) => /^(name|alt_name|int_name|official_name|short_name|old_name)(:|$)/.test(k))
              .flatMap(([, v]) => v.split(';'));
          const s = Math.max(0, ...names.map(n => same(p.name, n)));
          // (a big park or palace: its middle may be further than its edge)
          const far = has(at) ? window.TCTimes.km(p, at) * 1000 : 1e9;
          return {x, s, far};
        })
        .filter(o => !o.x.tags.railway && !o.x.tags.public_transport && !o.x.tags.highway && !o.x.tags.office)
        // a square, a street, a quarter: only a park or a garden has hours of its own, not a market or a shop on it
        .filter(
          o =>
            !FREE.test(p.name) ||
            /park|garden|nature_reserve/.test(o.x.tags.leisure || '') ||
            o.x.tags.landuse === 'cemetery' ||
            o.x.tags.amenity === 'grave_yard'
        )
        .filter(o => o.s >= 0.6 && o.far < (o.x.type === 'node' ? NEAR : 700))
        .filter(
          o => !((OTHER.test(o.x.tags.amenity || '') || (o.x.tags.shop && o.x.tags.shop !== 'mall')) && o.s < 0.99)
        )
        .sort((a, b) => b.s - a.s || a.far - b.far);
      if (!L.length) return null;
      if (
        L[1] &&
        L[1].s === L[0].s &&
        L[1].x.tags.opening_hours !== L[0].x.tags.opening_hours &&
        L[1].far < L[0].far + 60
      )
        return null;
      return L[0].x;
    }
    const pack = (x, p) => ({
      oh: x.tags.opening_hours,
      n: x.tags.name,
      id: `${x.type}/${x.id}`,
      ts: (x.tags['check_date:opening_hours'] || x.tags.check_date || x.timestamp || '').slice(0, 10),
      web: /^https?:\/\//.test(x.tags.website || x.tags['contact:website'] || '')
        ? x.tags.website || x.tags['contact:website']
        : '',
      cc: (window.TCLand?.at(+p.lat, +p.lon) || '').toLowerCase()
    });
    const store = () => A.S.get('tc.hours.' + A.curId, {m: {}});
    async function refresh(force) {
      const id = A.curId,
        S = store(),
        seen = new Set(),
        P = stops()
          .filter(
            s =>
              !seen.has(s.k) &&
              seen.add(s.k) &&
              (force || S.v !== V || TCClock.real() - (S.asked?.[s.k] || 0) > 30 * DAY)
          )
          .map(s => ({...s.p, k: s.k}));
      if (!P.length || busy || navigator.onLine === false || TCClock.on) return;
      busy = true;
      err = '';
      draw();
      try {
        await TCNet.run(
          tr('Ωράρια'),
          async on => {
            let slow = null;
            for (let i = 0; i < P.length; i += 12) {
              const B = P.slice(i, i + 12);
              let E = null,
                far = false;
              if (!slow)
                E = await ask(B).catch(x => {
                  slow = x;
                  return null;
                });
              if (!E) {
                E = [];
                far = true;
                for (const p of B) {
                  if (airName(p.name) && !PARK.test(p.name)) continue;
                  for (const n of parts(p.name.replace(/\s*[,(·].*/, ''))) {
                    const t = TCClock.real();
                    E.push(...(await look(p, n)));
                    await new Promise(z => setTimeout(z, Math.max(0, 1100 - (TCClock.real() - t))));
                  }
                  on((i + B.indexOf(p)) / P.length);
                }
              }
              const N = A.S.get('tc.hours.' + id, {m: {}});
              N.asked ||= {};
              N.air ||= {};
              N.v = V;
              B.forEach(p => {
                const here = E.filter(
                    e => window.TCTimes.km(p, {lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon}) < 1.2
                  ),
                  [x, ...more] = matches(p, here).map(y => pack(y, p));
                if (x) N.m[p.k] = more.length ? {...x, more} : x;
                else delete N.m[p.k];
                if (!x && air(p, here)) N.air[p.k] = 1;
                else delete N.air[p.k];
                // (the short way is asked again after three days: it does not say how old the hours are)
                N.asked[p.k] = TCClock.real() - (far ? 27 * DAY : 0);
              });
              N.ts = TCClock.real();
              A.S.set('tc.hours.' + id, N);
              on((i + B.length) / P.length);
            }
          },
          {thin: !force, quiet: !force, href: '#hours'}
        );
      } catch (e) {
        err = TCNet.why(e);
      } finally {
        busy = false;
      }
      if (A.curId !== id) return;
      memo.clear();
      await load();
      window.TCCheck?.again();
      draw();
      if (A.view === 'today') A.renderToday();
    }

    // ---------- reading the hours
    async function load() {
      if (window.opening_hours) return true;
      lib ||= new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = 'lib/opening_hours.min.js';
        s.onload = () => ok(true);
        s.onerror = () => no(new Error('opening_hours'));
        document.head.appendChild(s);
      }).catch(() => (lib = null));
      return lib;
    }
    const memo = new Map();
    // → {st: 'open' | 'soon' | 'closed' | 'unknown', from, to, day (closed all day), next}: minutes of that day; a, b = minutes I am there
    function read(oh, p, date, a, b, cc) {
      if (!window.opening_hours) return {st: 'unknown'}; // not read yet: nothing to remember
      const k = [oh, date, a, b, cc].join('~');
      if (memo.has(k)) return memo.get(k);
      const out = read0(oh, p, date, a, b, cc);
      memo.set(k, out);
      return out;
    }
    function read0(oh, p, date, a, b, cc) {
      if (!window.opening_hours || !oh) return {st: 'unknown'};
      try {
        const t0 = new Date(date + 'T00:00:00'),
          at = m => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate(), 0, m),
          mins = d =>
            Math.round(
              (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) -
                Date.UTC(t0.getFullYear(), t0.getMonth(), t0.getDate())) /
                6e4
            ),
          O = new window.opening_hours(
            oh,
            {lat: +p.lat, lon: +p.lon, address: {country_code: cc || '', state: ''}},
            {tag_key: 'opening_hours'}
          );
        if (a == null) return {st: 'unknown'};
        // (the hours before midnight of the day before count: a bar at 01:00)
        const L = O.getOpenIntervals(at(-720), at(2160)).map(([f, t, unk]) => ({f: mins(f), t: mins(t), unk}));
        const now = L.find(i => i.f <= a && i.t > a),
          today = L.filter(i => i.t > 0 && i.f < 1440 && !(i.f < 0 && i.t <= 360));
        if (now?.unk) return {st: 'unknown'};
        if (now) {
          const all = now.f <= -700 && now.t >= 2100;
          return all
            ? {st: 'open', all: true}
            : {st: now.t - a < SOON && b > now.t ? 'soon' : 'open', from: now.f, to: now.t, left: now.t - a};
        }
        const next = today.find(i => i.f > a && !i.unk);
        return {st: 'closed', day: !today.length, next: next?.f, last: today.filter(i => i.t <= a).at(-1)?.t};
      } catch (e) {
        return {st: 'unknown', bad: true};
      }
    }
    const mine = () => A.S.get('tc.hoursown.' + A.curId, {});
    function info(s, date) {
      const o = mine()[s.k],
        S = store(),
        h = S.m[s.k];
      if (s.out) return {st: 'free', out: true};
      if (!o && !h?.oh) return {st: s.free || S.air?.[s.k] ? 'free' : 'unknown'};
      const cc = h?.cc || (window.TCLand?.at(+s.p.lat, +s.p.lon) || '').toLowerCase();
      if (o) return {...read(o, s.p, date, s.a, s.b, cc), own: true, h, oh: o};
      // two places in one stop: the one that is open, or opens first
      const rank = i => ({open: 0, soon: 1, unknown: 3})[i.st] ?? (i.next != null ? 2 : 4);
      return [h, ...(h.more || [])]
        .map(q => ({...read(q.oh, s.p, date, s.a, s.b, cc), own: false, h: q, oh: q.oh, two: !!h.more?.length}))
        .sort((x, y) => rank(x) - rank(y))[0];
    }
    const DN = () => [
      tr('Κυριακή'),
      tr('Δευτέρα'),
      tr('Τρίτη'),
      tr('Τετάρτη'),
      tr('Πέμπτη'),
      tr('Παρασκευή'),
      tr('Σάββατο')
    ];
    function say(i, s, date) {
      const go = s.a == null ? '' : ` · ${tr('πας')} ${hm(s.a)}`;
      if (i.st === 'free') return i.out ? tr('Μόνο απ’ έξω') : tr('Ανοιχτός χώρος');
      if (i.st === 'open')
        return i.all ? tr('Ανοιχτό όλο το 24ωρο') : `${tr('Ανοιχτό')} ${hm(i.from)}–${hm(i.to)}${go}`;
      if (i.st === 'soon') return tr('Κλείνει {n}′ αφού φτάσεις').replace('{n}', i.left);
      if (i.st === 'closed')
        return i.day
          ? `${tr('Κλειστό')} ${DN()[new Date(date + 'T12:00').getDay()]} ${A.dm(date)}`
          : i.next != null
            ? `${tr('Κλειστό όταν πας')} (${hm(s.a)}), ${tr('ανοίγει')} ${hm(i.next)}`
            : `${tr('Κλειστό όταν πας')} (${hm(s.a)})${i.last != null ? `, ${tr('κλείνει')} ${hm(i.last)}` : ''}`;
      return s.a == null && i.oh ? tr('Δεν ξέρω τι ώρα πας') : tr('Δεν ξέρω το ωράριο');
    }
    const old = h => !h?.ts || (TCClock.real() - Date.parse(h.ts)) / DAY > 730;
    const source = i =>
      i.own
        ? tr('δικό σου')
        : i.h
          ? `<a href="https://www.openstreetmap.org/${A.esc(i.h.id)}" target="_blank" rel="noopener" data-net>OpenStreetMap${i.two ? ' · ' + A.esc(i.h.n) : ''}</a>${i.h.ts ? `, ${tr('ενημέρωση')} ${i.h.ts.slice(5, 7)}/${i.h.ts.slice(0, 4)}` : ''}${old(i.h) ? `. ${tr('Μπορεί να έχει αλλάξει, έλεγξε το επίσημο site.')}` : ''}${i.h.web ? ` <a href="${A.esc(i.h.web)}" target="_blank" rel="noopener" data-net>${tr('Επίσημο site')}</a>` : ''}`
          : '';

    // ---------- the plan check
    function check(c) {
      const out = [],
        T = c?.T || A.T;
      if (T !== A.T && !window.opening_hours) return out;
      once(stops(T).map(s => ({s, i: info(s, T.days[s.di].date)}))).forEach(({s, i}) => {
        const date = T.days[s.di].date;
        if (i.st === 'free') return;
        const it = {di: s.di, ri: s.ri, k: s.k, what: `${s.n}: ${say(i, s, date)}`, href: '#hours'};
        // hours nobody has looked at for two years are a reason to check, not an alarm
        if (i.st === 'closed')
          out.push({
            ...it,
            lvl: !i.own && old(i.h) ? 'warn' : 'bad',
            why:
              !i.own && old(i.h)
                ? tr('Μπορεί να έχει αλλάξει, έλεγξε το επίσημο site.')
                : tr('Θα βρεις την πόρτα κλειστή.'),
            fix:
              i.next != null ? tr('Πήγαινε μετά τις {t}.').replace('{t}', hm(i.next)) : tr('Βάλ’ το άλλη μέρα ή ώρα.')
          });
        else if (i.st === 'soon')
          out.push({...it, lvl: 'warn', why: tr('Δεν μένει χρόνος για επίσκεψη.'), fix: tr('Πήγαινε νωρίτερα.')});
        else if (i.st === 'open') out.push({...it, lvl: 'ok'});
        else out.push({...it, lvl: 'info'});
      });
      return out;
    }

    // ---------- the screen
    const WD = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    const form = s => {
      const o = mine()[s.k] || '',
        t = /(\d\d:\d\d)-(\d\d:\d\d)/.exec(o) || ['', '', ''],
        d = /^([A-Z][A-Za-z,]*) /.exec(o)?.[1].split(',');
      return `<div class="ohf" data-ohk="${A.esc(s.k)}"><div class="g2"><label class="fl"><span>${tr('Ανοίγει')}</span><input type="time" data-oh="f" value="${t[1]}"></label><label class="fl"><span>${tr('Κλείνει')}</span><input type="time" data-oh="t" value="${t[2]}"></label></div>
        <div class="chips">${WD.map((w, i) => `<button type="button" data-ohd="${w}" aria-pressed="${!d || d.includes(w)}">${DN()[(i + 1) % 7].slice(0, 3)}</button>`).join('')}</div>
        <div class="btns"><button type="button" class="btn pri" data-act="ohsave">${tr('Αποθήκευση')}</button>${o ? `<button type="button" class="btn" data-act="ohdel">${tr('Βγάλ’ το')}</button>` : ''}</div></div>`;
    };
    function draw() {
      const el = A.$('#hoursbody');
      if (!el || !A.T || A.view !== 'hours') return;
      const L = stops(),
        n = {open: 0, soon: 0, closed: 0, unknown: 0, free: 0};
      const rows = once(
        L.map(s => {
          const date = A.T.days[s.di].date;
          return {s, date, i: info(s, date)};
        })
      );
      rows.forEach(x => n[x.i.st]++);
      const order = {closed: 0, soon: 1},
        S = rows
          .slice()
          .sort(
            (x, y) => (order[x.i.st] ?? 2) - (order[y.i.st] ?? 2) || x.s.di - y.s.di || (x.s.a ?? 0) - (y.s.a ?? 0)
          );
      el.innerHTML = `<div class="ckt"><b class="${n.closed ? 'bad' : ''}">${n.closed} ${trn(n.closed, tr('κλειστό'), tr('κλειστά'))}</b><b>${n.open + n.soon} ${trn(n.open + n.soon, tr('ανοιχτό'), tr('ανοιχτά'))}</b><b>${n.unknown} ${trn(n.unknown, tr('άγνωστο'), tr('άγνωστα'))}</b></div>
        ${err ? `<p class="pad err">${A.esc(err)}</p>` : ''}
        <div class="pad"><button type="button" class="btn wide" data-act="ohgo" data-net ${busy ? 'disabled' : ''}>${busy ? tr('Ψάχνω ωράρια…') : tr('Βρες τα ωράρια ξανά')}</button></div>
        <ul class="fnd" id="ohl">${S.map(({s, date, i}) => {
          const e = edit === s.k + s.di + '.' + s.ri;
          return `<li class="${i.st === 'closed' ? 'bad' : ''}"><small>${A.wd(date)} ${A.dm(date)}</small><b>${A.esc(s.n)}</b><p class="${i.st === 'closed' || i.st === 'soon' ? 'harm' : ''}">${A.esc(say(i, s, date))}</p>${i.bad ? `<p class="muted">${tr('Το ωράριο στον χάρτη είναι γραμμένο λάθος.')}</p>` : ''}${source(i) ? `<small>${source(i)}</small>` : ''}<div class="btns">${i.st === 'free' && !e ? '' : `<button type="button" class="btn small" data-ohedit="${A.esc(s.k + s.di + '.' + s.ri)}">${tr('Γράψε δικό σου ωράριο')}</button>`}${s.free && !s.out ? '' : `<button type="button" class="btn small" data-ohout="${s.di}.${s.ri}" aria-pressed="${s.out}">${s.out ? tr('Θα μπω μέσα') : tr('Μόνο απ’ έξω')}</button>`}</div>${e ? form(s) : ''}</li>`;
        }).join('')}</ul>
        <p class="pad muted">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" data-net>${tr('συνεισφέροντες του OpenStreetMap')}</a> (ODbL)</p>`;
    }
    // only from outside, by hand: the row changes, with undo
    function setOut(di, ri, v) {
      const r = A.T.days[di]?.rows[ri];
      if (!r) return;
      const was = r.outside,
        put = x => {
          const row = A.T.days[di]?.rows[ri];
          if (!row) return false;
          const ok = A.atomic(() => {
            if (x == null) delete row.outside;
            else row.outside = x;
            A.saveTrip();
          });
          ms = {};
          draw();
          return ok;
        };
      if (!put(v)) return;
      A.toast(v ? tr('Μόνο απ’ έξω') : tr('Θα μπω μέσα'), {label: tr('Αναίρεση'), run: () => put(was)});
    }
    window.TCHours = {
      check,
      outside,
      // the few words on a row of Today: only what is known
      tag(d, ri) {
        if (!window.opening_hours) return '';
        const s = memoStops().find(x => A.T.days[x.di] === d && x.ri === ri);
        if (!s) return '';
        const i = info(s, d.date);
        return i.st === 'open' || i.st === 'soon' || i.st === 'closed'
          ? `<small class="oht ${i.st === 'open' ? '' : 'bad'}">${A.esc(say(i, s, d.date).replace(/ · .*/, ''))}</small>`
          : '';
      },
      load,
      ask,
      match,
      pack,
      read,
      keyOf
    };
    let ms = {};
    function memoStops() {
      if (ms.T !== A.T || TCClock.real() - ms.t > 800) ms = {T: A.T, t: TCClock.real(), L: stops()};
      return ms.L;
    }
    return {
      init(api) {
        A = api;
        // what is kept is read at once; the network is asked later, once in 30 days
        setTimeout(async () => {
          if (!A.T) return;
          if (Object.keys(store().m).length || Object.keys(mine()).length) {
            await load();
            window.TCCheck?.again();
            if (A.view === 'today') A.renderToday();
          }
          if (window.Capacitor?.isNativePlatform?.()) setTimeout(() => refresh().catch(() => {}), 20000);
        }, 1200);
      },
      views: {
        hours() {
          draw();
          load().then(() => {
            draw();
            refresh().catch(() => {});
          });
        }
      },
      click(t, ds) {
        if (ds.act === 'ohgo') {
          refresh(true);
          return true;
        }
        if (ds.ohout) {
          const [di, ri] = ds.ohout.split('.').map(Number);
          setOut(di, ri, t.getAttribute('aria-pressed') !== 'true');
          return true;
        }
        if (ds.ohedit) {
          edit = edit === ds.ohedit ? '' : ds.ohedit;
          draw();
          return true;
        }
        if (ds.ohd) {
          t.setAttribute('aria-pressed', t.getAttribute('aria-pressed') !== 'true');
          return true;
        }
        if (ds.act === 'ohsave' || ds.act === 'ohdel') {
          const f = t.closest('[data-ohk]'),
            o = mine(),
            a = f.querySelector('[data-oh=f]').value,
            b = f.querySelector('[data-oh=t]').value,
            d = [...f.querySelectorAll('[data-ohd][aria-pressed=true]')].map(x => x.dataset.ohd);
          if (ds.act === 'ohdel') delete o[f.dataset.ohk];
          else {
            if (!/^\d\d:\d\d$/.test(a) || !/^\d\d:\d\d$/.test(b) || !d.length) {
              A.toast(tr('Βάλε πότε ανοίγει, πότε κλείνει και ποιες μέρες.'));
              return true;
            }
            o[f.dataset.ohk] = `${d.length === 7 ? 'Mo-Su' : d.join(',')} ${a}-${b}`;
          }
          A.S.set('tc.hoursown.' + A.curId, o);
          edit = '';
          draw();
          A.done(tr('Αποθηκεύτηκε'));
          return true;
        }
      },
      removed(id) {
        ['hours', 'hoursown'].forEach(k => A.S.del(`tc.${k}.${id}`));
      },
      _test: {
        same,
        match,
        matches,
        air,
        outside,
        setOut,
        look,
        read,
        stops,
        info,
        say,
        refresh,
        query,
        lib: () => window.opening_hours
      }
    };
  })()
);

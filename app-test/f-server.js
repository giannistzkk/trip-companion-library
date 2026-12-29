/* Dromolo — the only place that talks to the timetable server (window.TCServer), and the screen «Sources» (#sources).
   The address is never in the code: it comes from config.json of the library (services.times). The switch: our own server is used
   only when config.json also says "timesOn": true, or in a trial version (TC_VERSION has «trial»). While it is off the app asks the
   address that config.json has had until now, and everything stays as it was.
   With our own server:
   · ask() gives up after 10″, and for the next 30″ it does not ask again: the screen shows what was kept, with its date;
   · plan() asks first only for the kind that is wanted (coaches would fill the answer and leave one train in it), then for everything,
     then up to 3 km away; tidy() makes one train of the two halves of a train that crosses a border and drops what is no journey;
   · place() finds a town or a station by name (Photon; Wikipedia for names in the language of the user);
   · gap()/note() say which railway is missing and open its own page, so that a slow way round never looks like the only one;
   · shut(): in the version of Google Play, until our own server is open. No timetable is asked anywhere: the traveller writes the hours
     from the ticket, note() says so with the page of the railway, places are found by Photon and Wikipedia. The switch above opens it;
   · official() tells the railway's own data from what others put together (shown as an estimate). */
window.TCServer = (() => {
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const MIN = 6e4,
    KEPT = 'tc.plans';
  const get = (k, d) => {
      try {
        return JSON.parse(localStorage.getItem(k)) ?? d;
      } catch (e) {
        return d;
      }
    },
    set = (k, v) => {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
        localStorage.removeItem(KEPT); // the room is for the trips
      }
    };
  const arr = x => (Array.isArray(x) ? x : []),
    has = p => p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon) && (+p.lat || +p.lon),
    esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
    link = u => /^https:\/\/[^\s"'<>]+$/.test(u || '');

  // ---------- the address and the switch
  const service = n => {
    const u = window.TCCfg?.cfg()?.services?.[n]?.[0];
    // (Transitous does not serve apps like the one in Google Play, whatever config.json says)
    return link(u) && !(window.TCPlat?.play && /transitous/i.test(u)) ? u.replace(/\/+$/, '') : '';
  };
  const trial = () => /trial/i.test(window.TC_VERSION || '');
  const own = () => !!service('times') && (window.TCCfg.cfg().timesOn === true || trial());
  const base = () => (own() ? service('times') : service('transitous'));
  const shut = () => !!window.TCPlat?.play && !own();
  const SHUT = () => tr('Γράψε την ώρα από το εισιτήριό σου.');
  // who answers, for the small letters: nothing for our own server (there the railway itself is named), else the name of the host
  const host = () => (own() || !base() ? '' : new URL(base()).hostname.replace(/^api\./, ''));
  const via = () => (host() ? ` (${tr('μέσω')} ${host()})` : '');

  // ---------- one question
  let till = 0, // no answer a moment ago: until then it is not asked again
    busy = null; // (and what the free service had said: over its limit, or in trouble)
  const down = why => Object.assign(new Error(why || tr('Τα δρομολόγια δεν απαντούν τώρα.')), {down: true});
  const win = () => get('tc.timeswin', null);
  // our server answers 120 questions a minute from one address: the app waits a little by itself instead of being refused
  const PER_MINUTE = 100;
  let sent = [];
  const nap = ms => new Promise(r => setTimeout(r, ms));
  async function turn() {
    for (;;) {
      const now = performance.now();
      sent = sent.filter(t => now - t < MIN);
      if (sent.length < PER_MINUTE) return sent.push(now);
      await nap(Math.max(50, MIN - (now - sent[0])));
    }
  }
  async function ask(path, {gb = false, again = true} = {}) {
    if (shut()) throw Object.assign(new Error(SHUT()), {shut: true});
    if (!base()) {
      await window.TCCfg?.load?.();
      if (!base()) throw down();
    }
    const mine = own();
    if (performance.now() < till) throw mine ? down() : busy;
    const root = gb ? base().replace(/\/api\/v1$/, '/gb/api/v1') : base();
    let r;
    if (mine) await turn();
    try {
      r = await TCNet.fetch(root + path, {}, mine ? 10000 : 20000);
    } catch (e) {
      if (mine && navigator.onLine !== false) till = performance.now() + 30000;
      if (navigator.onLine !== false) window.TCMaint?.ask();
      throw Object.assign(e instanceof Error ? e : Object.assign(new Error(String(e?.message || e)), {name: e?.name || 'Error'}), {down: true});
    }
    if (r.ok) {
      // an answer for a day that was not out yet: it is out now
      const d = /[?&]time=(\d{4}-\d\d-\d\d)/.exec(path)?.[1];
      if (d && win() && d >= win().to) localStorage.removeItem('tc.timeswin');
      // a Wi-Fi that wants a tap first answers with its own page
      return r.json().catch(() => {
        throw down();
      });
    }
    const said = await (r.text ? r.text() : Promise.resolve('')).catch(() => ''),
      m = /timetable window \[(\d{4}-\d\d-\d\d)[^,]*, *(\d{4}-\d\d-\d\d)/.exec(said);
    // our server is being worked on, and says until when
    if (mine && r.status === 503 && /"maintenance"\s*:\s*true/.test(said))
      window.TCMaint?.server(/"until"\s*:\s*"([^"]+)"/.exec(said)?.[1]);
    if (m) {
      set('tc.timeswin', {from: m[1], to: m[2], ts: TCClock.real()});
      throw Object.assign(new Error(tr('Δεν έχουν δημοσιευτεί ακόμα τα δρομολόγια για αυτή την ημερομηνία.')), {
        unpub: true
      });
    }
    // many phones behind one address (a hostel): once more in a moment
    if (mine && again && r.status === 429) {
      await nap(Math.min(10, Math.max(2, +r.headers?.get?.('retry-after') || 0)) * 1000);
      return ask(path, {gb, again: false});
    }
    const sick = r.status === 429 || r.status >= 500;
    if (sick && mine) till = performance.now() + 30000;
    if (sick) window.TCMaint?.ask();
    const e = Object.assign(new Error('HTTP ' + r.status), {status: r.status, down: sick});
    // the free service too is left alone for as long as it asks (half a minute to five)
    if (!mine && (r.status === 429 || r.status === 503)) {
      busy = e;
      till = performance.now() + Math.min(300, Math.max(30, +r.headers?.get?.('retry-after') || 60)) * 1000;
    }
    throw e;
  }

  // ---------- journeys
  const planUrl = (f, t, ms, n = 6, mode = '') =>
    `/plan?fromPlace=${+f.lat},${+f.lon}&toPlace=${+t.lat},${+t.lon}&time=${encodeURIComponent(new Date(ms).toISOString())}&numItineraries=${n}` +
    (own() ? '&radius=1200&timeout=8' + (KIND[mode] ? '&transitModes=' + KIND[mode] : '') : '');
  const KIND = {train: 'RAIL,SUBWAY,TRAM,FUNICULAR,FERRY', bus: 'BUS,COACH', ferry: 'FERRY'};
  const land = p => (has(p) && window.TCLand?.at(+p.lat, +p.lon)) || '';
  let noGb = 0; // our server without the British trains: not asked again for an hour
  // good(j): is this what was wanted? If not, one more question with a wider circle. keep: without an answer, the last one that was kept
  async function plan(f, t, ms, {n = 6, mode = '', good = j => arr(j?.itineraries).length > 0, keep = false} = {}) {
    const url = planUrl(f, t, ms, n, mode),
      mine = async (u, o) => tidy(zones(await ask(u, o)), f, t);
    try {
      let j = null;
      if (own() && land(f) === 'GB' && land(t) === 'GB' && performance.now() >= noGb)
        try {
          j = await mine(url, {gb: true});
          set('tc.gb', TCClock.real());
        } catch (e) {
          if (e.status !== 404) throw e;
          noGb = performance.now() + 36e5;
          localStorage.removeItem('tc.gb');
        }
      if (!j || !good(j)) j = own() ? await mine(url) : zones(await ask(url));
      if (own() && !good(j)) {
        const more = u =>
          mine(u).catch(e => {
            if (e.down) throw e;
            return null;
          });
        for (const u of [KIND[mode] && url.replace(/&transitModes=[^&]*/, ''), url.replace('radius=1200', 'radius=3000')]) {
          const w = u && !good(j) && (await more(u));
          if (w && arr(w.itineraries).length) j = w;
        }
      }
      if (keep && arr(j?.itineraries).length) store(f, t, ms, j);
      return j;
    } catch (e) {
      const k = keep && e.down && kept(f, t, ms);
      if (k) return k;
      throw e;
    }
  }
  // Trenitalia in France writes its times in UTC. The moment is right, but the clock of the station is another one
  function zones(j) {
    for (const i of arr(j?.itineraries))
      for (const l of arr(i.legs))
        for (const p of [l.from, l.to, ...arr(l.intermediateStops)])
          if (has(p) && /^(Etc\/.*|UTC|GMT|Z)$/i.test(p.tz || '')) p.tz = window.TCTime?.tzAt(+p.lat, +p.lon) || '';
    return j;
  }
  // An answer of our server without what is no journey, and with trains the way people know them
  const COACHES = /_eu-(flix|bla)_/i,
    ROAD = /BUS|COACH/,
    numOf = l => +(/\d{2,}/.exec(l.tripShortName || '')?.[0] || 0),
    of = l => l.rides || [l];
  // ICE 173 becomes rj 173 at the border: nobody changes there
  function through(L) {
    const out = [];
    for (const l of L) {
      let p = out[out.length - 1];
      if (p?.mode === 'WALK' && far(p.from, p.to) < 1 && out.length > 1) p = out[out.length - 2]; // (two names of the same station)
      const n = p && numOf(p),
        rest = p && (new Date(l.startTime) - new Date(p.endTime)) / MIN;
      if (n && l.mode !== 'WALK' && n === numOf(l) && !ROAD.test(p.mode + l.mode) && has(p.to) && has(l.from) && far(p.to, l.from) < 1 && rest >= 0 && rest <= 25) {
        out.splice(out.indexOf(p), 9, {
          ...p,
          to: l.to,
          endTime: l.endTime,
          scheduledEndTime: l.scheduledEndTime,
          headsign: l.headsign || p.headsign,
          cancelled: p.cancelled || l.cancelled,
          intermediateStops: [
            ...arr(p.intermediateStops),
            {...p.to, arrival: p.endTime, scheduledArrival: p.scheduledEndTime, departure: l.startTime, scheduledDeparture: l.scheduledStartTime},
            ...arr(l.intermediateStops)
          ],
          rides: [...of(p), ...of(l)]
        });
      } else out.push(l);
    }
    return out;
  }
  function tidy(j, f, t) {
    if (!own() || !arr(j?.itineraries).length) return j;
    const seen = new Map(),
      I = [];
    for (const i of j.itineraries) {
      const legs = through(arr(i.legs)),
        L = legs.filter(l => l.mode !== 'WALK');
      if (!L.length || !L.every(l => has(l.from) && has(l.to))) {
        I.push({...i, legs});
        continue;
      }
      const a = L[0].from,
        b = L[L.length - 1].to,
        straight = far(a, b),
        way = L.reduce((n, l) => n + far(l.from, l.to), 0);
      // out to the airport and back to the same stop, or a ride that comes no closer
      if (far(b, t) >= far(a, t) - 0.05) continue;
      // Nice – Genoa by way of Paris, or two quarters of a town by way of the airport: what is missing in between is said by note()
      if (way > 2.5 * straight + Math.min(100, 5 + straight)) continue;
      // a night on a bench for a way that takes three hours (one train all the way is as slow as it is)
      const gapOf = (x, y) => (new Date(y.startTime) - new Date(x.endTime)) / 36e5,
        hours = (new Date(L[L.length - 1].endTime) - new Date(L[0].startTime)) / 36e5;
      if (L.length > 1 && ((hours > 6 && straight / hours < 15) || L.some((l, i) => i && gapOf(L[i - 1], l) > 5))) continue;
      // a coach between two of its stops in one town: nobody sells that
      if (L.some(l => (l.mode === 'COACH' || COACHES.test(l.tripId || '')) && far(l.from, l.to) < 10)) continue;
      const me = {...i, legs, end: far(b, t) + far(a, f)},
        k = L.map(l => l.tripId).join();
      // the same trains, once: the ones that stop nearest
      const was = k.replace(/,/g, '') && seen.get(k);
      if (was) {
        if (me.end < was.end) Object.assign(was, me);
        continue;
      }
      seen.set(k, me);
      I.push(me);
    }
    const rides = i => i.legs.filter(l => l.mode !== 'WALK'),
      T = x => +new Date(x);
    return {
      ...j,
      // the same arrival with one more change and no later start is not another choice (5′: two timetables of the same train)
      itineraries: I.filter(p => {
        const P = rides(p);
        return !P.length || !I.some(q => {
          const Q = rides(q);
          return q !== p && Q.length && Q.length < P.length && T(P[0].startTime) - T(Q[0].startTime) <= 5 * MIN && T(Q[0].startTime) - T(P[0].startTime) <= 5 * MIN && T(Q[Q.length - 1].endTime) <= T(P[P.length - 1].endTime);
        });
      }).map(({end, ...i}) => i)
    };
  }
  const pair = (f, t) => [f.lat, f.lon, t.lat, t.lon].map(x => (+x).toFixed(3)).join();
  const thin = p =>
    p && {name: p.name, lat: p.lat, lon: p.lon, tz: p.tz, stopId: p.stopId, track: p.track, scheduledTrack: p.scheduledTrack};
  function store(f, t, ms, j) {
    const e = {
        k: pair(f, t),
        at: ms,
        ts: TCClock.real(),
        j: {
          itineraries: j.itineraries.map(I => ({
            legs: arr(I.legs).map(l => ({
              ...Object.fromEntries(
                'mode displayName routeShortName tripShortName headsign agencyName tripId startTime endTime scheduledStartTime scheduledEndTime'
                  .split(' ')
                  .filter(q => l[q] != null)
                  .map(q => [q, l[q]])
              ),
              from: thin(l.from),
              to: thin(l.to)
            }))
          }))
        }
      },
      L = arr(get(KEPT, [])).filter(x => x.k !== e.k || Math.abs(x.at - ms) > 45 * MIN);
    set(KEPT, [e, ...L].slice(0, 24));
  }
  // the last answer for these two places on that day, without what has left already
  function kept(f, t, ms) {
    const k = pair(f, t),
      x = arr(get(KEPT, []))
        .filter(q => q.k === k && Math.abs(q.at - ms) < 20 * 60 * MIN)
        .map(q => ({
          ts: q.ts,
          I: q.j.itineraries.filter(i => +new Date(i.legs[0].scheduledStartTime || i.legs[0].startTime) >= ms - 5 * MIN)
        }))
        .filter(q => q.I.length)
        .sort((a, b) => b.ts - a.ts)[0];
    return x ? {itineraries: x.I, kept: x.ts} : null;
  }
  const keptNote = ts =>
    tr('Τα δρομολόγια δεν απαντούν τώρα. Αυτές οι ώρες είναι αποθηκευμένες από τις {d}.').replace(
      '{d}',
      new Date(ts).toLocaleString(I18N.loc, {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})
    );

  // ---------- a town or a station by its name
  const fold = s =>
    String(s || '')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/ς/g, 'σ')
      .trim();
  const far = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111;
  const named = cc => {
    try {
      return cc ? new Intl.DisplayNames([I18N.ui || 'en'], {type: 'region'}).of(cc) : '';
    } catch (e) {
      return '';
    }
  };
  async function photon(text, station) {
    const u = window.TCCfg?.first('geocode'),
      lang = {de: 'de', fr: 'fr'}[I18N.ui] || 'en',
      kind = station ? 'osm_tag=railway:station&osm_tag=railway:halt' : 'layer=city';
    if (!u) return [];
    const r = await TCNet.fetch(`${u}?q=${encodeURIComponent(text)}&limit=8&lang=${lang}&${kind}`, {}, 8000);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return arr((await r.json())?.features)
      .map(f => {
        const p = f.properties || {},
          [lon, lat] = f.geometry?.coordinates || [];
        return {name: p.name || '', area: p.state || p.county || '', cc: p.countrycode || '', lat, lon};
      })
      .filter(x => x.name && has(x));
  }
  // Photon knows the towns in English, German, French and their own language: «Βιέννη», «Viena» and «Monaco di Baviera» are in Wikipedia
  async function wiki(text) {
    const lang = /\p{Script=Greek}/u.test(text) ? 'el' : I18N.ui,
      u = window.TCCfg?.first('wikipedia');
    if (!u || !/^(el|es|it)$/.test(lang) || (lang === 'el' && !/\p{Script=Greek}/u.test(text))) return [];
    const r = await TCNet.fetch(
      `${u.replace('{lang}', lang)}?action=query&format=json&origin=*&generator=prefixsearch&gpslimit=8&prop=coordinates&gpssearch=${encodeURIComponent(text)}`,
      {},
      8000
    );
    if (!r.ok) return [];
    return Object.values((await r.json())?.query?.pages || {})
      .sort((a, b) => a.index - b.index)
      .filter(p => p.coordinates?.[0] && fold(p.title).startsWith(fold(text)) && !/[(),:]/.test(p.title))
      .map(p => {
        const {lat, lon} = p.coordinates[0];
        return {name: p.title, area: '', cc: land({lat, lon}), lat, lon};
      })
      .filter(x => fold(named(x.cc)) !== fold(x.name));
  }
  const places = new Map();
  async function place(text, {cc = '', station = false} = {}) {
    const k = fold(text) + '|' + station;
    let L = places.get(k);
    if (!L) {
      const greek = /\p{Script=Greek}/u.test(text),
        W = await wiki(text).catch(() => []);
      // (a name in Greek letters that Wikipedia knows needs no second service)
      const P = greek && W.length ? [] : await photon(text, station);
      L = [...W];
      // the one that is written the same comes first
      for (const p of P) if (!L.some(q => far(p, q) < 12)) L.push(p);
      L.sort((a, b) => (fold(b.name) === fold(text)) - (fold(a.name) === fold(text)));
      if (station && !L.length) L = await place(text, {cc});
      places.set(k, L);
      if (places.size > 60) places.delete(places.keys().next().value);
    }
    return L.filter(x => !cc || x.cc === cc)
      .slice(0, 4)
      .map(x => ({...x, land: named(x.cc)}));
  }

  // the same question to the address of until now, while the switch is off
  async function theirs(text, cc) {
    if (!base()) await window.TCCfg?.load?.();
    if (!base()) throw down();
    const r = await TCNet.fetch(`${base()}/geocode?text=${encodeURIComponent(text)}&language=${I18N.ui || 'en'}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const seen = new Set();
    return (
      ((await r.json()) || [])
        // towns and railway stations, not shops with the same name
        .filter(x =>
          x.type === 'PLACE'
            ? /^(place|city|town|village|locality)/.test(x.category || 'place')
            : x.type === 'STOP' && /RAIL|LONG|HIGHSPEED/.test((x.modes || ['RAIL']).join())
        )
        // (towns of Slovakia come without a country: they count when none is in the right one)
        .filter((x, i, L) => !cc || x.country === cc || (!x.country && !L.some(y => y.country === cc)))
        .sort((a, b) => (a.type === 'STOP') - (b.type === 'STOP'))
        .map(x => {
          const area = (x.areas || []).find(a => a.adminLevel === 4)?.name || '';
          let land = '';
          try {
            land = x.country ? new Intl.DisplayNames([I18N.ui || 'en'], {type: 'region'}).of(x.country) : '';
          } catch (e) {}
          return {name: x.name, area, land, lat: x.lat, lon: x.lon};
        })
        .filter(x => {
          const k = x.name + '|' + x.land + '|' + Math.round(x.lat * 5) + Math.round(x.lon * 5);
          return !seen.has(k) && seen.add(k);
        })
        .slice(0, 4)
    );
  }
  async function stop(name) {
    const r = await TCNet.fetch(`${base()}/geocode?text=${encodeURIComponent(name)}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const L = arr(await r.json());
    return [L.find(x => x.type === 'STOP') || L[0]].filter(Boolean);
  }
  const find = (text, o = {}) => (own() || shut() ? place(text, o) : o.station ? stop(text) : theirs(text, o.cc || ''));

  // ---------- what is inside, and what is missing
  const S = () => {
    const s = own() && get('tc.sources', null);
    return s?.sources?.length ? s : window.TCSources || {sources: [], missing: {}, part: {}};
  };
  // the list that travels with the data of the server: what is really in it, with the date of each file
  async function sources() {
    if (!own()) return;
    const root = base().replace(/\/api\/v1$/, ''),
      one = async p => {
        const r = await TCNet.fetch(root + p, {}, 8000);
        return r.ok ? r.json() : null;
      };
    const a = await one('/sources.json'),
      b = a && (await one('/gb/sources.json').catch(() => null));
    if (arr(a?.sources).length) set('tc.sources', {...a, sources: [...a.sources, ...arr(b?.sources)], ts: TCClock.real()});
  }
  const tagOf = id => {
    const t = String(id || '')
      .replace(/^\d{8}_\d\d:\d\d_/, '')
      .toLowerCase();
    return S()
      .sources.filter(s => t.startsWith(String(s.tag).toLowerCase()) && /^[-_]/.test(t.slice(s.tag.length)))
      .sort((a, b) => b.tag.length - a.tag.length)[0];
  };
  // of the railway or its country itself? (undefined while our own server is off: f-times.js knows the names of the other one)
  const official = id => (own() ? /_gb-rail_/.test(id || '') || !!tagOf(id)?.official : undefined);
  const SITES = {
    AT: ['ÖBB', 'https://www.oebb.at/'],
    BA: ['ŽFBH', 'https://www.zfbh.ba/'],
    BE: ['SNCB', 'https://www.belgiantrain.be/'],
    BG: ['БДЖ', 'https://www.bdz.bg/'],
    CH: ['SBB', 'https://www.sbb.ch/'],
    CZ: ['ČD', 'https://www.cd.cz/'],
    DE: ['Deutsche Bahn', 'https://int.bahn.de/en'],
    DK: ['DSB', 'https://www.dsb.dk/'],
    EE: ['Elron', 'https://elron.ee/'],
    ES: ['Renfe', 'https://www.renfe.com/'],
    FI: ['VR', 'https://www.vr.fi/'],
    FR: ['SNCF Connect', 'https://www.sncf-connect.com/'],
    GB: ['National Rail', 'https://www.nationalrail.co.uk/'],
    GR: ['Hellenic Train', 'https://www.hellenictrain.gr/'],
    'AT-CZ': ['RegioJet', 'https://regiojet.com/'],
    HR: ['HŽ', 'https://www.hzpp.hr/'],
    HU: ['MÁV', 'https://jegy.mav.hu/'],
    IE: ['Irish Rail', 'https://www.irishrail.ie/'],
    NI: ['Translink', 'https://www.translink.co.uk/'],
    IT: ['Trenitalia', 'https://www.trenitalia.com/'],
    LT: ['LTG Link', 'https://ltglink.lt/'],
    LU: ['CFL', 'https://www.cfl.lu/'],
    LV: ['Vivi', 'https://vivi.lv/'],
    NL: ['NS', 'https://www.ns.nl/'],
    NO: ['Entur', 'https://entur.no/'],
    PL: ['PKP', 'https://rozklad-pkp.pl/'],
    PT: ['CP', 'https://www.cp.pt/'],
    RO: ['CFR', 'https://www.cfrcalatori.ro/'],
    RS: ['Srbija Voz', 'https://www.srbvoz.rs/'],
    SE: ['SJ', 'https://www.sj.se/'],
    SI: ['SŽ', 'https://potniski.sz.si/'],
    SK: ['ZSSK', 'https://www.zssk.sk/'],
    TR: ['TCDD', 'https://www.tcddtasimacilik.gov.tr/'],
    UA: ['UZ', 'https://www.uz.gov.ua/'],
    US: ['Amtrak', 'https://www.amtrak.com/'],
    CA: ['VIA Rail', 'https://www.viarail.ca/']
  };
  const away = p => has(p) && !land(p) && (+p.lon < -25 || +p.lon > 45 || +p.lat < 34); // far from what the outlines hold
  // the small states have the railway of their neighbour, and the trains of Northern Ireland are not those of Great Britain
  const RAIL = {MC: 'FR', VA: 'IT', SM: 'IT', LI: 'AT'};
  const rails = p => {
    const cc = land(p);
    return cc === 'GB' && +p.lon < -5.4 && +p.lat > 54 && +p.lat < 55.35 ? 'NI' : RAIL[cc] || cc;
  };
  // the railways between these two places whose timetable we do not have: [{cc, who, all}]
  function gap(f, t) {
    if (!own()) return [];
    const d = S(),
      inside = cc => d.sources.some(s => s.country === cc);
    if (away(f) || away(t)) return [{cc: '', who: '', all: true}];
    let two = [...new Set([rails(f), rails(t)])].filter(Boolean);
    if (two.includes('IE')) two = two.filter(c => c !== 'NI'); // (the trains Belfast – Dublin are in the Irish timetable)
    const
      both = two.length > 1 ? [...two].sort().join('-') : '';
    return [...two, ...(d.part?.[both] ? [both] : [])]
      .map(cc => {
        if (cc === 'GB' && (get('tc.gb', 0) || d.sources.some(s => s.tag === 'gb-rail'))) return null;
        if (cc !== both && (d.missing?.[cc] || !inside(cc))) return {cc, who: d.missing?.[cc] || SITES[cc]?.[0] || '', all: true};
        return d.part?.[cc] ? {cc, who: d.part[cc], all: false} : null;
      })
      .filter(Boolean);
  }
  const gmaps = (f, t) =>
    `https://www.google.com/maps/dir/?api=1&origin=${+f.lat},${+f.lon}&destination=${+t.lat},${+t.lon}&travelmode=transit`;
  // buttons: the railways of the two countries and Google Maps
  function doors(f, t, G = null) {
    const C = G ? G.map(g => g.cc) : [has(f) && rails(f), has(t) && rails(t)],
      L = [...new Set(C)].flatMap(cc => (SITES[cc] ? [SITES[cc]] : !cc && +f?.lon < -25 ? [SITES.US, SITES.CA] : []));
    return `<div class="btns">${L.map(([n, u]) => `<a class="btn small" href="${u}" target="_blank" rel="noopener" data-net>${esc(n)}</a>`).join('')}${has(f) && has(t) ? `<a class="btn small" href="${gmaps(f, t)}" target="_blank" rel="noopener" data-net>Google Maps</a>` : ''}</div>`;
  }
  // L: the journeys that were found, [{at, to}] · mode · err: why there is no answer. '' when there is nothing to say
  function note(f, t, L = [], {mode = 'train', err = null} = {}) {
    // the page of a railway only where it is known which one it is
    if (shut()) {
      const D = doors(f, t, mode === 'train' ? null : []);
      return `<div class="gapn"><p>${SHUT()}${mode === 'train' && /href="(?!https:\/\/www\.google)/.test(D) ? ' ' + tr('Δες τις ώρες στην επίσημη σελίδα.') : ''}</p>${D}</div>`;
    }
    if (!own() || !has(f) || !has(t)) return '';
    const box = (p, G) => `<div class="gapn"><p>${p}</p>${doors(f, t, G)}</div>`;
    const ts = L.find(o => o.kept)?.kept;
    if (ts) return box(keptNote(ts));
    if (err?.down) return box(`${tr('Τα δρομολόγια δεν απαντούν τώρα.')} ${tr('Δες τις ώρες στην εταιρεία ή στο Google Maps.')}`);
    if (err) return '';
    const G = mode === 'train' ? gap(f, t) : away(f) || away(t) ? [{cc: '', who: '', all: true}] : [],
      quick = L.length ? Math.min(...L.map(o => o.to - o.at)) / 36e5 : 0;
    if (G.length) {
      const w = G.map(g => (g.cc ? [g.who, g.cc !== 'NI' && named(g.cc) && `(${named(g.cc)})`].filter(Boolean).join(' ') : '')).filter(Boolean);
      return box(
        `${w.length ? `${tr('Λείπουν τα δρομολόγια από')}: <b>${esc(w.join(', '))}</b>.` : tr('Δεν έχουμε δρομολόγια για αυτή την περιοχή.')} ${L.length ? tr('Μπορεί να υπάρχει πιο γρήγορο τρένο από αυτά εδώ.') : tr('Δες τις ώρες στην επίσημη σελίδα.')}`,
        G
      );
    }
    const km = far(f, t);
    if (mode === 'train' && km > 80 && quick && km / quick < 40)
      return box(tr('Αυτές οι διαδρομές είναι αργές. Ίσως υπάρχει πιο γρήγορη που δεν την έχουμε.'));
    return L.length ? '' : `<div class="gapn">${doors(f, t)}</div>`;
  }
  return {own, shut, base, host, via, ask, plan, planUrl, find, gap, note, doors, official, sources, S, named, land, SITES, keptNote,
    _test: {reset() { till = 0; noGb = 0; places.clear(); }, kept, fold, tidy}};
})();
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      busy = false;
    const href = u => (/^https:\/\//.test(u || '') ? A.esc(u) : '');
    const day = s => (/^\d{4}-\d\d-\d\d/.test(s || '') ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
    function draw() {
      const el = A.$('#sourcesbody');
      if (!el) return;
      const Z = window.TCServer,
        d = Z.S();
      if (Z.shut()) {
        el.innerHTML = `<div class="pad">${Z.note(null, null, [], {mode: ''}).replace(/<div class="btns"><\/div>/, '')}</div>`;
        return;
      }
      if (!Z.own()) {
        const h = Z.host();
        el.innerHTML = `<div class="pad"><p>${tr('Οι ώρες έρχονται από ανοιχτά δεδομένα που δημοσιεύουν οι σιδηρόδρομοι και οι χώρες.')}</p>${h ? `<div class="btns"><a class="btn wide" href="https://${A.esc(h)}/sources/" target="_blank" rel="noopener" data-net>${A.esc(h)}</a></div>` : ''}</div>`;
        return;
      }
      const C = [...new Set(d.sources.map(s => s.country))].sort((a, b) =>
          (a === 'EU') - (b === 'EU') || Z.named(a).localeCompare(Z.named(b), I18N.loc)
        ),
        miss = [...Object.entries(d.missing || {}), ...Object.entries(d.part || {})]
          .filter(([cc]) => cc !== 'GB' || !d.sources.some(s => s.tag === 'gb-rail'))
          .map(([cc, w]) => (Z.named(cc) ? `${Z.named(cc)} (${w})` : w))
          .sort((a, b) => a.localeCompare(b, I18N.loc));
      const li = s =>
        `<li><b>${A.esc(s.name)}</b>${s.official === false ? ` <span class="est">${tr('εκτίμηση')}</span>` : ''}<p>${A.esc(s.credit)}${s.date ? ` – ${day(s.date)}` : ''}</p><small>${A.esc(s.licence)}</small><div class="btns">${href(s.page) ? `<a class="btn small" href="${href(s.page)}" target="_blank" rel="noopener" data-net>${tr('Σελίδα της πηγής')}</a>` : ''}${href(s.url || s.licence_url) ? `<a class="btn small" href="${href(s.url || s.licence_url)}" target="_blank" rel="noopener" data-net>${tr('Άδεια χρήσης')}</a>` : ''}</div></li>`;
      el.innerHTML = `<div class="pad"><p>${tr('Τα δρομολόγια τα δημοσιεύουν οι σιδηρόδρομοι και οι χώρες. Ο server μας τα ενώνει και βρίσκει τη διαδρομή: μια ώρα μπορεί να έχει αλλάξει μετά την ημερομηνία της πηγής.')}</p><p class="muted">${tr('Γράφουμε «εκτίμηση» όταν το αρχείο το έφτιαξε κάποιος άλλος από τα στοιχεία του σιδηρόδρομου.')}</p></div>
      <div class="pad" style="padding-bottom:0"><h3 class="cap">${tr('Τι λείπει')}</h3><p>${A.esc(miss.join(', '))}</p></div>
      ${C.map(cc => `<div class="pad" style="padding-bottom:0"><h3 class="cap">${A.esc(cc === 'EU' ? tr('Σε πολλές χώρες') : Z.named(cc))}</h3></div><ul class="fnd prv">${d.sources.filter(s => s.country === cc).map(li).join('')}</ul>`).join('')}`;
    }
    // two lines of index.html that promise the timetable
    const SAYS = () => [
      ['#v-times .hero p', tr('Η επίσημη σελίδα για κάθε τρένο σου.')],
      ['#v-onboard .hero p', tr('Πού είσαι στη διαδρομή, πότε κατεβαίνεις, τι φαίνεται από το παράθυρο.')]
    ];
    function says() {
      if (!window.TCPlat.play) return;
      for (const [q, t] of SAYS()) {
        const e = A.$(q);
        if (!e) continue;
        e.dataset.was ??= e.textContent;
        e.textContent = window.TCServer.shut() ? t : e.dataset.was;
      }
    }
    return {
      init(api) {
        A = api;
        says();
      },
      route: says,
      views: {
        sources: Object.assign(
          () => {
            draw();
            if (busy || navigator.onLine === false) return;
            busy = true;
            window.TCServer.sources()
              .then(() => A.view === 'sources' && draw())
              .catch(() => {})
              .finally(() => (busy = false));
          },
          {noTrip: true}
        )
      }
    };
  })()
);

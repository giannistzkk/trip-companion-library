/* Dromolo — from a route to a whole trip, without AI (window.TCFill). The step-by-step trip knows dates, cities, trains,
   places to stay and what the traveller wants to see; here every day gets its hours: known sights around each city in walking
   order, meals inside the budget, when to leave for the train, what to do if it rains, a hostel to look at where none is booked,
   the lists, country notes and first steps when something goes wrong.
   Sources, all free: Wikipedia (which places near a point are the most linked to, and their first sentences) and OpenStreetMap
   (hostels). Nothing is invented: no prices, no opening hours, no train times. Without internet the traveller's own sights are
   put in order and the rest is still written. */
(() => {
  const tr = window.I18N ? I18N.t : s => s;
  const pad = n => String(n).padStart(2, '0');
  const hm = m => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
  const has = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
  const esc = s =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const km = (a, b) => TCTimes.km(a, b);
  const r5 = n => Math.max(5, Math.round(n / 5) * 5);
  const el = () => !window.I18N || I18N.ui === 'el';

  // ---------- what kind of place: how long, may one go in late, what is good to know
  const KINDS = () => [
    // [description, what is not, minutes, inside, name, note]
    [
      /museum|gallery|planetarium|aquarium/i,
      110,
      1,
      tr('Μουσείο'),
      tr('Δες ωράριο και εισιτήριο στη σελίδα του πριν πας.')
    ],
    [
      /palace|castle|fortress|citadel|château|residence/i,
      100,
      1,
      tr('Παλάτι ή κάστρο'),
      tr('Οι εξωτερικοί χώροι συχνά ανοίγουν νωρίτερα από τα δωμάτια.')
    ],
    [
      /church|cathedral|basilica|abbey|monastery|chapel|mosque|synagogue|temple|crypt/i,
      40,
      1,
      tr('Ναός'),
      tr('Μπαίνεις ήσυχα, με καλυμμένους ώμους· όχι την ώρα λειτουργίας.')
    ],
    [/park|garden|botanical|forest|island/i, 60, 0, tr('Πάρκο'), tr('Καλό σημείο για διάλειμμα.')],
    [
      /hill|mountain|viewpoint|observation|tower|cable car|funicular/i,
      60,
      0,
      tr('Θέα'),
      tr('Καλύτερα αργά το απόγευμα.')
    ],
    [/beach|lake|waterfront|harbour|harbor|promenade|marina/i, 60, 0, tr('Δίπλα στο νερό'), tr('Ελεύθερα, όλη μέρα.')],
    [/market/i, 50, 0, tr('Αγορά'), tr('Πρωί έχει τα περισσότερα· οι αγορές κλείνουν νωρίς.')],
    [
      /square|plaza|piazza|street|avenue|boulevard|passage|quarter|old town|historic (centre|center|district)|bridge|gate|monument|memorial|fountain|statue|column|arch\b|ruins|amphitheat|archaeolog|roman|city wall/i,
      30,
      0,
      tr('Στον δρόμο'),
      tr('Ελεύθερα, όλη μέρα.')
    ],
    [
      /opera|theat(re|er)|concert hall|library|town hall|city hall|parliament|landmark|historic (building|site)|building|skyscraper|complex/i,
      30,
      0,
      tr('Κτίριο'),
      tr('Αξίζει και μόνο απ’ έξω.')
    ]
  ];
  // places that are a sight only for those who like them (interests.js): [description, not, kind]
  const SPECIAL = () => ({
    sport: [
      /stadium|sports? venue|sporting arena|olympic park|velodrome|racing circuit|swimming venue|ski jump/i,
      /former|demolished|defunct|proposed|basket.*club/i,
      {
        i: 9,
        min: 60,
        inside: true,
        late: false,
        name: tr('Αθλητικός χώρος'),
        note: tr('Δες πρώτα αν έχει αγώνα ή ξενάγηση.')
      }
    ],
    night: [
      /nightclub|music venue|jazz club|cabaret|nightlife|bar (in|district)|pub (in|district)/i,
      /former|demolished|defunct|attack|shooting/i,
      {
        i: 10,
        min: 90,
        inside: false,
        late: true,
        name: tr('Νυχτερινή ζωή'),
        note: tr('Δες πριν πας αν είναι ανοιχτό απόψε.')
      }
    ],
    food: [
      /caf[eé]|coffeehouse|food hall|brewery|winery|chocolate|market hall/i,
      /former|demolished|defunct|company|chain|brand/i,
      {i: 11, min: 40, inside: false, late: true, name: tr('Για φαγητό ή καφέ'), note: ''}
    ]
  });
  function special(d, title, P) {
    const X = SPECIAL();
    for (const k in X) if (P?.likes?.[k] > 0 && X[k][0].test(d) && !X[k][1].test(d)) return {...X[k][2], title};
    return null;
  }
  // never a sight · not a sight, unless it is also one of the things in BUT
  const NEVER =
      /attack|shooting|bombing|massacre|\bprotest|\briot|uprising|earthquake|\baccident|\bcrash|\boperation (in|by|of)\b|military operation|offensive|false.flag|\belection|murder|assassin|\bbattle|\bsiege|treaty|congress of|railway station|metro station|universit|\bschool|college|academy|institut|hospital|clinic|\bcompan|corporation|brand|manufactur|league|\bclub|\bteam|stadium|arena|convention|prison|\bcamp\b|\bhotel|restaurant|embassy|festival|organi[sz]ation|agency|\bbank\b|newspaper|broadcast|airport|\btram|diocese|empire|monarchy|kingdom|duchy|republic|city in|town in|village|legislature|government|political|person|\bborn\b|demolished|destroyed|defunct|proposed/i,
    NOT =
      /\bstation|\brail|metro|subway|district of|municipal|borough|suburb|\bstate\b|capital|commune|region|province|county|nation\b|language|former|cemetery|\bevent/i,
    BUT =
      /museum|gallery|palace|castle|fortress|church|cathedral|basilica|abbey|mosque|synagogue|bridge|square|plaza|street|park|garden|hill|beach|tower|gate|theat|opera|library|funicular/i;
  function kind(d, title = '') {
    if (NEVER.test(d) || (NOT.test(d) && !BUT.test(d.replace(/former.*/i, '')))) return null;
    const K = KINDS();
    const i = K.findIndex(k => k[0].test(d));
    if (i < 0) return null;
    return {i, min: K[i][1], inside: !!K[i][2], name: K[i][3], note: K[i][4], late: [3, 4, 5, 7, 8].includes(i), title};
  }

  // ---------- Wikipedia
  const wiki = l =>
    (window.TCCfg?.first?.('wikipedia') || 'https://{lang}.wikipedia.org/w/api.php').replace('{lang}', l);
  // one request at a time with a breath between them, and never the same one twice while the app is open
  const kept = new Map();
  let line = Promise.resolve();
  function get(url, o) {
    if (!o && kept.has(url)) return Promise.resolve(kept.get(url));
    const p = line.then(() => ask(url, o));
    line = p
      .catch(() => {})
      .then(() => new Promise(z => setTimeout(z, /wikipedia/.test(url) ? Math.min(250, wait()) : 0)));
    return p.then(j => (o || kept.set(url, j), j));
  }
  const wait = () => window.TCFill?.wait ?? 2500;
  async function ask(url, o, n = 0) {
    const r = await TCNet.fetch(url, o);
    // «too many requests», or «too busy» that comes with HTTP 200: twice more after a while, then it is a failure, not an empty city
    const j =
      r.ok || r.status === 429 || r.status >= 500
        ? await r.json().catch(() => ({error: {code: 'HTTP ' + r.status}}))
        : null;
    if (!j) throw new Error('HTTP ' + r.status);
    if (j.error || !r.ok) {
      if (n > 1) throw new Error(j.error?.code || 'HTTP ' + r.status);
      await new Promise(z => setTimeout(z, wait() * (n + 1) * (n + 1)));
      return ask(url, o, n + 1);
    }
    return j;
  }
  const q = o => new URLSearchParams({action: 'query', format: 'json', origin: '*', ...o}).toString();
  const clean = s =>
    String(s || '')
      .replace(/\s*\([^)]*\)$/, '')
      .replace(/,\s[^,]+$/, '');
  // the sights around a city, the best known first: [{name, title, desc, lat, lon, k, rank, text}]. P: what the traveller likes
  async function sights(c, want, P) {
    const out = [],
      seen = new Set(),
      ui = I18N.ui || 'en',
      LK = window.TCLikes,
      liked = !!LK?.on(P);
    const page = async (words, off, base) => {
      const j = await get(
        `${wiki('en')}?${q({generator: 'search', gsrsearch: `${words}nearcoord:5km,${c.lat},${c.lon}`, gsrlimit: 50, gsroffset: off, prop: 'description|coordinates|langlinks', lllang: ui === 'en' ? 'fr' : ui, lllimit: 500, colimit: 50})}`
      );
      const L = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index);
      let n = 0;
      for (const p of L) {
        const x = p.coordinates?.[0],
          k = (liked && special(p.description || '', p.title, P)) || kind(p.description || '', p.title);
        if (!x || !k) continue;
        const own = ui !== 'en' && p.langlinks?.[0]?.['*'],
          s = {
            title: p.title,
            own: own || '',
            name: clean(own || p.title),
            desc: p.description || '',
            lat: x.lat,
            lon: x.lon,
            k,
            text: ''
          };
        if (liked && LK.no(s, P)) continue;
        // the same building twice (a palace and the museum in it): the first is enough
        if (seen.has(s.name) || out.some(o => km(o, s) < 0.04)) continue;
        seen.add(s.name);
        s.rank = base == null ? out.length : base + n;
        n++;
        out.push(s);
      }
      return L.length;
    };
    for (let off = 0; off < 100 && out.length < want; off += 50) if ((await page('', off)) < 50) break;
    // more of what is liked a lot, all in one search
    const more = liked ? LK.LIST.filter(i => P.likes?.[i.id] === 2).map(i => i.find) : [];
    if (more.length)
      await page(`${more.join(' OR ')} `, 0, 8).catch(e => window.TCLog?.log('fill', e.message || String(e)));
    return out;
  }
  // two sentences about each, in the traveller's language where that Wikipedia has them
  async function words(L) {
    const ui = I18N.ui || 'en',
      N = L.filter(s => !s.text && (ui === 'en' || s.own));
    for (let i = 0; i < N.length; i += 20) {
      const B = N.slice(i, i + 20),
        t = s => (ui === 'en' ? s.title : s.own);
      const j = await get(
        `${wiki(ui)}?${q({prop: 'extracts', exintro: 1, explaintext: 1, exchars: 600, exlimit: 20, redirects: 1, titles: B.map(t).join('|')})}`
      );
      const to = {};
      [...(j.query?.normalized || []), ...(j.query?.redirects || [])].forEach(r => (to[r.from] = r.to));
      const by = {};
      Object.values(j.query?.pages || {}).forEach(p => (by[p.title] = p.extract));
      B.forEach(s => {
        let n = t(s);
        for (let z = 0; z < 3 && to[n]; z++) n = to[n];
        s.text = short(by[n]);
      });
    }
  }
  // a full stop after these is not the end of a sentence (St. Stephen's, J. S. Bach, c. 1500)
  const ABBR = "(?<=(?<![\\p{L}\\p{N}])(?:\\p{L}|Sts?|St[aeo]|Mt|Mrs?|Ms|Dr|Fr|Hl|Hll|Αγ))",
    END = new RegExp(`(?<!${ABBR})[.!?](?=\\s+[\\p{Lu}\\p{N}«“"'(])`, 'gu'),
    // «~10′ on foot from St. Stephen's Cathedral.» at the start of a stop: worked out again when the order changes
    WALKED = new RegExp(`^\\s*~?\\d+\\s*(?:′|'|min)(?:[^.]|${ABBR}\\.(?=\\s*\\S)|\\.(?=\\S))*\\.\\s*`, 'u');
  function short(x) {
    let s = String(x || '')
      .replace(/\s*\([^()]*\)/g, '')
      .replace(/\s*\([^()]*\)/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.])/g, '$1')
      .trim();
    const at = [...s.matchAll(END)].map(m => m.index + 1);
    if (at[1]) s = s.slice(0, at[1]); // two sentences
    else if (/\.\.\.$/.test(s)) s = at[0] ? s.slice(0, at[0]) : s.replace(/\s*\([^()]*$/, '').replace(/\.\.\.$/, '…'); // (the answer was cut there)
    if (s.length <= 230) return s;
    if (at[0] > 90 && at[0] <= 230) return s.slice(0, at[0]);
    s = s.slice(0, 230);
    return s.slice(0, s.lastIndexOf(' ')) + '…';
  }
  // what the traveller typed, on the map
  async function locate(name, c) {
    const hit = c.pool.find(s =>
      [s.name, s.title].some(n => fold(n).length > 3 && (fold(n).includes(fold(name)) || fold(name).includes(fold(n))))
    );
    if (hit) return Object.assign(hit, {mine: true, name, k: {...hit.k, min: Math.max(60, hit.k.min)}});
    if (!has(c)) return null;
    for (const l of [...new Set([I18N.ui || 'en', 'en'])]) {
      const j = await get(
        `${wiki(l)}?${q({generator: 'search', gsrsearch: `${name} nearcoord:25km,${c.lat},${c.lon}`, gsrlimit: 1, prop: 'description|coordinates'})}`
      ).catch(() => null);
      const p = Object.values(j?.query?.pages || {})[0],
        x = p?.coordinates?.[0];
      // (the city itself is not the place that was asked for)
      if (x && !/\b(city|capital|municipality|town)\b/i.test(p.description || ''))
        return {
          name,
          title: p.title,
          own: l !== 'en' ? p.title : '',
          lat: x.lat,
          lon: x.lon,
          k: kind(p.description || '') || PLAIN(),
          text: '',
          mine: true
        };
    }
    return null;
  }
  // one name near a city → a real place with its name in the traveller's language, or null. own: typed by the traveller
  async function find(name, c, own) {
    if (!has(c) || fold(name).length < 3) return null;
    const ui = I18N.ui || 'en',
      toks = s =>
        fold(s)
          .split(/[^\p{L}\d]+/u)
          .filter(w => w.length > 3);
    for (const l of own ? [...new Set([ui, 'en'])] : ['en']) {
      const j = await get(
        `${wiki(l)}?${q({generator: 'search', gsrsearch: `${name} nearcoord:20km,${c.lat},${c.lon}`, gsrlimit: 3, prop: 'description|coordinates|langlinks', lllang: l === ui ? 'en' : ui, lllimit: 20})}`
      ).catch(() => null);
      for (const p of Object.values(j?.query?.pages || {}).sort((a, b) => a.index - b.index)) {
        const x = p.coordinates?.[0],
          d = p.description || '',
          other = p.langlinks?.[0]?.['*'] || '';
        // the same place, not something else that only mentions it
        const T = toks(p.title + ' ' + other),
          W = toks(name);
        if (!x || !W.length || !W.some(w => T.some(t => t.startsWith(w.slice(0, 5))))) continue;
        if (/\b(city|capital|municipality|town|country|province|station|railway|compan|people|person|born)\b/i.test(d))
          continue;
        const mine = l === ui ? p.title : other;
        return {
          name: clean(mine || p.title),
          title: l === 'en' ? p.title : other || p.title,
          own: ui === 'en' ? '' : mine,
          desc: l === 'en' ? d : '',
          lat: x.lat,
          lon: x.lon
        };
      }
    }
    return null;
  }
  const PLAIN = () => ({i: -1, min: 60, inside: false, late: true, name: '', note: ''});
  const fold = s =>
    String(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  // the kind of place that the money allows: 30% of the budget goes to sleeping (as in the step-by-step trip), per person and night
  function stayKind(total, nights, people, cur) {
    let r = 1;
    if (cur && cur !== 'EUR')
      try {
        r = JSON.parse(localStorage.getItem('tc.fx')).rates[cur];
      } catch (e) {
        r = 0;
      }
    const one = r && nights ? (total * 0.3) / r / nights / Math.max(1, people || 1) : 0;
    return one >= 80 ? 'hotel' : one >= 45 ? 'room' : 'hostel';
  }
  // i18n-off
  const stayWords = k =>
    ({
      hostel: 'Places to stay: hostels.',
      room: 'Places to stay: guest houses, private rooms or apartments.',
      hotel: 'Places to stay: hotels.'
    })[k] || '';
  // i18n-on
  const TAGS = {
    hostel: [['hostel', 'hostel']],
    room: [
      ['guest house', 'guest_house'],
      ['apartment', 'apartment']
    ],
    hotel: [['hotel', 'hotel']]
  };
  // a place to sleep near the centre, only as something to look at (Photon: the same free OpenStreetMap search that the map uses)
  async function lodging(c, k) {
    // where there is none of that kind (an island without hostels), the next one
    for (const [q, tag] of [k, 'hostel', 'room', 'hotel'].flatMap(x => TAGS[x] || [])) {
      const x = await sleepAt(c, q, tag);
      if (x) return x;
    }
    return null;
  }
  async function sleepAt(c, q, tag) {
    try {
      const j = await get(
        `${window.TCCfg?.first?.('geocode') || 'https://photon.komoot.io/api/'}?q=${encodeURIComponent(q)}&lat=${c.lat}&lon=${c.lon}&osm_tag=tourism:${tag}&limit=15&location_bias_scale=0.1`
      );
      const L = (j.features || [])
        .map(f => ({lat: f.geometry?.coordinates?.[1], lon: f.geometry?.coordinates?.[0], g: f.properties || {}}))
        .filter(x => has(x) && x.g.name && km(x, c) < 6);
      const score = x => km(x, c) - (x.g.street ? 1 : 0);
      const b = L.sort((x, y) => score(x) - score(y))[0];
      return (
        b && {
          name: b.g.name,
          city: c.name,
          addr: [[b.g.street, b.g.housenumber].filter(Boolean).join(' '), b.g.city].filter(Boolean).join(', '),
          lat: b.lat,
          lon: b.lon,
          checkin: tr('πρόταση, δεν έχει κλειστεί')
        }
      );
    } catch (e) {
      return null;
    }
  }

  // ---------- one day
  const WALK = d => r5((d * 1.3 * 60) / 4.6); // minutes on foot for a straight line of d km
  // the next place: near, not seen yet, sensible at this hour. The traveller's own come first
  function choose(c, at, m, left, day = []) {
    const L = c.pool.filter(
      s => !s.used && s.k.i !== 10 && !(s.k.inside && m > 16 * 60 + 15) && m + s.k.min <= left + 20
    );
    if (!L.length) return null;
    // with interests: points (interests.js); without: as it always was
    if (window.TCLikes?.on(c.prefs)) {
      const P = c.prefs,
        top = topOf(c),
        X = L.map(s => [
          s,
          TCLikes.points(s, P, {km: at && has(s) ? km(at, s) : 0, m, day, top: top.includes(s)})
        ]).sort((a, b) => b[1] - a[1]);
      return X[0][1] > -Infinity ? X[0][0] : null;
    }
    const cost = (s, i) =>
      (at && has(s) ? km(at, s) * 6 : 0) +
      i * 0.55 -
      (s.mine ? 40 : 0) +
      (s.k.i === 8 ? 2 : 0) -
      (m > 16 * 60 && s.k.i === 4 ? 4 : 0) +
      (at?.k && at.k.i === s.k.i ? 6 : 0);
    return L.map(s => [s, cost(s, c.pool.indexOf(s))]).sort((a, b) => a[1] - b[1])[0][0];
  }
  // the best known sights of the city, that the traveller did not say «no» to
  const topOf = c =>
    c.pool
      .filter(s => !s.mine && s.k.i < 9)
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
      .slice(0, window.TCLikes?.WEIGHTS.topN ?? 2);
  // why this place, in one line
  function why(s, c, go) {
    const P = c.prefs;
    if (!window.TCLikes?.on(P)) return '';
    const [id, v] = TCLikes.best(s, P),
      a = s.mine
        ? tr('Το ζήτησες εσύ')
        : v > 0
          ? TCLikes.WHY()[id]
          : topOf(c).includes(s)
            ? tr('Από τα πιο γνωστά της πόλης')
            : tr('Είναι στον δρόμο σου');
    return go > 0 ? `${a}, ${tr('{n}′ από την προηγούμενη στάση').replace('{n}', go)}.` : `${a}.`;
  }
  // the row of a visit at minute m, coming from `at`. _s: what the day editor needs (f-day.js); norm() drops it
  function visit(s, m, at, c, min = s.k.min) {
    const d = at && has(at) && has(s) ? km(at, s) : 0,
      w = d ? WALK(d) : 0,
      far = w > (window.TCLikes?.WALK[c.prefs?.walk] || 40),
      go = far ? r5(12 + d * 4) : w,
      how = [
        at && d > 0.05
          ? far
            ? `~${go}′ ${tr('με μέσα μεταφοράς από')} ${who(at)}.`
            : `~${go}′ ${tr('με τα πόδια από')} ${who(at)}.`
          : '',
        esc(s.text) || (s.k.name ? s.k.name + '.' : ''),
        s.mine && s.k.i === 8 ? '' : s.k.note,
        why(s, c, d > 0.05 ? go : 0)
      ];
    return {
      t: `${hm(m)}–${hm(m + min)}`,
      what: `<b>${esc(s.name)}</b>`,
      how: how.filter(Boolean).join(' '),
      ...(at && has(at) && has(s)
        ? {
            mode: far ? 'bus' : 'walk',
            move: far,
            from: {name: at.name, lat: at.lat, lon: at.lon},
            to: {name: s.name, lat: s.lat, lon: s.lon}
          }
        : {}),
      _s: s,
      _m: m,
      _min: min,
      _at: at,
      _go: go
    };
  }
  const who = p => (p.mid ? tr('το κέντρο') : esc(p.name));
  // hours from → to in city c, starting at place `at`
  function walkAround(c, from, to, at, rows, max) {
    const pc = window.TCLikes?.pace(c.prefs) || {gap: 10, max: 6};
    max = Math.max(1, max + pc.max - 6);
    let m = from,
      n = 0;
    const day = rows.filter(r => r._s).map(r => r._s.k.i),
      lunch = from <= 13 * 60 + 30 && to >= 13 * 60 + 45;
    let ate = !lunch;
    const eat = () => {
      rows.push(lunchRow(m, at));
      m += 50;
      ate = true;
    };
    while (n < max) {
      if (!ate && m >= 12 * 60 + 15) eat();
      const s = choose(c, at, m, to, day);
      if (!s) break;
      const r = visit(s, m, at, c);
      if (m + r._go + s.k.min > to + 15) {
        s.skip = true;
        if (c.pool.every(x => x.used || x.skip)) break;
        s.used = true;
        c.later.push(s);
        continue;
      }
      s.used = true;
      m += r._go;
      rows.push(visit(s, m, at, c));
      day.push(s.k.i);
      m += s.k.min + pc.gap;
      m = Math.ceil(m / 5) * 5;
      if (has(s)) at = s;
      n++;
    }
    if (!ate && m < 15 * 60 && m + 40 < to) {
      m = Math.max(m, 13 * 60);
      eat();
    }
    c.later.splice(0).forEach(s => {
      s.used = false;
    });
    c.pool.forEach(s => delete s.skip);
    return {m, at, n};
  }
  const lunchRow = (m, at) => ({
    t: hm(m),
    what: tr('Μεσημεριανό'),
    how: `${at && !at.mid ? tr('Κοντά στο') + ' ' + esc(at.name) + '. ' : ''}${tr('Σάντουιτς, αγορά ή σούπερ μάρκετ. Το «Βρες κάτι κοντά μου» δείχνει φτηνό φαγητό και νερό γύρω σου.')}`,
    _k: 'lunch',
    _m: m,
    _min: 50
  });
  // when the sun goes down at a place, in minutes of its own clock (NOAA's short formula, ± 2′)
  function sunset(p, date) {
    const [y, mo, d] = date.split('-').map(Number),
      rad = Math.PI / 180,
      n = (Date.UTC(y, mo - 1, d) - Date.UTC(y, 0, 0)) / 864e5,
      g = ((2 * Math.PI) / 365) * (n - 1 + 0.75),
      eq =
        229.18 *
        (0.000075 +
          0.001868 * Math.cos(g) -
          0.032077 * Math.sin(g) -
          0.014615 * Math.cos(2 * g) -
          0.040849 * Math.sin(2 * g)),
      dec =
        0.006918 -
        0.399912 * Math.cos(g) +
        0.070257 * Math.sin(g) -
        0.006758 * Math.cos(2 * g) +
        0.000907 * Math.sin(2 * g),
      h = Math.cos(90.833 * rad) / (Math.cos(p.lat * rad) * Math.cos(dec)) - Math.tan(p.lat * rad) * Math.tan(dec);
    if (Math.abs(h) > 1) return null;
    const utc = 720 - 4 * (p.lon - Math.acos(h) / rad) - eq,
      z = window.TCTime?.tzAt?.(p.lat, p.lon);
    if (!z) return null;
    return Math.round(utc + (Date.UTC(y, mo - 1, d, 12) - +TCTime.at(date, 720, z)) / 6e4);
  }
  // after dinner: a view at sunset or a night out, only for those who like it, and never late before an early train
  function evening(c, date, m, at, nextTrain) {
    const P = c.prefs,
      L = P?.likes || {};
    if (!window.TCLikes?.on(P)) return null;
    const near = x =>
      c.pool
        .filter(s => !s.used && x(s) && has(s) && (!has(at) || km(at, s) < 5))
        .sort(
          (a, b) =>
            TCLikes.points(b, P, {km: has(at) ? km(at, b) : 0, m: 0}) -
            TCLikes.points(a, P, {km: has(at) ? km(at, a) : 0, m: 0})
        )[0];
    const set = sunset(c, date),
      v =
        (L.nature > 0 || L.photo > 0) &&
        set &&
        set - 35 >= m &&
        set < 22 * 60 + 15 &&
        near(s => s.k.i === 4 && !/sculpt/i.test(s.desc));
    if (v) return {s: v, m: Math.floor((set - 35) / 5) * 5, min: 45, set};
    const early = nextTrain != null && nextTrain < 10 * 60,
      b = L.night > 0 && !early && near(s => s.k.i === 10);
    return b ? {s: b, m: Math.max(m, 21 * 60 + 30), min: 90} : null;
  }

  // T: what the step-by-step trip knows (norm()), C: its cities [{name, lat, lon, n}], on(part, text)
  async function make(T, C, on = () => {}, prefs = null, sleep = 'hostel') {
    const net = navigator.onLine !== false;
    let failed = 0;
    C = C.map(c => ({...c, pool: [], later: [], prefs}));
    const pc = window.TCLikes?.pace(prefs) || {from: 9 * 60 + 30, to: 18 * 60 + 45},
      full = !!window.TCLikes?.on(prefs);
    // whose day it is: the city slept in; own[k] = what the traveller wrote for that day
    const at = [];
    let k = 0;
    C.forEach(c => {
      for (let i = 0; i < c.n; i++) at[k + i] = c;
      k += c.n;
    });
    const last = C[C.length - 1];
    let i = 0;
    for (const c of C) {
      on((i / C.length) * 0.9, tr('Βρίσκω τι αξίζει να δεις') + ': ' + c.name);
      i++;
      const mine = T.days.flatMap((d, n) =>
        (at[n] || last) === c ? d.rows.filter(r => !r.move).map(r => r.what) : []
      );
      if (net && has(c)) {
        try {
          c.pool = await sights(c, full ? 40 : Math.min(40, 7 * (c.n + 1)), prefs);
        } catch (e) {
          failed++;
          window.TCLog?.log('fill', c.name + ': ' + (e.message || e));
        }
        if (c.avoid) c.pool = c.pool.filter(s => !c.avoid(s)); // already somewhere else in the trip
      }
      for (const m of mine) {
        const n = String(m).replace(/<[^>]*>/g, '');
        // already found on the map while the words were read (f-wish.js)
        const w = c.ideas?.find(x => x.name === n),
          h = w && c.pool.find(x => x.title === w.title || km(x, w) < 0.04);
        const s = w
          ? h
            ? Object.assign(h, {mine: true})
            : {...w, text: '', mine: true, k: kind(w.desc || '', w.title) || PLAIN()}
          : net
            ? await locate(n, c).catch(() => null)
            : null;
        if (s) {
          if (!c.pool.includes(s)) c.pool.unshift(s);
        } else c.pool.unshift({name: n, title: '', lat: NaN, lon: NaN, k: PLAIN(), text: '', mine: true});
      }
      if (net && has(c) && c.n) {
        const own = T.days.some((d, n) => at[n] === c && d.stay != null);
        if (!own) c.bed = await lodging(c, sleep);
      }
    }
    // the days
    const food = T.budget.cats.find(c => c.id === 'food')?.plan || 0;
    T.days.forEach((d, n) => {
      const c = at[n] || last,
        prev = n ? at[n - 1] : null,
        moves = d.rows.filter(r => r.move),
        day1 = T.days.length === 1 && !at[0] && moves.length > 1,
        rows = [];
      const place = x => {
        if (!x) return null;
        const s = T.stays[T.days.find((y, z) => at[z] === x && y.stay != null)?.stay];
        return s && has(s)
          ? {name: s.name, lat: s.lat, lon: s.lon}
          : has(x)
            ? {name: x.name, lat: x.lat, lon: x.lon, mid: true}
            : null;
      };
      const go = moves[0],
        t = go ? mins(go.t) : null,
        fin = moves[moves.length - 1],
        arr = go ? mins((fin.what.match(/\d{1,2}:\d{2}/g) || []).pop()) : null;
      let start = pc.from,
        end = pc.to,
        here = place(c);
      if (go) {
        const pre = go.mode === 'flight' ? 150 : go.mode === 'ferry' ? 75 : go.mode === 'car' ? 15 : 45;
        // the morning in the city one leaves
        if (prev && t != null && t - pre > 11 * 60) {
          const x = walkAround(prev, pc.from, t - pre - 30, place(prev), rows, 3);
          rows.push({
            t: hm(Math.floor(Math.max(x.m, t - pre - 20) / 5) * 5),
            what: tr('Παίρνεις το σακίδιο και φεύγεις'),
            how: tr('Τα περισσότερα καταλύματα κρατούν τις αποσκευές μετά το check-out: ρώτα το πρωί.')
          });
        }
        // an unknown hour: something for the morning, until one knows
        if (prev && t == null) walkAround(prev, pc.from, 13 * 60, place(prev), rows, 2);
        const tip = {
          train: tr('Να είσαι στον σταθμό 15 λεπτά πριν· η αποβάθρα γράφεται στον πίνακα.'),
          bus: tr('Να είσαι στη στάση 15 λεπτά πριν, με το εισιτήριο έτοιμο.'),
          flight: `${tr('Να είσαι στο αεροδρόμιο 2 ώρες πριν, με την κάρτα επιβίβασης στα Έγγραφα.')} ${tr('Ίσως χρειαστεί ανταπόκριση: έλεγξέ το πριν κλείσεις εισιτήριο.')}`,
          ferry: tr('Να είσαι στο λιμάνι 45 λεπτά πριν.'),
          car: tr('Βενζίνη και χάρτης χωρίς internet πριν φύγεις.')
        }[go.mode];
        moves.forEach(r => (r.how = [r.how, tip].filter(Boolean).join(' ')));
        if (day1) {
          // out and back the same day: the sights go between the journeys
          const from = moves.map(r => mins(r.t)),
            to = moves.map(r => mins((r.what.match(/\d{1,2}:\d{2}/g) || []).pop())),
            here = C.filter(x => x === c || x.pool.length),
            step = (18 * 60 + 30 - 10 * 60 - 30) / (moves.length - 1);
          moves.forEach((r, j) => {
            rows.push(r);
            if (j === moves.length - 1) return;
            const x = C[Math.min(C.length - 1, j + (C.length > moves.length - 1 ? 1 : 0))] || c,
              a =
                to[j] != null && to[j] !== from[j]
                  ? to[j] + 20
                  : from[j] != null
                    ? from[j] + 120
                    : 10 * 60 + 30 + step * j;
            walkAround(
              here.includes(x) ? x : c,
              Math.ceil(a / 5) * 5,
              (from[j + 1] ?? 10 * 60 + 30 + step * (j + 1)) - 30,
              has(r.to) ? {name: r.to.name, lat: r.to.lat, lon: r.to.lon} : place(x),
              rows,
              6
            );
          });
        } else rows.push(...moves);
        // home at the end: nothing after it
        if (!at[n]) end = 0;
        else if (t != null) {
          start = Math.max(
            start,
            Math.ceil(((arr != null ? (arr < t ? 1440 : arr) : t + 240) + (fin.mode === 'flight' ? 90 : 45)) / 15) * 15
          );
          here = has(fin.to) ? {name: fin.to.name, lat: fin.to.lat, lon: fin.to.lon} : here;
        } else start = 16 * 60;
      }
      if (end && at[n] && go && start < 22 * 60)
        rows.push({
          t: hm(Math.max(start - 25, 0)),
          what: tr('Αφήνεις το σακίδιο στο κατάλυμα'),
          how: tr('Αν δεν έχει ανοίξει το check-in, το κρατούν στη ρεσεψιόν.')
        });
      if (end) {
        const x = start < 17 * 60 + 45 ? walkAround(c, start, end, go ? here : place(c), rows, 6) : {at: here};
        if (start < 21 * 60) {
          const m = Math.max(19 * 60, start + 15);
          rows.push({
            t: hm(Math.ceil(m / 15) * 15),
            what: tr('Βραδινό'),
            how: `${food ? `${tr('Για φαγητό έχεις περίπου')} ${Math.round(food / T.days.length)} ${T.currency} ${tr('τη μέρα')}. ` : ''}${tr('Μισό χιλιόμετρο μακριά από τα αξιοθέατα οι τιμές πέφτουν.')}`
          });
          const nt = T.days[n + 1]?.rows.find(r => r.move && /train|flight|ferry|bus/.test(r.mode)),
            ev = evening(c, d.date, Math.ceil(m / 15) * 15 + 65, has(x.at) ? x.at : here, nt ? mins(nt.t) : null);
          if (ev) {
            const r = visit(ev.s, ev.m, has(x.at) ? x.at : null, c, ev.min);
            ev.s.used = true;
            if (ev.set) r.how += ` ${tr('Ο ήλιος δύει περίπου στις')} ${hm(ev.set)}.`;
            r._eve = ev.set || 0;
            rows.push(r);
          }
          rows.push({
            t: ev ? hm(ev.m + ev.min + 5) : hm(Math.ceil(m / 15) * 15 + 75),
            what: at[n] ? tr('Βραδινή βόλτα και επιστροφή') : tr('Βραδινή βόλτα'),
            how:
              x.at && x.at.name && x.at !== here
                ? `${tr('Περνάς ξανά από')} ${esc(x.at.name)}. ${tr('Ετοίμασε από το βράδυ ό,τι θέλεις το πρωί.')}`
                : tr('Ετοίμασε από το βράδυ ό,τι θέλεις το πρωί.')
          });
        }
      }
      // what fits nowhere is not lost
      d.rows = rows;
      const first = rows.map(r => mins(r.t)).filter(x => x != null)[0];
      if (first != null) {
        d.wake = hm(Math.max(0, Math.min(8 * 60, first - 75)));
        d.leave = hm(Math.max(0, first - 30));
      }
      if (at[n]) d.sleep = '23:00';
      const seen = rows.filter(r => r._s).map(r => r.what.replace(/<[^>]*>/g, ''));
      if (!go) d.title = `${c.name}${seen.length ? ': ' + seen.slice(0, 2).join(', ') : ''}`;
      d.route = go ? d.title : c.name;
      d.how = go
        ? {train: tr('Τρένο'), bus: tr('Λεωφορείο'), flight: tr('Πτήση'), ferry: tr('Πλοίο'), car: tr('Αυτοκίνητο')}[
            go.mode
          ] || ''
        : tr('Με τα πόδια');
      if (food) d.foodBudget = Math.round(food / T.days.length);
      d.meals = [
        {
          h: tr('Πρωινό'),
          t: T.days.length === 1 && !at[0] ? tr('στο σπίτι ή από φούρνο') : tr('στο κατάλυμα ή από φούρνο'),
          sub: d.wake ? hm(mins(d.wake) + 25) : ''
        },
        {
          h: tr('Μεσημέρι'),
          t:
            go && t != null && t < 14 * 60 && (arr == null || arr > 13 * 60)
              ? tr('κάτι από σούπερ μάρκετ για τον δρόμο')
              : tr('κάτι πρόχειρο κοντά στα αξιοθέατα'),
          sub: ''
        },
        ...(end
          ? [
              {
                h: tr('Βράδυ'),
                t:
                  sleep === 'hostel'
                    ? tr('ζεστό φαγητό, ή κουζίνα του hostel αν έχει')
                    : tr('ζεστό φαγητό κοντά στο κατάλυμα'),
                sub: ''
              }
            ]
          : [])
      ];
      const wet = c.pool.find(s => s.k.i === 0 && !s.used) || c.pool.find(s => s.k.i === 0);
      d.wrong = [
        wet && end ? `${tr('Αν βρέχει')}: ${esc(wet.name)}.` : '',
        go && go.mode === 'train' ? tr('Αν χάσεις το τρένο: Εργαλεία → «Έχασα το τρένο» δείχνει τα επόμενα.') : ''
      ]
        .filter(Boolean)
        .join(' ');
    });
    // a sight of the traveller that found no hour goes to the lightest day of its city
    C.forEach(c =>
      c.pool
        .filter(s => s.mine && !s.used)
        .forEach(s => {
          const L = T.days.filter((d, n) => (at[n] || last) === c);
          const d = L.sort((a, b) => a.rows.length - b.rows.length)[0];
          d?.rows.push({
            t: '',
            what: `<b>${esc(s.name)}</b>`,
            how: tr('Δεν χώρεσε στις ώρες της μέρας: βάλ’ το όπου σε βολεύει.')
          });
        })
    );
    // the words of the places that were chosen
    on(0.92, tr('Γράφω το πρόγραμμα κάθε μέρας…'));
    if (net) {
      const used = C.flatMap(c => c.pool.filter(s => s.used));
      await words(used).catch(() => {});
      T.days.forEach((d, n) =>
        d.rows.forEach(r => {
          if (!r._s?.text) return;
          const c = C.find(x => x.pool.includes(r._s)),
            x = visit(r._s, r._m, r._at, c, r._min);
          r.how = x.how + (r._eve ? ` ${tr('Ο ήλιος δύει περίπου στις')} ${hm(r._eve)}.` : '');
        })
      );
    }
    // what each city has little of
    const few = full
      ? C.filter(c => c.n && c.pool.length).flatMap(c =>
          TCLikes.LIST.filter(
            i => prefs.likes?.[i.id] > 0 && c.pool.filter(s => !s.mine && TCLikes.of(s).includes(i)).length < 2
          ).map(i => ({city: c.name, id: i.id}))
        )
      : [];
    // places to sleep, to look at
    C.forEach(c => {
      if (!c.bed) return;
      const j = T.stays.push(c.bed) - 1;
      T.days.forEach((d, n) => {
        if (at[n] === c && d.stay == null) {
          d.stay = j;
          d.night = '';
        }
      });
    });
    T.stays.forEach((s, j) => {
      const D = T.days.filter(d => d.stay === j);
      if (D.length && !s.nights) s.nights = `${D.length} ${D.length === 1 ? tr('νύχτα') : tr('νύχτες')}`;
    });
    extras(T, C, sleep);
    on(1, tr('Ελέγχω ότι όλα ταιριάζουν…'));
    return {
      trip: T,
      failed: net ? failed : C.length,
      few,
      pools: C.map(c => ({name: c.name, lat: c.lat, lon: c.lon, n: c.n, pool: c.pool}))
    };
  }
  const mins = t => {
    const m = /(\d{1,2}):(\d{2})/.exec(t || '');
    return m ? +m[1] * 60 + +m[2] : null;
  };

  // ---------- lists, notes, first steps in trouble (Greek or English, like the rest of a trip's own text)
  // i18n-off
  function extras(T, C, sleep = 'hostel') {
    const G = el(),
      t = (a, b) => (G ? a : I18N.ui === 'en' || I18N.t(a) === a ? b : I18N.t(a)),
      L = (a, b) => (Array.isArray(a) ? a.map((v, i) => t(v, b[i])) : t(a, b));
    const modes = new Set(T.days.flatMap(d => d.rows.map(r => r.mode)));
    const lists = [
      {
        name: L('Προετοιμασία', 'Preparation'),
        groups: [
          {
            h: L('Τώρα', 'Now'),
            items: [
              L('Ταυτότητα ή διαβατήριο σε ισχύ', 'Valid ID card or passport'),
              L('Καταλύματα, με δωρεάν ακύρωση όπου γίνεται', 'Places to stay, with free cancellation where possible'),
              ...(modes.has('train')
                ? [
                    L(
                      'Κράτηση θέσης στα τρένα που την απαιτούν (Εργαλεία → Κλείσε θέση στα τρένα)',
                      'Seat reservations for trains that need one (Tools → Reserve seats on trains)'
                    )
                  ]
                : []),
              ...(modes.has('flight') ? [L('Αεροπορικά εισιτήρια', 'Flights')] : []),
              L(
                'Ευρωπαϊκή Κάρτα Ασφάλισης Ασθένειας ή ταξιδιωτική ασφάλεια',
                'European Health Insurance Card or travel insurance'
              )
            ]
          },
          {
            h: L('Έναν μήνα πριν', 'One month before'),
            items: [
              L('Εισιτήρια για μουσεία που γεμίζουν', 'Tickets for museums that sell out'),
              L('Έλεγχος ωρών (Εργαλεία → Ισχύουν οι ώρες μου;)', 'Check the times (Tools → Are my train times still right?)'),
              L('Κάρτα χωρίς προμήθεια στο εξωτερικό', 'A card without foreign fees'),
              L('Περιαγωγή ή eSIM για κάθε χώρα', 'Roaming or eSIM for each country')
            ]
          },
          {
            h: L('Μία μέρα πριν', 'The day before'),
            items: [
              L('Προετοιμασία χωρίς internet (Εργαλεία)', 'Offline preparation (Tools)'),
              L('Φωτογραφίες των χαρτιών στα Έγγραφα', 'Photos of your papers in Documents'),
              L('Αντίγραφο ασφαλείας', 'Backup'),
              L('Κάποιος στο σπίτι έχει το πρόγραμμα', 'Someone at home has the plan')
            ]
          }
        ]
      },
      {
        name: L('Σακίδιο', 'Backpack'),
        groups: [
          {
            h: L('Χαρτιά και χρήματα', 'Papers and money'),
            items: L(
              ['ταυτότητα ή διαβατήριο', 'κάρτα υγείας', 'δύο κάρτες σε διαφορετικά σημεία', '€50 μετρητά'],
              ['ID or passport', 'health card', 'two cards kept apart', '€50 in cash']
            )
          },
          {
            h: L('Ρούχα', 'Clothes'),
            items: L(
              [
                '4–5 μπλούζες',
                '2 παντελόνια ή σορτς',
                'εσώρουχα και κάλτσες για 5 μέρες',
                'ζακέτα',
                'αδιάβροχο',
                'άνετα παπούτσια',
                'σαγιονάρες'
              ],
              [
                '4–5 tops',
                '2 trousers or shorts',
                'underwear and socks for 5 days',
                'warm layer',
                'rain jacket',
                'comfortable shoes',
                'flip-flops'
              ]
            )
          },
          {
            h: L('Ηλεκτρονικά', 'Electronics'),
            items: L(
              ['φορτιστής', 'power bank', 'ακουστικά', 'αντάπτορας, αν χρειάζεται'],
              ['charger', 'power bank', 'headphones', 'adapter, if needed']
            )
          },
          {
            h: L('Υγιεινή', 'Toiletries'),
            items: L(
              ['νεσεσέρ (υγρά ως 100 ml)', 'πετσέτα που στεγνώνει γρήγορα', 'αντηλιακό', 'μικρό φαρμακείο'],
              ['wash bag (liquids up to 100 ml)', 'quick-dry towel', 'sunscreen', 'small first-aid kit']
            )
          },
          {
            h:
              sleep === 'hostel'
                ? L('Για hostel και δρόμο', 'For hostels and the road')
                : L('Για τον δρόμο', 'For the road'),
            items: L(
              [
                ...(sleep === 'hostel' ? ['λουκέτο'] : []),
                'ωτοασπίδες και μάσκα ύπνου',
                'παγούρι',
                'δοχείο φαγητού και πιρούνι'
              ],
              [...(sleep === 'hostel' ? ['padlock'] : []), 'earplugs and eye mask', 'water bottle', 'food box and fork']
            )
          }
        ]
      }
    ];
    T.lists = [
      ...T.lists,
      ...lists.map(l => ({
        note: '',
        daily: false,
        info: [],
        ...l,
        groups: l.groups.map(g => ({w: '', ...g, items: g.items.map(t => ({t, done: false}))}))
      }))
    ];
    const P = window.TCX.find(x => x._test?.countryOf && x._test.info)?._test,
      seen = new Set(),
      by = [];
    T.days.forEach(d => {
      const c = P?.countryOf(d);
      if (c && !seen.has(c[1])) {
        seen.add(c[1]);
        by.push(P.info(c));
      }
    });
    if (by.length) {
      T.info.push({
        h: L('Ανά χώρα', 'By country'),
        note: '',
        items: by.map(
          I =>
            `<b>${esc(I.name)}:</b> ${[I.emerg ? '112 · ' + I.emerg : '112', L('πρίζες', 'plugs') + ' ' + I.plug, I.cur, I.tip].filter(Boolean).map(esc).join(' · ')}`
        )
      });
    }
    T.info.push({
      h: L('Πριν βασιστείς στο πρόγραμμα', 'Before you rely on this plan'),
      note: '',
      items: [
        L(
          'Οι ώρες των επισκέψεων είναι πρόταση: έλεγξε ωράρια και εισιτήρια.',
          'The hours of the visits are a suggestion: check opening times and tickets.'
        ),
        L('Τα καταλύματα που γράφουν «πρόταση, δεν έχει κλειστεί» είναι ιδέες: κλείσ’ τα εσύ.', 'Places to stay marked as a suggestion are not booked.'),
        L(
          'Αξιοθέατα και κείμενα: Wikipedia (CC BY-SA). Καταλύματα: © συνεισφέροντες του OpenStreetMap.',
          'Sights and texts: Wikipedia (CC BY-SA). Places to stay: © OpenStreetMap contributors.'
        )
      ]
    });
    if (modes.has('train') || modes.has('bus'))
      T.transport.push({
        h: L('Πριν από κάθε διαδρομή', 'Before every journey'),
        note: '',
        items: L(
          [
            window.TCServer?.shut()
              ? 'Γράψε την ώρα από το εισιτήριό σου. Η επίσημη σελίδα κάθε τρένου είναι στο Εργαλεία → Ισχύουν οι ώρες μου;'
              : 'Δες την ώρα στο Εργαλεία → Ισχύουν οι ώρες μου; Το σημάδι «εκτίμηση» φεύγει όταν βγει το δρομολόγιο της μέρας.',
            'Αποβάθρα: στον πίνακα του σταθμού 15–20 λεπτά πριν.',
            ...(T.pass
              ? ['Μέρα πάσου: πρόσθεσε τη διαδρομή στην εφαρμογή του πάσου πριν ανέβεις.']
              : ['Εισιτήριο: στην εφαρμογή του σιδηροδρόμου, συχνά φτηνότερα από πριν.']),
            'Φύλαξε το εισιτήριο στα Έγγραφα, για να ανοίγει χωρίς internet.'
          ],
          [
            window.TCServer?.shut()
              ? 'Write the time from your ticket. The official page of every train is in Tools → Are my train times still right?'
              : 'Check the time in Tools → Are my train times still right? The “estimate” mark goes away once that day’s timetable is published.',
            'Platform: on the station board 15–20 minutes before.',
            ...(T.pass
              ? ['Pass day: add the journey in the pass app before boarding.']
              : ['Ticket: in the railway’s app, often cheaper in advance.']),
            'Keep the ticket in Documents, so that it opens offline.'
          ]
        )
      });
    T.sos.blocks.push(
      {
        h: L('Αν χάσεις ταυτότητα ή διαβατήριο', 'If you lose your ID or passport'),
        note: '',
        items: L(
          [
            'Δήλωσέ το στην αστυνομία και κράτα το χαρτί.',
            'Πάρε την πρεσβεία ή το προξενείο της χώρας σου για προσωρινό έγγραφο.',
            'Δείξε τη φωτογραφία που έχεις στα Έγγραφα.'
          ],
          [
            'Report it to the police and keep the paper.',
            'Call your country’s embassy or consulate for an emergency travel document.',
            'Show the photo you keep in Documents.'
          ]
        )
      },
      {
        h: L('Αν χάσεις πορτοφόλι ή κάρτα', 'If you lose your wallet or card'),
        note: '',
        items: L(
          [
            'Πάγωσε την κάρτα από την εφαρμογή της τράπεζας.',
            'Συνέχισε με τη δεύτερη κάρτα.',
            'Δήλωση στην αστυνομία, αν έγινε κλοπή.'
          ],
          [
            'Freeze the card in the bank’s app.',
            'Go on with the second card.',
            'Report to the police if it was stolen.'
          ]
        )
      },
      {
        h: L('Αν αρρωστήσεις', 'If you get sick'),
        note: '',
        items: L(
          ['Σοβαρό: 112.', 'Ελαφρύ: φαρμακείο, συχνά αρκεί.', 'Στο δημόσιο νοσοκομείο δείχνεις την Ευρωπαϊκή Κάρτα.'],
          ['Serious: 112.', 'Minor: a pharmacy is often enough.', 'In a public hospital show the European card.']
        )
      }
    );
  }
  // i18n-on

  // the same trip in words for the AI (f-tripgen.js), with everything that is already decided
  // i18n-off
  function brief(T, C) {
    const G = el(),
      L = [];
    L.push(
      G
        ? `Ταξίδι «${T.title}», από ${T.days[0].date} ως ${T.days[T.days.length - 1].date}.`
        : `Trip “${T.title}”, from ${T.days[0].date} to ${T.days[T.days.length - 1].date}.`
    );
    L.push(
      (G ? 'Πόλεις με τη σειρά: ' : 'Cities in order: ') +
        C.map(c => `${c.name}${c.land ? ' (' + c.land + ')' : ''} ${c.n} ${G ? 'νύχτες' : 'nights'}`).join(', ') +
        '.'
    );
    if (T.days.length === 1 && !T.stays.length)
      L.push(
        G
          ? 'Μονοήμερη εκδρομή: γυρίζω το ίδιο βράδυ και δεν μένω πουθενά.'
          : 'A day trip: I go back the same evening and stay nowhere.'
      );
    T.days.forEach(d => {
      const p = s => String(s || '').replace(/<[^>]*>/g, '');
      const R = d.rows.map(r =>
        r.move
          ? `${r.mode}: ${r.from?.name} → ${r.to?.name}${r.t && !/~/.test(r.t) ? ` ${G ? 'στις' : 'at'} ${r.t} (${G ? 'αποφασισμένο' : 'decided'}) ${p(r.what)}` : ''}`
          : `${G ? 'θέλω να δω' : 'I want to see'}: ${p(r.what)}`
      );
      if (R.length) L.push(`${d.date}: ${R.join('; ')}`);
    });
    T.stays.forEach(s => L.push(`${G ? 'Έχω κλείσει' : 'I have booked'}: ${s.name}, ${s.city}. ${s.addr} ${s.code}`));
    if (T.pass)
      L.push(
        `${G ? 'Πάσο' : 'Pass'}: ${T.pass.name}${T.pass.days ? `, ${T.pass.days} ${G ? 'μέρες ταξιδιού' : 'travel days'}` : ''}.`
      );
    else L.push(G ? 'Δεν έχω πάσο.' : 'I have no pass.');
    const sum = T.budget.cats.reduce((n, c) => n + c.plan, 0);
    if (sum) L.push(`Budget: ${sum} ${T.currency}.`);
    if (T.people.length) L.push(`${G ? 'Ταξιδεύουν' : 'Travellers'}: ${T.people.join(', ')}.`);
    return L.join('\n');
  }
  // i18n-on
  window.TCFill = {
    WALKED,
    make,
    brief,
    stayKind,
    stayWords,
    sights,
    words,
    locate,
    find,
    visit,
    lunchRow,
    topOf,
    sunset,
    km,
    has,
    _test: {extras, kind, short, choose, sights, words, special, evening}
  };
})();

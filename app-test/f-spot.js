/* Dromolo — «find me a toilet for the second day at noon»: the assistant answers with real places of OpenStreetMap, never from the memory
   of an AI. It understands what, which day and what time in five languages, finds where the programme is at that hour, looks around it with
   f-near.js (kept places first, then the net) and shows up to three on a small map of our own with the same numbers in a list.
   For other places that the AI speaks of (sights, quarters) there is a map only when they were found near the town of that day.
   window.TCSpot = {read, find, seen, html, drawn, KINDS}; the answer is a message of f-ask.js with `spot` */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const R = 1200, // metres
      SHOW = 3;
    let A;
    const has = p => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
    const plain = s => A.plain(s);
    const km = (a, b) => TCTimes.km(a, b);
    // on foot: an estimate from the distance, as in «Near me»
    const walk = d => Math.max(1, Math.round((d * 1.25) / 0.075));
    const fold = s => A.fold(String(s || '')).replace(/ς/g, 'σ');

    // ---------- the question
    // i18n-off
    const KIND = {
      wc: /τουαλετ|(?<!\p{L})wc(?!\p{L})|αποχωρητηρι|\btoilets?\b|\brestrooms?\b|\bbathrooms?\b|\baseos?\b|\bbanos?\b|\bservicios publicos\b|\bklos?\b|\btoiletten?\b|\bbagn[oi]\b|\bgabinett[oi]\b/u,
      water: /(?<!\p{L})νερο(?!\p{L})|βρυσ(?:η|εσ)(?!\p{L})|\bdrinking (?:water|fountain)|\bwater\b|\bagua\b|\btrinkwasser|\btrinkbrunnen|\bwasser\b|\bacqua\b|\bfontanell[ae]\b/u,
      pharmacy: /φαρμακει|\bpharmac(?:y|ies)\b|\bdrugstores?\b|\bchemist\b|\bfarmaci[ae]s?\b|\bapotheken?\b/u,
      shop: /σουπερ ?μαρκετ|μινι ?μαρκετ|παντοπωλει|\bsuper ?market|\bmini ?market|\bsupermercad|\bsupermarkt|\bsupermercat|\bgrocer|\bconvenience store|\blebensmittel|\balimentari\b/u,
      coffee: /(?<!\p{L})καφε(?:σ|δεσ|δακι)?(?!\p{L})|καφετερι|\bcoffee\b|\bcafes?\b|\bcafeteri|\bkaffee\b|\bcaffe\b/u,
      food: /(?<!\p{L})φα(?:ω|με)(?!\p{L})|φαγητο|εστιατορ|ταβερν|σουβλακ|πεινα|\bfame\b|\b(?:to|can i|can we) eat\b|\brestaurants?\b|\bfood\b|\blunch\b|\bdinner\b|\bhungry\b|\bcomer\b|\bcenar\b|\brestaurantes?\b|\bcomida\b|\bhambre\b|\bessen\b|\bhunger\b|\bristorant[ei]\b|\bmangiare\b|\btrattori[ae]\b/u,
      bench: /παγκακ|(?<!\p{L})να (?:καθισ|κατσ)|\bbench(?:es)?\b|\bsit down\b|\bbancos? (?:para|donde) sentar|\bsentarme\b|\b(?:sitz|park)b[aä]nke?\b|\bhinsetzen\b|\bpanchin[ae]\b|\bsedermi\b/u,
      view: /(?<!\p{L})θεα(?!\p{L})|\bviewpoints?\b|\b(?:a|good|nice|best|great) view\b|\bmirador(?:es)?\b|\baussicht|\bbelvedere\b|\bpanoram|\bbuenas vistas\b|\bbella vista\b/u
    };
    // it asks to find a place, not what something costs, how it is said or whether it is good
    const SEEK =
      /(?<!\p{L})(?:που|βρεσ|βρεισ|βρω|βρουμε|βρισκ\p{L}*|ψαξε|ψαχν\p{L}*|κοντ\p{L}*|διπλα|υπαρχ\p{L}*|εχει|θελω|χρειαζομαι|δειξε|ξερεισ)(?!\p{L})|\b(?:where|find|near(?:by|est)?|clos(?:e|est)|around|looking for|need|is there|are there|any|show me)\b|\b(?:donde|busca\w*|encuentra\w*|encontrar|cerca\w*|necesito|hay|quiero|muestra\w*)\b|\b(?:wo|finde?|such\w*|nah\w*|nachste\w*|brauche|gibt es|zeig\w*)\b|\b(?:dove|trova\w*|cerc\w*|vicin\w*|bisogno|voglio|mostra\w*)\b|(?<!\p{L})c['’]e(?!\p{L})/u;
    const OTHER =
      /ποσο (?:κοστιζ|κανει|εχει)|(?<!\p{L})τιμ(?:η|εσ)(?!\p{L})|πωσ (?:λε|παραγγ|ζηταω)|παραδοσιακ|τι (?:να|αξιζει να|πρεπει να) (?:φα|δοκιμ|παρ|πι)|γιατι|αξιζει|ποσιμο ειναι|πινεται|ξοδε|budget|μπατζετ|\bhow (?:much|do (?:i|you) (?:say|order|ask))|\bwhat (?:to|should i|can i|do (?:they|people|locals)) (?:eat|try|buy|drink)|\bsafe to drink|\bwhy\b|\bworth\b|\bcuanto (?:cuesta|vale)|\bcomo se (?:dice|pide)|\bque (?:comer|probar|beber|puedo comer)|\bpor que\b|\bwas (?:kostet|soll|kann|isst)|\bwie (?:viel|sagt|bestell)|\bwarum\b|\bquanto costa|\bcome si (?:dice|ordina)|\b(?:cosa|che cosa) (?:mangiare|provare|bere)|\bperche\b/u;
    const TASTE = /(?<!\p{L})(?:καλα|καλο\p{L}*|καλυτερ\p{L}*|ωραι\p{L}*|φτην\p{L}*|φθην\p{L}*|νοστιμ\p{L}*)(?!\p{L})|\b(?:well|best|good|nice|cheap\w*|tasty|local|bien|mejor\w*|buen\w*|barato\w*|gut\w*|beste\w*|gunstig\w*|billig\w*|lecker\w*|bene|miglior\w*|buon\w*|economic\w*)\b/u;
    const STAY = /καταλυμ|ξενοδοχ|διαμον|\bhostel|\bhotel|\bairbnb|\bmy (?:stay|room|place)\b|\bthe stay\b|\balojamiento|\bunterkunft|\balloggio|\balbergo/u;
    const HERE = /(?<!\p{L})(?:κοντα μου|εδω|διπλα μου|γυρω μου)(?!\p{L})|\b(?:near me|around me|here|nearby)\b|\b(?:cerca de mi|aqui)\b|\b(?:in meiner nahe|hier)\b|\b(?:vicino a me|qui)\b/u;
    const NEARTO = /(?:(?<!\p{L})(?:κοντα (?:σε|στ\p{L}*)|διπλα (?:σε|στ\p{L}*)|γυρω απο\p{L}*(?: τ\p{L}+)?)|\b(?:near(?: to)?|close to|next to|around|cerca de(?:l| la| los| las)?|junto a(?:l| la)?|in der nahe (?:von|des|der|vom)|nahe|neben|bei(?:m)?|vicino (?:a|al|alla|allo|ai|agli|alle)|accanto a\p{L}*))\s+(.+)$/u;
    // (the first that fits: «nachmittag» holds «mittag», «afternoon» holds «noon»)
    const PART = [
      [1020, /απογευμα|\bafternoon|\bpor la tarde|\besta tarde|\bnachmittag|\bpomeriggio/],
      [780, /μεσημερι|\bnoon\b|\bmidday|\blunch ?time|\bmediodia|\bmittag|\bmezzogiorno/],
      [570, /(?<!\p{L})πρωι|\bmorning|\bpor la manana|\bvormittag|\b(?:am|heute|fruhen?) morgen\b|\bmorgens\b|\bmattin/u],
      [1380, /(?<!\p{L})(?:τη )?νυχτα(?!\p{L})|\b(?:at|late) night|\bnachts\b|\bdi notte\b/u],
      [1230, /βραδυ|αποψε|\bevening|\btonight|\besta noche|\bpor la noche|\babends?\b|\bsera\b|\bstasera/]
    ];
    // i18n-on
    // → {kind, di, m (minutes, or null), at: {name, lat, lon, how}} or null: not a question for this
    function read(q) {
      if (!A.T?.days?.length) return null;
      const f = fold(TCClock.h24 ? TCClock.h24(q) : q);
      if (f.length > 220 || OTHER.test(f)) return null;
      const k = Object.keys(KIND)
        .map(k => [k, f.search(KIND[k])])
        .filter(x => x[1] >= 0)
        .sort((a, b) => a[1] - b[1])[0]?.[0];
      if (!k) return null;
      const near = HERE.test(f) || NEARTO.test(f);
      // «where do we eat well», «the best coffee»: taste, the map does not know it (with «near …» it is a question for the map)
      if (!near && (k === 'food' || k === 'coffee') && TASTE.test(f)) return null;
      // («toilet?», «coffee in Milan in the afternoon»: no verb, the place comes first)
      const n = (f.match(/[\p{L}\d]+/gu) || []).length,
        w = when(q, f);
      if (!SEEK.test(f) && !near && n > 3 && !(n < 11 && f.search(KIND[k]) < 12 && (w.said || w.town || w.day))) return null;
      return {kind: k, near, ...w};
    }
    function when(q, f) {
      const T = A.T,
        W = TCSay.when(q),
        now = T.days.findIndex(d => d.date === A.today()),
        // a town of the trip and no day: its first day
        town = W.L.length ? null : townIn(f),
        di = W.L.length ? W.L[0] : town ? (town.days.includes(now) ? now : town.days[0]) : now >= 0 ? now : A.curDay();
      const part = PART.find(x => x[1].test(f))?.[0] ?? null,
        live = di === now && !W.L.length && !town;
      let m = W.t ? A.mins(W.t) : part;
      if (m == null && live) {
        const c = TCClock.date();
        m = c.getHours() * 60 + c.getMinutes();
      }
      return {di, m, said: !!W.t || part != null, day: W.L.length > 0, now: live && !W.t && part == null, stay: STAY.test(f), here: HERE.test(f), to: NEARTO.exec(f)?.[1] || '', town: !!town};
    }
    function townIn(f) {
      const L = window.TCChange?.towns(A.T) || [];
      return L.find(b => {
        const n = fold(b.name),
          s = n.length > 5 ? n.slice(0, -2) : n;
        return n.length > 2 && new RegExp(`(?<!\\p{L})${s.replace(/[^\p{L}\d ]/gu, '.')}\\p{L}{0,3}(?!\\p{L})`, 'u').test(f);
      });
    }
    // where the programme is on that day at that minute: {name, lat, lon, how: 'stop' | 'stay' | 'here', road}
    function where(P) {
      const T = A.T,
        d = T.days[P.di];
      if (!d) return null;
      const home = i => {
        const s = T.stays[T.days[i]?.stay];
        return has(s) ? {name: plain(s.name || s.city), lat: s.lat, lon: s.lon, how: 'stay', stay: T.days[i].stay} : null;
      };
      if (P.stay) return home(P.di);
      if (P.to) {
        const W = TCChange.which(T, P.to, {day: P.said || P.day ? P.di : null, today: P.di}),
          x = W.one || (W.sure && W.list?.[0]);
        if (x && has(x.r?.to)) return {name: plain(x.r.to.name || x.name), lat: x.r.to.lat, lon: x.r.to.lon, how: 'stop', di: x.i};
      }
      if (P.m == null) return home(P.di) || rowAt(d, 720) || home(P.di - 1);
      // on a train at that hour: one looks where it arrives
      const go = window.TCChange?.road(T, P.di, P.m),
        to = go?.r.to;
      if (has(to)) return {name: plain(to.name), lat: to.lat, lon: to.lon, how: 'stop', road: go.end};
      return rowAt(d, P.m) || (P.m < 720 ? home(P.di - 1) || home(P.di) : home(P.di) || home(P.di - 1));
    }
    function rowAt(d, m) {
      let last = null,
        first = null;
      for (const r of d.rows) {
        const [a] = A.fromTo(r.t);
        if (a == null) continue;
        const p = has(r.to) ? r.to : has(r.from) ? r.from : null;
        if (!p) continue;
        const x = {name: plain(p.name || r.what), lat: p.lat, lon: p.lon, how: 'stop', ri: d.rows.indexOf(r)};
        if (a <= m) last = x;
        else if (!first) first = has(r.from) ? {...x, name: plain(r.from.name), lat: r.from.lat, lon: r.from.lon} : x;
      }
      return last || first;
    }

    // ---------- the places
    const LABEL = () => ({
      wc: tr('Δημόσια τουαλέτα'),
      water: tr('Βρύση με νερό'),
      pharmacy: tr('Φαρμακείο'),
      shop: tr('Σούπερ μάρκετ'),
      coffee: tr('Καφές'),
      food: tr('Φαγητό'),
      bench: tr('Παγκάκι'),
      view: tr('Θέα')
    });
    const FREEAIR = ['bench', 'view', 'water'];
    // what is written under the name: only what the map says
    function sub(k, t, x, date, m, cc) {
      const L = [];
      if (t.opening_hours) {
        const i = window.TCHours?.read(t.opening_hours, x, date, m ?? 720, (m ?? 720) + 15, cc) || {st: 'unknown'};
        x.st = m == null ? '' : i.st;
        const h = v => A.hhmm(((v % 1440) + 1440) % 1440);
        if (i.all) L.push(tr('Ανοιχτό όλο το 24ωρο'));
        else if (i.st === 'open' || i.st === 'soon') L.push(`${tr('Ανοιχτό')} ${h(i.from)}–${h(i.to)}`);
        else if (i.st === 'closed') L.push(i.next != null ? `${tr('Κλειστό')}, ${tr('ανοίγει')} ${h(i.next)}` : tr('Κλειστό'));
        else L.push(tr('Δεν ξέρω το ωράριο'));
      } else L.push(FREEAIR.includes(k) ? tr('Ανοιχτός χώρος') : tr('Δεν ξέρω το ωράριο'));
      if (t.fee === 'yes') L.push(tr('Επί πληρωμή'));
      if (t.fee === 'no') L.push(tr('Δωρεάν'));
      if (t.access === 'customers') L.push(tr('Μόνο για πελάτες'));
      return L.join(' · ');
    }
    // P (from read) → a message {text, spot} or {text, err}
    async function find(P) {
      const T = A.T,
        id = A.curId,
        d = T.days[P.di];
      let at = null;
      if (P.here && P.now) at = await gps();
      at ||= where(P);
      if (at?.di != null && at.di !== P.di && !P.said) P = {...P, di: at.di, m: null};
      const D = T.days[P.di] || d;
      const day = `${new Date(D.date + 'T12:00:00Z').toLocaleDateString(I18N.loc, {weekday: 'long', timeZone: 'UTC'})} ${A.dm(D.date)}`,
        moment = day[0].toUpperCase() + day.slice(1) + (P.m != null && at?.how !== 'stay' ? `, ${A.hhmm(P.m)}` : '');
      if (!at)
        return {text: `${tr('Δεν ξέρω πού θα είσαι εκείνη την ώρα.')}\n\n${A.fillIn(tr('{d}: η μέρα δεν έχει σημείο στον χάρτη. Γράψε μου κοντά σε ποια στάση, ή βάλε διεύθυνση στο κατάλυμα.'), {d: moment})}`, own: true};
      const label = LABEL()[P.kind];
      // (the reader of opening hours is a file of the app; without it the hours are «I don't know»)
      await Promise.race([window.TCHours?.load?.(), new Promise(r => setTimeout(r, 3000))]).catch(() => {});
      let got;
      try {
        got = await TCNear.find(P.kind, at.lat, at.lon);
      } catch (e) {
        if (navigator.onLine !== false) return {text: TCNet.why(e), err: true};
        return {text: `${tr('Χωρίς internet δεν μπορώ να ψάξω εκεί.')}\n\n${tr('Δεν έχω αποθηκευμένα μέρη για αυτή την περιοχή. Όσο έχεις internet, πάτα «Κράτα τα για χωρίς internet» στο «Βρες κάτι κοντά μου».')}`, own: true};
      }
      if (A.curId !== id) return null;
      const place = at.how === 'here' ? tr('κοντά στο σημείο που είσαι τώρα') : `${at.how === 'stay' ? tr('κοντά στο κατάλυμα') : tr('κοντά στη στάση')} «${at.name}»`,
        cc = (window.TCLand?.at(at.lat, at.lon) || '').toLowerCase();
      const all = got.items
        .map(x => {
          const o = {n: x.n || '', lat: x.lat, lon: x.lon, d: km(at, x)};
          o.sub = sub(P.kind, x.tags, o, D.date, at.road || P.m, cc);
          return o;
        })
        .filter(x => x.d * 1000 <= R)
        .sort((a, b) => a.d - b.d);
      if (!all.length)
        return {text: `${label}: ${tr('δεν βρήκα τίποτα σε 1200 μέτρα.')}\n\n${moment}, ${place}. ${tr('Μπορεί να υπάρχει και να μην είναι γραμμένο στον χάρτη.')}`, own: true};
      // what says that it is closed at that hour goes last
      const open = all.filter(x => x.st !== 'closed'),
        L = [...open, ...all.filter(x => x.st === 'closed')].slice(0, SHOW),
        out = all.filter(x => x.st === 'closed' && x.d < (L[0].st === 'closed' ? 0 : L[0].d)).length;
      const lead = L[0].st === 'closed' ? tr('Όσα βρήκα κοντά γράφουν κλειστό εκείνη την ώρα.') : A.fillIn(tr('Το πιο κοντινό είναι περίπου {n}′ με τα πόδια.'), {n: walk(L[0].d)});
      const more = [
        `${moment}, ${place}.`,
        at.road && tr('Εκείνη την ώρα είσαι ακόμα στον δρόμο: έψαξα εκεί που φτάνεις.'),
        out && trn(out, tr('{n} πιο κοντά γράφει κλειστό εκείνη την ώρα.'), tr('{n} πιο κοντά γράφουν κλειστό εκείνη την ώρα.')),
        !out && !FREEAIR.includes(P.kind) && new Date(D.date + 'T12:00:00Z').getUTCDay() === 0 && L.some(x => !x.st || x.st === 'unknown') && tr('Την Κυριακή τα ωράρια μπορεί να διαφέρουν.')
      ].filter(Boolean);
      return {
        text: `${lead}\n\n${more.slice(0, 3).join(' ')}`,
        own: true,
        spot: {kind: P.kind, date: D.date, t: P.said && P.m != null ? A.hhmm(at.road ? (at.road + 5) % 1440 : P.m) : '', at: {name: at.name, lat: at.lat, lon: at.lon}, L: L.map(({n, lat, lon, d, sub}) => ({n, lat, lon, min: walk(d), sub})), sel: 0, src: got.map ? 'map' : 'osm', kept: got.kept || 0}
      };
    }
    // the phone's position only when it was already allowed: a question to the assistant never brings the window of the permission
    async function gps() {
      try {
        if ((await navigator.permissions.query({name: 'geolocation'})).state !== 'granted') return null;
        return await new Promise(res => navigator.geolocation.getCurrentPosition(p => res({name: '', lat: p.coords.latitude, lon: p.coords.longitude, how: 'here'}), () => res(null), {enableHighAccuracy: true, timeout: 8000, maximumAge: 60000}));
      } catch (e) {
        return null;
      }
    }

    // ---------- places that the AI named: on the map only what was surely found near the town of that day
    async function seen(names, q, text) {
      const T = A.T,
        id = A.curId,
        W = when(q, fold(q)),
        c = where({...W, m: W.said ? W.m : null, to: ''});
      if (!c || navigator.onLine === false) return null;
      const words = s => fold(s).split(/[^\p{L}\d]+/u).filter(w => w.length > 3),
        said = fold(text),
        L = [];
      for (const n of [...new Set((Array.isArray(names) ? names : []).map(x => String(x).trim()))].filter(n => n.length > 3 && n.length < 70).slice(0, 4)) {
        const w = words(n);
        // (a name that the answer does not say is not ours to show)
        if (!w.length || !w.some(x => said.includes(x.slice(0, 6)))) continue;
        const x = await TCFill.find(n, c, true).catch(() => null);
        if (!has(x)) continue;
        const t = words(`${x.name} ${x.title} ${x.own}`),
          d = km(c, x);
        if (d > 12 || !w.every(a => t.some(b => b.startsWith(a.slice(0, 5)))) || L.some(y => km(x, y) < 0.03)) continue;
        L.push({n: x.name || n, lat: x.lat, lon: x.lon, min: d <= 4 ? walk(d) : 0, sub: d <= 4 ? '' : `${d.toLocaleString(I18N.loc, {maximumFractionDigits: 1})} km`});
        if (L.length === SHOW) break;
      }
      if (!L.length || A.curId !== id) return null;
      return {kind: 'see', date: T.days[W.di].date, t: W.said && W.m != null ? A.hhmm(W.m) : '', at: {name: c.name, lat: c.lat, lon: c.lon}, L, sel: 0, src: 'wiki', kept: 0};
    }

    // ---------- on the screen
    const SRC = s =>
      [s.src === 'wiki' ? 'Wikipedia' : '', 'OpenStreetMap', 'OpenFreeMap'].filter(Boolean).join(', ') + (s.kept ? ` · ${tr('αποθηκευμένα')} ${A.dm(A.ymd(new Date(s.kept)))}` : '');
    const good = s => !!s && Array.isArray(s.L) && s.L.length > 0 && has(s.at) && s.L.every(has);
    // the last answer has its map, an older one a button that brings it
    function html(i, s, last) {
      if (!good(s)) return '';
      const lab = LABEL()[s.kind] || '';
      return `<div class="spot" data-spk="${i}">
        <div class="spmap" id="spm${i}" data-spm="${i}"${last ? '' : ' hidden'}></div>${last ? '' : `<button class="btn small" type="button" data-spshow="${i}">${tr('Δείξε τον χάρτη')}</button>`}
        <p class="spsrc">${A.esc(SRC(s))}</p>
        <ol class="spl">${s.L.map((x, j) => `<li><button type="button" data-sp="${i}|${j}" aria-pressed="${j === s.sel}"><b class="spn">${j + 1}</b><span><b>${A.esc(x.n || lab)}</b><small>${A.esc([x.n && s.kind !== 'see' && fold(x.n) !== fold(lab) ? lab : '', x.sub].filter(Boolean).join(' · '))}</small></span>${x.min ? `<span class="t" aria-label="${A.esc(A.fillIn(tr('περίπου {n}′ με τα πόδια'), {n: x.min}))}">~${x.min}′</span>` : ''}</button></li>`).join('')}</ol>
        <div class="btns"><button class="btn small" type="button" data-spgo="${i}">${tr('Δες στον χάρτη')}</button><button class="btn small" type="button" data-spadd="${i}">${tr('Βάλε στο πρόγραμμα')}</button></div></div>`;
    }
    // one living map at a time. The screen is written again with every message: the map moves to its new place, it is not made again
    let live = null, // {i, id, box, map, s}
      eye = null;
    function drop() {
      live?.map?.remove();
      live = null;
    }
    function drawn(get) {
      eye?.disconnect();
      const E = [...document.querySelectorAll('#chatlog .spmap')];
      if (live && (live.id !== A.curId || !E.some(e => +e.dataset.spm === live.i && live.ts === get(live.i)?.ts))) drop();
      if (live) {
        const e = E.find(e => +e.dataset.spm === live.i);
        e.hidden = false;
        e.replaceWith(live.box);
        document.querySelector(`[data-spshow="${live.i}"]`)?.remove();
      }
      const wait = E.filter(e => e.isConnected && !e.hidden);
      if (!wait.length) return;
      if (!window.IntersectionObserver) return void wait.forEach(e => make(e, get));
      eye = new IntersectionObserver(L => L.forEach(x => x.isIntersecting && (eye.unobserve(x.target), make(x.target, get))));
      wait.forEach(e => eye.observe(e));
    }
    async function make(box, get) {
      const i = +box.dataset.spm,
        m = get(i),
        s = m?.spot;
      if (!good(s) || (live && live.box === box)) return;
      drop();
      for (const e of document.querySelectorAll('#chatlog .spmap')) {
        if (e === box || e.hidden || e.classList.contains('none')) continue;
        e.hidden = true;
        e.insertAdjacentHTML('afterend', `<button class="btn small" type="button" data-spshow="${e.dataset.spm}">${tr('Δείξε τον χάρτη')}</button>`);
      }
      const me = (live = {i, id: A.curId, ts: m.ts, box, s, map: null});
      const map = await TCMap.small(box, {at: s.at, L: s.L, sel: s.sel, pick: j => pick(i, j)}).catch(() => null);
      if (live !== me) return map?.remove();
      if (!map) {
        // no internet and these streets are not on the phone: the list stays, and one line says why
        live = null;
        box.className = 'spmap none';
        box.innerHTML = `<p>${navigator.onLine === false ? tr('Χωρίς internet: ο χάρτης αυτής της περιοχής δεν είναι στο κινητό.') : tr('Ο χάρτης δεν φορτώθηκε. Η λίστα είναι σωστή.')}</p>`;
        return;
      }
      me.map = map;
    }
    let G = null; // where the messages are: {get, set, say, draw} (f-ask.js)
    function pick(i, j) {
      const m = G?.get(i);
      if (!m?.spot?.L[j]) return;
      m.spot.sel = j;
      G.set(i, m);
      document.querySelectorAll(`[data-spk="${i}"] [data-sp]`).forEach((b, k) => b.setAttribute('aria-pressed', String(k === j)));
      if (live?.i === i) live.map?.pick(j);
    }
    const chosen = i => {
      const s = G?.get(+i)?.spot;
      return good(s) ? {s, x: s.L[s.sel] || s.L[0]} : null;
    };
    const nameOf = (s, x) => x.n || LABEL()[s.kind] || '';
    async function add(i) {
      const c = chosen(i);
      if (!c) return;
      const di = A.T.days.findIndex(d => d.date === c.s.date);
      if (di < 0) return A.toast(tr('Αυτή η μέρα δεν είναι πια στο ταξίδι.'));
      const min = {wc: 10, water: 10, pharmacy: 15, shop: 20, coffee: 30, bench: 20, food: 60}[c.s.kind] || 45;
      await G.propose([{op: 'add', day: di + 1, stop: nameOf(c.s, c.x), t: c.s.t, min, place: {lat: c.x.lat, lon: c.x.lon}}]);
    }
    let pin = null;
    function drop2map(tries = 0) {
      const m = window.TCMap?.map;
      if (!pin) return;
      if (!m || !m.getSource?.('legs')) {
        if (tries < 60) setTimeout(() => drop2map(tries + 1), 250);
        else pin = null;
        return;
      }
      const p = pin;
      pin = null;
      m.jumpTo({center: [p.lon, p.lat], zoom: 16});
      TCMap.popup([p.lon, p.lat], `<b>${A.esc(p.n)}</b>${p.sub ? `<br>${A.esc(p.sub)}` : ''}`);
    }
    window.TCSpot = {
      read,
      find,
      seen,
      html,
      drawn,
      drop,
      hold: g => (G = g),
      KINDS: Object.keys(KIND),
      // the free AI answered «NEAR wc»: a wording that the rules did not know
      as: (kind, q) => (KIND[kind] ? {kind, near: true, ...when(q, fold(q))} : null)
    };
    return {
      init(api) {
        A = api;
      },
      route(v) {
        if (v !== 'ask') {
          eye?.disconnect();
          drop();
        }
        if (v === 'map') drop2map();
        else pin = null;
      },
      click(t, ds) {
        if (ds.sp != null) {
          pick(...ds.sp.split('|').map(Number));
          return true;
        }
        if (ds.spshow != null) {
          const e = document.getElementById('spm' + ds.spshow);
          t.remove();
          if (e) {
            e.hidden = false;
            make(e, G.get);
          }
          return true;
        }
        if (ds.spgo != null) {
          const c = chosen(ds.spgo);
          if (!c) return true;
          pin = {...c.x, n: nameOf(c.s, c.x)};
          location.hash = '#map';
          return true;
        }
        if (ds.spadd != null) {
          add(ds.spadd);
          return true;
        }
        return false;
      },
      _test: {read, where, find, seen, rowAt, live: () => live, pin: () => pin}
    };
  })()
);

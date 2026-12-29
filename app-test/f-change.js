/* Dromolo — the one way a trip is changed on request (window.TCChange). The assistant (#ask) and «Change with AI» (#ai-add) both
   come here: words become operations (f-say.js), and here the operations become a whole new copy of the trip.
     {op: 'remove', day, stop} · {op: 'add', day, stop, t} · {op: 'move', day, stop, to, t} · {op: 'time', day, stop, t} · {op: 'calm', day}
     {op: 'swap', day, with} (two days in the same town)
     {op: 'addCountries', n, nights, where} (which ones: the nearest to the route) · {op: 'nights', city, nights} · {op: 'addCity', city, country, nights, where} · {op: 'dropCity', city}
     {op: 'rows', day, rows} · {op: 'list', name, items} · {op: 'data', trip}          (day = 1, 2, 3… or a date)
   plan() works on a copy and answers one of: a proposal (what is before and after, what stays open), a question (more days, or fewer nights
   elsewhere?), or the reason why not. Nothing touches the trip before apply(), which writes everything or nothing; undo() brings it back.
   New days are filled by f-fill.js (real sights, meals, a place to sleep), journeys come from f-times.js. No hour, price or train number is
   ever made up: what is not known is written as not known.
   Kept: tc.chg.<id> the last proposal, tc.chgundo.<id> how to go back (3 steps). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const cp = x => JSON.parse(JSON.stringify(x));
    const has = p => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
    const km = (a, b) => (has(a) && has(b) ? TCTimes.km(a, b) : 0);
    const plain = s => A.plain(s);
    const fill = (s, o) => A.fillIn(s, o);
    const hm = m => A.hhmm(m);
    const place = p => ({name: p.name, lat: p.lat, lon: p.lon});
    const no = (t, more) => Object.assign(new Error(t), {why: true}, more);
    const FAR = ['train', 'flight', 'ferry', 'bus', 'car'];
    const TIMED = ['train', 'flight', 'ferry', 'bus'];
    // a new day is not «filled» with less than this (the poorest tenth of the days of the ready trips: tests/change.js counts them)
    const LEAST = {full: {rows: 9, see: 3}, travel: {rows: 8, see: 1}};

    // ---------- names: Greek and Latin letters, any ending
    const GR = {
      α: 'a',
      β: 'v',
      γ: 'g',
      δ: 'd',
      ε: 'e',
      ζ: 'z',
      η: 'i',
      θ: 'th',
      ι: 'i',
      κ: 'k',
      λ: 'l',
      μ: 'm',
      ν: 'n',
      ξ: 'x',
      ο: 'o',
      π: 'p',
      ρ: 'r',
      σ: 's',
      ς: 's',
      τ: 't',
      υ: 'i',
      φ: 'f',
      χ: 'ch',
      ψ: 'ps',
      ω: 'o'
    };
    const latin = s =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ου/g, 'u')
        .replace(/μπ/g, 'b')
        .replace(/ντ/g, 'd')
        .replace(/γκ|γγ/g, 'g')
        .replace(/[α-ως]/g, c => GR[c] || c)
        .replace(/ß/g, 'ss')
        .replace(/ph/g, 'f')
        .replace(/y/g, 'i')
        .replace(/w/g, 'v')
        .replace(/ck|c(?!h)/g, 'k')
        .replace(/b/g, 'v') // «Βουδαπέστη», «Budapest»
        .replace(/(.)\1/g, '$1');
    // i18n-off
    const EMPTY_WORDS = new Set(
      'ο η το οι τα τον την του τησ των ενα μια στο στη στην στον στισ στα απο και με για μου μασ the a an of in at to on from and for my our el la los las un una de del en y con para mi il lo gli le di da della nel e per der die das den dem ein eine von im am und mit fur mein stop stasi stash episkepsi visit visita besuch'
        .split(' ')
        .map(latin)
    );
    // i18n-on
    const words = s =>
      latin(s)
        .split(/[^\p{L}\d]+/u)
        .filter(w => w.length > 1 && !EMPTY_WORDS.has(w));
    const like = (a, b) => {
      const n = Math.min(a.length, b.length);
      return a === b || (n >= 4 && a.slice(0, Math.max(4, n - 2)) === b.slice(0, Math.max(4, n - 2)));
    };
    // how well the words fit a name, 0…1
    function fits(q, name) {
      const Q = words(q),
        N = words(name);
      if (!Q.length || !N.length) return 0;
      const hit = N.filter(n => Q.some(w => like(w, n))),
        used = Q.filter(w => N.some(n => like(w, n)));
      if (!hit.some(w => w.length > 2)) return 0;
      const w = L => L.reduce((s, x) => s + x.length, 0);
      return (w(hit) / w(N)) * 0.5 + (w(used) / w(Q)) * 0.5;
    }

    // ---------- the rows of a day
    const range = r => A.fromTo(r.t);
    // what only the traveller moves: journeys, check-in and out, luggage, going back to sleep
    // i18n-off
    const FIXED =
      /check.?(in|out)|σακιδι|αποσκευ|βαλιτσ|luggage|\bbags?\b|backpack|equipaje|mochila|gepack|rucksack|bagagl|zaino|επιστροφη στο|back to the (hostel|hotel|room)|κλειδι|passport control|ελεγχοσ διαβατ|\bboarding|επιβιβασ|^(αφιξη|arriv|llegada|ankunft)|^(στον σταθμο|at the station|en la estacion|am bahnhof|in stazione)/;
    const STATION = /^(στον σταθμο|at the station|en la estacion|am bahnhof|in stazione)/;
    const OWN = /κρατησ|κλεισμεν|εχω κλεισει|booked|booking|reserv|gebucht|prenotat|\bpnr\b|κωδικοσ|\bcode\b/i;
    // i18n-on
    const folded = s => A.fold(s);
    // a sight that one reaches by bus or metro is a visit, not a journey: «<b>Park</b>, 10:00–12:00»
    const visitBy = r => !['train', 'flight', 'ferry'].includes(r.mode) && !!r.to?.name && latin(/<b>([^<→]+)<\/b>/.exec(r.what || '')?.[1] || '') === latin(r.to.name);
    const journey = r => FAR.includes(r.mode) && r.move !== false && !!(r.from || r.to) && !visitBy(r);
    const wall = r => (r.move && r.mode && r.mode !== 'walk' && !visitBy(r)) || FIXED.test(folded(plain(r.what)));
    const nameOf = r => plain(/<b>(.*?)<\/b>/.exec(r.what || '')?.[1] || (!wall(r) && r.to?.name) || r.what).slice(0, 80);
    // the name of a stop on the screen of the day; `name` may be the one of the map («Südtiroler Archäologiemuseum»)
    const seen = r => {
      const w = plain(r.what),
        B = (r.what || '').match(/<b>.*?<\/b>/g) || [];
      return B.length === 1 ? nameOf(r) : w.length <= 80 ? w || nameOf(r) : w.slice(0, 80).replace(/\s+\S*$/, '') + '…';
    };
    const stopsOf = d =>
      d.rows.map((r, ri) => ({r, ri, name: nameOf(r), label: seen(r)})).filter(x => !wall(x.r) && x.name && (x.r.t || x.r.mode !== 'walk'));

    // ---------- which stop the words mean
    // i18n-off
    // general words, in the five languages (and a few of the places themselves): alone they name no stop
    const KINDS = new Map();
    Object.entries({
      museum: 'μουσειο μουσειου μουσεια μουσειων museum museums museen museo museos musei musee musees muzeum muzej museu πινακοθηκη gallery galleries galeria galerie galleria pinacoteca pinakothek',
      square: 'πλατεια πλατειας πλατειες square squares plaza plazas piazza piazzas piazze platz platze plein',
      station: 'σταθμος σταθμο σταθμου station stations estacion bahnhof hauptbahnhof hbf stazione gare',
      park: 'παρκο παρκου παρκα park parks parque parques parco parchi parc',
      garden: 'κηπος κηπο κηποι κηπους garden gardens jardin jardines garten giardino giardini',
      church: 'εκκλησια εκκλησιας εκκλησιες ναος ναο church churches iglesia iglesias kirche kirchen chiesa chiese eglise',
      cathedral: 'καθεδρικος καθεδρικο μητροπολη cathedral catedral dom duomo cattedrale kathedrale cathedrale basilica βασιλικη basilika',
      bridge: 'γεφυρα γεφυρας γεφυρες bridge puente brucke ponte pont most',
      market: 'αγορα αγορας αγορες market markets mercado mercados markt mercato mercati marche',
      castle: 'καστρο καστρου κυστρα castle castillo schloss burg castello chateau φρουριο fortress',
      palace: 'παλατι παλατια ανακτορο ανακτορα palace palacio palast palazzo palais',
      tower: 'πυργος πυργο πυργου tower torre turm',
      lake: 'λιμνη λιμνης lake lago',
      river: 'ποταμι ποταμο ποταμος river rio fluss fiume',
      beach: 'παραλια παραλιας παραλιες beach playa strand spiaggia',
      port: 'λιμανι port harbour harbor puerto hafen porto',
      old: 'παλια παλιο old vieja viejo casco alt altstadt vecchia vecchio',
      town: 'πολη πολης town city ciudad stadt citta',
      centre: 'κεντρο κεντρου centre center centro zentrum',
      walk: 'βολτα βολτες περιπατος περιπατο walk stroll paseo spaziergang passeggiata',
      breakfast: 'πρωινο breakfast desayuno fruhstuck colazione',
      lunch: 'μεσημεριανο lunch almuerzo mittagessen pranzo',
      dinner: 'βραδινο δειπνο dinner cena abendessen',
      food: 'φαγητο γευμα κολατσιο food meal snack comida essen cibo pasto',
      coffee: 'καφες καφε coffee cafe kaffee caffe',
      view: 'θεα view viewpoint mirador vista aussicht belvedere',
      hill: 'λοφος λοφο hill colina hugel collina',
      mountain: 'βουνο βουνου mountain mountains montana berg montagna',
      street: 'οδος δρομος δρομο street calle strasse via rue avenue',
      shopping: 'ψωνια shopping compras einkaufen spesa shops',
      tour: 'ξεναγηση tour visita fuhrung',
      rest: 'ξεκουραση διαλειμμα rest break descanso pausa pause riposo',
      train: 'τρενο τρενα τρενου train trains tren zug treno λεωφορειο bus autobus πτηση flight vuelo flug volo',
      hotel: 'καταλυμα ξενοδοχειο hotel hostel hostal alojamiento unterkunft alloggio'
    }).forEach(([k, s]) => s.split(' ').forEach(w => KINDS.set(latin(w), k)));
    // «Archäologiemuseum», «Stephansdom»: one word that ends in a general one
    const TAILS = ['museum', 'platz', 'plein', 'bahnhof', 'park', 'garten', 'kirche', 'dom', 'brucke', 'markt', 'schloss', 'palast', 'turm', 'strasse'].map(latin).sort((a, b) => b.length - a.length);
    // museums whose name does not say so
    const MUSEUMS = /\b(prado|luvre|ufizi|orsai|rijksmuseum|thisen|reina sofia|gugenheim|tate|alvertina|secesion|sezesion|leopold|mumok|vatikan|acropolis|moma|met|smithsonian|orangerie|pompidu|vrera|akademia|academia|vargelo|zvinger|vasa|munch|fram|deutsches|nemo|stedelijk|mauritshuis)\b/;
    // i18n-on
    const soft = w => w.replace(/a[ei]/g, 'e').replace(/ao(?=log)/g, 'eo');
    const token = w => {
      const tail = KINDS.has(w) ? '' : TAILS.find(t => w.length > t.length + 2 && w.endsWith(t));
      return {w, kind: KINDS.get(w), tail: tail && KINDS.get(tail), stem: tail && w.slice(0, -tail.length)};
    };
    const alike = (a, b) => like(a, b) || like(soft(a), soft(b));
    // does the word q of the traveller stand for the word n of the name? (Q, N: the words around them)
    const same = (q, n, Q, N) => {
      if (q.w === n.w) return true;
      if (q.kind) return q.kind === n.kind || q.kind === n.tail;
      if (n.kind) return n.kind === q.tail;
      return alike(q.w, n.w) || (!!n.stem && alike(q.w, n.stem) && Q.some(x => x.kind === n.tail)) || (!!q.stem && alike(q.stem, n.w) && N.some(x => x.kind === q.tail));
    };
    const flat = s => latin(s).replace(/[^\p{L}\d]+/gu, ' ').trim();
    const townsOf = T => new Set(T.stays.flatMap(s => words(s.city || '')));
    // all the names of a stop, and the parts of the ones that hold more places
    const NAMES = new WeakMap();
    const namesOf = x => {
      if (NAMES.has(x.r)) return NAMES.get(x.r);
      const what = plain(x.r.what),
        whole = [x.label, x.name, what, plain(x.r.to?.name || '')].flatMap(s => [s, s.replace(/\s*\([^)]*\)/g, '')]),
        // i18n-off
        parts = [...(x.r.what || '').matchAll(/<b>(.*?)<\/b>/g)].map(m => plain(m[1])).concat(whole.flatMap(s => s.split(/\s*(?:→|\+|·|,|:|\/| και | and | y | und | e )\s*/)));
      // i18n-on
      const W = new Set(whole.filter(Boolean)),
        out = [...new Set([...W, ...parts])].filter(Boolean).map((s, i) => ({s: flat(s), whole: i < W.size, N: [...new Set(words(s))].map(token)}));
      NAMES.set(x.r, out);
      return out;
    };
    // 5 the very name · 4 all of it · 2 all the words are in it · 1 its own word, and general ones it does not have ·
    // 0.5 some of the words: perhaps · 0.2 only a general word · 0 no
    const asked = (T, q) => ({Q: [...new Set(words(q))].map(token), said: flat(q), towns: townsOf(T)});
    function level({Q, said, towns}, x) {
      const general = t => !!t.kind || [...towns].some(n => alike(n, t.w));
      let best = 0;
      for (const {s, whole, N} of namesOf(x)) {
        let v = 0;
        if (s === said && (whole || !Q.every(general) || Q.length > 1)) v = 5;
        else if (Q.length && N.length) {
          const hit = Q.filter(a => N.some(b => same(a, b, Q, N))),
            all = hit.length === Q.length,
            full = all && N.every(b => Q.some(a => same(a, b, Q, N)));
          if (Q.length === 1 && general(Q[0])) v = !all ? 0 : full && whole && N.every(general) ? 4 : 0.2;
          else if (all) v = full ? 4 : 2;
          else if (hit.some(a => !general(a))) v = Q.every(a => hit.includes(a) || general(a)) ? 1 : 0.5;
          else if (hit.length) v = 0.2;
        }
        if (v > best) best = v;
      }
      if (!best && Q.some(t => t.kind === 'museum') && namesOf(x).some(n => MUSEUMS.test(n.s))) best = 0.2;
      // «MuseumsQuartier»: a word that only begins with a general one
      if (!best && Q.some(t => t.kind && namesOf(x).some(n => n.N.some(b => !b.kind && TAILS.some(k => k.length > 4 && KINDS.get(k) === t.kind && b.w.startsWith(k)))))) best = 0.2;
      return best;
    }
    // {one}: the stop that is meant · {list, sure}: which of these? (sure: they really fit, only the traveller can tell) · {}: none.
    // day: the day that was named; today: the open day, which comes first
    function which(T, q, {day = null, today = -1, from = 0} = {}) {
      const a = asked(T, q),
        only = a.Q.length === 1;
      const all = T.days.flatMap((d, i) => (i < from ? [] : stopsOf(d).map(x => ({i, ...x, v: level(a, x)})))).filter(x => x.v);
      const uniq = L => L.filter((x, k) => L.findIndex(y => y.i === x.i && latin(y.name) === latin(x.name) && latin(y.label) === latin(x.label)) === k),
        sort = L => uniq(L).sort((a, b) => (b.i === today) - (a.i === today) || a.i - b.i || a.ri - b.ri).slice(0, 12),
        rank = v => (v >= 4 ? 4 : v);
      // the best of a set: one, or the ones that are equal
      const best = L => {
        const m = Math.max(0, ...L.map(x => rank(x.v)));
        if (m < 1) return null;
        let X = L.filter(x => rank(x.v) === m);
        if (day == null && X.some(x => x.i === today)) X = X.filter(x => x.i === today);
        const top = Math.max(...X.map(x => x.v));
        X = uniq(X.filter(x => x.v === top));
        return X.length === 1 ? {one: X[0]} : {list: sort(X), sure: true};
      };
      const here = day == null ? all : all.filter(x => x.i === day),
        b = best(here);
      if (b) return b;
      const few = here.filter(x => x.v === 0.2);
      if (only && few.length) return day != null && uniq(few).length === 1 ? {one: few[0]} : {list: sort(few), sure: true};
      if (day != null) {
        const e = all.filter(x => x.v >= 1);
        if (e.length) return {list: sort(e.filter(x => rank(x.v) === Math.max(...e.map(y => rank(y.v))))), sure: true};
      }
      const maybe = here.filter(x => x.v === 0.5);
      return maybe.length ? {list: sort(maybe)} : {};
    }
    // the words share only a general one with this stop, while they name something else: it is not the one
    const other = (T, q, x) => {
      const a = asked(T, q);
      return a.Q.length > 1 && level(a, x) === 0.2;
    };
    const chosen = (d, x) => ({stop: x.name, ...(stopsOf(d).filter(y => latin(y.name) === latin(x.name)).length > 1 ? {at: plain(x.r.t)} : {})});

    // the real long journey of a day: from one town to another
    const isLink = r => journey(r) && r.mode !== 'car' ? !has(r.from) || !has(r.to) || km(r.from, r.to) > 15 : journey(r) && km(r.from, r.to) > 25;
    function lasts(d, ri) {
      const [a, b] = range(d.rows[ri]);
      if (a == null) return 0;
      if (b != null) return (b - a + 1440) % 1440;
      const nx = d.rows
        .slice(ri + 1)
        .map(x => range(x)[0])
        .find(x => x != null && x > a);
      return Math.max(15, Math.min(60, (nx ?? a + 70) - a - 10));
    }
    const arrival = r => {
      const z = [...plain(r.what).matchAll(/(\d{1,2}):(\d{2})/g)].at(-1);
      return z ? +z[1] * 60 + +z[2] : null;
    };
    // where one is just before row ri
    function before(T, i, ri) {
      const d = T.days[i];
      for (let j = ri - 1; j >= 0; j--) if (has(d.rows[j].to)) return place(d.rows[j].to);
      const later = d.rows.slice(ri).some(isLink),
        s = T.stays[(later && i ? T.days[i - 1] : d).stay] || T.stays[T.days[i - 1]?.stay];
      return has(s) ? place(s) : null;
    }
    const near = (a, b) => !!a && !!b && (has(a) && has(b) ? km(a, b) < 0.15 : latin(a.name) === latin(b.name));
    const WALK = () => window.TCFill.WALKED; // (f-fill.js may come later)
    // the row after a change starts from another place: its line and its «20′ on foot from …» are of the old one
    function relink(T, i, ri, gone) {
      const r = T.days[i].rows[ri];
      if (!r || !r.from || !gone || !near(r.from, gone) || (wall(r) && !['metro', 'tram', 'bus'].includes(r.mode))) return;
      const p = before(T, i, ri);
      r.geom = '';
      r.approx = false;
      if (WALK().test(plain(r.how))) r.how = r.how.replace(WALK(), '');
      if (!p || !has(r.to)) {
        r.from = p;
        return;
      }
      r.from = p;
      const x = TCFill.visit({...place(r.to), k: {min: 60, note: '', name: ''}, text: ''}, 600, p, {});
      if (!wall(r)) {
        r.mode = x.mode;
        r.move = x.move;
      }
      r.how = [plain(x.how), r.how].filter(Boolean).join(' ');
    }
    const untitle = (d, name) => {
      for (const k of ['title', 'route']) {
        const i = d[k].indexOf(name);
        if (i < 0) continue;
        d[k] = (d[k].slice(0, i) + d[k].slice(i + name.length))
          .replace(/,\s*,/g, ',')
          .replace(/:\s*,\s*/g, ': ')
          .replace(/[\s,:]+$/, '')
          .trim();
      }
    };
    function cut(T, i, ri) {
      const d = T.days[i],
        [r] = d.rows.splice(ri, 1);
      // the walk that only served this stop
      while (d.rows[ri] && !d.rows[ri].t && d.rows[ri].mode === 'walk' && r.to && near(d.rows[ri].from, r.to)) d.rows.splice(ri, 1);
      relink(T, i, ri, r.to);
      untitle(d, nameOf(r));
      return r;
    }
    // where a row of minute m belongs
    const slot = (d, m) => {
      const j = d.rows.findIndex(x => range(x)[0] != null && range(x)[0] > m);
      return j < 0 ? d.rows.length : j;
    };
    // the journey (train, flight, bus of a line…) that is on the way at minute m: {r, end}, or null
    function road(T, i, m) {
      const d = T.days[i];
      for (const [j, r] of d.rows.entries()) {
        if (!wall(r) || !r.move) continue;
        const a = range(r)[0],
          z = isLink(r) ? arrival(r) : null,
          end = a == null ? null : z != null && z > a ? z : a + lasts(d, j);
        if (a != null && a <= m && m < end) return {r, end};
      }
      return null;
    }
    // may one be there at that hour? A stop never goes over a train or to its other side
    function reach(T, i, m, min, to, name) {
      const d = T.days[i];
      d.rows.forEach((r, j) => {
        if (!wall(r) || !r.move) return;
        const a = range(r)[0],
          z = isLink(r) ? arrival(r) : null,
          end = a == null ? null : z != null && z > a ? z : a + lasts(d, j);
        if (a != null && m < end && m + min > a)
          throw no(fill(tr('Εκείνη την ώρα έχεις «{x}» ({t}).'), {x: nameOf(r), t: plain(r.t)}), {
            fix: tr('Πες μου άλλη ώρα ή άλλη μέρα. Τις μετακινήσεις τις αλλάζεις από την Επεξεργασία.')
          });
      });
      const at = before(T, i, slot(d, m));
      if (at && has(to) && km(at, to) > 40)
        throw no(fill(tr('Εκείνη την ώρα είσαι κοντά στο «{a}», {n} χλμ μακριά από το «{x}».'), {a: at.name, n: Math.round(km(at, to)), x: name}), {
          fix: tr('Διάλεξε μέρα που είσαι στην ίδια πόλη.')
        });
    }
    // the hour for a stop of `min` minutes with the least extra walking; null = it does not fit
    function gap(T, i, to, min) {
      const d = T.days[i];
      let best = null;
      for (let j = 0; j <= d.rows.length; j++) {
        const A0 = d.rows
            .slice(0, j)
            .map((x, k) => (range(x)[0] == null ? null : (isLink(x) && arrival(x) != null ? arrival(x) + 30 : range(x)[0] + lasts(d, k))))
            .filter(x => x != null),
          from = A0.length ? Math.max(...A0) : 9 * 60,
          nx = d.rows
            .slice(j)
            .map(x => range(x)[0])
            .find(x => x != null),
          till = nx == null ? 21 * 60 : nx,
          at = before(T, i, j);
        if (at && has(to) && km(at, to) > 40) continue;
        const go = w => Math.max(5, Math.round(((w * 1.3 * 60) / 4.6) / 5) * 5),
          d1 = at && has(to) ? go(km(at, to)) : 10,
          next = d.rows.slice(j).find(x => has(x.to)),
          d2 = next && has(to) && !isLink(next) ? go(km(to, next.to)) : 10,
          m = Math.ceil((Math.max(from, 9 * 60) + d1) / 5) * 5;
        if (m + min + Math.min(d2, 30) > till || m + min > 21 * 60 + 30) continue;
        const cost = d1 + d2 + (m < 12 * 60 ? 0 : 5);
        if (!best || cost < best.cost) best = {m, cost};
      }
      return best?.m ?? null;
    }
    function put(T, i, m, min, stop, old) {
      const d = T.days[i],
        j = slot(d, m),
        at = before(T, i, j),
        s = {name: stop.name, lat: stop.lat, lon: stop.lon, text: stop.text || '', k: stop.k || {min, name: '', note: ''}};
      const x = TCFill.visit(s, m, at, {}, min);
      const r = {
        t: old && range(old)[1] == null && old.t ? hm(m) : `${hm(m)}–${hm(m + min)}`,
        what: old?.what || x.what,
        how: old ? [WALK().exec(x.how)?.[0].trim() || '', (old.how || '').replace(WALK(), '')].filter(Boolean).join(' ') : x.how,
        mode: x.mode || '',
        move: !!x.move,
        from: x.from || null,
        to: has(stop) ? place(stop) : null,
        via: [],
        geom: '',
        approx: false,
        ...(old && 'outside' in old ? {outside: old.outside} : {})
      };
      d.rows.splice(j, 0, r);
      const nx = d.rows[j + 1];
      if (nx && at && has(stop)) relink(T, i, j + 1, at);
      return r;
    }

    // ---------- the towns of a trip, in order: [{id, name, lat, lon, land, days: [i], nights}]; the last one may be the way home
    const landOf = d =>
      plain(d.country)
        .split(/[→,/–]/)
        .map(x => x.trim())
        .filter(Boolean)
        .at(-1) || '';
    function towns(T) {
      const B = [],
        L = T.days.length - 1;
      T.days.forEach((d, i) => {
        const s = typeof d.stay === 'number' ? T.stays[d.stay] : null,
          link = d.rows.findLast(isLink),
          prev = B[B.length - 1];
        let c = s ? {name: plain(s.city) || s.name, lat: s.lat, lon: s.lon} : null;
        if (!c && i < L) {
          const n = plain(d.night);
          if (n && !/τρεν|τραιν|train|zug|tren|πλοιο|ferry|bus|λεωφορ|πτησ|flight/.test(folded(n))) c = {name: n, ...(link && has(link.to) ? {lat: link.to.lat, lon: link.to.lon} : prev ? {lat: prev.lat, lon: prev.lon} : {lat: NaN, lon: NaN})};
          else if (!n && link?.to) c = {name: link.to.name, lat: link.to.lat, lon: link.to.lon};
          else if (!n) c = prev && place(prev);
        }
        if (c && !has(c) && link && has(link.to)) Object.assign(c, {lat: link.to.lat, lon: link.to.lon});
        if (i === L && !s && link && i) return B.push({id: B.length, name: link.to?.name || '', lat: link.to?.lat, lon: link.to?.lon, land: landOf(d), days: [i], nights: 0, home: true});
        const same = prev && (!c || latin(prev.name) === latin(c.name) || (has(prev) && has(c) && km(prev, c) < 12));
        if (same || (!c && prev)) {
          prev.days.push(i);
          if (i < L || s) prev.nights++;
          if (!has(prev) && has(c)) Object.assign(prev, {lat: c.lat, lon: c.lon});
        } else B.push({id: B.length, name: c?.name || plain(d.title), lat: c?.lat, lon: c?.lon, land: landOf(d), days: [i], nights: i < L || s ? 1 : 0});
      });
      return B;
    }
    const bookedStay = s => !!s && !!(s.code || docs().some(x => fits(s.name, x.title || x.name || '') > 0.7));
    const docs = () => A.S.get('tc.docs.' + A.curId, []);
    // days that hold something of the traveller's own
    const mineOn = date =>
      docs().some(x => x.date === date) ||
      A.exp.some(e => e.date === date) ||
      !!(j => j && (j.text || j.photos?.length))(A.S.get('tc.jr.' + A.curId, {})[date]);
    const townOf = (B, name) => {
      const L = B.filter(b => !b.home)
        .map(b => [b, Math.max(fits(name, b.name), latin(name) === latin(b.name) ? 1 : 0)])
        .sort((a, b) => b[1] - a[1]);
      return L[0]?.[1] > 0.6 ? L[0][0] : null;
    };

    // «three more countries»: the ones that cost the route the fewest kilometres. One well-known town each, two or three for the big ones
    // i18n-off
    const CITY =
      'AT:Vienna,48.21,16.37;Salzburg,47.81,13.05;Innsbruck,47.27,11.39|BE:Brussels,50.85,4.35|BG:Sofia,42.7,23.32|BA:Sarajevo,43.86,18.41|HR:Zagreb,45.81,15.98;Split,43.51,16.44|CZ:Prague,50.08,14.44;Brno,49.2,16.61|DK:Copenhagen,55.68,12.57|EE:Tallinn,59.44,24.75|FI:Helsinki,60.17,24.94|FR:Paris,48.86,2.35;Lyon,45.76,4.84;Strasbourg,48.58,7.75;Nice,43.7,7.27;Bordeaux,44.84,-0.58|DE:Munich,48.14,11.58;Berlin,52.52,13.4;Cologne,50.94,6.96;Hamburg,53.55,9.99|GR:Athens,37.98,23.73;Thessaloniki,40.64,22.94|HU:Budapest,47.5,19.04|IE:Dublin,53.35,-6.26|IT:Venice,45.44,12.33;Milan,45.46,9.19;Rome,41.9,12.5;Bologna,44.49,11.34;Naples,40.85,14.27|LV:Riga,56.95,24.11|LT:Vilnius,54.69,25.28|LU:Luxembourg,49.61,6.13|MK:Skopje,42,21.43|ME:Podgorica,42.44,19.26|NL:Amsterdam,52.37,4.9|NO:Oslo,59.91,10.75|PL:Krakow,50.06,19.94;Warsaw,52.23,21.01;Wroclaw,51.11,17.03;Gdansk,54.35,18.65|PT:Lisbon,38.72,-9.14;Porto,41.15,-8.61|RO:Bucharest,44.43,26.1;Timisoara,45.75,21.23|RS:Belgrade,44.79,20.45|SK:Bratislava,48.15,17.11|SI:Ljubljana,46.06,14.51|ES:Barcelona,41.39,2.17;Madrid,40.42,-3.7;San Sebastian,43.32,-1.98|SE:Stockholm,59.33,18.07;Malmo,55.6,13|CH:Zurich,47.38,8.54;Geneva,46.2,6.14|TR:Istanbul,41.01,28.98|GB:London,51.51,-0.13;Edinburgh,55.95,-3.19|AL:Tirana,41.33,19.82'
        .split('|')
        .flatMap(x => {
          const [cc, L] = x.split(':');
          return L.split(';').map((y, i) => (([name, lat, lon]) => ({cc, name, lat: +lat, lon: +lon, first: !i}))(y.split(',')));
        });
    // i18n-on
    function countries(seq, p, lo, hi) {
      const S = seq.slice(),
        out = [],
        land = b => (has(b) && window.TCLand?.at(b.lat, b.lon)) || '',
        n = Math.max(1, Math.min(8, Math.round(+p.n || 1)));
      for (let k = 0; k < n; k++) {
        const inTrip = new Set(S.map(b => b.cc || land(b)));
        let best = null;
        CITY.forEach(c => {
          if (inTrip.has(c.cc)) return;
          for (let j = lo; j <= hi + k; j++) {
            if (/^start/i.test(p.where || '') && j !== lo + k) continue;
            if (/^end/i.test(p.where || '') && j !== hi + k) continue;
            const a = S[j - 1],
              b = S[j],
              // past the first or the last town the way there counts alone, and a little more: it moves the start or the end of the trip
              cost = (a ? km(a, c) : 0) + (b ? km(c, b) : 0) - (a && b ? km(a, b) : 0) + (a && b ? 0 : 150) + (c.first ? 0 : 120);
            if (!best || cost < best.cost) best = {cost, j, c};
          }
        });
        if (!best || best.cost > 1200) break;
        S.splice(best.j, 0, best.c);
        out.push({op: 'addCity', city: best.c.name, country: best.c.cc, nights: p.nights || 2, lat: best.c.lat, lon: best.c.lon, at: best.c});
      }
      // where each one goes: after the town before it
      out.forEach(x => {
        const j = S.indexOf(x.at);
        x.where = j ? 'after:' + S[j - 1].name : 'start';
        x.j = j;
        delete x.at;
      });
      return out.sort((a, b) => a.j - b.j);
    }

    // ---------- operations on towns: a new order of towns with their nights, or a question
    async function reorder(T, ops, o, on) {
      const B = towns(T),
        past = T.days.filter(d => d.date < A.today()).length,
        open = b => b.days.every(i => i >= past),
        notes = [];
      let seq = B.map(b => ({...b, old: b.nights}));
      const real = () => seq.filter(b => !b.home);
      const find = n => {
        const b = townOf(seq, n);
        if (b) return b;
        // the same name in the traveller's language («Βιέννη», «Wien»): by its place on the map
        return null;
      };
      const byMap = async n => {
        const b = find(n);
        if (b) return b;
        const x = navigator.onLine === false ? null : (await TCWizard.search(n).catch(() => []))[0];
        return x ? real().find(y => has(y) && km(x, y) < 25) || null : null;
      };
      // countries first become towns; a dropped town is already out when they are chosen
      const todo = ops.filter(p => p.op !== 'addCountries');
      for (const p of ops.filter(x => x.op === 'addCountries')) {
        const S = seq.filter(b => !ops.some(x => x.op === 'dropCity' && find(x.city) === b)),
          tail = S.at(-1)?.home ? 1 : 0,
          L = countries(S, p, past ? S.filter(b => !b.home && !open(b)).length || 1 : 0, S.length - tail);
        if (!L.length) throw no(tr('Δεν ξέρω ποιες χώρες είναι κοντά σε αυτό το ταξίδι.'), {fix: tr('Πες μου μια χώρα ή μια πόλη με το όνομά της.')});
        if (L.length < +p.n) notes.push(trn(L.length, tr('Μόνο {n} νέα χώρα είναι κοντά στη διαδρομή σου.'), tr('Μόνο {n} νέες χώρες είναι κοντά στη διαδρομή σου.')));
        todo.push(...L);
      }
      for (const p of todo) {
        if (p.op === 'dropCity') {
          const b = await byMap(p.city);
          if (!b) throw no(fill(tr('Δεν βρίσκω το «{x}» στο ταξίδι σου.'), {x: p.city}), {fix: trn(real().length, tr('Η πόλη του: {x}.'), tr('Οι πόλεις του: {x}.'), {x: real().map(y => y.name).join(', ')})});
          if (!open(b)) throw no(fill(tr('Στο «{x}» έχεις ήδη πάει: οι μέρες που πέρασαν δεν αλλάζουν.'), {x: b.name}));
          if (real().length < 2) throw no(tr('Είναι η μόνη πόλη του ταξιδιού.'), {fix: tr('Για άλλο ταξίδι, φτιάξε ένα νέο από «Τα ταξίδια μου».')});
          seq = seq.filter(x => x !== b);
        } else if (p.op === 'nights') {
          const b = await byMap(p.city);
          if (!b) throw no(fill(tr('Δεν βρίσκω το «{x}» στο ταξίδι σου.'), {x: p.city}), {fix: trn(real().length, tr('Η πόλη του: {x}.'), tr('Οι πόλεις του: {x}.'), {x: real().map(y => y.name).join(', ')})});
          const n = Math.round(p.nights != null ? +p.nights : b.nights + (+p.more || 0));
          if (!(n >= 1 && n <= 30)) throw no(tr('Οι νύχτες πρέπει να είναι από 1 ως 30.'), {fix: tr('Για να βγει μια πόλη, γράψε «βγάλε» και το όνομά της.')});
          if (n === b.nights) throw no(trn(n, tr('Στο «{x}» έχεις ήδη {n} νύχτα.'), tr('Στο «{x}» έχεις ήδη {n} νύχτες.'), {x: b.name}));
          if (n < b.nights && !open({days: b.days.slice(n)})) throw no(tr('Οι μέρες που πέρασαν δεν αλλάζουν.'));
          b.nights = n;
        } else {
          on(0.05, tr('Βρίσκω τις πόλεις'), p.city);
          const old = find(p.city);
          if (old) throw no(trn(old.nights, tr('Το «{x}» είναι ήδη στο ταξίδι, με {n} νύχτα.'), tr('Το «{x}» είναι ήδη στο ταξίδι, με {n} νύχτες.'), {x: old.name}), {fix: tr('Πες μου πόσες νύχτες θέλεις εκεί.')});
          const cc = /^[A-Z]{2}$/.test(p.country || '') ? p.country : '',
            x =
              (await TCWizard.search(p.city, cc).catch(e => (has(p) ? [] : Promise.reject(e))))[0] || (has(p) ? {name: p.city, lat: p.lat, lon: p.lon, land: ''} : cc ? (await TCWizard.search(p.city))[0] : null);
          if (!x) throw no(fill(tr('Δεν βρήκα την πόλη «{x}» στον χάρτη.'), {x: p.city}), {fix: tr('Γράψε το όνομά της αλλιώς, ή μια πόλη κοντά της.')});
          const same = real().find(y => has(y) && km(x, y) < 12);
          if (same) throw no(trn(same.nights, tr('Το «{x}» είναι ήδη στο ταξίδι, με {n} νύχτα.'), tr('Το «{x}» είναι ήδη στο ταξίδι, με {n} νύχτες.'), {x: same.name}), {fix: tr('Πες μου πόσες νύχτες θέλεις εκεί.')});
          const c = {id: 'n' + seq.length + '.' + p.city, name: x.name, lat: x.lat, lon: x.lon, land: x.land, cc, days: [], nights: Math.max(1, Math.min(14, Math.round(+p.nights || 1))), old: 0, fresh: true};
          // where it costs the fewest kilometres; never before a day that has passed. A booked flight or ticket home keeps its town
          const first = seq.findIndex(b => b.home || b.fresh || open(b)),
            lo = past ? Math.max(1, first < 0 ? seq.length : first) : 0,
            hi = seq.length - (seq.at(-1).home ? 1 : 0),
            w = String(p.where || ''),
            after = /^after:?\s*(.+)/i.exec(w),
            t = after && (await byMap(after[1]));
          let at;
          if (/^start/i.test(w) && !past) at = 0;
          else if (/^end/i.test(w)) at = hi;
          else if (t) at = Math.max(lo, seq.indexOf(t) + 1);
          else {
            const from = homeOf(T, B),
              cost = k => {
                const a = seq[k - 1] || from,
                  b = seq[k] || null,
                  flies = b?.home && T.days[b.days[0]].rows.find(isLink)?.mode === 'flight';
                return (a ? km(a, c) : 0) + (b ? km(c, b) : 0) - (a && b ? km(a, b) : 0) + (flies ? 800 : 0) + (k === 0 && !from ? 250 : 0) + (k === hi && !b ? 150 : 0);
              };
            at = lo;
            for (let k = lo; k <= hi; k++) if (cost(k) < cost(at) - 1) at = k;
            if (cost(at) > 800) notes.push(fill(tr('Το «{x}» είναι μακριά από τη διαδρομή σου: περίπου {n} χλμ παραπάνω.'), {x: c.name, n: Math.round(cost(at) / 50) * 50}));
          }
          seq.splice(at, 0, c);
        }
      }
      // more or fewer days than before: whose decision it is
      const net = seq.reduce((n, b) => n + b.nights, 0) - B.reduce((n, b) => n + b.nights, 0);
      if (net && !['longer', 'same'].includes(o.len)) {
        const s = even(T, seq, net, open);
        return {ops: todo, need: {net, end: A.addDays(T.days[0].date, T.days.length - 1 + net), was: T.days.at(-1).date, same: s && s.map(b => ({name: b.name, a: b.nights + b.d, b: b.nights})), names: seq.filter(b => b.fresh).map(b => b.name)}};
      }
      if (net && o.len === 'same') {
        const s = even(T, seq, net, open);
        if (!s) throw no(tr('Δεν χωράνε στις ίδιες μέρες: οι άλλες πόλεις έχουν ήδη από μία νύχτα.'), {fix: tr('Διάλεξε περισσότερες μέρες, ή βγάλε μια πόλη.')});
      }
      return {seq, B, notes};
    }
    // the nights that others give (net > 0) or take (net < 0), so that the trip keeps its length. Changes seq
    function even(T, seq, net, open) {
      const S = seq.map(b => ({b, n: b.nights, d: 0})),
        can = x => !x.b.home && !x.b.fresh && open(x.b) && x.b.nights === x.b.old;
      for (let k = Math.abs(net); k > 0; k--) {
        const L = S.filter(x => can(x) && (net < 0 || (x.n > 1 && !(bookedStay(T.stays[T.days[x.b.days[0]].stay]) && x.n <= x.b.old)))).sort((a, b) => (net > 0 ? b.n - a.n : a.n - b.n));
        if (!L.length) return null;
        L[0].n -= Math.sign(net);
        L[0].d += Math.sign(net);
      }
      return S.filter(x => x.d).map(x => ((x.b.nights = x.n), (x.b.d = x.d), x.b));
    }
    const homeOf = (T, B) => {
      const r = T.days[0]?.rows.find(isLink);
      return r && has(r.from) && !(B[0] && has(B[0]) && km(r.from, B[0]) < 20) ? place(r.from) : null;
    };

    // ---------- a journey between two towns: real departures only
    // lo: the minute at which the morning is over (what is planned before it stays)
    async function link(a, b, date, want, mode, lo = 0) {
      if (mode === 'flight') return {mode, t: '', pick: null};
      let err = null;
      for (const m of ['train', 'bus']) {
        let L = [];
        try {
          const from = Math.max(6 * 60, want - 90);
          L = await TCTimes.options(a, b, date, hm(from), 8, m);
          // the only train of the day may leave early
          if (!L.some(o => (o.to - o.at) / 36e5 < 14) && from > 6 * 60) L = L.concat(await TCTimes.options(a, b, date, '06:00', 8, m));
          err = null;
        } catch (e) {
          if (navigator.onLine === false) throw e;
          err = e;
          window.TCLog?.log('change', `${a.name} → ${b.name}: ${e.message || e}`);
        }
        const cost = o => {
          const d = A.mins(o.dep);
          return (o.to - o.at) / 6e4 + 25 * o.changes + (d < want ? (want - d) * 2 : (d - want) * 0.6);
        };
        L = L.filter(o => o.to > o.at && (o.to - o.at) / 36e5 < 20).sort((x, y) => cost(x) - cost(y));
        // the first of the best that leaves the morning as it is
        const calm = L.findIndex(o => A.mins(o.dep) >= lo);
        if (calm > 0 && cost(L[calm]) < cost(L[0]) + 240) L.unshift(L.splice(calm, 1)[0]);
        if (L[0]) return {mode: m, t: L[0].est ? '~' + L[0].dep : L[0].dep, pick: L[0]};
      }
      const d = km(a, b);
      return {mode: d > 900 ? 'flight' : 'train', t: '', pick: null, lost: true, err};
    }

    // the morning before a train at another hour: the way to the station moves with it, and a sight that ends too late goes
    function toTrain(s) {
      const dep = A.mins(s.link.pick.dep),
        out = [];
      s.morning = cp(s.morning).filter((r, j, L) => {
        const [a, b] = range(r);
        if (a == null) return true;
        if (wall(r)) {
          const left = L.slice(j).filter(x => wall(x) && range(x)[0] != null).length; // 20′ before for the last one
          if (a > dep - 20 * left) r.t = hm(Math.max(0, dep - 20 * left));
          return true;
        }
        if ((b ?? a) <= dep - 30) return true;
        out.push(nameOf(r));
        return false;
      });
      s.early = out;
    }

    // ---------- the new trip from the new order of towns
    async function build(T, seq, B, on, notes) {
      const N = cp(T),
        tail = !B.at(-1).home && T.days.at(-1).stay == null, // the last day has no night
        orig = new Map(B.map(b => [b.id, b])),
        nextOf = b => orig.get(b.id + 1),
        prefs = A.S.get('tc.prefs.' + A.curId, null),
        slots = [];
      const taken = new Set(T.days.flatMap(d => d.rows.map(r => latin(nameOf(r))))),
        avoid = s => taken.has(latin(s.name)) || taken.has(latin(s.title));
      seq.forEach((b, k) => {
        const last = k === seq.length - 1,
          n = b.home ? 1 : b.nights + (last && tail ? 1 : 0),
          own = b.days.slice();
        // fewer nights: the last quiet days go, never the day one arrives nor one with something of the traveller's
        const wasTail = tail && b.id === B.at(-1).id;
        const end = wasTail && last ? own.pop() : null; // the day of going home stays the last
        if (wasTail && !last) own.pop();
        while (own.length > n - (end != null ? 1 : 0)) {
          const j = own.findLastIndex((i, x) => x > 0 && !mineOn(T.days[i].date));
          if (j < 0) throw no(fill(tr('Οι μέρες στο «{x}» έχουν δικά σου στοιχεία (έγγραφα, έξοδα ή σημειώσεις) και δεν τις αφαιρώ.'), {x: b.name}), {fix: tr('Βάλε τα πρώτα σε άλλη μέρα, ή διάλεξε άλλη πόλη.')});
          own.splice(j, 1);
        }
        const L = own.map(i => ({src: i}));
        while (L.length < n - (end != null ? 1 : 0)) L.push({fresh: true});
        if (end != null) L.push({src: end});
        L.forEach((s, x) => slots.push({...s, b, k, first: !x, last: last && x === L.length - 1}));
      });
      const d0 = T.days[0].date;
      slots.forEach((s, i) => (s.date = A.addDays(d0, i)));
      // the journeys that are new: their neighbours were not neighbours before
      const home = homeOf(T, B);
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (!s.first) continue;
        const a = seq[s.k - 1],
          same = s.k ? !a.fresh && !s.b.fresh && s.b.id === a.id + 1 : s.b.id === B[0].id;
        if (same) continue;
        const from = a || home;
        s.re = true;
        if (!from) continue; // the trip starts here
        // the morning belongs to the town one leaves: the rows of the day on which one used to leave it
        const go = a && !a.fresh ? (nextOf(a) ? T.days[nextOf(a).days[0]] : tail ? T.days.at(-1) : null) : null;
        const at = go ? go.rows.findIndex(isLink) : -1;
        s.morning = go ? (at >= 0 ? go.rows.slice(0, at) : go.rows.filter(r => (range(r)[0] ?? 0) < 13 * 60 && !wall(r))) : null;
        s.goDay = go;
        const old = at >= 0 ? go.rows[at] : !a && T.days[0].rows.find(isLink),
          ends = (s.morning || []).filter(r => !wall(r)).map(r => (range(r)[1] ?? range(r)[0] ?? 0) + 20),
          mine = a?.fresh && s.src != null ? T.days[s.src].rows.find(isLink) : null, // the hour one used to come here
          want = old && range(old)[0] != null ? range(old)[0] : Math.max(mine && range(mine)[0] != null ? range(mine)[0] : 9 * 60 + 30, ...ends);
        on(0.1 + (0.25 * i) / slots.length, tr('Βρίσκω πραγματικές ώρες τρένων…'), `${from.name} → ${s.b.name}`);
        const fly = old?.mode === 'flight' && (s.b.home || !a) && km(from, s.b) > 500;
        s.link = {a: from, ...(await link(from, s.b, s.date, want, fly ? 'flight' : '', Math.max(0, ...ends)))};
        if (s.link.pick && s.morning) toTrain(s);
        if (old && (old.mode === 'flight' || OWN.test(folded(plain(old.what + ' ' + old.how)))))
          notes.push(fill(tr('Το «{x}» δεν ταιριάζει πια στη διαδρομή: αν έχεις εισιτήριο, δες αν αλλάζει.'), {x: nameOf(old)}));
      }
      // what each new day still needs
      slots.forEach(s => {
        if (s.fresh) s.fill = true;
        else if (s.re) {
          const d = T.days[s.src],
            at = d.rows.findIndex(isLink),
            rest = d.rows.slice(at + 1).filter(r => !(s.b.home && 0)),
            got = s.link ? arrival({what: s.link.pick?.arr || ''}) : null,
            dep = s.link?.pick ? A.mins(s.link.pick.dep) : null,
            m = s.link ? (got == null ? 16 * 60 : got < dep ? 24 * 60 : got) + 30 : 0;
          // arriving, leaving the luggage and the like come after the new hour of arrival
          s.late = 0;
          const later = r => {
            if (wall(r) && !r.move && range(r)[0] != null && range(r)[0] < m && m < 22 * 60) return {...cp(r), t: hm(m - 25 + 20 * s.late++)};
            return r;
          };
          s.after = rest.filter(r => range(r)[0] == null || range(r)[0] >= m || wall(r)).map(later);
          s.lost = rest.filter(r => !(range(r)[0] == null || range(r)[0] >= m || wall(r)));
          // a day that lost its sights is filled again, with those sights first
          if (!s.b.home && s.lost.some(r => has(r.to)) && !s.after.some(r => !wall(r) && has(r.to)) && m < 18 * 60) {
            s.fill = true;
            s.wish = s.lost.filter(r => has(r.to) && !wall(r)).slice(0, 4);
          } else if (!s.link && at >= 0) {
            s.fill = true; // the trip starts here now: the morning is free
            s.wish = [];
          }
        }
        if (s.link && !s.morning && s.k && seq[s.k - 1]?.fresh) s.leave = true;
      });
      // the free sources fill the new days, all in one go: towns without a new day stay out of it (no place on the map)
      const need = new Set();
      slots.forEach(s => {
        if (s.fill) need.add(s.k);
        if (s.leave) need.add(s.k - 1);
      });
      const mini = A.norm({title: T.title, currency: T.currency, stays: cp(T.stays), budget: cp(T.budget), days: slots.map(s => ({date: s.date, title: s.b.name}))});
      const C = seq
        .map((b, k) => ({name: b.name, land: b.land, n: b.home ? 0 : b.nights, ...(need.has(k) ? {lat: b.lat, lon: b.lon} : {lat: NaN, lon: NaN}), avoid, ideas: slots.filter(s => s.k === k).flatMap(s => (s.wish || []).map(r => ({name: nameOf(r), title: '', desc: '', ...place(r.to), name: nameOf(r)})))}))
        .filter(c => c.n || c === undefined);
      slots.forEach((s, i) => {
        const y = mini.days[i],
          src = s.src != null ? T.days[s.src] : T.days[s.b.days[0]];
        y.stay = s.b.fresh || s.b.home ? null : (src?.stay ?? null);
        if (s.link) y.rows.push(A.norm({days: [{rows: [TCWizard.legRow(s.link.a, s.b, s.link.mode, s.link.t, s.link.pick)]}]}).days[0].rows[0]);
        (s.wish || []).forEach(r => y.rows.push({t: '', what: nameOf(r), how: '', mode: '', move: false}));
      });
      let F = null;
      if (need.size) {
        const r = await TCFill.make(mini, C, (v, a, b) => on(0.35 + v * 0.55, a, b), prefs, kindOf(T));
        if (r.failed) throw no(tr('Η σύνδεση κόπηκε ή η πηγή δεν απάντησε, και οι νέες μέρες θα έμεναν άδειες. Δεν άλλαξε τίποτα.'), {again: true});
        F = r.trip;
      } else F = mini;
      // the days, one by one
      const stayAt = new Map(); // a new town → its place to sleep in the new list
      N.stays = cp(F.stays);
      const thin = [];
      N.days = slots.map((s, i) => {
        const f = F.days[i],
          old = s.src != null ? T.days[s.src] : null,
          at = f.rows.findIndex(isLink),
          moved = old && old.date !== s.date;
        let d;
        if (old && !s.re) d = cp(old);
        else {
          const go = s.goDay;
          const head = s.link ? (s.morning ? cp(s.morning) : f.rows.slice(0, Math.max(0, at))) : [];
          const body = s.fill ? f.rows.slice(s.link ? at + 1 : 0) : cp(s.after || []);
          const rows = [...head, ...(s.link ? [f.rows[at]] : []), ...body];
          d = old && !s.fill ? cp(old) : {...cp(f), ...(old ? {stay: old.stay, checkin: old.checkin, tags: old.tags, sections: old.sections, ticket: '', night: old.night, sleep: old.sleep} : {})};
          d.rows = rows;
          if (s.b.fresh && s.first) stayAt.set(s.k, f.stay);
          if (s.link) {
            d.title = `${s.link.a.name} → ${s.b.name}`;
            d.route = d.title;
            d.how = A.MODE_NAME?.[s.link.mode] || d.how;
            d.ticket = '';
            d.passInfo = '';
            d.wrong = f.wrong || d.wrong;
            if (go && head.length) for (const k of ['wake', 'leave']) d[k] = go[k];
            else for (const k of ['wake', 'leave']) d[k] = f[k] || d[k];
          } else if (!s.fill) d.title = s.b.name;
          d.country = [s.link && seq[s.k - 1]?.land, s.b.land].filter((x, j, L) => x && L.indexOf(x) === j).join(' → ') || d.country;
          if (s.link) d.pass = s.link.mode === 'train';
          if (s.lost?.length && !s.fill) s.cutNames = s.lost.map(nameOf);
        }
        if (s.fresh && !s.b.fresh) {
          d.stay = T.days[s.b.days[0]].stay;
          d.country = landOf(T.days[s.b.days[0]]);
        }
        if (s.last && tail) d.stay = null;
        // breakfast, as in the ready trips
        if ((s.fill || (s.link && !s.morning)) && d.wake && !d.rows.some(r => /πρωιν|breakfast|desayun|fruhstuck|colazion/.test(folded(plain(r.what)))) && range(d.rows[0] || {})[0] > A.mins(d.wake) + 25)
          d.rows.unshift({t: hm(A.mins(d.wake) + 25), what: s.link ? tr('Πρωινό και check-out') : tr('Πρωινό'), how: s.link ? tr('Κοίτα κάτω από το κρεβάτι: φορτιστής, κινητό, πορτοφόλι, ταυτότητα.') : tr('στο κατάλυμα ή από φούρνο')});
        // the way to the station, when nobody has written it yet
        const go = s.link?.pick && !s.morning ? d.rows.findIndex(isLink) : -1;
        if (go >= 0 && range(d.rows[go])[0] > 60 && (range(d.rows[go - 1] || {})[0] ?? 0) <= range(d.rows[go])[0] - 25 && !d.rows.slice(0, go).some(r => STATION.test(folded(plain(r.what)))))
          d.rows.splice(go, 0, {t: hm(range(d.rows[go])[0] - 20), what: tr('Στον σταθμό'), how: tr('Η αποβάθρα γράφεται στον πίνακα αναχωρήσεων.')});
        d.date = s.date;
        if (moved)
          d.rows.forEach(r => {
            if (!TIMED.includes(r.mode) || !isLink(r) || !r.t || /~/.test(r.t) || s.re) return;
            r.t = '~' + r.t;
            r.how = [fill(tr('Η ώρα ήταν για τις {d}: θέλει έλεγχο.'), {d: A.dm(old.date)}), r.how].filter(Boolean).join(' ');
          });
        if (s.fill && !s.b.home) {
          const k = s.link || (s.last && tail) ? 'travel' : 'full',
            see = d.rows.filter(r => !wall(r) && has(r.to)).length;
          if (d.rows.length < LEAST[k].rows - 1 || see < (s.link && (!s.link.t || A.mins(s.link.pick?.arr) > 17 * 60) ? 0 : LEAST[k].see)) thin.push(d);
        }
        return d;
      });
      N.days = A.norm({days: N.days, stays: N.stays}).days;
      N.days.forEach((d, i) => {
        const s = slots[i];
        if (s.b.fresh && !s.last && stayAt.has(s.k)) d.stay = stayAt.get(s.k);
      });
      money(T, N);
      passes(T, N, slots, notes);
      stays(T, N, slots, notes);
      lands(T, N, seq);
      slots.forEach(s => {
        if (s.link?.lost)
          notes.push(fill(window.TCServer?.shut() ? tr('Για {a} → {b} γράψε την ώρα από το εισιτήριό σου.') : tr('Δεν βρήκα δρομολόγιο {a} → {b}. Η ώρα μένει κενή· δες το στο «Ισχύουν οι ώρες μου;».'), {a: s.link.a.name, b: s.b.name}));
        else if (s.link && !s.link.pick) notes.push(fill(tr('{a} → {b}: η ώρα της πτήσης μένει κενή, δεν την ξέρω.'), {a: s.link.a.name, b: s.b.name}));
        else if (s.link && (s.link.pick.to - s.link.pick.at) / 36e5 > 9) notes.push(fill(tr('{a} → {b} κρατάει {n} ώρες.'), {a: s.link.a.name, b: s.b.name, n: Math.round((s.link.pick.to - s.link.pick.at) / 36e5)}));
        if (s.early?.length) (s.cutNames ||= []).unshift(...s.early);
        if (s.cutNames?.length) notes.push(fill(tr('{d}: δεν χωράνε πια {x}.'), {d: A.dm(s.date), x: s.cutNames.join(', ')}));
      });
      if (thin.length) notes.push(fill(tr('Λίγα πράγματα βρήκα για: {x}. Συμπλήρωσέ τες όπως θέλεις.'), {x: thin.map(d => A.dm(d.date)).join(', ')}));
      sound(N, slots);
      return {N, from: slots.map(s => (s.src != null ? s.src : null)), thin};
    }
    const kindOf = T => {
      const n = T.stays.map(s => folded(s.name + ' ' + s.city)).join(' ');
      return /hostel|jugendherb|ostello|albergue/.test(n) ? 'hostel' : /hotel|ξενοδοχ/.test(n) ? 'hotel' : T.stays.length ? 'room' : 'hostel';
    };
    // the traveller's own average of a day, for the days that were added or taken away
    function money(T, N) {
      const k = N.days.length - T.days.length;
      if (!k) return;
      const n0 = T.days.filter(d => d.stay != null).length || 1;
      N.budget.cats.forEach(c => {
        const w = folded(c.id + ' ' + c.name),
          per = /stay|διαμον|κατα?λυμ|accom|aloj|unterk|allogg/.test(w) ? c.plan / n0 : /food|φαγητ|comida|essen|cibo|see|fun|αξιοθ|sight|entrad|sehensw|attraz/.test(w) ? c.plan / T.days.length : 0;
        if (per) c.plan = Math.max(0, Math.round((c.plan + per * k) / 5) * 5);
      });
    }
    function passes(T, N, slots, notes) {
      if (!T.pass) {
        N.days.forEach((d, i) => slots[i].re && (d.pass = false));
        return;
      }
      const P = N.days.filter(d => d.pass),
        max = T.pass.days || 0;
      if (max && P.length > max && P.length > T.days.filter(d => d.pass).length) {
        // the new ones wait; nothing that was a pass day stops being one
        const extra = N.days.filter((d, i) => d.pass && slots[i].re).reverse().slice(0, P.length - max);
        extra.forEach(d => (d.pass = false));
        notes.push(trn(max, tr('Το πάσο έχει {n} μέρα ταξιδιού: για {x} θέλεις εισιτήριο.'), tr('Το πάσο έχει {n} μέρες ταξιδιού: για {x} θέλεις εισιτήριο.'), {x: extra.reverse().map(d => A.dm(d.date)).join(', ')}));
      }
    }
    // places to sleep: the nights again; what nobody uses goes, unless it is booked
    function stays(T, N, slots, notes) {
      const n = j => N.days.filter(d => d.stay === j).length;
      const keep = N.stays.map((s, j) => n(j) > 0 || !T.stays[j] || !T.days.some(d => d.stay === j) || bookedStay(s));
      N.stays.forEach((s, j) => {
        const a = T.days.filter(d => d.stay === j).length,
          b = n(j);
        if (a === b) {
          // the same nights on other dates
          if (bookedStay(s) && b && T.days.findIndex(d => d.stay === j) >= 0 && T.days.find(d => d.stay === j).date !== N.days.find(d => d.stay === j).date)
            notes.push(fill(tr('Έχεις κλείσει το «{x}»: άλλαξε την κράτηση για {d}.'), {x: s.name, d: A.dm(N.days.find(d => d.stay === j).date)}));
          return;
        }
        if (T.stays[j] && b) s.nights = `${b} ${b === 1 ? tr('νύχτα') : tr('νύχτες')}`;
        if (bookedStay(s)) notes.push(b ? trn(b, tr('Έχεις κλείσει το «{x}»: άλλαξε την κράτηση σε {n} νύχτα.'), tr('Έχεις κλείσει το «{x}»: άλλαξε την κράτηση σε {n} νύχτες.'), {x: s.name}) : fill(tr('Έχεις κλείσει το «{x}», που δεν χρειάζεται πια: δες αν ακυρώνεται.'), {x: s.name}));
      });
      const to = [];
      N.stays = N.stays.filter((s, j) => keep[j] && ((to[j] = to.filter(x => x != null).length), true));
      N.days.forEach(d => typeof d.stay === 'number' && (d.stay = to[d.stay] ?? null));
      // no place to sleep was found: at least the town of the night is written
      N.days.forEach((d, i) => slots[i].b.fresh && d.stay == null && !slots[i].last && (d.night = slots[i].b.name));
      N._stays = to;
    }
    // a country that was not in the trip: its card, and what to arrange
    function lands(T, N, seq) {
      const P = window.TCX.find(x => x._test?.countryOf && x._test.info)?._test;
      if (!P) return;
      const all = X => [...new Map(X.days.flatMap(d => plain(d.country).split('→').map(c => P.countryOf({country: c}))).filter(Boolean).map(c => [c[1], c])).values()],
        was = all(T).map(c => c[1]),
        more = all(N).filter(c => !was.includes(c[1]));
      if (more.length) {
        const h = tr('Ανά χώρα');
        let s = N.info.find(x => [h, 'Ανά χώρα', 'By country'].includes(x.h));
        if (!s) N.info.push((s = {h, note: '', items: []}));
        more.forEach(c => {
          const I = P.info(c);
          s.items.push(`<b>${A.esc(I.name)}:</b> ${[I.emerg ? '112 · ' + I.emerg : '112', tr('πρίζες') + ' ' + I.plug, I.cur, I.tip].filter(Boolean).map(A.esc).join(' · ')}`);
        });
      }
      const beds = N.stays.filter(s => !T.stays.some(x => x.name === s.name && x.city === s.city));
      const L = N.lists.find(l => !l.daily);
      const towns1 = [...new Set([...beds.map(s => s.city || s.name), ...seq.filter(b => b.fresh).map(b => b.name)])].filter((x, i, X) => X.findIndex(y => latin(y) === latin(x)) === i);
      if (L && towns1.length) {
        const h = tr('Για τις νέες μέρες');
        let g = L.groups.find(x => x.h === h);
        if (!g) L.groups.push((g = {h, w: '', items: []}));
        towns1.forEach(x => {
          const t = fill(tr('Κατάλυμα στο «{x}», με δωρεάν ακύρωση όπου γίνεται'), {x});
          if (!g.items.some(y => y.t === t)) g.items.push({t, done: false});
        });
      }
    }
    // the plan must make sense before anybody sees it: a mistake here is ours, and then nothing is proposed
    function sound(N, slots) {
      const bad = [];
      N.days.forEach((d, i) => {
        if (i && d.date !== A.addDays(N.days[i - 1].date, 1)) bad.push('date ' + d.date);
        const s = slots?.[i];
        if (s?.first && s.k && !d.rows.some(isLink) && !N.days[i - 1].rows.some(isLink)) bad.push('no journey to ' + s.b.name);
      });
      if (bad.length) {
        window.TCLog?.log('change', bad.join('; '));
        throw no(tr('Το αποτέλεσμα δεν έβγαινε σωστό, γι’ αυτό δεν σου το προτείνω. Δεν άλλαξε τίποτα.'), {fix: tr('Δοκίμασε μία αλλαγή τη φορά.')});
      }
    }

    // ---------- operations on one day
    function dayOf(T, v) {
      const i = /^\d{4}-/.test(String(v)) ? T.days.findIndex(d => d.date === v) : Math.round(+v) - 1;
      if (!T.days[i]) throw no(fill(tr('Το ταξίδι δεν έχει μέρα «{x}».'), {x: v ?? '?'}), {fix: trn(T.days.length, tr('Έχει μόνο {n} μέρα.'), tr('Έχει {n} μέρες: πες μου από 1 ως {n}.'))});
      if (T.days[i].date < A.today()) throw no(tr('Οι μέρες που πέρασαν δεν αλλάζουν.'));
      return i;
    }
    // the journey or the check-in that the words fit best
    const moving = (T, q, L) => L.flatMap(i => T.days[i].rows.filter(wall).map(r => ({i, r, v: Math.max(fits(q, nameOf(r)), fits(q, plain(r.what)))}))).sort((a, b) => b.v - a.v)[0];
    function stopOf(T, p) {
      const L = p.day != null && p.day !== '' ? [dayOf(T, p.day)] : T.days.map((_, i) => i).filter(i => T.days[i].date >= A.today());
      const X = L.flatMap(i => stopsOf(T.days[i]).map(s => ({i, ...s}))).filter(s => latin(s.name) === latin(p.stop) || latin(s.label) === latin(p.stop));
      if (X.length) return (p.at && X.find(s => plain(s.r.t) === p.at)) || X[0];
      const from = Math.max(0, T.days.findIndex(d => d.date >= A.today())),
        W = which(T, p.stop, {day: L.length === 1 ? L[0] : null, today: A.curDay(), from}),
        w = moving(T, p.stop, L);
      if (W.one && !(w?.v > 0.85 && W.one.v < 4)) return W.one;
      if (W.list?.length > 1 && W.list.some(x => L.includes(x.i)))
        throw no(fill(tr('Περισσότερες από μία στάσεις ταιριάζουν στο «{x}».'), {x: p.stop}), {fix: tr('Διάλεξε ποια εννοείς.'), pick: W.list[0].i, list: W.list});
      // it is there, but it is a train or a check-in
      if (w?.v > 0.5)
        throw no(fill(tr('Το «{x}» είναι μετακίνηση ή check-in: δεν το αλλάζω από εδώ, για να μη χαλάσει η υπόλοιπη μέρα.'), {x: nameOf(w.r)}), {fix: tr('Άλλαξέ το από την Επεξεργασία, ή δες το «Ισχύουν οι ώρες μου;».')});
      const E = p.day != null && p.day !== '' ? which(T, p.stop, {today: A.curDay(), from}) : {},
        far = E.one || (E.sure && E.list[0]) || null;
      throw no(fill(tr('Δεν βρίσκω το «{x}» στο πρόγραμμα.'), {x: p.stop || '?'}), {
        fix: far && !L.includes(far.i) ? fill(tr('Το «{x}» είναι στη μέρα {n}.'), {x: far.label, n: far.i + 1}) : fill(tr('Οι στάσεις της μέρας: {x}.'), {x: stopsOf(T.days[L[0]]).map(s => s.label).join(', ') || '—'}),
        pick: L[0]
      });
    }
    async function onDay(T, p, notes) {
      if (p.op === 'remove') {
        const s = stopOf(T, p);
        cut(T, s.i, s.ri);
      } else if (p.op === 'time' || p.op === 'move') {
        const s = stopOf(T, p),
          to = p.op === 'move' && p.to != null && p.to !== '' ? dayOf(T, p.to) : s.i,
          min = lasts(T.days[s.i], s.ri) || 60,
          m0 = A.mins(p.t);
        if (p.op === 'time' && m0 == null) throw no(tr('Ποια ώρα θέλεις;'), {fix: tr('Γράψε για παράδειγμα «στις 16:30».')});
        const r = cut(T, s.i, s.ri),
          stop = {name: r.to?.name || nameOf(r), lat: r.to?.lat ?? NaN, lon: r.to?.lon ?? NaN};
        if (to !== s.i && has(stop)) sameTown(T, to, stop, s.name);
        const m = m0 ?? gap(T, to, stop, min);
        if (m == null) throw no(fill(tr('Το «{x}» δεν χωράει στη μέρα {n}.'), {x: s.name, n: to + 1}), {fix: tr('Βγάλε κάτι από εκείνη τη μέρα, ή πες μου ώρα και το βάζω εκεί.')});
        reach(T, to, m, min, stop, s.name);
        clash(T, to, m, min, notes, s.name);
        put(T, to, m, min, stop, r);
      } else if (p.op === 'add') {
        const i = dayOf(T, p.day),
          at = T.stays[T.days[i].stay] || T.stays[T.days[i - 1]?.stay],
          c = has(at) ? at : before(T, i, 99);
        // (a place of the map that was chosen: its position is known, and two toilets have the same name)
        const chose = has(p.place) ? p.place : null;
        if (chose ? T.days[i].rows.some(r => has(r.to) && km(r.to, chose) < 0.03 && latin(r.to.name) === latin(p.stop)) : T.days.some(d => stopsOf(d).some(s => latin(s.name) === latin(p.stop)))) throw no(fill(tr('Το «{x}» είναι ήδη στο πρόγραμμα.'), {x: p.stop}), {fix: tr('Πες μου αν θέλεις άλλη ώρα ή άλλη μέρα.')});
        let x = null;
        if (chose) x = {name: p.stop, lat: chose.lat, lon: chose.lon, text: '', k: {min: +p.min || 30, name: '', note: ''}};
        else if (c && has(c) && navigator.onLine !== false) x = await TCFill.locate(p.stop, {...place(c), pool: []}).catch(() => null);
        if (x && !x.text && !chose) await TCFill.words([x]).catch(() => {});
        const stop = x ? {...x, k: x.k || {min: 60, name: '', note: ''}} : {name: p.stop, lat: NaN, lon: NaN},
          min = Math.max(chose ? 10 : 30, Math.min(180, +p.min || x?.k?.min || 60)),
          m = A.mins(p.t) ?? gap(T, i, stop, min);
        if (m == null) throw no(fill(tr('Το «{x}» δεν χωράει στη μέρα {n}.'), {x: stop.name, n: i + 1}), {fix: tr('Βγάλε κάτι από εκείνη τη μέρα, ή πες μου ώρα και το βάζω εκεί.')});
        reach(T, i, m, min, stop, stop.name);
        clash(T, i, m, min, notes, stop.name);
        put(T, i, m, min, stop);
        if (!x) notes.push(fill(tr('Το «{x}» δεν το βρήκα στον χάρτη: μπαίνει χωρίς θέση και απόσταση.'), {x: p.stop}));
        else if (x.k?.note) notes.push(fill(tr('«{x}»: έλεγξε ωράριο και εισιτήριο.'), {x: stop.name}));
      } else if (p.op === 'calm') {
        const i = dayOf(T, p.day),
          d = T.days[i],
          L = stopsOf(d).filter(s => has(s.r.to) && s.r.t && !OWN.test(folded(plain(s.r.what + ' ' + s.r.how))));
        if (L.length < 2) throw no(tr('Η μέρα είναι ήδη όσο χαλαρή γίνεται.'), {fix: tr('Μπορείς να βγάλεις μια στάση με το όνομά της.')});
        // the stop that costs the most walking; what the day is named after stays
        const cost = s => {
          const a = before(T, i, s.ri),
            nx = d.rows.slice(s.ri + 1).find(r => has(r.to))?.to;
          return km(a, s.r.to) + km(s.r.to, nx) - km(a, nx) - (d.title.includes(s.name) ? 3 : 0);
        };
        const s = L.sort((a, b) => cost(b) - cost(a))[0],
          m = range(s.r)[0];
        cut(T, i, s.ri);
        d.rows.splice(slot(d, m), 0, A.norm({days: [{rows: [{t: hm(m), what: tr('Διάλειμμα'), how: tr('Καφές ή παγκάκι, χωρίς πρόγραμμα.')}]}]}).days[0].rows[0]);
      } else if (p.op === 'swap') {
        const i = dayOf(T, p.day),
          j = dayOf(T, p.with ?? p.to),
          [a, b] = [T.days[i], T.days[j]];
        if (i === j) throw no(tr('Είναι η ίδια μέρα.'));
        if (a.rows.some(isLink) || b.rows.some(isLink) || a.stay !== b.stay)
          throw no(fill(tr('Οι μέρες {a} και {b} δεν αλλάζουν θέση: ταξιδεύεις ή κοιμάσαι αλλού.'), {a: i + 1, b: j + 1}), {
            fix: tr('Αλλάζουν θέση δύο γεμάτες μέρες στην ίδια πόλη. Αλλιώς, πες μου ποια στάση να πάει σε άλλη μέρα.')
          });
        // the date and what is tied to it stay where they are
        const own = d => ({date: d.date, stay: d.stay, night: d.night, checkin: d.checkin, pass: d.pass});
        T.days[i] = {...b, ...own(a)};
        T.days[j] = {...a, ...own(b)};
      } else if (p.op === 'rows') {
        rewrite(T, dayOf(T, p.day ?? p.date), p, notes);
      } else if (p.op === 'list') {
        const items = (p.items || []).map(x => String(x?.t || x).trim()).filter(Boolean).slice(0, 60);
        if (!items.length) throw no(tr('Η λίστα ήταν άδεια.'));
        Object.assign(T, A.merge(T, A.norm({lists: [{name: p.name || tr('Λίστα'), groups: [{h: '', items}]}]}, true)));
      } else if (p.op === 'data') {
        const x = A.norm(p.trip, true),
          D = x.days;
        x.days = [];
        // days outside the trip would have been empty islands: towns come in with addCity
        for (const d of D) {
          const i = T.days.findIndex(y => y.date === d.date);
          if (i < 0) notes.push(fill(tr('Η {d} είναι έξω από το ταξίδι και δεν μπήκε.'), {d: A.dm(d.date)}));
          else if (d.rows.length) rewrite(T, i, d, notes);
          if (i >= 0) x.days.push({...d, rows: []});
        }
        Object.assign(T, A.merge(T, x));
      } else throw no(tr('Αυτή την αλλαγή δεν ξέρω να την κάνω.'), {fix: tr('Μπορείς να την κάνεις μόνος σου από την Επεξεργασία.')});
    }
    function sameTown(T, i, stop, name) {
      const d = T.days[i],
        P = [T.stays[d.stay], T.stays[T.days[i - 1]?.stay], ...d.rows.map(r => r.to)].filter(has);
      if (!P.length || P.some(p => km(p, stop) < 40)) return;
      const L = towns(T).filter(b => has(b) && km(b, stop) < 40).flatMap(b => b.days);
      throw no(fill(tr('Τη μέρα {n} δεν είσαι στην πόλη του «{x}».'), {n: i + 1, x: name}), {
        fix: L.length ? trn(L.length, tr('Εκεί είσαι τη μέρα {x}.'), tr('Εκεί είσαι τις μέρες: {x}.'), {x: L.map(x => x + 1).join(', ')}) : ''
      });
    }
    function clash(T, i, m, min, notes, name) {
      const d = T.days[i],
        L = d.rows.filter((r, j) => {
          const a = range(r)[0];
          return a != null && !r.move && m < a + lasts(d, j) && m + min > a;
        });
      if (L.length) notes.push(fill(tr('Το «{x}» πέφτει την ίδια ώρα με: {y}.'), {x: name, y: L.map(r => `${nameOf(r)} (${plain(r.t)})`).join(', ')}));
    }
    // a day written again by the AI: journeys stay exactly as they are, whatever it wrote about them
    function rewrite(T, i, p, notes) {
      const d = T.days[i],
        P = new Map();
      T.days.forEach(x => x.rows.forEach(r => [r.from, r.to].forEach(q => has(q) && P.set(latin(q.name), q))));
      T.stays.forEach(s => has(s) && P.set(latin(s.name), place(s)));
      const key = r => latin(plain(r.what)),
        old = new Map(d.rows.map(r => [key(r), r])),
        keep = d.rows.filter(r => (r.move && r.mode !== 'walk') || OWN.test(folded(plain(r.what))));
      const NEW = A.norm({days: [{rows: p.rows || []}]}).days[0].rows.filter(r => plain(r.what));
      let made = 0;
      const rows = NEW.map(r => {
        const o = old.get(key(r));
        if (o) return {...o, t: keep.includes(o) ? o.t : r.t || o.t, ...(range(r)[0] === range(o)[0] ? {} : {geom: '', approx: false})};
        if (TIMED.includes(r.mode)) return made++, null; // the AI does not know timetables
        for (const k of ['from', 'to']) {
          const n = r[k]?.name || (typeof r[k] === 'string' ? r[k] : '');
          r[k] = n ? P.get(latin(n)) || {name: n, lat: null, lon: null} : null;
        }
        return r;
      }).filter(Boolean);
      const lost = keep.filter(r => !rows.some(x => key(x) === key(r)));
      rows.push(...lost);
      if (made) notes.push(tr('Το AI έγραψε δικές του ώρες για τρένο ή λεωφορείο: δεν τις έβαλα.'));
      let m = -1;
      d.rows = rows
        .map(r => [r, (m = range(r)[0] ?? m)])
        .sort((a, b) => a[1] - b[1])
        .map(x => x[0]);
      if (p.title) d.title = String(p.title).slice(0, 160);
      for (const k of ['wake', 'leave']) if (A.mins(p[k]) != null) d[k] = String(p[k]);
      if (p.wrong) d.wrong = String(p.wrong);
      if (!d.rows.length) throw no(tr('Η νέα μέρα ήταν άδεια.'));
    }

    // ---------- what changes: read from the two trips, never from what the AI said
    const span = T => `${A.dm(T.days[0].date)}–${A.dm(T.days.at(-1).date)} (${T.days.length} ${T.days.length === 1 ? tr('μέρα') : tr('μέρες')})`;
    const cities = T =>
      towns(T)
        .filter(b => !b.home && b.name)
        .map(b => `${b.name}${b.nights ? ' ' + b.nights : ''}`)
        .join(' · ');
    function diff(T, N, from) {
      const V = {items: [], more: [], moved: []};
      const F = from || N.days.map((_, i) => i);
      const ca = cities(T),
        cb = cities(N);
      if (ca !== cb) V.more.push([tr('Πόλεις και νύχτες'), ca, cb]);
      if (T.days.length !== N.days.length) V.more.push([tr('Μέρες'), span(T), span(N)]);
      N.days.forEach((d, i) => {
        const o = F[i] == null ? null : T.days[F[i]],
          X = o ? rowsDiff(o.rows, d.rows) : d.rows.map(r => ['+', plain(r.t), seen(r), '']);
        const line = {date: d.date, n: i + 1, title: plain(d.title)};
        if (!o) V.items.push({...line, kind: 'new', rows: X});
        else {
          const extra = ['wake', 'leave'].filter(k => o[k] !== d[k] && d[k]).map(k => ['~', '', k === 'wake' ? tr('Ξύπνημα') : tr('Αναχώρηση'), `${o[k] || '—'} → ${d[k]}`]);
          if (X.length || extra.length) V.items.push({...line, kind: 'changed', was: o.date !== d.date ? o.date : '', rows: [...X, ...(from ? [] : extra)]});
          else if (o.date !== d.date) V.moved.push([o.date, d.date, plain(d.title)]);
          else if (plain(o.title) !== plain(d.title) || o.wrong !== d.wrong || JSON.stringify([o.meals, o.pass, o.country]) !== JSON.stringify([d.meals, d.pass, d.country])) V.items.push({...line, kind: 'changed', rows: [['~', '', plain(o.title) !== plain(d.title) ? plain(o.title) : tr('Λεπτομέρειες της μέρας'), plain(o.title) !== plain(d.title) ? `→ ${plain(d.title)}` : '']]});
        }
      });
      T.days.forEach((d, i) => {
        if (!F.includes(i)) V.items.push({date: d.date, n: i + 1, title: plain(d.title), kind: 'gone', rows: d.rows.map(r => ['−', plain(r.t), seen(r), ''])});
      });
      const sum = X => X.budget.cats.reduce((n, c) => n + (c.plan || 0), 0);
      if (sum(T) !== sum(N)) V.more.push([tr('Budget'), A.money(sum(T)), A.money(sum(N))]);
      const pd = X => X.days.filter(d => d.pass).length;
      if (T.pass && pd(T) !== pd(N)) V.more.push([tr('Μέρες πάσου'), String(pd(T)), String(pd(N))]);
      const names = X => X.stays.map(s => s.name),
        plus = names(N).filter(x => !names(T).includes(x)),
        less = names(T).filter(x => !names(N).includes(x));
      if (plus.length || less.length) V.more.push([tr('Καταλύματα'), less.join(', ') || '—', plus.join(', ') || '—']);
      const count = X => X.lists.reduce((n, l) => n + l.groups.reduce((k, g) => k + g.items.length, 0), 0);
      if (count(T) !== count(N) || T.lists.length !== N.lists.length) V.more.push([tr('Λίστες'), `${T.lists.length} (${count(T)})`, `${N.lists.length} (${count(N)})`]);
      if (T.tickets.length !== N.tickets.length) V.more.push([tr('Εισιτήρια'), String(T.tickets.length), String(N.tickets.length)]);
      V.other = !V.items.length && !V.more.length && !V.moved.length && sig(T) !== sig(N);
      return V;
    }
    function rowsDiff(a, b) {
      const L = b.slice(),
        out = [];
      a.forEach(r => {
        const k = latin(nameOf(r)),
          j = L.findIndex(x => x && latin(nameOf(x)) === k);
        if (j < 0) return out.push(['−', plain(r.t), seen(r), '', range(r)[0]]);
        if (plain(L[j].t) !== plain(r.t)) out.push(['~', plain(r.t), seen(r), plain(L[j].t) || '—', range(L[j])[0]]);
        L[j] = null;
      });
      L.forEach(r => r && out.push(['+', plain(r.t), seen(r), '', range(r)[0]]));
      return out.sort((x, y) => (x[4] ?? 1e4) - (y[4] ?? 1e4)).map(x => x.slice(0, 4));
    }
    const bare = T =>
      cp({
        ...T,
        _stays: undefined,
        lists: (T.lists || []).map(l => ({...l, groups: l.groups.map(g => ({...g, items: g.items.map(({id, ...x}) => x)}))})),
        days: T.days.map(d => ({...d, rows: d.rows.map(r => ({...r, geom: '', approx: false, from: r.from?.name, to: r.to?.name}))})),
        stays: T.stays.map(s => ({...s, lat: 0, lon: 0}))
      });
    // (always as the trip is read from the phone: a row that a tool just added, with fewer fields, is not «another change»)
    const sig = T => {
      const s = JSON.stringify(bare(A.norm(cp(T))));
      let h = 0;
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      return s.length + '.' + h;
    };
    // what stays open after the change: the plan check itself, only what it did not say before
    function openPoints(T, N) {
      if (!window.TCCheck) return [];
      try {
        const k = x => x.rule + plain(x.what),
          was = new Set(TCCheck.run(T, []).map(k));
        return TCCheck.run(N, [])
          .filter(x => /bad|warn/.test(x.lvl) && !was.has(k(x)))
          .map(x => ({lvl: x.lvl, date: x.di != null ? N.days[x.di].date : '', what: plain(x.what), why: plain(x.why)}))
          .slice(0, 12);
      } catch (e) {
        window.TCLog?.log('change', 'check: ' + e.message);
        return [];
      }
    }

    // ---------- the whole thing: operations → a proposal. o: {len: 'longer' | 'same', on(part, what, more)}
    const TOWN = ['addCountries', 'addCity', 'dropCity', 'nights'];
    async function plan(ops, o = {}) {
      const T = A.norm(cp(A.T)),
        on = o.on || (() => {}),
        id = A.curId,
        notes = [];
      ops = (ops || []).filter(p => p && p.op).slice(0, 40);
      if (!ops.length) throw no(tr('Δεν κατάλαβα ποια αλλαγή θέλεις.'));
      let N = cp(T),
        from = null;
      const big = ops.filter(p => TOWN.includes(p.op)),
        small = ops.filter(p => !TOWN.includes(p.op));
      if (big.some(p => /^add/.test(p.op) || p.nights) && navigator.onLine === false)
        throw no(tr('Για νέες μέρες ή πόλεις χρειάζομαι internet: τα αξιοθέατα και οι ώρες έρχονται από εκεί.'), {fix: tr('Οι στάσεις μιας μέρας αλλάζουν και χωρίς internet.')});
      // the days are counted as the traveller sees them now
      for (const p of small) await onDay(N, p, notes);
      if (big.length) {
        const R = await reorder(N, big, o, on);
        // (the towns that were chosen stay the same after the answer)
        if (R.need) return {need: R.need, ops: [...small, ...(R.ops || big)]};
        notes.push(...R.notes);
        const W = await build(N, R.seq, R.B, on, notes);
        N = W.N;
        from = W.from;
      }
      const stayMap = N._stays;
      delete N._stays;
      N = A.norm(N);
      on(0.96, tr('Ελέγχω ότι όλα ταιριάζουν…'));
      const view = diff(T, N, from);
      if (!view.items.length && !view.more.length && !view.moved.length && !view.other) throw no(tr('Αυτό που ζήτησες δεν αλλάζει κάτι στο ταξίδι.'));
      if (A.curId !== id) throw no(tr('Άνοιξες άλλο ταξίδι· η αλλαγή σταμάτησε.'));
      const C = {id: A.uid(), ops, len: o.len || '', base: sig(T), N, from, stayMap, view: {...view, notes: [...new Set(notes)], open: openPoints(T, N)}};
      A.S.set('tc.chg.' + id, C);
      return C;
    }

    // ---------- what belongs to the traveller follows its day
    const KEYED = ['chk', 'seats', 'seattold', 'hoursown', 'checkhide', 'tkpick', 'delay', 'jr', 'jrx', 'docs', 'exp'],
      CHECKED = ['times', 'timesno', 'timesnew', 'timeserr', 'wx']; // true only for the date they were asked for
    // D: {old date: new date}. Days that are gone: what was on them goes to the day before
    function shift(id, D, stay = []) {
      const re = new RegExp(Object.keys(D).join('|') || '$^', 'g'),
        to = s => s.replace(re, d => D[d]);
      KEYED.forEach(k => {
        const v = A.S.get(`tc.${k}.${id}`, null);
        if (!v || stay.includes(k)) return;
        if (k === 'exp' || k === 'docs') return v.some(x => D[x.date]) && A.S.set(`tc.${k}.${id}`, v.map(x => (D[x.date] ? {...x, date: D[x.date]} : x)));
        const out = {};
        Object.entries(v).forEach(([a, b]) => {
          const n = to(a);
          if (!(n in out)) out[n] = b;
          else if (k === 'jr') out[n] = {...out[n], text: [out[n].text, b.text].filter(Boolean).join('\n\n'), photos: [...(out[n].photos || []), ...(b.photos || [])]};
          else if (b && !out[n]) out[n] = b;
        });
        A.S.set(`tc.${k}.${id}`, out);
      });
      CHECKED.forEach(k => {
        const v = A.S.get(`tc.${k}.${id}`, null);
        if (!v || typeof v !== 'object' || Array.isArray(v)) return;
        const out = Object.fromEntries(Object.entries(v).filter(([a]) => !Object.keys(D).some(d => a.includes(d))));
        A.S.set(`tc.${k}.${id}`, out);
      });
    }
    function datesOf(T, N, from) {
      const D = {};
      if (!from) return D;
      let last = N.days[0].date;
      T.days.forEach((d, i) => {
        const j = from.indexOf(i);
        if (j >= 0) last = N.days[j].date;
        if (last !== d.date) D[d.date] = last;
      });
      return D;
    }
    const raw = k => localStorage.getItem(k);
    const back = (k, v) => raw(k) === v || (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
    function swap(N) {
      Object.keys(A.T).forEach(k => delete A.T[k]);
      Object.assign(A.T, A.norm(N));
    }
    function apply(cid) {
      let r;
      if (A.atomic(() => (r = write(cid)))) {
        if (typeof r === 'string') return r;
        remember(r);
        A.renderAll();
        setTimeout(() => A.lines?.(), 50);
        return 'ok';
      }
      A.renderAll();
      throw no(tr('Δεν χωράει άλλο στη μνήμη της εφαρμογής') + '. ' + tr('Δεν άλλαξε τίποτα.'));
    }
    // what «Αναίρεση» needs, kept when the change is in (the oldest ones make room)
    function remember(u) {
      const U = [...A.S.get('tc.chgundo.' + A.curId, []), u].slice(-3);
      while (U.length) {
        try {
          localStorage.setItem('tc.chgundo.' + A.curId, JSON.stringify(U));
          break;
        } catch (e) {
          U.shift();
        }
      }
    }
    function write(cid) {
      const id = A.curId,
        C = A.S.get('tc.chg.' + id, null);
      if (!C || C.id !== cid || C.base !== sig(A.norm(cp(A.T)))) return 'stale';
      return commit(C, datesOf(A.T, C.N, C.from));
    }
    // C: {id, N, stayMap}, D: {old date: new date}, stay: what is not to follow its day. → what «Αναίρεση» needs
    function commit(C, D, stay) {
      const id = A.curId,
        T = cp(A.T),
        keys = [...KEYED, ...CHECKED, 'near', 'trip'].map(k => `tc.${k}.${id}`),
        was = Object.fromEntries(keys.map(k => [k, raw(k)]));
      // lines that were drawn while the proposal was waiting
      const G = new Map();
      T.days.forEach(d => d.rows.forEach(r => r.geom && r.from && r.to && G.set([r.mode, r.from.name, r.to.name].join('|'), r)));
      C.N.days.forEach(d =>
        d.rows.forEach(r => {
          const g = !r.geom && r.from && r.to && G.get([r.mode, r.from.name, r.to.name].join('|'));
          if (g && !g.approx) Object.assign(r, {geom: g.geom, approx: false, from: g.from, to: g.to});
        })
      );
      if (Object.keys(D).length) shift(id, D, stay);
      if (C.stayMap?.length) {
        const X = A.S.get('tc.near.' + id, null);
        if (X) A.S.set('tc.near.' + id, Object.fromEntries(Object.entries(X).filter(([i]) => C.stayMap[i] != null).map(([i, v]) => [C.stayMap[i], v])));
      }
      swap(C.N);
      rekey(id, A.T, D);
      A.S.set('tc.trip.' + id, A.T);
      const side = {};
      keys.forEach(k => {
        if (k !== 'tc.trip.' + id && raw(k) !== was[k]) side[k] = [was[k], raw(k)];
      });
      A.S.del('tc.chg.' + id);
      A.reload();
      A.saveTrip();
      return {id: C.id, T, after: sig(A.T), side, D};
    }
    /* The days get other dates (the editor). dates: the new date of each day, in the order of T.days. What is kept by day (tickets, seats, ticks)
       follows it; the expenses and the journal only when `along`. → {n: how many expenses, j: days of the journal} that are on these days */
    function moved(dates) {
      const D = {};
      A.T.days.forEach((d, i) => {
        if (dates[i] === d.date) return;
        // two days with one date: what is there is of the last one, and nothing is mixed with a day that stays
        if (A.T.days.some((x, k) => k !== i && x.date === d.date && (k > i || dates[k] === d.date))) return;
        if (dates.some((x, k) => k !== i && x === dates[i])) return;
        D[d.date] = dates[i];
      });
      return D;
    }
    function onDays(dates) {
      const D = moved(dates),
        J = {...A.S.get('tc.jrx.' + A.curId, {}), ...A.S.get('tc.jr.' + A.curId, {})};
      return {n: A.exp.filter(e => D[e.date]).length, j: Object.keys(J).filter(d => D[d]).length};
    }
    function dates(L, along) {
      const N = cp(A.T),
        D = moved(L);
      N.days.forEach((d, i) => (d.date = L[i]));
      A.flush?.();
      let r;
      const ok = A.atomic(() => (r = commit({id: 'd' + TCClock.real().toString(36), N}, D, along ? [] : ['exp', 'jr', 'jrx'])));
      if (ok) remember(r);
      A.renderAll();
      return ok ? r.id : null;
    }
    const last = () => A.S.get('tc.chgundo.' + A.curId, []).at(-1) || null;
    const canUndo = cid => last()?.id === cid;
    async function undo(cid) {
      const id = A.curId,
        U = A.S.get('tc.chgundo.' + id, []),
        u = U.at(-1);
      if (!u || u.id !== cid) return false;
      A.flush?.();
      if (u.after !== sig(A.T) && !(await A.sure(tr('Μετά από αυτή την αλλαγή άλλαξες κι άλλα στο ταξίδι. Αν γυρίσεις πίσω, χάνονται κι εκείνα.'), tr('Αναίρεση')))) return false;
      const back1 = Object.fromEntries(Object.entries(u.D).map(([a, b]) => [b, a]));
      // what was written after the change is kept and goes back with its day; the rest returns exactly as it was
      const later = {};
      Object.entries(u.side).forEach(([k, [a, b]]) => {
        if (raw(k) === b) back(k, a);
        else later[k] = [a, b];
      });
      Object.entries(later).forEach(([k, [a, b]]) => {
        const now = JSON.parse(raw(k) || 'null'),
          A0 = JSON.parse(a || 'null'),
          B0 = JSON.parse(b || 'null');
        if (Array.isArray(now)) {
          const o = new Map((A0 || []).map(x => [x.id, x]));
          back(k, JSON.stringify(now.map(x => (o.has(x.id) ? {...x, date: o.get(x.id).date} : back1[x.date] ? {...x, date: back1[x.date]} : x))));
        } else if (now) {
          const out = {...(A0 || {})};
          Object.entries(now).forEach(([x, v]) => {
            if (JSON.stringify(B0?.[x]) === JSON.stringify(v)) return;
            out[x.replace(/\d{4}-\d\d-\d\d/, d => back1[d] || d)] = v;
          });
          back(k, JSON.stringify(out));
        }
      });
      swap(u.T);
      A.S.set('tc.chgundo.' + id, U.slice(0, -1));
      A.reload();
      A.saveTrip();
      A.renderAll();
      return true;
    }

    // ---------- what is kept by «date|place of the row» follows its row when rows come, go or change places
    const BYROW = ['stops', 'win', 'delay', 'tkpick'],
      EVERY = ['tc.offalarm', 'tc.winalarm'];
    // D: {old date: new date}, when the days moved and what is kept by date is on the new one already
    function rekey(id, T, D = {}) {
      const shifted = Object.keys(D).length > 0;
      if (!A || !id || !T) return;
      const O = A.S.get('tc.trip.' + id, null);
      if (!O?.days) return;
      const row = r => [r.mode || '', r.from?.name || '', r.to?.name || '', r.mode && r.from ? '' : plain(r.what).replace(/[\d:~]+/g, '')].join('|'),
        M = {};
      let any = false;
      const was = new Map();
      O.days.forEach(d => {
        const to = D[d.date] || d.date,
          rows = (d.rows || []).map(row),
          e = T.days.find(x => x.date === to);
        if (!was.has(to) || (e && e.rows.map(row).join() === rows.join())) was.set(to, rows);
      });
      [...was].forEach(([date, a]) => {
        const d = {date},
          e = T.days.find(x => x.date === date),
          b = e ? e.rows.map(row) : [];
        if (a.length === b.length && a.every((x, i) => x === b[i])) return;
        const used = new Set();
        a.forEach((x, i) => {
          let j = b[i] === x && !used.has(i) ? i : b.findIndex((y, k) => y === x && !used.has(k));
          // the words of the row were edited: it is still the same row
          if (j < 0 && !shifted && a.length === b.length && !a.includes(b[i])) j = i;
          if (j >= 0) used.add(j);
          M[d.date + '|' + i] = j < 0 ? null : d.date + '|' + j;
          if (j !== i) any = true;
        });
      });
      if (!any) return;
      [...BYROW.map(k => `tc.${k}.${id}`), ...(id === A.curId ? EVERY : [])].forEach(k => {
        const v = A.S.get(k, null);
        if (!v || typeof v !== 'object') return;
        let ch = false;
        const out = {};
        Object.entries(v).forEach(([a, b]) => {
          const m = /^(\d{4}-\d\d-\d\d\|\d+)(.*)$/.exec(a);
          if (!m || !(m[1] in M)) return (out[a] = b);
          if (M[m[1]] !== m[1]) ch = true;
          if (M[m[1]]) out[M[m[1]] + m[2]] = b;
        });
        if (ch) A.S.set(k, out);
      });
    }

    window.TCChange = {road, sig, plan, apply, undo, canUndo, rekey, dates, onDays, stops: d => stopsOf(d), towns: T => towns(T || A.T), fits, latin, which, other, chosen, stopOf, current: () => A.S.get('tc.chg.' + A.curId, null)};
    return {
      init(api) {
        A = api;
      },
      removed(id) {
        ['chg', 'chgundo', 'chgadd', 'lines'].forEach(k => A.S.del(`tc.${k}.${id}`));
      },
      _test: {towns, fits, latin, diff, LEAST, wall, isLink, sig, gap, rekey, stopsOf, nameOf}
    };
  })()
);

/* Trip Companion — from a few words to a plan (window.TCWish). «ηλιοβασίλεμα, καλό φαγητό, όχι μουσεία» becomes places and
   interests that the step-by-step trip (f-wizard.js) can use; a whole trip in one sentence becomes a filled-in draft of it.
   The AI only proposes names and marks interests (TCAI.quick: the traveller's own key, or a free service without one). Every name
   is looked for near its city on Wikipedia and one that is not there is dropped, so nothing invented enters a trip; what the
   traveller reads is written by the app. Without AI or internet the same words are read by simple rules. */
window.TCWish = (() => {
  const fold = s =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  // words of the five languages of the app, without accents
  const WORDS = {
    art: /μουσει|τεχν|πινακοθ|museum|gallery|\bart\b|museo|\barte\b|galeri|kunst|galleri/,
    history:
      /ιστορ|αρχιτεκτ|καστρ|παλατ|εκκλησ|ναο[ςυι]|αρχαι|μνημει|history|histori|architect|castle|palace|church|ruins|castillo|palacio|iglesia|arquitect|geschicht|schloss|burg\b|kirche|castello|palazzo|chies/,
    nature:
      /φυσ[ηι]|\bθεα|παρκο|παρκα|κηπ|βουν|παραλ|θαλασσ|λιμν|πεζοπορ|ηλιοβασ|nature|park|garden|view|sunset|beach|\bsea\b|lake|hik|naturaleza|jardin|playa|vista|atardecer|natur|garten|strand|aussicht|spiaggia|giardin|tramonto/,
    food: /φαγητ|φαω|φαμε|καφε|εστιατορ|ταβερν|αγορ[αε]|γλυκ|μπυρ|κρασ|food|\beat|coffee|cafe|restaurant|market|beer|wine|comida|comer|mercado|cerveza|vino|essen|markt|\bbier|wein|\bcibo|mangi|mercat|birra/,
    night:
      /νυχτεριν|μπαρ|κλαμπ|παρτι|ποτ[οα]\b|nightlife|\bbars?\b|\bclub|party|noche|fiesta|nachtleben|vita notturna|locali/,
    photo: /φωτογραφ|instagram|photo|\bfoto/,
    sport:
      /γηπεδ|ποδοσφ|μπασκετ|αθλητ|γυμν|stadium|football|soccer|sport|estadio|futbol|stadion|fussball|fußball|stadio|calcio/
  };
  const NOT = /(^|\s)(οχι|χωρις|δεν|μη|no|not|without|sin|kein\w*|ohne|nicht|non|senza)\s/;
  // interests in a text, by rules: {likes, pace, free, walk}
  function read(text) {
    const P = {likes: {}};
    fold(text)
      .split(/[\n,.;·]|\sαλλα\s|\sbut\s/)
      .forEach(part => {
        const no = NOT.test(part);
        for (const k in WORDS) if (WORDS[k].test(part)) P.likes[k] = no ? 0 : 2;
      });
    const f = fold(text);
    if (/χαλαρ|ησυχ|ξεκουρ|relax|calm|slow|quiet|tranquil|ruhig|entspann/.test(f)) P.pace = 'calm';
    else if (/γεματ|ολα οσα|full days|as much as|a tope|vollgepackt/.test(f)) P.pace = 'full';
    if (/δωρεαν|τζαμπα|φτην|for free|cheap|gratis|barat|billig|kostenlos|economic/.test(f)) P.free = true;
    return P;
  }
  const obj = s => {
    try {
      const j = JSON.parse(
        String(s)
          .replace(/^[^{]*/, '')
          .replace(/[^}]*$/, '')
      );
      return j && typeof j === 'object' ? j : null;
    } catch (e) {
      return null;
    }
  };
  const cleanLikes = L =>
    Object.fromEntries(
      Object.keys(WORDS)
        .filter(k => [0, 1, 2].includes(L?.[k]))
        .map(k => [k, L[k]])
    );
  // i18n-off
  const ASK = (C, wish) => `A traveller plans these cities and wrote, in their own words, what they have in mind.
Cities: ${C.map((c, i) => `${i}. ${c.name}${c.land ? ` (${c.land})` : ''}, ${c.n || 1} night(s)`).join('; ')}
${wish ? `For the whole trip: "${wish}"\n` : ''}${C.filter(c => c.text)
    .map(c => `For ${c.name}: "${c.text.replace(/\n/g, '; ')}"`)
    .join('\n')}
Work out what they really want, even from five words, and turn it into real places to visit that fit it. If they name a place, put it first with "asked": true.
Rules: only real, existing places inside or right next to that city, each with its title on English Wikipedia; no restaurants you are not sure of, no whole cities or districts of another city; nothing they said they do not want. 4 to 6 places per city.
"likes": 2 = a lot, 1 = a little, 0 = they said no; leave out what the words do not tell.
"keep": copy word for word any concrete appointment or plan with a person or an hour; otherwise [].
Answer ONLY with JSON: {"likes":{"art":0,"history":0,"nature":0,"food":0,"night":0,"photo":0,"sport":0},"pace":"calm|normal|full or empty","free":true or false,"cities":[{"i":0,"places":[{"n":"title on English Wikipedia","asked":false}],"keep":[]}]}`;
  const TRIP = (
    text,
    today,
    L = lands(text)
  ) => `Today is ${today}. A traveller wrote this about a trip: """${text}"""${L.length ? `\nThe text names ${L.map(c => `${NAME_EN(c)} (${c})`).join(', ')}: the cities must be there.` : ''}
Turn it into a draft with real cities in a sensible order.
- "places": first copy every place the text names, in English. The cities must be in these places and nowhere else.
- "country" of a city: its two-letter code.
- "cities" must never be empty when the text names any place. A country, region or island: choose its best cities for what they like, 2 or 3 nights each. A city: use it. "nights" must add up to the length they gave (a week = 7, a weekend = 2); no length given: 2 or 3 nights per city. A day trip (out and back the same day): "nights" 0 and "return" true.
- "start": the date they gave. Only a month: the 10th of it. No date at all: "".
- "home": the town they leave from or live in, when the text says it ("from X", "from X to Y", "I live in X"), otherwise "". Then it is not one of the "cities".
- "budget": only if the text says so, otherwise "".
- "stay": where they want to sleep, if they say it: "hostel", "room" (guest house, apartment, Airbnb) or "hotel"; otherwise "".
- "wish": what they want to see, do or eat, in their own words and language.
Example: "4 days in Bavaria in June 2027, beer and lakes" → {"places":["Bavaria"],"title":"","start":"2027-06-10","home":"","return":false,"cities":[{"name":"Munich","country":"DE","nights":2},{"name":"Füssen","country":"DE","nights":2}],"budget":"","currency":"","mode":"train","stay":"","wish":"beer and lakes"}
Example: "day trip from Lyon to Annecy on 5 June 2027" → {"places":["Lyon","Annecy"],"title":"","start":"2027-06-05","home":"Lyon","return":true,"cities":[{"name":"Annecy","country":"FR","nights":0}],"budget":"","currency":"","mode":"","stay":"","wish":""}
Answer ONLY with JSON in exactly this form.`;
  // i18n-on
  // countries that a text names, in any of the five languages: ['IT', …]. The AI's answer is checked against them
  const NAME_EN = c => new Intl.DisplayNames(['en'], {type: 'region'}).of(c);
  const flat = x =>
    String(x)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ς/g, 'σ');
  // i18n-off
  const ALSO = {
    NL: 'ολλανδια holland holanda olanda',
    GB: 'αγγλια σκωτια ουαλια βρετανια england scotland wales britain inglaterra escocia schottland inghilterra scozia',
    US: 'ηπα αμερικη usa america amerika',
    CZ: 'τσεχια czechia chequia tschechien cechia',
    BA: 'βοσνια bosnia bosnien',
    TR: 'τουρκια turkey'
  };
  // i18n-on
  let known = null;
  function lands(text) {
    if (!known) {
      known = [];
      for (const l of ['el', 'en', 'es', 'de', 'it']) {
        const D = new Intl.DisplayNames([l], {type: 'region', fallback: 'none'});
        for (let a = 65; a < 91; a++)
          for (let b = 65; b < 91; b++) {
            const c = String.fromCharCode(a, b),
              // (not the old codes, like DD for Germany)
              n =
                /^(EU|EZ|UN|QO|X.|ZZ)$/.test(c) || Intl.getCanonicalLocales('und-' + c)[0] !== 'und-' + c
                  ? ''
                  : D.of(c);
            if (n)
              known.push([
                c,
                flat(n)
                  .split(/[^\p{L}]+/u)
                  .filter(Boolean)
              ]);
          }
      }
      for (const c in ALSO) ALSO[c].split(' ').forEach(n => known.push([c, [n]]));
    }
    const W = flat(text)
        .split(/[^\p{L}]+/u)
        .filter(Boolean),
      // «Ιταλίας», «Ιταλία»: the ending may differ in a long word
      same = (w, n) =>
        w === n || (n.length > 5 && /[α-ω]/.test(n) && w.startsWith(n.slice(0, -1)) && w.length - n.length < 2);
    return [
      ...new Set(
        known.filter(([, N]) => W.some((_, i) => N.every((n, k) => W[i + k] && same(W[i + k], n)))).map(x => x[0])
      )
    ];
  }
  // the first day of the trip, when the words say it («21 September», «September 21», «21/9/2027», «21.9.2027», «3-10 Αυγούστου»),
  // in the five languages, with or without a year (then: the next one). '' = no date with a day in it. Not taken for a date:
  // how long («8 μέρες»), money, hours, the date of the return («until 5 October»)
  // i18n-off
  const MONTH = [
    'ιανουαρ\\p{L}*|γεναρ\\p{L}*|ιαν|january|jan|enero|ene|januar|janner|gennaio|gen',
    'φεβρουαρ\\p{L}*|φλεβαρ\\p{L}*|φεβ|february|feb|febrero|februar|febbraio',
    'μαρτι\\p{L}*|μαρτη|μαρ|march|mar|marzo|marz',
    'απριλι\\p{L}*|απριλη|απρ|april|apr|abril|abr|aprile',
    'μαιου|μαιοσ|μαιο|μαη|μαι|may|mayo|mai|maggio|mag',
    'ιουνι\\p{L}*|ιουνη|ιουν|june|jun|junio|juni|giugno|giu',
    'ιουλι\\p{L}*|ιουλη|ιουλ|july|jul|julio|juli|luglio|lug',
    'αυγουστ\\p{L}*|αυγ|august|aug|agosto|ago',
    'σεπτεμβρ\\p{L}*|σεπτ|σεπ|september|sept|sep|septiembre|setiembre|settembre|set',
    'οκτωβρ\\p{L}*|οκτ|october|oct|octubre|oktober|okt|ottobre|ott',
    'νοεμβρ\\p{L}*|νοε|november|nov|noviembre|novembre',
    'δεκεμβρ\\p{L}*|δεκ|december|dec|diciembre|dic|dezember|dez|dicembre'
  ];
  const FROM =
      /(?:^|[^\p{L}])(?:απο(?: τισ| την)?|στισ|την|from|starting|leaving|on|desde(?: el)?|del|a partir del|el|ab(?: dem)?|vom|am|dal(?:l')?|il|l')\s*$/u,
    UNTIL =
      /(?:^|[^\p{L}])(?:εωσ|ωσ|μεχρι|επιστροφ\p{L}*|γυριζ\p{L}*|until|till|by|to|back|return\p{L}*|hasta|vuelta|bis|zuruck|ruckkehr|fino|ritorno|entro|al|zum)(?:\s+(?:τισ|την|στισ|on|by|the|el|al|all'|dem|zum|am|il))*\s*$/u,
    // after a number it is a count, an amount or an hour
    COUNT =
      /^\s*(?:€|%|\$|£|ευρ|eur|usd|:|η?μερ|νυχτ|βραδ|εβδομ|βδομ|ωρ|ατομ|ενηλ|χλμ|day|night|week|hour|people|person|adult|kid|km|di[ao]s?\b|noche|semana|hora|adult|tag|nacht|nachte|woche|stund|uhr|giorn|nott|settiman|or[ae]\b|am\b|pm\b|h\b|π\.?μ|μ\.?μ)/u,
    ORD = '(?:\\s?(?:st|nd|rd|th|η|ησ|ª|°|º)(?![\\p{L}])|\\.)?';
  // i18n-on
  function dates(text, today) {
    const f = flat(text).replace(/[’‘`]/g, "'"),
      Y0 = +today.slice(0, 4),
      years = [...new Set(f.match(/(?<!\d)20\d\d(?!\d)/g) || [])],
      out = [];
    const put = (i, len, d, m, y) => {
      const before = f.slice(Math.max(0, i - 28), i);
      y = y ? +y : years.length === 1 && +years[0] >= Y0 ? +years[0] : 0;
      if (y && y < 100) y += 2000;
      if (!(m >= 1 && m <= 12 && d >= 1) || UNTIL.test(before)) return;
      const iso = Y => `${Y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        real = Y => d <= new Date(Date.UTC(Y, m, 0)).getUTCDate();
      if (y && !real(y)) return;
      // no year, or one that has passed: the next time this day comes
      let Y = y || Y0;
      while (Y < Y0 + 9 && (!real(Y) || iso(Y) < today)) Y++;
      if (out.some(o => i < o.end && i + len > o.i)) return;
      out.push({i, end: i + len, iso: iso(Y), from: FROM.test(before), old: !!y && y !== Y});
    };
    const all = (re, g) => {
      for (const x of f.matchAll(new RegExp(re, 'gu'))) g(x);
    };
    const YEAR = '(?:[\\s,]*(?:του |de |del |of )?\\s*(20\\d\\d)(?!\\d))?',
      W0 = '(?<![\\p{L}\\d.,:/€$£-])';
    all('(?<!\\d)(20\\d\\d)-(\\d\\d)-(\\d\\d)(?!\\d)', x => put(x.index, x[0].length, +x[3], +x[2], x[1]));
    // 21/9/2027, 21.9.2027, 21-9-2027 (9/21/2027 can only be the 21st)
    all(W0 + '(\\d{1,2})([/.-])(\\d{1,2})\\2(20\\d\\d|\\d\\d)(?![\\d/]|[.,]\\d)', x => {
      const sw = +x[3] > 12 && +x[1] <= 12;
      put(x.index, x[0].length, +x[sw ? 3 : 1], +x[sw ? 1 : 3], x[4]);
    });
    MONTH.forEach((M, k) => {
      // «21 September», «3-10 Αυγούστου», «del 3 al 8 de agosto»: the first day counts
      all(
        W0 +
          `(\\d{1,2})${ORD}(?:\\s*(?:-|–|εωσ|ωσ|μεχρι|με|to|until|al|a|bis(?: zum)?|und|and|και|y|e)\\s*(?:the |τισ )?\\d{1,2}${ORD})?\\s*(?:του |of |de )?(?:${M})(?![\\p{L}])\\.?${YEAR}`,
        x => put(x.index, x[0].length, +x[1], k + 1, x[2])
      );
      // «September 21», not «September 2027», «September 5 days», «we may 3 people»
      all(
        `(?<![\\p{L}\\d])(?:${M})(?![\\p{L}])\\.?\\s+(?:the )?(\\d{1,2})(?![\\d:/]|[.,]\\d)${ORD}(?![\\p{L}])${YEAR}`,
        x => {
          if (!COUNT.test(f.slice(x.index + x[0].length))) put(x.index, x[0].length, +x[1], k + 1, x[2]);
        }
      );
    });
    // without a year: «21/9»; «24/7» and «21.9.» only after «from», «on»…
    all(W0 + '(\\d{1,2})([/.])(\\d{1,2})(\\.?)(?![\\d/€%]|[.,:]\\d)', x => {
      const say = FROM.test(f.slice(Math.max(0, x.index - 28), x.index));
      if (
        COUNT.test(f.slice(x.index + x[0].length)) ||
        (!say && (x[2] === '.' || x[0] === '24/7' || +x[3] < 2 || +x[1] < 3))
      )
        return;
      put(x.index, x[0].length, +x[1], +x[3]);
    });
    return out.sort((a, b) => a.i - b.i);
  }
  // what the words say wins; ai = the date of the AI, which chooses only between dates that are really there
  function date(text, today = TCClock.date().toISOString().slice(0, 10), ai = '') {
    const L = dates(text, today),
      now = L.filter(x => !x.old),
      C = now.length ? now : L;
    const said = C.find(x => x.from),
      same = C.find(x => x.iso === ai);
    // (in long notes there are dates of bookings too: there the AI's choice between them counts first)
    return ((String(text).length > 300 ? same || said : said || same) || C[0])?.iso || '';
  }
  // a day trip: out and back the same day, nowhere to sleep. Not «a week in Rome with a day trip to Pisa»
  // i18n-off
  const DAY1 =
      /μονοημερ|αυθημερ|ιδι[οα] (?:το )?(?:βραδυ|απογευμα|μερα)|day[ -]?trip|(?:one|single|1)[ -]day\b|same (?:day|evening|night)|excursion de un dia|(?:mismo|en el) dia|tagesausfl|tagestour|tagestrip|eintagig|(?:am selben|am gleichen) (?:tag|abend)|gita (?:di un giorno|giornaliera|in giornata)|(?:stesso giorno|in giornata)|(?:για|for|por|fur|per) (?:1|μι?α|one|a|un|einen|ein) (?:μερα|day|dia|tag|giorno)(?!\p{L})/u,
    LONGER = new RegExp(
      `(?<!\\p{L})(?:μερεσ|ημερεσ|νυχτ(?:α|εσ)|βραδια|days|nights?|dias|noches?|tagen?|nachte?|giorni|notti|notte|ε?βδομαδ\\p{L}*|weeks?|weekend|semanas?|wochen?|wochenende|settiman[ae]|σαββατοκυριακ\\p{L}*|μηνα|month|monat)(?!\\p{L})|\\d{1,2}\\s*(?:-|–|εωσ|ωσ|μεχρι|to|until|al|bis)\\s*\\d{1,2}\\.?\\s*(?:του |of |de )?(?:/|(?:${MONTH.join('|')})(?!\\p{L}))`,
      'u'
    );
  // i18n-on
  function oneDay(text) {
    const f = flat(text).replace(/same night/g, 'same day');
    return (
      DAY1.test(f) &&
      !LONGER.test(f) &&
      new Set(dates(text, TCClock.date().toISOString().slice(0, 10)).map(x => x.iso)).size < 2
    );
  }
  const FREE = {json: true};
  // what C (cities with their texts) and wish mean: {by, prefs, cities: {name: {ideas, keep}}}
  async function understand(C, wish, on = () => {}) {
    const net = navigator.onLine !== false,
      all = [wish, ...C.map(c => c.text)].filter(Boolean).join('\n'),
      prefs = read(all),
      out = {by: 'rules', prefs, cities: {}};
    const busy = C.filter(c => c.text || wish);
    const lines = c =>
      (c.text || '')
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean);
    let done = 0;
    const got = new Map();
    if (net && TCAI.canQuick())
      for (let i = 0; i < busy.length; i += 3) {
        const B = busy.slice(i, i + 3);
        on(0.05 + (0.4 * i) / busy.length, B.map(c => c.name).join(', '));
        const j = obj(
          await TCAI.quick(ASK(B, wish), FREE).catch(e => (window.TCLog?.log('ai', 'wish: ' + (e.message || e)), ''))
        );
        if (!j || !Array.isArray(j.cities)) continue;
        out.by = 'ai';
        // plain words weigh more than a guess: its interests count only where the words named none
        if (!Object.keys(read(all).likes).length) Object.assign(prefs.likes, cleanLikes(j.likes));
        if (!prefs.pace && ['calm', 'normal', 'full'].includes(j.pace)) prefs.pace = j.pace;
        if (j.free === true) prefs.free = true;
        j.cities.forEach(x => {
          const c = B[+x?.i];
          if (c) got.set(c, x);
        });
      }
    for (const c of busy) {
      on(0.45 + (0.5 * done++) / busy.length, c.name);
      const x = got.get(c),
        ideas = [],
        keep = [];
      const add = s => {
        if (s && !ideas.some(o => o.title === s.title || o.name === s.name || TCFill.km(o, s) < 0.03))
          ideas.push({...s, on: true});
      };
      // the traveller's own lines first: a place is a place, whatever the AI thought of it
      for (const l of lines(c)) {
        const known = Object.values(WORDS).some(r => r.test(fold(l))),
          s = net && l.split(/\s+/).length < 7 ? await TCFill.find(l, c, true).catch(() => null) : null;
        if (s) add({...s, asked: true});
        else if ((x?.keep || []).some(k => fold(k) === fold(l)) || /\d{1,2}[:.]\d{2}/.test(l)) keep.push(l);
        else if (!x && !known) keep.push(l); // nobody understood it: it stays as it was written
      }
      if (x)
        for (const p of (Array.isArray(x.places) ? x.places : []).slice(0, 7)) {
          const n = String(p?.n || p || '').trim();
          if (n && n.length < 80) add(await TCFill.find(n, c).catch(() => null));
        }
      out.cities[c.name] = {ideas: ideas.slice(0, 3 + 3 * Math.max(1, c.n || 1)), keep};
    }
    return out;
  }
  // a whole trip in one text → a draft for the step-by-step trip, or null
  async function trip(text) {
    const want = lands(text),
      // a country was named and no city is there: the answer is about something else
      off = j => {
        const have = (Array.isArray(j?.cities) ? j.cities : []).map(c => String(c?.country || '').toUpperCase());
        return want.filter(c => !have.includes(c));
      },
      ask = TRIP(String(text).slice(0, 5000), TCClock.date().toISOString().slice(0, 10), want);
    let j = obj(await TCAI.quick(ask, FREE));
    if (off(j).length) {
      window.TCLog?.log('ai', 'trip: not in ' + off(j).join());
      j = obj(
        await TCAI.quick(ask + `\nYour last answer had no city in ${off(j).map(NAME_EN).join(', ')}. Correct it.`, FREE)
      );
      if (off(j).length) return null; // better nothing than another country
    }
    const one = oneDay(text);
    const C = (Array.isArray(j?.cities) ? j.cities : [])
      .map(c => ({
        name: String(c?.name || '')
          .replace(/[<>]/g, '')
          .trim()
          .slice(0, 60),
        n: one ? 0 : Math.max(0, Math.min(60, Math.round(+c?.nights) || 0)),
        cc: /^[A-Z]{2}$/i.test(c?.country) ? c.country.toUpperCase() : '', // Amalfi is in Colombia too
        named: true // (the AI's spelling: replaced by the name in the traveller's language)
      }))
      .filter(c => c.name)
      .slice(0, 40);
    if (!C.length) return null;
    const today = TCClock.date().toISOString().slice(0, 10);
    let start = /^20\d\d-\d\d-\d\d$/.test(j.start) && !isNaN(new Date(j.start)) ? j.start : '';
    // «in October» said in December is next year's; a date in this month that has passed was only a guess
    if (start && start < today)
      start =
        start.slice(0, 7) === today.slice(0, 7)
          ? ''
          : +today.slice(0, 4) + (start.slice(5) < today.slice(5) ? 1 : 0) + start.slice(4);
    start = date(text, today, start) || start;
    const s = v =>
      String(v ?? '')
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, 200);
    const home = s(j.home).slice(0, 60),
      // the town they leave from is not a stop of a day trip as well
      out = one ? C.filter(c => flat(c.name) !== flat(home)) : C;
    return {
      title: s(j.title).slice(0, 60),
      start,
      home: {name: home},
      back: one || j.return !== false,
      cities: out.length ? out : C,
      budget: +j.budget > 0 ? String(Math.round(+j.budget)) : '',
      cur: /^[A-Z]{3}$/.test(j.currency) ? j.currency : 'EUR',
      mode: ['train', 'bus', 'flight', 'ferry', 'car'].includes(j.mode) ? j.mode : '',
      kind: ['hostel', 'room', 'hotel'].includes(j.stay) ? j.stay : '',
      wish: s(j.wish)
    };
  }
  return {understand, trip, read, date, oneDay, _test: {obj, ASK, TRIP, lands}};
})();

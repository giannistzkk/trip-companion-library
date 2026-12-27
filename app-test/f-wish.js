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
      /φυσ[ηι]|(?<!\p{L})θεα(?!\p{L})|παρκο|παρκα|κηπ|βουν|παραλ|θαλασσ|λιμν|πεζοπορ|ηλιοβασ|nature|park|garden|view|sunset|beach|\bsea\b|lake|hik|naturaleza|jardin|playa|vista|atardecer|natur|garten|strand|aussicht|spiaggia|giardin|tramonto/u,
    food: /φαγητ|φαω|φαμε|καφε|εστιατορ|ταβερν|αγορ[αε]|γλυκ|μπυρ|κρασ|food|\beat|coffee|cafe|restaurant|market|beer|wine|comida|comer|mercado|cerveza|vino|essen|markt|\bbier|wein|\bcibo|mangi|mercat|birra/,
    night:
      /νυχτεριν|μπαρ|κλαμπ|παρτι|ποτ[οα](?!\p{L})|nightlife|\bbars?\b|\bclub|party|noche|fiesta|nachtleben|vita notturna|locali/u,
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
- "cities" must never be empty when the text names any place. A country, region or island: choose its best cities for what they like, 2 or 3 nights each. A city: use it. "nights" must add up to the length they gave (a week = 6, a weekend = 2, "5 days" = 4 nights); no length given: 2 or 3 nights per city. A day trip (out and back the same day): "nights" 0 and "return" true.
- "start": the date they gave. Only a month: the 10th of it. No date at all: "".
- "home": the town they leave from or live in, when the text says it ("from X", "from X to Y", "I live in X"), otherwise "". Then it is not one of the "cities": no nights there. A town where they only change planes or trains is not a city either.
- "budget": only if the text says so, otherwise "".
- "stay": where they want to sleep, if they say it: "hostel", "room" (guest house, apartment, Airbnb) or "hotel"; otherwise "".
- "wish": what they want to see, do or eat, in their own words and language.
Example: "5 days in Bavaria in June 2027, beer and lakes" → {"places":["Bavaria"],"title":"","start":"2027-06-10","home":"","return":false,"cities":[{"name":"Munich","country":"DE","nights":2},{"name":"Füssen","country":"DE","nights":2}],"budget":"","currency":"","mode":"train","stay":"","wish":"beer and lakes"}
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
  function date(text, today = TCClock.day(TCClock.date()), ai = '') {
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
  // «5 days», «5-day», «πενθήμερο», «4 nights», «one week» …: [number, unit]
  const NUM = {
    'δυο|δι|two|dos|zwei|due': 2,
    'τρεισ|τρια|τρι|three|tres|drei|tre': 3,
    'τεσσερισ|τεσσερα|τετρα|four|cuatro|vier|quattro': 4,
    'πεντε|πεντα|πενθ|five|cinco|funf|cinque': 5,
    'εξι|εξα|six|seis|sechs|sei': 6,
    'επτα|εφτα|seven|siete|sieben|sette': 7,
    'οκτω|οχτω|οκτα|eight|ocho|acht|otto': 8,
    'εννεα|εννια|nine|nueve|neun|nove': 9,
    'δεκα|ten|diez|zehn|dieci': 10,
    'δωδεκα|twelve|doce|zwolf|dodici': 12,
    'δεκαπεντε|δεκαπενθ|fifteen|quince|funfzehn|quindici': 15
  };
  const NUMS = Object.keys(NUM).join('|'),
    DAYW = 'μερεσ|ημερεσ|μερων|ημερων|ημερ(?:ο|η|οσ|ου|ησ|ια|ιο)|days?|dias|tagen?|tagig\\p{L}*|tages|giorni',
    HOWMANY = new RegExp(
      `(?<![\\p{L}\\d.,/])(?:(\\d{1,2}|${NUMS})[\\s-]*(?:(${DAYW})|(νυχτ(?:εσ|ων)|βραδια|διανυκτερευσεισ|nights?|noches|nachten?|notti)|(ε?βδομαδεσ|ε?βδομαδων|weeks|semanas|wochen|settimane))|(?:1|μια|a|one|una|eine|einer)[\\s-]*(ε?βδομαδα|week|semana|woche|settimana))(?!\\p{L})`,
      'gu'
    ),
    // «in 5 days», «a 7-day pass», «7 days a week» are something else
    NOT0 = /(?:^|[^\p{L}])(?:σε|μετα(?: απο)?|πριν(?: απο)?|in|after|before|en|dentro de|nach|vor|tra|fra|dopo|prima di|πασο(?: των| για)?|pass(?: of| for)?)\s*$/u,
    NOT1 = /^\s*(?:(?:interrail|eurail|travel)\s*)?(?:pass|πασο)|^\s*(?:a|per|την?|pro|a la|alla)\s+(?:ε?βδομαδα|week|woche|semana|settimana)/u;
  const DAY1 =
      /μονοημερ|αυθημερ|ιδι[οα] (?:το )?(?:βραδυ|απογευμα|μερα)|(?<!multi[ -]?)day[ -]?trip|(?:one|single|1)[ -]day\b|same (?:day|evening|night)|excursion de un dia|(?:mismo|en el) dia|tagesausfl|tagestour|tagestrip|eintagig|(?:am selben|am gleichen) (?:tag|abend)|gita (?:di un giorno|giornaliera|in giornata)|(?:stesso giorno|in giornata)|(?:για|for|por|fur|per) (?:1|μι?α|one|a|un|einen|ein) (?:μερα|day|dia|tag|giorno)(?!\p{L})/u,
    LONGER = new RegExp(
      `(?<!\\p{L})(?:μερεσ|ημερεσ|νυχτ(?:α|εσ)|βραδια|days|nights?|dias|noches?|tagen?|nachte?|giorni|notti|notte|ε?βδομαδ\\p{L}*|weeks?|weekend|semanas?|wochen?|wochenende|settiman[ae]|σαββατοκυριακ\\p{L}*|μηνα|month|monat)(?!\\p{L})|\\d{1,2}\\s*(?:-|–|εωσ|ωσ|μεχρι|to|until|al|bis)\\s*\\d{1,2}\\.?\\s*(?:του |of |de )?(?:/|(?:${MONTH.join('|')})(?!\\p{L}))`,
      'u'
    );
  // i18n-on
  function oneDay(text) {
    const f = flat(text).replace(/same night/g, 'same day');
    return (
      DAY1.test(f) &&
      !days(text) &&
      !LONGER.test(f) &&
      new Set(dates(text, TCClock.day(TCClock.date())).map(x => x.iso)).size < 2
    );
  }
  // how many days the words ask for; 0: they do not say, or they say the dates
  const days = text => total(text).n;
  // every number of days, nights or weeks: {d: [5], n: [], w: []}
  function counts(text) {
    const f = flat(text),
      out = {d: [], n: [], w: []};
    if (new Set(dates(text, TCClock.day(TCClock.date())).map(x => x.iso)).size > 1) return out;
    for (const m of f.matchAll(HOWMANY)) {
      if (NOT0.test(f.slice(Math.max(0, m.index - 20), m.index)) || NOT1.test(f.slice(m.index + m[0].length))) continue;
      const k = m[5] ? 1 : +m[1] || NUM[Object.keys(NUM).find(x => x.split('|').includes(m[1]))] || 0;
      if (k && k < 61) out[m[2] ? 'd' : m[3] ? 'n' : 'w'].push(k);
    }
    return out;
  }
  // {n: the days of the whole trip, exact: false when the same number is there twice (one for each city, or said again)}
  function total(text) {
    const {d, n, w} = counts(text),
      sum = L => L.reduce((a, b) => a + b, 0),
      twice = L => new Set(L).size < L.length;
    // «10 days: 4 in Rome, 3 in Florence»: the big one is the whole; «3 days Vienna and 2 days Prague»: together
    const all = L => (L.length < 2 || twice(L) || Math.max(...L) >= sum(L) - Math.max(...L) ? Math.max(...L) : sum(L));
    let r = {n: 0, exact: true};
    if (w.length) r = {n: 7 * Math.max(...w), exact: true};
    else if (d.length) r = {n: d.length > 1 && !twice(d) && d.length < 3 && !/[:(]/.test(text) ? sum(d) : all(d), exact: !twice(d)};
    else if (n.length) r = {n: sum(n) + 1, exact: true};
    return r.n > 1 && r.n <= 60 ? r : {n: 0, exact: false};
  }
  // the town they leave from, as the words have it («από Ηράκλειο», «from Athens»): '' = not said.
  // Two mentions («2 μέρες Αθήνα … φεύγω από Αθήνα») may mean that they stay there too: {name, again}
  const LEFT =
    /(?<!\p{L})(?:απο|from|desde|von|ab|da|dall['’])\s*(?:(?:την?|το|τον|τα|τισ|τουσ|the|la|el|los|il|der|dem|city of)\s+)?(\p{L}[\p{L}'’-]{2,})/gu;
  const NOTOWN = new RegExp(
    `^(?:${MONTH.join('|')}|${NUMS}|δευτερα|τριτη|τεταρτη|πεμπτη|παρασκευη|σαββατο|κυριακη|σημερα|αυριο|εκει|εδω|σπιτι\\p{L}*|home|there|here|casa|hause|today|tomorrow|εναν?|μια|ολα|ολεσ|που|τρενο|αεροπλανο|train|plane|airport|αεροδρομιο|day|start|beginning|αρχη|αρχεσ|μεσα|τελη|περιπου|about)$`,
    'u'
  );
  function from(text) {
    const f = flat(text);
    for (const m of f.matchAll(LEFT)) {
      if (NOTOWN.test(m[1]) || lands(m[1]).length) continue;
      const word = m[1].replace(/[-’'].*$/, '');
      return {name: asWritten(text, word), again: staysIn(f, word)};
    }
    return {name: '', again: false};
  }
  // the word as they wrote it, with a capital first letter
  function asWritten(text, word) {
    const x = String(text).normalize('NFC').match(/[\p{L}'’-]+/gu)?.find(q => flat(q) === word || flat(q).startsWith(word)) || word;
    return x[0].toLocaleUpperCase() + x.slice(1);
  }
  // do they say that they stay in this town? («2 μέρες στην Αθήνα», «Athens 2 nights», «να μείνω στην Αθήνα») — not where they only leave from or come back to
  function staysIn(f, word) {
    const stem = word.slice(0, Math.max(4, word.length - 2)),
      N = `(?:\\d{1,2}|1|μια|${NUMS})[\\s-]*(?:${DAYW}|νυχτ(?:α|εσ|ων)|βραδια?|nights?|noches?|nachte?n?|nott[ei])`,
      IN = '(?:\\s+(?:στη?ν?|στο|στα|in|at|en|a|ad|im)(?:\\s+(?:την?|the))?)?\\s+',
      no = '(?:απο|from|desde|von|ab|da|πισω|back|επιστροφη|γυρ\\p{L}*|return|zuruck|vuelta|ritorno)\\s+(?:(?:to|στη?ν?|στο|την?|nach|a|the)\\s+)*$';
    if (new RegExp(`(?<!\\p{L})${N}${IN}${stem}|(?:μειν|διανυκτ|κοιμ|stay|sleep|quedar|bleib|ubernacht|rest(?:are|o))\\p{L}*[^.,;\\n]{0,20}(?<!\\p{L})${stem}`, 'u').test(f)) return true;
    for (const m of f.matchAll(new RegExp(`(?<!\\p{L})${stem}\\p{L}*\\s*[:(]?\\s*${N}`, 'gu'))) if (!new RegExp(no, 'u').test(f.slice(0, m.index))) return true;
    return false;
  }
  const like = (a, b) => {
    a = flat(a).trim();
    b = flat(b).trim();
    const n = Math.min(a.length, b.length);
    return n > 2 && a.slice(0, Math.max(3, n - 2)) === b.slice(0, Math.max(3, n - 2));
  };
  // the nights that the words allow: the town they leave from is not a stop, «5 days» are five days with the journeys
  function fit(D, text) {
    const H = D.home || {},
      F = from(text),
      at = c => like(c.name, H.name) || like(c.name, F.name) || (c.lat != null && H.lat != null && TCTimes.km(c, H) < 25);
    if ((H.name || F.name) && !F.again) {
      const rest = D.cities.filter(c => !at(c));
      if (rest.length && rest.length < D.cities.length) {
        if (!H.name) D.home = {...D.cities.find(at)};
        D.cities = rest;
      }
    }
    const {n, exact} = total(text),
      C = D.cities;
    if (oneDay(text) || !n || !C.length) return D;
    const sum = () => C.reduce((a, c) => a + c.n, 0);
    for (let i = 0; sum() < n - 1; i++) C[i % C.length].n++;
    // the longest stay gives a night first (of equal ones the last); a town with none is a stop on the way
    while (exact && sum() > n - 1) {
      const c = C.reduce((a, b) => (b.n >= a.n ? b : a));
      c.n--;
    }
    return D;
  }
  // the same draft without AI: the town they leave from, the days, the date, the means and the towns that the map knows by that name
  const GO = /(?:[,:→>–]|(?<!\p{L})(?:στη?ν?|στο|στον|στα|στισ|στουσ|για|προσ|μεσω|to|in|into|through|via|visit(?:ing)?|nach|durch|a|en|por|per|και|and|und|y|e|μερεσ|ημερεσ|ημερο|μονοημερη|days?|trip|εκδρομη|ταξιδι|dias|tage|giorni|nights?|νυχτεσ))\s*$/u,
    COMMON =
      /^(?:απο|from|desde|von|στην?|στο|στον|στα|στισ|προσ|μεσω|into|through|via|visit\p{L}*|nach|durch|μονοημερ\p{L}*|τριημερ\p{L}*|διημερ\p{L}*|εκδρομ\p{L}*|weekend|tour|days?|το|τα|την?|τον|τισ|τουσ|των|the|and|και|with|με|για|for|one|two|person|people|ατομ\p{L}*|πολη|πολεισ|city|cities|town|towns|trip|ταξιδι\p{L}*|day|days|week|weeks|month|night|nights|μερα|μερεσ|ημερ\p{L}*|νυχτ\p{L}*|ε?βδομαδ\p{L}*|train|trains|τρεν\p{L}*|bus|λεωφορει\p{L}*|plane|flight|flights|fly|αεροπλαν\p{L}*|πτησ\p{L}*|ferry|boat|πλοι\p{L}*|car|αυτοκινητ\p{L}*|budget|euros?|ευρω|hostel|hotel|ξενοδοχει\p{L}*|airbnb|interrail|eurail|europe|ευρωπη|island\p{L}*|νησι\p{L}*|ελληνικ\p{L}*|greek|θελω|want|παω|παμε|φευγ\p{L}*|leav\p{L}*|going|εκει|εδω|μαζι|φιλ\p{L}*|family|οικογενει\p{L}*|then|μετα|back|πισω|επιστροφη|day|same|κλπ|etc)$/u;
  const ONEWAY = /χωρισ επιστροφη|(?:μονο|απλη) (?:μεταβαση|πηγαιμο)|δεν (?:γυρ|επιστρεφ)|one[- ]way|no return|not (?:coming|going) back|solo ida|nur hin(?:fahrt|flug)|solo andata|sola andata/;
  // how they travel and what they can spend, when the words say it ('' = they do not; two means, like «flights and trains»: the AI or the traveller says)
  const MEANS = [/αεροπλαν|πτησ|flight|\bfly|plane|avion|vuelo|\bvol(?:ar|are|o|i)\b|\bflug|\bflieg|aereo/, /πλοιο|καραβ|ferry|boat|barco|fahre|schiff|traghetto|nave/, /λεωφορ|\bbus|coach|autobus/, /αυτοκινητ|\bcars?\b|coche|\bauto\b|macchina/],
    TRAIN = /τρεν[οαω]|\btrains?\b|interrail|eurail|\btren(?:es|i|o)?\b|\bzuge?n?\b|\bbahn\b/;
  // «without flying», «όχι με τρένο», «kein Flug»: what comes after a «no» is not how they travel, it is what they do not want.
  // From the «no»: up to four small words, the means, and those joined to it («no bus or car»). «Not only by train» is no «no»
  const NAME = {flight: MEANS[0], ferry: MEANS[1], bus: MEANS[2], car: MEANS[3], train: TRAIN},
    ANY = Object.values(NAME).map(r => r.source.replace(/\\b/g, '')).join('|'),
    NO = `(?<!\\p{L})(?:χωρισ|οχι|δεν|δε|μην?|ουτε|εκτοσ|αντι|αποφ\\p{L}*|φοβαμαι|μισω|without|no|not|never|dont|don['’]?t|avoid\\p{L}*|except|instead|hate|afraid|scared|sin|nunca|evit\\p{L}*|excepto|miedo|odio|ohne|kein\\p{L}*|nicht|nie|statt|ausser|vermeid\\p{L}*|flugangst|senza|non|niente|nessun\\p{L}*|mai|tranne|paura)(?!\\p{L})`,
    BUT = `(?:μονο|only|just|solo|soltanto|solamente|nur|με πειραζει|μασ πειραζει|με νοιαζει|mind|problem|matter|importa|egal|mal(?!\\p{L}))`,
    REFUSED = new RegExp(`${NO}(?!\\s+${BUT})(?:\\s+(?!${BUT})[\\p{L}'’]+){0,4}?\\s+[\\p{L}]*?(?:${ANY})[\\p{L}]*(?:\\s*(?:,(?=\\s*(?:${ANY})[\\p{L}]*(?:,|\\s(?:η|ουτε|or|nor|o|ni|oder|noch|ne|και|and|y|e|und)\\s))|/|\\s(?:η|ουτε|or|nor|o|ni|oder|noch|ne)(?:\\s(?:με|by|in|en|con|mit|dem|der|den|το|τα|the|a|un|una|il|el)){0,2}|\\s(?:και|and|y|e|und))\\s*(?:${ANY})[\\p{L}]*)*`, 'gu'),
    AFTER = new RegExp(`(?:${ANY})[\\p{L}]*(?:\\s+[\\p{L}]+){0,3}\\s+(?:nicht|αποκλειεται)(?!\\p{L})(?!\\s+${BUT})`, 'gu');
  // {mode, avoid}: the means that the words want ('' = they do not say, or two of them) and those that they refuse
  const ways = f => {
    const no = [],
      left = f.replace(REFUSED, m => (no.push(m), ' ')).replace(AFTER, m => (no.push(m), ' ')),
      said = s => Object.keys(NAME).filter(k => NAME[k].test(s)),
      yes = said(left),
      L = yes.filter(k => k !== 'train');
    return {mode: L.length === 1 ? L[0] : !L.length && yes.length ? 'train' : '', avoid: said(no.join(' , ')).filter(k => !yes.includes(k))};
  };
  const money = f => (/(\d[\d.]*)\s*(?:€|ευρω|euros?|eur)(?!\p{L})/u.exec(f)?.[1] || /budget\D{0,4}(\d[\d.]*)/.exec(f)?.[1] || '').replace(/\./g, '');
  async function plain(text) {
    const S = String(text).normalize('NFC'),
      H = from(S),
      seen = [],
      C = [];
    const net = navigator.onLine !== false,
      home = net && H.name ? (await TCServer.find(H.name).catch(() => [])).find(q => like(q.name, H.name)) : null,
      bad = x => COMMON.test(flat(x)) || NOTOWN.test(flat(x)) || Object.values(WORDS).some(r => r.test(fold(x))) || lands(x).length;
    let to = 0;
    for (const m of S.matchAll(/\p{L}[\p{L}'’-]{2,}/gu)) {
      let w = m[0];
      const pre = flat(S.slice(0, m.index)).slice(-14);
      if (m.index < to || bad(w) || !(GO.test(pre) || !pre.trim())) continue;
      const next = /^ (\p{Lu}[\p{L}'’-]{2,})/u.exec(S.slice(m.index + w.length))?.[1];
      if (next && !bad(next)) w += ' ' + next;
      to = m.index + w.length;
      if (H.name && like(w, H.name) && !H.again) continue;
      if (seen.some(q => like(q, w)) || seen.push(w) > 8) continue;
      // (the nearest of the same name; one on another continent is probably not what they mean, so it is left for them to write)
      const far = q => (home ? TCTimes.km(q, home) : 0),
        x = net
          ? (await TCServer.find(w).catch(() => []))
              .filter(q => like(q.name, w) && far(q) < 4000)
              .sort((a, b) => (flat(b.name) === flat(w)) - (flat(a.name) === flat(w)) || far(a) - far(b))[0]
          : null;
      if (x) C.push({name: x.name, n: 2, lat: x.lat, lon: x.lon, land: x.land});
      // a place that the map does not have by this name (an island, a region): as they wrote it, without a point on the map
      else if (!net || /^\p{Lu}/u.test(w)) C.push({asis: net, name: w[0].toLocaleUpperCase() + w.slice(1), n: 2});
    }
    const f = flat(S),
      one = oneDay(S),
      n = total(S).n,
      found = C.length;
    if (!found) C.push({name: '', n: Math.max(1, n - 1)});
    return {
      found,
      draft: fit(
        {
          title: '',
          start: date(S) || '',
          home: home ? {name: home.name, lat: home.lat, lon: home.lon, land: home.land} : H.name ? {name: H.name, guess: true} : {name: ''},
          said: S.slice(0, 5000),
          back: true,
          cities: C.map(c => ({...c, n: one ? 0 : c.n})),
          budget: money(f),
          cur: 'EUR',
          ...ways(f),
          kind: '',
          wish: ''
        },
        S
      )
    };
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
      ask = TRIP(String(text).slice(0, 5000), TCClock.day(TCClock.date()), want);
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
    const today = TCClock.day(TCClock.date());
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
    const F = from(text),
      W = ways(flat(text));
    return fit({
      title: s(j.title).slice(0, 60),
      start,
      home: home ? {name: home} : F.name && !C.some(c => like(c.name, F.name)) ? {name: F.name, guess: true} : {name: ''},
      said: String(text).slice(0, 5000), // (the towns are found on the map first, then «fit» again)
      // (one place to go to: they come back, unless they say that they do not)
      back: one || j.return !== false || (out.length < 2 && !ONEWAY.test(flat(text))),
      cities: out.length ? out : C,
      budget: money(flat(text)) || (+j.budget > 0 ? String(Math.round(+j.budget)) : ''),
      cur: /^[A-Z]{3}$/.test(j.currency) ? j.currency : 'EUR',
      mode: W.mode || (['train', 'bus', 'flight', 'ferry', 'car'].includes(j.mode) && !W.avoid.includes(j.mode) ? j.mode : ''),
      avoid: W.avoid,
      kind: ['hostel', 'room', 'hotel'].includes(j.stay) ? j.stay : '',
      wish: s(j.wish)
    }, text);
  }
  return {understand, trip, read, date, oneDay, days, from, like, fit, total, plain, _test: {ways: t => ways(flat(t)), obj, ASK, TRIP, lands, flat}};
})();

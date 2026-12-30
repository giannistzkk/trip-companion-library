/* Dromolo — a whole trip from a few words, as detailed as one planned by hand. One single question to the AI gave a
   short skeleton, so the work is split (window.TCGen.make):
   1 the plan: dates, cities, places to stay, journeys, budget, what to see each day
   2 real departures for its journeys from the open timetables (f-server.js), so that the AI does not guess train times
   3 the days, two at a time, hour by hour with practical advice, meals, map points
   4 the lists, tips, country notes and SOS
   5 a check: days that came out thin are asked for again, once, saying what was missing
   What is ready is kept: «Try again» goes on from there. Nothing here is a booking: codes, phones and prices that were not in the
   user's own text are removed or marked as a suggestion. */
(() => {
  const tr = window.I18N ? I18N.t : s => s;
  const BATCH = 2,
    PAR = 2;
  let memo = null; // {key, sk, times, days: {date: day}, extra}

  // the work so far is kept on the phone too: the app may be closed before the last day is written
  const KEPT = 'tc.gen';
  const store = () => {
    try {
      memo ? localStorage.setItem(KEPT, JSON.stringify({...memo, at: TCClock.real()})) : localStorage.removeItem(KEPT);
    } catch (e) {} // (no room: only until the app closes)
  };
  function stored() {
    try {
      const m = JSON.parse(localStorage.getItem(KEPT));
      return m?.key && m.sk && TCClock.real() - m.at < 3 * 864e5 ? m : null;
    } catch (e) {
      return null;
    }
  }

  // i18n-off
  const LANGS = {el: 'Greek', en: 'English', es: 'Spanish', de: 'German', it: 'Italian'};
  const SAMPLE = {
    el: {
      date: '2027-05-12',
      title: 'Βιέννη → Σάλτσμπουργκ',
      route: 'Βιέννη → Σάλτσμπουργκ',
      how: 'Railjet ~2ω 25′',
      country: 'Αυστρία',
      wake: '07:00',
      leave: '08:00',
      sleep: '23:00',
      rows: [
        {
          t: '08:00',
          what: 'Check-out και περπάτημα στο <b>Naschmarkt</b>',
          how: 'Από το hostel 15′ με τα πόδια. Υπαίθρια αγορά με πάγκους από τις 06:00 (Κυριακή κλειστή). Πάρε ψωμί και φρούτα για το τρένο, στους πάγκους της άκρης είναι φτηνότερα.',
          mode: 'walk',
          from: {name: 'Wombat’s Naschmarkt', lat: 48.1969, lon: 16.361},
          to: {name: 'Naschmarkt', lat: 48.1985, lon: 16.3634}
        },
        {
          t: '08:50',
          what: 'Μετρό για τον σταθμό',
          how: 'U4 από Kettenbrückengasse ως Karlsplatz, μετά U1 ως <b>Hauptbahnhof</b>, ~15′. Το εισιτήριο (~€2,40) ακυρώνεται στο μπλε μηχάνημα πριν κατέβεις.',
          mode: 'metro',
          move: true,
          from: {name: 'Kettenbrückengasse', lat: 48.1963, lon: 16.3584},
          to: {name: 'Wien Hbf', lat: 48.1852, lon: 16.3766}
        },
        {
          t: '09:30',
          what: '<b>Railjet Wien Hbf → Salzburg Hbf</b>, άφιξη 11:52',
          how: 'Χωρίς υποχρεωτική κράτηση. Το Gleis φαίνεται στον πίνακα. Κάτσε αριστερά: μετά το Linz βλέπεις τις Άλπεις.',
          mode: 'train',
          move: true,
          from: {name: 'Wien Hbf', lat: 48.1852, lon: 16.3766},
          to: {name: 'Salzburg Hbf', lat: 47.813, lon: 13.0458}
        },
        {
          t: '12:10',
          what: 'Αφήνεις το σακίδιο στο hostel',
          how: '10′ με τα πόδια από τον σταθμό. Check-in από τις 14:00, αλλά κρατούν αποσκευές δωρεάν: ρώτα στη ρεσεψιόν.',
          mode: 'walk',
          from: {name: 'Salzburg Hbf', lat: 47.813, lon: 13.0458},
          to: {name: 'YOHO Salzburg', lat: 47.8093, lon: 13.0489}
        },
        {
          t: '12:45–13:30',
          what: '<b>Κήποι Mirabell</b>',
          how: 'Δωρεάν. Μπες από τη Mirabellplatz· η κλασική φωτογραφία είναι από τα σκαλιά με το κάστρο στο βάθος. Εδώ γυρίστηκε η «Μελωδία της Ευτυχίας».',
          mode: 'walk',
          from: {name: 'YOHO Salzburg', lat: 47.8093, lon: 13.0489},
          to: {name: 'Mirabellgarten', lat: 47.8055, lon: 13.0417}
        },
        {
          t: '14:00–15:30',
          what: 'Παλιά πόλη: <b>Getreidegasse</b>, Mozartplatz, καθεδρικός',
          how: 'Πέρνα τη γέφυρα Makartsteg με τα λουκέτα. Κοίτα ψηλά τις σιδερένιες επιγραφές των μαγαζιών. Το σπίτι του Μότσαρτ (~€13) αξίζει μόνο αν αγαπάς τη μουσική.',
          mode: 'walk',
          from: {name: 'Mirabellgarten', lat: 47.8055, lon: 13.0417},
          to: {name: 'Domplatz', lat: 47.7979, lon: 13.0465}
        },
        {
          t: '16:00–18:00',
          what: 'Κάστρο <b>Hohensalzburg</b>',
          how: 'Με τα πόδια 20′ από τη Festungsgasse, δωρεάν η ανάβαση· είσοδος ~€11, το τελεφερίκ ~€4 παραπάνω. Η θέα από την ανατολική αυλή είναι η καλύτερη πριν το ηλιοβασίλεμα.',
          mode: 'walk',
          from: {name: 'Domplatz', lat: 47.7979, lon: 13.0465},
          to: {name: 'Festung Hohensalzburg', lat: 47.795, lon: 13.0477}
        },
        {
          t: '19:00',
          what: 'Βραδινό στο <b>Augustiner Bräustübl</b>',
          how: 'Μπυραρία μοναστηριού σε κήπο με καστανιές. Παίρνεις κούπα, την ξεπλένεις και γεμίζεις στο ταμείο. Φαγητό από τους πάγκους ~€8–12. Κλείνει 23:00.',
          mode: 'walk',
          from: {name: 'Festung Hohensalzburg', lat: 47.795, lon: 13.0477},
          to: {name: 'Augustiner Bräustübl', lat: 47.8056, lon: 13.0339}
        },
        {
          t: '21:15',
          what: 'Βόλτα δίπλα στον Salzach και επιστροφή',
          how: 'Η δεξιά όχθη έχει το φωτισμένο κάστρο απέναντι. 25′ ως το hostel. Ετοίμασε το σακίδιο: αύριο φεύγεις νωρίς.',
          mode: 'walk',
          from: {name: 'Augustiner Bräustübl', lat: 47.8056, lon: 13.0339},
          to: {name: 'YOHO Salzburg', lat: 47.8093, lon: 13.0489}
        }
      ],
      meals: [
        {h: 'Πρωινό', t: 'ψωμί και φρούτα από το Naschmarkt', sub: '08:15'},
        {h: 'Μεσημέρι', t: 'σάντουιτς στο τρένο', sub: '11:00 στο Railjet'},
        {h: 'Βράδυ', t: 'μπύρα και schnitzel στο Augustiner (~€12)', sub: '19:00'},
        {h: 'Ψώνια', t: 'SPAR στον σταθμό: πρωινό και νερό για αύριο', sub: '12:00'}
      ],
      foodBudget: 20,
      cost: 'κάστρο €11, φαγητό ~€20, μετρό €2,40',
      wrong: 'Αν βρέχει: μουσείο DomQuartier (~€13) αντί για κήπους. Αν χάσεις το Railjet, φεύγει άλλο κάθε μισή ώρα.'
    }
  };
  // the same day in English for every other language (the model writes in the language it is told to)
  SAMPLE.en = {
    ...SAMPLE.el,
    title: 'Vienna → Salzburg',
    route: 'Vienna → Salzburg',
    how: 'Railjet ~2h 25′',
    country: 'Austria',
    rows: [
      [
        'Check out and walk to the <b>Naschmarkt</b>',
        '15′ on foot from the hostel. Open-air market, stalls from 06:00 (closed on Sunday). Buy bread and fruit for the train; the stalls at the far end are cheaper.'
      ],
      [
        'Metro to the station',
        'U4 from Kettenbrückengasse to Karlsplatz, then U1 to <b>Hauptbahnhof</b>, ~15′. Stamp the ticket (~€2.40) in the blue machine before you go down.'
      ],
      [
        '<b>Railjet Wien Hbf → Salzburg Hbf</b>, arrives 11:52',
        'No compulsory reservation. The Gleis is on the board. Sit on the left: after Linz you see the Alps.'
      ],
      [
        'Drop the backpack at the hostel',
        '10′ on foot from the station. Check-in from 14:00, but they keep luggage for free: ask at reception.'
      ],
      [
        '<b>Mirabell gardens</b>',
        'Free. Enter from Mirabellplatz; the classic photo is from the steps with the fortress behind. The Sound of Music was filmed here.'
      ],
      [
        'Old town: <b>Getreidegasse</b>, Mozartplatz, cathedral',
        'Cross the Makartsteg bridge with the padlocks. Look up at the iron shop signs. Mozart’s birthplace (~€13) is worth it only if you love the music.'
      ],
      [
        '<b>Hohensalzburg</b> fortress',
        '20′ on foot up Festungsgasse, free to climb; entry ~€11, the funicular ~€4 more. The view from the east courtyard is best before sunset.'
      ],
      [
        'Dinner at <b>Augustiner Bräustübl</b>',
        'Monastery brewery in a garden of chestnut trees. Take a mug, rinse it and fill it at the till. Food from the stalls ~€8–12. Closes at 23:00.'
      ],
      [
        'Walk along the Salzach and back',
        'The right bank has the lit fortress opposite. 25′ to the hostel. Pack tonight: you leave early tomorrow.'
      ]
    ].map(([what, how], i) => ({...SAMPLE.el.rows[i], what, how})),
    meals: [
      {h: 'Breakfast', t: 'bread and fruit from the Naschmarkt', sub: '08:15'},
      {h: 'Lunch', t: 'sandwich on the train', sub: '11:00 on the Railjet'},
      {h: 'Dinner', t: 'beer and schnitzel at Augustiner (~€12)', sub: '19:00'},
      {h: 'Shopping', t: 'SPAR at the station: breakfast and water for tomorrow', sub: '12:00'}
    ],
    cost: 'fortress €11, food ~€20, metro €2.40',
    wrong:
      'If it rains: DomQuartier museum (~€13) instead of the gardens. If you miss the Railjet, another leaves every half hour.'
  };

  const langOf = text => {
    const g = (text.match(/[\u0370-\u03ff\u1f00-\u1fff]/g) || []).length;
    return g > text.length * 0.15 ? 'el' : window.I18N?.ui && I18N.ui !== 'el' ? I18N.ui : 'en';
  };
  const HONEST = `Never invent booking codes, ticket numbers or phone numbers. Prices and opening hours: typical ones, written as approximate ("~€11"). Only real places that exist, with approximate coordinates.`;
  const askPlan = (
    text,
    lang,
    today,
    one = false,
    want = 0,
    had = ''
  ) => `You are an expert planner of independent, budget-aware trips. Today is ${today}.
From the traveller's words below make the PLAN of the whole trip. Keep everything they already decided (dates, bookings, times, places, codes) exactly; decide the rest yourself so that nothing is missing. If there are no dates, choose sensible ones in the future. A sensible route: no zigzag, no more than one long journey a day, ${one ? 'and it is a DAY TRIP: exactly ONE day. They leave home in the morning and go back home the same evening: "stays" is [], "stay" is null, "night" is empty, and "legs" has the way there and the way back' : 'at least one night per city. On the day they go back home "stay" is null and "night" is empty; a trip of one single day has no place to stay and its "legs" include the way back'}.
Reply ONLY with JSON:
{"title":"","sub":"route in a few words","currency":"EUR","people":["only names they gave"],"home":"country they come from, or empty",
"pass":null or {"name":"Interrail Global Pass…","ref":"","valid":"","days":7,"note":"","reminder":""},
"tickets":[{"title":"","when":"","code":"","note":""}] (only bookings they mention or tickets that must be bought in advance; code only if given),
"stays":[{"name":"","city":"","nights":"12–14/5","addr":"","phone":"","code":"","checkin":"from 14:00","kitchen":"","cost":"~€30 a night","lat":0,"lon":0,"given":true if the traveller named it, false if it is your suggestion}],
"days":[{"date":"YYYY-MM-DD","title":"","route":"","how":"","country":"","stay":0 (index in stays) or null,"night":"where they sleep, if not in a stay","pass":true if a pass travel day,"ticket":"ticket to buy, or empty",
 "legs":[{"mode":"train|bus|flight|ferry|car","from":{"name":"main station, local name","lat":0,"lon":0},"to":{"name":"","lat":0,"lon":0},"at":"HH:MM wanted departure","fixed":true if the traveller gave this time}],
 "see":["6–9 real sights, neighbourhoods, viewpoints or experiences for this day, in walking order"],"foodBudget":20}],
"budget":{"reserve":50,"note":"","cats":[{"id":"food","name":"","plan":0},{"id":"move","name":"","plan":0},{"id":"stay","name":"","plan":0},{"id":"see","name":"","plan":0},{"id":"misc","name":"","plan":0}]}}
Rules: one entry in "days" for EVERY day from the first to the last, with consecutive dates.${want ? ` They ask for ${want} days: "days" has ${want} entries.` : ''}${had ? ` Your previous answer was wrong: ${had}. Correct exactly this.` : ''} The town they leave from is not a stop: never a night there, unless they ask for it. If there is probably no direct flight from their town, the connection is two flights in "legs" on the same day, never a night where they change planes. The budget adds up to what they said, or to a realistic amount. Places to stay: the kind they ask for (hostel, room or apartment, hotel, camping); if they do not say, choose it from their budget per person and night: hostel when it is tight, a guest house or apartment in the middle, a hotel when it is comfortable. ${HONEST}
Write every text in ${LANGS[lang]}.

THE TRAVELLER'S WORDS:
${text}`;
  const askDays = (sk, ds, times, text, lang, lack) => {
    const brief = sk.days.map(d => `${d.date} ${d.title || d.route}`).join('\n');
    const mine = ds.map(d => {
      const i = sk.days.indexOf(d),
        s = sk.stays?.[d.stay],
        p = sk.stays?.[sk.days[i - 1]?.stay];
      return {
        ...d,
        wakesUpAt: p ? {name: p.name, city: p.city, lat: p.lat, lon: p.lon} : i ? undefined : 'home / arrives this day',
        sleepsAt: s
          ? {name: s.name, city: s.city, lat: s.lat, lon: s.lon, checkin: s.checkin}
          : d.night || (i === sk.days.length - 1 ? 'goes back home this day' : undefined),
        realDepartures: (d.legs || []).map((l, k) => times[d.date + '|' + k]).filter(Boolean)
      };
    });
    return `You write the hour-by-hour programme for a phone app that a traveller opens in the street, often without internet. Write the days ${ds.map(d => d.date).join(' and ')} of this trip in FULL detail.

THIS IS THE LEVEL OF DETAIL EVERY DAY MUST HAVE (example from another trip):
${JSON.stringify(SAMPLE[lang === 'el' ? 'el' : 'en'])}

THE WHOLE TRIP:
${sk.title}. Currency ${sk.currency}. ${sk.pass?.name ? 'Pass: ' + sk.pass.name + '.' : 'No pass.'} Budget: ${JSON.stringify(sk.budget?.cats || [])}
${brief}

THE DAYS TO WRITE NOW:
${JSON.stringify(mine)}

Rules:
- Reply ONLY with JSON: {"days":[…]} with exactly ${ds.length} ${ds.length === 1 ? 'day' : 'days'}, with the same fields as the example and the same dates.
- "rows": 10 to 14 for a full day (at least 7 on an arrival or departure day), in time order from waking up to going back to sleep. Use the sights in "see", in walking order; add breaks, views, free things, an evening.
- "what": the place in <b>bold</b>. "how": 1–3 practical sentences on EVERY row: how to get there and in how many minutes, what it is and why it is worth it, price, opening hours, a tip, what to do next.
- Every row where one moves has "mode" (train, metro, tram, bus, walk, flight, ferry, car, cable) and "from"/"to" with name and lat/lon, continuing from where the previous row ended. "move": true for every means of transport except walking.
- Journeys: use the times in "realDepartures" exactly (they are real timetables: "dep", "arr", "line"); plan the rest of the day around them. When "est" is set they are from another date: write them with "~". When there are none, never write a train number and leave "t" as your best guess with "~": the app removes it. Times given by the traveller ("fixed") are never changed. Be at the station 15–20 minutes before.
- When they go back home this day: the way back is the last journey, and there is no check-in and no place to stay, unless they woke up in one.
- "meals": breakfast, lunch, dinner and shopping, each with what, where and about how much, inside "foodBudget".
- "wake", "leave", "sleep", "cost", and in "wrong" what to do in rain or if a journey is missed.
- ${HONEST}
- Only <b>, <i> and <a href="https://…"> inside texts. Write every text in ${LANGS[lang]}.${lack ? `\n- Your previous answer was not good enough: ${lack}. Correct exactly this.` : ''}

WHAT THE TRAVELLER ASKED FOR:
${text.slice(0, 12000)}`;
  };
  const askExtra = (
    sk,
    text,
    lang
  ) => `For this trip${sk.stays?.length ? '' : ' (no nights away from home: nothing about places to sleep)'} write the lists, tips and safety notes of a travel app. Reply ONLY with JSON:
{"lists":[{"name":"every evening","daily":true,"note":"","groups":[{"h":"","w":"","items":["7–9 items"]}]},{"name":"backpack","daily":false,"groups":[{"h":"documents|clothes|tech|toiletries|other","items":["30–40 items in all, for this weather and length"]}]},{"name":"preparation","daily":false,"groups":[{"h":"3 months before|1 month before|1 week before|the day before","items":["20–30 items in all: bookings, reservations, apps, insurance, money, documents for these countries"]}]}],
"transport":[{"h":"before every train / journey","items":[],"note":""},{"h":"how it works in each country (boards, platforms, reservations, apps)","items":["<b>Country:</b> …"]},{"h":"good to know","items":[]}],
"info":[{"h":"money|sim and internet|water and food|customs|saving money","items":["concrete, per country"]}],
"sos":{"number":"112 or the local one","text":"","embassies":[{"country":"same name as in the days","who":"embassy of the traveller's home country and its city","when":"dates there","addr":"","tel":"","sos":""}],"blocks":[{"h":"if you lose your ID|wallet or cards|phone|if you get sick","items":["steps in order"]}]}}
Embassies only if the home country is known; leave "tel" and "sos" empty. ${HONEST} Only <b>, <i>, <a href="https://…"> inside texts. Write every text (list names too) in ${LANGS[lang]}.

TRIP: ${JSON.stringify({title: sk.title, home: sk.home, pass: sk.pass, currency: sk.currency, stays: (sk.stays || []).map(s => s.city + ': ' + s.name), days: sk.days.map(d => [d.date, d.title, d.country, (d.legs || []).map(l => l.mode).join()].join(' · '))})}
THE TRAVELLER'S WORDS: ${text.slice(0, 6000)}`;
  // i18n-on

  const parse = s => {
    const t = String(s).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '');
    try {
      return JSON.parse(t);
    } catch (e) {
      const a = t.indexOf('{'),
        b = t.lastIndexOf('}');
      return JSON.parse(t.slice(a, b + 1));
    }
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const arr = x => (Array.isArray(x) ? x : []);
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const plus = (iso, n) => {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  // the traveller has booked it: its name is in their words
  const booked = (s, text) =>
    !!s?.given &&
    String(s.name || '')
      .toLowerCase()
      .split(/[^\p{L}\d]+/u)
      .some(
        w =>
          w.length > 3 &&
          !String(s.city || '')
            .toLowerCase()
            .includes(w) &&
          text.toLowerCase().includes(w)
      );
  // want: the days the traveller asked for; when the AI gave fewer, days in the same city come before the last one
  // a night in the town they leave from (its name is in their words, once)
  function atHome(j, text) {
    const F = window.TCWish?.from(text);
    return F?.name && !F.again ? arr(j?.stays).filter(s => TCWish.like(s?.city, F.name) && !booked(s, text)) : [];
  }
  function goodPlan(j, text = '', one = false, want = 0, exact = false) {
    j = j && Array.isArray(j.days) ? j : j?.trip || {};
    let D = arr(j.days).filter(d => ISO.test(d?.date));
    const no = atHome(j, text),
      away = D.filter(d => !no.includes(j.stays?.[d.stay]));
    if (away.length && away.length < D.length && away.some(d => d.stay != null)) {
      const first = D.map(d => d.date).sort()[0],
        off = Math.round((Date.parse(away.map(d => d.date).sort()[0]) - Date.parse(first)) / 864e5);
      D = away.map(d => ({...d, date: plus(d.date, -off)}));
    }
    if (!D.length) throw new Error(tr('Το AI δεν έδωσε μέρες. Γράψε πόλεις και ημερομηνίες.'));
    D.sort((a, b) => a.date.localeCompare(b.date));
    // no day may be missing in the middle
    const out = [];
    D.forEach(d => {
      let p = out[out.length - 1];
      if (p && p.date === d.date) return;
      while (p && plus(p.date, 1) < d.date && out.length < 90) {
        p = {date: plus(p.date, 1), title: p.title, country: p.country, stay: p.stay, see: [], legs: []};
        out.push(p);
      }
      out.push(d);
    });
    if (!one && out.length < want) {
      const last = out.length > 1 ? out.pop() : null;
      while (out.length < want - (last ? 1 : 0)) {
        const p = out[out.length - 1];
        out.push({date: plus(p.date, 1), title: p.title, country: p.country, stay: p.stay, see: [], legs: []});
      }
      if (last) out.push({...last, date: plus(out[out.length - 1].date, 1)});
    }
    // more days than they asked for: first the ones that only repeat the city of the day before
    while (!one && exact && want && out.length > want) {
      let k = -1;
      for (let i = out.length - 2; i > 0 && k < 0; i--) if (out[i].stay != null && out[i].stay === out[i - 1].stay && !arr(out[i].legs).length) k = i;
      out.splice(k < 0 ? out.length - 2 : k, 1);
      out.forEach((d, i) => i && (d.date = plus(out[0].date, i)));
    }
    j.days = one ? out.slice(0, 1) : out;
    j.stays = arr(j.stays);
    if (j.days.length === 1) {
      // out and back the same day: nowhere to sleep, and a way back
      const d = j.days[0],
        L = (d.legs = arr(d.legs)),
        a = L[0]?.from,
        b = L[L.length - 1]?.to;
      if (!j.stays.some(s => booked(s, text))) {
        j.stays = [];
        d.stay = null;
        d.night = '';
      }
      if (d.stay == null && ll(a) && ll(b) && TCTimes.km(a, b) > 3)
        L.push({mode: L[L.length - 1].mode, from: b, to: a, at: '18:30'});
    }
    j.currency = /^[A-Z]{3}$/.test(j.currency) ? j.currency : 'EUR';
    return j;
  }
  // ---------- 2 real departures
  const ll = p => p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon) && (+p.lat || +p.lon);
  const departures = async (l, date) =>
    (await TCTimes.options(l.from, l.to, date, l.at || '09:00', 5, l.mode)).map(
      ({dep, arr, line, changes, via, fromP, endP, est, src, bus}) => ({
        dep,
        arr,
        line,
        changes,
        via,
        fromP,
        endP,
        bus,
        src,
        est
      })
    );
  // The app, not the AI, writes the time, the train and the arrival of a journey: the AI was asked to copy them, and what it
  // copied wrong is corrected here. No real timetable = no hour and no train number: what the AI made up is removed.
  // Hours of another day (est: that day) are written with «~», as an estimate, without a train number.
  const MIN = t => {
    const m = /(\d{1,2})[:.](\d{2})/.exec(t || '');
    return m ? +m[1] * 60 + +m[2] : null;
  };
  const HM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const near = (a, b, d) => ll(a) && ll(b) && TCTimes.km(a, b) < d;
  const CHECK = () => window.TCServer?.shut() ? tr('Γράψε την ώρα από το εισιτήριό σου.') : tr('Η ώρα δεν επιβεβαιώθηκε από δρομολόγιο: δες την στο ÖBB Scotty ή στο DB Navigator.');
  function blank(r, l) {
    r.at = MIN(r.t); // (only for the order of the day)
    r.t = '';
    const a = l?.from?.name || r.from?.name,
      b = l?.to?.name || r.to?.name;
    if (a && b) r.what = `<b>${a} → ${b}</b>`;
    r.how = CHECK();
    r.move = true;
  }
  function stamp(date, w, legs, times) {
    const rows = arr(w.rows);
    arr(legs).forEach((l, k) => {
      if (!l || l.fixed || !/train|bus/.test(l.mode)) return;
      const O = (times[date + '|' + k]?.options || []).filter(o => (l.mode === 'bus') === !!o.bus || !!o.changes);
      const has = r => r.mode === l.mode && near(r.to, l.to, 8) && near(r.from, l.from, 8);
      let r = rows.find(has) || rows.find(x => x.mode === l.mode && near(x.to, l.to, 8));
      if (!O.length) {
        if (r) blank(r, l);
        return;
      }
      const want = MIN(r?.t) ?? MIN(l.at) ?? 540,
        o = [...O].sort((a, b) => Math.abs(MIN(a.dep) - want) - Math.abs(MIN(b.dep) - want))[0];
      if (!r) rows.push((r = {how: tr('Να είσαι στον σταθμό 15 λεπτά πριν.'), mode: l.mode}));
      r.move = true;
      r.t = (o.est ? '~' : '') + o.dep;
      r.what = `<b>${[o.est ? '' : o.line, `${l.from.name} → ${l.to.name}`].filter(Boolean).join(' ')}</b>, ${tr('άφιξη')} ${o.est ? tr('περίπου') + ' ' : ''}${o.arr}`;
      if (o.changes)
        r.how =
          `${o.changes} ${o.changes === 1 ? tr('αλλαγή') : tr('αλλαγές')}: ${arr(o.via).join(', ')}. ${r.how || ''}`.trim();
      if (o.est) r.how = `${TCTimes.estimate(o)} ${r.how || ''}`.trim();
      r.from = {...l.from, lat: o.fromP?.lat ?? l.from.lat, lon: o.fromP?.lon ?? l.from.lon};
      r.to = {...l.to, lat: o.endP?.lat ?? l.to.lat, lon: o.endP?.lon ?? l.to.lon};
      r.real = [MIN(o.dep), MIN(o.arr)];
    });
    // a train that the AI added on its own, on a day without a time given by the traveller
    if (!arr(legs).some(l => l?.fixed))
      rows.forEach(r => r.mode === 'train' && !r.real && r.at === undefined && blank(r));
    // in time order; what was planned for while the train is still moving comes after it arrives
    rows.sort((a, b) => (MIN(a.t) ?? a.at ?? 1440) - (MIN(b.t) ?? b.at ?? 1440));
    let free = 0;
    rows.forEach(r => {
      delete r.at;
      const t = MIN(r.t);
      if (r.real) {
        free = r.real[1] >= r.real[0] ? r.real[1] : 1439; // arrives after midnight
        delete r.real;
      } else if (t != null && t < free && !(r.move && /train|bus|flight|ferry/.test(r.mode))) {
        const by = Math.min(free + 10 - t, 1435 - t);
        if (by > 0) r.t = r.t.replace(/\d{1,2}[:.]\d{2}/g, x => HM(Math.min(1439, MIN(x) + by)));
        free = MIN(r.t);
      }
    });
    w.rows = rows;
    return w;
  }
  async function realTimes(sk, times, tell) {
    const L = [];
    sk.days.forEach(d =>
      arr(d.legs).forEach((l, k) => {
        if (/train|bus/.test(l?.mode) && !l.fixed && ll(l.from) && ll(l.to) && !times[d.date + '|' + k])
          L.push([d, l, k]);
      })
    );
    let i = 0,
      done = 0,
      bad = 0;
    const work = async () => {
      while (i < L.length && bad < 4) {
        const [d, l, k] = L[i++];
        try {
          const o = await departures(l, d.date);
          if (o.length) times[d.date + '|' + k] = {from: l.from.name, to: l.to.name, options: o};
        } catch (e) {
          bad++; // the service is not answering: the AI marks its times with ~
        }
        tell(++done, L.length);
      }
    };
    await Promise.all([work(), work()]);
  }
  // ---------- 5 is this day as complete as it should be?
  function thin(d, first, last) {
    const R = arr(d?.rows),
      need = first || last ? 6 : 8,
      out = [];
    if (R.length < need) out.push(`only ${R.length} rows on ${d?.date}, at least ${need + 2} are needed`);
    if (R.filter(r => String(r?.how || '').length > 25).length < R.length * 0.7)
      out.push(`rows without practical "how" on ${d?.date}`);
    if (arr(d?.meals).length < 3) out.push(`meals missing on ${d?.date}`);
    if (R.filter(r => r?.mode && ll(r.from) && ll(r.to)).length < Math.min(3, need / 2))
      out.push(`rows without mode/from/to coordinates on ${d?.date}`);
    return out;
  }
  const score = d => arr(d?.rows).length * 2 + arr(d?.rows).filter(r => r?.how).length + arr(d?.meals).length;
  // a day the AI did not write: its sights with hours, so that it is never empty
  function plainDay(d) {
    const see = arr(d.see).slice(0, 8);
    let m = 9 * 60 + 30;
    const rows = arr(d.legs).map(l => ({
      t: l.fixed && l.at ? l.at : '',
      what: `<b>${l.from?.name || ''} → ${l.to?.name || ''}</b>`,
      how: tr('Έλεγξε την ώρα στον σταθμό ή στην εφαρμογή του σιδηρόδρομου.'),
      move: true,
      mode: l.mode,
      from: l.from,
      to: l.to
    }));
    see.forEach(s => {
      rows.push({
        t: `~${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
        what: `<b>${s}</b>`,
        how: ''
      });
      m += 80;
    });
    const k = r => (/(\d{1,2}):(\d{2})/.exec(r.t) || [0, 23, 59]).slice(1).reduce((a, b) => a * 60 + +b, 0);
    return {rows: rows.sort((a, b) => k(a) - k(b))};
  }
  // ---------- together, without what was invented
  function build(sk, days, extra, text, times = {}) {
    const said = s => !!s && text.replace(/\s/g, '').toLowerCase().includes(String(s).replace(/\s/g, '').toLowerCase());
    const stays = sk.stays.map(({given, ...s}) => ({
      ...s,
      code: said(s.code) ? s.code : '',
      phone: said(s.phone) ? s.phone : '',
      checkin: [s.checkin, given ? '' : tr('πρόταση, δεν έχει κλειστεί')].filter(Boolean).join(' · ')
    }));
    const E = extra || {};
    return {
      schema: 'tripapp/1',
      title: sk.title,
      sub: sk.sub,
      currency: sk.currency,
      people: arr(sk.people),
      pass: sk.pass?.name ? {...sk.pass, ref: said(sk.pass.ref) ? sk.pass.ref : ''} : null,
      tickets: arr(sk.tickets).map(t => ({...t, code: said(t?.code) ? t.code : ''})),
      stays,
      days: sk.days.map(d => {
        const w = stamp(d.date, days[d.date] ? JSON.parse(JSON.stringify(days[d.date])) : plainDay(d), d.legs, times);
        return {
          ...w,
          date: d.date,
          title: d.title || w.title,
          route: d.route || w.route,
          how: w.how || d.how,
          country: d.country || w.country,
          stay: d.stay,
          night: d.night || '',
          pass: !!d.pass && !!sk.pass?.name,
          ticket: d.ticket || '',
          foodBudget: w.foodBudget || d.foodBudget
        };
      }),
      budget: sk.budget || {},
      lists: arr(E.lists),
      transport: arr(E.transport),
      info: [
        ...arr(E.info),
        {
          h: tr('Πριν βασιστείς στο πρόγραμμα'),
          items: [
            tr('Το έγραψε AI: έλεγξε τιμές, ωράρια και ώρες τρένων πριν κλείσεις κάτι.'),
            ...(stays.length ? [tr('Τα καταλύματα που γράφουν «πρόταση, δεν έχει κλειστεί» είναι ιδέες: κλείσ’ τα εσύ.')] : [])
          ],
          note: ''
        }
      ],
      sos: {
        ...(E.sos || {}),
        embassies: arr(E.sos?.embassies).map(e => ({
          ...e,
          tel: said(e?.tel) ? e.tel : '',
          sos: said(e?.sos) ? e.sos : ''
        }))
      }
    };
  }

  // on: (part 0..1, what is being done now, details) — called all the time
  async function make(text, {ask, on = () => {}, onModel, pause = 15000} = {}) {
    text = String(text).trim();
    const lang = langOf(text);
    if (memo?.key !== text) memo = stored();
    if (memo?.key !== text) memo = {key: text, sk: null, times: {}, timed: false, days: {}, extra: null};
    const M = memo,
      one = !!window.TCWish?.oneDay(text);
    // a busy moment is not the end of a long job: three tries with a pause in between
    const q = async (prompt, o) => {
      for (let n = 0; ; n++) {
        try {
          return parse(await ask(prompt, {stream: true, onModel, ...o}));
        } catch (e) {
          if (e.fatal || e.kind === 'net' || n >= 2) throw e;
          if (n) await wait(pause);
        }
      }
    };
    if (!M.sk) {
      on(0.02, tr('Χαράζω τη διαδρομή και τις διανυκτερεύσεις…'));
      const {n: want, exact} = one || text.length > 3000 || !window.TCWish ? {n: 0, exact: false} : TCWish.total(text), // (a long text is a plan with its own dates)
        fault = j => {
          const n = arr((j?.days ? j : j?.trip)?.days).length;
          return [
            n && want && (n < want || (exact && n > want)) ? `it had ${n} days and they ask for ${want}` : '',
            !one && atHome(j?.days ? j : j?.trip, text).length ? 'it had nights in the town they leave from' : ''
          ].filter(Boolean).join('; ');
        },
        plan = (had = '') => q(askPlan(text, lang, TCClock.day(TCClock.realDate()), one, want, had), {think: 'medium', solo: true});
      let j = await plan();
      const bad = fault(j);
      if (bad) {
        const j2 = await plan(bad).catch(() => null);
        if (j2 && fault(j2).length < bad.length) j = j2;
      }
      M.sk = goodPlan(j, text, one, want, exact);
      store();
    }
    const sk = M.sk,
      D = sk.days;
    if (!M.timed && !window.TCServer?.shut()) {
      on(0.15, tr('Βρίσκω πραγματικές ώρες τρένων…'));
      await realTimes(sk, M.times, (d, n) =>
        on(0.15 + (0.1 * d) / n, tr('Βρίσκω πραγματικές ώρες τρένων…'), `${d}/${n}`)
      ).catch(() => {});
      M.timed = true;
      store();
    }
    const jobs = [],
      left = D.filter(d => !M.days[d.date]);
    for (let i = 0; i < left.length; i += BATCH) jobs.push(left.slice(i, i + BATCH));
    if (!M.extra) jobs.splice(Math.min(1, jobs.length), 0, 'extra');
    const tell = () => {
      const n = D.filter(d => M.days[d.date]).length;
      on(
        0.25 + 0.7 * ((n + (M.extra ? 1 : 0)) / (D.length + 1)),
        tr('Γράφω το πρόγραμμα κάθε μέρας…'),
        `${n}/${D.length} ${trn(D.length, tr('μέρα'), tr('μέρες'))}`
      );
    };
    tell();
    let err = null;
    const work = async () => {
      while (jobs.length && !err?.fatal && err?.kind !== 'net') {
        const j = jobs.shift();
        try {
          if (j === 'extra') M.extra = await q(askExtra(sk, text, lang), {solo: true});
          else {
            let best = {},
              lack = '';
            for (let n = 0; n < 2; n++) {
              const r = await q(askDays(sk, j, M.times, text, lang, lack), {solo: true}).catch(e => {
                if (n) return null; // the first answer is kept
                throw e;
              });
              arr(r?.days || (r?.rows ? [r] : [])).forEach((d, k) => {
                const date = j.some(x => x.date === d?.date) ? d.date : j[k]?.date;
                if (date && score(d) > score(best[date])) best[date] = {...d, date};
              });
              lack = j.flatMap(d => thin(best[d.date] || {date: d.date}, d === D[0], d === D[D.length - 1])).join('; ');
              if (!lack) break;
            }
            j.forEach(d => {
              if (arr(best[d.date]?.rows).length > 2) M.days[d.date] = best[d.date];
            });
          }
        } catch (e) {
          err = e;
          window.TCLog?.log('ai', 'trip: ' + (e.message || e));
        }
        if (memo === M) store();
        tell();
      }
    };
    await Promise.all(Array.from({length: PAR}, work));
    const missing = D.filter(d => !M.days[d.date]).map(d => d.date);
    if (missing.length === D.length && err) throw err;
    on(1, tr('Ελέγχω ότι όλα ταιριάζουν…'));
    return {trip: build(sk, M.days, M.extra, text, M.times), missing, extra: !!M.extra, why: err?.kind || ''};
  }
  window.TCGen = {
    make,
    forget: () => ((memo = null), store()),
    // a trip that was not finished when the app closed
    left: () => (memo ? null : (m => m && {wish: m.key})(stored())),
    days: () => (memo?.sk ? memo.sk.days.length : 0),
    _test: {goodPlan, thin, build, stamp, plainDay, askDays, askPlan, langOf, SAMPLE}
  };
})();

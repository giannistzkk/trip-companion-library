/* Dromolo — from the traveller's words to a change of the trip (window.TCSay), for the assistant (#ask) and for «Change with AI»
   (#ai-add) alike. First by rules, in the five languages, without internet and without AI («βγάλε το Prater», «move the museum to day 3»,
   «3 nights in Vienna»); what the rules do not understand goes to the AI, with the user's key or the free one, which only names the operations
   of f-change.js. The box under an answer shows what changes (before → after), and only its button «Apply» touches the trip.
   What the box says is read from the new trip, never from what the AI claims. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const C = () => window.TCChange;
    const plain = s => A.plain(s);
    const fill = (s, o) => A.fillIn(s, o);
    // the same number of letters as the text, so that places in it can be cut out of the original
    const fold = s =>
      [...String(s || '')]
        .map(c => {
          const x = c
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace('ς', 'σ');
          return x.length === c.length ? x : c;
        })
        .join('');

    // ---------- rules
    // i18n-off
    const VERB = {
      remove:
        /(?:^|[^\p{L}])(βγαλ\p{L}*|αφαιρ\p{L}*|σβησ\p{L}*|διαγραψ\p{L}*|ακυρωσ\p{L}*|remove|delete|drop|skip|take out|cancel|quita\p{L}*|elimina\p{L}*|borra\p{L}*|entfern\p{L}*|streich\p{L}*|losch\p{L}*|togli\p{L}*|rimuovi\p{L}*|cancella\p{L}*)(?![\p{L}])/u,
      add: /(?:^|[^\p{L}])(προσθεσ\p{L}*|προσθετ\p{L}*|add|anade|agrega|fuge|hinzu\p{L}*|aggiungi)(?![\p{L}])/u,
      move: /(?:^|[^\p{L}])(μετακιν\p{L}*|μεταφερ\p{L}*|πηγαινε|αλλαξε|βαλε|move|reschedule|postpone|shift|change|put|mueve|cambia|pon|verschieb\p{L}*|verleg\p{L}*|setz\p{L}*|sposta|metti)(?![\p{L}])/u
    };
    const CALM = /χαλαρ|ηρεμ|\bcalm|relax|\blighter|\beasier|tranquil|ruhig|entspann|rilass|less busy/;
    // not a command: a question, a condition, or a wish that needs judgement
    const ASKS =
      /[?;]\s*$|^(τι|ποιο|ποια|ποιοσ|πωσ|ποτε|που|γιατι|αξιζει|μπορω|μπορουμε|πρεπει|να βγαλ|what|which|how|when|where|why|should|can i|could i|would|is it|que|cual|como|deberia|puedo|was|welche|wie|soll|kann|cosa|quale|come|dovrei|posso)(?![\p{L}])/u;
    const JUDGE = /βρεχ|βρεξ|rain|lluev|regnet|piov|αντι |instead|κατι |something|algo |etwas|qualcos|καλυτερ|better|mejor|besser|meglio|χωρ[αε]|countr|pais|lander|paes|ευρωπ|europe/;
    const NIGHT = /(?<![\p{L}\d])(\d+|μια|μιασ|ενα|δυο|τρεισ|τεσσερισ|πεντε|one|two|three|four|five|una|dos|tres|cuatro|cinco|eine|zwei|drei|vier|funf|due|tre|quattro|cinque|a)\s+(?:(ακομα|ακομη|επιπλεον|more|extra|mas|mehr|weitere|in piu|λιγοτερ\p{L}*|fewer|less|menos|weniger|meno)\s+)?(?:νυχτ\p{L}*|βραδ(?:υ|ια|ιου|ιων)(?![\p{L}])|nights?|noches?|nacht|nachte|nott[ei])(?:\s+(ακομα|ακομη|παραπανω|επιπλεον|λιγοτερ\p{L}*|more|extra|longer|fewer|less|mas|menos|mehr|weniger|in piu|in meno))?/u;
    const NUM = {μια: 1, μιασ: 1, ενα: 1, one: 1, una: 1, eine: 1, a: 1, δυο: 2, two: 2, dos: 2, zwei: 2, due: 2, τρεισ: 3, three: 3, tres: 3, drei: 3, tre: 3, τεσσερισ: 4, four: 4, cuatro: 4, vier: 4, quattro: 4, πεντε: 5, five: 5, cinco: 5, funf: 5, cinque: 5};
    const LANDS =
      /(?<![\p{L}\d])(\d+|μια|δυο|τρεισ|τεσσερισ|πεντε|one|two|three|four|five|una|dos|tres|cuatro|cinco|eine|zwei|drei|vier|funf|due|tre|quattro|cinque|un|ein)?\s*(?:(?:κι |και )?(?:αλλεσ|αλλη|αλλα|ακομα|ακομη|επιπλεον|νεεσ|more|extra|other|another|additional|new|mas|otr[oa]s?|nuevos|mehr|weitere[sn]?|andere|neue|altri|altro|in piu)\s+)*(\d+|μια|δυο|τρεισ|τεσσερισ|πεντε|two|three|four|five|dos|tres|cuatro|cinco|due|tre|quattro|cinque)?\s*(?:(?:αλλεσ|ακομα|ακομη|more|extra|mas|altri)\s+)?(?:χωρεσ|χωρα|countries|country|paises|pais|lander|land|paesi|paese)(?:\s+(?:ακομα|ακομη|more|mas|in piu|mehr))?(?![\p{L}])/u;
    const LESS = /λιγοτερ|fewer|less|menos|weniger|meno/;
    const DAYN = /(?:(?<![\p{L}])(?:απο |στην? |στη |την? |τη |τησ |from |to |on |in |the |del? |el |al |vom |zum |am |an |den |dal |nel |il )*)(?:(?:μερα|ημερα|day|dia|tag|giorno)\s*(\d{1,2})|(\d{1,2})(?:η|ησ|st|nd|rd|th|º|ª|°|\.)?\s*(?:μερα\p{L}*|ημερα\p{L}*|day|dia|tag|giorno))(?![\p{L}])/gu;
    // «τη δεύτερη μέρα», «on the second day»: the number in a word
    const ORD =
        '(?<![\\p{L}])(?:(?:απο |στην? |στη |την? |τη |τησ |from |to |on |in |the |del? |el |al |vom |zum |am |an |den |dal |nel |il )*)(?:(?:(πρωτη|first|primer|primero|ersten?|primo)|(δευτερη|second|segundo|zweiten?|secondo)|(τριτη|third|tercer|tercero|dritten?|terzo)|(τεταρτη|fourth|cuarto|vierten?|quarto)|(πεμπτη|fifth|quinto|funften?)|(εκτη|sixth|sexto|sechsten?|sesto)|(εβδομη|seventh|septimo|siebten?|settimo)|(ογδοη|eighth|octavo|achten?|ottavo)|(ενατη|ninth|noveno|neunten?|nono)|(δεκατη|tenth|decimo|zehnten?)|(τελευταια|last|ultimo|letzten?))σ? (?:μερα\\p{L}*|ημερα\\p{L}*|day|dia|tag|giorno))(?![\\p{L}])';
    const TODAY = /(?:^|[^\p{L}])((?:απο |στο |για |from |to |fur |de |per )?(σημερα|today|hoy|heute|oggi))(?![\p{L}])/u,
      TOMORROW = /(?:^|[^\p{L}])((?:απο |στο |για |from |to |fur |de |per )?(αυριο|tomorrow|manana|morgen|domani))(?![\p{L}])/u;
    const HOUR =
      /(?:(?:στισ|στη|για τισ|απο τισ|at|to|a las?|para las?|um|auf|alle|all'|η ωρα)\s+)+(\d{1,2})(?:[:.](\d{2}))?(?!\d)\s*(μ\.?μ\.?|το απογευμα|το βραδυ|p\.?m\.?|de la tarde|nachmittags?|abends?|di sera|del pomeriggio)?(?:\s*uhr)?|(?<!\d)(\d{1,2})[:.](\d{2})(?!\d)/u;
    const NTH = /(\d+)\s*(?:η|ησ|st|nd|rd|th|ª|º|\.)?\s*(?:σταση|stop|parada|halt|tappa|fermata)/;
    const FILLER =
      /(?<![\p{L}])(σε παρακαλω|παρακαλω|please|por favor|bitte|per favore|απο το προγραμμα|απο το ταξιδι|from the (?:plan|trip)|del (?:plan|viaje)|aus dem (?:plan|programm)|dal programma|την επισκεψη|η επισκεψη|η σταση|τη σταση|την ωρα|η ωρα|the time|την πολη|η πολη|the city|the stop|the visit|ωρα|πιο|και|μου|μασ|απο|στισ|στην?|στον?|στα|τον|την?|του|τησ|των|το|τα|οι|ο|η|for|from|to|at|on|in|of|my|our|the|a|la|el|los|las|de|del|en|mi|por|para|una?|der|die|das|den|dem|von|vom|zum|im|am|auf|um|il|lo|gli|le|di|dal|da|al|alle)(?![\p{L}])/gu;
    // i18n-on
    const time = m => {
      if (!m) return '';
      let h = +(m[1] ?? m[4]);
      const min = +(m[2] ?? m[5] ?? 0);
      if (m[3] && h < 12) h += 12;
      return h < 24 && min < 60 ? `${A.pad(h)}:${A.pad(min)}` : '';
    };
    // the days that a text names, in the order it names them, and the text without them
    function days(q) {
      const f = fold(q),
        T = A.T,
        out = [];
      let rest = f;
      const blank = (i, n) => (rest = rest.slice(0, i) + ' '.repeat(n) + rest.slice(i + n));
      for (const m of f.matchAll(DAYN)) {
        out.push({at: m.index, i: +(m[1] || m[2]) - 1});
        blank(m.index, m[0].length);
      }
      for (const m of rest.matchAll(new RegExp(ORD, 'gu'))) {
        const n = m.slice(1).findIndex(Boolean);
        out.push({at: m.index, i: n === 10 ? T.days.length - 1 : n});
        blank(m.index, m[0].length);
      }
      const t = T.days.findIndex(d => d.date === A.today()),
        now = t < 0 ? A.curDay() : t;
      [
        [TODAY, now],
        [TOMORROW, now + 1]
      ].forEach(([re, i]) => {
        const m = re.exec(rest);
        if (!m) return;
        const at = m.index + m[0].indexOf(m[1]);
        out.push({at, i});
        blank(at, m[1].length);
      });
      if (!out.length) {
        // «στις 12 Ιουλίου», «12/7»
        const iso = window.TCWish?.date(q, T.days[0].date),
          i = iso ? T.days.findIndex(d => d.date === iso) : -1;
        if (i >= 0) {
          const [, mo, d] = iso.split('-').map(Number),
            m = new RegExp(`(?:(?:απο |στισ |την |on |the |el |del |am |il )*)(?<!\\d)0?${d}(?:[/.-]0?${mo}(?:[/.-]\\d{2,4})?|(?:st|nd|rd|th|\\.)?\\s+(?:de |of )?\\p{L}+(?:\\s+20\\d\\d)?)`, 'u').exec(rest);
          if (m) {
            out.push({at: m.index, i});
            blank(m.index, m[0].length);
          }
        }
      }
      if (!out.length) {
        // names of weekdays, when only one such day is in the trip
        for (const l of ['el', 'en', 'es', 'de', 'it'])
          for (let k = 0; k < 7; k++) {
            const w = fold(new Date(Date.UTC(2027, 0, 3 + k, 12)).toLocaleDateString(l, {weekday: 'long', timeZone: 'UTC'})),
              m = new RegExp(`(?:(?:απο |στην? |την? |on |el |am |il )*)(?<![\\p{L}])${w}(?![\\p{L}])`, 'u').exec(rest),
              L = m ? T.days.map((d, i) => i).filter(i => new Date(T.days[i].date + 'T12:00:00Z').getUTCDay() === k) : [];
            if (L.length !== 1) continue;
            out.push({at: m.index, i: L[0]});
            blank(m.index, m[0].length);
          }
      }
      return {L: out.sort((a, b) => a.at - b.at).map(x => x.i), rest};
    }
    // the very name of a stop as it is on the screen, with nothing else but the verb and a day: whatever words the name holds
    // («Preparation for tomorrow», «Memorial to the Murdered Jews of Europe», «Zürichhorn» in Zurich)
    function named(q) {
      const T = A.T,
        f = fold(q),
        start = T.days.findIndex(d => d.date >= A.today()),
        L = new Set();
      if (start < 0) return null;
      T.days.slice(start).forEach(d => C().stops(d).forEach(x => [x.label, x.name].forEach(n => [n, n.replace(/\s*\([^)]*\)/g, '')].forEach(s => s.length > 2 && f.includes(fold(s)) && L.add(s)))));
      for (const n of [...L].sort((a, b) => b.length - a.length)) {
        const at = f.indexOf(fold(n)),
          end = at + fold(n).length;
        if (/[\p{L}\d]/u.test((f[at - 1] || ' ') + (f[end] || ' '))) continue;
        const D = days(q.slice(0, at) + ' '.repeat(end - at) + q.slice(end)),
          verb = ['remove', 'move'].find(k => VERB[k].test(D.rest));
        if (!verb) continue;
        const hm = verb === 'move' ? HOUR.exec(D.rest) : null,
          t = time(hm),
          left = (hm ? D.rest.replace(hm[0], ' ') : D.rest).replace(VERB[verb], ' ').replace(FILLER, ' ');
        if (/[\p{L}\d]/u.test(left)) continue;
        // a town of the trip: the town
        if (!D.L.length && C().towns(T).some(b => C().latin(b.name) === C().latin(n))) return null;
        const W = C().which(T, n, {day: verb === 'move' && D.L.length < 2 ? null : (D.L[0] ?? null), today: now(), from: start}),
          op = W.one && make(verb, W.one.i, C().chosen(T.days[W.one.i], W.one), t, D.L);
        if (op) return {ops: [op]};
        if (W.list) return {pick: {verb: verb === 'remove' ? 'remove' : t && !D.L.length ? 'time' : 'move', day: W.list[0].i, t, to: verb === 'move' ? (D.L[0] ?? null) : null, said: n, list: slim(W.list), sure: !!W.sure}};
      }
      return null;
    }
    // the operations a text clearly asks for, or null. {ops} · {verb, day…}: understood, but not which stop
    function rules(q) {
      q = TCClock.h24(q);
      q = String(q || '')
        .trim()
        .replace(/[.!…]+$/, '');
      const f = fold(q);
      if (!A.T?.days.length || q.length > 160) return null;
      const whole = named(q);
      if (whole) return whole;
      if (ASKS.test(f) || (JUDGE.test(f) && !LANDS.test(f))) return null;
      const T = A.T,
        towns = C().towns(T).filter(b => !b.home);
      const bare = s => s.replace(FILLER, x => ' '.repeat(x.length)).replace(/[«»"'“”,.;:!()]/g, ' ');
      const cutOut = (s, m) => s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length);
      const town = s => {
        const W = s.trim();
        if (!W) return null;
        const L = towns.map(b => [b, C().fits(W, b.name)]).sort((a, b) => b[1] - a[1]);
        return L[0]?.[1] > 0.85 ? L[0][0] : null;
      };
      // nights in a town
      const nm = NIGHT.exec(f);
      if (nm) {
        const n = +nm[1] || NUM[nm[1]] || 0,
          rel = nm[2] || nm[3],
          minus = /(?:^|\s)[-−]$/.test(f.slice(0, nm.index)); // «add -2 nights» are two fewer
        let s = cutOut(f, nm);
        for (const k of ['remove', 'add', 'move']) s = s.replace(VERB[k], x => ' '.repeat(x.length));
        s = bare(s.replace(/(?<![\p{L}])(θελω|να|μεινω|μεινουμε|κατσω|εκει|want|stay|i|we|quiero|quedarme|ich|will|bleiben|voglio|restare)(?![\p{L}])/gu, x => ' '.repeat(x.length)));
        const b = town(s);
        if (b && n) {
          const less = minus || (rel && LESS.test(rel)) || (VERB.remove.test(f) && !rel);
          return {ops: [{op: 'nights', city: b.name, ...(minus || rel || VERB.remove.test(f) || VERB.add.test(f) ? {more: less ? -n : n} : {nights: n})}]};
        }
        const w = s.trim().split(/\s+/).filter(Boolean);
        if (!b && n && !minus && VERB.add.test(f) && w.length && w.length < 4 && !rel) {
          const at = s.indexOf(w[0]),
            end = s.lastIndexOf(w.at(-1)) + w.at(-1).length;
          return {ops: [{op: 'addCity', city: q.slice(at, end).trim(), nights: n}]};
        }
        return null;
      }
      // «three more countries»: which ones is worked out from the route
      const cm = LANDS.exec(f);
      if (cm) {
        const w = cutOut(f, cm).replace(/(?<![\p{L}])(θελω|να|προσθεσ\p{L}*|προσθετ\p{L}*|βαλε|βαλ\p{L}*|στο|ταξιδι|μου|σου|want|i|we|to|add|visit|the|trip|my|in|quiero|anade|anadir|al|viaje|ich|will|mochte|fuge|zur|reise|hinzu|voglio|aggiungi|aggiungere|viaggio|και|δω|επισκεφτω|παω|σε|η|ο|please|παρακαλω)(?![\p{L}])/gu, '').replace(/[^\p{L}\d]+/gu, '');
        if (!w) return {ops: [{op: 'addCountries', n: +(cm[1] || cm[2]) || NUM[cm[1] || cm[2]] || 1, nights: 2}]};
      }
      const D = days(q),
        day = D.L[0];
      if (CALM.test(f)) return D.L.length < 2 && f.split(/\s+/).length < 12 ? {ops: [{op: 'calm', day: (day ?? now()) + 1}]} : null;
      const verb = ['remove', 'add', 'move'].find(k => VERB[k].test(f));
      if (!verb) return null;
      let s = D.rest;
      const hm = verb === 'remove' ? null : HOUR.exec(s),
        t = time(hm);
      if (hm) s = cutOut(s, hm);
      s = bare(s.replace(VERB[verb], x => ' '.repeat(x.length)));
      const orig = () => {
        const w = s.trim().split(/\s+/);
        return w[0] ? q.slice(s.indexOf(w[0]), s.lastIndexOf(w.at(-1)) + w.at(-1).length).trim() : '';
      };
      if (verb === 'add') {
        const w = orig();
        // «ένα μουσείο» is a wish; «το Belvedere» is a place
        if (!w || w.split(/\s+/).length > 5 || !/^["«“]?[\p{Lu}]/u.test(w) || /πολ[ηε]|cit(y|ies)|ciudad|stadt|citta/.test(f)) return null;
        return {ops: [{op: 'add', day: (day ?? now()) + 1, stop: w, t}], maybeCity: day == null && !t};
      }
      if (verb === 'remove' && !D.L.length) {
        const b = town(s);
        if (b) return {ops: [{op: 'dropCity', city: b.name}]};
      }
      const nth = NTH.exec(f);
      if (nth) {
        const i = day ?? now(),
          x = T.days[i] && C().stops(T.days[i])[+nth[1] - 1];
        return x ? {ops: [make(verb, i, C().chosen(T.days[i], x), t, D.L)].filter(Boolean)} : null;
      }
      // which stop: on the day that was named, else on the open day, else anywhere
      // (a move names the day it goes to, not always the one it is on)
      const start = T.days.findIndex(d => d.date >= A.today()),
        find = w => (start < 0 ? {} : C().which(T, w, {day: verb === 'move' && D.L.length < 2 ? null : (day ?? null), today: now(), from: start}));
      let W = {};
      if (s.trim()) {
        W = find(orig());
        // «το Α και το Β»
        const parts =
          verb === 'remove' && !(W.one?.v >= 2)
            ? D.rest
                .replace(VERB.remove, ' ')
                .split(/(?<![\p{L}])(?:και|κι|and|y|und|e)(?![\p{L}])|,/u)
                .map(x => bare(x).trim())
                .filter(Boolean)
            : [];
        const X = parts.length > 1 ? parts.map(p => find(p).one) : [];
        if (X.length && X.every(Boolean)) return {ops: X.map(x => ({op: 'remove', day: x.i + 1, ...C().chosen(T.days[x.i], x)}))};
        if (W.one) {
          const o = make(verb, W.one.i, C().chosen(T.days[W.one.i], W.one), t, D.L);
          return o ? {ops: [o]} : null;
        }
        // a name that is nowhere in the trip, and a day for it: a new stop
        if (verb === 'move' && D.L.length === 1 && /^["«“]?\p{Lu}/u.test(orig()) && orig().split(/\s+/).length < 6 && !W.list)
          return {ops: [{op: 'add', day: day + 1, stop: orig(), t}]};
      }
      return {pick: {verb: verb === 'remove' ? 'remove' : t && D.L.length < 1 ? 'time' : 'move', day: Math.min(day != null && verb !== 'move' ? day : now(), T.days.length - 1), t, to: verb === 'move' ? day : null, said: orig(), ...(W.list ? {list: slim(W.list), sure: !!W.sure} : {})}};
    }
    const begins = t => A.short(t).split(/[–-]/)[0].trim();
    // what a list of stops keeps in the conversation
    const slim = L => L.map(x => ({day: x.i, name: x.name, label: x.label, t: begins(x.r.t), ...C().chosen(A.T.days[x.i], x)}));
    // a trip that has not started: «today» is the day that is open
    const now = () => A.curDay();
    function make(verb, i, name, t, L) {
      if (verb === 'remove') return {op: 'remove', day: i + 1, ...name};
      const to = L.length > 1 ? L[1] : L.length && L[0] !== i ? L[0] : null;
      if (to != null) return {op: 'move', day: i + 1, ...name, to: to + 1, t};
      return t ? {op: 'time', day: i + 1, ...name, t} : null;
    }

    // ---------- the AI: it names operations, nothing else
    // i18n-off
    const OPS = `When the user asks for a change of the trip, answer with "ops": the operations that make it. The app carries them out by itself: it finds real sights, meals, trains, places to sleep, dates, budget. So never write train times, prices, train numbers or bookings, and never say that something is done: nothing changes until the user presses a button.
Operations ("day" is the number of the day in the trip; names of stops exactly as in the trip):
{"op":"remove","day":2,"stop":"…"} take a stop out
{"op":"add","day":2,"stop":"one real existing place in that day's city, by its own name","t":"HH:MM or empty"}
{"op":"move","day":2,"stop":"…","to":4,"t":"HH:MM or empty"} to another day
{"op":"time","day":2,"stop":"…","t":"HH:MM"} another hour, same day
{"op":"calm","day":2} a more relaxed day
{"op":"nights","city":"…","nights":3} how many nights in a city of the trip (the new total)
{"op":"addCity","city":"English name of one real city","country":"two-letter code","nights":2,"where":"start, end, after:City, or empty when the user did not say"} 
{"op":"addCountries","n":3,"nights":2,"where":""} more countries when the user did not say which ones: the app picks the nearest to the route, so never ask which
{"op":"swap","day":2,"with":3} two whole days in the same city change places
{"op":"dropCity","city":"…"} for a country: one for each of its cities in the trip
{"op":"list","name":"name of a packing or to-do list","items":["…"]}
Rules: "t" of add and move stays empty unless the user said an hour. Countries or cities that the user named = one addCity for each, the best city to visit there, never a country or city that is already in it (they are listed below); 2 nights each unless they say. "A replaced by B" = remove + add. Rain or closed = remove the outdoor stops of that day and add indoor ones of the same city. "length": "longer" if they want more days, "same" if they want the same dates, otherwise "". If it cannot be done with these, "ops": [] and say in "reply" why, and what they can do instead.`;
    const DATA = `
{"op":"data","trip":{…}} only for what the user pasted or for things the other operations cannot do: stays [{"name","city","addr","phone","code","checkin","cost"}], tickets [{"title","when","code","note"}], lists [{"name","groups":[{"h","items":["…"]}]}], days [{"date","stay","ticket","wrong"}]. Copy facts exactly, never invent any.`;
    const ROWS = `
{"op":"rows","day":2,"rows":[{"t":"HH:MM","what":"…","how":"…"}]} only when the user wants a whole day written again: the complete day, its journeys exactly as they are.`;
    const FORM = `Answer ONLY with JSON: {"reply":"one or two short sentences in the language of the user's last message","ops":[…],"length":"","change":true} ("change": false when they did not ask for any change of the trip)`;
    // i18n-on
    // the trip in a few lines: no addresses, phones, codes, names of people or money
    function brief(max = 9000) {
      const T = A.T,
        L = C().towns(T),
        hide = s => (window.TCCodes ? window.TCCodes.hide(s) : s);
      const at = i => L.find(b => b.days.includes(i));
      const line = (d, i, k) => {
        const S = C()
            .stops(d)
            .map(x => x.r.t.slice(0, 5) + ' ' + hide(x.label).slice(0, 60))
            .slice(0, k),
          M = d.rows.filter(r => r.move && r.from && r.to && /train|flight|ferry|bus|car/.test(r.mode)).map(r => `${r.mode} ${r.from.name} → ${r.to.name}`);
        return `${i + 1}. ${d.date} ${at(i)?.name || ''}${M.length ? ` [${M.join('; ')}]` : ''}: ${S.join(' | ') || '-'}`;
      };
      for (const k of [12, 7, 4, 0]) {
        const s = `Today is ${T.days[now()].date}, day ${now() + 1}${T.days[now()].date === A.today() ? '' : ' (the day that is open in the app: the trip is not on now)'}. Countries already in the trip: ${[...new Set(L.map(b => b.land).filter(Boolean))].join(', ') || '?'}. Cities in order: ${L.filter(b => !b.home).map(b => `${b.name}${b.land ? ` (${b.land})` : ''} ${b.nights} nights`).join(', ')}.\n${T.days.map((d, i) => line(d, i, k)).join('\n')}`;
        if (s.length < max || !k) return s.slice(0, max);
      }
    }
    const parse = s => {
      const t = String(s || '').replace(/<think>[\s\S]*?<\/think>/g, '');
      for (const x of [t, t.replace(/^[^{]*/, '').replace(/[^}]*$/, '')])
        try {
          const j = JSON.parse(x.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''));
          if (j && typeof j === 'object') return j;
        } catch (e) {}
      return null;
    };
    // the older form of an answer, and small slips: {changes: {days: […]}}, a day by its number, a single operation
    function clean(j) {
      let O = Array.isArray(j?.ops) ? j.ops : j?.ops && typeof j.ops === 'object' ? [j.ops] : j?.op ? [j] : [];
      const ch = j?.changes,
        D = Array.isArray(ch) ? ch : Array.isArray(ch?.days) ? ch.days : [];
      O = O.concat(D.filter(d => Array.isArray(d?.rows)).map(d => ({...d, op: 'rows', day: d.day ?? d.date ?? d.n})));
      return {
        reply: String(j?.reply || '').slice(0, 6000),
        ops: O.filter(p => p && typeof p.op === 'string').map(p => ({...p, day: p.day ?? p.date})),
        len: ['longer', 'same'].includes(j?.length) ? j.length : '',
        change: j?.change !== false
      };
    }
    // extra: what was pasted (a document, a booking). turns: the last messages
    async function think(q, {extra = '', turns, onRetry} = {}) {
      const key = A.gkey(),
        sys = `You help a traveller change their trip inside an app. ${OPS}${key || extra || q.length > 300 ? DATA : ''}${key ? ROWS : ''}\n${FORM}\nTHE TRIP:\n${brief(key ? 24000 : 9000)}`,
        ask = async more => {
          const T0 = (turns?.length ? turns : [{role: 'user', content: q}]).slice(-6);
          const L = T0.map((m, i) => (i === T0.length - 1 ? {...m, content: q + (extra ? '\n\n' + extra : '') + more} : m));
          return key
            ? A.gemini('', {system: sys, own: true, temperature: 0.3, onRetry, contents: L.map(m => ({role: m.role === 'user' ? 'user' : 'model', parts: [{text: m.content}]}))})
            : TCAI.quick('', {system: sys, json: true, turns: L});
        };
      let out = await ask('');
      if (/^\W*off[\s_-]?topic\b/i.test(out)) return {off: true, ops: []};
      let j = parse(out);
      if (!j) j = parse((out = await ask('\n\n(JSON only.)')));
      if (!j) throw new Error(tr('Το AI δεν έδωσε απάντηση που να διαβάζεται. Δεν άλλαξε τίποτα.'));
      return clean(j);
    }

    // ---------- words → a message with its box: {text, chg}
    // chg: {st: 'ready' | 'need' | 'no' | 'pick' | 'done' | 'undone' | 'old', ops, len, …}
    async function propose(ops, len, on) {
      try {
        const x = await C().plan(ops, {len, on});
        if (x.need) return {st: 'need', ops: x.ops, need: x.need};
        return {st: 'ready', id: x.id, ops, len, view: x.view};
      } catch (e) {
        if (!e.why) window.TCLog?.log('change', e.message || String(e));
        const net = navigator.onLine === false;
        return {
          st: 'no',
          ops,
          len,
          why: e.why ? TCNet.why(e) : net ? tr('Χάθηκε η σύνδεση πριν τελειώσει. Δεν άλλαξε τίποτα.') : tr('Δεν ολοκληρώθηκε. Δεν άλλαξε τίποτα.'),
          fix: e.fix || '',
          again: !!e.again || !e.why,
          ...(e.pick != null ? {pick: {verb: ops[0]?.op === 'remove' ? 'remove' : 'move', day: e.pick, ...(e.list ? {list: slim(e.list)} : {})}} : {})
        };
      }
    }
    const LEAD = () => ({
      ready: tr('Να τι θα αλλάξει. Τίποτα δεν έχει αλλάξει ακόμα: γίνεται μόνο αν πατήσεις «Εφάρμοσε».'),
      need: tr('Πριν το φτιάξω, πες μου ένα πράγμα.'),
      pick: tr('Κατάλαβα ότι θέλεις αλλαγή, αλλά όχι σε ποια στάση. Διάλεξέ την.')
    });
    const said = c => (c.st === 'no' ? [c.why, c.fix].filter(Boolean).join(' ') : LEAD()[c.st]);
    const ask = (pick, noai) => ({text: pick.list ? (pick.list.length > 1 ? tr('Περισσότερες από μία στάσεις ταιριάζουν. Ποια εννοείς;') : tr('Αυτή τη στάση εννοείς;')) : said({st: 'pick'}), chg: {st: 'pick', pick}, ...(noai ? {noai: true} : {})});
    // o: {extra, turns, on, free: may the free AI be asked}
    async function answer(q, o = {}) {
      q = TCClock.h24(q);
      const on = o.on || (() => {}),
        online = navigator.onLine !== false,
        R = o.extra ? null : rules(q);
      // two or more that fit: only the traveller can tell, so no AI is asked
      if (R?.pick?.sure) return ask(R.pick, true);
      const ai = online && (A.gkey() || (await TCAI.allow(true)));
      if (R?.ops?.length && !(R.maybeCity && ai)) {
        const chg = await propose(R.ops, '', on);
        // a name the rules took for a stop may mean something else to the AI
        if (chg.st !== 'no' || !ai || chg.again) return {text: said(chg), chg};
      }
      if (!ai) {
        if (R?.pick && C().stops(A.T.days[R.pick.day]).length) return ask(R.pick, true);
        const chg = {
          st: 'no',
          why: online ? tr('Χωρίς AI δεν κατάλαβα την αλλαγή. Δεν άλλαξε τίποτα.') : tr('Χωρίς internet δεν κατάλαβα την αλλαγή. Δεν άλλαξε τίποτα.'),
          fix: tr('Γράψ’ την απλά: «βγάλε το …», «βάλε το … στις 16:00», «μετακίνησε το … στη μέρα 3», «πιο χαλαρή η μέρα 2».')
        };
        return {text: said(chg), chg, noai: true};
      }
      on(0.02, tr('Διαβάζω τι θέλεις…'));
      const own = J => {
        // an hour that nobody asked for is not an hour of the traveller
        if (!time(HOUR.exec(fold(q)))) J.ops.forEach(p => /^(add|move)$/.test(p.op) && (p.t = ''));
        // nor is a place in the route, or more days: without a word about them the route decides, and the traveller is asked
        const w = fold([q, ...(o.turns || []).filter(m => m.role === 'user').map(m => m.content)].join(' '));
        if (!WHERE.test(w)) J.ops.forEach(p => /^addC/.test(p.op) && (p.where = ''));
        if (!DAYS.test(w)) J.len = '';
        // «the Science Museum» is not the Museum of Art: a general word is not a name
        if (R?.pick?.said)
          J.ops = J.ops.filter(p => {
            const keep = v => (v || (J.cut = true), v);
            if (!/^(remove|move|time)$/.test(p.op)) return true;
            try {
              return keep(!C().other(A.T, R.pick.said, C().stopOf(A.T, p)));
            } catch (e) {
              return true;
            }
          });
        return J;
      };
      const J = own(await think(q, o));
      if (J.off) return {off: true};
      if (!J.ops.length && R?.pick?.said && J.cut) return ask(R.pick);
      if (!J.ops.length && !J.change && honest(J.reply)) return {text: honest(J.reply)}; // it was a question
      const r = await from(J, on);
      if (r.chg.st !== 'no' || !J.ops.length || r.chg.again) return r;
      // it named something that cannot be done (a town that is there already, a stop of another day): once more, with the reason
      on(0.04, tr('Το κοιτάζω ξανά…'));
      const J2 = own(
        await think(q, {...o, extra: `${o.extra ? o.extra + '\n\n' : ''}(Your operations ${JSON.stringify(J.ops).slice(0, 1500)} did not work: ${r.chg.why} ${r.chg.fix} Answer again with the full corrected list, or with "ops": [] when what the user asked is impossible.)`}).catch(() => ({ops: []}))
      );
      if (!J2.ops.length || JSON.stringify(J2.ops) === JSON.stringify(J.ops)) return r;
      const r2 = await from(J2, on);
      return r2.chg.st === 'no' ? r : r2;
    }
    // i18n-off
    const WHERE =
        /τελοσ|τελευται|αρχη|αρχισ|ξεκιν|μετα |υστερα|πριν|πρωτ|αναμεσα|\b(end|last|final|start|begin|first|after|before|between|then|fin(al)?|ultim[oa]|principio|empez|comenz|inicio|primer[oa]?|despues|antes|entre|ende|zuletzt|anfang|beginn|zuerst|nach|danach|vor|zwischen|fine|inizi|prim[oa]|dopo|tra|fra)/,
      DAYS =
        /μερεσ|μερα|ημερ|νυχτ|διαρκεια|μεγαλυτερ|παρατειν|\b(days?|nights?|dates?|long|short|extend|weeks?|dias?|noches?|fechas?|semanas?|larg|alarg|tag|nacht|nachte|datum|woche|lang|verlanger|giorn|nott|date|settiman|lung|allung)/;
    // i18n-on
    // what the AI answered → a message. A claim that something was done is never shown as it is
    // i18n-off
    const DONE =
      /(αφαιρεσα|αφαιρεθηκε|εβγαλα|προσθεσα|προστεθηκε|αλλαξα|αλλαξε|μετακινησα|ετοιμο|εγινε|\bi(['’]ve| have)? (removed|added|moved|changed|updated|replaced|rescheduled|adjusted)|has been|have been|\bdone\b|he (quitado|anadido|movido|cambiado)|(habe|wurde)[^.!?]*(entfernt|hinzugefugt|verschoben|geandert)|ho (tolto|rimosso|aggiunto|spostato|cambiato))/;
    // i18n-on
    const honest = t =>
      String(t || '')
        .split('\n')
        .map(l =>
          l
            .split(/(?<=[.!?])\s+/)
            .filter(x => !DONE.test(fold(x)))
            .join(' ')
        )
        .join('\n')
        .trim();
    async function from(J, on) {
      if (J.ops.length) {
        const chg = await propose(J.ops, J.len, on);
        return {text: said(chg), chg};
      }
      const t = honest(J.reply),
        chg = {st: 'no', why: t || tr('Δεν βρήκα πώς να το κάνω.'), fix: tr('Δεν άλλαξε τίποτα.')};
      return {text: said(chg), chg};
    }

    // long work: the line under the header and the place that waits say what is being done
    const work = (fn, tell, href) =>
      TCNet.run(
        tr('Ετοιμάζω την αλλαγή'),
        p =>
          fn((v, a = '', b = '') => {
            const t = [a, b].filter(Boolean).join(' · ');
            p(v, t);
            tell?.(t, v);
          }),
        {quiet: true, href}
      );

    // ---------- the box
    const holds = {}; // where a box lives: {get(i), set(i, message), draw()}
    const btn = (k, l, pri, net) => `<button class="btn${pri ? ' pri' : ''}" type="button" data-chg="${k}"${net ? ' data-net' : ''}>${l}</button>`;
    const sign = {'+': tr('μπαίνει'), '−': tr('βγαίνει'), '~': tr('αλλάζει')};
    const rowsHtml = L =>
      `<table class="mini chr">${L.map(([s, t, n, x]) => `<tr class="${s === '+' ? 'in' : s === '−' ? 'out' : 'ch'}"><td><i aria-label="${sign[s]}">${s}</i></td><td>${s === '~' && x && t ? `<s>${A.esc(t)}</s><br>${A.esc(x)}` : A.esc(t)}</td><td>${A.esc(n)}${s === '~' && x && !t ? ` ${A.esc(x)}` : ''}</td></tr>`).join('')}</table>`;
    function viewHtml(V) {
      if (!V) return '';
      const K = {new: tr('νέα μέρα'), changed: tr('αλλάζει'), gone: tr('βγαίνει')},
        few = V.items.length < 3;
      return [
        V.more.length
          ? `<dl class="chm">${V.more.map(([h, a, b]) => `<div><dt>${A.esc(h)}</dt><dd><s>${A.esc(a)}</s><b>${A.esc(b)}</b></dd></div>`).join('')}</dl>`
          : '',
        V.items
          .map(
            x =>
              `<details class="chd ${x.kind}"${few ? ' open' : ''}><summary><span><small>${x.kind === 'gone' ? '' : `${tr('Μέρα')} ${x.n} · `}${A.wd(x.date)} ${A.dm(x.date)}${x.was ? ` (${tr('ήταν')} ${A.dm(x.was)})` : ''} · <em>${K[x.kind]}</em></small>${A.odText(x.title, A.esc, true)}</span></summary>${rowsHtml(x.rows)}</details>`
          )
          .join(''),
        V.moved.length
          ? `<details class="chd"><summary><span><small>${tr('Ίδιες μέρες, άλλη ημερομηνία')}</small>${V.moved.length} ${V.moved.length === 1 ? tr('μέρα') : tr('μέρες')}</span></summary><table class="mini">${V.moved.map(([a, b, t]) => `<tr><td>${A.dm(a)}</td><td>→ <b>${A.dm(b)}</b> ${A.esc(t)}</td></tr>`).join('')}</table></details>`
          : '',
        V.other ? `<p>${tr('Αλλάζουν μικρές λεπτομέρειες του ταξιδιού.')}</p>` : '',
        V.notes.length ? `<h4>${tr('Να ξέρεις')}</h4><ul class="chn">${V.notes.map(n => `<li>${A.esc(n)}</li>`).join('')}</ul>` : '',
        V.open.length
          ? `<h4>${tr('Μένει ανοιχτό')}</h4><ul class="chn">${V.open.map(o => `<li class="${o.lvl}">${o.date ? A.dm(o.date) + ': ' : ''}${A.esc(o.what)}${o.why ? `<small>${A.esc(o.why)}</small>` : ''}</li>`).join('')}</ul>`
          : V.items.length
            ? `<p class="muted">${tr('Ο έλεγχος πλάνου δεν βρήκε νέο πρόβλημα.')}</p>`
            : ''
      ].join('');
    }
    function pickHtml(p) {
      const d = A.T.days[p.day];
      if (!d) return '';
      const S = C().stops(d),
        L = p.list;
      const step = (n, l) => `<button type="button" class="btn small" data-chg="day${n}" aria-label="${l}" ${A.T.days[p.day + n] ? '' : 'disabled'}>${n < 0 ? '‹' : '›'}</button>`;
      const which = L
        ? `<div class="chs" role="group">${L.map(x => `<button type="button" data-chg="stop" data-v="${A.esc(x.name)}" data-d="${x.day}"${x.at ? ` data-at="${A.esc(x.at)}"` : ''} aria-pressed="${p.stop === x.name && p.day === x.day}"><b>${A.esc(x.t)}</b><span>${A.esc(x.label)}<small>${tr('Μέρα')} ${x.day + 1} · ${A.wd(A.T.days[x.day]?.date)} ${A.dm(A.T.days[x.day]?.date)}</small></span></button>`).join('')}</div><div class="btns">${btn('other', tr('Άλλη στάση'))}</div>`
        : '';
      return `${which || `<div class="chday">${step(-1, tr('Προηγούμενη μέρα'))}<span><small>${tr('Μέρα')} ${p.day + 1} · ${A.wd(d.date)} ${A.dm(d.date)}</small>${A.odText(plain(d.title), A.esc, true)}</span>${step(1, tr('Επόμενη μέρα'))}</div>
        <div class="chs" role="group">${S.map(x => `<button type="button" data-chg="stop" data-v="${A.esc(x.name)}" data-at="${A.esc(plain(x.r.t))}" aria-pressed="${p.stop === x.name && (p.at == null || p.at === plain(x.r.t))}"><b>${A.esc(begins(x.r.t))}</b><span>${A.esc(x.label)}</span></button>`).join('') || `<p class="muted">${tr('Αυτή η μέρα δεν έχει στάσεις που αλλάζουν από εδώ.')}</p>`}</div>`}
        ${
          p.verb === 'remove'
            ? ''
            : `<div class="g2"><label class="fl"><span>${tr('Σε ποια μέρα')}</span><select data-chgf="to">${A.T.days.map((x, i) => `<option value="${i}" ${(p.to ?? p.day) === i ? 'selected' : ''}>${tr('Μέρα')} ${i + 1} · ${A.dm(x.date)}</option>`).join('')}</select></label><label class="fl"><span>${tr('Τι ώρα')}</span><input type="time" data-chgf="t" value="${p.t || ''}"></label></div>`
        }`;
    }
    // k: whose box («ask», «add»), i: which one
    function box(k, i, c) {
      if (!c) return '';
      let h = '';
      if (c.st === 'ready') {
        const cur = C().current();
        h = `${viewHtml(c.view)}<div class="btns">${cur?.id === c.id ? btn('apply', tr('Εφάρμοσε'), true) + btn('drop', tr('Όχι, άσ’ το')) : `<p class="muted">${tr('Παλιά πρόταση.')}</p>` + btn('redo', tr('Φτιάξ’ την ξανά'))}</div>`;
      } else if (c.st === 'need') {
        const n = c.need,
          d = Math.abs(n.net);
        h = `<p><b>${
          n.net > 0
            ? trn(d, tr('Χρειάζεται {n} νύχτα παραπάνω. Από πού;'), tr('Χρειάζονται {n} νύχτες παραπάνω. Από πού;'))
            : trn(d, tr('Περισσεύει {n} νύχτα. Τι να κάνω;'), tr('Περισσεύουν {n} νύχτες. Τι να κάνω;'))
        }</b></p>${n.names?.length ? `<p>${fill(tr('Μπαίνουν: {x}.'), {x: A.esc(n.names.join(', '))})} ${tr('Αν θέλεις άλλες πόλεις, γράψε τες με το όνομά τους.')}</p>` : ''}<div class="chq"><button type="button" data-chg="longer"><b>${n.net > 0 ? tr('Περισσότερες μέρες') : tr('Πιο μικρό ταξίδι')}</b><small>${fill(tr('Τελειώνει {a} αντί για {b}.'), {a: A.dm(n.end), b: A.dm(n.was)})}</small></button>${
          n.same
            ? `<button type="button" data-chg="same"><b>${n.net > 0 ? tr('Λιγότερες νύχτες αλλού') : tr('Περισσότερες νύχτες αλλού')}</b><small>${tr('Ίδιες ημερομηνίες.')} ${n.same.map(x => `${A.esc(x.name)} ${x.a} → ${x.b}`).join(', ')}.</small></button>`
            : `<p class="muted">${tr('Στις ίδιες ημερομηνίες δεν χωράνε: οι άλλες πόλεις έχουν ήδη από μία νύχτα.')}</p>`
        }</div>`;
      } else if (c.st === 'pick') h = pickHtml(c.pick) + `<div class="btns">${c.pick.verb === 'remove' ? '' : btn('pickgo', tr('Δες την αλλαγή'), true)}<a class="btn" href="#edit">${tr('Άλλαξέ το μόνος σου')}</a></div>`;
      else if (c.st === 'no')
        h = `<div class="btns">${c.again ? btn('redo', tr('Δοκίμασε ξανά'), true) : ''}${c.pick ? btn('topick', tr('Διάλεξε στάση')) : ''}<a class="btn" href="#edit">${tr('Άλλαξέ το μόνος σου')}</a></div>`;
      else if (c.st === 'done')
        h = `<p><b class="okt">${A.mark()}${tr('Εφαρμόστηκε')}</b></p>${c.view ? viewHtml(c.view) : ''}<div class="btns">${C().canUndo(c.id) ? btn('undo', tr('Αναίρεση')) : ''}<a class="btn" href="#check">${tr('Έλεγχος πλάνου')}</a><a class="btn" href="#map">${tr('Χάρτης')}</a></div>`;
      else if (c.st === 'undone') h = `<p class="muted">${tr('Αναιρέθηκε: το ταξίδι είναι όπως πριν.')}</p>`;
      else if (c.st === 'old') h = `<p class="muted">${tr('Δεν εφαρμόστηκε.')}</p>`;
      return `<div class="chg" data-chgk="${k}" data-chgi="${i}">${/ready|done/.test(c.st) ? `<small>${tr('Πριν → μετά')}</small>` : ''}${h}</div>`;
    }
    let working = false;
    async function redo(H, i, m, ops, len) {
      if (working) return;
      working = true;
      const chg = await H.work(on => propose(ops, len, on)).finally(() => (working = false));
      H.set(i, {...m, text: said(chg), chg});
      H.draw();
    }
    async function act(t) {
      const el = t.closest('[data-chgk]'),
        H = holds[el?.dataset.chgk],
        i = +el?.dataset.chgi,
        m = H?.get(i),
        c = m?.chg;
      if (!c || working) return;
      const a = t.dataset.chg,
        put = (x, text) => {
          H.set(i, {...m, text: text ?? m.text, chg: {...c, ...x}});
          H.draw();
        };
      if (a === 'apply') {
        let r;
        try {
          r = C().apply(c.id);
        } catch (e) {
          return A.toast(TCNet.why(e));
        }
        if (r === 'stale') {
          A.toast(tr('Το ταξίδι άλλαξε στο μεταξύ: φτιάχνω την πρόταση ξανά.'));
          return redo(H, i, m, c.ops, c.len);
        }
        put({st: 'done'}, tr('Έγινε. Το ταξίδι άλλαξε όπως το είδες.'));
        A.done(tr('Το πρόγραμμα άλλαξε'), {label: tr('Αναίρεση'), run: () => back(H, i, c)});
      } else if (a === 'undo') back(H, i, c);
      else if (a === 'drop') put({st: 'old', view: null}, tr('Εντάξει, δεν άλλαξα τίποτα.'));
      else if (a === 'redo') redo(H, i, m, c.ops, c.len);
      else if (a === 'longer' || a === 'same') redo(H, i, m, c.ops, a);
      else if (a === 'topick') put({st: 'pick'}, ask(c.pick).text);
      else if (a === 'other') put({pick: {...c.pick, list: null, stop: ''}}, said({st: 'pick'}));
      else if (a === 'day-1' || a === 'day1') put({pick: {...c.pick, day: c.pick.day + (a === 'day1' ? 1 : -1), stop: ''}});
      else if (a === 'stop') {
        const day = +(t.dataset.d ?? c.pick.day),
          d = A.T.days[day],
          at = t.dataset.at && d && C().stops(d).filter(x => x.name === t.dataset.v).length > 1 ? {at: t.dataset.at} : {};
        if (c.pick.verb === 'remove') return redo(H, i, m, [{op: 'remove', day: day + 1, stop: t.dataset.v, ...at}], '');
        put({pick: {...c.pick, day, stop: t.dataset.v, at: at.at}});
      } else if (a === 'pickgo') {
        const p = c.pick,
          v = f => el.querySelector(`[data-chgf=${f}]`)?.value || '',
          to = +v('to'),
          tm = v('t');
        if (!p.stop) return A.toast(tr('Διάλεξε πρώτα μια στάση.'));
        if (to === p.day && !tm) return A.toast(tr('Διάλεξε άλλη μέρα ή ώρα.'));
        const at = p.at ? {at: p.at} : {};
        redo(H, i, m, [to === p.day ? {op: 'time', day: p.day + 1, stop: p.stop, ...at, t: tm} : {op: 'move', day: p.day + 1, stop: p.stop, ...at, to: to + 1, t: tm}], '');
      }
    }
    async function back(H, i, c) {
      if (!(await C().undo(c.id))) return;
      const m = H.get(i);
      if (m?.chg?.id === c.id) H.set(i, {...m, text: tr('Το πήρα πίσω.'), chg: {...m.chg, st: 'undone', view: null}});
      H.draw();
      A.toast(tr('Αναιρέθηκε'));
    }

    // the days (from 0, only those of the trip) and the hour that a text names, for a question
    const when = q => {
      const D = days(TCClock.h24(q));
      return {L: D.L.filter(i => A.T.days[i]), t: time(HOUR.exec(D.rest))};
    };
    window.TCSay = {rules, when, propose, said: c => said(c), answer, from, clean, parse, honest, box, hold: (k, h) => (holds[k] = h), OPS, DATA, ROWS, work};
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          const f = e.target.dataset?.chgf,
            el = f && e.target.closest('[data-chgk]'),
            H = holds[el?.dataset.chgk],
            m = H?.get(+el.dataset.chgi);
          if (!m?.chg?.pick) return;
          m.chg.pick[f] = f === 'to' ? +e.target.value : e.target.value;
          H.set(+el.dataset.chgi, m);
        });
      },
      click(t, ds) {
        if (ds.chg == null) return false;
        act(t);
        return true;
      },
      _test: {rules, brief, clean, honest, think}
    };
  })()
);

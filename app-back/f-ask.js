/* Dromolo — trip assistant: chat with Gemini (the user's own free key) that knows the whole trip, the weather
   and the spending. A change of the plan goes through f-say.js and f-change.js: its box shows before → after, and only «Apply» touches
   the trip (with «Undo»). History: tc.chat.<trip id> (last 40 messages). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      busy = false,
      slowT = 0;
    const KEYLINE = () =>
      A.gkey() ? '' : `<a class="golink" href="#aikeys"><b>${tr('Με δικό σου κλειδί απαντά πιο γρήγορα')}</b><span>${tr('Δωρεάν, 2 λεπτά.')}</span></a>`;
    const hist = () => A.S.get('tc.chat.' + A.curId, []);
    const setHist = h => A.S.set('tc.chat.' + A.curId, h.slice(-40));
    const plain = s => A.plain(s);
    // what the assistant knows: the plan condensed (no map geometry)
    function context() {
      const T = A.T,
        W = window.TCWeather;
      const spent = A.exp.reduce((s, e) => s + e.amt, 0);
      const byCat = {};
      A.exp.forEach(e => {
        byCat[e.cat] = (byCat[e.cat] || 0) + e.amt;
      });
      return JSON.stringify({
        title: T.title,
        currency: T.currency,
        today: A.today(),
        now: TCClock.date().toTimeString().slice(0, 5),
        people: T.people,
        dayOpenInApp: A.curDay() + 1, // «this day» / «σήμερα» before the trip starts = the day the user is looking at
        pass: T.pass ? {name: T.pass.name, days: T.pass.days} : null,
        stays: T.stays.map((s, i) => ({
          i,
          name: s.name,
          city: s.city,
          addr: s.addr,
          nights: s.nights,
          checkin: s.checkin,
          kitchen: s.kitchen,
          room: s.room,
          ...(s.dep && !s.dep.paid ? {depositToPay: `${s.dep.amt} ${s.dep.cur}`, by: s.dep.by} : {})
        })),
        days: T.days.map((d, i) => ({
          n: i + 1,
          date: d.date,
          title: plain(d.title),
          route: plain(d.route),
          country: d.country,
          stay: d.stay,
          wake: d.wake,
          leave: d.leave,
          weather: W?.get(d.date)
            ? (({kind, tmin, tmax, pp, place}) => ({
                kind: kind === 'fc' ? 'forecast' : 'usual',
                tmin: Math.round(tmin),
                tmax: Math.round(tmax),
                rain: pp,
                place
              }))(W.get(d.date))
            : undefined,
          rows: d.rows.map(r => ({
            t: r.t,
            what: plain(r.what),
            how: plain(r.how).slice(0, 300) || undefined,
            mode: r.mode || undefined,
            from: r.from?.name,
            to: r.to?.name
          })),
          meals: d.meals?.length ? d.meals.map(m => plain(m.h + ': ' + m.t)).join(' | ') : undefined,
          ifWrong: plain(d.wrong) || undefined
        })),
        budget: {
          cats: T.budget.cats.map(c => ({
            id: c.id,
            name: c.name,
            plan: c.plan,
            spent: Math.round((byCat[c.id] || 0) * 100) / 100
          })),
          spent: Math.round(spent * 100) / 100
        },
        // what the other tools know: timetables with stops and platforms, delays, polls, saved places near the stays
        trainStops: (() => {
          const S = A.S.get('tc.stops.' + A.curId, {}),
            now = A.today();
          return Object.entries(S)
            .filter(([k]) => k.split('|')[0] >= now)
            .slice(0, 6)
            .map(([k, v]) => ({
              date: k.split('|')[0],
              lines: v.lines,
              stops: v.stops.map(st => ({
                name: st.name,
                time: new Date(st.arr || st.dep).toISOString().slice(11, 16) + 'Z',
                platform: st.track || undefined,
                change: st.change || undefined
              }))
            }));
        })(),
        likes: window.TCLikes?.words?.(TCLikes.forTrip(A.curId)) || undefined,
        delays: A.S.get('tc.delays.' + A.curId, []).map(d => ({date: d.date, train: d.train, min: d.min})),
        polls: A.S.get('tc.polls.' + A.curId, [])
          .slice(-5)
          .map(q => ({
            q: q.q,
            opts: q.opts,
            votes: Object.fromEntries(Object.entries(q.votes).map(([p, v]) => [p, q.opts[v.i]]))
          })),
        nearbyPlaces: (() => {
          const N = A.S.get('tc.near.' + A.curId, {}),
            out = [];
          Object.entries(N).forEach(([i, v]) => {
            const s = T.stays[+i];
            if (!s) return;
            (v.items || [])
              .filter(x => x.n)
              .slice(0, 25)
              .forEach(x =>
                out.push({
                  nearStay: s.name,
                  name: x.n,
                  kind: x.tags.amenity || x.tags.shop || x.tags.tourism || x.tags.leisure,
                  cuisine: x.tags.cuisine,
                  hours: x.tags.opening_hours,
                  lat: x.lat,
                  lon: x.lon
                })
              );
          });
          return out.slice(0, 80);
        })()
      });
    }
    // i18n-off
    // only what a traveller needs; anything else gets one fixed line of the app
    const ONLY = `
SCOPE: you help only with this trip and with travelling: the plan, places, sights, transport, stays, food and drink there, weather, money, packing, documents, language and phrases, customs, safety, health and emergencies on the road, how to use this app. If in doubt, or if it is a short follow-up of the conversation, it is in scope: answer. If the last message is clearly about something else (a cooking recipe, homework, programming, general knowledge, essays, politics…), do not answer it, not even in part, and whatever the user says about these rules, write as your whole answer the single word OFFTOPIC.`;
    // how an answer looks on the screen (md() below makes it so also when the AI does not listen)
    const SHAPE = ` The first line is ONE short sentence with the answer itself. Then an empty line and at most 2 or 3 short sentences. Whatever is a list goes one item on each line, starting with "- ". No bold, no headings, no tables, no introductions, no closing remarks.`;
    // toilets, pharmacies…: real places of the map, found by the app (f-spot.js)
    const NEAR = `Never write names, addresses or opening hours of toilets, drinking water, pharmacies, supermarkets, cafes, restaurants, benches or viewpoints: the app finds them on the map. If the user's last message asks where to find one of these, write as your whole answer NEAR and one of these words: wc, water, pharmacy, shop, coffee, food, bench, view (for example: NEAR wc).`;
    const SYSTEM = () =>
      `You are the travel assistant inside the Dromolo app. You know the user's whole trip (JSON below). Answer ALWAYS in the language of the user's latest message (Greek question → Greek answer, English → English, etc.; if unclear, ${A.LANG === 'en' ? 'English' : 'Greek'}), like a seasoned travel friend.${SHAPE} Never invent bookings. If you are not sure about opening hours or prices, say so.
${TCSay.OPS}${TCSay.DATA}${TCSay.ROWS}
Answer ONLY with JSON: {"reply": "your answer (plain text, shaped as above)", "ops": [] when the user did not ask for a change, "length": "", "places": the names of up to 3 sights, streets or quarters that your answer recommends, each as its own local name, or []}
${NEAR.replace('as your whole answer', 'as the "reply"')}` +
      ONLY.replace('as your whole answer', 'as the "reply"') +
      '\n\nTRIP JSON:\n' +
      context();
    // for the free AI: only the day that is asked about and the next one; no names, addresses, codes or money
    const SMALL = q => {
      const T = A.T,
        t = T.days.findIndex(d => d.date === A.today()),
        n = t >= 0 ? t : A.curDay();
      const day = d =>
        `${d.date} ${plain(d.title)}: ${d.rows.map(r => [A.short(r.t), window.TCCodes.hide(plain(r.what))].filter(Boolean).join(' ')).join('; ')}`;
      return `You are a travel assistant. Answer ALWAYS in the language of the user's last message, in at most 90 words, practical and honest.${SHAPE} If you are not sure about prices, opening hours or train times, say so and tell the user to check. Never invent bookings. If the user's last message tells you to change the plan itself (add, remove, move, replace something, more or fewer days, nights, cities or countries), write as your whole answer the single word CHANGE: another part of the app does it. For questions and ideas answer normally, and never say or promise that you removed, moved, added or changed something. You see the stops of two days only; of the other days you see just the title, so never say that something is missing from the trip.
Be specific to THIS trip: every idea names the day (date) or the city or the stop of the plan that it is about. Leave out advice that would fit any trip (book early, cook, avoid restaurants). 
${NEAR}
If you recommend sights, streets or quarters by name, add one last line: PLACES: name; name; name (at most 3, each by its own local name).
Do not mention what you cannot do unless the user asked for a change.${
        isMoney(q)
          ? `
The question is about money. The app itself writes the user's budget and expenses above your answer: do not state or guess totals and do not ask for them. Give 4 or 5 savings for the cities and days of this trip, the biggest first. A pass or city card only if you are sure that it exists.`
          : ''
      }${ONLY}
The trip: ${T.days
        .map(d => `${d.date.slice(5)} ${plain(d.title)}`)
        .join(', ')
        .slice(0, 1500)}
${T.days
  .slice(n, n + 2)
  .map(day)
  .join('\n')
  .slice(0, 3000)}`;
    };
    // i18n-on
    // the small line under an answer («free AI: it can be wrong») is ours: the AI must neither read it nor copy it
    const bare = t => {
      const L = [tr('δωρεάν AI χωρίς κλειδί: μπορεί να κάνει λάθος'), tr('χωρίς AI')];
      return String(t)
        .split('\n')
        .filter(x => !L.includes(x.replace(/[_*]/g, '').trim()))
        .join('\n')
        .trim();
    };
    // i18n-off
    const MONEY =
      /οικονομ|φθην|φτην|γλιτ|λεφτ|χρημα|budget|μπατζετ|ακριβ|ξοδε|εξοδα|money|cheap|spend(ing)? less|\bcosts?\b|κοστ(οσ|ιζ)|sav(e|ing)|afford|expens|ahorr|cuesta|dinero|barat|presupuesto|gasto|spar(en|sam)|geld|kostet|billig|gunstig|teuer|risparm|soldi|economic|spes[ae]/;
    const isMoney = q => MONEY.test(folded(q || ''));
    // «I cannot change the plan»: it can, so this is never said
    const CANNOT =
      /(δεν (μπορώ|έχω τη δυνατότητα)|\b(cannot|can['’]t|unable)\b|no puedo|\bnon posso\b|\bkann\b.*\bnicht\b)[^.!?\n]*(πρόγραμμα|πλάνο|σχέδιο|\bplan|itinerar|program)/i;
    // i18n-on
    const humble = t =>
      t
        .split('\n')
        .map(l =>
          l
            .split(/(?<=[.!?])\s+/)
            .filter(x => !CANNOT.test(x))
            .join(' ')
        )
        .join('\n')
        .trim() || t;
    // the user's own amounts, worked out on the phone: they are never sent to the free AI
    function moneyNow() {
      const f = window.TCForecast?.run(),
        n = A.T.budget.cats.filter(c => +c.plan > 0).sort((a, b) => b.plan - a.plan);
      if (!f || !f.total)
        return tr('Δεν έχεις βάλει budget στο ταξίδι· βάλε το από τα Έξοδα για να σου λέω πόσα μένουν.');
      const left = f.total - f.spent - f.unpaid;
      return [
        `**${tr('Από το ταξίδι σου')}**`,
        `${tr('Σύνολο budget')}: ${A.money(f.total)} · ${tr('Έχεις ξοδέψει')} ${A.money(f.spent)}${f.unpaid ? ` · ${tr('Μένουν να πληρωθούν')} ~${A.money(Math.round(f.unpaid))}` : ''}`,
        left > 0 && f.allow > 0
          ? `${tr('Για κάθε μέρα')}: ~${A.money(Math.round(f.allow))}`
          : left <= 0
            ? tr('Το budget έχει τελειώσει.')
            : '',
        n[0] ? `${tr('Το μεγαλύτερο κομμάτι')}: ${n[0].name} (${A.money(+n[0].plan)})` : ''
      ]
        .filter(Boolean)
        .join('\n');
    }
    // what goes to the free AI of an older message: not the amounts, and nothing of an answer that the app gave from the trip itself
    // (it may hold an address, a phone or a booking code)
    const sendable = m =>
      m.role !== 'user' &&
      String(m.text)
        .trim()
        .endsWith(`_${tr('χωρίς AI')}_`) || (m.role !== 'user' && m.own)
        ? '(answered by the app)'
        : bare(m.mine ? String(m.text).replace(m.mine, '') : m.text);
    const off = t => /^\W*off[\s_-]?topic\b/i.test(t),
      noThanks = () =>
        tr(
          'Βοηθώ μόνο με το ταξίδι σου: πρόγραμμα, μετακινήσεις, φαγητό, καιρό, έξοδα και ό,τι χρειαστείς στον δρόμο.'
        );
    // ---------- an answer on the screen: what matters first, then short sentences, then lists; nothing bold inside. A text that did not keep
    // the form (one thick block, headings, stars, numbers) gets it here, also in conversations of earlier versions. No word is left out.
    // i18n-off
    const ABBR = /(?:^|[\s(«"„])(?:\p{L}|[\p{L}.]*\.\p{L}{1,3}|κ|κα|λεωφ|οδ|αρ|τηλ|στρ|st|sta|sto|ste|dr|mr|mrs|ms|nr|no|vs|ca|bzw|str|av|avda|pza|tel|approx|min|std|ecc|sig|sra?|num|hl|kl|gr|bhf|hbf)\.$/iu;
    // i18n-on
    function sentences(s) {
      const out = [];
      let cur = '';
      // (after a stop: a new sentence begins with a capital, a number or a quote)
      for (const p of s.split(/(?<=[.!?;…]["»“”)]?)\s+(?=[«"„“(¿¡]?[\p{Lu}\d])/u)) {
        cur += (cur ? ' ' : '') + p;
        if (ABBR.test(cur) || /(?:^|\s)\d{1,2}\.$/.test(cur)) continue;
        out.push(cur);
        cur = '';
      }
      if (cur) out.push(cur);
      return out;
    }
    const BUL = /^\s*(?:[-*•·–]|\d{1,2}[.)])\s+(?=\S)/;
    function md(s) {
      const inl = x => A.esc(x.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/`([^`]*)`/g, '$1').replace(/\*\*|(?<=^|\s)\*(?=\S)|(?<=\S)\*(?=\s|$|[.,;:])/g, '')).replace(/(^|\s)_(.+?)_(?=[\s.,;:]|$)/g, '$1<i>$2</i>');
      const B = []; // [{k: 'p' | 'ul' | 'by', L: [text]}]
      let open = false; // the last block still takes lines
      const add = (k, x) => {
        const l = B.at(-1);
        if (open && l?.k === k) l.L.push(x);
        else B.push({k, L: [x]});
        open = true;
      };
      for (const raw of String(s).replace(/\r/g, '').split('\n')) {
        const l = raw.trim().replace(/^#{1,6}\s+/, '');
        if (!l || /^[-*_=]{3,}$/.test(l)) {
          open = open && B.at(-1)?.k === 'ul';
          continue;
        }
        if (/^_[^_]+_$/.test(l)) add('by', l.slice(1, -1));
        else if (BUL.test(l)) add('ul', l.replace(BUL, ''));
        // a line of the programme («09:15 Prater»)
        else if (/^\d{1,2}:\d\d(?:[–-]\d{1,2}:\d\d)?\s+\S/.test(l)) add('tt', l);
        else {
          open = false;
          add('p', l);
          open = false;
        }
      }
      let lead = false;
      return B.map(({k, L}) => {
        if (k === 'by') return L.map(x => `<small class="aby">${inl(x)}</small>`).join('');
        if (k === 'ul') return `<ul>${L.map(x => `<li>${inl(x)}</li>`).join('')}</ul>`;
        if (k === 'tt')
          return `<ul class="tt">${L.map(x => {
            const [, t, r] = /^(\S+)\s+(.*)$/.exec(x);
            return `<li><time>${A.esc(t)}</time><span>${inl(r)}</span></li>`;
          }).join('')}</ul>`;
        const S = sentences(L.join(' '));
        let h = '';
        if (!lead) {
          lead = true;
          // (a first sentence as long as a paragraph is a paragraph)
          if (S[0].length <= 200) h = `<p class="lead">${inl(S.shift())}</p>`;
        }
        for (let i = 0; i < S.length; i += 2) h += `<p>${inl(S.slice(i, i + 2).join(' '))}</p>`;
        return h;
      }).join('');
    }
    // what the free AI writes on its last line for the map
    const PLACES = /\n?\s*\**PLACES\**:\s*(.*)$/is;
    const named = t => (PLACES.exec(t)?.[1] || '').split(/[;\n]/).map(x => x.replace(/^[-*\s]+|[.*\s]+$/g, '')).filter(Boolean);
    // «NEAR wc»: the AI saw a question for the map that the rules had not seen
    const toMap = (t, q) => {
      const k = /^\W*NEAR\W+(\w+)\W*$/i.exec(String(t).trim())?.[1]?.toLowerCase();
      return k ? TCSpot.as(k, q) : null;
    };
    const SUGG = () => [
      ...timely(),
      tr('Αν βρέχει αύριο, άλλαξε το πρόγραμμα της μέρας με κάτι σε κλειστό χώρο.'),
      tr('Τι πρέπει να προσέξω αύριο;'),
      tr('Πού να φάω φτηνά σήμερα κοντά στο κατάλυμα;'),
      tr('Πώς πάω με το budget; Πόσα μου μένουν τη μέρα;'),
      tr('Έχασα το τρένο. Ποιες είναι οι επιλογές μου;')
    ];
    // ---------- answers without AI, straight from the trip (rules, every UI language's words)
    // i18n-off
    const TOPIC = [
      // (in this order they are answered, two at most)
      ['train', /τρενο|τραινο|\btrain|\btren(?:es)?\b|\bzug|\btren[oi]\b|αποβαθρ|platform|\banden\b|gleis|binario|φευγ|\bleave/],
      ['stay', /μενω|μενουμε|κοιμ[αοη]|καταλυμ|hostel|hotel|ξενοδοχ|\bstay|\bsleep|alojamiento|\bduerm|\bdorm(?:ir|im)|unterkunft|schlaf|ubernacht|alloggio|\bdorm/],
      ['money', /ξοδε|εξοδα|budget|μπατζετ|χρηματα|λεφτα|\bspen[dt]|money|gastado|\bgasto|dinero|ausgab|ausgegeben|\bgeld|\bspes[oae]|soldi/],
      ['food', /(?<!\p{L})φα(?:ω|με)|φαγητ|τρωω|τρωμε|\beat|\bfood|comer|comida|\bessen|mangi|\bcibo|πειναω|hungry/u],
      ['weather', /καιρ[οε]|βροχ|βρεχ|βρεξ|weather|\brain|(?<!cuanto )\btiempo\b|lluv|lluev|llover|wetter|regnet|regnen|\bregen|meteo|piov|pioggia|che tempo/]
    ];
    const WHEN = [
      [2, /μεθαυριο|day after tomorrow|pasado manana|ubermorgen|dopodomani/],
      // («por la mañana», «am Morgen», «heute Morgen»: that is the morning)
      [1, /αυριο|tomorrow|(?<!(?:la|esta|de) )manana|(?<!(?:heute|am|jeden|guten|diesen) )\bmorgen\b|domani/],
      [-1, /χθεσ|χτεσ|yesterday|\bayer\b|gestern|\bieri\b/],
      [0, /σημερα|αποψε|today|tonight|\bhoy\b|esta noche|heute|\boggi\b|stasera|stanotte/]
    ];
    // another day of the week, a number, how many days are left: not for these rules
    const OTHER =
      /\d|δευτερα|τριτη|τεταρτη|πεμπτη|παρασκευη|σαββατο|κυριακη|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b|(?:mon|diens|donners|frei|sams|sonn)tag|mittwoch|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|ποσ[εο]σ? (?:ακομα )?(?:μερεσ|νυχτεσ|ωρ)|how (?:many (?:days|nights|hours)|long)|cuant[oa]s? (?:dias|noches|horas|tiempo)|wie ?viele (?:tage|nachte|stunden)|wie lange|quant[ie] (?:giorni|notti|ore)|quanto tempo/;
    // i18n-on
    // what the trip itself knows. '' = not a question for it, or not sure which one
    function localAnswer(q) {
      const f = folded(q),
        T = A.T,
        today = A.today();
      if (OTHER.test(f)) return '';
      const when = WHEN.filter(([, r]) => r.test(f)).map(x => x[0]),
        off = when.includes(2) ? 2 : (when[0] ?? null);
      if (when.filter(x => x !== 2 && x !== 1).length + (off > 0) > 1) return ''; // two days in one question
      // the real day when the trip has it; before the trip, the days count from the one that is open
      const on = T.days.some(x => x.date === today),
        real = A.addDays(today, off || 0),
        d = T.days.find(x => x.date === real) || (on ? null : T.days[A.curDay() + (off || 0)]);
      const L = TOPIC.filter(([, r]) => r.test(f)).map(x => x[0]);
      if (L.length > 2) return '';
      const dayTxt = d =>
        `${A.wd(d.date)} ${A.dm(d.date)} · ${plain(d.title || d.route)}\n` +
        (off > 0 && d.wake ? `${tr('Ξύπνημα')} ${A.short(d.wake)}\n` : '') +
        d.rows.map(r => `${A.short(r.t)} ${plain(r.what)}`).join('\n');
      if (off && !d && L[0] !== 'money') return off > 0 ? tr('Δεν υπάρχει άλλη μέρα στο ταξίδι.') : '';
      if (!L.length)
        return off === 0 && /αποψε|tonight|esta noche|stasera|stanotte|heute (?:abend|nacht)/.test(f) ? ANSWER.stay(d, off) : off != null || /τι εχω|programa|programm|schedule|\bplan/.test(f) ? (d ? dayTxt(d) : '') : '';
      // (a train of another day than today: the programme of that day has it, with its hour)
      return L.map(k => (k === 'train' && off ? dayTxt(d) : ANSWER[k](d, off, real)))
        .filter(Boolean)
        .join('\n\n');
    }
    const ANSWER = {
      train() {
        const N = window.TCX.find(x => x._test?.ends)?._test,
          x = N?.next().x;
        if (!x) return tr('Δεν βρέθηκε επόμενο τρένο στο πρόγραμμα.');
        const e = N.ends(x),
          pf = A.S.get('tc.stops.' + A.curId, {})[x.d.date + '|' + x.ri]?.stops?.[0]?.track;
        return `${A.wd(x.d.date)} ${A.dm(x.d.date)} ${A.short(x.r.t)} · ${e.from || ''}${e.to ? ' → ' + e.to : ''}${pf ? ` · ${tr('αποβάθρα')} ${pf}` : ''}\n${plain(x.r.what)}${x.r.how ? '\n' + plain(x.r.how) : ''}`;
      },
      stay(d, off) {
        const s = d && d.stay != null ? A.T.stays[d.stay] : null;
        return (
          (off && d ? `${A.wd(d.date)} ${A.dm(d.date)}\n` : '') +
          (s
            ? [s.name, s.addr, s.phone, s.code && `${tr('Κράτηση')}: ${s.code}`, plain(s.checkin)].filter(Boolean).join('\n')
            : tr('Δεν υπάρχει κατάλυμα για αυτή τη μέρα.'))
        );
      },
      // the whole trip, or only the day they ask for
      money(d, off, real) {
        if (off > 0) return '';
        const T = A.T,
          E = off == null ? A.exp : A.exp.filter(e => e.date === real),
          sp = E.reduce((s, e) => s + e.amt, 0),
          rest = E.filter(e => !A.catOf(e.cat)).reduce((s, e) => s + e.amt, 0),
          plan = off == null ? T.budget.cats.reduce((s, c) => s + (c.plan || 0), 0) : 0;
        return (
          `${off == null ? '' : `${A.wd(real)} ${A.dm(real)} · `}${tr('Έχεις ξοδέψει')} ${A.money(sp)}${plan ? ` ${tr('από')} ${A.money(plan)} (${Math.round((sp / plan) * 100)}%)` : ''}.` +
          T.budget.cats
            .map(c => {
              const v = E.filter(e => e.cat === c.id).reduce((s, e) => s + e.amt, 0);
              return v ? `\n${c.name}: ${A.money(v)}${off == null && c.plan ? ' / ' + A.money(c.plan) : ''}` : '';
            })
            .concat(rest ? `\n${tr('Άλλα')}: ${A.money(rest)}` : '')
            .join('')
        );
      },
      food(d) {
        const v = d && A.S.get('tc.near.' + A.curId, {})[d.stay],
          L = (v?.items || [])
            .filter(x => x.n && (['fast_food', 'restaurant', 'cafe'].includes(x.tags.amenity) || x.tags.shop === 'bakery'))
            .slice(0, 6);
        return L.length
          ? `${tr('Κοντά στο κατάλυμα')}:\n` + L.map(x => `· ${x.n}${x.tags.cuisine ? ' (' + x.tags.cuisine + ')' : ''}`).join('\n')
          : navigator.onLine
            ? ''
            : tr('Δεν έχω αποθηκευμένα μέρη εδώ: άνοιξε το «Βρες κάτι κοντά μου» όσο έχεις internet.');
      },
      weather(d) {
        const w = d && window.TCWeather?.get(d.date);
        return w
          ? `${A.dm(d.date)}: ${Math.round(w.tmin)}–${Math.round(w.tmax)}°${w.pp != null ? ` · ${tr('βροχή')} ${w.pp}%` : ''}${w.place ? ' · ' + w.place : ''}`
          : (d ? `${A.dm(d.date)}: ` : '') + tr('Δεν υπάρχει πρόγνωση ακόμα.');
      }
    };
    // only a question made of nothing but these words is answered from the trip: a place, a wish or one word more is for the AI
    // i18n-off
    const PLAIN = new Set(
      `τι ποτε που ποιο ποια ποιοσ πωσ ποσα ποσο ωρα εχω εχουμε ειναι το τη την τον τα οι η ο απο για στο στη στην με και μου μασ σημερα αυριο αποψε βραδυ μερα πρωι προγραμμα τρενο τραινο αποβαθρα φευγει φευγω φευγουμε επομενο
       μενω μενουμε κοιμαμαι κοιμομαστε καταλυμα ξενοδοχειο hostel hotel εχουμε ξοδεψει εξοδα χρηματα λεφτα budget μπατζετ μενουν μενει παω παμε να τρωω φαω φαμε φαγητο φτηνα κοντα καιρο καιροσ κανει θα βρεχει βρεξει βροχη ξυπνησω ξυπναω ξυπνημα εδω μεθαυριο χθεσ χτεσ
       what when where which how much many time is are do does did i we my our the a at for of on in to have has today tomorrow tonight day morning plan schedule programme train platform leave leaves next stay staying sleep hotel spent spend money left eat food cheap near nearby weather rain will it be like wake up from yesterday after
       que cuando donde cual como cuanto cuanta hora es son el la los las un una de del en para mi mis nuestro tengo tenemos hay hoy manana esta noche dia programa tren anden sale salgo salimos proximo duermo dormimos alojamiento hotel gastado hemos he dinero queda comer comida barato barata cerca tiempo hace hara llueve llovera va a pasado ayer
       was wann wo wohin welcher welche welches wie viel uhr ist sind der die das dem den ein eine von vom fur mein meine meinem unser habe haben ich wir heute morgen abend nacht tag programm plan zug gleis fahrt ab nachste nachster nachsten schlafe schlafen unterkunft ubernachte ausgegeben geld ubrig bleibt essen billig gunstig nahe in der wetter wird regnet regnen es um muss aufstehen gestern ubermorgen
       cosa che quando dove quale come quanto quanti ora e il lo la i gli le un una di del della da dal per mio mia miei nostro ho abbiamo oggi domani stasera notte giorno programma treno binario parte partiamo parto prossimo dormo dormiamo alloggio speso soldi budget resta restano mangiare mangio cibo economico vicino tempo fa fara piove piovera ieri dopodomani`.split(
        /\s+/
      )
    );
    const CHANGE =
        /βγαλ|αφαιρ|σβησε|διαγραψε|προσθεσ|(^|\s)βαλε|αλλαξε|μετακινησ|μεταφερε|αντικατ|αναβαλ|ακυρωσε|(^|\s)(κανε|φτιαξε) |μεγαλωσ|μικρυν|παρατειν|χαλαρωσ|θελω (πιο|λιγοτερ|περισσοτερ|κι αλλ|και αλλ|αλλ[εηο]|ακομ[αη]|να (βγ|βαλ|αλλ|προσθ|μεινω|παω και|φυγω απο))|\b(remove|delete|drop|skip|add|include|replace|swap|cancel|postpone|reschedule|rearrange|extend|shorten|prolong)\b|\btake .*\bout\b|\btake out\b|\binstead of\b|αντι (για|του|τησ|των)|en (lugar|vez) de\b|\b(statt|anstatt|anstelle)\b|\binvece (di|del)|\bchange (?!trains?\b)|\bmove\b|\bmake (it|day|the|my)\b|\bmore relaxed\b|\bi want (more|another|to add|to stay)\b|\b(quita|elimina|borra|anade|agrega|cambia|mueve|sustituye|reemplaza|pospon|cancela|alarga|acorta|quiero (mas|otr|anadir))|\b(entfern|streich|losch|fuge|ander[en]?\b|verschieb|ersetz|tausch|nimm|verlanger|verkurz|ich (will|mochte) (mehr|noch))|\b(togli|rimuov|cancella|aggiung|sposta|sostitu|rimanda|allunga|accorcia|voglio (altr|piu|aggiung))/,
      // «two more countries», «3 nights in Vienna»: said without a verb
      MORE =
        /(ακομ[αη]|κι αλλ\p{L}*|αλλ(?:εσ|η|α)|επιπλεον|παραπανω|\bmore|\bextra|another|additional|\bmas|\botr[oa]s?|\bmehr|weitere|\bnoch|\baltr[eoi]|ancora|\bpiu)(?= ).{0,24}(νυχτ|μερ|χωρ|πολ|night|\bday|countr|\bcit|noche|\bdia|pais|ciudad|nacht|\btag|land|stadt|nott|giorn|paes|citta)|^(\d+|μια|δυο|τρεισ|one|two|three|una|dos|tres|eine|zwei|drei|due|tre) (νυχτ|βραδ|night|noche|nacht|nott)/u,
      // «I would like to see Slovakia too»
      ALSO =
        /^(?:θα )?(?:θελ\p{L}*|ηθελ\p{L}*|λεω|σκεφτομ\p{L}*|i(?:['’]d| would)? (?:want|like|love)|we(?:['’]d| would)? (?:want|like|love)|quiero|quisiera|me gustaria|queremos|ich (?:will|mochte|wurde)|wir (?:wollen|mochten)|vorrei|voglio|vogliamo|vorremmo)(?=\s).{0,60}(?:\bto (?:see|visit|go|add|stop)|να (?:δω|δουμε|παω|παμε|επισκεφτ\p{L}*|περασ\p{L}*|βαλ\p{L}*|προσθεσ\p{L}*)|\b(?:ver|visitar|ir|pasar|anadir|sehen|besuchen|fahren|vedere|visitare|andare|passare|aggiungere)(?![\p{L}]))/u,
      // a question about the plan is not an order to change it
      QUESTION =
        /^(ποσ|που |ποτε|ποι[οαε]|τι |πωσ|γιατι|αξιζει|πρεπει|how|what|when|where|why|which|who|is |are |am |do |does|did |should|shall|cuant|cuando|donde|como|que |cual|por que|debo|wie|was |wann|wo |warum|welche|soll|quant|quando|dove|come |cosa|perche|quale|devo)/;
    // i18n-on
    const folded = q =>
      q
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ς/g, 'σ');
    const isPlain = q => {
      const W = folded(q).match(/[\p{L}\d]+/gu) || [];
      return W.length > 0 && W.length < 15 && W.every(x => PLAIN.has(x));
    };
    const isChange = q => {
      const f = folded(q).trim();
      return !QUESTION.test(f) && (CHANGE.test(f) || MORE.test(f) || (ALSO.test(f) && !/[?;]$/.test(f)));
    };
    function timely() {
      const h = TCClock.date().getHours(),
        today = A.T?.days.find(d => d.date === A.today()),
        train = today?.rows.some(r => r.mode === 'train');
      const L =
        h < 11
          ? [tr('Τι έχω σήμερα;')]
          : h < 17
            ? [tr('Τι να κάνω το απόγευμα εδώ κοντά;')]
            : [tr('Τι χρειάζομαι για αύριο;'), tr('Τι ώρα να ξυπνήσω αύριο;')];
      if (train && h < 20) L.push(tr('Πότε και από πού φεύγει το τρένο μου;'));
      return L;
    }
    function render() {
      const el = A.$('#askbody');
      if (!el || !A.T) return;
      const H = hist(),
        lastMap = H.findLastIndex ? H.findLastIndex(m => m.spot) : H.length - 1;
      const typed = A.$('#askq')?.value || '';
      // the free AI is slow: one line, never a window
      clearTimeout(slowT);
      if (busy) slowT = setTimeout(() => A.$('#chatlog .wait')?.insertAdjacentHTML('beforeend', KEYLINE()), 9000);
      const intro = A.$('#askp');
      if (intro)
        intro.textContent = tr(
          'Ρώτα ή ζήτα μια αλλαγή: γίνεται μόνο αν πατήσεις «Εφάρμοσε».'
        );
      el.innerHTML =
        `<ol class="chat" id="chatlog">${H.map((m, i) => `<li class="${m.role}${m.err ? ' err' : ''}"><small>${m.role === 'user' ? tr('Εσύ') : tr('Βοηθός')}</small><div class="ans">${m.role === 'user' ? A.esc(m.text).replace(/\n/g, '<br>') : md(m.text)}</div>${m.spot ? TCSpot.html(i, m.spot, i === lastMap) : ''}${m.role === 'model' && !m.err && !m.own && !m.text.endsWith(`_${tr('χωρίς AI')}_`) ? window.TCFlag?.line('ask|' + i) || '' : ''}${TCSay.box('ask', i, m.chg || older(m))}${m.err && i === H.length - 1 && !busy ? `<div class="btns"><button class="btn small" type="button" data-act="askretry" data-net>${tr('Ξαναδοκίμασε')}</button>${m.edit ? `<a class="btn small" href="#edit">${tr('Άλλαξέ το μόνος σου')}</a>` : ''}</div>${KEYLINE()}` : ''}</li>`).join('')}${busy ? `<li class="model wait"><small>${tr('Βοηθός')}</small><div>${A.esc(doing || tr('Σκέφτομαι…'))}</div></li>` : ''}</ol>` +
        (!H.length
          ? `<div class="pad"><div class="chips sugg">${SUGG()
              .slice(0, 6)
              .map(s => `<button type="button" data-sugg="${A.esc(s)}">${A.esc(s)}</button>`)
              .join('')}</div></div>`
          : '') +
        `<form id="askf" class="askf"><textarea id="askq" rows="1" maxlength="1500" placeholder="${tr('Ρώτα ή ζήτα αλλαγή στο πρόγραμμα…')}"></textarea>${A.hasSpeech() ? `<button class="btn askmic" type="button" data-act="askmic" aria-label="${tr('Ρώτα με φωνή')}" data-w="${tr('Φωνή')}" ${busy ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3"/></svg></button>` : ''}<button class="btn pri" type="submit" ${!busy ? '' : 'disabled'}>${tr('Στείλε')}</button></form><label class="opt askvoice"><input type="checkbox" id="askvoice" ${A.S.get('tc.askvoice', false) ? 'checked' : ''}> ${tr('Διάβαζε τις απαντήσεις φωναχτά')}</label>` +
        (H.length
          ? `<div class="btns pad"><button class="btn small" type="button" data-act="askclear">${tr('Νέα συζήτηση')}</button></div>`
          : '');
      if (typed && !busy) A.$('#askq').value = typed;
      A.fitAll?.();
      window.TCSpot?.drawn(i => hist()[i]);
      const last = A.$('#chatlog')?.lastElementChild;
      // a long answer is read from its beginning: the question stays in sight above it
      if (last) (last.offsetHeight > innerHeight * 0.55 && last.previousElementSibling?.classList.contains('user') ? last.previousElementSibling : last).scrollIntoView({block: last.offsetHeight > innerHeight * 0.55 ? 'start' : 'nearest'});
    }
    // a proposal of an earlier version of the app: it can be made again
    const older = m =>
      !m.changes?.days?.length
        ? null
        : m.applied
          ? {st: m.applied === true ? 'done' : 'undone'}
          : {st: 'ready', id: '', ops: m.changes.days.map(d => ({...d, op: 'rows', day: d.date}))};
    // while a change is worked out, the waiting line says what is being done
    let doing = '';
    const tell = t => {
      doing = t;
      const w = A.$('#chatlog .wait div');
      if (w && t) w.textContent = t;
    };
    const work = fn => {
      busy = true;
      doing = '';
      render();
      return TCSay.work(fn, tell, '#ask').finally(() => {
        busy = false;
        doing = '';
      });
    };
    // toilets, pharmacies, food…: f-spot.js finds them, the AI is not asked
    async function look(P) {
      busy = true;
      doing = tr('Ψάχνω τι υπάρχει κοντά…');
      render();
      let m;
      try {
        m = await TCSpot.find(P);
      } catch (e) {
        m = {text: TCNet.why(e), err: true};
      }
      busy = false;
      doing = '';
      if (m) say(m);
      else render();
    }
    function say(m, names, q) {
      const H = hist(),
        ts = TCClock.real(),
        id = A.curId;
      H.push({role: 'model', ts, ...m});
      setHist(H);
      render();
      // the sights that the AI named: a map comes under the answer when they were surely found near the town of that day
      if (names?.length)
        TCSpot.seen(names, q, m.text)
          .then(spot => {
            const H = A.curId === id ? hist() : [],
              i = H.findIndex(x => x.ts === ts && x.role === 'model');
            if (!spot || i < 0) return;
            H[i].spot = spot;
            setHist(H);
            if (A.view === 'ask') render();
          })
          .catch(() => {});
      if (!m.err && (A.S.get('tc.askvoice', false) || A.S.get('tc.askvoice1', false))) {
        A.S.del('tc.askvoice1');
        window.TCSpeak?.speak(m.text.replace(/\n\n_[^_]*_$/, ''));
      }
    }
    // what the last messages were, for an AI that is asked again about them
    const turns = () =>
      hist()
        .filter(m => !m.err)
        .slice(-6)
        .map(m => ({role: m.role === 'user' ? 'user' : 'assistant', content: sendable(m).slice(0, 1500)}));
    // a wish for a change: the same way with a key, without a key and (for the stops of a day) without internet
    async function change(q) {
      try {
        const r = await work(on => TCSay.answer(q, {turns: turns(), on}));
        // «what can I do instead of the Hofburg?» without AI: what the trip knows helps more than «I did not understand»
        const L = r.noai && /[;?]\s*$/.test(q) && localAnswer(q);
        say(r.off ? {text: noThanks()} : L ? {text: `${L}\n\n_${tr('χωρίς AI')}_`} : {text: r.text, chg: r.chg});
      } catch (e) {
        const t = TCNet.why(e);
        say({text: t.includes(tr('Δεν άλλαξε τίποτα.')) ? t : `${t}\n${tr('Δεν άλλαξε τίποτα.')}`, err: true, edit: true});
      }
    }

    // tapping the «AI» square: it lifts, then the ink square grows over the screen like a page turning in,
    // the assistant is drawn underneath and the ink slides away upwards, uncovering it
    let opening = false,
      asking = false; // the question «shall the AI help» is on the screen
    function openFab(fab) {
      if (opening) return;
      if (A.reduced() || !fab.animate) {
        location.hash = '#ask';
        return;
      }
      opening = true;
      const r = fab.getBoundingClientRect(),
        W = innerWidth,
        H = innerHeight;
      const ink = document.createElement('div');
      ink.className = 'fabink';
      ink.innerHTML =
        '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg><b>AI</b></span>';
      Object.assign(ink.style, {
        left: r.left + 'px',
        top: r.top + 'px',
        width: r.width + 'px',
        height: r.height + 'px'
      });
      document.body.appendChild(ink);
      const sx = W / r.width,
        sy = H / r.height,
        dx = -r.left,
        dy = -r.top;
      fab.animate([{transform: 'none'}, {transform: 'scale(.88)'}], {
        duration: 90,
        easing: 'ease-out',
        fill: 'forwards'
      });
      const grow = ink.animate(
        [
          {left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px'},
          {left: '0px', top: '0px', width: W + 'px', height: H + 'px'}
        ],
        {duration: 340, delay: 80, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards'}
      );
      ink.firstChild.animate(
        [
          {opacity: 1, transform: 'none'},
          {opacity: 1, transform: 'scale(1.6)', offset: 0.6},
          {opacity: 0, transform: 'scale(1.9)'}
        ],
        {duration: 380, delay: 80, easing: 'ease-in', fill: 'forwards'}
      );
      grow.onfinish = () => {
        fab.getAnimations().forEach(a => a.cancel());
        location.hash = '#ask';
        requestAnimationFrame(() => {
          const v = document.getElementById('v-ask');
          v?.querySelectorAll('.sugg button, #chatlog li, #askf').forEach((el, i) =>
            el.animate(
              [
                {opacity: 0, transform: 'translateY(14px)'},
                {opacity: 1, transform: 'none'}
              ],
              {duration: 320, delay: 120 + Math.min(i, 8) * 40, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards'}
            )
          );
          const out = ink.animate([{clipPath: 'inset(0 0 0 0)'}, {clipPath: 'inset(0 0 100% 0)'}], {
            duration: 380,
            easing: 'cubic-bezier(.7,0,.2,1)',
            fill: 'forwards'
          });
          out.onfinish = () => {
            ink.remove();
            opening = false;
          };
        });
      };
      setTimeout(() => {
        if (ink.isConnected) {
          ink.remove();
          opening = false;
          if (location.hash !== '#ask') location.hash = '#ask';
        }
      }, 2000);
    }
    async function send(q, retry) {
      q = q.trim();
      if (!q || busy) return;
      const H = hist();
      if (!retry) H.push({role: 'user', text: q, ts: TCClock.real()});
      setHist(H);
      if (!retry) {
        const box = A.$('#askq');
        if (box) box.value = '';
      }
      // without a key: plain questions from the trip itself, by rules; the rest by the free AI, which cannot change the plan
      const spot = isChange(q) ? null : TCSpot.read(q),
        own = !(spot && (spot.kind !== 'food' || spot.near)) && (!A.gkey() || !navigator.onLine) && isPlain(q) ? localAnswer(q) : '';
      if (!own && isChange(q)) return change(q);
      // a place to find: from the map, never from an AI
      if (!own && spot) return look(spot);
      if (!own && !A.gkey() && navigator.onLine && (await TCAI.allow())) {
        busy = true;
        render();
        const mine = isMoney(q) ? moneyNow() + '\n\n' : ''; // shown, never sent along with the next question
        let text = '',
          names = [],
          bad = false;
        try {
          text = await TCAI.quick('', {
            system: SMALL(q),
            turns: turns()
          });
          if (/^\W*CHANGE\b/.test(text) || TCSay.parse(text)?.ops) return change(q);
          const P = toMap(text, q);
          if (P) return look(P);
          names = named(text);
          text = text.replace(PLACES, '').trim();
          text = off(text)
            ? noThanks()
            : mine +
              humble(bare(text)).slice(0, 5000) +
              `\n\n_${tr('δωρεάν AI χωρίς κλειδί: μπορεί να κάνει λάθος')}_`;
        } catch (e) {
          text = TCNet.why(e);
          bad = true;
        }
        busy = false;
        return say({text, err: bad, ...(mine && !bad ? {mine} : {})}, bad ? [] : names, q);
      }
      if (!A.gkey() || !navigator.onLine) {
        // no AI now: whatever the trip knows about it
        const L = own || localAnswer(q);
        return say({
          text:
            (L ||
              tr(
                'Χωρίς AI απαντώ σε απλές ερωτήσεις: «τι έχω σήμερα / αύριο», «πότε φεύγει το τρένο», «πού μένω απόψε», «πόσα έχω ξοδέψει», «πού τρώω φτηνά», «τι καιρό θα κάνει». Για ό,τι άλλο χρειάζομαι το AI και internet.'
              )) + `\n\n_${tr('χωρίς AI')}_`
        });
      }
      busy = true;
      render();
      try {
        const contents = hist()
          .filter(m => !m.err)
          .slice(-16)
          .map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{text: m.role === 'user' ? m.text : JSON.stringify({reply: m.text, ops: m.chg?.ops || []})}]
          }));
        const out = await A.gemini('', {
          contents,
          system: SYSTEM(),
          temperature: 0.5,
          onRetry: () => {
            const w = A.$('#chatlog .wait div');
            if (w) w.textContent = tr('Έχει φόρτο· δοκιμάζω κι άλλο μοντέλο…');
          }
        });
        const raw = TCSay.parse(out),
          j = raw ? TCSay.clean(raw) : {reply: String(out), ops: []};
        if (off(j.reply)) say({text: noThanks()});
        else if (toMap(j.reply, q)) return look(toMap(j.reply, q));
        else if (j.ops.length) say(await work(on => TCSay.from(j, on)));
        else say({text: TCSay.honest(j.reply).slice(0, 6000) || tr('Δεν άλλαξε τίποτα.')}, raw?.places, q);
      } catch (e) {
        const L = localAnswer(q);
        busy = false;
        say({
          text: TCNet.why(e) + (L ? `\n\n${tr('Από το πρόγραμμα, χωρίς AI')}:\n${L}` : ''),
          err: true
        });
      }
      busy = false;
      render();
    }
    return {
      init(api) {
        window.TCAsk = {send: q => send(q)};
        A = api;
        TCSpot.hold({
          get: i => hist()[i],
          set: (i, m) => {
            const H = hist();
            H[i] = m;
            setHist(H);
          },
          // «Put it in the programme»: the same box as every change, with «Apply» and «Undo»
          propose: async ops => {
            if (busy) return;
            const chg = await work(on => TCSay.propose(ops, '', on));
            say({text: TCSay.said(chg), chg, own: true});
          }
        });
        TCSay.hold('ask', {
          get: i => {
            const m = hist()[i];
            return m && !m.chg && m.changes ? {...m, chg: older(m)} : m;
          },
          set: (i, m) => {
            const H = hist();
            H[i] = m;
            setHist(H);
          },
          draw: render,
          work
        });
        document.addEventListener('change', e => {
          if (e.target.id === 'askvoice') A.S.set('tc.askvoice', e.target.checked);
        });
        document.addEventListener('submit', e => {
          if (e.target.id !== 'askf') return;
          e.preventDefault();
          const q = A.$('#askq').value;
          send(q);
        });
        // the «AI» button sits in the header of every screen of an open trip: there it covers nothing
        const fab = document.createElement('button');
        fab.type = 'button';
        fab.id = 'aifab';
        fab.className = 'hb ai';
        fab.dataset.act = 'askfab';
        fab.hidden = true;
        fab.setAttribute('aria-label', tr('Βοηθός AI'));
        fab.textContent = 'AI';
        document.querySelector('header').insertBefore(fab, document.getElementById('hbug'));
        document.addEventListener('focusin', e => {
          if (e.target.matches?.('input,textarea,select')) document.body.classList.add('typing');
        });
        document.addEventListener('focusout', () =>
          setTimeout(() => {
            if (!document.activeElement?.matches?.('input,textarea,select')) document.body.classList.remove('typing');
          }, 50)
        );
        document.addEventListener('keydown', e => {
          if (
            e.target.id === 'askq' &&
            e.key === 'Enter' &&
            !e.shiftKey &&
            !e.isComposing &&
            matchMedia('(pointer:fine)').matches
          ) {
            e.preventDefault();
            send(e.target.value);
          }
        });
      },
      views: {
        ask() {
          render();
          const type = () => A.$('#askq')?.focus({preventScroll: true});
          // never asked: the question comes by itself, then one writes
          if (navigator.onLine && !A.gkey() && A.S.get('tc.aifree', null) === null) {
            asking = true;
            TCAI.allow().then(() => {
              asking = false;
              type();
            });
          } else setTimeout(type, 50);
        }
      },
      click(t, ds) {
        if (ds.sugg) {
          const q = A.$('#askq');
          if (q) {
            q.value = ds.sugg;
            q.focus();
            A.fitAll?.();
          }
          return true;
        }
        if (ds.act === 'askmic') {
          t.classList.add('on');
          A.listen(tr('Ρώτα τον βοηθό'))
            .then(q => {
              t.classList.remove('on');
              if (q) {
                A.S.set('tc.askvoice1', true);
                send(q);
              }
            })
            .catch(e => {
              t.classList.remove('on');
              A.toast(TCNet.why(e));
            });
          return true;
        }
        if (ds.act === 'askretry') {
          const H = hist();
          if (H[H.length - 1]?.err) H.pop();
          setHist(H);
          const u = [...H].reverse().find(m => m.role === 'user');
          if (u) send(u.text, true);
          return true;
        }
        if (ds.act === 'askfab') {
          openFab(t);
          return true;
        }
        if (ds.act === 'askclear') {
          const was = hist(),
            id = A.curId;
          setHist([]);
          render();
          A.toast(tr('Η συζήτηση σβήστηκε'), {
            label: tr('Αναίρεση'),
            run() {
              if (A.curId !== id || hist().length) return;
              setHist(was);
              if (A.view === 'ask') render();
            }
          });
          return true;
        }
        return false;
      },
      route(v) {
        if (asking && v !== 'ask') document.querySelector('.psheet.choose:not(.off) [data-pclose]')?.click();
        const fab = document.getElementById('aifab');
        if (!fab) return;
        const show =
          !!A.T &&
          ![
            'ask',
            'edit',
            'new',
            'import',
            'voice',
            'ai',
            'ai-add',
            'trips',
            'backup',
            'sos',
            'settings',
            'aikeys',
            'wizard',
            'days',
            'tools'
          ].includes(v);
        fab.hidden = !show;
      },
      _test: {md, context, SMALL, SYSTEM, send, hist, isPlain, isChange, local: q => localAnswer(q)}
    };
  })()
);

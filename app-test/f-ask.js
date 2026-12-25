/* Trip Companion — trip assistant: chat with Gemini (the user's own free key) that knows the whole trip, the weather
   and the spending. When it proposes a change to the plan, the change is shown and applied only after «Apply»
   (with «Undo»). History: tc.chat.<trip id> (last 40 messages). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      busy = false;
    const hist = () => A.S.get('tc.chat.' + A.curId, []);
    const setHist = h => A.S.set('tc.chat.' + A.curId, h.slice(-40));
    const plain = s => A.txt(s).replace(/\s+/g, ' ').trim();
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
          kitchen: s.kitchen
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
    const SYSTEM = () =>
      (A.LANG === 'en'
        ? `You are the travel assistant inside the Trip Companion app. You know the user's whole trip (JSON below). Answer briefly and practically, ALWAYS in the language of the user's latest message (Greek question → Greek answer, English → English, etc.; if unclear, English), like a seasoned travel friend: concrete times, places, prices when you know them. Never invent bookings. If you are not sure about opening hours or prices, say so.
If (and only if) the user asks to change the plan, also return the changed days: for every day you change give the COMPLETE new list of rows of that day (keep the rows you don't change exactly as they are, same t/what/how/mode/from/to), and the day's date. Times "HH:MM". mode is one of train, metro, tram, bus, walk, flight, ferry, car, cable or empty. Do not change days the user did not ask about.
Answer ONLY with JSON: {"reply": "your answer (plain text, **bold** allowed, new lines allowed)", "changes": null or {"days": [{"date": "YYYY-MM-DD", "title"?: "...", "wake"?: "HH:MM", "leave"?: "HH:MM", "wrong"?: "...", "rows": [{"t": "HH:MM", "what": "...", "how": "...", "mode": "...", "from": "place", "to": "place"}]}]}, "summary": "one line: what changes (only when changes)"}`
        : `Είσαι ο βοηθός ταξιδιού μέσα στην εφαρμογή Trip Companion. Ξέρεις όλο το ταξίδι του χρήστη (JSON παρακάτω). Απάντα σύντομα και πρακτικά, ΠΑΝΤΑ στη γλώσσα του τελευταίου μηνύματος του χρήστη (ελληνική ερώτηση → ελληνική απάντηση, αγγλική → αγγλική κ.λπ.· αν δεν είναι σαφές, στα ελληνικά), σαν έμπειρος φίλος ταξιδιώτης: συγκεκριμένες ώρες, μέρη, τιμές όταν τις ξέρεις. Μην επινοείς κρατήσεις. Αν δεν είσαι σίγουρος για ωράρια ή τιμές, πες το.
Αν (και μόνο αν) ο χρήστης ζητήσει αλλαγή στο πρόγραμμα, δώσε και τις μέρες που αλλάζουν: για κάθε μέρα που αλλάζεις δώσε ΟΛΗ τη νέα λίστα με τις γραμμές της (όσες δεν αλλάζεις κράτα τες ακριβώς ίδιες, ίδια t/what/how/mode/from/to) και την ημερομηνία της. Ώρες "ΩΩ:ΛΛ". mode ένα από train, metro, tram, bus, walk, flight, ferry, car, cable ή κενό. Μην αλλάζεις μέρες που δεν ζήτησε.
Απάντα ΜΟΝΟ με JSON: {"reply": "η απάντησή σου (απλό κείμενο, επιτρέπεται **έντονα** και αλλαγές γραμμής)", "changes": null ή {"days": [{"date": "YYYY-MM-DD", "title"?: "...", "wake"?: "ΩΩ:ΛΛ", "leave"?: "ΩΩ:ΛΛ", "wrong"?: "...", "rows": [{"t": "ΩΩ:ΛΛ", "what": "...", "how": "...", "mode": "...", "from": "μέρος", "to": "μέρος"}]}]}, "summary": "μία γραμμή: τι αλλάζει (μόνο όταν υπάρχουν αλλαγές)"}`) +
      ONLY.replace('as your whole answer', 'as the "reply"') +
      '\n\nTRIP JSON:\n' +
      context();
    // for the free AI: only the day that is asked about and the next one; no names, addresses, codes or money
    const SMALL = () => {
      const T = A.T,
        t = T.days.findIndex(d => d.date === A.today()),
        n = t >= 0 ? t : A.curDay();
      const day = d =>
        `${d.date} ${plain(d.title)}: ${d.rows.map(r => [A.short(r.t), window.TCCodes.hide(plain(r.what))].filter(Boolean).join(' ')).join('; ')}`;
      return `You are a travel assistant. Answer ALWAYS in the language of the user's last message, in at most 120 words, plain text, practical and honest. If you are not sure about prices, opening hours or train times, say so and tell the user to check. You CANNOT change the plan and nothing you write changes it. Never say or promise that you removed, moved, added or changed something. When the user asks for a change, say what you would suggest they change themselves, using only the stops of the plan below, and never invent bookings. You see the stops of two days only; of the other days you see just the title, so never say that something is missing from the trip.${ONLY}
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
    const off = t => /^\W*off[\s_-]?topic\b/i.test(t),
      noThanks = () =>
        tr(
          'Βοηθώ μόνο με το ταξίδι σου: πρόγραμμα, μετακινήσεις, φαγητό, καιρό, έξοδα και ό,τι χρειαστείς στον δρόμο.'
        );
    const md = s =>
      A.esc(s)
        .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
        .replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1<i>$2</i>')
        .replace(/\n/g, '<br>');
    const SUGG = () => [
      ...timely(),
      A.gkey()
        ? tr('Αν βρέχει αύριο, άλλαξε το πρόγραμμα της μέρας με κάτι σε κλειστό χώρο.')
        : tr('Αν βρέξει αύριο, τι μπορώ να κάνω σε κλειστό χώρο;'),
      tr('Τι πρέπει να προσέξω αύριο;'),
      tr('Πού να φάω φτηνά σήμερα κοντά στο κατάλυμα;'),
      tr('Πώς πάω με το budget; Πόσα μου μένουν τη μέρα;'),
      tr('Έχασα το τρένο. Ποιες είναι οι επιλογές μου;')
    ];
    // ---------- answers without AI, straight from the trip (rules, every UI language's words)
    function localAnswer(q) {
      const f = q
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, ''),
        T = A.T,
        today = A.today(),
        di = Math.max(
          0,
          T.days.findIndex(d => d.date === today)
        );
      const dayAt = i => T.days[i],
        dayTxt = d =>
          d
            ? `${A.wd(d.date)} ${A.dm(d.date)} · ${plain(d.title || d.route)}\n` +
              d.rows.map(r => `${A.short(r.t)} ${plain(r.what)}`).join('\n')
            : '';
      if (/αυριο|tomorrow|manana|morgen|domani/.test(f)) {
        const d = dayAt((T.days.findIndex(x => x.date === today) >= 0 ? di : A.curDay()) + 1);
        return d
          ? (d.wake ? `${tr('Ξύπνημα')} ${A.short(d.wake)}\n` : '') + dayTxt(d)
          : tr('Δεν υπάρχει άλλη μέρα στο ταξίδι.');
      }
      if (/τρενο|τραινο|train|tren|zug|treno|αποβαθρ|platform|anden|gleis|binario|φευγει|leave/.test(f)) {
        const N = window.TCX.find(x => x._test?.ends)?._test,
          x = N?.next().x;
        if (!x) return tr('Δεν βρέθηκε επόμενο τρένο στο πρόγραμμα.');
        const e = N.ends(x),
          pf = A.S.get('tc.stops.' + A.curId, {})[x.d.date + '|' + x.ri]?.stops?.[0]?.track;
        return `${A.wd(x.d.date)} ${A.dm(x.d.date)} ${A.short(x.r.t)} · ${e.from || ''}${e.to ? ' → ' + e.to : ''}${pf ? ` · ${tr('αποβάθρα')} ${pf}` : ''}\n${plain(x.r.what)}${x.r.how ? '\n' + plain(x.r.how) : ''}`;
      }
      if (
        /μενω|μενουμε|καταλυμ|hostel|hotel|ξενοδοχ|stay|sleep|alojamiento|unterkunft|alloggio|αποψε|tonight/.test(f)
      ) {
        const d = T.days.find(x => x.date === today) || T.days[A.curDay()],
          s = d && d.stay != null ? T.stays[d.stay] : null;
        return s
          ? [s.name, s.addr, s.phone, s.code && `${tr('Κράτηση')}: ${s.code}`, plain(s.checkin)]
              .filter(Boolean)
              .join('\n')
          : tr('Δεν υπάρχει κατάλυμα για αυτή τη μέρα.');
      }
      if (/ξοδεψ|εξοδα|budget|μπατζετ|spent|money|gast|ausgab|spes|μενουν/.test(f)) {
        const sp = A.exp.reduce((s, e) => s + e.amt, 0),
          plan = T.budget.cats.reduce((s, c) => s + (c.plan || 0), 0);
        return (
          `${tr('Έχεις ξοδέψει')} ${A.money(sp)}${plan ? ` ${tr('από')} ${A.money(plan)} (${Math.round((sp / plan) * 100)}%)` : ''}.` +
          T.budget.cats
            .map(c => {
              const v = A.exp.filter(e => e.cat === c.id).reduce((s, e) => s + e.amt, 0);
              return v ? `\n${c.name}: ${A.money(v)}${c.plan ? ' / ' + A.money(c.plan) : ''}` : '';
            })
            .join('')
        );
      }
      if (/φαω|φαγητ|τρωω|eat|food|comer|essen|mangi|πειναω|hungry/.test(f)) {
        const Nn = A.S.get('tc.near.' + A.curId, {}),
          d = T.days.find(x => x.date === today) || T.days[A.curDay()],
          v = d && Nn[d.stay];
        const L = (v?.items || [])
          .filter(
            x => x.n && (['fast_food', 'restaurant', 'cafe'].includes(x.tags.amenity) || x.tags.shop === 'bakery')
          )
          .slice(0, 6);
        return L.length
          ? `${tr('Κοντά στο κατάλυμα')}:\n` +
              L.map(x => `· ${x.n}${x.tags.cuisine ? ' (' + x.tags.cuisine + ')' : ''}`).join('\n')
          : navigator.onLine
            ? ''
            : tr('Δεν έχω αποθηκευμένα μέρη εδώ: άνοιξε το «Κοντά μου» όσο έχεις internet.');
      }
      if (/καιρ|βροχ|weather|rain|tiempo|wetter|meteo/.test(f)) {
        const d = T.days.find(x => x.date === today) || T.days[A.curDay()],
          w = window.TCWeather?.get(d.date);
        return w
          ? `${A.dm(d.date)}: ${Math.round(w.tmin)}–${Math.round(w.tmax)}°${w.pp != null ? ` · ${tr('βροχή')} ${w.pp}%` : ''}${w.place ? ' · ' + w.place : ''}`
          : tr('Δεν υπάρχει πρόγνωση ακόμα.');
      }
      if (/σημερα|today|hoy|heute|oggi|τι εχω|programa|programm/.test(f))
        return dayTxt(T.days.find(x => x.date === today) || T.days[A.curDay()]);
      return '';
    }
    // only a question made of nothing but these words is answered from the trip: a place, a wish or one word more is for the AI
    // i18n-off
    const PLAIN = new Set(
      `τι ποτε που ποιο ποια ποιοσ πωσ ποσα ποσο ωρα εχω εχουμε ειναι το τη την τον τα οι η ο απο για στο στη στην με και μου μασ σημερα αυριο αποψε βραδυ μερα πρωι προγραμμα τρενο τραινο αποβαθρα φευγει φευγω φευγουμε επομενο
       μενω μενουμε κοιμαμαι κοιμομαστε καταλυμα ξενοδοχειο hostel hotel εχουμε ξοδεψει εξοδα χρηματα λεφτα budget μπατζετ μενουν μενει παω παμε να τρωω φαω φαμε φαγητο φτηνα κοντα καιρο καιροσ κανει θα βρεχει βρεξει βροχη ξυπνησω ξυπναω ξυπνημα εδω
       what when where which how much many time is are do does did i we my our the a at for of on in to have has today tomorrow tonight day morning plan schedule programme train platform leave leaves next stay staying sleep hotel spent spend money left eat food cheap near nearby weather rain will it be like wake up from
       que cuando donde cual como cuanto cuanta hora es son el la los las un una de del en para mi mis nuestro tengo tenemos hay hoy manana esta noche dia programa tren anden sale salgo salimos proximo duermo dormimos alojamiento hotel gastado hemos he dinero queda comer comida barato barata cerca tiempo hace hara llueve llovera va a
       was wann wo wohin welcher welche welches wie viel uhr ist sind der die das dem den ein eine von vom fur mein meine meinem unser habe haben ich wir heute morgen abend nacht tag programm plan zug gleis fahrt ab nachste nachster nachsten schlafe schlafen unterkunft ubernachte ausgegeben geld ubrig bleibt essen billig gunstig nahe in der wetter wird regnet regnen es um muss aufstehen
       cosa che quando dove quale come quanto quanti ora e il lo la i gli le un una di del della da dal per mio mia miei nostro ho abbiamo oggi domani stasera notte giorno programma treno binario parte partiamo parto prossimo dormo dormiamo alloggio speso soldi budget resta restano mangiare mangio cibo economico vicino tempo fa fara piove piovera`.split(
        /\s+/
      )
    );
    const CHANGE =
      /βγαλ|αφαιρ|σβησε|διαγραψε|προσθεσ|(^|\s)βαλε|αλλαξε|μετακινησ|μεταφερε|αντικατ|αναβαλ|ακυρωσε|θελω (πιο|λιγοτερ|περισσοτερ|να (βγ|βαλ|αλλ|φυγω απο))|\b(remove|delete|drop|skip|add|replace|swap|cancel|postpone|reschedule|rearrange)\b|\btake .*\bout\b|\btake out\b|\bchange (?!trains?\b)|\bmove\b|\bmore relaxed\b|\b(quita|elimina|borra|anade|agrega|cambia|mueve|sustituye|reemplaza|pospon|cancela)|\b(entfern|streich|losch|fuge|ander[en]?\b|verschieb|ersetz|tausch|nimm)|\b(togli|rimuov|cancella|aggiung|sposta|sostitu|rimanda)/;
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
    const isChange = q => CHANGE.test(folded(q));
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
      const H = hist();
      const typed = A.$('#askq')?.value || '';
      // it says only what it can do: without a key it cannot propose a change to be applied
      const intro = A.$('#askp');
      if (intro)
        intro.textContent = A.gkey()
          ? tr('Ξέρει όλο το ταξίδι σου, τον καιρό και τα έξοδα. Αλλάζει το πρόγραμμα μόνο αν πατήσεις «Εφάρμοσε».')
          : tr(
              'Απαντά και δίνει ιδέες για το ταξίδι σου. Το πρόγραμμα το αλλάζεις εσύ, ή το προτείνει με ένα δωρεάν κλειδί.'
            );
      el.innerHTML =
        `<ol class="chat" id="chatlog">${H.map((m, i) => `<li class="${m.role}${m.err ? ' err' : ''}"><small>${m.role === 'user' ? tr('Εσύ') : tr('Βοηθός')}</small><div>${md(m.text)}</div>${m.changes ? changeBox(m, i) : ''}${m.self ? selfBox() : ''}${m.err && i === H.length - 1 && !busy ? `<div class="btns"><button class="btn small" type="button" data-act="askretry" data-net>${tr('Ξαναδοκίμασε')}</button><a class="btn small" href="#aikeys">${tr('Κλειδιά AI')}</a></div>` : ''}</li>`).join('')}${busy ? `<li class="model wait"><small>${tr('Βοηθός')}</small><div>${tr('Σκέφτομαι…')}</div></li>` : ''}</ol>` +
        (!H.length
          ? `<div class="pad"><div class="chips sugg">${SUGG()
              .slice(0, 6)
              .map(s => `<button type="button" data-sugg="${A.esc(s)}">${A.esc(s)}</button>`)
              .join('')}</div></div>`
          : '') +
        `<form id="askf" class="askf"><textarea id="askq" rows="1" maxlength="1500" placeholder="${A.gkey() ? tr('Ρώτα ή ζήτα αλλαγή στο πρόγραμμα…') : tr('Ρώτα για το ταξίδι σου…')}"></textarea>${A.hasSpeech() ? `<button class="btn askmic" type="button" data-act="askmic" aria-label="${tr('Ρώτα με φωνή')}" ${busy ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3"/></svg></button>` : ''}<button class="btn pri" type="submit" ${!busy ? '' : 'disabled'}>${tr('Στείλε')}</button></form><label class="opt askvoice"><input type="checkbox" id="askvoice" ${A.S.get('tc.askvoice', false) ? 'checked' : ''}> ${tr('Διάβαζε τις απαντήσεις φωναχτά')}</label>` +
        (H.length
          ? `<div class="btns pad"><button class="btn small" type="button" data-act="askclear">${tr('Νέα συζήτηση')}</button></div>`
          : '');
      if (typed && !busy) A.$('#askq').value = typed;
      A.fitAll?.();
      const log = A.$('#chatlog');
      log?.lastElementChild?.scrollIntoView({block: 'nearest'});
    }
    // a change was asked for, and here nobody can apply it: say so, and show the two ways to do it
    const selfBox = () =>
      `<div class="chg"><p>${tr('Το πρόγραμμα δεν άλλαξε. Χωρίς κλειδί δίνω μόνο ιδέες.')}</p><div class="btns"><a class="btn pri" href="#edit">${tr('Άλλαξέ το μόνος σου')}</a><a class="btn" href="#aikeys">${tr('Βάλε δωρεάν κλειδί')}</a></div></div>`;
    function changeBox(m, i) {
      const days = m.changes.days || [];
      const names = days
        .map(d => {
          const k = A.T.days.findIndex(x => x.date === d.date);
          return k >= 0 ? `${tr('Μέρα')} ${k + 1} (${A.dm(d.date)})` : A.dm(d.date);
        })
        .join(', ');
      const st =
        m.applied === true
          ? `<b class="ok">${tr('Εφαρμόστηκε')}</b> <button class="btn small" type="button" data-askundo="${i}">${tr('Αναίρεση')}</button>`
          : m.applied === 'undone'
            ? `<span class="muted">${tr('Αναιρέθηκε')}</span>`
            : `<button class="btn small pri" type="button" data-askapply="${i}">${tr('Εφάρμοσε στο πρόγραμμα')}</button>`;
      return `<div class="chg"><small>${tr('Πρόταση αλλαγής')} · ${A.esc(names)}</small>${m.summary ? `<p>${A.esc(m.summary)}</p>` : ''}<details><summary>${tr('Δες το νέο πρόγραμμα')}</summary>${days.map(d => `<table class="mini"><caption>${A.dm(d.date)}${d.title ? ' · ' + A.esc(d.title) : ''}</caption>${(d.rows || []).map(r => `<tr><td>${A.esc(r.t || '')}</td><td>${A.esc(r.what || '')}${r.how ? `<br><small>${A.esc(r.how)}</small>` : ''}</td></tr>`).join('')}</table>`).join('')}</details><div class="btns">${st}</div></div>`;
    }
    // known places: keep coordinates and routes for rows that stay the same
    function apply(i) {
      const H = hist(),
        m = H[i];
      if (!m?.changes) return;
      const before = JSON.stringify(A.T);
      const places = new Map();
      A.T.days.forEach(d =>
        d.rows.forEach(r => {
          [r.from, r.to].forEach(p => {
            if (p?.name && p.lat != null) places.set(p.name.toLowerCase(), p);
          });
        })
      );
      A.T.stays.forEach(s => {
        if (s.lat != null)
          [s.name, s.city].filter(Boolean).forEach(n => places.set(n.toLowerCase(), {name: n, lat: s.lat, lon: s.lon}));
      });
      const old = new Map();
      A.T.days.forEach(d => d.rows.forEach(r => old.set([d.date, r.t, plain(r.what), r.mode || ''].join('|'), r)));
      const add = {
        days: m.changes.days
          .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d.date))
          .map(d => ({
            ...d,
            rows: (d.rows || []).map(r => {
              const prev = old.get([d.date, r.t || '', plain(r.what || ''), r.mode || ''].join('|'));
              if (prev) return prev;
              const P = n =>
                n ? places.get(String(n).toLowerCase()) || {name: String(n), lat: null, lon: null} : null;
              return {
                t: r.t || '',
                what: r.what || '',
                how: r.how || '',
                mode: r.mode || '',
                move: !!r.mode && r.mode !== 'walk',
                from: P(r.from),
                to: P(r.to)
              };
            })
          }))
      };
      const merged = A.merge(A.T, A.norm(add, true));
      Object.assign(A.T, A.norm(merged));
      A.S.set('tc.undo.' + A.curId, before);
      m.applied = true;
      setHist(H);
      A.saveTrip();
      A.renderAll();
      render();
      A.toast(tr('Το πρόγραμμα άλλαξε'));
    }
    function undo(i) {
      const H = hist(),
        m = H[i],
        b = A.S.get('tc.undo.' + A.curId, null);
      if (!m || !b) return;
      Object.keys(A.T).forEach(k => delete A.T[k]);
      Object.assign(A.T, A.norm(JSON.parse(b)));
      A.S.del('tc.undo.' + A.curId);
      m.applied = 'undone';
      setHist(H);
      A.saveTrip();
      A.renderAll();
      render();
      A.toast(tr('Αναιρέθηκε'));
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
      const own = (!A.gkey() || !navigator.onLine) && isPlain(q) ? localAnswer(q) : '';
      if (!own && !A.gkey() && navigator.onLine && (await TCAI.allow())) {
        busy = true;
        render();
        let text = '',
          bad = false;
        try {
          text = await TCAI.quick('', {
            system: SMALL(),
            turns: hist()
              .filter(m => !m.err)
              .slice(-6)
              .map(m => ({role: m.role === 'user' ? 'user' : 'assistant', content: bare(m.text).slice(0, 1500)}))
          });
          text = off(text)
            ? noThanks()
            : bare(text).slice(0, 5000) + `\n\n_${tr('δωρεάν AI χωρίς κλειδί: μπορεί να κάνει λάθος')}_`;
        } catch (e) {
          text = e.message || String(e);
          bad = true;
        }
        const H2 = hist();
        H2.push({role: 'model', text, err: bad, ...(!bad && isChange(q) ? {self: 1} : {}), ts: TCClock.real()});
        setHist(H2);
        busy = false;
        render();
        if (!bad && (A.S.get('tc.askvoice', false) || A.S.get('tc.askvoice1', false))) {
          A.S.del('tc.askvoice1');
          window.TCSpeak?.speak(text.replace(/\n\n_[^_]*_$/, ''));
        }
        return;
      }
      if (!A.gkey() || !navigator.onLine) {
        // no AI now: whatever the trip knows about it. A change is not something it can answer
        const L =
            own ||
            (isChange(q)
              ? navigator.onLine
                ? tr(
                    'Για αλλαγή στο πρόγραμμα χρειάζομαι το AI. Μπορείς να την κάνεις και μόνος σου από την «Επεξεργασία».'
                  )
                : tr(
                    'Για αλλαγή στο πρόγραμμα χρειάζομαι σύνδεση στο internet. Μπορείς να την κάνεις και μόνος σου από την «Επεξεργασία».'
                  )
              : localAnswer(q)),
          H2 = hist();
        H2.push({
          role: 'model',
          text:
            (L ||
              tr(
                'Χωρίς AI απαντώ σε απλές ερωτήσεις: «τι έχω σήμερα / αύριο», «πότε φεύγει το τρένο», «πού μένω απόψε», «πόσα έχω ξοδέψει», «πού τρώω φτηνά», «τι καιρό θα κάνει». Για ό,τι άλλο χρειάζομαι το AI και internet.'
              )) + `\n\n_${tr('χωρίς AI')}_`,
          ...(!own && isChange(q) ? {self: 1} : {}),
          ts: TCClock.real()
        });
        setHist(H2);
        render();
        if (L && (A.S.get('tc.askvoice', false) || A.S.get('tc.askvoice1', false))) {
          A.S.del('tc.askvoice1');
          window.TCSpeak?.speak(L);
        }
        return;
      }
      busy = true;
      render();
      try {
        const contents = hist()
          .filter(m => !m.err)
          .slice(-16)
          .map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{text: m.role === 'user' ? m.text : JSON.stringify({reply: m.text, changes: m.changes || null})}]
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
        let j;
        try {
          j = JSON.parse(out.replace(/^```(?:json)?\s*|\s*```$/g, ''));
        } catch (e) {
          j = {reply: out};
        }
        if (off(String(j.reply || ''))) j = {reply: noThanks()};
        const ch =
          j.changes && Array.isArray(j.changes.days) && j.changes.days.length
            ? {days: j.changes.days.slice(0, 31)}
            : null;
        const H2 = hist();
        H2.push({
          role: 'model',
          text: String(j.reply || '').slice(0, 6000) || '—',
          changes: ch,
          summary: ch ? String(j.summary || '').slice(0, 300) : '',
          ts: TCClock.real()
        });
        setHist(H2);
        if (A.S.get('tc.askvoice', false) || A.S.get('tc.askvoice1', false)) {
          A.S.del('tc.askvoice1');
          window.TCSpeak?.speak(String(j.reply || ''));
        }
      } catch (e) {
        const L = localAnswer(q),
          H2 = hist();
        H2.push({
          role: 'model',
          text: (e.message || String(e)) + (L ? `\n\n${tr('Από το πρόγραμμα, χωρίς AI')}:\n${L}` : ''),
          err: true,
          ts: TCClock.real()
        });
        setHist(H2);
      }
      busy = false;
      render();
    }
    return {
      init(api) {
        window.TCAsk = {send: q => send(q)};
        A = api;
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
        if (ds.askapply != null) {
          apply(+ds.askapply);
          return true;
        }
        if (ds.askundo != null) {
          undo(+ds.askundo);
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
              A.toast(e.message || String(e));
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
          A.sure(tr('Να σβηστεί η συζήτηση;')).then(y => {
            if (!y) return;
            setHist([]);
            render();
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
      _test: {context, apply, send, hist, isPlain, isChange}
    };
  })()
);

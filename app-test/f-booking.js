/* Trip Companion — bookings from an email or a ticket PDF: share the PDF / email to the app (Android share sheet) or pick
   it here, and the booking is read — offline with rules (times, stations, train, coach, seat, booking code, price) or,
   with the user's Gemini key, by the AI (also photos of tickets). Check it, then «Πρόσθεσε»: the file goes to the
   documents wallet on that day, the train row of the plan gets the seat and the code (or a new row is added), and the
   ticket list gets an entry. Undo with A.undo. Also receives shared trip files (.json) and group sync files. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      st = {file: null, text: '', res: null, busy: false, err: '', applied: false, ai: true};
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const fold = s =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ς/g, 'σ');
    const pad = n => String(n).padStart(2, '0');
    // («12 set 2027», «3 out 2027»: with the year they are months)
    const monOf = (w, y) => window.TCDocs.monOf(w) || (y && {set: 9, out: 10}[w.toLowerCase()]) || 0;
    const TRAIN =
      /\b(AVE|ALVIA|AVLO|IRYO|OUIGO|TGV(?:\s?INOUI|\s?LYRIA)?|INOUI|ICE|IC|EC|EN|RJX?|NJ|FR|FA|FB|ITALO|EST?|TER|REX?|RB|SJ|X2000|EUROSTAR|THALYS|FRECCIAROSSA|FRECCIARGENTO|RAILJET|NIGHTJET|EUROCITY|INTERCITY|EUROMED|AVANT)\s*0*(\d{2,5})\b/i;
    // the word that says «this is the code», what may stand between («(PNR)», «number»), and the code: digits and capitals, or capitals only
    const CODE = new RegExp(
      `(?<![\\p{L}\\p{N}])(?:booking\\s*(?:reference|code|number|ref\\.?|id)?|reference(?:\\s*(?:number|code))?|reservation(?:\\s*(?:number|code|id))?|confirmation(?:\\s*(?:code|number|no\\.?))?|PNR|record\\s*locator|ticket\\s*(?:code|number|no\\.?)|order\\s*(?:number|no\\.?|id)|buchungs(?:nummer|code|nr\\.?)|auftrags(?:nummer|nr\\.?)|reservierungs(?:nummer|code|nr\\.?)|localizador|c[oó]digo\\s*de\\s*(?:la\\s*)?reserva|(?:n[uú]mero|n[º°])\\s*de\\s*reserva|reserva|r[ée]f[ée]rence(?:\\s*de\\s*(?:r[ée]servation|dossier))?|code\\s*(?:de\\s*)?r[ée]servation|(?:num[ée]ro\\s*de\\s*)?dossier|codice(?:\\s*(?:di\\s*)?(?:prenotazione|biglietto|PNR|cliente))?|(?:numero\\s*(?:di\\s*)?)?prenotazione|κωδικ[όο][σς]?(?:\\s*(?:κρ[άα]τησης|επιβεβα[ίι]ωσης))?|(?:αριθμ[όο]ς|αρ\\.)\\s*(?:κρ[άα]τησης|επιβεβα[ίι]ωσης)|κρ[άα]τηση)(?![\\p{L}\\p{N}])\\s*(?:\\([^()\\n]{1,24}\\)|PNR(?!\\p{L}))?\\s*(?:is|είναι|ist|es|è)?\\s*[:#.]?\\s*#?\\s*([\\p{L}\\p{N}]{5,14})(?![\\p{L}\\p{N}])`,
      'giu'
    );
    // (a small word after «reservation» is not a code; a number needs the sign or the word «number» before it)
    const codeIn = s => {
      for (const m of s.matchAll(CODE)) {
        const c = m[1];
        if (/^[A-Z0-9]+$/.test(c) && (/\d/.test(c) ? !/^\d{5,14}$/.test(c) || /[:#]|num|nummer|αριθμ|no\.|nr|n[º°]/i.test(m[0].slice(0, -c.length)) : /^[A-Z]+$/.test(c)) && !/^(?:FROM|TRAIN|DATE|TICKET|NUMBER|CODE|DETAILS|DEPART\w*|ARRIV\w*)$/.test(c)) return c;
      }
      return '';
    };
    const COACH =
      /(?:coach|car\b|wagen|voiture|coche|carrozza|vagone|βαγ[όο]νι)\s*(?:no\.?|nr\.?|n[º°]|:)?\s*(\d{1,3})/i;
    const SEAT =
      /(?:seat|sitzplatz|platz|place|plaza|asiento|posto|θ[έε]ση)\s*(?:no\.?|nr\.?|n[º°]|:)?\s*(\d{1,3}[A-F]?)\b/i;
    const PRICE = /(?:€\s?(\d[\d.,]*[.,]\d{2})|(\d[\d.,]*[.,]\d{2})\s?(?:€|EUR\b))/;
    // words around a station that are not its name. At its start: also «from», «de», «von»; inside it they belong to it («Gare de Lyon»)
    const L0 = '(?<![\\p{L}\\p{N}])',
      L1 = '(?![\\p{L}\\p{N}])',
      LABEL =
        'dep(?:art(?:ure|s|ing)?)?|arr(?:iv(?:al|es?|ing))?|abfahrt|abreise|ankunft|ab|an|salida|llegada|sale|llega|d[ée]part|arriv[ée]e|partenza|arrivo|αναχ[ώω]ρηση|[άα]φιξη|time|hora|or[ae]|heure|ώρα|uhr|date|datum|fecha|data|ημερομην[ίι]α',
      LEAD = new RegExp(`^(?:[\\s.,:;|•·→>–—*()-]+|(?:${LABEL}|station(?=\\s*:)|σταθμ[όο]ς|from|to|at|von|nach|um|desde|hasta|de(?!\\s+panne)|da(?!\\s+nang)|per|alle|από|προς|στις)${L1}\\.?:?)+`, 'iu'),
      TAIL = new RegExp(`(?:[\\s.,:;|•·→>–—*(-]+|${L0}(?:${LABEL}|at|um|στις|alle)${L1}\\.?:?)+$`, 'iu'),
      PLAT = new RegExp(`[,(]?\\s*${L0}(?:gl(?:eis)?|bahnsteig|platform|plat|plt|track|voie|v[ií]a|and[ée]n|binario|bin|spoor|αποβ[άα]θρα|πλατφ[όο]ρμα)\\.?\\s*:?\\s*(\\d{1,2}\\s?[a-z]?)${L1}\\)?`, 'giu'),
      SEATS = new RegExp(`[,(]?\\s*${L0}(?:coach|car|wagen|voiture|coche|carrozza|vagone|βαγ[όο]νι|seat|sitzplatz|platz|plaza|asiento|posto|θ[έε]ση)\\s*(?:no\\.?|nr\\.?|n[º°]|:)?\\s*\\d{1,3}[A-F]?${L1}`, 'giu'),
      WDAY = new RegExp(`${L0}(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?${L1}|${L0}(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo|(?:luned|marted|mercoled|gioved|venerd)[iì]|sabato|domenica|δευτ[έε]ρα|τρ[ίι]τη|τετ[άα]ρτη|π[έε]μπτη|παρασκευ[ήη]|σ[άα]ββατο|κυριακ[ήη])${L1}`, 'giu'),
      DAYW = new RegExp(`${L0}(?<![:.,])(\\d{1,2})(?:st|nd|rd|th|η|ης|\\.)?\\s+(?:de\\s+|του\\s+)?(\\p{L}{3,12})\\.?(?:,?\\s+(?:de\\s+)?(\\d{4}))?${L1}`, 'giu'),
      MDAY = new RegExp(`${L0}(\\p{L}{3,12})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${L1}(?!\\s*[:.]\\d)`, 'giu');
    // the dates that are written with words, out of a line
    const noDate = s => s.replace(DAYW, (m, a, w, y) => (monOf(w, y) ? ' ' : m)).replace(MDAY, (m, w, a, y) => (monOf(w, y) ? ' ' : m));

    // ---------- rules: text → {legs: [{date, dep, arr, from, to, train}], coach, seat, code, price}
    function dateIn(s, year0) {
      let m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s);
      if (m) return `${m[1]}-${m[2]}-${m[3]}`;
      m = /\b(\d{1,2})[./](\d{1,2})[./](\d{2,4})\b/.exec(s);
      if (m) {
        const y = m[3].length === 2 ? '20' + m[3] : m[3],
          // day first; month first only when it cannot be otherwise, or when only that is in the trip («07/03/2027» of an American ticket)
          L = [[m[2], m[1]], [m[1], m[2]]].filter(([a, b]) => +a >= 1 && +a <= 12 && +b >= 1 && +b <= 31).map(([a, b]) => `${y}-${pad(a)}-${pad(b)}`),
          D = A.T?.days || [];
        if (L.length) return L.find(d => D.some(x => x.date === d)) || L[0];
      }
      for (const [r, d, w] of [[DAYW, 1, 2], [MDAY, 2, 1]])
        for (const x of s.matchAll(r)) if (monOf(x[w], x[3]) && (x[3] || year0) && +x[d] >= 1 && +x[d] <= 31) return `${x[3] || year0}-${pad(monOf(x[w], x[3]))}-${pad(x[d])}`;
      return '';
    }
    function parse(text) {
      text = TCClock.h24(text);
      const lines = text
        .split(/\n+/)
        .map(l => l.replace(/\s+/g, ' ').trim())
        .filter(Boolean);
      const year0 = (A.T?.days[0]?.date || '').slice(0, 4) || String(TCClock.realDate().getFullYear());
      const res = {legs: [], coach: '', seat: '', code: '', price: null};
      const all = lines.join('\n');
      res.code = codeIn(all);
      res.coach = COACH.exec(all)?.[1] || '';
      res.seat = SEAT.exec(all)?.[1] || '';
      const p = PRICE.exec(all);
      res.price = p ? TCNum(p[1] || p[2]) : null;
      // events: a time with a place on the same line (or the next line when the line is only a time)
      let date = '',
        ev = [],
        train = '';
      const DATES = /\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g;
      lines.forEach((l, i) => {
        const d = dateIn(l, year0);
        if (d) date = d;
        l = l.replace(DATES, ' '); // «20.12.2026» is a date, not 20:12
        const tm = TRAIN.exec(l);
        if (tm) train = (tm[1].toUpperCase() + ' ' + tm[2]).replace(/\s+/g, ' ');
        const times = [...l.matchAll(/\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/g)];
        if (!times.length) return;
        let place = clean(l),
          pf = platIn(l);
        if (!/\p{L}{3}/u.test(place) && lines[i + 1] && !/\d[:.]\d\d/.test(lines[i + 1]))
          (place = clean(lines[i + 1])), (pf = pf || platIn(lines[i + 1]));
        if (times.length >= 2 && /→|->| - | – /.test(l)) {
          // «16:31 Barcelona Sants → 21:30 Marseille» on one line
          const parts = l.split(/→|->| – | - /);
          if (parts.length >= 2) {
            ev.push({t: times[0][0].replace(/[.h]/, ':'), place: clean(parts[0]), pf: platIn(parts[0]), date, train});
            ev.push({t: times[1][0].replace(/[.h]/, ':'), place: clean(parts[1]), pf: platIn(parts[1]), date, train});
            return;
          }
        }
        if (/\p{L}{3}/u.test(place))
          ev.push({t: times[0][0].replace(/[.h]/, ':'), place, pf, date, train});
      });
      function clean(s) {
        return noDate(
          s
            .replace(DATES, ' ')
            .replace(/\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/g, ' ')
            .replace(PLAT, ' ')
            .replace(SEATS, ' ')
        )
          .replace(WDAY, ' ')
          .replace(TRAIN, ' ')
          .replace(/[|•·→>]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(LEAD, '')
          .replace(TAIL, '')
          .trim()
          .slice(0, 60);
      }
      function platIn(s) {
        PLAT.lastIndex = 0;
        return (PLAT.exec(s)?.[1] || '').replace(/\s/g, '');
      }
      // pair departures with arrivals
      for (let i = 0; i + 1 < ev.length; i += 2) {
        const a = ev[i],
          b = ev[i + 1];
        if (a.place.toLowerCase() === b.place.toLowerCase()) {
          i--;
          continue;
        }
        res.legs.push({
          date: a.date || b.date || '',
          dep: pad(a.t.split(':')[0]) + ':' + a.t.split(':')[1],
          arr: pad(b.t.split(':')[0]) + ':' + b.t.split(':')[1],
          from: a.place,
          to: b.place,
          ...(a.pf ? {pf: a.pf} : {}),
          train: a.train || b.train || train
        });
      }
      // «From X to Y» without times on the same line
      if (!res.legs.length) {
        const m =
          /(?<![\p{L}\p{N}])(?:from|von|de|desde|da|από)(?!\p{L})\s*:?\s*([^\n,]+?)\s+(?:to|nach|à|a|hasta|per|προς)(?!\p{L})\s*:?\s*([^\n,]+)/iu.exec(all);
        const t = [...all.matchAll(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/g)].map(x => pad(x[1]) + ':' + x[2]);
        if (m)
          res.legs.push({
            date: dateIn(all, year0),
            dep: t[0] || '',
            arr: t[1] || '',
            from: clean(m[1]),
            to: clean(m[2]),
            train
          });
      }
      return res;
    }
    // ---------- with Gemini
    // i18n-off
    const PROMPT = `Read this train / bus / flight booking (email, ticket or PDF text) and return ONLY JSON:
{"legs":[{"date":"YYYY-MM-DD","dep":"HH:MM","arr":"HH:MM","from":"station","to":"station","train":"e.g. AVE 3141"}],"coach":"","seat":"","code":"booking reference","price":number or null,"operator":""}
One leg per train (a change of trains = two legs). Use the local times printed on the ticket. Leave unknown fields empty.`;
    // i18n-on
    async function viaAI(file, text) {
      const parts = [{text: PROMPT + (text ? '\n\n' + text.slice(0, 14000) : '')}];
      if (file && /^image\//.test(file.type))
        parts.push({inline_data: {mime_type: file.type, data: await TCFiles.b64(file)}});
      const out = await A.gemini('', {contents: [{role: 'user', parts}], temperature: 0.1});
      const j = JSON.parse(
        String(out)
          .replace(/^```(?:json)?|```$/g, '')
          .trim()
      );
      return {
        legs: (j.legs || []).map(l => ({
          date: l.date || '',
          dep: l.dep || '',
          arr: l.arr || '',
          from: l.from || '',
          to: l.to || '',
          train: l.train || ''
        })),
        coach: j.coach || '',
        seat: j.seat || '',
        code: j.code || '',
        price: j.price ?? null
      };
    }
    async function read() {
      st.busy = true;
      st.err = '';
      st.res = null;
      st.applied = null;
      render();
      try {
        let text = st.text;
        // a photo becomes one that opens everywhere, before it is read or kept (an iPhone's HEIC does not)
        if (st.file && ((await TCFiles.kindOf(st.file)) || /^image\//.test(st.file.type))) {
          const b = await TCFiles.shrink(st.file, 2000, 0.85).catch(e => (TCFiles.sorry([[st.file, e]]), null));
          if (!b) {
            st = {...st, file: null, saved: null};
            return;
          }
          if (b !== st.file) st.file = new File([b], (st.file.name || 'photo').replace(/\.\w+$/, '') + '.jpg', {type: b.type});
        }
        if (st.file && !/^image\//.test(st.file.type)) text = (await TCDocs.extract(st.file)).text;
        st.text = text || '';
        const useAI = st.ai && A.gkey() && navigator.onLine;
        if (useAI) {
          try {
            st.res = await viaAI(st.file, st.text);
          } catch (e) {
            st.err = (e.message || String(e)) + ' · ' + tr('Διάβασμα με κανόνες.');
          }
        }
        if (!st.res || !st.res.legs.length) {
          const r = parse(st.text);
          if (!st.res || r.legs.length)
            st.res = {
              ...r,
              code: r.code || st.res?.code || '',
              seat: r.seat || st.res?.seat || '',
              coach: r.coach || st.res?.coach || ''
            };
        }
        if (!st.res.legs.length)
          st.res.legs.push({date: A.T.days[A.curDay()]?.date || '', dep: '', arr: '', from: '', to: '', train: ''});
        if (/^image\//.test(st.file?.type || '') && !useAI)
          st.err = tr(
            'Από φωτογραφία διαβάζει μόνο το AI (κλειδί Gemini). Συμπλήρωσε τα στοιχεία με το χέρι ή απλώς κράτησε τη φωτογραφία στα έγγραφα.'
          );
      } catch (e) {
        st.err = e.message || String(e);
      } finally {
        st.busy = false;
        render();
      }
    }
    // ---------- into the trip
    function apply() {
      if (!st.res || st.applied?.id === A.curId) return;
      let to = null;
      const u = A.undoable(() => (to = write()));
      if (!u) return; // nothing changed, and it was said
      keepFile(to);
      A.renderAll();
      st.applied = u;
      render();
      A.done(tr('Η κράτηση μπήκε στο ταξίδι'));
    }
    function write() {
      const R = st.res;
      const extra = [
        R.coach ? `${tr('Βαγόνι')} ${R.coach}` : '',
        R.seat ? `${tr('θέση')} ${R.seat}` : '',
        R.code ? `${tr('Κωδικός')} ${R.code}` : ''
      ]
        .filter(Boolean)
        .join(', ');
      let firstDate = '';
      R.legs.forEach(l => {
        const d = A.T.days.find(x => x.date === l.date);
        if (!d) return;
        firstDate = firstDate || l.date;
        const m = A.mins(l.dep),
          f1 = fold(l.from).split(' ')[0],
          t1 = fold(l.to).split(' ')[0];
        const row = d.rows.find(
          r =>
            (r.mode === 'train' || r.move) &&
            ((m != null && A.mins(r.t) != null && Math.abs(A.mins(r.t) - m) <= 30) ||
              (f1 && t1 && fold(plain(r.what)).includes(f1) && fold(plain(r.what)).includes(t1)))
        );
        const info = [l.pf ? `${tr('Αποβάθρα')} ${l.pf}` : '', l.arr ? `${tr('Άφιξη')} ${l.arr}` : '', extra].filter(Boolean).join(' · ');
        if (row) {
          if (l.dep) row.t = l.dep;
          if (l.train && !fold(plain(row.what)).includes(fold(l.train))) row.what = `${l.train} · ${row.what}`;
          row.how = [info + '.', plain(row.how)].filter(Boolean).join(' ');
        } else {
          d.rows.push({
            t: l.dep,
            what: `${l.train ? l.train + ' ' : ''}${l.from} → ${l.to}`,
            how: info ? info + '.' : '',
            mode: 'train',
            move: true,
            from: {name: l.from, lat: null, lon: null},
            to: {name: l.to, lat: null, lon: null}
          });
          d.rows.sort((a, b) => (A.mins(a.t) ?? 9999) - (A.mins(b.t) ?? 9999));
        }
      });
      const L0 = R.legs[0],
        Ln = R.legs[R.legs.length - 1];
      if (L0)
        A.T.tickets.push({
          title: `${L0.train || tr('Εισιτήριο')} ${L0.from} → ${Ln.to}`,
          when: `${L0.date ? A.dm(L0.date) + ' ' : ''}${L0.dep}${Ln.arr ? '–' + Ln.arr : ''}`,
          code: R.code || '',
          note: [extra, R.price != null ? `${R.price} €` : ''].filter(Boolean).join(' · ')
        });
      A.saveTrip();
      return {firstDate, title: `${L0?.train || tr('Εισιτήριο')} ${L0?.from || ''} → ${Ln?.to || ''}`.trim()};
    }
    // the file into the documents wallet, on that day
    function keepFile({firstDate, title}) {
      if (st.file && !st.saved) {
        (async () => {
          const b = await TCFiles.shrink(st.file),
            fid = await TCFiles.put(b, st.file.name || 'ticket');
          const L = A.S.get('tc.docs.' + A.curId, []);
          L.push({
            id: fid,
            name: st.file.name || 'ticket',
            title,
            kind: 'ticket',
            date: firstDate,
            type: b.type,
            size: b.size,
            ts: TCClock.real()
          });
          if (!A.S.set('tc.docs.' + A.curId, L)) return TCFiles.del(fid);
          st.saved = fid;
          A.renderToday();
        })().catch(() => {}); // (said by TCFiles)
      }
    }
    async function undo() {
      if (!(await A.undo(st.applied))) return;
      st.applied = null;
      render();
    }
    function render() {
      const el = A.$('#bookbody');
      if (!el || !A.T) return;
      const R = st.res,
        days = A.T.days;
      const inp = (i, k, v, ph, w) =>
        `<input type="text" data-bk="${i}.${k}" value="${A.esc(v || '')}" placeholder="${A.esc(ph)}" ${w ? `style="max-width:${w}"` : ''}>`;
      el.innerHTML = `<div class="pad">
      <div class="btns" style="margin-top:0"><button class="btn pri" type="button" data-act="bkfile">${tr('Διάλεξε PDF, email ή φωτογραφία')}</button></div>
      ${st.file ? `<p class="muted">${tr('Αρχείο')}: ${A.esc(st.file.name || '')} · ${TCFiles.size(st.file.size)}</p>` : ''}
      <label class="fl"><span>${tr('Ή επικόλλησε το κείμενο του email επιβεβαίωσης')}</span><textarea id="bktext" rows="4">${A.esc(st.file ? '' : st.text)}</textarea></label>
      ${A.gkey() ? `<label class="opt"><input type="checkbox" id="bkai" ${st.ai ? 'checked' : ''}> ${tr('Διάβασμα με AI (Gemini), πιο σωστό· χωρίς internet με κανόνες')}</label>` : ''}
      <div class="btns"><button class="btn" type="button" data-act="bkread" ${st.busy ? 'disabled' : ''}>${st.busy ? tr('Διαβάζω…') : tr('Διάβασε την κράτηση')}</button></div>
      ${st.err ? `<p class="muted">${A.esc(st.err)}</p>` : ''}</div>
    ${
      R
        ? `<div class="sec"><h3>${tr('Τι βρέθηκε')}</h3><p class="muted">${tr('Διόρθωσε ό,τι δεν είναι σωστό.')}</p>
      ${R.legs
        .map(
          (
            l,
            i
          ) => `<div class="bkleg"><label class="fl"><span>${tr('Μέρα')}</span><select data-bk="${i}.date">${days.map((d, k) => `<option value="${d.date}" ${d.date === l.date ? 'selected' : ''} ${A.opt({n: k + 1, date: d.date, a: A.txt(d.title || d.route || '') || `${tr('Μέρα')} ${k + 1}`})}>${tr('Μέρα')} ${k + 1} · ${A.wd(d.date)} ${A.dm(d.date)}</option>`).join('')}${l.date && !days.some(d => d.date === l.date) ? `<option value="${l.date}" selected>${l.date} (${tr('εκτός ταξιδιού')})</option>` : ''}</select></label>
        <div class="bkg">${inp(i, 'dep', l.dep, tr('Αναχ.'), '6em')}${inp(i, 'from', l.from, tr('Από'))}${inp(i, 'arr', l.arr, tr('Άφιξη'), '6em')}${inp(i, 'to', l.to, tr('Προς'))}${inp(i, 'train', l.train, tr('Τρένο (π.χ. AVE 3141)'))}</div></div>`
        )
        .join('')}
      <div class="bkg">${inp('x', 'coach', R.coach, tr('Βαγόνι'), '7em')}${inp('x', 'seat', R.seat, tr('Θέση'), '7em')}${inp('x', 'code', R.code, tr('Κωδικός κράτησης'))}</div>
      <div class="btns">${st.applied?.id === A.curId ? `<b class="okt">${A.mark()}${tr('Μπήκε στο ταξίδι')}</b>${A.undoHere(st.applied) ? ` <button class="btn" type="button" data-act="bkundo">${tr('Αναίρεση')}</button>` : ''}` : `<button class="btn pri" type="button" data-act="bkapply">${tr('Πρόσθεσε στο ταξίδι')}</button>`}</div>
      <p class="muted">${tr('Το αρχείο μπαίνει στα Έγγραφα, η θέση και ο κωδικός στη γραμμή του τρένου, και η κράτηση στα Εισιτήρια.')}</p></div>`
        : ''
    }`;
    }
    // a file or text shared to the app from another app
    async function received(sh) {
      if (sh.planb) {
        window.TCDepart?.open(sh.planb, sh.late);
        return;
      } // the notification of a delay
      if (sh.times) {
        const id = /^(?:out\|)?([^~|]+)~/.exec(sh.key || '')?.[1];
        if (id && !A.switchTo(id)) return;
        location.hash = '#times';
        return;
      }
      if (sh.quick) {
        location.hash = '#money';
        setTimeout(() => A.$('#amt')?.focus(), 300);
        return;
      } // the widget's «+ €»
      try {
        let file = null;
        if (sh.path) {
          const r = await fetch(window.Capacitor.convertFileSrc(sh.path));
          const b = await r.blob();
          file = new File([b], sh.name || 'shared', {type: sh.mime || b.type});
        }
        const text = sh.text || '';
        if (/TCJ1:/.test(text) && window.TCSync?.join(text)) return; // an invitation to a group
        // a trip file or a group sync file?
        if ((file && /json/.test(sh.mime || '')) || /\.json$/i.test(sh.name || '') || /^\s*\{/.test(text)) {
          const s = file ? await file.text() : text;
          if (/"tc-sync"/.test(s.slice(0, 400))) {
            window.TCGroup?.receive(s);
            return;
          }
          if (/"(days|schema)"/.test(s.slice(0, 4000))) {
            location.hash = '#import';
            setTimeout(() => {
              const t = A.$('#imptext');
              if (t) {
                t.value = s;
                A.$('[data-check=imptext]')?.click();
              }
            }, 80);
            return;
          }
        }
        if (!A.T) {
          A.toast(tr('Άνοιξε πρώτα ένα ταξίδι.'));
          return;
        }
        st = {...st, file, text: file ? '' : text, res: null, applied: false, saved: null};
        location.hash = '#booking';
        setTimeout(read, 60);
      } catch (e) {
        A.toast(e.message || String(e));
      }
    }
    return {
      init(api) {
        A = api;
        document.addEventListener('input', e => {
          const k = e.target.dataset?.bk;
          if (k && st.res) {
            const [i, f] = k.split('.');
            if (i === 'x') st.res[f] = e.target.value.trim();
            else st.res.legs[+i][f] = e.target.value.trim();
            st.applied = null;
          }
          if (e.target.id === 'bktext') {
            st.text = e.target.value;
            st.file = null;
          }
        });
        document.addEventListener('change', e => {
          const k = e.target.dataset?.bk;
          if (k && st.res && e.target.tagName === 'SELECT') {
            const [i, f] = k.split('.');
            st.res.legs[+i][f] = e.target.value;
          }
          if (e.target.id === 'bkai') st.ai = e.target.checked;
        });
        // Android share sheet → the app
        const N = window.TCClock.plug('TCNative');
        if (N?.shared) {
          N.addListener?.('shared', sh => received(sh));
          setTimeout(
            () =>
              N.shared()
                .then(sh => {
                  // (also a notification or the widget that opened a closed app)
                  if (sh && (sh.path || sh.text || sh.planb || sh.times || sh.quick)) received(sh);
                })
                .catch(() => {}),
            700
          );
        }
      },
      views: {
        booking() {
          render();
        }
      },
      click(t, ds) {
        if (ds.act === 'bkfile') {
          TCFiles.pick({accept: 'application/pdf,image/*,.eml,.txt,text/plain,message/rfc822'}).then(f => {
            if (f[0]) {
              st = {...st, file: f[0], text: '', res: null, applied: false, saved: null};
              read();
            }
          });
          return true;
        }
        if (ds.act === 'bkread') {
          if (!st.file && !st.text.trim()) {
            A.toast(tr('Διάλεξε αρχείο ή επικόλλησε κείμενο.'));
            return true;
          }
          read();
          return true;
        }
        if (ds.act === 'bkapply') {
          apply();
          return true;
        }
        if (ds.act === 'bkundo') {
          undo();
          return true;
        }
        return false;
      },
      _test: {
        parse,
        dateIn,
        apply,
        received,
        st: () => st,
        set: v => {
          st = {...st, ...v};
        }
      }
    };
  })()
);

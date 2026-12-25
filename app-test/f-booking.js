/* Trip Companion — bookings from an email or a ticket PDF: share the PDF / email to the app (Android share sheet) or pick
   it here, and the booking is read — offline with rules (times, stations, train, coach, seat, booking code, price) or,
   with the user's Gemini key, by the AI (also photos of tickets). Check it, then «Πρόσθεσε»: the file goes to the
   documents wallet on that day, the train row of the plan gets the seat and the code (or a new row is added), and the
   ticket list gets an entry. Undo with tc.undo.<id>. Also receives shared trip files (.json) and group sync files. */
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
    const MON = {
      jan: 1,
      feb: 2,
      mar: 3,
      apr: 4,
      may: 5,
      jun: 6,
      jul: 7,
      aug: 8,
      sep: 9,
      oct: 10,
      nov: 11,
      dec: 12,
      ene: 1,
      abr: 4,
      ago: 8,
      dic: 12,
      janv: 1,
      fevr: 2,
      mars: 3,
      avr: 4,
      mai: 5,
      juin: 6,
      juil: 7,
      aout: 8,
      sept: 9,
      okt: 10,
      dez: 12,
      maerz: 3,
      marz: 3,
      gen: 1,
      mag: 5,
      giu: 6,
      lug: 7,
      set: 9,
      ott: 10,
      ιαν: 1,
      φεβ: 2,
      μαρ: 3,
      απρ: 4,
      μαι: 5,
      ιουν: 6,
      ιουλ: 7,
      αυγ: 8,
      σεπ: 9,
      οκτ: 10,
      νοε: 11,
      δεκ: 12
    };
    const monOf = w => {
      w = fold(w).replace(/[^a-zα-ω]/g, '');
      for (let n = Math.min(5, w.length); n >= 3; n--) if (MON[w.slice(0, n)]) return MON[w.slice(0, n)];
      return 0;
    };
    const TRAIN =
      /\b(AVE|ALVIA|AVLO|IRYO|OUIGO|TGV(?:\s?INOUI|\s?LYRIA)?|INOUI|ICE|IC|EC|EN|RJX?|NJ|FR|FA|FB|ITALO|EST?|TER|REX?|RB|SJ|X2000|EUROSTAR|THALYS|FRECCIAROSSA|FRECCIARGENTO|RAILJET|NIGHTJET|EUROCITY|INTERCITY|EUROMED|AVANT)\s*0*(\d{2,5})\b/i;
    const CODE =
      /(?:booking\s*(?:reference|code|number|ref\.?)|reference\s*(?:number)?|confirmation\s*(?:code|number)|\bPNR\b|buchungs(?:nummer|code)|auftragsnummer|localizador|c[oó]digo\s*de\s*reserva|r[ée]f[ée]rence(?:\s*de\s*(?:r[ée]servation|dossier))?|code\s*(?:de\s*)?r[ée]servation|num[ée]ro\s*de\s*dossier|codice\s*(?:prenotazione|biglietto|PNR)|κωδικ[όο]σ?\s*κρ[άα]τησης)\s*[:#.]?\s*([A-Z0-9]{5,14})/i;
    const COACH =
      /(?:coach|car\b|wagen|voiture|coche|carrozza|vagone|βαγ[όο]νι)\s*(?:no\.?|nr\.?|n[º°]|:)?\s*(\d{1,3})/i;
    const SEAT =
      /(?:seat|sitzplatz|platz|place|plaza|asiento|posto|θ[έε]ση)\s*(?:no\.?|nr\.?|n[º°]|:)?\s*(\d{1,3}[A-F]?)\b/i;
    const PRICE = /(?:€\s?(\d{1,4}[.,]\d{2})|(\d{1,4}[.,]\d{2})\s?(?:€|EUR\b))/;
    const KEYW =
      /\b(dep(?:art(?:ure|s)?)?|arr(?:iv(?:al|e|ée)?)?|abfahrt|ankunft|ab|an|salida|llegada|d[ée]part|arriv[ée]e|partenza|arrivo|from|to|von|nach|de|desde|hasta|da|per|αναχ[ώω]ρηση|[άα]φιξη|από|προς|gleis|platform|track|v[ií]a|voie|binario|time|ora|hora|heure)\b\.?:?/gi;

    // ---------- rules: text → {legs: [{date, dep, arr, from, to, train}], coach, seat, code, price}
    function dateIn(s, year0) {
      let m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s);
      if (m) return `${m[1]}-${m[2]}-${m[3]}`;
      m = /\b(\d{1,2})[./](\d{1,2})[./](\d{2,4})\b/.exec(s);
      if (m) {
        const y = m[3].length === 2 ? '20' + m[3] : m[3];
        if (+m[2] <= 12) return `${y}-${pad(m[2])}-${pad(m[1])}`;
      }
      m = /\b(\d{1,2})\.?\s+([A-Za-zÀ-ÿΑ-Ωα-ωάέήίόύώ]{3,12})\.?,?\s+(\d{4})\b/.exec(s);
      if (m && monOf(m[2])) return `${m[3]}-${pad(monOf(m[2]))}-${pad(m[1])}`;
      m = /\b([A-Za-zÀ-ÿ]{3,12})\.?\s+(\d{1,2}),?\s+(\d{4})\b/.exec(s);
      if (m && monOf(m[1])) return `${m[3]}-${pad(monOf(m[1]))}-${pad(m[2])}`;
      m = /\b(\d{1,2})\.?\s+([A-Za-zÀ-ÿΑ-Ωα-ωάέήίόύώ]{3,12})\b/.exec(s);
      if (m && monOf(m[2]) && year0) return `${year0}-${pad(monOf(m[2]))}-${pad(m[1])}`;
      return '';
    }
    function parse(text) {
      const lines = text
        .split(/\n+/)
        .map(l => l.replace(/\s+/g, ' ').trim())
        .filter(Boolean);
      const year0 = (A.T?.days[0]?.date || '').slice(0, 4) || String(TCClock.realDate().getFullYear());
      const res = {legs: [], coach: '', seat: '', code: '', price: null};
      const all = lines.join('\n');
      res.code = CODE.exec(all)?.[1] || '';
      res.coach = COACH.exec(all)?.[1] || '';
      res.seat = SEAT.exec(all)?.[1] || '';
      const p = PRICE.exec(all);
      res.price = p ? parseFloat((p[1] || p[2]).replace(',', '.')) : null;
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
        let place = l
          .replace(/\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/g, ' ')
          .replace(KEYW, ' ')
          .replace(TRAIN, ' ')
          .replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/g, ' ')
          .replace(/[|•·→>–—-]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!/[A-Za-zÀ-ÿΑ-Ωα-ω]{3}/.test(place) && lines[i + 1] && !/\d[:.]\d\d/.test(lines[i + 1]))
          place = lines[i + 1].replace(KEYW, ' ').trim();
        if (times.length >= 2 && /→|->| - | – /.test(l)) {
          // «16:31 Barcelona Sants → 21:30 Marseille» on one line
          const parts = l.split(/→|->| – | - /);
          if (parts.length >= 2) {
            ev.push({t: times[0][0].replace(/[.h]/, ':'), place: clean(parts[0]), date, train});
            ev.push({t: times[1][0].replace(/[.h]/, ':'), place: clean(parts[1]), date, train});
            return;
          }
        }
        if (/[A-Za-zÀ-ÿΑ-Ωα-ω]{3}/.test(place))
          ev.push({t: times[0][0].replace(/[.h]/, ':'), place: clean(place), date, train});
      });
      function clean(s) {
        return s
          .replace(/\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/g, ' ')
          .replace(KEYW, ' ')
          .replace(TRAIN, ' ')
          .replace(/[|•·]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 60);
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
          train: a.train || b.train || train
        });
      }
      // «From X to Y» without times on the same line
      if (!res.legs.length) {
        const m =
          /(?:from|von|de|desde|da|από)\s*:?\s*([^\n,]+?)\s+(?:to|nach|à|a|hasta|per|προς)\s*:?\s*([^\n,]+)/i.exec(all);
        const t = [...all.matchAll(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/g)].map(x => pad(x[1]) + ':' + x[2]);
        if (m)
          res.legs.push({
            date: dateIn(all, year0),
            dep: t[0] || '',
            arr: t[1] || '',
            from: m[1].trim(),
            to: m[2].trim(),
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
      st.applied = false;
      render();
      try {
        let text = st.text;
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
      const R = st.res;
      if (!R) return;
      A.S.set('tc.undo.' + A.curId, JSON.stringify(A.T));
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
        const info = [l.arr ? `${tr('Άφιξη')} ${l.arr}` : '', extra].filter(Boolean).join(' · ');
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
      // the file into the documents wallet, on that day
      if (st.file && !st.saved) {
        (async () => {
          const b = await TCFiles.shrink(st.file),
            fid = await TCFiles.put(b, st.file.name || 'ticket');
          const L = A.S.get('tc.docs.' + A.curId, []);
          L.push({
            id: fid,
            name: st.file.name || 'ticket',
            title: `${L0?.train || tr('Εισιτήριο')} ${L0?.from || ''} → ${Ln?.to || ''}`.trim(),
            kind: 'ticket',
            date: firstDate,
            type: b.type,
            size: b.size,
            ts: TCClock.real()
          });
          A.S.set('tc.docs.' + A.curId, L);
          st.saved = fid;
          A.renderToday();
        })();
      }
      A.renderAll();
      st.applied = true;
      render();
      A.toast(tr('Η κράτηση μπήκε στο ταξίδι'));
    }
    function undo() {
      const b = A.S.get('tc.undo.' + A.curId, null);
      if (!b) return;
      Object.keys(A.T).forEach(k => delete A.T[k]);
      Object.assign(A.T, A.norm(JSON.parse(b)));
      A.S.del('tc.undo.' + A.curId);
      A.saveTrip();
      A.renderAll();
      st.applied = false;
      render();
      A.toast(tr('Αναιρέθηκε'));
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
      <div class="btns">${st.applied ? `<b class="ok">${tr('Μπήκε στο ταξίδι')}</b> <button class="btn" type="button" data-act="bkundo">${tr('Αναίρεση')}</button>` : `<button class="btn pri" type="button" data-act="bkapply">${tr('Πρόσθεσε στο ταξίδι')}</button>`}</div>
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
            st.applied = false;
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

/* Dromolo — a trip by hand, one question at a time (#wizard):
   1 name and dates · 2 cities and nights · 3 journeys, picked from the real timetable · 4 places to stay · 5 pass and budget ·
   6 what to see · 7 what the traveller likes (interests.js) · 8 summary. Then every day can be corrected before it is saved (f-day.js). Each step explains itself in a small pop-up the first time («?» shows it again), «Back» (also the
   phone's) goes one slide back, optional steps can be skipped. What is written is kept in tc.wiz until the trip is made.
   The full editor stays for changes afterwards. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const LAST = 7;
    let A,
      D = null, // the draft
      dir = 1,
      opts = {}, // journey → {L, busy, err}
      hints = {}, // suggestions under the city being typed
      typing = 0;
    const EMPTY = () => ({
      i: 0,
      title: '',
      start: '',
      home: {name: ''},
      back: true,
      cities: [{name: '', n: 2}],
      legs: {},
      stays: {},
      kind: '', // hostel, room, hotel; '' = from the budget
      wish: '', // in a few words, for the whole trip
      see: {}, // and for each city
      ideas: null, // what they mean (f-wish.js): {of, by, cities: {name: {ideas, keep}}}
      pass: {on: false, name: '', days: ''},
      by: '', // the means that their words name
      avoid: [], // and those that they refuse
      budget: '',
      cur: 'EUR',
      people: '',
      prefs: {likes: {}, pace: '', free: false, walk: ''},
    });
    const STEPS = () => [
      [
        tr('Όνομα και ημερομηνία'),
        tr('Πότε ξεκινάς;'),
        tr(
          'Γράψε πότε φεύγεις. Το όνομα βάλ’ το αν θέλεις· αλλιώς το βγάζω από τις πόλεις. Πόσες μέρες θα λείψεις βγαίνει μόνο του στο επόμενο βήμα.'
        )
      ],
      [
        tr('Πόλεις και νύχτες'),
        tr('Πού θα πας;'),
        tr(
          'Βάλε τις πόλεις με τη σειρά που θα τις δεις και πόσες νύχτες μένεις σε κάθε μία. Διάλεξε από τις προτάσεις για να βρω μετά τα τρένα.'
        )
      ],
      [
        tr('Μετακινήσεις'),
        tr('Πώς πας από πόλη σε πόλη;'),
        TCServer.shut()
          ? tr('Διάλεξε με τι πας και γράψε την ώρα από το εισιτήριό σου. Αν δεν την ξέρεις ακόμα, άφησέ την κενή.')
          : tr('Για κάθε διαδρομή σου δείχνω αληθινά τρένα από το δρομολόγιο. Πάτα αυτό που θέλεις, ή γράψε δική σου ώρα.')
      ],
      [
        tr('Καταλύματα'),
        tr('Πού κοιμάσαι;'),
        tr(
          'Αν έχεις κλείσει κάτι, γράψε όνομα και διεύθυνση και θα το βρίσκεις κάθε βράδυ στο «Σήμερα». Αν όχι, παράλειψέ το.'
        )
      ],
      [
        D && rails() ? tr('Πάσο και χρήματα') : tr('Χρήματα'),
        D && rails() ? tr('Πάσο και budget') : tr('Πόσα θα ξοδέψεις;'),
        D && rails()
          ? tr('Με το πάσο η εφαρμογή μετρά τις μέρες του. Με το budget βλέπεις πόσα σου μένουν όσο ταξιδεύεις.')
          : tr('Με το budget βλέπεις πόσα σου μένουν όσο ταξιδεύεις.')
      ],
      [
        tr('Τι θα δεις'),
        tr('Τι θέλεις να δεις;'),
        tr(
          'Γράψε ό,τι έχεις στο μυαλό σου, έστω πέντε λέξεις: «ηλιοβασίλεμα, καλό φαγητό, όχι μουσεία». Βρίσκω μέρη που ταιριάζουν και τα βλέπεις πριν μπουν στο ταξίδι.'
        )
      ],
      [
        tr('Τι σου αρέσει'),
        tr('Τι σου αρέσει;'),
        tr(
          'Πάτα όσα σε νοιάζουν. Με αυτά διαλέγω τις στάσεις, και σου λέω γιατί μπήκε η καθεμία. Αν το προσπεράσεις, βάζω τα πιο γνωστά.'
        )
      ],
      [
        tr('Σύνοψη'),
        tr('Όλα καλά;'),
        tr('Δες το ταξίδι ολόκληρο. Πάτα μια γραμμή για να γυρίσεις στο βήμα της, ή φτιάξε το.')
      ]
    ];
    const MODES = () => [
      ['train', tr('Τρένο')],
      ['bus', tr('Λεωφορείο')],
      ['flight', tr('Πτήση')],
      ['ferry', tr('Πλοίο')],
      ['car', tr('Αυτοκίνητο')]
    ];
    const save = () => A.S.set('tc.wiz', D);
    const real = () => D.cities.filter(c => c.name.trim());
    const nights = () => real().reduce((s, c) => s + c.n, 0);
    // the journeys that the cities need: [{k, a, b, date, ci}] (ci: the city it arrives at, or -1 = home)
    function legs() {
      const C = real(),
        out = [];
      let date = D.start || A.today();
      const add = (a, b, ci) => out.push({k: a.name.trim() + '>' + b.name.trim(), a, b, date, ci});
      const home = D.home.name.trim() ? D.home : null;
      if (home && C[0]) add(home, C[0], 0);
      C.forEach((c, i) => {
        date = A.addDays(date, c.n);
        if (C[i + 1]) add(c, C[i + 1], i + 1);
      });
      if (home && D.back && C.length) add(C[C.length - 1], home, -1);
      return out;
    }
    // a pass is for trains: without one in the trip it is not even asked
    const rails = () => legs().some(l => legOf(l).mode === 'train');
    // (D.by: the means that the traveller's words named, also for a town that is written later; a flight only from and to home)
    // Too far for a train (Athens → Tokyo): by plane. When everything that fits is refused, nothing is chosen for them ('')
    const FAR = 2500;
    function usual(l) {
      if (D.by && (D.by !== 'flight' || l.a === D.home || l.b === D.home)) return D.by;
      const far = l.a.lat != null && l.b.lat != null && TCTimes.km(l.a, l.b) > FAR;
      return (far ? ['flight'] : ['train', 'bus']).find(m => !(D.avoid || []).includes(m)) || '';
    }
    // (auto: nobody has chosen it, so it follows what is found out about the towns)
    function legOf(l) {
      const g = (D.legs[l.k] = D.legs[l.k] || {mode: '', t: '', auto: 1});
      if (g.auto) g.mode = usual(l);
      return g;
    }
    // a time chosen for another day is not a time any more
    const time = l => {
      const g = legOf(l);
      return g.date && g.date !== l.date ? '' : g.t;
    };

    // ---------- places
    const search = (text, cc = '') => TCServer.find(text, {cc});
    const place = i => (i < 0 ? D.home : D.cities[i]);
    function suggest(i, text) {
      clearTimeout(typing);
      const box = () => A.$(`#wzb [data-wzh="${i}"]`);
      if (text.trim().length < 2 || navigator.onLine === false) {
        hints = {};
        if (box()) box().innerHTML = '';
        return;
      }
      typing = setTimeout(async () => {
        const L = await search(text).catch(() => []);
        if (!D || place(i)?.name !== text || !box()) return; // (the trip may be finished by now)
        hints = {i, L};
        box().innerHTML = L.map(
          (x, k) =>
            `<button type="button" data-wzpick="${i}|${k}"><b>${A.esc(x.name)}</b><small>${A.esc([x.area !== x.name ? x.area : '', x.land].filter(Boolean).join(', '))}</small></button>`
        ).join('');
        // the keyboard and the buttons would cover them: the field goes up
        const foot = A.$('#v-wizard .wzf')?.getBoundingClientRect().top;
        if (L.length && box().getBoundingClientRect().bottom > foot) box().closest('.wzc').scrollIntoView({block: 'start', behavior: A.reduced() ? 'auto' : 'smooth'});
      }, 500);
    }
    // a name typed without choosing a suggestion: its first answer
    async function resolve() {
      for (const p of [D.home, ...D.cities]) {
        if (!p?.name.trim() || p.lat != null) continue;
        if (p.asis) {
          delete p.asis;
          continue;
        }
        let silent = false;
        let x = (await search(p.name, p.cc).catch(() => ((silent = true), [])))[0];
        if (p.guess && silent) p.found = p.name; // no answer is not «no such town»
        // the country is known and none of the first answers is there: asked with the country
        if (!x && p.cc)
          x = (
            await search(`${p.name}, ${new Intl.DisplayNames(['en'], {type: 'region'}).of(p.cc)}`, p.cc).catch(() => [])
          )[0];
        if (x) Object.assign(p, {lat: x.lat, lon: x.lon, land: x.land}, p.guess ? {found: x.name} : {}, p.named ? {name: x.name} : {});
        delete p.named;
        delete p.cc;
      }
      save();
    }

    // ---------- the timetable of one journey
    async function load(l, at) {
      const g = legOf(l),
        k = l.k + '|' + l.date + '|' + g.mode;
      if (TCServer.shut() || !/train|bus|ferry/.test(g.mode) || l.a.lat == null || l.b.lat == null || opts[k]?.busy) return;
      if (opts[k]?.L && !at) return;
      opts[k] = {L: opts[k]?.L || null, busy: true};
      drawLeg(l);
      try {
        const L = await TCNet.run(
          tr('Ώρες τρένων'),
          () => TCTimes.options(l.a, l.b, l.date, at || '07:00', 8, g.mode),
          {
            quiet: true
          }
        );
        const old = opts[k].L || [];
        opts[k] = {L: old.concat(L.filter(o => !old.some(p => p.dep === o.dep && p.arr === o.arr)))};
      } catch (e) {
        opts[k] = {L: opts[k].L, err: TCNet.why(e), fail: e};
      }
      drawLeg(l);
    }
    // where the hours come from: the timetable of that day, or an estimate from another one
    function whence(L) {
      const e = L.find(x => x.est),
        src = [...new Set(L.flatMap(x => (x.src || '').split(', ')).filter(Boolean))].slice(0, 3).join(', ');
      return e
        ? `<p class="muted"><span class="est">${tr('εκτίμηση')}</span> ${tr('Δεν έχουν δημοσιευτεί ακόμα τα δρομολόγια για αυτή την ημερομηνία.')} ${tr('Αυτές είναι οι ώρες στις')} ${TCTimes.day(e.est)} ${src ? ` (${A.esc(src)})` : ''}. ${tr('Θα τις ξαναελέγξω όταν βγουν.')}</p>`
        : `<p class="muted">${A.esc(src || TCServer.host() || tr('Δρομολόγιο'))}${src ? A.esc(TCServer.via()) : ''}, ${tr('έλεγχος')} ${TCTimes.day(A.today())}${L.some(x => x.off) ? ` <span class="est">${tr('εκτίμηση')}</span>` : ''}</p>`;
    }
    function legHtml(l) {
      const g = legOf(l),
        t = time(l),
        o = opts[l.k + '|' + l.date + '|' + g.mode],
        pub = /train|bus|ferry/.test(g.mode);
      const row = (x, i) =>
        `<button type="button" class="wzopt" data-wzopt="${A.esc(l.k)}|${i}" aria-pressed="${t.replace('~', '') === x.dep && g.arr === x.arr}"><b>${x.est ? '~' : ''}${x.dep}</b><span>→ ${x.arr}${x.next ? ` (+${x.next})` : ''}</span><small>${A.esc(x.line)}${x.changes ? ` · ${x.changes} ${x.changes === 1 ? tr('αλλαγή') : tr('αλλαγές')}` : ''}</small></button>`;
      return `<div class="wzl"><b>${A.od(l.a.name, l.b.name)}</b><small>${A.wd(l.date)} ${A.dm(l.date)}</small></div>
      <div class="opts">${MODES()
        .map(
          ([m, n]) =>
            `<button type="button" data-wzmode="${A.esc(l.k)}|${m}" aria-pressed="${g.mode === m}">${n}</button>`
        )
        .join('')}</div>
      ${g.mode ? '' : `<p class="muted">${tr('Διάλεξε με τι θα πας.')}</p>`}
      ${o?.busy ? `<p class="muted wzload">${tr('Ψάχνω δρομολόγια…')}</p>` : ''}
      ${o?.L?.length ? whence(o.L) : ''}
      ${o?.L?.length ? `<div class="wzopts">${o.L.map(row).join('')}</div>${o.L.length < 24 ? `<button type="button" class="lnk" data-wzmore="${A.esc(l.k)}" data-net>${tr('Αργότερα')} ›</button>` : ''}` : ''}
      ${pub && o && !o.busy && !o.L?.length ? `<p class="muted">${o.err ? A.esc(o.err) + ` <button type="button" class="lnk" data-wzagain="${A.esc(l.k)}">${tr('Δοκίμασε ξανά')}</button>` : tr('Δεν βρέθηκε δρομολόγιο για αυτή τη διαδρομή. Γράψε την ώρα αν την ξέρεις.')}</p>` : ''}
      ${pub && TCServer.shut() ? TCServer.note(l.a, l.b, [], {mode: g.mode}) : pub && o && !o.busy ? TCServer.note(l.a, l.b, o.L || [], {mode: g.mode, err: o.fail}) : ''}
      ${g.mode === 'flight' ? `<p class="muted">${tr('Ίσως χρειαστεί ανταπόκριση: έλεγξέ το πριν κλείσεις εισιτήριο.')}</p>` : ''}
      ${pub && l.a.lat == null && !TCServer.shut() ? `<p class="muted">${tr('Γράψε την ώρα αν την ξέρεις· αλλιώς άφησέ το κενό.')}</p>` : ''}
      <label class="fl"><span>${tr('Ώρα αναχώρησης')}</span><input type="time" data-wz="leg|${A.esc(l.k)}" value="${A.esc(t.replace('~', ''))}"></label>`;
    }
    function drawLeg(l) {
      if (!D) return;
      const el = A.$$('#wzb [data-leg]').find(x => x.dataset.leg === l.k);
      if (el) el.innerHTML = legHtml(l);
    }

    // ---------- the slides
    const inp = (k, label, v, ph = '', type = 'text', extra = '') =>
      `<label class="fl"><span>${label}</span><input type="${type}" data-wz="${k}" value="${A.esc(v ?? '')}" placeholder="${A.esc(ph)}" ${extra}></label>`;
    const city = (c, i) =>
      `<div class="wzc"><label class="fl"><span>${i < 0 ? tr('Από πού ξεκινάς (προαιρετικό)') : `${tr('Πόλη')} ${i + 1}`}</span><input type="text" data-wz="city|${i}" value="${A.esc(c.name)}" placeholder="${i < 0 ? tr('π.χ. Αθήνα') : tr('π.χ. Βιέννη')}" autocomplete="off"></label><div class="wzh" data-wzh="${i}"></div>${i < 0 ? '' : `<div class="wzn"><span>${tr('Νύχτες')}</span><button type="button" data-wzn="${i}|-1" aria-label="${tr('Μία νύχτα λιγότερη')}" ${c.n > 0 ? '' : 'disabled'}>−</button><b>${c.n}</b><button type="button" data-wzn="${i}|1" aria-label="${tr('Μία νύχτα παραπάνω')}">+</button>${i ? `<button type="button" class="lnk" data-wzup="${i}">${tr('Πιο πριν')}</button>` : ''}${D.cities.length > 1 ? `<button type="button" class="lnk" data-wzrm="${i}">${tr('Αφαίρεση')}</button>` : ''}</div>`}</div>`;
    const SLIDE = [
      () =>
        inp('start', tr('Μέρα αναχώρησης'), D.start, '', 'date') +
        inp('title', tr('Όνομα (προαιρετικό)'), D.title, tr('π.χ. Interrail καλοκαίρι')),
      () =>
        city(D.home, -1) +
        D.cities.map(city).join('') +
        `<button type="button" class="btn" data-act="wzadd">+ ${tr('Πόλη')}</button>
        ${D.home.name.trim() ? `<label class="fl ck"><input type="checkbox" data-wz="back" ${D.back ? 'checked' : ''}><span>${tr('Στο τέλος γυρίζω εκεί')}</span></label>` : ''}
        <p class="wzsum" id="wzsum">${sum()}</p>`,
      () =>
        legs().length
          ? legs()
              .map(l => `<div class="wzleg" data-leg="${A.esc(l.k)}">${legHtml(l)}</div>`)
              .join('')
          : `<p class="muted">${tr('Με μία πόλη και χωρίς αφετηρία δεν υπάρχει μετακίνηση. Συνέχισε.')}</p>`,
      () =>
        // out and back the same day
        !nights()
          ? `<p class="muted">${tr('Γυρίζεις την ίδια μέρα: δεν χρειάζεσαι κατάλυμα.')}</p>`
          : kindHtml() +
            real()
              .map(c => {
                const s = D.stays[c.name] || {};
                return `<div class="wzleg"><div class="wzl"><b>${A.esc(c.name)}</b><small>${c.n} ${c.n === 1 ? tr('νύχτα') : tr('νύχτες')}</small></div>${inp('stay|' + c.name + '|name', tr('Κατάλυμα'), s.name, tr('π.χ. Hostel Centro'))}${inp('stay|' + c.name + '|addr', tr('Διεύθυνση'), s.addr)}${inp('stay|' + c.name + '|code', tr('Κωδικός κράτησης'), s.code)}</div>`;
              })
              .join(''),
      () =>
        `${rails() ? `<label class="fl ck"><input type="checkbox" data-wz="pass" ${D.pass.on ? 'checked' : ''}><span>${tr('Έχω πάσο (Interrail, Eurail ή άλλο)')}</span></label>` : ''}
        ${rails() && D.pass.on ? inp('passname', tr('Όνομα πάσου'), D.pass.name, 'Interrail Global Pass') + inp('passdays', tr('Πόσες μέρες ταξιδιού έχει'), D.pass.days, '7', 'number', 'inputmode="numeric" min="1"') : ''}
        ${inp('budget', `${tr('Πόσα θέλεις να ξοδέψεις συνολικά')} (${D.cur})`, D.budget, '600', 'text', 'inputmode="decimal"')}
        ${inp('people', tr('Ποιοι ταξιδεύετε (με κόμμα)'), D.people, tr('π.χ. Άννα, Νίκος'))}`,
      () =>
        `<label class="fl"><span>${tr('Τι έχεις στο μυαλό σου;')}</span><textarea rows="3" data-wz="wish" placeholder="${tr('π.χ. ηλιοβασίλεμα, καλό φαγητό, όχι πολλά μουσεία')}">${A.esc(D.wish)}</textarea></label>${ideasHtml()}<h3>${tr('Κάτι συγκεκριμένο σε μια πόλη; (προαιρετικό)')}</h3>` +
        real()
          .map(
            c =>
              `<label class="fl"><span>${A.esc(c.name)}</span><textarea rows="2" data-wz="see|${A.esc(c.name)}" placeholder="${tr('Ένα σε κάθε γραμμή')}">${A.esc(D.see[c.name] || '')}</textarea></label>`
          )
          .join(''),
      () => TCLikes.html(D.prefs),
      () => {
        const T = build(D);
        return `<h3>${A.esc(T.title)}</h3><ul class="wzday">${T.days
          .map(d => {
            const mv = d.rows.find(r => r.move);
            return `<li><button type="button" data-wzgo="${mv ? 2 : 5}"><b>${A.wd(d.date)} ${A.dm(d.date)}</b><span>${A.esc(d.title)}<small>${[mv ? (mv.t ? `${mv.t} ${A.txt(mv.what)}` : tr('χωρίς ώρα ακόμα')) : '', ...d.rows.filter(r => !r.move).map(r => A.txt(r.what))].filter(Boolean).map(A.esc).join(' · ') || tr('ελεύθερη μέρα')}</small></span></button></li>`;
          })
          .join(
            ''
          )}</ul>${legs().some(l => !time(l)) ? `<p class="muted">${tr('Μερικές μετακινήσεις δεν έχουν ώρα. Μπορείς να τη βάλεις και αργότερα.')}</p>` : ''}
        <p class="muted">${A.gkey() ? tr('Συμπληρώνω κάθε μέρα ώρα προς ώρα, με φαγητό, λίστες και συμβουλές. Με AI παίρνει λίγα λεπτά και βγαίνει πιο λεπτομερές· χωρίς AI είναι έτοιμο αμέσως.') : tr('Συμπληρώνω κάθε μέρα ώρα προς ώρα: τα πιο γνωστά αξιοθέατα στη σειρά, φαγητό, λίστες και συμβουλές.')}</p>`;
      }
    ];
    // ---------- what the traveller's words mean
    const said = () => JSON.stringify([D.wish.trim(), real().map(c => [c.name, (D.see[c.name] || '').trim()])]);
    const fresh = () => (D.ideas?.of === said() ? D.ideas : null);
    const nothing = () => !D.wish.trim() && !real().some(c => (D.see[c.name] || '').trim());
    function ideasHtml() {
      const I = fresh();
      if (!I) return '';
      const N = TCLikes.NAMES(),
        yes = Object.keys(N).filter(k => D.prefs.likes?.[k] > 0),
        no = Object.keys(N).filter(k => D.prefs.likes?.[k] === 0);
      return `<div class="wzid" id="wzid" role="status"><h3>${tr('Αυτά κατάλαβα')}</h3>
        ${yes.length ? `<p>${tr('Σου αρέσουν')}: <b>${yes.map(k => N[k]).join(', ')}</b></p>` : ''}${no.length ? `<p>${tr('Δεν θέλεις')}: <b>${no.map(k => N[k]).join(', ')}</b></p>` : ''}
        ${Object.entries(I.cities)
          .filter(([, x]) => x.ideas.length || x.keep.length)
          .map(
            ([c, x]) =>
              `<h4>${A.esc(c)}</h4><div class="opts">${x.ideas.map((s, i) => `<button type="button" data-wzidea="${A.esc(c)}|${i}" aria-pressed="${!!s.on}">${A.esc(s.name)}</button>`).join('')}${x.keep.map(s => `<span>${A.esc(s)}</span>`).join('')}</div>`
          )
          .join('')}
        <p class="muted">${tr('Πάτα ό,τι δεν θέλεις για να βγει. Τα μέρη είναι ελεγμένα στη Wikipedia· τις μέρες τις συμπληρώνω με τα πιο γνωστά γύρω τους.')}</p></div>`;
    }
    let asking = false; // a second tap while the question is open changes nothing
    async function think() {
      if (asking || making) return;
      asking = true;
      const of = said(),
        ok = navigator.onLine !== false && (await TCAI.allow());
      asking = false;
      if (!D || D.i !== 5) return;
      const box = A.$('#wizbody');
      box.innerHTML = '<div class="pad" id="wzwork"></div>';
      A.$('#main').scrollTop = 0;
      making = true;
      const anim = A.aiWriting(A.$('#wzwork'), ok ? tr('Σκέφτομαι τι θα σου άρεσε…') : tr('Διαβάζω όσα έγραψες…'));
      let r = null;
      try {
        r = await TCNet.run(
          tr('Βρίσκω μέρη που ταιριάζουν'),
          () =>
            TCWish.understand(
              real().map(c => ({...c, text: (D.see[c.name] || '').trim()})),
              D.wish.trim(),
              (v, w) => anim.phase(v, tr('Βρίσκω μέρη που ταιριάζουν') + ':', w)
            ),
          {quiet: true, href: '#wizard'}
        );
      } catch (e) {
        window.TCLog?.log('ai', 'wish: ' + (e.message || e));
      } finally {
        anim();
        making = false;
      }
      if (!D) return;
      D.ideas = {of, by: r?.by || '', cities: r?.cities || {}};
      if (r) {
        const P = r.prefs;
        D.prefs = {
          ...D.prefs,
          likes: {...P.likes, ...D.prefs.likes},
          pace: D.prefs.pace || P.pace || '',
          free: D.prefs.free || !!P.free
        };
      }
      save();
      render();
      const some = r && (Object.values(r.cities).some(x => x.ideas.length) || Object.keys(r.prefs.likes).length);
      if (!some) go(D.i + 1);
      else
        setTimeout(() => A.$('#wzid')?.scrollIntoView({block: 'start', behavior: A.reduced() ? 'auto' : 'smooth'}), 60);
    }
    const seeOf = c => {
      const x = fresh()?.cities[c.name];
      if (x) return [...x.ideas.filter(s => s.on).map(s => s.name), ...x.keep];
      return (D.see[c.name] || '')
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean);
    };
    const sum = () => {
      const n = nights();
      return real().length && D.start
        ? !n
          ? `${tr('Μονοήμερη εκδρομή')} · ${A.wd(D.start)} ${A.dm(D.start)}`
          : `${n} ${n === 1 ? tr('νύχτα') : tr('νύχτες')} · ${A.wd(D.start)} ${A.dm(D.start)} – ${A.wd(A.addDays(D.start, n))} ${A.dm(A.addDays(D.start, n))}`
        : '';
    };
    function render() {
      const el = A.$('#wizbody');
      if (!el) return;
      const [name, q] = STEPS()[D.i];
      el.innerHTML = `<div class="wzp" role="progressbar" aria-valuemin="1" aria-valuemax="${LAST + 1}" aria-valuenow="${D.i + 1}">${STEPS()
        .map((s, i) => `<i class="${i < D.i ? 'done' : i === D.i ? 'on' : ''}"></i>`)
        .join('')}</div>
      <div class="wzt"><small>${tr('Βήμα')} ${D.i + 1} ${tr('από')} ${LAST + 1} · ${name}</small><button type="button" data-act="wzhelp" aria-label="${tr('Τι κάνω εδώ')}">?</button></div>
      <div id="wzb" class="${dir > 0 ? 'fwd' : 'bwd'}"><h2>${q}</h2>${SLIDE[D.i]()}</div>
      <div class="wzf">${D.i ? `<button type="button" class="btn" data-act="wzback">${tr('Πίσω')}</button>` : `<button type="button" class="btn" data-act="blank">${tr('Όλα μαζί σε φόρμα')}</button>`}${D.i > 1 && D.i < LAST ? `<button type="button" class="btn" data-act="wzskip">${tr('Παράλειψη')}</button>` : ''}${D.i === LAST && A.gkey() ? `<button type="button" class="btn" data-act="wzmake">${tr('Χωρίς AI')}</button><button type="button" class="btn pri" data-act="wzai" data-net>${tr('Φτιάξε το με AI')}</button>` : `<button type="button" class="btn pri" data-act="${D.i === LAST ? 'wzmake' : 'wznext'}">${D.i === LAST ? tr('Φτιάξε το ταξίδι') : tr('Συνέχεια')}</button>`}</div>`;
      // (after the screen is really open: the view changes a moment later than it is drawn)
      if (D.i === 2)
        setTimeout(async () => {
          if (D?.i !== 2) return;
          for (const l of legs()) if (D?.i === 2 && A.view === 'wizard') await load(l);
        }, 0);
      A.fitAll?.();
    }
    let help1 = null;
    function pop(h, t) {
      help1?.close('');
      help1 = window.TCWin.open({
        kind: 'info',
        title: h,
        strip: `${tr('Βήμα')} ${D.i + 1}`,
        cls: 'choose wzpop',
        html: `<div class="wtxt pad"><h2>${h}</h2><p>${t}</p></div><div class="wact"><button type="button" class="btn pri wide" data-c="" data-x>${tr('Κατάλαβα')}</button></div>`
      });
    }
    function go(i) {
      dir = i >= D.i ? 1 : -1;
      D.i = Math.max(0, Math.min(LAST, i));
      save();
      render();
      A.$('#main').scrollTop = 0;
    }
    async function next(t) {
      if (D.i === 0 && !D.start) {
        A.toast(tr('Διάλεξε πρώτα τη μέρα που φεύγεις.'));
        A.$('#wzb [data-wz=start]')?.focus();
        return;
      }
      if (D.i === 1) {
        if (!real().length) {
          A.toast(tr('Γράψε τουλάχιστον μία πόλη.'));
          return;
        }
        D.cities = real();
        if (navigator.onLine !== false && [D.home, ...D.cities].some(p => p.name.trim() && p.lat == null)) {
          t.disabled = true;
          await TCNet.run(tr('Βρίσκω τις πόλεις'), resolve, {quiet: true}).catch(() => {});
          if (D?.i !== 1 || A.view !== 'wizard') return;
        }
      }
      // the words become places first; they are seen here, and «Continue» goes on
      if (D.i === 5 && !nothing() && !fresh()) return think();
      go(D.i + 1);
    }

    // ---------- the trip
    // the row of a journey a → b. pick: the train that was chosen ({arr, line, via, est…}), or null when its hour is not known
    function legRow(a, b, mode, t, pick) {
      const pt = (p, s) => ({name: s?.name || p.name, lat: s?.lat ?? p.lat ?? null, lon: s?.lon ?? p.lon ?? null});
      return {
        t,
        what: `<b>${A.esc([pick?.est ? '' : pick?.line, a.name + ' → ' + b.name].filter(Boolean).join(' '))}</b>${pick ? `, ${tr('άφιξη')} ${pick.est ? tr('περίπου') + ' ' : ''}${pick.arr}` : ''}`,
        how: [
          pick?.changes
            ? `${pick.changes} ${pick.changes === 1 ? tr('αλλαγή') : tr('αλλαγές')}: ${A.esc((pick.via || []).join(', '))}.`
            : '',
          pick?.est ? TCTimes.estimate(pick) : ''
        ]
          .filter(Boolean)
          .join(' '),
        mode,
        move: true,
        from: pt(a, pick?.fromP),
        to: pt(b, pick?.endP)
      };
    }
    function build(d) {
      const keep = D;
      D = d;
      try {
        const C = real(),
          J = legs(),
          B = A.blankTrip(),
          n = nights(),
          start = D.start || A.today(),
          people = D.people
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        const stays = [],
          at = {};
        C.forEach(c => {
          const s = D.stays[c.name];
          if (!s?.name?.trim()) return;
          at[c.name] = stays.length;
          stays.push({name: s.name.trim(), city: c.name, addr: s.addr || '', code: s.code || ''});
        });
        const days = Array.from({length: n + 1}, (_, k) => ({date: A.addDays(start, k), title: '', rows: []}));
        let k = 0;
        C.forEach((c, ci) => {
          const span = Math.max(1, c.n),
            see = seeOf(c),
            per = Math.ceil(see.length / span);
          for (let i = 0; i < c.n || (!c.n && i < 1); i++) {
            const y = days[k + i];
            if (!y) break;
            if (c.n) y.title = c.name;
            y.country = y.country || c.land || '';
            if (c.n) {
              y.stay = at[c.name] ?? null;
              if (y.stay == null) y.night = c.name;
            }
            see.slice(i * per, (i + 1) * per).forEach(s => y.rows.push({t: '', what: s}));
          }
          k += c.n;
        });
        const z = days[days.length - 1];
        z.title = z.title || C[C.length - 1]?.name || '';
        z.country = z.country || C[C.length - 1]?.land || '';
        const pass = D.pass.on && rails();
        let left = pass ? +D.pass.days || 99 : 0;
        const passDays = new Set();
        [...J].reverse().forEach(l => {
          const y = days.find(q => q.date === l.date),
            g = legOf(l),
            t = time(l);
          if (!y) return;
          y.title = `${l.a.name} → ${l.b.name}`;
          y.rows.unshift(legRow(l.a, l.b, g.mode, t, t && g.arr ? g : null));
          if (g.mode === 'train') passDays.add(y);
        });
        days.forEach(y => {
          if (left > 0 && passDays.has(y)) {
            y.pass = true;
            left--;
          }
        });
        const total = Math.max(0, TCNum(D.budget) || 0),
          part = {food: 0.35, move: 0.15, stay: 0.3, see: 0.12, misc: 0.08};
        return A.norm({
          ...B,
          title: D.title.trim() || C.map(c => c.name).join(' → ') || tr('Νέο ταξίδι'),
          sub: C.length > 1 ? `${C[0].name} → ${C[C.length - 1].name}` : '',
          currency: D.cur,
          people,
          pass: pass ? {name: D.pass.name.trim() || 'Interrail', days: +D.pass.days || null} : null,
          stays,
          days,
          budget: {
            reserve: 0,
            note: '',
            cats: B.budget.cats.map(c => ({...c, plan: Math.round((total * (part[c.id] || 0)) / 5) * 5}))
          }
        });
      } finally {
        D = keep;
      }
    }
    // what kind of place to sleep: asked, or from the budget (f-fill.js proposes it, the AI is told)
    const kindOf = d =>
      d.kind ||
      TCFill.stayKind(
        TCNum(d.budget) || 0,
        d.cities.reduce((n, c) => n + (c.name.trim() ? c.n : 0), 0),
        d.people.split(',').filter(s => s.trim()).length || 1,
        d.cur
      );
    const KINDS = () => [
      ['', tr('Από το budget')],
      ['hostel', 'Hostel'],
      ['room', tr('Δωμάτιο')],
      ['hotel', tr('Ξενοδοχείο')]
    ];
    const kindHtml = () =>
      `<div class="staykind"><h3>${tr('Τι κατάλυμα θέλεις;')}</h3><div class="opts" role="group">${KINDS()
        .map(
          ([k, n]) => `<button type="button" data-wzkind="${k}" aria-pressed="${(D.kind || '') === k}">${n}</button>`
        )
        .join(
          ''
        )}</div><p class="muted">${D.kind ? tr('Θα σου προτείνω ένα τέτοιο κοντά στο κέντρο, όπου δεν έχεις κλείσει.') : tr('Το διαλέγω από τα χρήματα που θα γράψεις στο επόμενο βήμα. Χωρίς ποσό προτείνω hostel.')}</p></div>`;
    // the whole trip: with AI when asked, else (or when the AI does not answer) from free sources (f-fill.js)
    let making = false;
    async function make(ai) {
      if (making) return;
      making = true;
      const T0 = build(D),
        C = real().map(c => ({...c, ideas: fresh()?.cities[c.name]?.ideas})),
        copy = () => A.norm(JSON.parse(JSON.stringify(T0))),
        box = A.$('#wizbody');
      box.innerHTML = '<div class="pad" id="wzwork"></div>';
      A.$('#main').scrollTop = 0;
      const anim = A.aiWriting(A.$('#wzwork'), ai ? '' : tr('Συμπληρώνω το ταξίδι…'));
      let T = null,
        extra = {},
        note = '';
      try {
        await TCNet.run(
          tr('Φτιάχνω το ταξίδι'),
          async p => {
            const on = (v, what, more) => {
              anim.phase(v, what, more);
              p(v, [what, more].filter(Boolean).join(' '));
            };
            if (ai)
              try {
                const r = await TCGen.make(
                  [
                    TCFill.brief(T0, C),
                    TCLikes.words?.(D.prefs),
                    TCFill.stayWords(kindOf(D)),
                    D.wish.trim(),
                    ...C.map(c => D.see[c.name]?.trim() && `${c.name}: ${D.see[c.name].trim()}`)
                  ]
                    .filter(Boolean)
                    .join('\n'),
                  {
                    ask: A.gemini,
                    on,
                    onModel: m => anim.model(m)
                  }
                );
                T = decided(A.norm(r.trip), T0);
                if (r.missing.length) {
                  // days the AI left short: the ones from free sources
                  const F = (await TCFill.make(copy(), C, () => {}, D.prefs, kindOf(D))).trip;
                  T.days = T.days.map(d =>
                    r.missing.includes(d.date) ? {...F.days.find(x => x.date === d.date), stay: d.stay} : d
                  );
                }
              } catch (e) {
                window.TCLog?.log('ai', 'wizard: ' + (e.message || e));
                note = tr('Το AI δεν απάντησε· το συμπλήρωσα χωρίς αυτό.');
              }
            if (!T) {
              const r = await TCFill.make(copy(), C, on, D.prefs, kindOf(D));
              T = r.trip;
              extra = {pools: r.pools, few: r.few};
              if (r.failed) note = tr('Χωρίς internet δεν βρήκα αξιοθέατα· βάλε όποια θέλεις από την Επεξεργασία.');
            }
          },
          {quiet: true, href: '#wizard'}
        );
      } catch (e) {
        T = T || T0; // whatever happens, what was typed becomes a trip
      } finally {
        anim();
        making = false;
      }
      const here = A.view === 'wizard';
      TCGen.forget();
      // the days are shown first; the trip is written when the traveller says so
      TCDay.start({
        trip: T,
        pools: extra.pools || C.map(c => ({name: c.name, lat: c.lat, lon: c.lon, n: c.n, pool: []})),
        few: extra.few,
        prefs: D.prefs
      });
      if (here) location.hash = '#days';
      A.toast(note || tr('Δες τις μέρες πριν τις αποθηκεύσεις'));
    }
    function keep(T, prefs) {
      const id = A.createTrip(T);
      if (!id) return false; // (it did not fit: the days are still on the screen)
      if (window.TCLikes?.on(prefs)) A.S.set('tc.prefs.' + id, prefs);
      A.S.del('tc.wiz');
      D = null;
      opts = {};
      A.renderAll();
      location.hash = '#today';
      A.done(tr('Το ταξίδι είναι έτοιμο'));
      return true;
    }
    // what the traveller decided is not the AI's to change: chosen trains, title, people, pass, budget
    function decided(T, T0) {
      T.title = T0.title;
      T.people = T0.people;
      T.pass = T0.pass;
      T.currency = T0.currency;
      if (T0.budget.cats.some(c => c.plan)) T.budget.cats = T0.budget.cats;
      T0.days.forEach(d0 => {
        const d = T.days.find(x => x.date === d0.date);
        if (!d) return;
        d.pass = d0.pass;
        d0.rows
          .filter(r => r.move && r.t)
          .forEach(w => {
            const near = (a, b) => a?.lat != null && b?.lat != null && TCTimes.km(a, b) < 15;
            let r = d.rows.find(x => x.mode === w.mode && near(x.to, w.to));
            if (!r) d.rows.push((r = {}));
            Object.assign(r, w, {how: [w.how, w.how ? '' : r.how].filter(Boolean).join(' ')});
          });
        // in time order; a row without an hour stays after the one it followed
        let m = 0;
        d.rows
          .map(r => [r, (m = A.mins(r.t) ?? m)])
          .sort((a, b) => a[1] - b[1])
          .forEach(([r], i) => (d.rows[i] = r));
      });
      return T;
    }
    const has = l => legs().find(x => x.k === l);
    return {
      init(api) {
        A = api;
        // a draft written elsewhere (one sentence on «With AI»): it opens here, to be looked at and finished
        window.TCWizard = {
          legRow,
          search,
          async open(d) {
            const old = A.S.get('tc.wiz', null);
            if (
              old?.cities?.some(c => c.name.trim()) &&
              !(await A.sure(
                tr('Έχεις ένα μισοτελειωμένο ταξίδι στο «βήμα βήμα». Να το αντικαταστήσω;'),
                tr('Αντικατάσταση')
              ))
            )
              return false;
            const {mode, said, ...x} = d;
            D = {...EMPTY(), ...x, by: mode || '', i: d.start ? 1 : 0};
            opts = {};
            await resolve().catch(() => {});
            // a town that only the words named and the map does not know is no town
            if (D.home.guess && navigator.onLine !== false && !TCWish.like(D.home.found || '', D.home.name)) D.home = {name: ''};
            else if (D.home.guess) D.home = {name: D.home.found || D.home.name, lat: D.home.lat, lon: D.home.lon, land: D.home.land};
            if (said) TCWish.fit(D, said);
            // the AI writes the towns in English: the names of the traveller's own words come back
            if (said && /\p{Script=Greek}/u.test(said) && [D.home, ...D.cities].some(p => p.lat != null && /^[\p{Script=Latin}\s'’-]+$/u.test(p.name))) {
              const P = (await TCWish.plain(said).catch(() => null))?.draft;
              for (const p of [D.home, ...D.cities]) {
                const q = P && p.lat != null && [P.home, ...P.cities].find(x => x.lat != null && TCTimes.km(x, p) < 25);
                if (q) p.name = q.name;
              }
            }
            // by plane there and back; a flight between two cities of the trip only when they are far apart
            const near = l => mode === 'flight' && D.home.name.trim() && l.a !== D.home && l.b !== D.home && l.a.lat != null && l.b.lat != null && TCTimes.km(l.a, l.b) < 700;
            if (mode && mode !== 'train') legs().forEach(l => near(l) || (D.legs[l.k] = {mode, t: ''}));
            save();
            location.hash = '#wizard';
            return true;
          }
        };
        TCDay.onsave(keep);
        document.addEventListener('input', e => {
          const k = e.target.dataset?.wz;
          if (!k || !D) return;
          const v = e.target.value,
            [a, b, c] = k.split('|');
          if (a === 'city') {
            const p = place(+b);
            Object.assign(p, {name: v, lat: null, lon: null, land: ''});
            suggest(+b, v);
            const s = A.$('#wzsum');
            if (s) s.innerHTML = sum();
          } else if (a === 'leg') {
            const l = has(k.slice(4));
            if (l) D.legs[l.k] = {mode: legOf(l).mode, t: v, date: l.date};
          } else if (a === 'stay') D.stays[b] = {...D.stays[b], [c]: v};
          else if (a === 'see') D.see[k.slice(4)] = v;
          else if (a === 'passname') D.pass.name = v;
          else if (a === 'passdays') D.pass.days = v;
          else if (a === 'pass') {
            D.pass.on = e.target.checked;
            render();
          } else if (a === 'back') D.back = e.target.checked;
          else D[a] = v;
          save();
        });
      },
      views: {
        wizard: Object.assign(
          () => {
            if (making) return;
            // days waiting to be checked come first
            if (window.TCDay?.waiting() && A.S.get('tc.wiz', null)) {
              location.hash = '#days';
              return;
            }
            D = D || {...EMPTY(), ...A.S.get('tc.wiz', {})};
            window.TCLikes?.bind({get: () => D?.prefs || {}, set: P => ((D.prefs = P), save())});
            render();
          },
          {noTrip: true}
        )
      },
      route(v) {
        if (v !== 'wizard') help1?.close('');
      },
      // the phone's Back: one slide back, then out (the draft stays)
      back(v) {
        if (v !== 'wizard' || !D?.i || making) return false;
        go(D.i - 1);
        return true;
      },
      click(t, ds) {
        if (!D) return false;
        const a = ds.act;
        if (a === 'wznext') next(t);
        else if (a === 'wzskip') go(D.i + 1);
        else if (a === 'wzback') go(D.i - 1);
        else if (a === 'wzmake') make(false);
        else if (a === 'wzai') make(true);
        else if (a === 'wzhelp') pop(STEPS()[D.i][0], STEPS()[D.i][2]);
        else if (ds.wzgo) go(+ds.wzgo);
        else if (ds.wzkind != null) {
          D.kind = ds.wzkind;
          save();
          A.$('#wzb .staykind').outerHTML = kindHtml();
        } else if (a === 'wzadd') {
          D.cities.push({name: '', n: 2});
          save();
          redraw();
          window.TCMotion?.enter([...A.$$('#wzb .wzc')].pop());
          A.$(`#wzb [data-wz="city|${D.cities.length - 1}"]`)?.focus();
        } else if (ds.wzn) {
          const [i, n] = ds.wzn.split('|');
          D.cities[+i].n = Math.max(0, Math.min(60, D.cities[+i].n + +n));
          save();
          redraw();
        } else if (ds.wzidea) {
          const c = ds.wzidea.lastIndexOf('|'),
            s = fresh()?.cities[ds.wzidea.slice(0, c)]?.ideas[+ds.wzidea.slice(c + 1)];
          if (s) {
            s.on = !s.on;
            t.setAttribute('aria-pressed', String(s.on));
            save();
          }
        } else if (ds.wzup) {
          const i = +ds.wzup;
          D.cities.splice(i - 1, 0, D.cities.splice(i, 1)[0]);
          save();
          redraw();
        } else if (ds.wzrm) {
          const done = () => {
            D.cities.splice(+ds.wzrm, 1);
            save();
            redraw();
          };
          window.TCMotion ? TCMotion.out(t.closest('.wzc'), done) : done();
        } else if (ds.wzpick) {
          const [i, k] = ds.wzpick.split('|'),
            x = hints.L?.[+k];
          if (x) Object.assign(place(+i), {name: x.name, lat: x.lat, lon: x.lon, land: x.land});
          hints = {};
          save();
          redraw();
        } else if (ds.wzmode) {
          const c = ds.wzmode.lastIndexOf('|'),
            l = has(ds.wzmode.slice(0, c));
          if (l) {
            D.legs[l.k] = {mode: ds.wzmode.slice(c + 1), t: ''};
            save();
            drawLeg(l);
            load(l);
          }
        } else if (ds.wzopt) {
          const c = ds.wzopt.lastIndexOf('|'),
            l = has(ds.wzopt.slice(0, c)),
            o = l && opts[l.k + '|' + l.date + '|' + legOf(l).mode]?.L?.[+ds.wzopt.slice(c + 1)];
          if (o) {
            const {dep, arr, line, changes, via, fromP, endP, est, src} = o;
            D.legs[l.k] = {
              mode: legOf(l).mode,
              t: (est ? '~' : '') + dep,
              est,
              src,
              date: l.date,
              arr,
              line,
              changes,
              via,
              fromP,
              endP
            };
            save();
            drawLeg(l);
          }
        } else if (ds.wzmore) {
          const l = has(ds.wzmore),
            L = l && opts[l.k + '|' + l.date + '|' + legOf(l).mode]?.L;
          if (L?.length) {
            const m = A.mins(L[L.length - 1].dep) + 16;
            load(l, `${A.pad(Math.floor(m / 60) % 24)}:${A.pad(m % 60)}`);
          }
        } else if (ds.wzagain) {
          const l = has(ds.wzagain);
          if (l) load(l);
        } else return false;
        return true;
      },
      _test: {build, decided, EMPTY, set: d => (D = d && {...EMPTY(), ...d}), get: () => D, legs}
    };
    // the slide again without its entrance
    function redraw() {
      const b = A.$('#wzb');
      render();
      if (b) A.$('#wzb').className = '';
    }
  })()
);

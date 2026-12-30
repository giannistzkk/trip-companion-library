/* Dromolo — SOS «send my location», backup & restore of everything, trip statistics. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const NATIVE = () => !!window.Capacitor?.isNativePlatform?.();
    const plain = s => A.plain(s);

    // ---------- SOS: share where I am + where I sleep tonight
    const pos = () =>
      new Promise((res, rej) => {
        if (!navigator.geolocation) return rej(new Error('unsupported'));
        navigator.geolocation.getCurrentPosition(
          p => res(p.coords),
          e => rej(e),
          {enableHighAccuracy: true, timeout: 20000, maximumAge: 60000}
        );
      });
    // the day = today while the trip is on, otherwise the day open in the app
    function message(c) {
      const T = A.T,
        ti = T.days.findIndex(d => d.date === A.today()),
        i = ti >= 0 ? ti : Math.max(0, A.curDay()),
        d = T.days[i] || null;
      const s = d && d.stay != null ? T.stays[d.stay] : null,
        L = [];
      if (d)
        L.push(`${T.title} · ${tr('Μέρα')} ${i + 1} (${A.wd(d.date)} ${A.dm(d.date)}): ${plain(d.title || d.route)}`);
      if (s)
        L.push(
          `${ti === i ? tr('Απόψε') : tr('Κατάλυμα')}: ${[s.name, s.addr, s.city].filter(Boolean).join(', ')}${s.phone ? ' · ' + s.phone : ''}`
        );
      if (c)
        L.push(
          `${tr('Είμαι εδώ')} (±${Math.round(c.accuracy)} m, ${TCClock.realDate().toLocaleTimeString(I18N.loc, {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})}):\nhttps://maps.google.com/?q=${c.latitude.toFixed(5)},${c.longitude.toFixed(5)}`
        );
      return L.join('\n');
    }
    async function sendText(text) {
      if (await TCFiles.shareText(text, tr('Στείλε σε'))) return;
      location.href = 'sms:?body=' + encodeURIComponent(text);
    }
    const appText = () =>
      `Dromolo\n${tr('Δωρεάν εφαρμογή για ταξίδια. Δουλεύει και χωρίς internet.')}\n\niPhone: ${window.TCLinks.web}\nAndroid: ${window.TCLinks.android}`;
    async function shareWhere(btn) {
      const lab = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = tr('Βρίσκω τη θέση σου…');
      let c = null;
      try {
        c = await pos();
      } catch (e) {
        A.toast(
          e?.code === 1
            ? tr('Δεν επιτράπηκε η τοποθεσία. Στέλνω μόνο το κατάλυμα.')
            : tr('Δεν βρέθηκε η θέση σου. Στέλνω μόνο το κατάλυμα.')
        );
      }
      btn.disabled = false;
      btn.innerHTML = lab;
      const t = message(c);
      if (!t) {
        A.toast(tr('Δεν υπάρχει τίποτα να σταλεί'));
        return;
      }
      sendText(t);
    }

    // ---------- backup / restore
    const SKIP = /^tc\.(gemini|openrouter|groq|bkpass|pin|gen|restored|aicool|aimodels|plans|sources|inst|bkw|bksnooze|cfg|cfgts|rules|rulests|upd|updts|pinbad|pinask|moved|moving|move|mvask|mvtold|bknum)$/; // the AI keys stay on this phone only, and the addresses of the services come only from us
    async function backup(opts) {
      const ls = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (/^tc\./.test(k) && !SKIP.test(k)) ls[k] = localStorage.getItem(k);
      }
      // as words to paste elsewhere, where no file can leave (a page inside another app): no documents and photos, they are too big
      if (opts?.text) {
        Object.keys(ls).forEach(k => k.startsWith('tc.docs.') && delete ls[k]);
        return JSON.stringify({schema: 'tripcompanion-backup/1', app: 'Dromolo', ts: TCClock.realDate().toISOString(), ls, files: {}});
      }
      // the documents behind a PIN go encrypted; without this they would never open on another phone (the fingerprint stays here)
      const P = window.TCSecure?.pin();
      if (P) ls['tc.pin'] = JSON.stringify({...P, bio: false});
      const files = {};
      for (const k of await TCFiles.keys()) {
        const r = await TCFiles.getRaw(k);
        if (r)
          files[k] = {
            name: r.name,
            type: r.type,
            ts: r.ts,
            data: await TCFiles.b64(r.blob),
            ...(r.enc ? {enc: r.enc} : {})
          };
      }
      let json = JSON.stringify({
        schema: 'tripcompanion-backup/1',
        app: 'Dromolo',
        ts: TCClock.realDate().toISOString(),
        ls,
        files
      });
      const pass = opts?.pass || '';
      if (pass) json = JSON.stringify(await window.TCSecure.sealText(json, pass));
      const name = `dromolo-backup-${A.today()}${pass ? '.tcbak' : '.json'}`;
      if (opts?.file) return {json, name};
      if ((await TCFiles.share(new Blob([json], {type: 'application/json'}), name)) === false) return null; // closed: there is no copy
      A.S.set('tc.lastbackup', TCClock.real());
      window.TCWeb?.saved();
      return {size: json.length, files: Object.keys(files).length};
    }
    // the files of a copy that is being restored wait under this name
    const NEW = 'r~';
    const sweep = async () => {
      for (const k of await TCFiles.keys(true)) if (String(k).startsWith(NEW)) await TCFiles.del(k);
    };
    // the texts are in place: the new files take their names, the old ones go. Can be done again from any point
    async function settle() {
      let L = null;
      try {
        L = JSON.parse(localStorage.getItem('tc.restored'));
      } catch (e) {}
      if (!Array.isArray(L)) return sweep();
      for (const k of await TCFiles.keys(true)) {
        if (!String(k).startsWith(NEW)) continue;
        await TCFiles.putRec(k.slice(NEW.length), await TCFiles.getRaw(k));
        await TCFiles.del(k);
      }
      for (const k of await TCFiles.keys()) if (!L.includes(k)) await TCFiles.del(k);
      localStorage.removeItem('tc.restored');
    }
    async function restore(text) {
      const f = text ? null : (await TCFiles.pick({accept: 'application/json,.json,text/plain,application/octet-stream,.tcbak'}))[0];
      if (!f && !text) return;
      let j;
      try {
        j = JSON.parse(text || (await f.text()));
      } catch (e) {
        A.toast(tr('Δεν είναι αρχείο αντιγράφου ασφαλείας'));
        return;
      }
      if (j?.schema === 'tripcompanion-backup-enc/1') {
        const p = await A.askText(tr('Κωδικός του αντιγράφου'), 'password');
        if (!p) return;
        try {
          j = JSON.parse(await window.TCSecure.openText(j, p));
        } catch (e) {
          A.toast(tr('Λάθος κωδικός'));
          return;
        }
      }
      if (j?.schema !== 'tripcompanion-backup/1' || !j.ls) {
        A.toast(tr('Δεν είναι αρχείο αντιγράφου ασφαλείας'));
        return;
      }
      // from the app with the old name: the numbers of both are shown after it (f-move.js)
      const count = j.app === 'Trip Companion' && window.TCMove?.tally(j.ls, Object.values(j.files || {}));
      // every trip of the list must open; the ones that do not stay out, and it says which
      const off = [];
      let list = null;
      try {
        list = JSON.parse(j.ls['tc.trips'] || '[]').filter(t => {
          try {
            const T = JSON.parse(j.ls['tc.trip.' + t.id]);
            if (T.days.length && A.norm(T).days.length) return true;
          } catch (e) {}
          off.push(String(t?.title || '?'));
          return false;
        });
      } catch (e) {}
      if (!list || (off.length && !list.length)) {
        A.toast(tr('Το αντίγραφο είναι χαλασμένο. Η επαναφορά δεν έγινε. Όλα είναι όπως πριν.'));
        return;
      }
      if (off.length) j.ls['tc.trips'] = JSON.stringify(list);
      const n = list.length;
      // a copy of an older version does not say how they open: only the phone where they were locked can
      const locked = Object.values(j.files || {}).some(r => r.enc) && !j.ls['tc.pin'],
        pin = locked && localStorage.getItem('tc.pin');
      if (
        !(await A.sure(
          `${tr('Επαναφορά από')} ${String(j.ts || '').slice(0, 10)}: ${n} ${trn(n, tr('ταξίδι'), tr('ταξίδια'))}, ${Object.keys(j.files || {}).length} ${trn(Object.keys(j.files || {}).length, tr('αρχείο'), tr('αρχεία'))}. ${off.length ? `${tr('Δεν διαβάζονται και θα λείπουν')}: ${off.join(', ')}. ` : ''}${locked && !pin ? tr('Τα έγγραφα με PIN αυτού του αντιγράφου δεν θα ανοίγουν σε αυτό το κινητό.') + ' ' : ''}${tr('Ό,τι υπάρχει τώρα στο κινητό θα αντικατασταθεί. Συνέχεια;')}`,
          tr('Επαναφορά')
        ))
      )
        return;
      // first the files, next to the old ones; until all are written nothing of what is there changes
      const names = [];
      let bad = 0;
      await sweep();
      for (const [k, r] of Object.entries(j.files || {}))
        try {
          await TCFiles.putRec(NEW + k, {blob: TCFiles.unb64(r.data, r.type), name: r.name, type: r.type, ts: r.ts, ...(r.enc ? {enc: r.enc} : {})});
          names.push(k);
        } catch (e) {
          bad++;
        }
      if (
        bad &&
        !(await A.sure(
          `${tr('Αρχεία που δεν χώρεσαν:')} ${bad}. ${tr('Αν συνεχίσεις, θα λείπουν. Ό,τι έχεις τώρα δεν άλλαξε ακόμα.')}`,
          tr('Συνέχισε χωρίς αυτά')
        ))
      ) {
        await sweep();
        A.toast(tr('Η επαναφορά δεν έγινε. Όλα είναι όπως πριν.'));
        return;
      }
      const keep = {};
      ['tc.gemini', 'tc.openrouter', 'tc.groq', 'tc.lang', 'tc.theme', 'tc.inst'].forEach(k => {
        const v = localStorage.getItem(k);
        if (v != null) keep[k] = v;
      });
      const mine = () => Object.keys(localStorage).filter(k => /^tc\./.test(k));
      const old = mine().map(k => [k, localStorage.getItem(k)]);
      mine().forEach(k => localStorage.removeItem(k));
      try {
        for (const [k, v] of Object.entries(j.ls))
          if (/^tc\./.test(k) && (k === 'tc.pin' || !SKIP.test(k)) && typeof v === 'string') localStorage.setItem(k, v);
        if (pin) localStorage.setItem('tc.pin', pin);
        Object.entries(keep).forEach(([k, v]) => localStorage.setItem(k, v));
        localStorage.setItem('tc.restored', JSON.stringify(names));
        if (count) localStorage.setItem('tc.bknum', JSON.stringify(count));
      } catch (e) {
        // it does not fit: everything goes back as it was, and nothing is lost
        mine().forEach(k => localStorage.removeItem(k));
        old.forEach(([k, v]) => localStorage.setItem(k, v));
        await sweep();
        A.toast(`${tr('Δεν χωράει στο κινητό')}. ${tr('Η επαναφορά δεν έγινε. Όλα είναι όπως πριν.')}`);
        return;
      }
      await settle().catch(() => {}); // (if it is closed here, the next opening finishes it)
      window.TCWeb?.saved();
      A.toast(bad ? `${tr('Έγινε η επαναφορά')} · ${tr('Αρχεία που δεν χώρεσαν:')} ${bad}` : tr('Έγινε η επαναφορά'));
      setTimeout(() => location.reload(), bad ? 4000 : 600);
    }
    function renderBackup() {
      const el = A.$('#backupbody');
      if (!el) return;
      const last = A.S.get('tc.lastbackup', 0);
      let used = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (/^tc\./.test(k)) used += (localStorage.getItem(k) || '').length;
      }
      el.innerHTML = `<div class="sec"><h3>${tr('Αντίγραφο ασφαλείας')}</h3><p>${window.TCPlat.ios ? tr('Ένα αρχείο με όλα: ταξίδια, έξοδα, λίστες, ημερολόγιο, έγγραφα και φωτογραφίες.') + TCHelp.q(tr('Κράτησέ το στο iCloud Drive, στο email σου ή σε άλλο κινητό. Τα κλειδιά AI δεν μπαίνουν μέσα.')) : tr('Ένα αρχείο με όλα: ταξίδια, έξοδα, λίστες, ημερολόγιο, έγγραφα και φωτογραφίες.') + TCHelp.q(tr('Κράτησέ το στο Google Drive, στο email σου ή σε άλλο κινητό. Το κλειδί Gemini δεν μπαίνει μέσα.'))}</p>
      <p class="muted">${last ? tr('Τελευταίο αντίγραφο:') + ' ' + new Date(last).toLocaleDateString(I18N.loc) : tr('Δεν έχεις κρατήσει αντίγραφο ακόμα.')} · ${tr('Κείμενα')} ${TCFiles.size(used * 2)}</p>${window.TCWeb?.note() || ''}
      <p><b>${tr('Με κωδικό, για να μην το ανοίγει όποιος βρει το αρχείο.')}</b> ${tr('Χωρίς τον κωδικό δεν ανοίγει από κανέναν, ούτε από εμάς. Γράψε τον κάπου.')}</p>
      <label class="fl"><span>${tr('Κωδικός, τουλάχιστον 6 χαρακτήρες')}</span><input type="password" id="bkpass" autocomplete="new-password"></label>
      <label class="fl"><span>${tr('Ο κωδικός ξανά')}</span><input type="password" id="bkpass2" autocomplete="new-password"></label>
      <div class="btns"><button class="btn pri" type="button" data-act="bkup">${tr('Αντίγραφο με κωδικό')}</button><button class="btn" type="button" data-act="bkplain">${tr('Χωρίς κωδικό')}</button></div>${window.TCInApp?.is() ? `<p>${tr('Δεν κατέβηκε το αρχείο; Αντίγραψέ το ως κείμενο και επικόλλησέ το στη νέα εφαρμογή, εδώ στην «Επαναφορά». Χωρίς έγγραφα και φωτογραφίες.')}</p><div class="btns"><button class="btn" type="button" data-act="bktext">${tr('Αντιγραφή ως κείμενο')}</button></div>` : ''}${window.TCSecure?.autoHtml?.() || ''}</div>
      <div class="sec"><h3>${tr('Επαναφορά')}</h3><p>${tr('Διάλεξε ένα αρχείο αντιγράφου. Αντικαθιστά ό,τι υπάρχει τώρα στο κινητό.')}</p><div class="btns"><button class="btn" type="button" data-act="bkrestore">${tr('Επαναφορά από αρχείο')}</button><button class="btn" type="button" data-act="bkpaste">${tr('Επικόλληση κειμένου')}</button></div></div>`;
    }

    // ---------- statistics
    const CO2 = {train: 35, metro: 30, tram: 30, bus: 30, ferry: 120, car: 170, cable: 10, walk: 0, flight: 200}; // g per passenger-km (rough averages, Europe)
    // the trip is told as it is: before it «will have», on it «until today» and the whole, after it as it was
    const phase = (T = A.T) => {
      const t = A.today();
      return !T?.days.length || t > T.days.at(-1).date ? 'after' : t < T.days[0].date ? 'before' : 'now';
    };
    // a leg is behind us when its hour has passed
    const left = (T, l) => {
      const d = T.days[l.di].date,
        t = A.today();
      if (d !== t) return d < t;
      const w = window.TCTime?.when?.(l.di, l.ri);
      return !w || +w <= TCClock.now();
    };
    // soFar: only what has already happened
    function stats(soFar = false) {
      const all = A.T,
        T = soFar ? {...all, days: all.days.filter(d => d.date <= A.today())} : all,
        L = window.TCMap ? TCMap.legs(T).filter(l => !l.missing && (!soFar || left(all, l))) : [];
      const by = {};
      let co2 = 0,
        ground = 0;
      L.forEach(l => {
        const m = l.r.mode || 'train';
        by[m] = (by[m] || 0) + l.dist;
        co2 += l.dist * (CO2[m] ?? 50);
        if (m !== 'flight' && m !== 'walk') ground += l.dist;
      });
      const countries = [
        ...new Set(
          T.days
            .map(d => (d.country || '').split(/[→,/–-]/).map(x => x.trim()))
            .flat()
            .filter(Boolean)
        )
      ];
      const nights = T.days.filter(d => d.stay != null).length,
        cities = [...new Set((soFar ? T.days.map(d => T.stays[d.stay]).filter(Boolean) : T.stays).map(s => s.city || s.name).filter(Boolean))];
      const spent = A.exp.reduce((s, e) => s + e.amt, 0),
        daysSpent = new Set(A.exp.map(e => e.date)).size;
      const jr = A.S.get('tc.jr.' + A.curId, {}),
        notes = Object.values(jr).filter(x => x.text || x.photos?.length).length;
      return {
        by,
        co2: co2 / 1000,
        flyAll: (ground * CO2.flight) / 1000 + ((by.flight || 0) * CO2.flight) / 1000,
        ground,
        total: Object.values(by).reduce((a, b) => a + b, 0),
        countries,
        nights,
        cities,
        spent,
        daysSpent,
        days: T.days.length,
        notes,
        legs: L.length
      };
    }
    const TENSE = {
      phase,
      // the label of the CO₂ that was, or will be, spared
      co2: (T = A.T) => ({before: tr('CO₂ που θα γλιτώσω'), now: tr('CO₂ λιγότερο'), after: tr('CO₂ που γλίτωσα')})[phase(T)],
      line: (T = A.T) =>
        ({
          before: tr('CO₂ που θα γλιτώσω σε σχέση με το αεροπλάνο'),
          now: tr('CO₂ που γλίτωσα ως σήμερα σε σχέση με το αεροπλάνο'),
          after: tr('CO₂ που γλίτωσα σε σχέση με το αεροπλάνο')
        })[phase(T)],
      // «5 / 14» on the trip, the whole number before and after it
      pair: (a, b, T = A.T) => (phase(T) === 'now' && String(a) !== String(b) ? `${a} / ${b}` : b),
      soFar: () => (phase() === 'now' ? stats(true) : stats()),
      stats
    };
    window.TCTense = TENSE;
    const km = n =>
      n >= 100 ? Math.round(n).toLocaleString(I18N.loc) : (Math.round(n * 10) / 10).toLocaleString(I18N.loc);
    function renderStats() {
      const el = A.$('#statsbody');
      if (!el || !A.T) return;
      const s = stats(),
        ph = phase(),
        w = ph === 'now' ? stats(true) : s, // what has happened
        two = (a, b) => (ph === 'now' ? `${a} / ${b}` : b),
        big = x =>
          `<div class="stbig two"><div><small>${tr('Χιλιόμετρα')}</small><b>${km(x.total)}</b></div><div><small>${tr('Χώρες')}</small><b>${x.countries.length}</b></div><div><small>${tr('Μέρες')}</small><b>${x.days}</b></div><div><small>${tr('Πόλεις')}</small><b>${x.cities.length}</b></div></div>`,
        max = Math.max(1, ...Object.values(s.by));
      const order = ['train', 'flight', 'bus', 'ferry', 'car', 'metro', 'tram', 'cable', 'walk'].filter(
        m => s.by[m] > 0
      );
      const saved = s.flyAll - s.co2;
      el.innerHTML = `${ph === 'before' ? `<h3 class="cap">${tr('Το ταξίδι σου θα έχει')}</h3>` : ph === 'now' ? `<h3 class="cap">${tr('Ως σήμερα')}</h3>${big(w)}<h3 class="cap">${tr('Σε όλο το ταξίδι')}</h3>` : ''}${big(s)}
      <div class="sec"><h3>${ph === 'after' ? tr('Με τι ταξίδεψες') : ph === 'now' ? tr('Με τι ταξιδεύεις') : tr('Με τι θα ταξιδέψεις')}</h3><ul class="bars${ph === 'now' ? ' two' : ''}">${order.map(m => `<li><span>${A.esc(A.MODE_NAME?.[m] || m)}</span><i style="--w:${((s.by[m] / max) * 100).toFixed(1)}%"></i><b>${two(km(w.by[m] || 0), km(s.by[m]))} km</b></li>`).join('') || `<li class="muted">${tr('Δεν υπάρχουν διαδρομές στον χάρτη ακόμα.')}</li>`}</ul></div>
      <div class="sec"><h3>${tr('Αποτύπωμα άνθρακα')}</h3><ul class="cats">
        <li><div class="top"><b>${tr('Το ταξίδι σου')}</b><span>${km(s.co2)} kg CO₂</span></div></li>
        <li><div class="top"><b>${ph === 'after' ? tr('Αν πετούσες παντού') : tr('Με αεροπλάνο παντού')}</b><span>${km(s.flyAll)} kg CO₂</span></div></li>
        ${saved > 1 ? `<li><div class="top"><b>${ph === 'after' ? tr('Γλίτωσες') : tr('Θα γλιτώσεις')}</b><span>${km(saved)} kg · ${Math.round((saved / Math.max(1, s.flyAll)) * 100)}%</span></div></li>` : ''}${ph === 'now' && w.flyAll - w.co2 > 1 ? `<li><div class="top"><b>${tr('Γλίτωσες ως σήμερα')}</b><span>${km(w.flyAll - w.co2)} kg</span></div></li>` : ''}</ul>
        <p class="muted">${tr('Χονδρικοί μέσοι όροι για την Ευρώπη.')}${TCHelp.q(tr('Χονδρικοί μέσοι όροι ανά επιβάτη-χιλιόμετρο στην Ευρώπη: τρένο 35 g, λεωφορείο 30 g, πλοίο 120 g, αυτοκίνητο 170 g, αεροπλάνο 200 g.'))}</p></div>
      <div class="sec"><h3>${tr('Και ακόμα')}</h3><ul class="cats">
        <li><div class="top"><b>${tr('Χώρες')}</b><span>${A.esc(s.countries.join(', ') || '—')}</span></div></li>
        <li><div class="top"><b>${tr('Νύχτες σε καταλύματα')}</b><span>${two(w.nights, s.nights)}</span></div></li>
        <li><div class="top"><b>${tr('Μετακινήσεις στον χάρτη')}</b><span>${two(w.legs, s.legs)}</span></div></li>
        <li><div class="top"><b>${tr('Έξοδα μέχρι τώρα')}</b><span>${A.money(s.spent)}${s.daysSpent ? ' · ' + A.money(s.spent / s.daysSpent) + ' ' + tr('τη μέρα') : ''}</span></div></li>
        <li><div class="top"><b>${tr('Μέρες που έγραψες')}</b><span>${s.notes}</span></div></li></ul></div>
      <div class="btns pad"><a class="btn pri" href="#card">${tr('Κάρτα στατιστικών για Instagram / X')}</a></div>`;
    }
    // ---------- offline map (the trip's places + the route, kept in Cache Storage by TCMap)
    let dl = null,
      dlc = ''; // the country being downloaded
    // the trip cut to one country: its days, and only the stays they use
    function byCountry() {
      const T = A.T,
        P = window.TCX.find(x => x._test?.countryOf)?._test,
        groups = new Map();
      T.days.forEach(d => {
        const c = P?.countryOf(d),
          name = c
            ? tr(c[1])
            : A.txt(d.country || '')
                .split(/[→,]/)
                .pop()
                .trim() || '—';
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(d);
      });
      return [...groups.entries()].map(([name, days]) => {
        const idx = [...new Set(days.map(d => d.stay).filter(x => x != null))],
          stays = idx.map(i => T.stays[i]);
        return {
          name,
          sub: {...T, days: days.map(d => ({...d, stay: d.stay == null ? null : idx.indexOf(d.stay)})), stays}
        };
      });
    }
    async function renderCty() {
      const el = A.$('#offcty');
      if (!el) return;
      if (!el.children.length) el.innerHTML = `<p class="muted pad">${tr('Υπολογίζω…')}</p>`;
      const rows = [];
      for (const g of byCountry()) {
        try {
          const st = await TCMap.offlineStatus(g.sub);
          rows.push({
            g,
            pc: Math.round((st.have / Math.max(1, st.total)) * 100),
            mb: Math.max(1, Math.round(st.bytesLeft / 1e6))
          });
        } catch (e) {}
      }
      window.__offc = rows.map(r => r.g);
      if (el.isConnected)
        el.innerHTML = `<ul class="offcty">${rows.map((r, i) => `<li><b>${A.esc(r.g.name)}</b><span>${r.pc >= 99 ? tr('αποθηκευμένος') : r.pc + '%'}</span>${r.pc < 99 ? `<button class="btn small${dl && dlc === r.g.name ? ' go' : ''}" type="button" data-offc="${i}" data-net ${dl ? 'disabled' : ''}>${dl && dlc === r.g.name ? Math.round((dl.done / Math.max(1, dl.total)) * 100) + '%' : `~${r.mb} MB`}</button>` : '<i></i>'}</li>`).join('')}</ul>`;
    }
    // the whole map or one country, in a sheet from below: the map keeps the screen
    function openOff() {
      A.sheet(tr('Χάρτης χωρίς internet'), `<div id="offmap"></div><h4>${tr('Ανά χώρα')}</h4><div id="offcty"></div>`);
      renderOffmap();
      renderCty();
    }
    const DOWN = '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>',
      DONE = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5M5 20h14"/></svg>';
    // the button on the map says how much is kept; the sheet, when it is open, says the rest
    async function renderOffmap() {
      const el = A.$('#offmap'),
        btn = A.$('#mapoff');
      if (!btn || !A.T || !window.TCMap?.offlineStatus) return;
      if (dl) {
        roads(null);
        const p = (dl.done / Math.max(1, dl.total)) * 100;
        btn.innerHTML = `<span class="p">${Math.round(p)}%</span><i style="--p:${p.toFixed(1)}%"></i>`;
        if (el)
          el.innerHTML = `<p class="st"><b>${Math.round(p)}%</b> ${TCFiles.size(dl.bytes)}</p><div class="bar"><i style="width:${p.toFixed(1)}%"></i></div><button class="btn wide" type="button" data-act="offstop">${tr('Διακοπή')}</button>`;
        return;
      }
      let st;
      try {
        st = await TCMap.offlineStatus(A.T);
      } catch (e) {
        btn.innerHTML = DOWN;
        if (el) el.innerHTML = `<p class="muted">${tr('Ο χάρτης δεν μπορεί να αποθηκευτεί εδώ.')}</p>`;
        return;
      }
      const pc = Math.round((st.have / Math.max(1, st.total)) * 100),
        all = pc >= 99;
      btn.innerHTML = all ? DONE : DOWN;
      roads(st);
      if (el)
        el.innerHTML = `<p class="st">${all ? `<b>${tr('Αποθηκευμένος')}</b>` : `<b>${pc}%</b> ${tr('του χάρτη είναι στο κινητό')}`}</p><div class="btns">${all ? '' : `<button class="btn pri" type="button" data-act="offdl" data-net>${tr('Κατέβασε')} ~${Math.max(1, Math.round(st.bytesLeft / 1e6))} MB</button>`}${st.have ? `<button class="btn" type="button" data-act="offclear" aria-label="${tr('Σβήσε τον αποθηκευμένο χάρτη')}">${tr('Σβήσε')}</button>` : ''}</div>`;
    }
    // the route of the trip on a small-scale map is kept by itself (~6 MB), so that the map opens without internet too
    let baseT = 0,
      baseBad = 0;
    const kept = () => A.S.get('tc.auto', true) && !A.S.get('tc.noauto.' + A.curId, false); // (stopped in the settings, or its map was deleted)
    function keepBase(ms = 5000) {
      clearTimeout(baseT);
      baseT = setTimeout(async () => {
        const T = A.T,
          end = T?.days[T.days.length - 1]?.date;
        if (!T || !end || end < A.today() || TCClock.on || navigator.onLine === false || TCNet.wifi() === false || !kept()) return;
        if (dl || window.TCMap?.downloading || TCClock.real() - baseBad < 6e5) return;
        try {
          const s = await TCMap.offlineStatus(T, true);
          if (s.style && s.have >= s.total) return;
          const r = await TCMap.download(T, null, {base: true});
          if (r.fail) baseBad = TCClock.real();
          if (A.view === 'map') renderOffmap();
        } catch (e) {
          baseBad = TCClock.real();
        }
      }, ms);
    }
    // without internet the map says what it does not have
    let told = '';
    function roads(st) {
      const m = A.$('#mapmsg');
      if (!m || (!m.hidden && !m.dataset.own)) return;
      const say =
        A.view === 'map' &&
        st &&
        st.have < st.total * 0.99 &&
        navigator.onLine === false &&
        told !== A.curId &&
        !TCMap.bare;
      m.hidden = !say;
      if (!say) return;
      m.classList.remove('err');
      m.dataset.own = '1';
      m.innerHTML = `<p>${tr('Χωρίς internet βλέπεις τη διαδρομή. Οι δρόμοι των πόλεων δεν έχουν κατέβει.')}</p><div class="btns"><button class="btn" type="button" data-act="offlater">${tr('Εντάξει')}</button></div>`;
    }
    const MORE = () => tr('Κατέβηκε το πρώτο μέρος του χάρτη. Πάτα ξανά «Κατέβασε» για το υπόλοιπο.');
    async function offDownload(T = A.T) {
      dl = {done: 0, total: 1, bytes: 0};
      renderOffmap();
      try {
        const r = await TCMap.download(T, (done, total, bytes) => {
          dl = {done, total, bytes};
          const now = TCClock.real();
          if (!dl.t || now - dl.t > 300) {
            dl.t = now;
            renderOffmap();
            const b = dlc && A.$('#offcty [data-offc]:disabled.go');
            if (b) b.textContent = Math.round((done / Math.max(1, total)) * 100) + '%';
          }
        });
        dl = null;
        A.toast(
          r.cut
            ? `${tr('Κόπηκε το internet στο')} ${Math.floor(((r.done - r.fail) / Math.max(1, r.total)) * 100)}%. ${tr('Ό,τι κατέβηκε έμεινε· πάτα ξανά «Κατέβασε» όταν συνδεθείς και συνεχίζει από εκεί.')}`
            : r.aborted
            ? tr('Σταμάτησε') + ` (${r.done}/${r.total})`
            : r.more
              ? MORE()
            : r.fail
              ? `${tr('Έτοιμο, με')} ${r.fail} ${tr('αποτυχίες· πάτα ξανά Κατέβασε')}`
              : tr('Ο χάρτης αποθηκεύτηκε')
        );
      } catch (e) {
        dl = null;
        A.toast(TCNet.why(e));
      }
      renderOffmap();
    }
    return {
      init(api) {
        A = api;
        // (f-move.js brings a whole phone in the same way)
        window.TCCopy = {SKIP, NEW, sweep, settle, ready: TCClock.on ? null : settle().catch(() => {})}; // a restore that was interrupted
        addEventListener('online', () => keepBase());
        keepBase(9000);
      },
      saved() {
        keepBase();
      },
      route(v) {
        if (v === 'map') renderOffmap();
        keepBase();
      },
      views: {
        backup: Object.assign(() => renderBackup(), {noTrip: true}),
        stats() {
          renderStats();
        }
      },
      sos() {
        const top = A.$('#sostop');
        if (!top) return;
        A.$$('.sosshare').forEach(x => x.remove()); // drawn once, even when the SOS tab is redrawn
        top.insertAdjacentHTML(
          'afterend',
          `<div class="pad sosshare"><button class="btn wide" type="button" data-act="sosshare">${tr('Στείλε πού είμαι')}</button><small class="muted">${tr('Η θέση σου, το κατάλυμα και η μέρα, με SMS ή WhatsApp.')}</small></div>`
        );
      },
      click(t, ds) {
        if (ds.act === 'shareapp') {
          sendText(appText());
          return true;
        }
        if (ds.act === 'sosshare') {
          shareWhere(t);
          return true;
        }
        if (ds.act === 'offlater') {
          told = A.curId;
          roads(null);
          return true;
        }
        if (ds.act === 'offdl') {
          A.S.del('tc.noauto.' + A.curId);
          if (!dl) offDownload();
          return true;
        }
        if (ds.act === 'offmap') {
          openOff();
          return true;
        }
        if (ds.offc != null) {
          const g = window.__offc?.[+ds.offc];
          if (g && !dl) {
            dlc = g.name;
            offDownload(g.sub).then(() => {
              dlc = '';
              renderCty();
            });
            renderCty();
          }
          return true;
        }
        if (ds.act === 'offstop') {
          TCMap.stopDownload();
          A.S.set('tc.noauto.' + A.curId, true); // (it does not start again by itself)
          return true;
        }
        if (ds.act === 'offclear') {
          A.sure(tr('Να σβηστεί ο αποθηκευμένος χάρτης;')).then(y => {
            if (!y) return;
            A.S.set('tc.noauto.' + A.curId, true);
            TCMap.clearOffline().then(renderOffmap);
          });
          return true;
        }
        if (ds.act === 'bkup' || ds.act === 'bkplain') {
          const pass = ds.act === 'bkup' ? A.$('#bkpass').value : '';
          if (ds.act === 'bkup') {
            const no = pass.length < 6 ? tr('Γράψε πρώτα έναν κωδικό με τουλάχιστον 6 χαρακτήρες.') : pass !== A.$('#bkpass2').value ? tr('Οι δύο κωδικοί δεν είναι ίδιοι.') : '';
            if (no) {
              A.toast(no);
              A.$(pass.length < 6 ? '#bkpass' : '#bkpass2').focus();
              return true;
            }
          }
          t.disabled = true;
          (pass || !window.TCSecure?.pin() ? Promise.resolve(true) : A.sure(tr('Έχεις έγγραφα με PIN. Χωρίς κωδικό στο αντίγραφο, όποιος βρει το αρχείο βλέπει όλα τα άλλα και μπορεί να δοκιμάσει PIN.'), tr('Χωρίς κωδικό')))
            .then(y => y && backup({pass}))
            .then(r => r && A.done(`${tr('Έτοιμο')} · ${TCFiles.size(r.size)}`))
            .catch(e => A.toast(TCNet.why(e)))
            .finally(() => {
              t.disabled = false;
              renderBackup();
            });
          return true;
        }
        if (ds.act === 'bktext') {
          backup({text: true})
            .then(s => A.copyText(s))
            .then(ok => (ok ? A.done(tr('Αντιγράφηκε. Επικόλλησέ το στην «Επαναφορά».')) : A.toast(tr('Δεν επιτρέπεται η αντιγραφή εδώ. Άνοιξε τη σελίδα στον browser.'))));
          return true;
        }
        if (ds.act === 'bkpaste') {
          A.askText(tr('Επικόλληση κειμένου'), 'text', {label: tr('Το κείμενο του αντιγράφου'), icon: 'pen'}).then(s => s?.trim() && restore(s.trim()).catch(e => A.toast(TCNet.why(e))));
          return true;
        }
        if (ds.act === 'bkrestore') {
          restore().catch(e => A.toast(TCNet.why(e)));
          return true;
        }
        return false;
      },
      // deleting a trip: its files (documents, receipts, journal photos) and everything kept for it
      removed(id) {
        const fids = [];
        (window.TCX || []).forEach(x => {
          try {
            fids.push(...(x.files?.(id) || []));
          } catch (e) {}
        });
        fids.forEach(f => TCFiles.del(f).catch(() => {}));
        ['docs', 'jr', 'chat', 'wx', 'undo'].forEach(k => A.S.del('tc.' + k + '.' + id));
      },
      _test: {message, stats, CO2, backup}
    };
  })()
);

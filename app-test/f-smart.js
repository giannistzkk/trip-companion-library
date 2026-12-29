/* Dromolo — smart helpers:
   · Rain plan: when the forecast gives rain (≥ 60%), Today shows which plans are outdoors and offers an indoor plan —
     with the AI (proposal applied with «Εφάρμοσε», like Plan B) or, without a key, simple indoor ideas offline.
   · Sign / menu translation (#translate): a photo of a sign or a menu, translated and explained by Gemini or Groq
     (the user's free key), into the app's language.
   · Audio guide: «listen» reads the day's plan or any text aloud with the phone's own free voice
     (Android text-to-speech through TCNative.speak; the browser's speechSynthesis where it exists). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const OUT =
      /πάρκο|park|garten|garden|jardin|giardin|λίμνη|lake|see\b|lac\b|lago|παραλία|beach|plage|spiaggia|playa|βόλτα|περπάτημα|walk|hike|πεζοπορ|θέα|view|viewpoint|aussicht|μπάνιο|swim|picnic|πικνίκ|φρούριο|castle hill|hill|λόφο|ποδήλατ|bike|cable car|τελεφερίκ|καταρράκτ|waterfall|αγορά ανοιχτ|open-air|υπαίθρ/i;
    let A,
      tr8 = {busy: false, out: '', err: '', file: null},
      speaking = false;
    const plain = s => A.plain(s);
    // ---------- rain plan
    function outdoor(d) {
      return d.rows
        .map((r, i) => ({r, i}))
        .filter(
          o =>
            OUT.test(plain(o.r.what) + ' ' + plain(o.r.how)) && !['train', 'bus', 'flight', 'ferry'].includes(o.r.mode)
        );
    }
    function rainBox(d) {
      const wx = window.TCWeather?.get(d.date);
      if (!wx || wx.kind !== 'fc' || (wx.pp ?? 0) < 60 || d.date < A.today()) return '';
      const O = outdoor(d);
      if (!O.length) return '';
      return `<div class="sec rainb"><h3>${tr('Βροχή')} ${wx.pp}% · ${tr('πρόγραμμα για μέσα')}</h3>
      <p>${tr('Αυτά είναι έξω')}:</p><ul class="rainl">${O.map(o => `<li><span class="t">${A.esc(A.short(o.r.t))}</span>${A.esc(plain(o.r.what).slice(0, 80))}</li>`).join('')}</ul>
      <div class="btns">${A.gkey() ? `<button class="btn small pri" type="button" data-act="rainai" data-net data-date="${d.date}">${tr('Φτιάξε πρόγραμμα για μέσα')}</button>` : ''}<button class="btn small" type="button" data-act="rainideas">${tr('Ιδέες για μέσα')}</button></div>
      <p class="muted rainideas" hidden>${tr('Μουσείο (πολλά είναι δωρεάν την πρώτη Κυριακή του μήνα), σκεπαστή αγορά, θερμά λουτρά, βιβλιοθήκη ή καφέ με θέα, εκκλησίες και στοές, ένα τρένο με ωραία θέα αντί για βόλτα.')}</p></div>`;
    }
    // ---------- translate a photo
    async function translate(file) {
      tr8 = {...tr8, busy: true, out: '', err: '', file};
      render();
      try {
        const lang = {el: 'Greek', en: 'English', es: 'Spanish', de: 'German', it: 'Italian'}[I18N.ui] || 'English';
        // i18n-off
        const prompt = `This is a photo taken while travelling: a sign, a notice, a menu or a ticket. Translate everything useful into ${lang}. For a menu, list the dishes with a short explanation of each and the price. For a sign, say clearly what it means and what the traveller should do. Return ONLY JSON: {"title": "what this is, a few words", "text": "the translation and explanation, plain text with line breaks"}`;
        // i18n-on
        const parts = [
          {text: prompt},
          {
            inline_data: {
              mime_type: 'image/jpeg',
              data: await TCFiles.b64(await TCFiles.shrink(file, 1600, 0.85))
            }
          }
        ];
        if (!window.TCAI.hasKey()) throw new Error(tr('Βάλε πρώτα ένα δωρεάν κλειδί AI.'));
        const out = await A.gemini('', {contents: [{role: 'user', parts}], temperature: 0.2});
        let j;
        try {
          j = JSON.parse(String(out).replace(/^```(?:json)?|```$/g, ''));
        } catch (e) {
          j = {title: '', text: String(out)};
        }
        tr8.out = j;
      } catch (e) {
        tr8.err = TCNet.why(e);
      } finally {
        tr8.busy = false;
        render();
      }
    }
    function render() {
      const el = A.$('#trbody');
      if (!el) return;
      const phr = `<a class="golink" href="#phrases"><b>${tr('Πες το στη γλώσσα τους')}</b><span>${tr('Δείξε τη φράση στο κινητό σου. Χωρίς internet.')}</span></a>`;
      if (!A.gkey()) {
        el.innerHTML = `<div class="pad"><p>${tr('Για να διαβάσει φωτογραφία, η εφαρμογή θέλει ένα δωρεάν κλειδί AI. Χωρίς κάρτα.')}</p><div class="btns"><a class="btn pri" href="#aikeys">${tr('Βάλε κλειδί, 2 λεπτά')}</a></div></div>${phr}`;
        return;
      }
      el.innerHTML = `<div class="pad"><div class="btns" style="margin-top:0"><button class="btn pri" type="button" data-act="trcam" data-net ${tr8.busy ? 'disabled' : ''}>${tr('Φωτογράφισε πινακίδα ή μενού')}</button><button class="btn" type="button" data-act="trpick" data-net ${tr8.busy ? 'disabled' : ''}>${tr('Από τη συλλογή')}</button></div>
      ${tr8.busy ? `<p class="muted">${tr('Μεταφράζω…')}</p>` : ''}${tr8.err ? `<p class="err">${A.esc(tr8.err)}</p>` : ''}</div>
      ${tr8.out || tr8.busy ? '' : phr}
      ${tr8.out ? `<div class="sec trout"><h3>${A.esc(tr8.out.title || tr('Μετάφραση'))}</h3><p>${A.esc(tr8.out.text || '').replace(/\n/g, '<br>')}</p><div class="btns"><button class="btn small" type="button" data-act="speaktr">${tr('Άκουσέ το')}</button></div>${window.TCFlag?.line('smart') || ''}</div>` : ''}`;
    }
    // ---------- speech
    const vlang = () => I18N.speech || (A.LANG === 'en' ? 'en-GB' : 'el-GR');
    async function speak(text) {
      stop();
      if (!text) return;
      speaking = true;
      mark();
      const N = window.TCClock.plug('TCNative');
      try {
        if (N?.speak && window.Capacitor?.isNativePlatform?.()) await N.speak({text, lang: vlang()});
        else if (window.speechSynthesis)
          await new Promise(res => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = vlang();
            u.rate = 1;
            u.onend = u.onerror = res;
            speechSynthesis.speak(u);
          });
        else A.toast(tr('Το κινητό δεν έχει φωνή ανάγνωσης.'));
      } catch (e) {
        A.toast(TCNet.why(e));
      }
      speaking = false;
      mark();
    }
    function stop() {
      speaking = false;
      try {
        window.speechSynthesis?.cancel();
      } catch (e) {}
      window.TCClock.plug('TCNative')
        ?.stopSpeaking?.()
        .catch(() => {});
      mark();
    }
    function mark() {
      A.$$('[data-act=speakday]').forEach(b => {
        b.setAttribute('aria-pressed', String(speaking));
        b.querySelector('span').textContent = speaking ? tr('Σταμάτα') : tr('Άκουσε τη μέρα');
      });
    }
    function dayText(d) {
      const di = A.T.days.findIndex(x => x.date === d.date);
      return [
        `${tr('Μέρα')} ${di + 1}, ${A.wd(d.date)} ${A.dm(d.date)}. ${plain(d.title || d.route)}.`,
        d.wake ? `${tr('Ξύπνημα')} ${A.short(d.wake)}.` : '',
        ...d.rows.map(r => `${A.short(r.t).replace('~', tr('περίπου') + ' ')}: ${plain(r.what)}. ${plain(r.how)}`),
        d.stay != null ? `${tr('Απόψε')}: ${plain(A.T.stays[d.stay]?.name)}.` : ''
      ]
        .filter(Boolean)
        .join('\n');
    }
    window.TCSpeak = {
      speak: t => speak(t),
      stop: () => stop(),
      get on() {
        return speaking;
      }
    };
    return {
      init(api) {
        A = api;
      },
      views: {
        translate() {
          render();
        }
      },
      route(v) {
        if (speaking && v !== 'today') stop();
      },
      todayMid(d) {
        return rainBox(d);
      },
      // under the day's programme
      todayRows(d) {
        return `<div class="speakrow"><button class="btn small" type="button" data-act="speakday" data-date="${d.date}" aria-pressed="${speaking}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/></svg><span>${speaking ? tr('Σταμάτα') : tr('Άκουσε τη μέρα')}</span></button></div>`;
      },
      click(t, ds) {
        if (ds.act === 'speakday') {
          if (speaking) stop();
          else {
            const d = A.T.days.find(x => x.date === ds.date);
            if (d) speak(dayText(d));
          }
          return true;
        }
        if (ds.act === 'speaktr') {
          speak(tr8.out?.text || '');
          return true;
        }
        if (ds.act === 'trcam' || ds.act === 'trpick') {
          TCFiles.pick({accept: 'image/*', camera: ds.act === 'trcam'}).then(f => {
            if (f[0]) translate(f[0]);
          });
          return true;
        }
        if (ds.act === 'rainideas') {
          t.closest('.rainb')?.querySelector('.rainideas')?.removeAttribute('hidden');
          return true;
        }
        if (ds.act === 'rainai') {
          const d = A.T.days.find(x => x.date === ds.date),
            O = outdoor(d),
            wx = window.TCWeather?.get(d.date);
          const q = `${tr('Βρέχει')} (${wx?.pp}%) ${tr('τη μέρα')} ${A.dm(d.date)} ${tr('στο')} ${plain(d.title)}. ${tr('Άλλαξε τις υπαίθριες δραστηριότητες')} (${O.map(o => A.short(o.r.t) + ' ' + plain(o.r.what)).join('; ')}) ${tr('με κάτι σε εσωτερικό χώρο εκεί κοντά, φτηνό ή δωρεάν, και κράτα τα τρένα και τις υπόλοιπες ώρες ίδια.')}`;
          location.hash = '#ask';
          setTimeout(() => window.TCAsk?.send(q), 60);
          return true;
        }
        return false;
      },
      _test: {outdoor, rainBox, dayText, speak}
    };
  })()
);

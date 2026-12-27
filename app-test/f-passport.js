/* Trip Companion — play: the travel passport (#passport): a stamp for every country and city you have reached (planned ones
   wait, faded), a picture of the pages to share; rail achievements as square station-sign badges (first night train,
   5 countries in a week, 1,000 km by train, 300 kg CO₂ saved…), with a note when one unlocks (tc.ach.<id>);
   and a city bingo (#bingo): a 3×3 card per city filled with your journal photos (tc.bingo.<id>). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      bcity = null,
      pickFor = null;
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const done = d => d.date <= A.today();
    const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
    const ph = () => window.TCX.find(x => x._test?.countryOf)?._test;
    function countries() {
      const P = ph(),
        out = [];
      A.T.days.forEach(d =>
        plain(d.country)
          .split(/[→,/–]/)
          .map(x => x.trim())
          .filter(Boolean)
          .forEach(n => {
            const c = P?.C.find(x => x[0].test(n));
            const name = c ? tr(c[1]) : n;
            let e = out.find(x => x.name === name);
            if (!e) out.push((e = {name, date: d.date, reached: false}));
            if (done(d)) e.reached = true;
          })
      );
      return out;
    }
    function cities() {
      const out = [];
      A.T.days.forEach(d => {
        const s = d.stay != null ? A.T.stays[d.stay] : null,
          n = plain(s ? s.city || s.name : '');
        if (!n) return;
        let e = out.find(x => x.name === n);
        if (!e) out.push((e = {name: n, date: d.date, to: d.date, reached: false}));
        e.to = d.date;
        if (done(d)) e.reached = true;
      });
      return out;
    }
    // ---------- achievements
    function stats() {
      const S = window.TCX.find(x => x._test?.stats)?._test.stats() || {by: {}, total: 0, co2: 0, flyAll: 0};
      const L = (window.TCMap?.legs(A.T) || []).filter(l => !l.missing && done(A.T.days[l.di]));
      const trainKm = L.filter(l => l.r.mode === 'train').reduce((s, l) => s + l.dist, 0);
      const doneRatio = A.T.days.length ? A.T.days.filter(done).length / A.T.days.length : 0;
      const trains = A.T.days.filter(done).flatMap(d => d.rows.filter(r => r.mode === 'train'));
      const night = trains.some(r =>
        /night|νυχτερ|nightjet|couchette|κουκέτ|sleeper|intercity notte/i.test(plain(r.what) + plain(r.how))
      );
      const early = trains.some(r => {
        const m = A.mins(r.t);
        return m != null && m < 7 * 60;
      });
      const C = countries().filter(c => c.reached);
      // most countries in any 7 days
      let week = 0;
      A.T.days.forEach((d, i) => {
        const set = new Set();
        A.T.days
          .slice(i, i + 7)
          .filter(done)
          .forEach(x =>
            plain(x.country)
              .split(/[→,/–]/)
              .map(s => s.trim())
              .filter(Boolean)
              .forEach(n => set.add(n))
          );
        week = Math.max(week, set.size);
      });
      const borderDays = Math.max(0, C.length - 1) + A.T.days.filter(d => done(d) && /→/.test(plain(d.country))).length; // a new country reached, or a day that crosses one
      const jr = Object.keys(A.S.get('tc.jr.' + A.curId, {})).length;
      const photos = Object.values(A.S.get('tc.jr.' + A.curId, {})).reduce((s, e) => s + (e.photos?.length || 0), 0);
      const passDays = A.T.days.filter(d => d.pass && done(d)).length;
      return {
        trainKm,
        saved: Math.max(0, (S.flyAll - S.co2) * doneRatio),
        trains: trains.length,
        night,
        early,
        countries: C.length,
        week,
        borderDays,
        jr,
        photos,
        passDays,
        passTotal: A.T.pass?.days || 0,
        cities: cities().filter(c => c.reached).length
      };
    }
    const ACH = () => [
      ['first', tr('Πρώτο τρένο'), x => [Math.min(1, x.trains), 1]],
      ['night', tr('Πρώτο νυχτερινό'), x => [x.night ? 1 : 0, 1]],
      ['early', tr('Πρωινός ταξιδιώτης'), x => [x.early ? 1 : 0, 1], tr('Τρένο πριν τις 7:00')],
      ['border', tr('Πέρασα σύνορα'), x => [Math.min(1, x.borderDays), 1]],
      ['c3', tr('3 χώρες'), x => [Math.min(3, x.countries), 3]],
      ['week5', tr('5 χώρες σε μια εβδομάδα'), x => [Math.min(5, x.week), 5]],
      ['km1000', tr('1.000 km με τρένο'), x => [Math.min(1000, Math.round(x.trainKm)), 1000]],
      ['km3000', tr('3.000 km με τρένο'), x => [Math.min(3000, Math.round(x.trainKm)), 3000]],
      ['co2', tr('Γλίτωσα 300 kg CO₂'), x => [Math.min(300, Math.round(x.saved)), 300]],
      ['cities5', tr('5 πόλεις'), x => [Math.min(5, x.cities), 5]],
      ['writer', tr('Ημερολόγιο 7 μέρες'), x => [Math.min(7, x.jr), 7]],
      ['photo50', tr('50 φωτογραφίες'), x => [Math.min(50, x.photos), 50]],
      [
        'pass',
        tr('Όλες οι μέρες του πάσου'),
        x => (x.passTotal ? [Math.min(x.passTotal, x.passDays), x.passTotal] : [0, 1])
      ]
    ];
    function achievements() {
      const x = stats();
      return ACH().map(([id, name, f, note]) => {
        const [v, max] = f(x);
        return {id, name, note, v, max, ok: v >= max};
      });
    }
    function checkNew() {
      if (!A.T) return;
      const seen = A.S.get('tc.ach.' + A.curId, []),
        now = achievements()
          .filter(a => a.ok)
          .map(a => a.id),
        fresh = now.filter(i => !seen.includes(i));
      if (fresh.length) {
        A.S.set('tc.ach.' + A.curId, [...new Set([...seen, ...now])]);
        if (seen.length || fresh.length < 3) {
          const a = achievements().find(z => z.id === fresh[0]);
          A.toast(`${tr('Νέο επίτευγμα')}: ${a.name}`);
        }
      }
    }
    // ---------- passport view
    const longest = n =>
      Math.max(
        4,
        ...A.capsText(n)
          .split(/[\s-]+/)
          .map(w => w.length)
      );
    const stamp = (s, kind) => {
      const r = (hash(s.name) % 13) - 6;
      return `<div class="pstamp ${s.reached ? '' : 'wait'} ${kind}" style="--r:${r}deg;--n:${longest(s.name)}"><small>${A.esc(A.dm(s.date))}</small><b>${A.esc(A.capsText(s.name).toUpperCase())}</b></div>`;
    };
    function render() {
      const el = A.$('#ppbody');
      if (!el || !A.T) return;
      checkNew();
      const C = countries(),
        Ci = cities(),
        Ac = achievements();
      el.innerHTML = `<div class="ppbook"><div class="pphead"><small>${tr('Διαβατήριο ταξιδιού')}</small><b>${A.esc(A.T.title)}</b><span>${C.filter(c => c.reached).length}/${C.length} ${trn(C.length, tr('χώρα'), tr('χώρες'))} · ${Ci.filter(c => c.reached).length}/${Ci.length} ${trn(Ci.length, tr('πόλη'), tr('πόλεις'))}</span></div>
        <h3>${tr('Χώρες')}</h3><div class="ppgrid">${C.map(c => stamp(c, 'big')).join('')}</div>
        <h3>${tr('Πόλεις')}</h3><div class="ppgrid ${Ci.some(c => longest(c.name) > 10) ? '' : 'small'}">${Ci.map(c => stamp(c, '')).join('')}</div></div>
      <div class="pad"><div class="btns"><button class="btn pri" type="button" data-act="ppshare">${tr('Κοινοποίηση εικόνας')}</button><a class="btn" href="#bingo">${tr('Bingo της πόλης')}</a></div></div>
      <div class="sec"><h3>${tr('Επιτεύγματα')} · ${Ac.filter(a => a.ok).length}/${Ac.length}</h3><div class="achs">${Ac.map((a, i) => `<div class="ach ${a.ok ? 'ok' : ''}" style="--i:${i}"><b>${A.esc(a.name)}</b>${a.ok ? `<small>${tr('Ξεκλείδωσε')}</small>` : `<small>${a.v.toLocaleString(I18N.loc)} / ${a.max.toLocaleString(I18N.loc)}</small><i style="--p:${((a.v / a.max) * 100).toFixed(0)}%"></i>`}</div>`).join('')}</div>
        <p class="muted">${tr('Μετράνε οι μέρες που πέρασαν. Τα χιλιόμετρα έρχονται από τις διαδρομές του χάρτη.')}</p></div>`;
    }
    // a picture of the passport pages
    async function image() {
      await document.fonts?.load?.('800 40px Archivo');
      const C = countries().filter(c => c.reached),
        Ci = cities().filter(c => c.reached),
        W = 1080,
        H = 1350,
        c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = '#f4f1ea';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#e4002b';
      g.fillRect(0, 0, W, 14);
      g.fillStyle = '#111';
      g.font = '700 24px Archivo, sans-serif';
      g.letterSpacing = '4px';
      g.fillText(A.capsText(tr('Διαβατήριο ταξιδιού')).toUpperCase(), 64, 86);
      g.letterSpacing = '0px';
      g.font = '800 64px Archivo, sans-serif';
      g.fillText(plain(A.T.title).slice(0, 26), 64, 160);
      const all = [...C.map(x => ({...x, big: 1})), ...Ci];
      const cols = 3,
        cw = (W - 128) / cols,
        ch = 210;
      all.slice(0, 15).forEach((s, i) => {
        const x = 64 + (i % cols) * cw + cw / 2,
          y = 250 + Math.floor(i / cols) * ch + ch / 2,
          r = (((hash(s.name) % 13) - 6) * Math.PI) / 180;
        g.save();
        g.translate(x, y);
        g.rotate(r);
        g.strokeStyle = s.big ? '#111' : '#444';
        g.lineWidth = s.big ? 6 : 4;
        const w = cw - 40,
          h = ch - 60;
        g.strokeRect(-w / 2, -h / 2, w, h);
        g.lineWidth = 2;
        g.strokeRect(-w / 2 + 9, -h / 2 + 9, w - 18, h - 18);
        g.fillStyle = '#111';
        g.textAlign = 'center';
        g.font = '700 22px Archivo, sans-serif';
        g.fillText(A.dm(s.date), 0, -h / 2 + 46);
        let f = s.big ? 40 : 32;
        const t = A.capsText(s.name).toUpperCase();
        do {
          g.font = `800 ${f}px Archivo, sans-serif`;
          f -= 2;
        } while (g.measureText(t).width > w - 40 && f > 14);
        g.fillText(t, 0, 18);
        g.restore();
      });
      g.fillStyle = '#111';
      g.font = '600 26px Archivo, sans-serif';
      g.textAlign = 'left';
      g.fillText(
        `${C.length} ${trn(C.length, tr('χώρα'), tr('χώρες'))} · ${Ci.length} ${trn(Ci.length, tr('πόλη'), tr('πόλεις'))} · ${achievements().filter(a => a.ok).length} ${trn(achievements().filter(a => a.ok).length, tr('επίτευγμα'), tr('επιτεύγματα'))}`,
        64,
        H - 60
      );
      g.textAlign = 'right';
      g.fillStyle = '#6b6b6b';
      g.fillText('TRIP COMPANION', W - 64, H - 60);
      return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    }
    // ---------- city bingo
    const ITEMS = () => [
      tr('Τοπικό φαγητό'),
      tr('Θέα από ψηλά'),
      tr('Δωρεάν μουσείο'),
      tr('Αγορά'),
      tr('Τέχνη του δρόμου'),
      tr('Ηλιοβασίλεμα'),
      tr('Πάρκο'),
      tr('Ο σταθμός'),
      tr('Κάτι που δεν ξέρω τι είναι')
    ];
    const B = () => A.S.get('tc.bingo.' + A.curId, {});
    function lines(cells) {
      const L = [
        [0, 1, 2],
        [3, 4, 5],
        [6, 7, 8],
        [0, 3, 6],
        [1, 4, 7],
        [2, 5, 8],
        [0, 4, 8],
        [2, 4, 6]
      ];
      return L.filter(l => l.every(i => cells[i]));
    }
    async function thumbs(el) {
      for (const im of el.querySelectorAll('img[data-fid]')) {
        const u = await TCFiles.url(im.dataset.fid);
        if (u) im.src = u;
      }
    }
    function renderBingo() {
      const el = A.$('#bgbody');
      if (!el || !A.T) return;
      const Ci = cities();
      if (!Ci.length) {
        el.innerHTML = `<div class="pad"><p class="muted">${tr('Βάλε καταλύματα με πόλη στο ταξίδι για να βγουν κάρτες.')}</p></div>`;
        return;
      }
      if (!bcity || !Ci.some(c => c.name === bcity)) {
        const t = Ci.find(c => c.date <= A.today() && c.to >= A.today());
        bcity = (t || Ci[0]).name;
      }
      const cells = B()[bcity] || {},
        L = lines(cells),
        won = new Set(L.flat()),
        I = ITEMS();
      const jr = A.S.get('tc.jr.' + A.curId, {}),
        city = Ci.find(c => c.name === bcity);
      const photos = A.T.days
        .filter(d => d.date >= city.date && d.date <= city.to)
        .flatMap(d => jr[d.date]?.photos || []);
      el.innerHTML = `<div class="pad"><label class="fl"><span>${tr('Πόλη')}</span><select id="bgcity">${Ci.map(c => `<option ${c.name === bcity ? 'selected' : ''}>${A.esc(c.name)}</option>`).join('')}</select></label></div>
      <div class="bingo ${L.length ? 'won' : ''}">${I.map((t, i) => `<button type="button" data-bg="${i}" class="${cells[i] ? 'on' : ''}${won.has(i) ? ' line' : ''}">${cells[i] ? `<img data-fid="${A.esc(cells[i])}" alt="">` : ''}<span>${A.esc(t)}</span></button>`).join('')}</div>
      <div class="pad">${L.length ? `<p class="bgwin">${L.length === 8 ? tr('Γέμισες την κάρτα!') : `Bingo! ${L.length} ${L.length === 1 ? tr('γραμμή') : tr('γραμμές')}`}</p>` : ''}<p class="muted">${tr('Πάτα ένα κουτί και διάλεξε φωτογραφία από το ημερολόγιο της πόλης, ή βγάλε καινούργια.')}</p></div>
      ${pickFor != null ? `<div class="sec"><h3>${A.esc(I[pickFor])}</h3><div class="bgpick">${photos.map(f => `<button type="button" data-bgset="${A.esc(f)}"><img data-fid="${A.esc(f)}" alt=""></button>`).join('')}<button type="button" class="jradd" data-act="bgcam">${tr('+ Κάμερα')}</button>${cells[pickFor] ? `<button type="button" class="jradd" data-act="bgclear">${tr('Άδειασε')}</button>` : ''}</div></div>` : ''}`;
      thumbs(el);
    }
    function setCell(fid) {
      const all = B(),
        c = all[bcity] || {};
      const before = lines(c).length;
      if (fid) c[pickFor] = fid;
      else delete c[pickFor];
      all[bcity] = c;
      A.S.set('tc.bingo.' + A.curId, all);
      const after = lines(c).length;
      pickFor = null;
      renderBingo();
      if (after > before) A.toast('Bingo!');
    }
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          if (e.target.id === 'bgcity') {
            bcity = e.target.value;
            pickFor = null;
            renderBingo();
          }
        });
      },
      views: {
        passport() {
          render();
        },
        bingo() {
          renderBingo();
        }
      },
      all() {
        setTimeout(checkNew, 500);
      },
      click(t, ds) {
        if (ds.act === 'ppshare') {
          t.disabled = true;
          image()
            .then(b => TCFiles.share(b, A.fileName(plain(A.T.title) + '-passport', 'jpg')))
            .catch(e => A.toast(e.message || String(e)))
            .finally(() => {
              t.disabled = false;
            });
          return true;
        }
        if (ds.bg != null) {
          pickFor = pickFor === +ds.bg ? null : +ds.bg;
          renderBingo();
          return true;
        }
        if (ds.bgset) {
          setCell(ds.bgset);
          return true;
        }
        if (ds.act === 'bgclear') {
          setCell(null);
          return true;
        }
        if (ds.act === 'bgcam') {
          TCFiles.pick({accept: 'image/*', camera: true}).then(async f => {
            if (!f[0]) return;
            const b = await TCFiles.shrink(f[0], 1600, 0.82).catch(e => TCFiles.sorry([[f[0], e]]));
            const fid = b && (await TCFiles.put(b, 'bingo.jpg').catch(() => null));
            if (!fid) return;
            const city = cities().find(c => c.name === bcity),
              date = A.today() >= city.date && A.today() <= city.to ? A.today() : city.date;
            const jr = A.S.get('tc.jr.' + A.curId, {}),
              e = jr[date] || {text: '', photos: []};
            e.photos = [...(e.photos || []), fid];
            jr[date] = {...e, ts: TCClock.real()};
            if (!A.S.set('tc.jr.' + A.curId, jr)) return TCFiles.del(fid);
            setCell(fid);
          });
          return true;
        }
        return false;
      },
      removed(id) {
        ['ach', 'bingo'].forEach(k => A.S.del(`tc.${k}.${id}`));
      },
      _test: {countries, cities, achievements, stats, lines, image}
    };
  })()
);

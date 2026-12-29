/* Dromolo — travel journal: a note and photos for each day (tc.jr.<trip id> = {date: {text, photos: [file ids], ts}}),
   and a summary picture of the whole trip (1080×1350, railway-timetable style) to share at the end. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      jday = null,
      saveT = 0;
    const all = () => A.S.get('tc.jr.' + A.curId, {});
    const put = (date, e) => {
      const J = all();
      if (!e.text && !(e.photos || []).length) delete J[date];
      else J[date] = {...e, ts: TCClock.real()};
      return A.S.set('tc.jr.' + A.curId, J);
    };
    const entry = date => all()[date] || {text: '', photos: []};
    // the days of the trip, and those that are not in it any more but have something written (the dates of the trip changed)
    const pages = () => {
      const D = A.T.days.map((d, i) => ({date: d.date, title: d.title || d.route, n: i + 1}));
      Object.keys(all()).forEach(date => /^\d{4}-\d\d-\d\d$/.test(date) && !D.some(x => x.date === date) && D.push({date, title: '', n: 0}));
      return D.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.n - b.n));
    };
    const pageName = p => (p.n ? `${tr('Μέρα')} ${p.n}` : tr('Εκτός ταξιδιού'));
    const plain = s => A.plain(s);
    async function thumbs(el) {
      for (const im of el.querySelectorAll('img[data-fid]')) {
        const u = await TCFiles.url(im.dataset.fid);
        if (u) im.src = u;
        else im.closest('button')?.remove();
      }
    }
    function renderView() {
      const el = A.$('#jrbody');
      if (!el || !A.T) return;
      if (A.$('#jrtext')) flushText(); // keep what is being typed when the view is drawn again
      if (jday == null) {
        const P = pages(),
          i = P.findIndex(d => d.date === A.today());
        jday = i >= 0 ? i : Math.max(0, P.findIndex(d => d.date === A.T.days[Math.max(0, A.curDay())]?.date));
      }
      const P = pages();
      jday = Math.min(Math.max(0, jday), P.length - 1);
      const d = P[jday],
        e = entry(d.date),
        J = all(),
        count = Object.keys(J).length;
      el.innerHTML = `<div class="mnav"><button type="button" data-jd="-1" aria-label="${tr('Προηγούμενη μέρα')}" ${jday ? '' : 'disabled'}>‹</button><div id="jrday"><small>${pageName(d)} · ${A.wd(d.date)} ${A.dm(d.date)}</small><b>${A.esc(plain(d.title) || '—')}</b></div><button type="button" data-jd="1" aria-label="${tr('Επόμενη μέρα')}" ${jday < P.length - 1 ? '' : 'disabled'}>›</button></div>
      <div class="pad"><textarea id="jrtext" data-date="${d.date}" rows="5" maxlength="4000" placeholder="${tr('Τι έγινε σήμερα; Τι είδες, τι έφαγες, ποιον γνώρισες…')}">${A.esc(e.text || '')}</textarea></div>
      ${others(d.date)}
      <div class="jrph">${(e.photos || []).map(f => `<button type="button" data-jrph="${A.esc(f)}"><img data-fid="${A.esc(f)}" alt=""></button>`).join('')}<button type="button" class="jradd" data-act="jrcam" aria-label="${tr('Φωτογράφισε')}">${tr('+ Κάμερα')}</button><button type="button" class="jradd" data-act="jrpick">${tr('+ Από τη συλλογή')}</button></div>
      <div class="sec"><h3>${tr('Όλο το ταξίδι')}</h3><ul class="jrlist">${P
        .map((x, i) => {
          const y = J[x.date];
          return `<li class="${i === jday ? 'on' : ''}"><button type="button" data-jgo="${i}"><span class="t">${A.dm(x.date)}</span><span>${A.esc(y?.text ? y.text.slice(0, 70) : (plain(x.title) || (x.n ? '' : pageName(x))).slice(0, 40))}</span><i>${y ? (y.photos?.length ? `${y.photos.length} ${trn(y.photos.length, tr('φωτογρ.'), tr('φωτ.'))}` : '✓') : ''}</i></button></li>`;
        })
        .join('')}</ul></div>
      <div class="btns pad"><a class="btn pri" href="#card">${tr('Κάρτα ταξιδιού')}</a><a class="btn" href="#timeline">${tr('Από φωτογραφίες')}</a><button class="btn" type="button" data-act="jrtxt" ${count ? '' : 'disabled'}>${tr('Κοινοποίηση κειμένου')}</button></div>`;
      A.fitAll?.();
      thumbs(el);
    }
    // notes the rest of the group wrote for this day (they come with the group's sync file)
    function others(date) {
      const X = A.S.get('tc.jrx.' + A.curId, {})[date] || {};
      const L = Object.entries(X).filter(([, t]) => t);
      return L.length
        ? `<div class="pad jrx">${L.map(([p, t]) => `<p><b>${A.esc(p)}</b> ${A.esc(t.length > 600 ? t.slice(0, 600) + '…' : t)}</p>`).join('')}</div>`
        : '';
    }
    async function addPhotos(camera) {
      const files = await TCFiles.pick({accept: 'image/*', multiple: !camera, camera, many: true});
      if (!files.length) return;
      const d = pages()[jday],
        no = [];
      for (const f of files.slice(0, 12)) {
        const b = await TCFiles.shrink(f, 1600, 0.82).catch(x => no.push([f, x]) && null);
        const fid = b && (await TCFiles.put(b, f.name || 'photo.jpg').catch(() => ''));
        if (fid === '') break; // (no room: said by TCFiles)
        if (!fid) continue;
        // each photo is in the journal as soon as it is kept
        const e = entry(d.date);
        if (A.$('#jrtext')?.dataset.date === d.date) e.text = A.$('#jrtext').value;
        if (!put(d.date, {...e, photos: [...(e.photos || []), fid]})) {
          TCFiles.del(fid);
          break;
        }
      }
      TCFiles.sorry(no);
      renderView();
    }
    // ---------- summary picture
    const loadImg = u => A.loadImg(u);
    async function card() {
      const K = window.TCX.find(x => x._test?.FMT);
      if (K)
        return new Promise(async r =>
          (await K._test.render({style: 'ticket', fmt: 'post', photos: true})).toBlob(r, 'image/jpeg', 0.9)
        );
      await document.fonts?.load?.('800 40px Archivo');
      await document.fonts?.load?.('400 20px Archivo');
      const W = 1080,
        H = 1350,
        c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      const ink = '#111111',
        paper = '#ffffff',
        red = '#e4002b',
        mute = '#6b6b6b';
      g.fillStyle = paper;
      g.fillRect(0, 0, W, H);
      const T = A.T,
        J = all(),
        S = window.TCX.find(x => x._test?.stats)?._test.stats(),
        TT = window.TCTense,
        N = TT?.soFar() || S,
        two = (a, b) => (TT ? TT.pair(a, b) : b);
      // photos: up to 6 from the journal (prefer one per day)
      const ph = [];
      for (const d of pages()) {
        const e = J[d.date];
        if (e?.photos?.[0]) ph.push(e.photos[0]);
        if (ph.length >= 6) break;
      }
      if (ph.length < 6)
        for (const d of pages())
          for (const f of (J[d.date]?.photos || []).slice(1)) if (ph.length < 6 && !ph.includes(f)) ph.push(f);
      const M = 64;
      g.fillStyle = red;
      g.fillRect(0, 0, W, 14);
      g.fillStyle = ink;
      g.font = '800 30px Archivo, sans-serif';
      g.textBaseline = 'alphabetic';
      const up = s => (A.capsText ? A.capsText(s) : s).toUpperCase();
      g.fillStyle = mute;
      g.font = '600 26px Archivo, sans-serif';
      g.fillText(
        up(
          `${A.dm(T.days[0].date)} – ${A.dm(T.days[T.days.length - 1].date)} ${T.days[T.days.length - 1].date.slice(0, 4)}`
        ),
        M,
        92
      );
      g.fillStyle = ink;
      g.font = '800 68px Archivo, sans-serif';
      const words = TCFiles.words(g, plain(T.title), W - 2 * M);
      let line = '',
        y = 170;
      for (const w of words) {
        if (g.measureText(line + w).width > W - 2 * M && line) {
          g.fillText(line.trim(), M, y);
          y += 76;
          line = '';
        }
        line += w + ' ';
      }
      g.fillText(line.trim(), M, y);
      y += 36;
      // numbers row
      g.fillStyle = ink;
      g.fillRect(M, y, W - 2 * M, 3);
      y += 16;
      const nums = [
        [tr('Μέρες'), two(N?.days ?? T.days.length, T.days.length)],
        [tr('Χώρες'), two(N?.countries.length || 0, S?.countries.length || 0)],
        [tr('Πόλεις'), two(N?.cities.length || 0, S?.cities.length || 0)],
        ['km', two(Math.round(N?.total || 0).toLocaleString(I18N.loc), Math.round(S?.total || 0).toLocaleString(I18N.loc))]
      ];
      const cw = (W - 2 * M) / 4;
      nums.forEach(([l, v], i) => {
        const x = M + i * cw;
        if (i) {
          g.fillStyle = '#d6d6d6';
          g.fillRect(x, y, 1, 108);
        }
        g.fillStyle = mute;
        g.font = '600 22px Archivo, sans-serif';
        g.fillText(up(l), x + (i ? 18 : 0), y + 30);
        g.fillStyle = ink;
        for (let s = 62; g.font = `800 ${s}px Archivo, sans-serif`, s > 26 && g.measureText(String(v)).width > cw - 30; ) s -= 4;
        g.fillText(String(v), x + (i ? 18 : 0), y + 96);
      });
      y += 124;
      g.fillStyle = '#d6d6d6';
      g.fillRect(M, y, W - 2 * M, 1);
      y += 24;
      // photo grid
      const imgs = (await Promise.all(ph.map(async f => loadImg(await TCFiles.url(f))))).filter(Boolean);
      const gridH = imgs.length ? 520 : 0;
      if (imgs.length) {
        const cols = imgs.length <= 2 ? imgs.length : 3,
          rows = Math.ceil(imgs.length / cols),
          gap = 8;
        const w = (W - 2 * M - gap * (cols - 1)) / cols,
          h = (gridH - gap * (rows - 1)) / rows;
        imgs.forEach((im, i) => {
          const cx = M + (i % cols) * (w + gap),
            cy = y + Math.floor(i / cols) * (h + gap);
          const k = Math.max(w / im.width, h / im.height),
            sw = w / k,
            sh = h / k;
          g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, cx, cy, w, h);
        });
        y += gridH + 28;
      }
      // route: the places in order
      const stops = [];
      T.days.forEach(d => {
        const s = d.stay != null ? T.stays[d.stay] : null,
          n = s ? s.city || s.name : '';
        if (n && stops[stops.length - 1] !== n) stops.push(n);
      });
      g.fillStyle = mute;
      g.font = '600 22px Archivo, sans-serif';
      g.fillText(up(tr('Διαδρομή')), M, y);
      y += 12;
      g.fillStyle = ink;
      g.font = '600 32px Archivo, sans-serif';
      let rl = '',
        ry = y + 40;
      const maxY = H - 150;
      for (const [i, s0] of stops.entries()) {
        // (a name longer than the whole line)
        const s = g.measureText(s0).width > W - 2 * M ? TCFiles.words(g, s0.replace(/ /g, '\u00a0'), W - 2 * M - 40)[0] + '…' : s0;
        const piece = (i ? ' → ' : '') + s;
        if (g.measureText(rl + piece).width > W - 2 * M) {
          g.fillText(rl, M, ry);
          ry += 44;
          rl = s;
          if (ry > maxY) {
            rl = '…';
            break;
          }
        } else rl += piece;
      }
      if (ry <= maxY) g.fillText(rl, M, ry);
      // footer
      g.fillStyle = ink;
      g.fillRect(M, H - 104, W - 2 * M, 3);
      g.font = '600 24px Archivo, sans-serif';
      g.fillStyle = ink;
      if (N && N.flyAll - N.co2 > 1)
        g.fillText(`${TT?.line() || tr('CO₂ που γλίτωσα σε σχέση με το αεροπλάνο')}: ${Math.round(N.flyAll - N.co2)} kg`, M, H - 62);
      g.fillStyle = mute;
      g.textAlign = 'right';
      g.fillText('Dromolo', W - M, H - 62);
      g.textAlign = 'left';
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
      return blob;
    }
    function text() {
      const T = A.T,
        J = all();
      return [
        T.title,
        '',
        ...pages()
          .filter(d => J[d.date])
          .map(d => {
            return (
              `${pageName(d)} · ${A.wd(d.date)} ${A.dm(d.date)} · ${plain(d.title)}\n${J[d.date].text || ''}`.trim() +
              '\n'
            );
          })
      ].join('\n');
    }
    return {
      init(api) {
        A = api;
        document.addEventListener('input', e => {
          if (e.target.id !== 'jrtext') return;
          clearTimeout(saveT);
          saveT = setTimeout(flushText, 500, e.target);
        });
        // the phone may close the app as soon as it is not on the screen
        document.addEventListener('visibilitychange', () => document.hidden && saveT && flushText());
      },
      views: {
        journal() {
          renderView();
        }
      },
      todayMid(d, di) {
        const e = all()[d.date];
        if (d.date > A.today() && !e) return '';
        return `<div class="sec jrsec"><h3>${tr('Το ημερολόγιό μου')}</h3>${e?.text ? `<p class="jrtxt">${A.esc(e.text.length > 280 ? e.text.slice(0, 280) + '…' : e.text)}</p>` : ''}${
          e?.photos?.length
            ? `<div class="jrph small">${e.photos
                .slice(0, 4)
                .map(f => `<button type="button" data-jrph="${A.esc(f)}"><img data-fid="${A.esc(f)}" alt=""></button>`)
                .join('')}</div>`
            : ''
        }<div class="btns"><button class="btn small" type="button" data-jgo="${di}" data-jopen="1">${e ? tr('Συνέχισε') : tr('Γράψε για σήμερα')}</button></div></div>`;
      },
      todayAfter() {
        const s = A.$('#today .jrsec');
        if (s) thumbs(s);
      },
      route(v) {
        if (v !== 'journal') jday = null;
      },
      click(t, ds) {
        if (ds.jd) {
          flushText();
          jday += +ds.jd;
          renderView();
          return true;
        }
        if (ds.jgo != null) {
          flushText();
          // (from Today it is the day of the trip, here it is the page)
          const at = ds.jopen ? pages().findIndex(p => p.n === +ds.jgo + 1) : +ds.jgo;
          jday = at;
          if (ds.jopen) {
            location.hash = '#journal';
            setTimeout(() => {
              jday = at;
              renderView();
            }, 0);
          } else renderView();
          return true;
        }
        if (ds.act === 'jrcam') {
          addPhotos(true);
          return true;
        }
        if (ds.act === 'jrpick') {
          addPhotos(false);
          return true;
        }
        if (ds.jrph) {
          const id = ds.jrph,
            see = () => TCFiles.view(id, tr('Το ημερολόγιό μου'));
          if (A.view !== 'journal') see();
          else
            A.choose(tr('Φωτογραφία'), '', [
              ['see', tr('Άνοιγμα')],
              ['rm', tr('Αφαίρεση')]
            ]).then(v => {
              if (v === 'see') see();
              if (v !== 'rm') return;
              const d = pages()[jday],
                e = entry(d.date);
              e.photos = (e.photos || []).filter(f => f !== id);
              TCFiles.del(id);
              put(d.date, e);
              renderView();
            });
          return true;
        }
        if (ds.act === 'jrcard') {
          t.disabled = true;
          card()
            .then(b => TCFiles.share(b, `${A.T.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}.jpg`))
            .catch(e => A.toast(TCNet.why(e)))
            .finally(() => {
              t.disabled = false;
            });
          return true;
        }
        if (ds.act === 'jrtxt') {
          const s = text();
          TCFiles.shareText(s).then(y => y || A.copyText(s).then(ok => ok && A.toast(tr('Αντιγράφηκε'))));
          return true;
        }
        return false;
      },
      files: id => Object.values(A.S.get('tc.jr.' + id, {})).flatMap(e => e.photos || []),
      _test: {card, text}
    };
    function flushText(ta = A.$('#jrtext')) {
      if (!ta || !ta.dataset.date) return;
      clearTimeout(saveT);
      saveT = 0;
      const date = ta.dataset.date,
        x = entry(date);
      x.text = ta.value.trim() ? ta.value : '';
      put(date, x);
    }
  })()
);

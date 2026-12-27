/* Trip Companion — journal from photos: pick many photos from the gallery; each one goes to the right day by the date
   it was taken (EXIF), and gets its place from its GPS (nearest place of the trip). Then a timeline (#timeline) of the
   trip day by day, and the photos as points on the trip map. Offline; the photos stay on the phone. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      busy = false;
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const J = () => A.S.get('tc.jr.' + A.curId, {});
    const putJ = v => A.S.set('tc.jr.' + A.curId, v);

    // ---------- EXIF (JPEG): date taken + GPS, nothing else
    async function exif(file) {
      try {
        const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
        if (buf.getUint16(0) !== 0xffd8) return null;
        let o = 2;
        while (o + 4 < buf.byteLength) {
          const mk = buf.getUint16(o),
            len = buf.getUint16(o + 2);
          if (mk === 0xffe1 && buf.getUint32(o + 4) === 0x45786966) return tiff(buf, o + 10);
          if ((mk & 0xff00) !== 0xff00) break;
          o += 2 + len;
        }
      } catch (e) {}
      return null;
    }
    function tiff(v, t) {
      const le = v.getUint16(t) === 0x4949,
        u16 = o => v.getUint16(o, le),
        u32 = o => v.getUint32(o, le);
      const str = (o, n) => {
        let s = '';
        for (let i = 0; i < n; i++) {
          const c = v.getUint8(o + i);
          if (!c) break;
          s += String.fromCharCode(c);
        }
        return s;
      };
      const ifd = at => {
        const out = {};
        const n = u16(at);
        for (let i = 0; i < n; i++) {
          const e = at + 2 + i * 12,
            tag = u16(e),
            type = u16(e + 2),
            cnt = u32(e + 4),
            vo = e + 8;
          out[tag] = {type, cnt, vo, off: t + u32(vo)};
        }
        return out;
      };
      const rat = o => u32(o) / (u32(o + 4) || 1);
      const ifd0 = ifd(t + u32(t + 4)),
        r = {};
      if (ifd0[0x8769]) {
        const ex = ifd(t + u32(ifd0[0x8769].vo));
        const d = ex[0x9003] || ex[0x9004];
        if (d) r.date = str(d.off, 19);
      }
      if (!r.date && ifd0[0x0132]) r.date = str(ifd0[0x0132].off, 19);
      if (ifd0[0x8825]) {
        const g = ifd(t + u32(ifd0[0x8825].vo));
        if (g[2] && g[4]) {
          const dms = e => rat(e.off) + rat(e.off + 8) / 60 + rat(e.off + 16) / 3600;
          let lat = dms(g[2]),
            lon = dms(g[4]);
          if (g[1] && String.fromCharCode(v.getUint8(g[1].vo)) === 'S') lat = -lat;
          if (g[3] && String.fromCharCode(v.getUint8(g[3].vo)) === 'W') lon = -lon;
          if (isFinite(lat) && isFinite(lon) && (lat || lon)) {
            r.lat = Math.round(lat * 1e5) / 1e5;
            r.lon = Math.round(lon * 1e5) / 1e5;
          }
        }
      }
      return r;
    }
    function dist(a, b) {
      const R = 6371,
        r = Math.PI / 180,
        dl = (b.lat - a.lat) * r,
        dn = (b.lon - a.lon) * r;
      const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(h));
    }
    // every named point of the trip (stays, stations) to name where a photo was taken
    function places() {
      const P = [];
      A.T.stays.forEach(s => {
        if (s.lat != null) P.push({name: s.city || s.name, lat: s.lat, lon: s.lon});
      });
      A.T.days.forEach(d =>
        d.rows.forEach(r =>
          [r.from, r.to].forEach(p => {
            if (p && typeof p === 'object' && p.lat != null && p.name) P.push({name: p.name, lat: p.lat, lon: p.lon});
          })
        )
      );
      return P;
    }
    function placeOf(lat, lon, P = places()) {
      let b = null;
      P.forEach(p => {
        const k = dist({lat, lon}, p);
        if (k < 25 && (!b || k < b.k)) b = {name: p.name, k};
      });
      return b?.name || '';
    }
    async function importPhotos() {
      if (busy) return;
      const files = await TCFiles.pick({accept: 'image/*', multiple: true});
      if (!files.length) return;
      busy = true;
      const st = A.$('#ajst');
      const say = s => {
        if (st) st.textContent = s;
      };
      const first = A.T.days[0].date,
        lastD = A.T.days[A.T.days.length - 1].date,
        P = places(),
        no = [];
      let n = 0,
        out = 0,
        days = new Set();
      try {
        for (const [k, f] of files.entries()) {
          say(`${tr('Διαβάζω')} ${k + 1}/${files.length}…`);
          const x = (await exif(f)) || {};
          let date = x.date && /^\d{4}:\d{2}:\d{2}/.test(x.date) ? x.date.slice(0, 10).replace(/:/g, '-') : null,
            time = x.date ? x.date.slice(11, 16) : '';
          if (!date && f.lastModified) {
            const d = new Date(f.lastModified);
            date = A.ymd(d);
            time = A.pad(d.getHours()) + ':' + A.pad(d.getMinutes());
          }
          if (!date || date < first || date > lastD || !A.T.days.some(d => d.date === date)) {
            out++;
            continue;
          }
          const b = await TCFiles.shrink(f, 1600, 0.82).catch(e => no.push([f, e]) && null);
          if (!b) continue;
          const fid = await TCFiles.put(b, f.name || 'photo.jpg');
          const jr = J(); // (what is written in the journal meanwhile stays)
          const e = jr[date] || {text: '', photos: []};
          e.photos = e.photos || [];
          e.pm = e.pm || {};
          e.photos.push(fid);
          e.pm[fid] = {
            t: time,
            lat: x.lat ?? null,
            lon: x.lon ?? null,
            place: x.lat != null ? placeOf(x.lat, x.lon, P) : ''
          };
          e.ts = TCClock.real();
          // each day's photos in the order they were taken
          e.photos.sort((a, b) => (e.pm?.[a]?.t || '99').localeCompare(e.pm?.[b]?.t || '99'));
          jr[date] = e;
          if (!putJ(jr)) {
            TCFiles.del(fid);
            break;
          }
          n++;
          days.add(date);
        }
        say('');
        TCFiles.sorry(no);
        A.toast(
          `${trn(n, tr('Μπήκε'), tr('Μπήκαν'))} ${n} ${trn(n, tr('φωτογραφία σε'), tr('φωτογραφίες σε'))} ${days.size} ${days.size === 1 ? tr('μέρα') : tr('μέρες')}${out ? ` · ${out} ${tr('εκτός ημερομηνιών του ταξιδιού')}` : ''}`
        );
        if (n) location.hash = '#timeline';
        else A.renderAll();
      } catch (err) {
        say(err.message || String(err));
      } finally {
        busy = false;
      }
    }
    // ---------- timeline
    async function thumbs(el) {
      for (const im of el.querySelectorAll('img[data-fid]')) {
        const u = await TCFiles.url(im.dataset.fid);
        if (u) im.src = u;
        else im.closest('figure')?.remove();
      }
    }
    function render() {
      const el = A.$('#tlbody');
      if (!el || !A.T) return;
      const jr = J(),
        X = A.S.get('tc.jrx.' + A.curId, {}),
        days = A.T.days
          .map((d, i) => ({d, i, e: jr[d.date] || (X[d.date] ? {text: '', photos: []} : null)}))
          .filter(x => x.e && (x.e.text || x.e.photos?.length || X[x.d.date]));
      const total = days.reduce((s, x) => s + (x.e.photos?.length || 0), 0),
        geo = days.reduce((s, x) => s + Object.values(x.e.pm || {}).filter(p => p.lat != null).length, 0);
      el.innerHTML = `<div class="pad"><div class="btns" style="margin-top:0"><button class="btn pri" type="button" data-act="ajpick">${tr('Πρόσθεσε φωτογραφίες')}</button>${geo ? `<a class="btn" href="#map" data-act="ajmap">${tr('Στον χάρτη')} (${geo})</a>` : ''}</div><p class="muted" id="ajst">${total ? `${total} ${trn(total, tr('φωτογραφία'), tr('φωτογραφίες'))} · ${days.length} ${trn(days.length, tr('μέρα'), tr('μέρες'))}` : tr('Διάλεξε φωτογραφίες από τη συλλογή: μπαίνουν μόνες τους στη σωστή μέρα, με τον τόπο από το GPS τους.')}</p></div>
      <ol class="tline">${days
        .map(({d, i, e}) => {
          const pm = e.pm || {},
            pl = [
              ...new Set(
                Object.values(pm)
                  .map(p => p.place)
                  .filter(Boolean)
              )
            ];
          return `<li><div class="tlh"><span class="n">${i + 1}</span><div><small>${A.wd(d.date)} ${A.dm(d.date)}${pl.length ? ' · ' + A.esc(pl.join(', ')) : ''}</small><b>${A.ar(A.esc(plain(d.title || d.route)))}</b></div></div>
          ${e.text ? `<p>${A.esc(e.text.length > 300 ? e.text.slice(0, 300) + '…' : e.text)}</p>` : ''}
          ${Object.entries(A.S.get('tc.jrx.' + A.curId, {})[d.date] || {})
            .filter(([, t]) => t)
            .map(
              ([p, t]) => `<p class="tlx"><b>${A.esc(p)}</b> ${A.esc(t.length > 300 ? t.slice(0, 300) + '…' : t)}</p>`
            )
            .join('')}
          ${e.photos?.length ? `<div class="tlph">${e.photos.map(f => `<figure><button type="button" data-jrph="${A.esc(f)}"><img data-fid="${A.esc(f)}" alt=""></button>${pm[f]?.t || pm[f]?.place ? `<figcaption>${A.esc([pm[f].t, pm[f].place].filter(Boolean).join(' · '))}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}</li>`;
        })
        .join('')}</ol>`;
      thumbs(el);
    }
    // ---------- the photos on the trip map
    function mapPoints() {
      const jr = J(),
        F = [];
      A.T.days.forEach((d, i) => {
        const e = jr[d.date];
        Object.entries(e?.pm || {}).forEach(([fid, p]) => {
          if (p.lat != null && e.photos.includes(fid))
            F.push({
              type: 'Feature',
              properties: {fid, day: i + 1, t: p.t || ''},
              geometry: {type: 'Point', coordinates: [p.lon, p.lat]}
            });
        });
      });
      return {type: 'FeatureCollection', features: F};
    }
    function onMap(tries = 0) {
      const m = window.TCMap?.map;
      if (!m || !m.isStyleLoaded?.()) {
        if (tries < 40) setTimeout(() => onMap(tries + 1), 250);
        return;
      }
      const data = mapPoints();
      if (m.getSource('photos')) {
        m.getSource('photos').setData(data);
        return;
      }
      if (!data.features.length) return;
      const ink = document.documentElement.dataset.theme !== 'dark' ? '#111111' : '#ffffff',
        paper = document.documentElement.dataset.theme !== 'dark' ? '#ffffff' : '#111111';
      m.addSource('photos', {type: 'geojson', data});
      m.addLayer({
        id: 'photos',
        type: 'circle',
        source: 'photos',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 3, 12, 7],
          'circle-color': paper,
          'circle-stroke-color': ink,
          'circle-stroke-width': 2
        }
      });
      m.on('click', 'photos', e => {
        const f = e.features?.[0];
        if (f)
          TCFiles.view(
            f.properties.fid,
            `${tr('Μέρα')} ${f.properties.day}${f.properties.t ? ' · ' + f.properties.t : ''}`
          );
      });
    }
    return {
      init(api) {
        A = api;
      },
      views: {
        timeline() {
          render();
        }
      },
      route(v) {
        if (v === 'map') onMap();
      },
      click(t, ds) {
        if (ds.act === 'ajpick') {
          importPhotos();
          return true;
        }
        return false;
      },
      _test: {exif, tiff, placeOf, mapPoints}
    };
  })()
);

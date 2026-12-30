/* Dromolo — «I'm tired / hungry»: one tap shows what is near you — cheap food, supermarket, coffee, drinking water,
   toilets, a park or a viewpoint to sit — from OpenStreetMap (free Overpass API). The places around every stay of the trip
   can be kept on the phone (tc.near.<id>) so it works offline; with GPS it uses where you are. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const OVERPASS = [
      // github-only {
      'https://overpass-api.de/api/interpreter',
      // } github-only
      'https://overpass.kumi.systems/api/interpreter',
      'https://overpass.private.coffee/api/interpreter'
    ]; // free community servers; the first that answers wins
    const R = 1200;
    let A,
      need = 'food',
      pos = null,
      src = '',
      list = null,
      busy = false,
      err = '';
    const NEEDS = () => [
      ['food', tr('Πεινάω'), 'M5 3v8a2 2 0 002 2v8M9 3v8M7 3v4M16 3c-2 0-3 2.5-3 6h3v12'],
      ['shop', tr('Σούπερ μάρκετ'), 'M3 4h3l2 11h11l2-8H7M9 20h.01M18 20h.01'],
      ['coffee', tr('Καφές'), 'M4 8h12v6a5 5 0 01-5 5H9a5 5 0 01-5-5zM16 10h2a2 2 0 010 4h-2M8 3v2M12 3v2'],
      ['water', tr('Νερό'), 'M12 3l5 7a6 6 0 11-10 0z'],
      ['wc', tr('Τουαλέτα'), 'M7 4h.01M17 4h.01M5 8h4v6H8v6H6v-6H5zM15 8h4l1 7h-2v5h-2v-5h-2z'],
      ['rest', tr('Κάτσε με θέα'), 'M3 20l6-9 4 5 3-4 5 8zM16 6h.01']
    ];
    const MATCH = {
      food: t =>
        ['fast_food', 'food_court'].includes(t.amenity) ||
        t.shop === 'bakery' ||
        (t.amenity === 'restaurant' &&
          /kebab|pizza|burger|sandwich|noodle|falafel|regional|local/i.test(t.cuisine || '')),
      shop: t => ['supermarket', 'convenience'].includes(t.shop),
      coffee: t => t.amenity === 'cafe',
      water: t => t.amenity === 'drinking_water',
      wc: t => t.amenity === 'toilets',
      rest: t => t.tourism === 'viewpoint' || t.leisure === 'park'
    };
    // for a question to the assistant (f-spot.js): one kind of place only
    const ONE = {
      ...MATCH,
      food: t => MATCH.food(t) || t.amenity === 'restaurant',
      pharmacy: t => t.amenity === 'pharmacy',
      bench: t => t.amenity === 'bench',
      view: t => t.tourism === 'viewpoint'
    };
    const ASK = {
      food: 'nwr@[amenity~"^(restaurant|fast_food|food_court)$"];nwr@[shop=bakery]',
      shop: 'nwr@[shop~"^(supermarket|convenience)$"]',
      coffee: 'nwr@[amenity=cafe]',
      water: 'node@[amenity=drinking_water]',
      wc: 'nwr@[amenity=toilets]',
      pharmacy: 'nwr@[amenity=pharmacy]',
      bench: 'node@[amenity=bench]',
      view: 'nwr@[tourism=viewpoint]'
    };
    // a place is a place only with real numbers: they are written into the page and into the link to the map
    const real = L => (Array.isArray(L) ? L : []).filter(x => Number.isFinite(x?.lat) && Number.isFinite(x.lon) && x.tags);
    const store = () => A.S.get('tc.near.' + A.curId, {});
    const km = (a, b) => window.TCTimes.km(a, b);
    function bearing(a, b) {
      const r = Math.PI / 180,
        y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r),
        x =
          Math.cos(a.lat * r) * Math.sin(b.lat * r) -
          Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
      return (Math.atan2(y, x) / r + 360) % 360;
    }
    // servers that said «too busy» are left alone for ten minutes: the next stay does not wait for them again
    const down = {};
    async function overpass(lat, lon, rad = R, only = '') {
      const q = only || `[out:json][timeout:20];(node(around:${rad},${lat},${lon})[amenity~"^(fast_food|food_court|cafe|drinking_water|toilets|restaurant)$"];node(around:${rad},${lat},${lon})[shop~"^(bakery|supermarket|convenience)$"];nwr(around:${rad},${lat},${lon})[tourism=viewpoint];way(around:${rad},${lat},${lon})[leisure=park][name];);out center tags 400;`;
      let e = null;
      for (const u of window.TCCfg?.list('overpass') || OVERPASS) {
        if (down[u] > TCClock.real() - 6e5) continue;
        const ac = new AbortController(),
          to = setTimeout(() => ac.abort(), 12000);
        try {
          const r = await fetch(u, {
            method: 'POST',
            signal: ac.signal,
            body: 'data=' + encodeURIComponent(q),
            headers: {'Content-Type': 'application/x-www-form-urlencoded'}
          });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const j = await r.json();
          clearTimeout(to);
          return (j.elements || [])
            .map(x => ({
              lat: x.lat ?? x.center?.lat,
              lon: x.lon ?? x.center?.lon,
              n: x.tags?.name || '',
              tags: {
                amenity: x.tags?.amenity,
                shop: x.tags?.shop,
                tourism: x.tags?.tourism,
                leisure: x.tags?.leisure,
                cuisine: x.tags?.cuisine,
                fee: x.tags?.fee,
                access: x.tags?.access,
                opening_hours: x.tags?.opening_hours
              }
            }))
            .filter(x => real([x]).length);
        } catch (er) {
          clearTimeout(to);
          down[u] = TCClock.real();
          window.TCLog?.log('near', `${new URL(u).host}: ${er.name === 'AbortError' ? 'slow' : er.message || er}`);
          e = er.name === 'AbortError' ? new Error(tr('Ο server του OpenStreetMap αργεί· δοκίμασε ξανά.')) : er;
        }
      }
      throw e || new Error('Overpass');
    }
    // the same kinds of places, as the map's own tiles write them
    const FROM_MAP = {
      fast_food: {amenity: 'fast_food'},
      cafe: {amenity: 'cafe'},
      toilets: {amenity: 'toilets'},
      restaurant: {amenity: 'restaurant'},
      pharmacy: {amenity: 'pharmacy'},
      bench: {amenity: 'bench'},
      drinking_water: {amenity: 'drinking_water'},
      bakery: {shop: 'bakery'},
      supermarket: {shop: 'supermarket'},
      convenience: {shop: 'convenience'},
      viewpoint: {tourism: 'viewpoint'},
      park: {leisure: 'park'}
    };
    const fromMap = async (lat, lon) =>
      (await TCMap.places(lat, lon, R))
        .filter(p => FROM_MAP[p.sub] && (p.sub !== 'park' || p.n))
        .map(p => ({lat: p.lat, lon: p.lon, n: p.n, tags: FROM_MAP[p.sub]}));
    // ---------- one kind around a point: {items, map: from the tiles, kept: when they were kept}, the nearest first
    // First what is kept: the places around the stays (tc.near) and the earlier questions (tc.spot, the last 40). A kept answer is enough when
    // its three nearest are surely the nearest: they lie inside the circle that was asked.
    async function find(kind, lat, lon) {
      const id = A.curId,
        at = {lat, lon},
        net = navigator.onLine !== false,
        near = L =>
          real(L)
            .filter(x => ONE[kind](x.tags) && !/^(no|private)$/.test(x.tags.access || ''))
            .map(x => ({...x, d: km(at, x) * 1000}))
            .filter(x => x.d <= R)
            .sort((a, b) => a.d - b.d),
        old = ts => TCClock.real() - ts > 14 * 864e5;
      const K = A.S.get('tc.spot.' + id, []).filter(v => v && has(v) && Array.isArray(v.items)),
        N = Object.entries(store()).map(([i, v]) => ({...A.T.stays[+i], ...v, stay: 1}));
      const kept = [...K.filter(v => v.kind === kind), ...(['pharmacy', 'bench'].includes(kind) ? [] : N)]
        .filter(v => has(v) && km(at, v) * 1000 < R * 1.5)
        .map(v => ({v, L: near(v.items), room: R - km(at, v) * 1000}));
      const sure = kept.find(({v, L, room}) => !old(v.ts) && !v.map && (L.length > 2 ? L[2].d <= room : !v.stay && room > R - 60));
      if (sure) return {items: sure.L, kept: sure.v.ts};
      const some = () => {
        const L = near(kept.flatMap(k => k.v.items)).filter((x, i, a) => a.findIndex(y => y.d === x.d && y.n === x.n) === i);
        return L.length ? {items: L, kept: Math.min(...kept.map(k => k.v.ts))} : null;
      };
      let e;
      if (net)
        try {
          const around = `(around:${R},${lat.toFixed(5)},${lon.toFixed(5)})`,
            // (a big city has hundreds of restaurants: first those very near, then the rest)
            q = r => `(${ASK[kind].replace(/@/g, around.replace(':' + R, ':' + r))};);out center tags 150;`,
            items = near(await overpass(lat, lon, R, `[out:json][timeout:20];${q(400)}${q(R)}`)).filter((x, i, a) => a.findIndex(y => y.lat === x.lat && y.lon === x.lon && y.n === x.n) === i);
          if (A.curId === id)
            A.S.set('tc.spot.' + id, [{kind, lat, lon, ts: TCClock.real(), items: items.slice(0, 12).map(({d, ...x}) => x)}, ...K.filter(v => !(v.kind === kind && km(v, at) < 0.03))].slice(0, 40));
          return {items};
        } catch (x) {
          e = x;
        }
      const mine = some();
      if (mine) return mine;
      try {
        const items = near(await fromMap(lat, lon));
        // (the map's own tiles do not hold every kind: nothing there is not «there is none»)
        if (items.length) return {items, map: 1};
      } catch (x) {
        e ||= x;
      }
      throw e || new Error(tr('Ο server του OpenStreetMap αργεί· δοκίμασε ξανά.'));
    }
    const has = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);
    // {items, map}: from the place servers, which also know opening hours; when they are busy or there is no internet, from the
    // tiles of the map, most of which are already on the phone
    async function places(lat, lon) {
      let e;
      if (navigator.onLine)
        try {
          return {items: await overpass(lat, lon)};
        } catch (x) {
          e = x;
        }
      try {
        return {items: await fromMap(lat, lon), map: 1};
      } catch (x) {
        window.TCLog?.log('near', `map: ${x.message || x}`);
        throw e || x;
      }
    }
    // the stay of today (or the nearest saved one to the GPS)
    function anchor() {
      if (pos) return {lat: pos.lat, lon: pos.lon, label: tr('εκεί που είσαι')};
      const d = A.T.days.find(x => x.date === A.today()) || A.T.days[A.curDay()];
      const s = d && d.stay != null ? A.T.stays[d.stay] : A.T.stays.find(x => x.lat != null);
      return s && s.lat != null ? {lat: s.lat, lon: s.lon, label: s.name, stay: A.T.stays.indexOf(s)} : null;
    }
    async function load() {
      const a = anchor();
      if (!a) {
        err = tr('Δεν ξέρω πού είσαι: άνοιξε το GPS ή βάλε συντεταγμένες στο κατάλυμα.');
        render();
        return;
      }
      busy = true;
      err = '';
      render();
      const S = store();
      try {
        if (navigator.onLine) {
          const got = await TCNet.run(tr('Μέρη κοντά σου'), () => places(a.lat, a.lon), {retry: load});
          list = got.items;
          src = a.label;
          if (a.stay != null && !(got.map && S[a.stay] && !S[a.stay].map)) {
            S[a.stay] = {ts: TCClock.real(), ...got};
            A.S.set('tc.near.' + A.curId, S);
          }
        } else {
          // offline: the saved places of the nearest stay
          let best = null;
          Object.entries(S).forEach(([i, v]) => {
            const s = A.T.stays[+i];
            if (!s || s.lat == null) return;
            const k = km(a, s);
            if (!best || k < best.k) best = {k, v, s};
          });
          if (best?.k <= 5) {
            list = real(best.v.items);
            src = best.s.name + ' · ' + tr('αποθηκευμένα');
          } else {
            try {
              list = (await places(a.lat, a.lon)).items;
              src = a.label + ' · ' + tr('αποθηκευμένα');
            } catch (e) {
              throw new Error(tr('Χωρίς internet: κατέβασε πρώτα τα μέρη γύρω από τα καταλύματα.'));
            }
          }
        }
      } catch (e) {
        err = TCNet.why(e);
        list = null;
      } finally {
        busy = false;
        render();
      }
    }
    async function saveAll(step) {
      busy = true;
      err = '';
      render();
      const S = store(),
        id = A.curId,
        L = [...A.T.stays.entries()].filter(([, s]) => s.lat != null);
      // (what came from the map is asked again after a day: the place servers also know opening hours)
      const todo = L.filter(([i]) => !S[i] || TCClock.real() - S[i].ts > (S[i].map ? 1 : 14) * 864e5);
      let ok = L.length - todo.length;
      const work = async p => {
        let fail = 0;
        for (const [k, [i, s]] of todo.entries()) {
          (step || p)((L.length - todo.length + k) / Math.max(1, L.length), s.name || s.city);
          try {
            const got = await places(s.lat, s.lon);
            S[i] = {ts: TCClock.real(), ...(got.map && S[i] && !S[i].map ? S[i] : got)};
            if (A.curId !== id) return;
            ok++;
            A.S.set('tc.near.' + id, S);
          } catch (e) {
            fail++;
          }
          if (k < todo.length - 1) await new Promise(r => setTimeout(r, 1200));
        }
        if (fail) throw new Error(trn(fail, tr('{n} από {x} δεν κατέβηκε'), tr('{n} από {x} δεν κατέβηκαν'), {x: L.length}));
      };
      try {
        await (step ? work() : TCNet.run(tr('Μέρη γύρω από τα καταλύματα'), work, {retry: () => saveAll()}));
        if (!step) A.toast(`${tr('Αποθηκεύτηκαν μέρη γύρω από')} ${ok} ${trn(ok, tr('κατάλυμα'), tr('καταλύματα'))}`);
      } catch (e) {
        if (step) throw e;
      } finally {
        busy = false;
        err = '';
        render();
      }
    }
    const label = t =>
      t.tourism === 'viewpoint'
        ? tr('θέα')
        : t.leisure === 'park'
          ? tr('πάρκο')
          : t.shop === 'bakery'
            ? tr('φούρνος')
            : t.shop === 'supermarket'
              ? tr('σούπερ μάρκετ')
              : t.shop === 'convenience'
                ? tr('μίνι μάρκετ')
                : t.amenity === 'fast_food'
                  ? tr('φαστ φουντ')
                  : t.amenity === 'cafe'
                    ? tr('καφέ')
                    : t.amenity === 'toilets'
                      ? t.fee === 'no'
                        ? tr('δωρεάν')
                        : tr('τουαλέτα')
                      : t.amenity === 'drinking_water'
                        ? tr('βρύση')
                        : t.cuisine || '';
    function render() {
      const el = A.$('#nearbody');
      if (!el || !A.T) return;
      const a = anchor(),
        saved = Object.keys(store()).length;
      const items =
        list && a
          ? list
              .filter(x => MATCH[need](x.tags))
              .map(x => ({...x, d: km(a, x), b: bearing(a, x)}))
              .sort((p, q) => p.d - q.d)
              .slice(0, 25)
          : [];
      el.innerHTML = `<div class="needs">${NEEDS()
        .map(
          ([k, l, p]) =>
            `<button type="button" data-need="${k}" aria-pressed="${k === need}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}" pathLength="1"/></svg><span>${l}</span></button>`
        )
        .join('')}</div>
      <div class="pad">${busy && !list ? TCNet.wait(tr('Ψάχνω τι υπάρχει κοντά…')) : ''}<p class="muted">${busy ? '' : err ? A.esc(err) : list ? `${tr('Γύρω από')}: ${A.esc(src)}` : ''}</p>
        <div class="btns" style="margin-top:4px"><button class="btn small" type="button" data-act="neargps">${pos ? tr('Θέση: GPS') : tr('Χρησιμοποίησε το GPS')}</button><button class="btn small" type="button" data-act="nearall" data-net ${busy ? 'disabled' : ''}>${tr('Κράτα τα για χωρίς internet')}${saved ? ` (${saved})` : ''}</button></div></div>
      ${list ? (items.length ? `<ul class="nearl">${items.map((x, i) => `<li style="--i:${i}"><a href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lon}&travelmode=walking" target="_blank" rel="noopener"><svg class="arr" style="transform:rotate(${Math.round(x.b)}deg)" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M6 10l6-6 6 6"/></svg><span><b>${A.esc(x.n || label(x.tags) || '—')}</b><small>${A.esc(label(x.tags))}${x.tags.opening_hours ? ' · ' + A.esc(x.tags.opening_hours.slice(0, 40)) : ''}</small></span><span class="t">${x.d < 1 ? Math.round(x.d * 1000) + ' m' : x.d.toLocaleString(I18N.loc, {maximumFractionDigits: 1}) + ' km'}<small>~${Math.max(1, Math.round((x.d * 1.25) / 0.075))}′</small></span></a></li>`).join('')}</ul>` : `<div class="pad"><p>${tr('Δεν βρέθηκε κάτι κοντά.')}</p></div>`) : ''}
      <p class="muted pad">© OpenStreetMap · Overpass</p>`;
    }
    // ---------- on the trip map: saved places near the stays and the sights along the lines, switched on and off
    function poiData() {
      const F = [],
        N = store(),
        W = A.S.get('tc.win.' + A.curId, {});
      Object.values(N).forEach(v =>
        real(v.items).forEach(x => {
          const k = Object.keys(MATCH).find(m => MATCH[m](x.tags));
          if (k)
            F.push({
              type: 'Feature',
              properties: {n: x.n || label(x.tags), k},
              geometry: {type: 'Point', coordinates: [x.lon, x.lat]}
            });
        })
      );
      Object.values(W).forEach(v =>
        (v.list || []).forEach(x => {
          if (x.lat != null)
            F.push({
              type: 'Feature',
              properties: {n: x.t, k: 'sight'},
              geometry: {type: 'Point', coordinates: [x.lon, x.lat]}
            });
        })
      );
      return {type: 'FeatureCollection', features: F};
    }
    function poiLayer(tries = 0) {
      const m = window.TCMap?.map;
      // (the lines are added when the map is ready; «style loaded» is also false while a tile is on its way)
      if (!m || !m.getSource?.('legs')) {
        if (tries < 40) setTimeout(() => poiLayer(tries + 1), 250);
        return;
      }
      const on = A.S.get('tc.pois', true),
        data = poiData(),
        ink = document.documentElement.dataset.theme !== 'dark' ? '#111111' : '#f0f0f0';
      if (!m.getSource('pois')) {
        m.addSource('pois', {type: 'geojson', data});
        m.addLayer({
          id: 'pois',
          type: 'circle',
          source: 'pois',
          minzoom: 9,
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 2, 15, 5],
            'circle-color': ['match', ['get', 'k'], 'sight', ink, 'transparent'],
            'circle-stroke-color': ink,
            'circle-stroke-width': 1.2,
            'circle-opacity': 0.9
          }
        });
        m.addLayer({
          id: 'pois-sight',
          type: 'circle',
          source: 'pois',
          minzoom: 6,
          maxzoom: 9,
          filter: ['==', ['get', 'k'], 'sight'],
          paint: {'circle-radius': 2.5, 'circle-color': ink}
        });
        m.on('click', 'pois', e => {
          const f = e.features?.[0];
          if (f && window.maplibregl)
            new maplibregl.Popup({closeButton: false})
              .setLngLat(f.geometry.coordinates)
              .setText(f.properties.n)
              .addTo(m);
        });
      } else m.getSource('pois').setData(data);
      showDots(m, on);
      const b = A.$('#mappoi');
      if (b) b.hidden = !data.features.length;
    }
    // the button on the map says in words what it does
    function showDots(m, on) {
      ['pois', 'pois-sight'].forEach(
        l => m.getLayer(l) && m.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none')
      );
      const b = A.$('#mappoi');
      if (!b) return;
      b.textContent = on ? tr('Κρύψε τις κουκίδες') : tr('Δείξε τις κουκίδες');
      b.setAttribute('aria-pressed', String(!on));
    }
    window.TCNear = {find, saveAll: step => saveAll(step), dots: () => poiLayer()};
    let asked = false;
    // (asked by itself and refused: the places around the stay are on the screen, there is nothing to say)
    function here(quiet) {
      navigator.geolocation?.getCurrentPosition(
        p => {
          pos = {lat: p.coords.latitude, lon: p.coords.longitude};
          if (A.view === 'near') load();
        },
        () => !quiet && A.view === 'near' && A.toast(tr('Δεν βρέθηκε θέση.')),
        {enableHighAccuracy: true, timeout: 30000}
      );
    }
    return {
      init(api) {
        A = api;
      },
      views: {
        near() {
          render();
          if (!list && !busy) load();
          // on the trip «near me» is around the phone: its question comes now, once
          if (!pos && !asked && !TCClock.on && A.T?.days.some(d => d.date === A.today())) {
            asked = true;
            here(true);
          }
        }
      },
      route(v) {
        if (v !== 'near') pos = null;
        if (v === 'map') poiLayer();
      },
      click(t, ds) {
        if (ds.need) {
          need = ds.need;
          render();
          if (!list && !busy) load();
          return true;
        }
        if (ds.act === 'neargps') {
          here();
          return true;
        }
        if (ds.act === 'mappoi') {
          const v = !A.S.get('tc.pois', true);
          A.S.set('tc.pois', v);
          if (TCMap.map) showDots(TCMap.map, v);
          return true;
        }
        if (ds.act === 'nearall') {
          saveAll();
          return true;
        }
        return false;
      },
      _test: {
        MATCH,
        km,
        bearing,
        set: (l, p) => {
          list = l;
          pos = p;
        }
      }
    };
  })()
);

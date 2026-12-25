'use strict';
// Trip map: legs (rows with mode + from/to) drawn over OpenFreeMap tiles with MapLibre.
// Route lines are computed ONCE with free public routers and stored in the trip (row.geom, encoded polyline),
// so the lines also show later without asking anyone again. window.TCMap = {legs, compute, show, poly}
window.TCMap = (() => {
  // ---------- encoded polyline (precision 5)
  const poly = {
    enc(pts) {
      let o = '',
        pl = 0,
        pn = 0;
      const e = v => {
        v = v < 0 ? ~(v << 1) : v << 1;
        let s = '';
        while (v >= 0x20) {
          s += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
          v >>= 5;
        }
        return s + String.fromCharCode(v + 63);
      };
      for (const [lon, lat] of pts) {
        const a = Math.round(lat * 1e5),
          b = Math.round(lon * 1e5);
        o += e(a - pl) + e(b - pn);
        pl = a;
        pn = b;
      }
      return o;
    },
    dec(s) {
      const out = [];
      let i = 0,
        lat = 0,
        lon = 0;
      const d = () => {
        let r = 0,
          sh = 0,
          b;
        do {
          b = s.charCodeAt(i++) - 63;
          r |= (b & 0x1f) << sh;
          sh += 5;
        } while (b >= 0x20);
        return r & 1 ? ~(r >> 1) : r >> 1;
      };
      while (i < s.length) {
        lat += d();
        lon += d();
        out.push([lon / 1e5, lat / 1e5]);
      }
      return out;
    }
  };
  const km = (a, b) => {
    const R = 6371,
      r = Math.PI / 180,
      dl = (b[1] - a[1]) * r,
      dn = (b[0] - a[0]) * r,
      x = Math.sin(dl / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dn / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  };
  const pathKm = p => p.reduce((s, q, i) => (i ? s + km(p[i - 1], q) : 0), 0);
  // keep lines light: drop points closer than ~eps (Douglas–Peucker)
  function simplify(p, eps = 0.00012) {
    if (p.length < 3) return p;
    const keep = new Uint8Array(p.length);
    keep[0] = keep[p.length - 1] = 1;
    const st = [[0, p.length - 1]];
    while (st.length) {
      const [a, b] = st.pop();
      let m = -1,
        md = 0;
      const [x1, y1] = p[a],
        [x2, y2] = p[b],
        dx = x2 - x1,
        dy = y2 - y1,
        L = dx * dx + dy * dy || 1e-12;
      for (let i = a + 1; i < b; i++) {
        const t = Math.max(0, Math.min(1, ((p[i][0] - x1) * dx + (p[i][1] - y1) * dy) / L)),
          ex = x1 + t * dx - p[i][0],
          ey = y1 + t * dy - p[i][1],
          d = ex * ex + ey * ey;
        if (d > md) {
          md = d;
          m = i;
        }
      }
      if (md > eps * eps) {
        keep[m] = 1;
        st.push([a, m], [m, b]);
      }
    }
    return p.filter((_, i) => keep[i]);
  }
  const ok = p => p && p.lat != null && p.lon != null;
  // all legs of a trip: [{day, row, mode, from, to, via, local, path|null}]
  function legs(T) {
    const out = [];
    T.days.forEach((d, di) =>
      d.rows.forEach((r, ri) => {
        if (!r.mode || !r.from || !r.to) return;
        const path = r.geom ? poly.dec(r.geom) : ok(r.from) && ok(r.to) ? null : undefined;
        if (path === undefined) return out.push({di, ri, r, missing: true});
        const pts = path || [
          [r.from.lon, r.from.lat],
          ...(r.via || []).filter(ok).map(v => [v.lon, v.lat]),
          [r.to.lon, r.to.lat]
        ];
        const dist = pathKm(pts),
          local = ['walk', 'metro', 'tram'].includes(r.mode) || (r.mode !== 'flight' && dist < 12);
        out.push({di, ri, r, path: pts, routed: !!r.geom && !r.approx, local, dist});
      })
    );
    return out;
  }

  // the routes in the order they are travelled. Whole trip: only the long ones; one day: all of them
  function order(T, day) {
    return legs(T)
      .filter(l => !l.missing && (day != null ? l.di === day : !l.local))
      .map((l, i) => ({...l, n: i + 1, key: l.di + ':' + l.ri}));
  }
  // the point in the middle of a line, where its number stands
  function middle(p) {
    let left = pathKm(p) / 2;
    for (let i = 1; i < p.length; i++) {
      const d = km(p[i - 1], p[i]);
      if (d >= left && d > 0) {
        const k = left / d;
        return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k];
      }
      left -= d;
    }
    return p[0];
  }

  // ---------- free routers (demo/community servers: may be slow or disappear; failures fall back to a straight line)
  const ORR = 'https://routing.openrailrouting.org/route',
    OSRM = 'https://routing.openstreetmap.de/routed-',
    PHOTON = 'https://photon.komoot.io/api/';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function getJson(url) {
    const c = new AbortController(),
      t = setTimeout(() => c.abort(), 25000);
    try {
      const r = await fetch(url, {signal: c.signal});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }
  async function rail(pts) {
    const q = pts.map(p => 'point=' + p[1].toFixed(5) + ',' + p[0].toFixed(5)).join('&');
    const j = await getJson(`${ORR}?${q}&profile=all_tracks&points_encoded=false&instructions=false&calc_points=true`);
    return j.paths?.[0]?.points?.coordinates?.map(c => [c[0], c[1]]);
  }
  async function road(pts, prof) {
    const j = await getJson(
      `${OSRM}${prof}/route/v1/driving/${pts.map(p => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join(';')}?overview=full&geometries=geojson`
    );
    return j.routes?.[0]?.geometry?.coordinates;
  }
  async function geocode(name, near) {
    const j = await getJson(
      `${PHOTON}?q=${encodeURIComponent(name)}&limit=1${near ? `&lat=${near[1]}&lon=${near[0]}` : ''}`
    );
    const c = j.features?.[0]?.geometry?.coordinates;
    return c ? {lat: +c[1].toFixed(5), lon: +c[0].toFixed(5)} : null;
  }
  // a routed line is accepted only if it is not a silly detour (wrong snap)
  const sane = (p, pts, k) => p && p.length > 1 && pathKm(p) < Math.max(1.5, pathKm(pts) * k);
  const tryf = async (f, ...a) => {
    try {
      return await f(...a);
    } catch (e) {
      return null;
    }
  };
  async function routeLeg(r) {
    const pts = [[r.from.lon, r.from.lat], ...(r.via || []).filter(ok).map(v => [v.lon, v.lat]), [r.to.lon, r.to.lat]];
    const straight = pathKm(pts);
    let p = null;
    if (r.mode === 'flight' || r.mode === 'ferry' || r.mode === 'cable') return {path: pts, approx: false};
    if (r.mode === 'train') {
      p = await tryf(rail, pts);
      if (!sane(p, pts, 2.2) && pts.length > 2) p = await tryf(rail, [pts[0], pts[pts.length - 1]]);
      if (!sane(p, pts, 2.2)) p = null;
    }
    if (r.mode === 'metro' || r.mode === 'tram' || (r.mode === 'train' && !p && straight < 8)) {
      if (straight > 3 && r.mode !== 'train') {
        p = await tryf(rail, pts);
        if (!sane(p, pts, 1.8)) p = null;
      }
      if (!p) {
        p = await tryf(road, pts, 'foot');
        if (!sane(p, pts, 2)) p = null;
      }
    }
    if (r.mode === 'walk') {
      p = await tryf(road, pts, 'foot');
      if (!sane(p, pts, 3)) p = null;
    }
    if (r.mode === 'bus' || r.mode === 'car') {
      p = await tryf(road, pts, 'car');
      if (!sane(p, pts, 3)) p = null;
    }
    return p ? {path: simplify(p), approx: false} : {path: pts, approx: true};
  }
  // fills coordinates (geocoding by name) and geometry for every leg that lacks them; onStep(done,total)
  async function compute(T, onStep, force) {
    const todo = [];
    T.days.forEach(d =>
      d.rows.forEach(r => {
        if (r.mode && r.from && r.to && (force || !r.geom)) todo.push(r);
      })
    );
    let done = 0,
      fail = 0;
    for (const r of todo) {
      if (navigator.onLine === false) break; // the rest when the internet is back
      onStep?.(done, todo.length);
      try {
        for (const k of ['from', 'to'])
          if (!ok(r[k])) {
            const other = ok(r[k === 'from' ? 'to' : 'from'])
              ? [r[k === 'from' ? 'to' : 'from'].lon, r[k === 'from' ? 'to' : 'from'].lat]
              : null;
            const g = await geocode(r[k].name, other);
            if (g) Object.assign(r[k], g);
            await sleep(250);
          }
        if (ok(r.from) && ok(r.to)) {
          const res = await routeLeg(r);
          if (res.approx && navigator.onLine === false) break; // no answer is not «no way»
          r.geom = poly.enc(res.path);
          r.approx = res.approx;
          if (res.approx) fail++;
        } else fail++;
      } catch (e) {
        fail++;
      }
      done++;
      await sleep(150);
    }
    for (const s of navigator.onLine === false ? [] : T.stays)
      if (s.lat == null && (s.addr || s.name)) {
        try {
          const g = await geocode(s.addr || s.name + ' ' + (s.city || ''));
          if (g) Object.assign(s, g);
        } catch (e) {}
        await sleep(250);
      }
    onStep?.(done, todo.length);
    return {total: todo.length, fail};
  }

  // ---------- drawing
  let map = null,
    loading = null,
    paths = {},
    flowRaf = 0;
  const EMPTY = {type: 'FeatureCollection', features: []};
  function loadLib() {
    if (window.maplibregl) return Promise.resolve();
    return (
      loading ||
      (loading = new Promise((res, rej) => {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = 'lib/maplibre-gl.css';
        document.head.appendChild(l);
        const s = document.createElement('script');
        s.src = 'lib/maplibre-gl.js';
        s.onload = res;
        s.onerror = () => {
          loading = null;
          rej(new Error((window.I18N ? I18N.t : x => x)('Δεν φορτώθηκε ο χάρτης')));
        };
        document.head.appendChild(s);
      }))
    );
  }
  const RED = '#e4002b';
  // ---------- offline map: every OpenFreeMap resource goes through the «tcm:» protocol and is kept in Cache Storage
  // (tiles by z/x/y, so they survive OpenFreeMap's weekly data versions). Visited areas are kept automatically;
  // the trip's places can be downloaded in advance (download()).
  const OFM = 'https://tiles.openfreemap.org',
    MC = 'tc-map';
  let TPL = null; // current tile URL template (from the tilejson)
  const mcache = () => caches.open(MC);
  async function cachedFetch(key, url, keep = true) {
    const c = await mcache();
    let r = await c.match(key);
    if (r) return r;
    if (!navigator.onLine) throw new Error('offline');
    r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (keep) await c.put(key, r.clone());
    return r;
  }
  // fresh copy when online (and keep it), the kept copy when offline
  async function freshJson(key, url) {
    const c = await mcache();
    if (navigator.onLine) {
      try {
        const r = await fetch(url);
        if (r.ok) {
          await c.put(key, r.clone());
          return r.json();
        }
      } catch (e) {}
    }
    const r = await c.match(key);
    if (!r) throw new Error((window.I18N ? I18N.t : x => x)('Ο χάρτης δεν έχει αποθηκευτεί για χρήση χωρίς internet'));
    return r.json();
  }
  async function tilejson() {
    const j = await freshJson('/tilejson', OFM + '/planet');
    TPL = j.tiles[0];
    return j;
  }
  const realUrl = u => {
    let m;
    if ((m = /^tcm:\/\/t\/(\d+)\/(\d+)\/(\d+)/.exec(u)))
      return [
        '/t/' + m[1] + '/' + m[2] + '/' + m[3],
        TPL.replace('{z}', m[1]).replace('{x}', m[2]).replace('{y}', m[3])
      ];
    if ((m = /^tcm:\/\/r\/(\d+)\/(\d+)\/(\d+)/.exec(u)))
      return ['/r/' + m[1] + '/' + m[2] + '/' + m[3], `${OFM}/natural_earth/ne2sr/${m[1]}/${m[2]}/${m[3]}.png`];
    if ((m = /^tcm:\/\/g\/(.+)$/.exec(u))) return ['/g/' + m[1], `${OFM}/fonts/${m[1]}`];
    if ((m = /^tcm:\/\/s\/(.+)$/.exec(u))) return ['/s/' + m[1], `${OFM}/sprites/${m[1]}`];
    return [u, u];
  };
  let protoOn = false;
  function protocol() {
    if (protoOn) return;
    protoOn = true;
    maplibregl.addProtocol('tcm', async params => {
      if (!TPL) await tilejson();
      const [key, url] = realUrl(params.url);
      let r;
      try {
        r = await cachedFetch(key, url);
      } catch (e) {
        if (/^\/r\//.test(key)) return {data: new ArrayBuffer(0)};
        throw e;
      } // a missing vector tile offline is an error, so MapLibre keeps showing the less detailed parent
      return {data: params.type === 'json' ? await r.json() : await r.arrayBuffer()};
    });
  }
  async function styleFor(dark) {
    const st = await freshJson('/style/' + (dark ? 'dark' : 'positron'), `${OFM}/styles/${dark ? 'dark' : 'positron'}`);
    const tj = await tilejson();
    st.sources.openmaptiles = {
      type: 'vector',
      tiles: ['tcm://t/{z}/{x}/{y}'],
      minzoom: tj.minzoom || 0,
      maxzoom: tj.maxzoom || 14,
      attribution: tj.attribution
    };
    if (st.sources.ne2_shaded) st.sources.ne2_shaded = {...st.sources.ne2_shaded, tiles: ['tcm://r/{z}/{x}/{y}']};
    if (st.glyphs) st.glyphs = String(st.glyphs).replace(OFM + '/fonts/', 'tcm://g/');
    return st;
  }
  // tiles x/y for lon/lat at zoom z
  const tx = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
  const ty = (lat, z) => {
    const r = (lat * Math.PI) / 180;
    return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
  };
  // what to keep for a trip (sizes measured on OpenFreeMap, Dec 2026: a street-level tile ~150 KB):
  // where you sleep: street level (z14) ~0.6 km around and z10 8 km; every stop (stays, start/end of each ground leg):
  // z13 1.5 km, z12 3 km, z11 5 km; the route itself z5–8; the whole area z0–3 (~40 MB for a 15-day, 10-city trip).
  // Offline, a missing street tile falls back to the less detailed one (see protocol()).
  function offlinePlan(T) {
    const keys = new Set(),
      add = (z, x, y) => keys.add(z + '/' + x + '/' + y);
    const box = (lon, lat, km, z) => {
      const dLat = km / 111,
        dLon = km / (111 * Math.cos((lat * Math.PI) / 180));
      for (let x = tx(lon - dLon, z); x <= tx(lon + dLon, z); x++)
        for (let y = ty(lat + dLat, z); y <= ty(lat - dLat, z); y++) add(z, x, y);
    };
    const stays = T.stays.filter(s => s.lat != null).map(s => [s.lon, s.lat]);
    const ground = legs(T).filter(l => !l.missing && l.r.mode !== 'flight');
    const stops = [...stays];
    ground.forEach(l => stops.push(l.path[0], l.path[l.path.length - 1]));
    const seen = new Set(),
      pts = stops.filter(([lon, lat]) => {
        const k = lon.toFixed(2) + ',' + lat.toFixed(2);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    stays.forEach(([lon, lat]) => {
      box(lon, lat, 0.6, 14);
      box(lon, lat, 8, 10);
    });
    pts.forEach(([lon, lat]) => {
      box(lon, lat, 1.5, 13);
      box(lon, lat, 3, 12);
      box(lon, lat, 5, 11);
    });
    ground.forEach(l => {
      for (let z = 5; z <= 8; z++) l.path.forEach(([lon, lat]) => add(z, tx(lon, z), ty(lat, z)));
    });
    const all = pts.length ? pts : [[0, 0]];
    const b = [
      Math.min(...all.map(p => p[0])),
      Math.min(...all.map(p => p[1])),
      Math.max(...all.map(p => p[0])),
      Math.max(...all.map(p => p[1]))
    ];
    for (let z = 0; z <= 3; z++)
      for (let x = tx(b[0], z); x <= tx(b[2], z); x++) for (let y = ty(b[3], z); y <= ty(b[1], z); y++) add(z, x, y);
    return [...keys];
  }
  // average KB per tile and zoom (measured), for the size shown before downloading
  const KB = [100, 200, 1700, 1250, 600, 450, 330, 300, 230, 195, 140, 90, 90, 75, 350];
  const estimate = keys => keys.reduce((s, k) => s + (KB[+k.split('/')[0]] || 100), 0) * 1000;
  async function offlineStatus(T) {
    const plan = offlinePlan(T),
      c = await mcache();
    let have = 0;
    const ks = new Set((await c.keys()).map(r => new URL(r.url).pathname));
    plan.forEach(k => {
      if (ks.has('/t/' + k)) have++;
    });
    return {
      total: plan.length,
      have,
      style: ks.has('/style/dark') || ks.has('/style/positron'),
      bytesLeft:
        estimate(plan.filter(k => !ks.has('/t/' + k))) +
        (ks.has('/s/ofm_f384/ofm.png') || [...ks].some(k => k.startsWith('/g/')) ? 0 : 6e6)
    };
  }
  let dlAbort = false;
  async function download(T, onProgress) {
    dlAbort = false;
    const dark = document.documentElement.dataset.theme === 'dark';
    await freshJson('/style/dark', OFM + '/styles/dark');
    await freshJson('/style/positron', OFM + '/styles/positron');
    const st = await freshJson('/style/' + (dark ? 'dark' : 'positron'), `${OFM}/styles/${dark ? 'dark' : 'positron'}`);
    await tilejson();
    const c = await mcache(),
      have = new Set((await c.keys()).map(r => new URL(r.url).pathname));
    const jobs = [];
    // sprite + fonts (Latin, Greek, Cyrillic, punctuation) for both styles
    const sp = String(st.sprite || '').replace(OFM + '/sprites/', '');
    if (sp)
      for (const x of ['.json', '.png', '@2x.json', '@2x.png']) jobs.push(['/s/' + sp + x, `${OFM}/sprites/${sp}${x}`]);
    for (const f of ['Noto Sans Regular', 'Noto Sans Bold', 'Noto Sans Italic'])
      for (const r of ['0-255', '256-511', '768-1023', '1024-1279', '8192-8447']) {
        const p = encodeURIComponent(f) + '/' + r + '.pbf';
        jobs.push(['/g/' + p, `${OFM}/fonts/${p}`]);
      }
    for (let z = 0; z <= 2; z++)
      for (let x = 0; x < 2 ** z; x++)
        for (let y = 0; y < 2 ** z; y++)
          jobs.push([`/r/${z}/${x}/${y}`, `${OFM}/natural_earth/ne2sr/${z}/${x}/${y}.png`]);
    offlinePlan(T).forEach(k => {
      const [z, x, y] = k.split('/');
      jobs.push(['/t/' + k, TPL.replace('{z}', z).replace('{x}', x).replace('{y}', y)]);
    });
    const todo = jobs.filter(([k]) => !have.has(k));
    let done = jobs.length - todo.length,
      bytes = 0,
      fail = 0,
      i = 0;
    onProgress?.(done, jobs.length, bytes);
    const worker = async () => {
      while (i < todo.length && !dlAbort) {
        const [k, u] = todo[i++];
        try {
          const r = await TCNet.fetch(u, {}, 30000);
          if (r.ok) {
            const b = await r.clone().arrayBuffer();
            bytes += b.byteLength;
            await c.put(k, r);
          } else fail++;
        } catch (e) {
          fail++;
          if (!navigator.onLine) dlAbort = true;
        }
        done++;
        if (done % 8 === 0 || done === jobs.length) onProgress?.(done, jobs.length, bytes);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return {done, total: jobs.length, bytes, fail, aborted: dlAbort};
  }
  async function clearOffline() {
    await caches.delete(MC);
  }
  // ---------- my position (GPS): red dot (= now) with the accuracy circle
  let watch = null,
    meFirst = true,
    onMeErr = null;
  function meLayers() {
    if (!map || map.getSource('me')) return;
    map.addSource('me', {type: 'geojson', data: EMPTY});
    map.addLayer({
      id: 'me-acc',
      type: 'circle',
      source: 'me',
      paint: {
        'circle-color': RED,
        'circle-opacity': 0.12,
        'circle-stroke-color': RED,
        'circle-stroke-opacity': 0.35,
        'circle-stroke-width': 1,
        'circle-radius': [
          'interpolate',
          ['exponential', 2],
          ['zoom'],
          0,
          ['/', ['*', ['get', 'acc'], 2], ['get', 'mpp0']],
          22,
          ['/', ['*', ['get', 'acc'], 8388608], ['get', 'mpp0']]
        ]
      }
    });
    map.addLayer({
      id: 'me-dot',
      type: 'circle',
      source: 'me',
      paint: {'circle-radius': 7, 'circle-color': RED, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5}
    });
  }
  function locate(on, onErr) {
    onMeErr = onErr;
    if (!on) {
      if (watch != null) navigator.geolocation.clearWatch(watch);
      watch = null;
      map?.getSource('me')?.setData(EMPTY);
      return false;
    }
    if (!navigator.geolocation) {
      onErr?.('unsupported');
      return false;
    }
    meFirst = true;
    meLayers();
    watch = navigator.geolocation.watchPosition(
      p => {
        const {longitude: lon, latitude: lat, accuracy: acc} = p.coords;
        const mpp0 = 156543.03 * Math.cos((lat * Math.PI) / 180);
        meLayers();
        map?.getSource('me')?.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {acc: Math.min(acc, 5000), mpp0},
              geometry: {type: 'Point', coordinates: [lon, lat]}
            }
          ]
        });
        if (meFirst && map) {
          meFirst = false;
          map.easeTo({center: [lon, lat], zoom: Math.max(map.getZoom(), 14), duration: 700});
        }
      },
      e => {
        onMeErr?.(e.code === 1 ? 'denied' : 'unavailable');
        locate(false, onErr);
      },
      {enableHighAccuracy: true, maximumAge: 10000, timeout: 30000}
    );
    return true;
  }
  function features(T, onlyDay) {
    const L = legs(T).filter(l => !l.missing && (onlyDay == null || l.di === onlyDay)),
      f = [];
    paths = {};
    for (const l of L) {
      paths[l.di + ':' + l.ri] = l.path;
      f.push({
        type: 'Feature',
        properties: {
          mode: l.r.mode,
          local: l.local ? 1 : 0,
          focus: onlyDay != null ? 1 : 0,
          approx: l.routed ? 0 : 1,
          di: l.di,
          ri: l.ri
        },
        geometry: {type: 'LineString', coordinates: l.path}
      });
    }
    const st = T.stays
      .map((s, i) =>
        s.lat != null
          ? {type: 'Feature', properties: {name: s.name, i}, geometry: {type: 'Point', coordinates: [s.lon, s.lat]}}
          : null
      )
      .filter(Boolean);
    return {
      lines: {type: 'FeatureCollection', features: f},
      stays: {type: 'FeatureCollection', features: st},
      nums: {
        type: 'FeatureCollection',
        features: order(T, onlyDay).map(l => ({
          type: 'Feature',
          properties: {n: l.n, di: l.di, ri: l.ri},
          geometry: {type: 'Point', coordinates: middle(l.path)}
        }))
      },
      count: L.length
    };
  }
  function bounds(fc) {
    let b = null;
    for (const f of fc.features)
      for (const c of f.geometry.type === 'Point' ? [f.geometry.coordinates] : f.geometry.coordinates)
        b = b
          ? [
              [Math.min(b[0][0], c[0]), Math.min(b[0][1], c[1])],
              [Math.max(b[1][0], c[0]), Math.max(b[1][1], c[1])]
            ]
          : [
              [c[0], c[1]],
              [c[0], c[1]]
            ];
    return b;
  }
  // main legs: always visible. local legs (walk, metro, tram, short hops): fade in from zoom 10.5, fainter.
  const LAYERS = [
    ['walk', ['all', ['==', ['get', 'mode'], 'walk']], 2, null, [10.5, 0, 12, 0.45]],
    ['metro', ['all', ['in', ['get', 'mode'], ['literal', ['metro', 'tram']]]], 2.5, [2, 1.2], [10.5, 0, 12, 0.6]],
    ['bus', ['all', ['in', ['get', 'mode'], ['literal', ['bus', 'car']]]], 3, [0.6, 1.4], null],
    ['cable', ['==', ['get', 'mode'], 'cable'], 2, [0.4, 0.8], [10, 0, 11, 0.8]],
    ['ferry', ['==', ['get', 'mode'], 'ferry'], 2.5, [4, 2], null],
    ['flight', ['==', ['get', 'mode'], 'flight'], 2, [1, 2.5], null],
    ['train', ['==', ['get', 'mode'], 'train'], 3.5, [3, 1.6], null]
  ];
  async function show(el, T, opts = {}) {
    if (!map)
      return TCNet.run((window.I18N ? I18N.t : x => x)('Χάρτης'), () => show2(el, T, opts), {
        quiet: navigator.onLine === false,
        retry: () => show(el, T, opts)
      });
    return show2(el, T, opts);
  }
  // the map is built once; a day chosen while it is still loading waits for it, and a build that failed starts again from zero
  let built = null;
  async function show2(el, T, opts = {}) {
    while (built) await built.catch(() => {});
    if (map) return draw(el, T, opts);
    built = draw(el, T, opts);
    try {
      return await built;
    } catch (e) {
      try {
        map?.remove();
      } catch (x) {}
      map = null;
      throw e;
    } finally {
      built = null;
    }
  }
  async function draw(el, T, opts) {
    await loadLib();
    const dark = document.documentElement.dataset.theme === 'dark',
      data = features(T, opts.day);
    if (!map) {
      protocol();
      map = new maplibregl.Map({
        container: el,
        style: await styleFor(dark),
        // the pictures of the style keep their https address until they are asked for: MapLibre adds «@2x.png» with URL.pathname,
        // which a WebView before Chrome 130 ignores for an address like tcm://
        transformRequest: url => ({url: url.replace(OFM + '/sprites/', 'tcm://s/')}),
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        maxPitch: 0
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'top-right');
      // my position button
      map.addControl(
        {
          onAdd() {
            const d = document.createElement('div');
            d.className = 'maplibregl-ctrl maplibregl-ctrl-group';
            d.innerHTML = `<button type="button" class="me-btn" aria-pressed="false" aria-label="${(window.I18N ? I18N.t : x => x)('Η θέση μου')}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg></button>`;
            const b = d.firstChild;
            b.onclick = () => {
              const on = b.getAttribute('aria-pressed') !== 'true';
              const ok = locate(on, err => {
                b.setAttribute('aria-pressed', 'false');
                map._onMeErr?.(err);
              });
              b.setAttribute('aria-pressed', String(on && ok));
            };
            return d;
          },
          onRemove() {}
        },
        'top-right'
      );
      await new Promise((res, rej) => {
        map.once('load', res);
        // one tile that did not come is not a map that did not come
        map.on('error', e => e.sourceId || rej(e.error || new Error('Δεν φορτώθηκε ο χάρτης')));
      });
      map.addSource('legs', {type: 'geojson', data: data.lines});
      map.addSource('stays', {type: 'geojson', data: data.stays});
      for (const [id, filter, w, dash, fade] of LAYERS) {
        // main vs local: a short train/bus hop inside a city counts as local too
        // whole trip: local legs fade in when zoomed in. One day: everything of that day is always visible.
        const foc = (x, y) => ['case', ['==', ['get', 'focus'], 1], x, y],
          loc = (x, y) => ['case', ['==', ['get', 'local'], 1], x, y];
        const op = fade
          ? ['interpolate', ['linear'], ['zoom'], fade[0], foc(fade[3], fade[1]), fade[2], fade[3]]
          : ['interpolate', ['linear'], ['zoom'], 10.5, loc(foc(0.6, 0), 1), 12, loc(0.6, 1)];
        map.addLayer({
          id: 'l-' + id,
          type: 'line',
          source: 'legs',
          filter,
          layout: {'line-cap': dash ? 'butt' : 'round', 'line-join': 'round'},
          paint: {
            'line-color': RED,
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, w * 0.7, 12, w * 1.4],
            'line-opacity': op,
            ...(dash ? {'line-dasharray': dash} : {})
          }
        });
      }
      // small arrows on the lines: which way it goes
      const ink = dark ? '#f2f2f2' : '#111111',
        paper = dark ? '#111111' : '#ffffff';
      // (names of our own: the style of the map has an «arrow» too)
      map.addImage('tc-arrow', arrow(ink, paper), {pixelRatio: 3});
      map.addImage('tc-badge', badge(ink, paper), {pixelRatio: 3});
      map.addLayer({
        id: 'arrows',
        type: 'symbol',
        source: 'legs',
        filter: ['any', ['==', ['get', 'local'], 0], ['==', ['get', 'focus'], 1]],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 70,
          'icon-image': 'tc-arrow',
          'icon-rotation-alignment': 'map',
          'icon-padding': 0
        }
      });
      // selected leg: faint full line, a bright band running from start to end, hollow dot = start, solid dot = end
      map.addSource('sel', {type: 'geojson', data: EMPTY, lineMetrics: true});
      map.addSource('selpts', {type: 'geojson', data: EMPTY});
      map.addLayer({
        id: 'sel-base',
        type: 'line',
        source: 'sel',
        layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {
          'line-color': RED,
          'line-opacity': 0.3,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 6, 12, 10]
        }
      });
      map.addLayer({
        id: 'sel-flow',
        type: 'line',
        source: 'sel',
        layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {'line-width': ['interpolate', ['linear'], ['zoom'], 4, 6, 12, 10], 'line-gradient': grad(1)}
      });
      map.addLayer({
        id: 'sel-pts',
        type: 'circle',
        source: 'selpts',
        paint: {
          'circle-radius': 7,
          'circle-color': ['case', ['==', ['get', 'end'], 1], RED, dark ? '#0d0d0d' : '#fff'],
          'circle-stroke-color': ['case', ['==', ['get', 'end'], 1], dark ? '#0d0d0d' : '#fff', RED],
          'circle-stroke-width': 3
        }
      });
      map.addLayer({
        id: 'stays',
        type: 'circle',
        source: 'stays',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 3, 12, 6],
          'circle-color': dark ? '#f2f2f2' : '#111',
          'circle-stroke-color': dark ? '#111' : '#fff',
          'circle-stroke-width': 1.5
        }
      });
      map.addLayer({
        id: 'stays-t',
        type: 'symbol',
        source: 'stays',
        minzoom: 9,
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 12,
          'text-offset': [0, 1.1],
          'text-anchor': 'top',
          'text-font': ['Noto Sans Regular']
        },
        paint: {
          'text-color': dark ? '#f2f2f2' : '#111',
          'text-halo-color': dark ? '#111' : '#fff',
          'text-halo-width': 1.5
        }
      });
      ['sel-base', 'sel-flow', 'arrows', 'sel-pts'].forEach(id => map.moveLayer(id)); // selection above stays and labels
      // the number of each route: 1 is travelled first. When there is no room the earlier one stays
      map.addSource('nums', {type: 'geojson', data: data.nums});
      map.addLayer({
        id: 'nums',
        type: 'symbol',
        source: 'nums',
        layout: {
          'symbol-sort-key': ['get', 'n'],
          'icon-image': 'tc-badge',
          'text-field': ['to-string', ['get', 'n']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 13,
          'icon-padding': 1,
          'text-padding': 1
        },
        paint: {'text-color': paper}
      });
      map.on('error', e => {
        if (!/offline/.test(e?.error?.message || '')) console.warn('map', e?.error?.message || e);
      });
      map.on('click', e => {
        const f = map.queryRenderedFeatures(
          [
            [e.point.x - 14, e.point.y - 14],
            [e.point.x + 14, e.point.y + 14]
          ],
          {layers: ['nums', ...LAYERS.map(l => 'l-' + l[0])]}
        )[0];
        if (!f) select(null);
        else select(f.properties.di + ':' + f.properties.ri);
        map._onLeg?.(f ? f.properties.di + ':' + f.properties.ri : null);
      });
    } else {
      map.getSource('legs').setData(data.lines);
      map.getSource('stays').setData(data.stays);
      map.getSource('nums').setData(data.nums);
      map.resize();
    }
    map._onLeg = opts.onLeg;
    map._onMeErr = opts.onMeErr;
    select(null);
    // flights are left out of the frame so the overland route fills the screen
    const ground = data.lines.features.filter(f => f.properties.mode !== 'flight');
    const fr = ground.length ? ground : data.lines.features;
    const b = bounds({features: opts.day != null && fr.length ? fr : [...fr, ...data.stays.features]});
    whole = b;
    if (b) map.fitBounds(b, {padding: PAD, maxZoom: 14, duration: opts.animate === false ? 0 : 600});
    return {map, count: data.count};
  }
  // room for the buttons at both sides
  const PAD = {top: 44, bottom: 44, left: 36, right: 66};
  let whole = null; // the frame of everything that is shown
  function img(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w * 3;
    c.height = h * 3;
    const g = c.getContext('2d');
    g.scale(3, 3);
    draw(g);
    return g.getImageData(0, 0, c.width, c.height);
  }
  const arrow = (ink, paper) =>
      img(22, 22, g => {
        g.lineJoin = 'miter';
        for (const [w, c] of [
          [8, paper],
          [3.4, ink]
        ]) {
          g.lineWidth = w;
          g.strokeStyle = c;
          g.beginPath();
          g.moveTo(7, 4.5);
          g.lineTo(14.5, 11);
          g.lineTo(7, 17.5);
          g.stroke();
        }
      }),
    badge = (ink, paper) =>
      img(26, 22, g => {
        g.fillStyle = paper;
        g.fillRect(0, 0, 26, 22);
        g.fillStyle = ink;
        g.fillRect(1.5, 1.5, 23, 19);
      });
  // one route by its key (day:row): chosen and in the middle of the screen; null = everything again
  function focus(key) {
    select(key);
    const b =
      key && paths[key] ? bounds({features: [{geometry: {type: 'LineString', coordinates: paths[key]}}]}) : whole;
    if (map && b)
      map.fitBounds(b, {
        padding: PAD,
        maxZoom: 14,
        duration: matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 700
      });
  }
  // moving band along the selected line: shows the direction of travel (from -> to)
  function grad(k) {
    const dim = 'rgba(228,0,43,0)',
      on = RED,
      w = 0.3,
      st = [
        [0, dim],
        [k - w, dim],
        [k - w * 0.45, 'rgba(228,0,43,.6)'],
        [k - 0.01, on],
        [k, '#ff5a78'],
        [k + 0.012, dim],
        [1, dim]
      ];
    const out = ['interpolate', ['linear'], ['line-progress']];
    let last = -1;
    for (const [x, c] of st) {
      const v = Math.min(1, Math.max(0, x));
      if (v <= last) continue;
      out.push(v, c);
      last = v;
    }
    if (out.length < 7) out.push(1, dim);
    return out;
  }
  function select(key) {
    cancelAnimationFrame(flowRaf);
    if (!map || !map.getSource('sel')) return;
    const p = key && paths[key];
    if (!p) {
      map.getSource('sel').setData(EMPTY);
      map.getSource('selpts').setData(EMPTY);
      return;
    }
    map.getSource('sel').setData({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: p}});
    map.getSource('selpts').setData({
      type: 'FeatureCollection',
      features: [p[0], p[p.length - 1]].map((c, i) => ({
        type: 'Feature',
        properties: {end: i},
        geometry: {type: 'Point', coordinates: c}
      }))
    });
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      map.setPaintProperty('sel-flow', 'line-gradient', [
        'interpolate',
        ['linear'],
        ['line-progress'],
        0,
        'rgba(228,0,43,.35)',
        1,
        RED
      ]);
      return;
    }
    const t0 = performance.now(),
      dur = Math.min(3200, 1400 + KM(p) * 2);
    const step = t => {
      map.setPaintProperty('sel-flow', 'line-gradient', grad((((t - t0) / dur) % 1) * 1.25));
      flowRaf = requestAnimationFrame(step);
    };
    flowRaf = requestAnimationFrame(step);
  }
  const KM = p => pathKm(p);
  function reset() {
    cancelAnimationFrame(flowRaf);
    locate(false);
    if (map) {
      try {
        map.remove();
      } catch (e) {}
      map = null;
    }
  }
  const popup = (lngLat, html) =>
    window.maplibregl &&
    map &&
    new maplibregl.Popup({closeButton: false, maxWidth: '260px'}).setLngLat(lngLat).setHTML(html).addTo(map);
  return {
    legs,
    order,
    focus,
    compute,
    show,
    poly,
    popup,
    km,
    reset,
    select: k => select(k),
    get map() {
      return map;
    },
    locate,
    download,
    offlineStatus,
    offlinePlan,
    clearOffline,
    stopDownload: () => {
      dlAbort = true;
    }
  };
})();

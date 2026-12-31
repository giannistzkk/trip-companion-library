/* Dromolo — service worker of the web app. Never part of the Android app: build-web.js writes it into the web build only.
   · the whole app is kept for use without internet, one cache per version: «tc-app|<folder>|<version>»
   · a new version is downloaded completely and checked (SHA-256 of every file) while the old one keeps working. Which version is shown
     is a note in the cache «tc-now|<folder>»; it changes only when the user taps «Ενημέρωση», even if the app was closed in between.
   · it deletes only its own caches of its own folder. The saved map (tc-map) and photos (tc-img) belong to the app and are not touched.
   · «share» (Android, when the app is on the home screen): what another app gives is kept only here, in the cache «tc-share|<folder>», until the
     page has read it. It goes nowhere else, and the page deletes it at once (f-booking.js).
   · requests to other sites (map, times, weather, AI) do not pass through here. */
const VERSION = '0.5.16-93ed785c92',
  LABEL = '0.5.16',
  FILES = {
 "fonts/archivo.woff2": "6bfc889db9c719a12d301168c98520a888b2f43c8ac7986ce4b3221d2131bd66",
 "fonts/greek.woff2": "15dbe35dfe184bee67416cdd560cf03512a706677f63f93e3124081dff1619e6",
 "i18n-de.js": "cdbd4af41aaa0cfecd95d881b469777751b684ada33e1b197f85cf0e7171e988",
 "i18n-es.js": "9c5c8d986be1b79ddba7f2e3ee934841b9932d9c9ac253c6e20f36c8d5fadc44",
 "i18n-it.js": "0601ce27a9c4e12836bb2c8f8dab2d6d0055e4da2afcdeaf0bd51d9ea4b81cf1",
 "index.html": "f0508e5a746a9896ae7d4dae5ef31b032d4a7f1e71c80cc4acb2d44a430cbe2a",
 "lib/jsQR.js": "bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859",
 "lib/maplibre-gl.css": "ab1e70d59ec40465bae7e7030da2f3ccf28133fd502e62bd598eefbadfd7a732",
 "lib/maplibre-gl.js": "e9981d3455ab05bc493f11b7ec16148d4445335722dc1f48effb8abccf896db9",
 "lib/opening_hours.LICENSE.txt": "996af0513df21f7496288951c41428a03c174e9e4a9d63665c57d670f845ccb1",
 "lib/opening_hours.min.js": "10ce2a4c6a137de146c02638f732a6bf5e4215fff533e98549d76696c83122df",
 "lib/pdf.min.js": "27fc2a057a00f92a4334ad06e17dbd7259912954e9fb7f76400bcca5fd190a9c",
 "lib/pdf.worker.min.js": "1baa1844c89c80a5b2797c916e75ab29254be46d8e9cb53cb6364d7aad84be36",
 "lib/qrcode.js": "18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780",
 "lib/secp256k1.js": "3c634f12acf108c6b11b9501083bb9dbd0eeafdd9855c9a1106d48e37eba3372",
 "library/index.json": "0f131716140a1fde52882718a9c722c0a9b438090932abbd5c26708c78c09648",
 "library/lang/de.json": "bea0d3673fc9033f4dda70ff910e42d6614bf8d41129208d8b4cd1240039e078",
 "library/lang/el.json": "62c7ce3541d4e9b158bbf4a3aed4dde95c5c7627df595138da5cef8a304137ee",
 "library/lang/en.json": "37c49c48b5c00ca9480577506e04f231a221d626304b7b89b2be24307bdd773d",
 "library/lang/es.json": "c1fb75c53f84715cc219dc439615168eaff0cb552386b24e5b36d828c54490fa",
 "library/lang/it.json": "a58f1630612a1a16db73964e9a5975b4e0f00237c8ada7e0e4804884ace8ffcc",
 "library/lang/was.json": "7ad5bdaa702d11c86a465eccb3d8b182ddab1d1bf459edff257fbf1d33288130",
 "library/trips/alps-lakes-8.trip.json": "fdc49567fea555f2a9b8dbb9bcb9372a4c010cdff8380622faa80d572037052f",
 "library/trips/american-dream.trip.json": "b0e0284f9da4775375a1afbcb76cdf298e7cb0647ec7176555dfbd2221faf615",
 "library/trips/balkans-10.trip.json": "eccc7ad9317077b7be62f59b766d8211c326c51c1052f95e395c9b7e4369ea61",
 "library/trips/balkans-rail-bus.trip.json": "52769676460a4f20d25a896007e28eff7b64afad24e2a1ebdb733a65784aaeca",
 "library/trips/baltics-poland.trip.json": "d8d9b0db3eb69373d9f3377272a1d0d72bf304111489879672dfd154b5de7d5f",
 "library/trips/central-europe-budget.trip.json": "e2eeea1394da42dabd22ca5c04fd30f3e208071ebb94d5ab4ac1cb73ad3ec2e8",
 "library/trips/classic-amsterdam-rome.trip.json": "20bd07a318dc45e4dc8194c4692d7f6567cf0470caa148c9406d9bc961ace37b",
 "library/trips/discovereu-21.trip.json": "eac491b4b15966f834a1e36446d558ee53e276dc6f6f7ad50030c3a225d3f239",
 "library/trips/discovereu-first.trip.json": "7e122f65fde4de1f6742df8432d52008dc5aaba1849529b86ed9a144be456bdc",
 "library/trips/france-benelux.trip.json": "991f198e372d6a0c1d677382888f727ae5f011c49cf6448785c1747ec86850b7",
 "library/trips/iberia-10.trip.json": "512167738b9910bda445a9495f2f8b9d819b9063bf048d3a1d2ab185a11b8e81",
 "library/trips/italy-highlights.trip.json": "24e210af9a6a748691544093f3a22da8a8260d510ea70b19bc092e256f66a1b3",
 "library/trips/med-alps-14.trip.json": "04e7c6a96f057f2ebc4a23882dc1130f0a8d768181a2c7fac3eb97c4e1aa1129",
 "library/trips/mediterranean-coast.trip.json": "880aed35729f0835234be20207ded474cfecca56124b4045eb2cd113a779b79c",
 "library/trips/scandinavia-10.trip.json": "0177ea67926f455891515df49b2c85c3db86f48f49b25ada7615437e694e0883",
 "library/trips/uk-ireland.trip.json": "4a6e29671bb29aee21b173af0832a39beb1060f394229911dc6bc721783c09e4",
 "style.css": "e5d073d02aabd8dac766fe2796710e89af8fcd0bce85589d991af8968d354ed6",
 "manifest.webmanifest": "fd95f8d0c54609e27ec0ce54fbfccb14a00016b7c3c566a4b451b25fd4ed6a7e",
 "cal.html": "9758ee1842c488b29ce30bfae7d528fe639366ef4fb060f412f2ac224eca7529",
 "icons/apple-180.png": "26e075537a66e824de0ed60999fac108793936a878b5ebc6dcbff1567ed3b22c",
 "icons/icon-192.png": "48e5ac3cf2c20b521106a936305c887b365bc68ffcdc80bfc7e728c599748d3a",
 "icons/icon-512.png": "c1fc5f48a434aaad96c02cb198dfe766c460fe38e6bfcf098df6780a33f61c38",
 "icons/mask-512.png": "e2b1090288cdcaf231d10a32353ca0499a037b670c538e30433c35e5fe2ffac3",
 "icons/tab-32.png": "d48e73a57b0329902173f6a90336b1a88550389dbfcb3495459bfbbc54cc1854",
 "app.min.js": "32edd4cb8e18b049fac76bad090eb69ee63c5c02a827edc2b693fd673fdf051f"
}; // path → SHA-256
const HOME = new URL('./', self.location).href,
  DIR = new URL(HOME).pathname,
  PRE = `tc-app|${DIR}|`,
  MINE = PRE + VERSION,
  NOTE = `tc-now|${DIR}`,
  SHARE = `tc-share|${DIR}`,
  key = p => HOME + p;

const readNote = async () => (await (await caches.open(NOTE)).match(HOME + 'now'))?.text();
const writeNote = async v => (await caches.open(NOTE)).put(HOME + 'now', new Response(v));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const mine = async () => (await caches.keys()).filter(k => k.startsWith(PRE));
// a version counts only when it is complete: the list of its files is written last
const listOf = async name => (await (await caches.open(name)).match(HOME + '__files'))?.json();
const whole = async name => (await caches.has(name)) && !!(await listOf(name));

async function download() {
  if (await whole(MINE)) return;
  const to = await caches.open(MINE),
    old = [];
  for (const k of await mine()) {
    const l = k !== MINE && (await listOf(k));
    if (l) old.push([await caches.open(k), l.files]);
  }
  const L = Object.entries(FILES);
  let i = 0,
    stop = false; // one file failed: the others stop too, the next try goes on from here
  const one = async () => {
    while (i < L.length && !stop) {
      const [p, sum] = L[i++];
      if (await to.match(key(p))) continue; // from a download that was cut
      // the same file is already here: not downloaded again
      const same = old.find(([, f]) => f[p] === sum);
      const kept = same && (await same[0].match(key(p)));
      if (kept) {
        await to.put(key(p), kept);
        continue;
      }
      const r = await fetch(`${key(p)}?v=${sum.slice(0, 12)}`, {cache: 'no-store'});
      if (!r.ok) throw new Error(`${p}: ${r.status}`);
      const b = await r.arrayBuffer();
      if (hex(await crypto.subtle.digest('SHA-256', b)) !== sum) throw new Error(`${p}: other version`);
      // (a fresh answer: Safari refuses to open a page from one that was redirected)
      await to.put(key(p), new Response(b, {headers: {'Content-Type': r.headers.get('Content-Type') || ''}}));
    }
  };
  await Promise.all(
    Array.from({length: 6}, () =>
      one().catch(e => {
        stop = true;
        throw e;
      })
    )
  );
  // (a phone without space may say yes and keep nothing)
  for (const [p] of L) if (!(await to.match(key(p)))) throw new Error(`${p}: not kept`);
  await to.put(HOME + '__files', new Response(JSON.stringify({v: VERSION, label: LABEL, files: FILES})));
  if (!(await whole(MINE))) throw new Error('not kept');
}
async function clean(keep) {
  for (const k of await mine()) if (!keep.includes(k)) await caches.delete(k);
}
// the version that is shown now; when it is gone, any complete one
let shown = null;
async function current() {
  if (shown) return shown;
  const n = await readNote();
  if (n && (await whole(PRE + n))) return (shown = PRE + n);
  for (const k of (await mine()).reverse())
    if (await whole(k)) {
      await writeNote(k.slice(PRE.length));
      return (shown = k);
    }
  return null;
}
async function state() {
  const c = await current(),
    now = c && (await listOf(c)),
    next = (await whole(MINE)) && c !== MINE;
  return {now: now?.v || null, ready: next ? VERSION : null, label: next ? LABEL : null};
}

self.addEventListener('install', e =>
  e.waitUntil(
    download().then(async () => {
      await clean([MINE, await current()]); // an older one that waited and was never shown
      return self.skipWaiting(); // (only this file changes hands: the version shown stays the same)
    })
  )
);
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => {
  const to = e.ports[0];
  const answer = async () => {
    if (e.data === 'update' && (await whole(MINE))) {
      await writeNote(VERSION);
      shown = MINE;
      await clean([MINE]);
    }
    if (e.data === 'again') shown = null;
    to?.postMessage(await state());
  };
  e.waitUntil(answer().catch(() => to?.postMessage(null)));
});
// what was shared: every file by itself, and the words. The older one that nobody read goes first
async function shared(req) {
  await caches.delete(SHARE);
  try {
    const f = await req.formData(),
      c = await caches.open(SHARE),
      L = [];
    let room = 60e6;
    for (const x of f.getAll('files').slice(0, 10)) {
      if (typeof x === 'string' || (room -= x.size) < 0) continue;
      await c.put(`${HOME}__share/${L.length}`, new Response(x));
      L.push({name: x.name || '', type: x.type || ''});
    }
    const s = k => String(f.get(k) || '').slice(0, 300000);
    await c.put(HOME + '__share/list', new Response(JSON.stringify({ts: Date.now(), subject: s('title'), text: [s('text'), s('url')].filter(Boolean).join('\n'), files: L})));
  } catch (e) {} // (nothing was kept: the page opens and says it)
  return Response.redirect(HOME + '#booking', 303);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.href === HOME + 'share') return e.respondWith(shared(e.request));
  if (e.request.method !== 'GET' || !u.href.startsWith(HOME) || u.pathname.endsWith('/sw.js')) return;
  const p = decodeURIComponent(u.pathname.slice(DIR.length));
  // the page itself, whatever is written after the folder; every other address only when it is a file of the app
  const f =
    e.request.mode === 'navigate' ? (p === '' || p === 'index.html' ? 'index.html' : p === 'cal.html' ? p : null) : p;
  if (f === null) return;
  e.respondWith(
    (async () => {
      const c = await current(),
        r = c && (await (await caches.open(c)).match(key(f)));
      return r || fetch(e.request);
    })()
  );
});

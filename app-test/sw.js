/* Trip Companion — service worker of the web app. Never part of the Android app: build-web.js writes it into the web build only.
   · the whole app is kept for use without internet, one cache per version: «tc-app|<folder>|<version>»
   · a new version is downloaded completely and checked (SHA-256 of every file) while the old one keeps working. Which version is shown
     is a note in the cache «tc-now|<folder>»; it changes only when the user taps «Ενημέρωση», even if the app was closed in between.
   · it deletes only its own caches of its own folder. The saved map (tc-map) and photos (tc-img) belong to the app and are not touched.
   · requests to other sites (map, times, weather, AI) do not pass through here. */
const VERSION = '0.5.10.2-f7860c4281',
  LABEL = '0.5.10.2',
  FILES = {
 "app.js": "c810a4bf90594163470a64f6d66231fc208813bd4cc8d84554b172740d067e68",
 "borders.js": "3f0bbb857c3fd5f1c175a32371b295563b2f2a75b1e5795028015038efb2cf34",
 "docs.js": "8fceff0ca2f591b5cda1ba75b8f1727d29e3ae2f024741ade32714b147cbea97",
 "f-ai.js": "d9f9d86663442774ab5eebc099e72523b435a9d34f4faf0d942f98a35d6bd90e",
 "f-alerts.js": "941153c5f266d3feb709e904bfa06916efa61c3d25156d0aa51a5ad883c904ae",
 "f-ask.js": "66688fc41e27e177f6349a449e59a59fa30f5e2ac0f04e843ebc1cdfae61b1e0",
 "f-autojr.js": "45a516cae342489d3d080f65c0c3bb6cb987630c5cea870b35254ffe3f9ef365",
 "f-booking.js": "58fe4dd6553b970e8b9aed91616a02d0cb4f812fe88db3c264f1b8813feceb8b",
 "f-cal.js": "612c093047b5d1a658608abcb53f78cedf6f0c78496d4f16c2334949ff5c7896",
 "f-cam.js": "e6033d89520077eac42775c673c11b67d50a9fa0f6dc72ad46800dc1d0d7a436",
 "f-card.js": "9fad61b5b52bf59242b0586683f096905ea124bb17a76fa63c43760cf802f468",
 "f-change.js": "7bfb1c50b4c0d67475752de9aebcc245d97b5704d8bb3a7e982c9a998485303d",
 "f-check.js": "109172ca67b515c9f9c31e72e336e1f95f0f631c84daef31836e3880c7c75123",
 "f-clock.js": "79c5edc5fad9c95eaddf10220db80caf03ef0b2529696116d3a89ac342472f71",
 "f-codes.js": "2d990b3dae8b19fb3ba4d698e0d975f0d4eca6ca27cdbf3d060e322cf5687406",
 "f-day.js": "0b2ac6a8614a4a047a585c0a6af8b777d52f33505e29978c42b390d48b97b731",
 "f-depart.js": "c58881b84f7af768e6a8a53cf5dad1cd38360c279b96192974c674ad52cdaac8",
 "f-docs.js": "2ff23e333e84ae3fdfba0f4a34457f5906ee1b1fa744d024f7f15c6d73dfb50d",
 "f-export.js": "5971f9fd0a8827394d5f2ad9b9f0340c4795c7ff0bf85e161af10486d9663042",
 "f-fill.js": "c7ea2e685ffcba4b32928d4679daec756b6d8699757235bb336b1a9a31498a3b",
 "f-focus.js": "8ee5305d142461f5ed12a0e30a0ca5936c00fce8c222095c06f8c4ec3b93d639",
 "f-forecast.js": "0111d7a361e474a774f7dbd8a156fbfb3f018d33fa4177c409cdad00c603e835",
 "f-group.js": "ea3d2c975ca7e7cd4fee0f14c58e11c28583238cee97ec99ec87a81e3210600b",
 "f-hours.js": "02d710039ae75917c0925b3dcf34d62c2fec151dc7f55e6045914b051bc29a71",
 "f-hub.js": "06d12fef3e51c27f517d639115f310a52e097ccf944ac95ff7a6b2813029469f",
 "f-journal.js": "2dd20d77d4b287142e5e75693939d0dcc61d569db154d5b25ec5a99202c1880b",
 "f-library.js": "6041d78b03b3bae0c7bc2e79cb782582d9999afd85f5bcc6a29ba0da09cfe200",
 "f-likes.js": "bf6d703a3d15d61662d81bb93644af87a085dca02d302205864946eb1e6bf6e2",
 "f-live.js": "fa218a795af2258b30f4a1680813d46877854f7c902a5d192fe4e7806c7ffd74",
 "f-maint.js": "da059c70bedb4823df5d171783411b5bad69c1c83748182908fdb593c3763b8a",
 "f-memories.js": "07495f441c1e04566bc4309a1f67e3594d3355cdfa239fe4f8fee98d7d6fef41",
 "f-merge.js": "a75b9a75d42bb174d5427b84fa009d11887d344fe47139fab5f7934da92b2b6c",
 "f-money.js": "0b02bf1695dc48115b250ae93c49d6f81fac095462000fce3b187b308b851146",
 "f-motion.js": "1f485d07746eb67875d0c37422afaf71f24f0e0ab8d1fd78e63f91600d98cfe2",
 "f-near.js": "0c43e557e3a53439b20b30d74be22e17f4619326761f86dfc2fb8b5ccde3afb3",
 "f-net.js": "8cab325349131f407b69651a9ac1cc0e991d58491d768c3b64974888aa3d3a61",
 "f-next.js": "479600020b42234122d4653129ef6b334e1377d16a55391ad4fee91162b092e1",
 "f-onboard.js": "edb6d7ee2c4949510d5f4896d142c5521aa0cdf483a191660d6172596072f94c",
 "f-pass.js": "64b08d3e4432b0d653ce98328f3f63f264912ab628efd912be00d4295c3cf9e0",
 "f-passport.js": "428f6aa19ed046424ddd23eb2432bb1d8c4b0d242747e915ea73f963cacdc187",
 "f-people.js": "5d2987014f26d19aa899fdc897fef90723a04db930c3a3f3f7c82284e16fce10",
 "f-phrase.js": "6ece7b234a9ee68e8bccd72df764aeffaff37275ec8d801cb466939b3690781b",
 "f-pick.js": "e6f23f26fa9066fea7dc757d222654ed174c5515e1e0574180eb1e9b7332c3ee",
 "f-planb.js": "13b54e9a0ba8ec466ffa83d8e6b6b49d9e603291aacc10b699452d5fec495494",
 "f-privacy.js": "e260cb99fb0cfe3626296ad2c24833423b4272a68872c418fbffd47592520363",
 "f-rehearse.js": "026b84418f328f9e31ecf2d15a3d73f8bb5a6c2205100c84e6c737356f5da4d6",
 "f-report.js": "0c5524177da4a990a29e02d9ab0e6a57078cac2b71a54158da935a58c3092d11",
 "f-say.js": "1c0340bc230ceebe65d96c3df0f391e9d7d2d7d8ae8271fe4360525f83adaddb",
 "f-seats.js": "44fe0dbd4fbb0620ccc8c58a4ae0e18338d09986f79728a2c2b5c1b03023d0c8",
 "f-secure.js": "e4432574ddfe19e23374aa9a715d620d9a89da97b3c064a3c8ee66424501a967",
 "f-server.js": "d997d552ffe60a612e39b8a05b3ee29b8e871ffa699189d69512273d52ef13ba",
 "f-smart.js": "c6e53ec015904ee3789b7de4ae14f13b28c41e5db45c20d073f689c548bae3fa",
 "f-start.js": "59425d29f3acd79c284f134d99047c1cd2b942255d0be32e3675fabfe82b9c4f",
 "f-swipe.js": "cc7050f351b997232356de26ab67f829f962a22de49d4226efe901fc0a1f5eae",
 "f-sync.js": "0c440a83d525082601ebe0a4a28f39423b58298c5795e511e81b5eabe5057912",
 "f-sys.js": "b6a9f4523936c68b6aae48c3f16d8e02b709e11aae49b867010a90830f98d4d6",
 "f-times.js": "22c32bf24083f5ee2114d1f8c8cfa74a6a928acb23d39663aa62ea0daf2d6558",
 "f-today.js": "1b46b9d3e3dff8e5173f84c9c141a1882144983aaabaacc1c7dcb67a517138c5",
 "f-tools.js": "e87d313c90082cefce66970aebf7a074a2426799ffc3f0f4a80c243050c4f035",
 "f-tripgen.js": "789d0a21dd74277e26bddab900fe4fbb1ce678fba15767072b527e3c2749a07a",
 "f-turn.js": "c9c071a88917757960d2440cefb266b803cb7dbbfa36fcf8a0fb16de466bb543",
 "f-update.js": "918ca3d591d0afe777facc5ac806499c8e5fdde176bf1ba5b9818fb32100591d",
 "f-weather.js": "bc74fe0815745197a0f88c5ab5f0b41ddb0ea3d7a7986a6ea3c2b1655c899c5c",
 "f-web.js": "7fec1a5b72d586e028ffcba192db9779d5a3bf889137c45da06ccd2239fac874",
 "f-win.js": "174c33d05085a0633995adc9953422bd04bc1dd942a50befbd98f0659c43c264",
 "f-wish.js": "fd37d30a7e8dea4262cfc320dda363f68f51b52732a64d549de4eb04737f832d",
 "f-wizard.js": "1d2d2f9ea274ad53fe719dcf069ff19a175a3d5be1a32c360a62ff8601bc4bdf",
 "files.js": "167f1d0619018becbbb63b2f2a06468b3658da57dd424dd26e2165974340a08c",
 "fonts/archivo.woff2": "6bfc889db9c719a12d301168c98520a888b2f43c8ac7986ce4b3221d2131bd66",
 "fonts/greek.woff2": "15dbe35dfe184bee67416cdd560cf03512a706677f63f93e3124081dff1619e6",
 "i18n-de.js": "fc42cd5aa4476b0ddc6195605a05ce6dd084a14da80a6e7f09b5d8ec918d8926",
 "i18n-es.js": "d165bdcbf9c8db83a8bc07486dcac777358643cc12a01b49cfabbeb5bd970775",
 "i18n-it.js": "4cab53b6fac5fade10db7c747533648ae5d95523050b083412f0d2025d437a42",
 "i18n.js": "8f79ae0a6111c5c05b5d7198ed323c10d73e1339296bed774b65f3527882ef03",
 "index.html": "34bccb7fc7c66ef6de2c55df804da9df7cd82dcf7a4b2f414cea7cdef762abdb",
 "interests.js": "b36effd3d93c9d06c44f1ca3810eb7db38da2164d06ca308e9807f6a31ecd0c4",
 "lib/jsQR.js": "bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859",
 "lib/maplibre-gl.css": "ab1e70d59ec40465bae7e7030da2f3ccf28133fd502e62bd598eefbadfd7a732",
 "lib/maplibre-gl.js": "e9981d3455ab05bc493f11b7ec16148d4445335722dc1f48effb8abccf896db9",
 "lib/opening_hours.LICENSE.txt": "996af0513df21f7496288951c41428a03c174e9e4a9d63665c57d670f845ccb1",
 "lib/opening_hours.min.js": "10ce2a4c6a137de146c02638f732a6bf5e4215fff533e98549d76696c83122df",
 "lib/pdf.min.js": "27fc2a057a00f92a4334ad06e17dbd7259912954e9fb7f76400bcca5fd190a9c",
 "lib/pdf.worker.min.js": "1baa1844c89c80a5b2797c916e75ab29254be46d8e9cb53cb6364d7aad84be36",
 "lib/qrcode.js": "18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780",
 "lib/secp256k1.js": "3c634f12acf108c6b11b9501083bb9dbd0eeafdd9855c9a1106d48e37eba3372",
 "library/index.json": "139260c2d189dfe5d765a9675e0d1a54ff4432e2c7f1cd92dea31df76f28524d",
 "library/trips/alps-lakes-8.trip.json": "059d79f0fe357456dfdf2be9445714e70ee0bdd2906397078687d75b85c9ee87",
 "library/trips/american-dream.trip.json": "1478c7df178c0c0d6370c80687fe39174714ad47e64f40d3cf0e4c197d309921",
 "library/trips/balkans-10.trip.json": "bdbcb1ebb5472f050e3629c9edf4e156c6cc083ed562e41c0d94bccc1333895e",
 "library/trips/balkans-rail-bus.trip.json": "1cd2b9222d39ba7f63ca9550fd58b48ffb5c1c621154c2cb45f44daf3176fef3",
 "library/trips/baltics-poland.trip.json": "99bd97d495395c5dd9f93d8be7792876481b2589d7ce17f75418ab2dde848ebc",
 "library/trips/central-europe-budget.trip.json": "0adda81aaa3acd93a858e1f167b7dc87b4791053d66260fecd5d645403aad685",
 "library/trips/classic-amsterdam-rome.trip.json": "569d0a2f020319cc6270ad54df3902d64621213077b31ebcfca9f8c903a986c0",
 "library/trips/discovereu-21.trip.json": "203b471fc0049978fd7167e6a92dd446ec77cf1f5811b664ec0c09e4d4f34985",
 "library/trips/discovereu-first.trip.json": "df16d1dc79a9e62aa5709a7975e488afbad51fb2a52ac8c3428fb80db44b3128",
 "library/trips/france-benelux.trip.json": "7f2f2d2b9d19c4af2a60b574723ab190b84fba13fe051d643276c235db70d900",
 "library/trips/iberia-10.trip.json": "a384c09b66d6339770886889b0df653972460fa3f695441f8123825a65b4dc0b",
 "library/trips/italy-highlights.trip.json": "5f4614718203bf3f80a17932ac3e32db2b10d115a5483365ee3c2efed58daa06",
 "library/trips/med-alps-14.trip.json": "186ac571681b60e9ba4c73d8c365e78bfaedf80fb8fc107d9638034a6a67bbc9",
 "library/trips/mediterranean-coast.trip.json": "eb6d2f9478fbd71f79c110ff42d87afe217837a2d5c29f20e660942ea5e3c706",
 "library/trips/scandinavia-10.trip.json": "64ca64287e776e42fc02f1eea83ec0e63c9a505d1f20e09528479ab8373d34e7",
 "library/trips/uk-ireland.trip.json": "a3595412eb0e61b02120bce07190acfd7850bef4112c18335e2926b71c492296",
 "map.js": "842e2f38fdc4cf66b8643414580745046cfafd2d978dc763bb39e587445fae62",
 "photos.js": "53c3dfa099f035ba905096b1a4eb99ebf1b90018b0583bd94204a1b0d77200ce",
 "rail-rules.js": "783389ec6ed6569ce3e44a379256b3014d7f6f120f8e97cc92c3d68df7f3ff02",
 "sources.js": "94fa14dd394fad530678ff07703c70f98e20452a8d233fd29af0d5b139e48144",
 "style.css": "e4b28703f95698943f52829c472d778f3740cb98d90ed312de72a1fc1cc6591c",
 "version.js": "9e51781d0c83bf9ec5ec0f776a78fcaf64a488bd5deee8fb05da5093c1e689c9",
 "manifest.webmanifest": "cea2af6b16451c0aa9d5fcb369cb823a9c8d2c80f5530020c8359f5ea5034226",
 "cal.html": "f7dc68b5ce4ddad9cc545f273ee6de33697e64ec8dd215e453ddcd832da82897",
 "icons/apple-180.png": "43f76d7838306133e763e5a104cc4303087fd3311fe8bbb7d4be2857b9192a2a",
 "icons/icon-192.png": "f0a55c11a7ef95126666c2413abcd434800fe9eb8696b4eb5c28f9fe1fcd9bd4",
 "icons/icon-512.png": "55b86e24ef4703eb388ffc1409eabf32d87c35492261b9a4b1ab8c48c98e8cf7",
 "icons/mask-512.png": "d3c35c9a7162cdc50368559ca5f2c54d56f1deb5cf232393127f33a57afaf146"
}; // path → SHA-256
const HOME = new URL('./', self.location).href,
  DIR = new URL(HOME).pathname,
  PRE = `tc-app|${DIR}|`,
  MINE = PRE + VERSION,
  NOTE = `tc-now|${DIR}`,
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
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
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

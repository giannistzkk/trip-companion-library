/* Trip Companion — service worker of the web app. Never part of the Android app: build-web.js writes it into the web build only.
   · the whole app is kept for use without internet, one cache per version: «tc-app|<folder>|<version>»
   · a new version is downloaded completely and checked (SHA-256 of every file) while the old one keeps working. Which version is shown
     is a note in the cache «tc-now|<folder>»; it changes only when the user taps «Ενημέρωση», even if the app was closed in between.
   · it deletes only its own caches of its own folder. The saved map (tc-map) and photos (tc-img) belong to the app and are not touched.
   · requests to other sites (map, times, weather, AI) do not pass through here. */
const VERSION = '0.5.10.3-627facf031',
  LABEL = '0.5.10.3',
  FILES = {
 "app.js": "c237b7c818cac4adc504d5962020fcb7674385b53c1fa515a8b20f0137e148e9",
 "borders.js": "3f0bbb857c3fd5f1c175a32371b295563b2f2a75b1e5795028015038efb2cf34",
 "docs.js": "7ea54b25d7e3c34fa088ae7053a9dfab55010e07ed3a0c00d3ba1f46b7d28db5",
 "f-ai.js": "d9f9d86663442774ab5eebc099e72523b435a9d34f4faf0d942f98a35d6bd90e",
 "f-alerts.js": "d9c1cb185c832a19fcd1ef5e129779e576eac60f80f799d1808fb50aca616a60",
 "f-ask.js": "ed59e5cb5f3f7ab62e76b4ebdc98f86244d8909c00def1bea58d9dcf0a399ff7",
 "f-autojr.js": "fa13b870018518808b52633920dec781dc60ef4fda5fe683e3a2ae507c046729",
 "f-booking.js": "abd75909671d8aa0e193b7373f572ea83cc8fce9873cf7182732726d3d6269ac",
 "f-cal.js": "1b801f313355adeaee44c76f87c9c64e5f1b9e0945f1119090e74c07b8727ace",
 "f-cam.js": "e6033d89520077eac42775c673c11b67d50a9fa0f6dc72ad46800dc1d0d7a436",
 "f-card.js": "b9ed4ab041034f434af537daba302e9da6945fc8468e526399352acd1f514d61",
 "f-change.js": "a635d8c1d6f5d83ddfaad93a099ab0765596cdd4048f2902d0397bc1bba21308",
 "f-check.js": "5c91a8d42a79a8eedae452450f695aed7dd5032626ad60940ac4c6af52993ada",
 "f-clock.js": "79c5edc5fad9c95eaddf10220db80caf03ef0b2529696116d3a89ac342472f71",
 "f-codes.js": "a8d2ebb465100bcf62fbfa75b5c81de7f33a3c2967091e0fb97a82fc24fa300a",
 "f-day.js": "8168a161781aa60edc9650d76f565b89dcf417b2e02f8bf658de59e7d53cdb6e",
 "f-depart.js": "a64df689f7a791457485f3b062feae36f227876fca3927a55ea787d2b42cbc5e",
 "f-docs.js": "2ff23e333e84ae3fdfba0f4a34457f5906ee1b1fa744d024f7f15c6d73dfb50d",
 "f-export.js": "8de100b668d5923054554d6028bbeed7740a726fd66893bd04c9add74ba4a176",
 "f-fill.js": "c7ea2e685ffcba4b32928d4679daec756b6d8699757235bb336b1a9a31498a3b",
 "f-focus.js": "fcead9f47f0fbdc0b3ea23bb2c78f78ad4fde3d6799f6becc3c2bad501de7a80",
 "f-forecast.js": "7875fb3b2b23ca5c5963e77852f736aa522eba56bc6b7e31bed58e8b69196eb1",
 "f-group.js": "1f43c71b2aa93b72acf6fa78f3d80245fdf83ad312d522065a2187bf957e3de3",
 "f-hours.js": "7ca2a8fc6675ef56d45e331af9a23ec692af709cdb9e98eacf9230f5b2214635",
 "f-hub.js": "06d12fef3e51c27f517d639115f310a52e097ccf944ac95ff7a6b2813029469f",
 "f-journal.js": "e6133b4c1d4393bbcd43723b2cc16aa3a8e60b04e36846f9b580b1a2558deb40",
 "f-library.js": "7597bc8d73afa4bf1cd82076b4c031104d4a6f77c256442a4d719357e49a2286",
 "f-likes.js": "bf6d703a3d15d61662d81bb93644af87a085dca02d302205864946eb1e6bf6e2",
 "f-live.js": "4020198bd714a6044b2d7552cd04ad0659bb4caadcf3560811daf049c7de9511",
 "f-maint.js": "da059c70bedb4823df5d171783411b5bad69c1c83748182908fdb593c3763b8a",
 "f-memories.js": "1258491565598391ef5168591ef207a854f70a1074e15de88b1037b8b64e71fd",
 "f-merge.js": "ab5b7406b4d5a4514386df9aa74578b8dc33a503171c24cdcd8c6449b5a6390a",
 "f-money.js": "6d22f57978c2392f982a8761d1881d3f9d40bc8eb0e832ca8b77c43abe801f6a",
 "f-motion.js": "1f485d07746eb67875d0c37422afaf71f24f0e0ab8d1fd78e63f91600d98cfe2",
 "f-near.js": "3ec3d69a3745e4ab483bec367d2233cebe66ba91f32d11b588402951948120fb",
 "f-net.js": "8cab325349131f407b69651a9ac1cc0e991d58491d768c3b64974888aa3d3a61",
 "f-next.js": "62a55bc38348b5e11f1b3df0e3b08181d2469b9d2839066e4038af33313a5060",
 "f-onboard.js": "501a9536459f513a6a1947587de0904a80472b44346ec08d60327f3a001ecdb4",
 "f-pass.js": "579cbc5948bf0b0eba68675fa6f33c0ad35f447376cc14a1ce73ae9166789d4e",
 "f-passport.js": "c495bd16c1f60d2ccdc4d66c15058ad3913c2117fdbb5750ed9eaf55b0dc7a06",
 "f-people.js": "5d2987014f26d19aa899fdc897fef90723a04db930c3a3f3f7c82284e16fce10",
 "f-phrase.js": "81ed30ea245899b97cf6c541923d1411281ab5c7e27b9d8071dd38361486af9c",
 "f-pick.js": "e6f23f26fa9066fea7dc757d222654ed174c5515e1e0574180eb1e9b7332c3ee",
 "f-planb.js": "b327d9076bf66c02400c70a07882fae6d72028823980eec47f8844a23af79de8",
 "f-privacy.js": "e260cb99fb0cfe3626296ad2c24833423b4272a68872c418fbffd47592520363",
 "f-rehearse.js": "b2e76ab42a27aa7911625fc65f825b3f7a205db928dca61c8f214d3db1bfe989",
 "f-report.js": "0c5524177da4a990a29e02d9ab0e6a57078cac2b71a54158da935a58c3092d11",
 "f-say.js": "70a5ab654bbfb380348aaddb79e8ed4ef74921ca9288e58e76d3b63986d9189d",
 "f-seats.js": "b2c30d889f2fca6fca11b499b3372dee2e095d1fee4a7892e53745bcc5235d26",
 "f-secure.js": "e4432574ddfe19e23374aa9a715d620d9a89da97b3c064a3c8ee66424501a967",
 "f-server.js": "d997d552ffe60a612e39b8a05b3ee29b8e871ffa699189d69512273d52ef13ba",
 "f-smart.js": "19c8bd4a34671497916b92d3e2d79d248aacfde11cb3b3882cc7201d864a9aae",
 "f-start.js": "59425d29f3acd79c284f134d99047c1cd2b942255d0be32e3675fabfe82b9c4f",
 "f-swipe.js": "cc7050f351b997232356de26ab67f829f962a22de49d4226efe901fc0a1f5eae",
 "f-sync.js": "d6a5e371a9f6bd56f7e3951fc2f4790f0378e1e2093c3a71b2dae959a2882610",
 "f-sys.js": "3273b2f8f73ea9102f1cec6717f2ab9b0accf4b256f934310c9856fc88e71772",
 "f-times.js": "bb121999a952117bff942055f24a9a2d25cb7b3eaf0dc3c09610a247f985ef56",
 "f-today.js": "76a7d2439a8fb5e1a9a1692c312f6b070e9824b5379d1c9f57384791b1bb418f",
 "f-tools.js": "996808643f3e25f4b62b9b3225c9a593fa2c6b023ffdc17dbe453df5eaafaacf",
 "f-tripgen.js": "789d0a21dd74277e26bddab900fe4fbb1ce678fba15767072b527e3c2749a07a",
 "f-turn.js": "c9c071a88917757960d2440cefb266b803cb7dbbfa36fcf8a0fb16de466bb543",
 "f-update.js": "918ca3d591d0afe777facc5ac806499c8e5fdde176bf1ba5b9818fb32100591d",
 "f-weather.js": "9df7a01a884942e84f13ea5b3d843591ed35c5b4d8e052c0c48acec754f1211a",
 "f-web.js": "7fec1a5b72d586e028ffcba192db9779d5a3bf889137c45da06ccd2239fac874",
 "f-win.js": "174c33d05085a0633995adc9953422bd04bc1dd942a50befbd98f0659c43c264",
 "f-wish.js": "fd37d30a7e8dea4262cfc320dda363f68f51b52732a64d549de4eb04737f832d",
 "f-wizard.js": "1d2d2f9ea274ad53fe719dcf069ff19a175a3d5be1a32c360a62ff8601bc4bdf",
 "files.js": "7947ac6a90b4afbeae60d1269cf5d167cbfe3295f7e8cda1fc5952caff9d2167",
 "fonts/archivo.woff2": "6bfc889db9c719a12d301168c98520a888b2f43c8ac7986ce4b3221d2131bd66",
 "fonts/greek.woff2": "15dbe35dfe184bee67416cdd560cf03512a706677f63f93e3124081dff1619e6",
 "i18n-de.js": "030c0e92cf6da73fb68029a8de6774f528a499c2f22523df36576b39a67dcd10",
 "i18n-es.js": "40a00a3968332688f1459ab014a91d4258550e0743ff8b40bcf7379b48434c6d",
 "i18n-it.js": "cddf10eb6b415e68fe031afe4b23e4c1a4f49574fd7c4c39fd87abacf697029a",
 "i18n.js": "a93ba9ebb7aa9fe3b9c8215785e795ea2c71ad9a07732f3e5914dfa5a4c60b45",
 "index.html": "6532c6192b7fbd688b25d7438b0fa4da712fe67df89468c02779f2bb0494eedd",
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
 "map.js": "a3203afc5a157dd83dab3293741ca027ebf8275d7b44f1bf3e154f6d11f7ce59",
 "photos.js": "53c3dfa099f035ba905096b1a4eb99ebf1b90018b0583bd94204a1b0d77200ce",
 "rail-rules.js": "783389ec6ed6569ce3e44a379256b3014d7f6f120f8e97cc92c3d68df7f3ff02",
 "sources.js": "94fa14dd394fad530678ff07703c70f98e20452a8d233fd29af0d5b139e48144",
 "style.css": "371d673765917343be65ed88442adf03283375f6b3090610bb1dbb5efb0fc461",
 "version.js": "69fefeda072493befe1760f06a7a5d9e5fd7f1f55e9fbac740108af9e2a51e3d",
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

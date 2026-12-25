/* Trip Companion — service worker of the web app. Never part of the Android app: build-web.js writes it into the web build only.
   · the whole app is kept for use without internet, one cache per version: «tc-app|<folder>|<version>»
   · a new version is downloaded completely and checked (SHA-256 of every file) while the old one keeps working. Which version is shown
     is a note in the cache «tc-now|<folder>»; it changes only when the user taps «Ενημέρωση», even if the app was closed in between.
   · it deletes only its own caches of its own folder. The saved map (tc-map) and photos (tc-img) belong to the app and are not touched.
   · requests to other sites (map, times, weather, AI) do not pass through here. */
const VERSION = '0.5.7.2-5363454fae',
  LABEL = '0.5.7.2',
  FILES = {
 "app.js": "ac34ff6f4fedd71cd1c04f3684752dff2e666c2c5947efd928d42de2476c63e6",
 "borders.js": "3f0bbb857c3fd5f1c175a32371b295563b2f2a75b1e5795028015038efb2cf34",
 "docs.js": "d533f47e71d33df06d036bd2f3672b7871a25526515466d4917b3ff64dc2a50a",
 "f-ai.js": "7e4ae20267eaeaf35c30cdae612fd30758ba57de1326ab0a35e5305a571bfa5d",
 "f-alerts.js": "df0528561338c8bc65f3603d153495d1c2916f458d8aab7de1d6e0829c07cfe1",
 "f-ask.js": "01e7e83904864076d5485544142767556661fbe7463e26e7213eae92eb77207a",
 "f-autojr.js": "b89ad5b4493affa0c7d453de1b7b28090b54bce10e1511177857fcda4baccc64",
 "f-booking.js": "e58874d49c7db626e4e059ee54033d9ea547d87bcd15c518486e89ea02ec92a0",
 "f-cal.js": "fffad89c9ece2692b4a60af9122b037a882209e14c2260573414210f26444cf4",
 "f-cam.js": "748422435805e4ae3b9315313c7d40628bcc6058190754f26024c41506e44e92",
 "f-card.js": "ff8d5c5ade209a9fc7a741386ca9a08c24324e2d180b44f0e9341a16583abe16",
 "f-change.js": "b32b4ab8c81b2fd283f2a53fa0b0de0d3044993858ade004c6889d44eb53daf5",
 "f-check.js": "dabb92256e2023b3673dacae46b4327bf3773061d8ada8d4c70a36b0cd07b926",
 "f-clock.js": "f9d3b5df41bae482edc66f9238e13745f4ca1b90bea9127730a08156146ddb25",
 "f-day.js": "0b2ac6a8614a4a047a585c0a6af8b777d52f33505e29978c42b390d48b97b731",
 "f-depart.js": "6686507bfd43e8e19255c5541002dfdc56e4d0c1facbd2c3e19cf845a3940bef",
 "f-docs.js": "1f7c7aea52c4d68d550eeffb70af46ca08974e69748fa7ecf2b0e0ac55d7c4fc",
 "f-export.js": "a9da30fc0c0deba2e6d649858bc8cae6e7c0443de0947120de0fa5a4b6ef131a",
 "f-fill.js": "47bc96c5664839bb0612f9a584db76ca674a2984e5ec009a8084ea90e807e99e",
 "f-focus.js": "10e2d974029c9f83488729c1b435b99b0e50729de69e1f113aa78df57936140c",
 "f-forecast.js": "92ae6f81602d0b103364ec78de6f40e613c6b840414e1f974e491c64695fda9b",
 "f-group.js": "b569a35e6b01e51040846a65b521d56ec4a7485e2a9cd020d42ccc80ffbb3ca1",
 "f-hours.js": "a502f86c3a6f12ab939a47fb0f6637ca41b0f27bce411455a8a24115cf3ff280",
 "f-hub.js": "9f51f7c61dec7df247288cf1cf2d9612fd9e1bd91eae1517eea3bc84e94da605",
 "f-journal.js": "187338d205873285b1ee8066aa313e40b7a4e69b9bc7dffdc34c2af7c44728ea",
 "f-library.js": "f10ca00f950901ac8543253d356bdb76048942ea4e189798922e6e167ae25227",
 "f-likes.js": "bf6d703a3d15d61662d81bb93644af87a085dca02d302205864946eb1e6bf6e2",
 "f-live.js": "fa218a795af2258b30f4a1680813d46877854f7c902a5d192fe4e7806c7ffd74",
 "f-memories.js": "729b591fa5ac761ec05b962364f17912fe6cf790b851d27a5fa8dd4f6be7e5cd",
 "f-money.js": "9572b23b8ea65f931057ae6a3a09bec0b31eefbe7b2a4b287a68551f42420279",
 "f-motion.js": "4c1f57c6e02d9540d6df19688aef2db72a83a488df3e8c711de5cf045a9919ac",
 "f-near.js": "faf70e8336ff70bf8667f1f1cc545a6c47b6f0618660ed98db673196fec12766",
 "f-net.js": "1d8334f3dbe6d980f6effabe9025f32f4cb4369214f0385b16733c21d2bf05a7",
 "f-next.js": "cf59517fd5ada241a4b884aad6be0479c4c1d2e9a3060473149dfed6bc803e27",
 "f-onboard.js": "e4514d4eaa7aa4d09387427dd872401e5cf9aff79163217dee5bc5db4edb0723",
 "f-pass.js": "769865ee69ab554cc05e2d81d4b3d6f174b023762cb1fd47d6f68cf420abe948",
 "f-passport.js": "a1933e944e3fb8ea178f556218bc9eb52e4021d7a72b4b9296f9c9216e941b9a",
 "f-phrase.js": "6ece7b234a9ee68e8bccd72df764aeffaff37275ec8d801cb466939b3690781b",
 "f-pick.js": "f26acd1c961ea832487cf980dd5c461e23689c7eac031b0626cdbf00139e2034",
 "f-planb.js": "516031eb6de80359aab49e6472ed5d1271bbc90c22a2652e80610e612916eb65",
 "f-privacy.js": "8c321895443a5b0a60a0ed51cc4f81e83ee41bc65ed07c3e7f132c00f6aafe2f",
 "f-rehearse.js": "1c55491c62622b4c8b3e0699bdbcd00e0e4805132162845a520c112a3b164333",
 "f-report.js": "9f1d37f1762d367a790079a3d0b5c6f10f2b5f3431cb3614ef5c9b71b52d452c",
 "f-say.js": "8c28674c2b18d721f4d6ac5c96c84a18b05fb6f9fd9a98847c77b180ae3f4e4b",
 "f-seats.js": "6a64f4a147a7d0334be3d4e72992eca930bd3ff93a67f734168887b3e573b5cd",
 "f-secure.js": "348621867f67eb48915b65d7d4a84417459e7c952bed1b530e839482b9b3ea98",
 "f-smart.js": "b2567387129815e37bdfd23614502f40d920ec15e8769ea99002648435cb7bef",
 "f-start.js": "84ebed65122946a71708d57804ab3e935ff5d774c1594cc74912cd645b78d6d5",
 "f-swipe.js": "cc7050f351b997232356de26ab67f829f962a22de49d4226efe901fc0a1f5eae",
 "f-sync.js": "a1cc8d13498c346733b8852913b67ccdcbdeb52823472bf311214dba4d48b765",
 "f-sys.js": "24b41bf112c1f4fd1604e6e488b5a08fe4fe5de730cc806b9a504a4dbf413567",
 "f-times.js": "90d464bb749d2d505f17ee0081850c676e81d5c7b585a2a45e0c8ccb09f93151",
 "f-today.js": "308a1e7d6e7adbb5c249546eb83d478e97d54d90a0cb14f60250985e15a114fa",
 "f-tools.js": "2b30801123b2a6560e685a95a3375066520d534b703ced13dab2acde4a6f0a71",
 "f-tripgen.js": "21fb68adaf59194b26422f6ceb2e26668e58c3c3630c05eb4a2e2049bc22258f",
 "f-weather.js": "b1d95c1814091a07d46a3bbdf44b4b639293e1e71bb2644819ea49620bfab8ba",
 "f-web.js": "de22d89e22ac7bb71cfb4ae4337d096dca9c4c66ee4d81b127ab1125d53e2778",
 "f-wish.js": "e7d316d8bd18106dfa0b79085eaae8186379922c15f9e76fc5f4e0e03b451673",
 "f-wizard.js": "6354b016e385acb79077085b4a096376c988402ee1cf7a0e6efeb542a1140e9e",
 "files.js": "3f70f23f8896eda74cb76a22c66411169f0fe0db341861562e12ec149ffa80cb",
 "fonts/archivo.woff2": "6bfc889db9c719a12d301168c98520a888b2f43c8ac7986ce4b3221d2131bd66",
 "fonts/greek.woff2": "15dbe35dfe184bee67416cdd560cf03512a706677f63f93e3124081dff1619e6",
 "i18n-de.js": "dd649a05f61cc4c5d180e5ff03db0d971b60c098a2fbb8c1d335015f27149099",
 "i18n-es.js": "1707a61be64ddec097df9654c4fa676e522a2bd5241a25c36e94fb10cfe7c22f",
 "i18n-it.js": "55c149798fa037ebcc9fdaed88963800f13def06d2d74de3a2289dd6d974b7a0",
 "i18n.js": "c92935bf7b77d8037de8f9df4f9107630263a868784d140ffdead7476c34680c",
 "index.html": "c7600f4f23daf6bc8ce44485522fab6029385300641201747ff78ea3baf5f909",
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
 "map.js": "b738baae1e998b8e222249a1491142e950f4bb8c07c49136e97939403fcd84ad",
 "photos.js": "53c3dfa099f035ba905096b1a4eb99ebf1b90018b0583bd94204a1b0d77200ce",
 "rail-rules.js": "783389ec6ed6569ce3e44a379256b3014d7f6f120f8e97cc92c3d68df7f3ff02",
 "style.css": "2b57e3ee55f9b6d620c2d0334af5205bf66cfb025e1335d1622cd7aec7d729a1",
 "version.js": "276b7aa95680d844bd6d9302642685cb7fdf909f71ef3f8c1849664986f3da92",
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

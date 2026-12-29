/* Dromolo — service worker of the web app. Never part of the Android app: build-web.js writes it into the web build only.
   · the whole app is kept for use without internet, one cache per version: «tc-app|<folder>|<version>»
   · a new version is downloaded completely and checked (SHA-256 of every file) while the old one keeps working. Which version is shown
     is a note in the cache «tc-now|<folder>»; it changes only when the user taps «Ενημέρωση», even if the app was closed in between.
   · it deletes only its own caches of its own folder. The saved map (tc-map) and photos (tc-img) belong to the app and are not touched.
   · requests to other sites (map, times, weather, AI) do not pass through here. */
const VERSION = '0.5.11-77482c33c4',
  LABEL = '0.5.11',
  FILES = {
 "app.js": "26808f020e8f03dbbe9157190166ec1acd20d5c2c497b5934b15d7bf50396626",
 "borders.js": "f0978a5165df1c1ce63e0ddd3c64bd2ac29124fd4b05f4d56f1503e5d395b1fb",
 "docs.js": "7ea54b25d7e3c34fa088ae7053a9dfab55010e07ed3a0c00d3ba1f46b7d28db5",
 "f-ai.js": "bda750324c8375a499ad99e27249182f14de063cc4e2654e962fc7577cc18885",
 "f-alerts.js": "ee7498b9a6197030f8c070f7f9641fb8da9634d7cbf4a10c1b99af4c8465bfcf",
 "f-ask.js": "8ebfecc54574661f9d4052177e03b5a4e44664077e865460942f1431dfadd0ce",
 "f-auto.js": "725caf6d03e5ddb7f8ea193362c96048bfa2797edbd0a5be91035f0d2b9af412",
 "f-autojr.js": "0dcf006ab106fae323506543173fdf8321b1d1600d97c31e049aa4b721b6bd50",
 "f-booking.js": "44b838cb44f3557bccdbcdddba225dcb9bb00b037dc7a728f4083f5705da4775",
 "f-cal.js": "231426311f0ec5f5e86f755c0a28a4dac32d10578fd0a606a1ef98dc98e99c2f",
 "f-cam.js": "d498c128a47183074c4e2980fa479bf095a3ecc84b93ae5a58080609cabba048",
 "f-card.js": "1a91bb5f6096d866d3cc17d41d4ec0fadf942b8046c59596c7d369baa6a90fdb",
 "f-change.js": "3778ef6d756e302c53f9f4e654ba2c579b5719d6bc1be066889c4dba35bf134f",
 "f-check.js": "3626a49c97d65d0937adbc0fd38e74735dcbdc4665d66ed1a43b45fdaea89145",
 "f-clock.js": "9d80db2bc1a9e7c9d8f1f899dc6d54fd048e8bb781a725d1eec7b35ed71a43f1",
 "f-codes.js": "bca436c5435e861fb4ad55f9c35c8e213f249fe2e6a06fad067fca556e52192d",
 "f-day.js": "5416e747a79fa2673b0decfccaad805580e404d3f2cf86d07724df139a122192",
 "f-depart.js": "6efe135ce48343d7ec7ffde6608b7aa57a946a32b707ce4f25f28c02f21f98db",
 "f-docs.js": "b212bd74c17f1a41d247f32fccc6b8b5922357fa4c39d9b3d0fafbd3f3e076b4",
 "f-export.js": "64d13ef9cb3e071a8e2934e67d1342f812f7901fb120a7da653ae8a92e619dea",
 "f-fill.js": "18e6855b065d167409b00798ec03b9a4f116b236d67308069f411f5389cfc4a3",
 "f-flag.js": "4d812e19bb09d2e2fd46beeb5e3a8821c6f6ec10e37bfb9f8d88cf3141bd08d2",
 "f-focus.js": "a31a2f64d7966d64306bf64a6be5283d9337c4b7d14e012573ee551a8ae12035",
 "f-fold.js": "2c3ca59d6598834a5a1d65d16068ca31ebff843cbb6369e6558aaa14c4ce8e70",
 "f-forecast.js": "21f7ef943a6b922facb84f7919fc22f560b05a5c9aa9e724cc48a17798ef2526",
 "f-group.js": "4e37322a72625a4b45f37933a53c9abbdd496859a799211cf8430411caae5a73",
 "f-help.js": "d884356bf8456763aeae28597bb0dabd64fadebaa90fc21de282df3d281e1a68",
 "f-hours.js": "71d78d6f54c42e494362264a62fbe6877c1a4dd82cddd168b69a6167aa385136",
 "f-hub.js": "5352c74770ec7fe260d38439838d53d93a6e37ee20e36bf8d2848b77ba50b0b3",
 "f-inapp.js": "db1235e05aa553f3e70f446f17a62d29cee5cef02020d1f9971854b1bb27b42b",
 "f-journal.js": "147043b1324f932527c821980d7959cd72b172a8b5330fc949305db3008d4628",
 "f-library.js": "b307133d124cfe86ff30d8874f90180121887a796036b1a399d22233fa7a9dbf",
 "f-likes.js": "8dd8c94fe36c94b971289f7d1f9c243191cf22aad1f65339cbe03f5041f2d9db",
 "f-live.js": "9e611ac5bea94d8db9f3fb14f62376eaa6acc1dfb85ba07741e550b98c8dbd83",
 "f-maint.js": "59e4b8d306ff0b424c34f933245dc2a550992a4736c51704ff15bd642274b023",
 "f-memories.js": "d68adff11614ca1074b3a2ee03ca86dfa9289a8c4f9357a61462db530027a2e2",
 "f-merge.js": "9e5d6b7316276e34d279749c984ef7ad8ff96e824b514bc8809c95c2f2496a3e",
 "f-money.js": "2c1e02de5cd9f41e8858602bc28be7a0c5633e99302962dec91ea14adab62361",
 "f-motion.js": "7b4dea793bec2c0031b49f4b44bd306be55317df7cd00bd59fe75a2daedecfd7",
 "f-move.js": "c156a9efb362287be7eb59fa898a8642253d7db405ff9e8fdc6b36ad9e6f9eae",
 "f-near.js": "ce22bdbe850d828527797a3c97b8f300e21fdedff25466da1edf4503ce7bd1da",
 "f-net.js": "abd70480de35c589e8686c69510e993e57b485c1327c031d0efc1242ed8479e9",
 "f-next.js": "91c25be4b5e720f20d50b2c8e8e39905e600994373c324556ecec25efd0d051e",
 "f-onboard.js": "8a2a93b98d79c383fb470b2237f3cc705bacd339f28fabd5cda449983f7f3134",
 "f-pass.js": "caf95efebcf2686c09ad45b97429781f688c4c4abb9f8857fb3b01933c18d155",
 "f-passport.js": "3ab2592e144ea6d32c46e2c042d722d893b1da8ad393adaa5a989664fc4c6936",
 "f-people.js": "1b246e130fb615dcc91e1fef6704978370f8a85d5af41861a12a97dee043edb4",
 "f-phrase.js": "3db2a64138f4beb94338f93ffbfb448d3c4cb635d53da3b67f3e95f9cf2215ed",
 "f-pick.js": "e69d64d6477fa642616b79f9ea8128d0360e9b63bb14d3311ffa71441e47a39f",
 "f-planb.js": "35dbaa858c7444772df63398d862609fe8e1a0f6f3da03dd825c7ccfdcecd059",
 "f-privacy.js": "572183169b9576db705fb808e4f6fc70632984caa8019d35c88cc8596d181866",
 "f-rehearse.js": "60322dc2a996856e76edcf18fbb25a5b024cc8c7b6d267676be6e5f7fba52068",
 "f-report.js": "78c406812f29ca3c9ee0ef601dae159291793054a17271946b63b79fc58e399e",
 "f-say.js": "0166e294a61672a973628aea27c4a5690d519df321a3ac2dc720e7d878dc89db",
 "f-seats.js": "85f9973f3097ac7a0c6c4d94ab2667483d9c3c0d7e080dbebd4bfd56ef46f6b2",
 "f-secure.js": "e73b5f4591e406dfa9dcf80f4283554beee1f814e576b66445e53fe475555bb0",
 "f-server.js": "f2b73fd7a6cdcde292d02d0240f51f084d05dadacc6761ac599a724a3b963394",
 "f-smart.js": "37bd25f5851e08ec20e709bd8c727e20c7289524ef2093b6bef9fda38a3f809d",
 "f-swipe.js": "67ee975866e9556fd53da1b274cfa17f953abfd1af05a6efb3f660a76bb8866b",
 "f-sync.js": "d86b89949d26bbdc607346ebe37ab67775ec0dc0761031ac6fff4212b871edc6",
 "f-sys.js": "f8407bef37415f31db5cd1b5c59dd6f93472bfc70f55b4f4cddd583ae6a60857",
 "f-times.js": "ae499cf2789d8f2a5ee87452ecc956af5686e8898bbcfe945fc5f6eb4539f3ca",
 "f-today.js": "9ea759ddec0447fba83e92a430209b91e60c6c9ae02dffa6a87749582b6e3a12",
 "f-tools.js": "d1e316ce6f8300db537c7b7a83473711ce55a6d2901e1ff7003a475b9adbe31f",
 "f-tripgen.js": "1bdfcde0f5dde13f0d6f3cd2337a1a10b85c2735985e291418287e96efedbc01",
 "f-turn.js": "7d7d5dedf9d9f149ba63ab7dec50e5581df98d810791392f0614772df7377bbd",
 "f-update.js": "9d657092cdec1eb7f0831e197acb02fc33d647da37aec6b6d7f26d29c117247c",
 "f-weather.js": "241d371a6ad0f877b2eb4e1ecbecb2354fa2b2e132bef2785320fe1e10816c18",
 "f-web.js": "0a14557792ae792dacc40c0092294d180ca2be0c8893d7883f23b207088a1400",
 "f-win.js": "1304c9139ab538d852ea9fca15d7a8794086becd1282ad291ed781fe6f56429b",
 "f-wish.js": "0e66042972c00638b8b9f3d75e2f528469e282274c88475369da5c3d07459abb",
 "f-wizard.js": "793e7e7ce82f7a1a3357633e81eb7081ea7cffcad4d1ab3e96e934ba2960f666",
 "files.js": "fdfd8b2e22111d7ba3d8dd97dd3c59f1e2872fb538b5c56fd5099214aa7a314b",
 "fonts/archivo.woff2": "6bfc889db9c719a12d301168c98520a888b2f43c8ac7986ce4b3221d2131bd66",
 "fonts/greek.woff2": "15dbe35dfe184bee67416cdd560cf03512a706677f63f93e3124081dff1619e6",
 "i18n-de.js": "d65186690f106821d4515edc62d508b5d833dc63ac7f92e15061ca905d5f527a",
 "i18n-es.js": "b224df2ef0c0936a0539aefe6d93a16a965534433fe45b7aa852cd4cd209100b",
 "i18n-it.js": "0ba17141a556e9a32dce8c5b35e257454de299e1551b543c2cd5bfaefae6f630",
 "i18n.js": "18a58760aa130d1db952657b27e73928ece010ac9c5430632d1aaa3285b8568f",
 "index.html": "1dfd1cf8d1bd39057651b878ecbc79cf9e1cdb0c5affd9f4afdcb9039b3a7916",
 "interests.js": "096d3c0a208b91a48f585f163b673b5a7847c5acc9add093c4be15c34e68ede2",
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
 "library/trips/american-dream.trip.json": "b0e0284f9da4775375a1afbcb76cdf298e7cb0647ec7176555dfbd2221faf615",
 "library/trips/balkans-10.trip.json": "bc5e5af69d6c14aa355c49df27e91f68a43b55348a1fe1766a02ce07ee473c28",
 "library/trips/balkans-rail-bus.trip.json": "1cd2b9222d39ba7f63ca9550fd58b48ffb5c1c621154c2cb45f44daf3176fef3",
 "library/trips/baltics-poland.trip.json": "99bd97d495395c5dd9f93d8be7792876481b2589d7ce17f75418ab2dde848ebc",
 "library/trips/central-europe-budget.trip.json": "0adda81aaa3acd93a858e1f167b7dc87b4791053d66260fecd5d645403aad685",
 "library/trips/classic-amsterdam-rome.trip.json": "569d0a2f020319cc6270ad54df3902d64621213077b31ebcfca9f8c903a986c0",
 "library/trips/discovereu-21.trip.json": "297ed1da5d9a5de4af3b4a60d9190af365578c8bf73f1329c65c480c87766277",
 "library/trips/discovereu-first.trip.json": "df16d1dc79a9e62aa5709a7975e488afbad51fb2a52ac8c3428fb80db44b3128",
 "library/trips/france-benelux.trip.json": "7f2f2d2b9d19c4af2a60b574723ab190b84fba13fe051d643276c235db70d900",
 "library/trips/iberia-10.trip.json": "a384c09b66d6339770886889b0df653972460fa3f695441f8123825a65b4dc0b",
 "library/trips/italy-highlights.trip.json": "5f4614718203bf3f80a17932ac3e32db2b10d115a5483365ee3c2efed58daa06",
 "library/trips/med-alps-14.trip.json": "04e7c6a96f057f2ebc4a23882dc1130f0a8d768181a2c7fac3eb97c4e1aa1129",
 "library/trips/mediterranean-coast.trip.json": "eb6d2f9478fbd71f79c110ff42d87afe217837a2d5c29f20e660942ea5e3c706",
 "library/trips/scandinavia-10.trip.json": "64ca64287e776e42fc02f1eea83ec0e63c9a505d1f20e09528479ab8373d34e7",
 "library/trips/uk-ireland.trip.json": "a3595412eb0e61b02120bce07190acfd7850bef4112c18335e2926b71c492296",
 "logo.js": "6dc4700c03ba3ae8602d9007b4aa14bb76eefd681c33297f1d0b3efb8b7402f5",
 "map.js": "1d4e9ae1120bbbead672391538aa933deceda669fff9b8d7f38060eb5a9de88f",
 "mapsketch.js": "d09d8c3f2ab1d429a556f48933dd5932c1f00673a2b6d977144605d8616c0caf",
 "photos.js": "8c69d8e0d2c12f2b489ec6f05f44f1c97c7ccb44de52880c805fc8e4ebca2851",
 "rail-rules.js": "68a1f5ddfc40f9b6ab9d37b41a9f5ef94d98d5cc97aa0e343ad90acce9a8d078",
 "sources.js": "c4b529a3d37ce8b74550a393be3886bdc75c72276291e5e469af6b2af5149183",
 "style.css": "e8e67a683dfa4ad4e616ffd072ed1630778144cc656c9d3817ff639341bba245",
 "version.js": "bb11628facd1bf97d0083575d001cf8435f9f25120f2a267b0131b87b9b624a2",
 "manifest.webmanifest": "cea2af6b16451c0aa9d5fcb369cb823a9c8d2c80f5530020c8359f5ea5034226",
 "cal.html": "9758ee1842c488b29ce30bfae7d528fe639366ef4fb060f412f2ac224eca7529",
 "icons/apple-180.png": "26e075537a66e824de0ed60999fac108793936a878b5ebc6dcbff1567ed3b22c",
 "icons/icon-192.png": "48e5ac3cf2c20b521106a936305c887b365bc68ffcdc80bfc7e728c599748d3a",
 "icons/icon-512.png": "c1fc5f48a434aaad96c02cb198dfe766c460fe38e6bfcf098df6780a33f61c38",
 "icons/mask-512.png": "e2b1090288cdcaf231d10a32353ca0499a037b670c538e30433c35e5fe2ffac3",
 "icons/tab-32.png": "d48e73a57b0329902173f6a90336b1a88550389dbfcb3495459bfbbc54cc1854"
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

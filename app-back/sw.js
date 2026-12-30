/* Dromolo — service worker of the web app. Never part of the Android app: build-web.js writes it into the web build only.
   · the whole app is kept for use without internet, one cache per version: «tc-app|<folder>|<version>»
   · a new version is downloaded completely and checked (SHA-256 of every file) while the old one keeps working. Which version is shown
     is a note in the cache «tc-now|<folder>»; it changes only when the user taps «Ενημέρωση», even if the app was closed in between.
   · it deletes only its own caches of its own folder. The saved map (tc-map) and photos (tc-img) belong to the app and are not touched.
   · «share» (Android, when the app is on the home screen): what another app gives is kept only here, in the cache «tc-share|<folder>», until the
     page has read it. It goes nowhere else, and the page deletes it at once (f-booking.js).
   · requests to other sites (map, times, weather, AI) do not pass through here. */
const VERSION = '0.5.12-1598e12e83',
  LABEL = '0.5.12',
  FILES = {
 "app.js": "e05df08b4bf80cb1627417b1add9672bf8d45069861eac6bfdb5f36dddfb9513",
 "borders.js": "f0978a5165df1c1ce63e0ddd3c64bd2ac29124fd4b05f4d56f1503e5d395b1fb",
 "docs.js": "1788772cdadc56b92b5041411768e6783cdfd0baf7da163fe3902a8e65869db3",
 "f-ai.js": "bda750324c8375a499ad99e27249182f14de063cc4e2654e962fc7577cc18885",
 "f-alerts.js": "557964f8b6a431429fea186c9c5b99095daf6e23ea60ee2a505de034bf643f7c",
 "f-ask.js": "2767d5c8e1c2b1af7e824ba52de701a00cb65f6873cd98ee45517de0c2a74591",
 "f-auto.js": "725caf6d03e5ddb7f8ea193362c96048bfa2797edbd0a5be91035f0d2b9af412",
 "f-autojr.js": "f0c3f77a501a634e8f9010ef80d334c3053073bc67fd4d0f8841b827d3237e81",
 "f-booking.js": "7ca704256a5d3b805f29d0907eea649608829c61e16eed3f9b0a4043da3b8fb4",
 "f-bookstay.js": "8ba223cae5cb899877a82a4a9b46b424e3d261687153f08d0a7ed1e811e5f2f1",
 "f-cal.js": "231426311f0ec5f5e86f755c0a28a4dac32d10578fd0a606a1ef98dc98e99c2f",
 "f-cam.js": "d498c128a47183074c4e2980fa479bf095a3ecc84b93ae5a58080609cabba048",
 "f-card.js": "1a91bb5f6096d866d3cc17d41d4ec0fadf942b8046c59596c7d369baa6a90fdb",
 "f-change.js": "257c2dc51df8f4edf9f54acc5226dbf34410a64d08386619076002627e84ca0f",
 "f-check.js": "bdea5ed2419600532bfb72c8f39a056675324d1ff854a12457c60abf7b2aa43e",
 "f-clock.js": "9d80db2bc1a9e7c9d8f1f899dc6d54fd048e8bb781a725d1eec7b35ed71a43f1",
 "f-codes.js": "bca436c5435e861fb4ad55f9c35c8e213f249fe2e6a06fad067fca556e52192d",
 "f-day.js": "5416e747a79fa2673b0decfccaad805580e404d3f2cf86d07724df139a122192",
 "f-depart.js": "6efe135ce48343d7ec7ffde6608b7aa57a946a32b707ce4f25f28c02f21f98db",
 "f-docs.js": "b212bd74c17f1a41d247f32fccc6b8b5922357fa4c39d9b3d0fafbd3f3e076b4",
 "f-export.js": "d33f0d6bb5bbb465a1a843dfda587582d83218b90a16dbb2f4b9da9980009cef",
 "f-fill.js": "18e6855b065d167409b00798ec03b9a4f116b236d67308069f411f5389cfc4a3",
 "f-flag.js": "4d812e19bb09d2e2fd46beeb5e3a8821c6f6ec10e37bfb9f8d88cf3141bd08d2",
 "f-focus.js": "a31a2f64d7966d64306bf64a6be5283d9337c4b7d14e012573ee551a8ae12035",
 "f-fold.js": "2c3ca59d6598834a5a1d65d16068ca31ebff843cbb6369e6558aaa14c4ce8e70",
 "f-forecast.js": "21f7ef943a6b922facb84f7919fc22f560b05a5c9aa9e724cc48a17798ef2526",
 "f-group.js": "4e37322a72625a4b45f37933a53c9abbdd496859a799211cf8430411caae5a73",
 "f-help.js": "d884356bf8456763aeae28597bb0dabd64fadebaa90fc21de282df3d281e1a68",
 "f-hours.js": "383056ced0480eed9c8df49cfe990c4191622fc26107d1000ce6e78ea17c1439",
 "f-hub.js": "10b0dd69479cd62a33ac8eaa44f4ec3041dd81bbd3420f1ff4a83e3e357c0b08",
 "f-inapp.js": "db1235e05aa553f3e70f446f17a62d29cee5cef02020d1f9971854b1bb27b42b",
 "f-journal.js": "147043b1324f932527c821980d7959cd72b172a8b5330fc949305db3008d4628",
 "f-library.js": "aa86d4f52cd8248bfb4599531d0c21dfd1a9fcb1e71d788e3566be8af6f34342",
 "f-likes.js": "8dd8c94fe36c94b971289f7d1f9c243191cf22aad1f65339cbe03f5041f2d9db",
 "f-live.js": "9e611ac5bea94d8db9f3fb14f62376eaa6acc1dfb85ba07741e550b98c8dbd83",
 "f-maint.js": "59e4b8d306ff0b424c34f933245dc2a550992a4736c51704ff15bd642274b023",
 "f-memories.js": "d68adff11614ca1074b3a2ee03ca86dfa9289a8c4f9357a61462db530027a2e2",
 "f-merge.js": "4744204fbcdbc12a60dc76d2007668790a4fc85e8a8d10c673d5a46483ad8cc5",
 "f-money.js": "2c1e02de5cd9f41e8858602bc28be7a0c5633e99302962dec91ea14adab62361",
 "f-motion.js": "7b4dea793bec2c0031b49f4b44bd306be55317df7cd00bd59fe75a2daedecfd7",
 "f-move.js": "c156a9efb362287be7eb59fa898a8642253d7db405ff9e8fdc6b36ad9e6f9eae",
 "f-near.js": "7a34d7d3cf14f8fdf6fd75845174df4fadf2ca1ec80f84f3d6388e2143e1bf3c",
 "f-net.js": "abd70480de35c589e8686c69510e993e57b485c1327c031d0efc1242ed8479e9",
 "f-next.js": "91c25be4b5e720f20d50b2c8e8e39905e600994373c324556ecec25efd0d051e",
 "f-onboard.js": "8a2a93b98d79c383fb470b2237f3cc705bacd339f28fabd5cda449983f7f3134",
 "f-pass.js": "642a971e480388bda16b3785d40e700abebaa108640f2dd30856522278e26cca",
 "f-passport.js": "3ab2592e144ea6d32c46e2c042d722d893b1da8ad393adaa5a989664fc4c6936",
 "f-people.js": "1b246e130fb615dcc91e1fef6704978370f8a85d5af41861a12a97dee043edb4",
 "f-phrase.js": "3db2a64138f4beb94338f93ffbfb448d3c4cb635d53da3b67f3e95f9cf2215ed",
 "f-pick.js": "ae68135a6f5d41fb4adbb8aad7a783ea4ad465c602b6c3e31d7c219937a0c2c6",
 "f-planb.js": "35dbaa858c7444772df63398d862609fe8e1a0f6f3da03dd825c7ccfdcecd059",
 "f-privacy.js": "c44e865046cbdfa236fe9efb39b0ce8e2d87d6b9696e700752b848dda22ddc9d",
 "f-rehearse.js": "60322dc2a996856e76edcf18fbb25a5b024cc8c7b6d267676be6e5f7fba52068",
 "f-report.js": "78c406812f29ca3c9ee0ef601dae159291793054a17271946b63b79fc58e399e",
 "f-say.js": "5929a3789120b71304bcdaaaeb402de80dcfdf43fcbbcca5c94116a35a26c350",
 "f-seats.js": "85f9973f3097ac7a0c6c4d94ab2667483d9c3c0d7e080dbebd4bfd56ef46f6b2",
 "f-secure.js": "e73b5f4591e406dfa9dcf80f4283554beee1f814e576b66445e53fe475555bb0",
 "f-server.js": "f2b73fd7a6cdcde292d02d0240f51f084d05dadacc6761ac599a724a3b963394",
 "f-smart.js": "37bd25f5851e08ec20e709bd8c727e20c7289524ef2093b6bef9fda38a3f809d",
 "f-spot.js": "029ec372927653a68a955cc12d4c5e42b97aa043cfb0784dfe2eccc277198dd5",
 "f-swipe.js": "67ee975866e9556fd53da1b274cfa17f953abfd1af05a6efb3f660a76bb8866b",
 "f-sync.js": "d86b89949d26bbdc607346ebe37ab67775ec0dc0761031ac6fff4212b871edc6",
 "f-sys.js": "f8407bef37415f31db5cd1b5c59dd6f93472bfc70f55b4f4cddd583ae6a60857",
 "f-times.js": "ae499cf2789d8f2a5ee87452ecc956af5686e8898bbcfe945fc5f6eb4539f3ca",
 "f-today.js": "de2287fc0f509db67d99a8b4f02e9623c170cf4604181297b5e98f2bb8961b19",
 "f-tools.js": "d1e316ce6f8300db537c7b7a83473711ce55a6d2901e1ff7003a475b9adbe31f",
 "f-tripgen.js": "1bdfcde0f5dde13f0d6f3cd2337a1a10b85c2735985e291418287e96efedbc01",
 "f-turn.js": "5d23ce036fdbc70472550adcd4d0ec3d2edb606a5e6d346a595425f45e31939f",
 "f-update.js": "9d657092cdec1eb7f0831e197acb02fc33d647da37aec6b6d7f26d29c117247c",
 "f-weather.js": "241d371a6ad0f877b2eb4e1ecbecb2354fa2b2e132bef2785320fe1e10816c18",
 "f-web.js": "0a14557792ae792dacc40c0092294d180ca2be0c8893d7883f23b207088a1400",
 "f-win.js": "1304c9139ab538d852ea9fca15d7a8794086becd1282ad291ed781fe6f56429b",
 "f-wish.js": "0e66042972c00638b8b9f3d75e2f528469e282274c88475369da5c3d07459abb",
 "f-wizard.js": "793e7e7ce82f7a1a3357633e81eb7081ea7cffcad4d1ab3e96e934ba2960f666",
 "f-words.js": "37ac66747982fea4f52b298c99609c1522240f23275edf1c5016d7413a5fc11d",
 "files.js": "fdfd8b2e22111d7ba3d8dd97dd3c59f1e2872fb538b5c56fd5099214aa7a314b",
 "fonts/archivo.woff2": "6bfc889db9c719a12d301168c98520a888b2f43c8ac7986ce4b3221d2131bd66",
 "fonts/greek.woff2": "15dbe35dfe184bee67416cdd560cf03512a706677f63f93e3124081dff1619e6",
 "i18n-de.js": "17f004ca5c23371dbe164e29de467112a164cf2d9e07467820aaca0f92a53d19",
 "i18n-es.js": "76bd54b40c38dff88177f2369924aeb35bcef5d698e8f412109c05b0ad2d2381",
 "i18n-it.js": "20d61fe4ef40c9035859dcda9365ad5956d8fb3f3d1f4dd510b51d022d88b9b1",
 "i18n.js": "a0d248536f812acf07f17824b1838a108a71deae0cebc15c2a0312aaef8099c9",
 "index.html": "4eeabb4c6a57f206e9a4d8ecdb7429bff1f5348fa3799e8f84404b3d1b304c1f",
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
 "library/index.json": "8474fbf7f988faf28df7eb9fffa0ee481a89783fecc0adcf8c7870af4e53ecc1",
 "library/lang/de.json": "8a0462133c8c855452248ab66ce8dc55dc32540fb80b747f83490be8f14a3b99",
 "library/lang/el.json": "62c7ce3541d4e9b158bbf4a3aed4dde95c5c7627df595138da5cef8a304137ee",
 "library/lang/en.json": "37c49c48b5c00ca9480577506e04f231a221d626304b7b89b2be24307bdd773d",
 "library/lang/es.json": "60e43011d4e983c892e97542121e992e05d35126d1d1d4f2ef5af75a6caa5c6c",
 "library/lang/it.json": "adabcd5b523855e3f46f48ac789a8bf27ce6d0cf022c244d95a21ec65e4be0da",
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
 "logo.js": "6dc4700c03ba3ae8602d9007b4aa14bb76eefd681c33297f1d0b3efb8b7402f5",
 "mail.js": "e4757d3a13fe956f84fc36191f3d8fafab95d5313b60b2993454ed814a91a525",
 "map.js": "a6ce246da11371a521e7164c58ec9edf081be9fc4592369846eeec763f6c98d5",
 "mapsketch.js": "d09d8c3f2ab1d429a556f48933dd5932c1f00673a2b6d977144605d8616c0caf",
 "photos.js": "8c69d8e0d2c12f2b489ec6f05f44f1c97c7ccb44de52880c805fc8e4ebca2851",
 "rail-rules.js": "68a1f5ddfc40f9b6ab9d37b41a9f5ef94d98d5cc97aa0e343ad90acce9a8d078",
 "sources.js": "c4b529a3d37ce8b74550a393be3886bdc75c72276291e5e469af6b2af5149183",
 "stay-read.js": "63466d09191b6239cb0f1426766b2c7626f78646221dda18c2c7c17edc9f03db",
 "style.css": "453c4c3f9475adfbb076a17c43aafb46c65b720650a2a7029d6e913993cae032",
 "version.js": "61b9c99724a13e8df449bf05314c866a5d9e2cad26a6891465433b22dfa04fc8",
 "manifest.webmanifest": "fd95f8d0c54609e27ec0ce54fbfccb14a00016b7c3c566a4b451b25fd4ed6a7e",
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
      await writeNote(VERSION); // ROLLBACK: shown at the next opening, without a tap
      shown = MINE;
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

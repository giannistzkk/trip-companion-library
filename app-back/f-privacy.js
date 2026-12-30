/* Dromolo — what leaves the phone, when and to whom (#privacy, from the settings).
   One list for the app and for the public page: library-src/privacy.js writes privacy.html in every language from sections(tr).
   When a module starts to use a new service, it is added here (tests/plan.js «privacy» compares the hosts in the code with HOSTS). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const ownTimes = () => !!window.TCServer?.own();
    // hosts the app talks to → the row that names them
    const HOSTS = {
      map: ['tiles.openfreemap.org', 'routing.openrailrouting.org', 'routing.openstreetmap.de', 'photon.komoot.io'],
      times: [], // the address is only in config.json (f-server.js)
      weather: ['api.open-meteo.com', 'archive-api.open-meteo.com'],
      wiki: ['en.wikipedia.org', 'commons.wikimedia.org', '{lang}.wikipedia.org'],
      osm: [
        // github-only {
        'overpass-api.de',
        // } github-only
        'overpass.kumi.systems', 'overpass.private.coffee', 'nominatim.openstreetmap.org'
      ],
      none: [
        'api.frankfurter.dev',
        'open.er-api.com',
        'raw.githubusercontent.com',
        // github-only {
        'api.github.com',
        // } github-only
        'dromolo-app.github.io'
      ],
      free: ['api.kilo.ai', 'oai.endpoints.kepler.ai.cloud.ovh.net'],
      key: ['generativelanguage.googleapis.com', 'openrouter.ai', 'api.groq.com'],
      group: ['relay.primal.net', 'relay.snort.social', 'relay.nostr.net']
    };
    // [heading, [[id, what, what leaves, to whom]…]]
    const sections = () => [
      [
        tr('Φεύγουν μόνα τους, όταν έχεις internet'),
        [
          [
            'map',
            tr('Χάρτης και διαδρομές'),
            tr('Ποια περιοχή βλέπεις, και τα σημεία όπου αρχίζει και τελειώνει κάθε διαδρομή.'),
            'OpenFreeMap · OpenRailRouting · FOSSGIS · Photon (komoot)'
          ],
          ...(ownTimes()
            ? [[
                'times',
                tr('Ώρες τρένων'),
                tr('Οι σταθμοί, η μέρα και η ώρα. Δεν γράφονται σε κανένα αρχείο.'),
                tr('Ο server μας, στην Oracle, στο Μιλάνο της Ιταλίας')
              ]]
            : window.TCServer?.shut()
              ? []
              : [['times', tr('Ώρες τρένων'), tr('Οι σταθμοί, η μέρα και η ώρα.'), 'Transitous']]
          ),
          ['weather', tr('Καιρός'), tr('Το σημείο κάθε πόλης και οι μέρες.'), 'Open-Meteo'],
          [
            'wiki',
            tr('Φωτογραφίες και αξιοθέατα'),
            tr('Τα ονόματα των μερών και σημεία της διαδρομής.'),
            'Wikipedia · Wikimedia Commons'
          ],
          [
            'osm',
            tr('Μαγαζιά, βρύσες, ωράρια'),
            tr('Το σημείο κάθε καταλύματος, το όνομα και το σημείο κάθε αξιοθέατου. Όταν ζητάς από τον βοηθό ένα μέρος, το σημείο του προγράμματος εκείνη την ώρα.'),
            'OpenStreetMap (Overpass, Nominatim)'
          ],
          [
            'none',
            window.TCPlat?.play ? tr('Ισοτιμίες, έτοιμα ταξίδια') : tr('Ισοτιμίες, έτοιμα ταξίδια, νέα έκδοση'),
            tr('Τίποτα δικό σου. Η εφαρμογή μόνο κατεβάζει.'),
            'Frankfurter · ExchangeRate-API · GitHub'
          ],
          ...(window.TCPlat?.web
            ? [
                [
                  'self',
                  tr('Η ίδια η εφαρμογή'),
                  tr('Κατεβαίνει σαν ιστοσελίδα. Τα ταξίδια σου δεν πηγαίνουν εκεί.'),
                  'GitHub Pages'
                ]
              ]
            : [])
        ]
      ],
      [
        tr('Μόνο αν το ζητήσεις'),
        [
          [
            'free',
            tr('AI χωρίς κλειδί'),
            tr(
              'Όσα γράφεις, και το πρόγραμμα: μέρες, πόλεις, στάσεις και ώρες. Τηλέφωνα, email, σύνδεσμοι, κωδικοί, PIN και κωδικοί Wi-Fi σβήνονται πριν φύγουν. Σε ρωτάμε την πρώτη φορά.'
            ),
            'Kilo · OVHcloud'
          ],
          [
            'key',
            tr('AI με δικό σου κλειδί'),
            tr(
              'Όλο το πρόγραμμα: μέρες, καταλύματα, ονόματα της παρέας, σύνολα εξόδων. Και όποια φωτογραφία ή κράτηση του δώσεις να διαβάσει.'
            ),
            'Google Gemini · OpenRouter · Groq'
          ],
          [
            'voice',
            tr('Μικρόφωνο'),
            tr('Η φωνή σου, στην αναγνώριση φωνής του κινητού. Σε εμάς δεν έρχεται.'),
            tr('Συνήθως Google')
          ],
          [
            'near',
            tr('«Βρες κάτι κοντά μου»'),
            tr('Η θέση σου εκείνη τη στιγμή, και όταν ρωτάς τον βοηθό για κάτι «κοντά μου». Σε όλα τα άλλα η θέση σου μένει στο κινητό.'),
            'OpenStreetMap (Overpass)'
          ],
          [
            'group',
            tr('Ζωντανή παρέα'),
            tr(
              'Το κοινό πρόγραμμα, έξοδα και σημειώσεις, κρυπτογραφημένα. Τα διαβάζει μόνο όποιος έχει την πρόσκληση.'
            ),
            tr('Δημόσιοι διακομιστές Nostr')
          ],
          [
            'share',
            tr('Κοινοποιήσεις, θέση σου στο SOS, αναφορές'),
            tr('Ό,τι βλέπεις πριν το στείλεις, σε όποιον διαλέξεις εσύ.'),
            ''
          ]
        ]
      ],
      [
        tr('Μένουν στο κινητό'),
        [
          [
            'phone',
            tr('Ταξίδια, έξοδα, έγγραφα, ημερολόγιο'),
            window.TCPlat?.web
              ? tr('Μόνο σε αυτή τη συσκευή. Αν διαγράψεις την εφαρμογή ή τα δεδομένα του browser, σβήνονται.')
              : tr('Δεν μπαίνουν στο αντίγραφο του Android στο Google Drive. Αν διαγράψεις την εφαρμογή, σβήνονται.'),
            ''
          ],
          [
            'lock',
            tr('Κλειδιά AI και κλειδωμένα έγγραφα'),
            window.TCPlat?.web
              ? ['gemini', 'openrouter', 'groq'].some(k => A.S.get('tc.' + k, ''))
                ? tr(
                    'Τα έγγραφα με PIN είναι κρυπτογραφημένα. Τα κλειδιά AI μένουν στη συσκευή χωρίς κρυπτογράφηση και δεν μπαίνουν ποτέ σε αντίγραφο ασφαλείας.'
                  )
                : tr(
                    'Κρυπτογραφημένα στον browser, λιγότερο δυνατά από την εφαρμογή Android: όποιος έχει το κινητό σου ξεκλείδωτο μπορεί να χρησιμοποιήσει τα κλειδιά AI. Δεν μπαίνουν ποτέ σε αντίγραφο ασφαλείας.'
                  )
              : tr('Κρυπτογραφημένα. Τα κλειδιά AI δεν μπαίνουν ποτέ σε αντίγραφο ασφαλείας.'),
            ''
          ],
          ['copy', tr('Αντίγραφο ασφαλείας'), tr('Ένα αρχείο που φτιάχνεις εσύ. Πηγαίνει μόνο όπου το βάλεις.'), '']
        ]
      ]
    ];
    const intro = () => [
      ownTimes()
        ? tr(
            'Δεν υπάρχει λογαριασμός, διαφήμιση ή μέτρηση χρήσης. Ο μόνος δικός μας server απαντά για δρομολόγια. Κρατά τη διεύθυνση IP σου στη μνήμη το πολύ 24 ώρες, μόνο για να μετρά πόσες ερωτήσεις κάνει.'
          )
        : tr('Δεν υπάρχει λογαριασμός, διαφήμιση ή μέτρηση χρήσης, και δεν έχουμε δικό μας διακομιστή.'),
      window.TCServer?.shut()
        ? tr('Για χάρτη, μέρη και καιρό η εφαρμογή ρωτά δωρεάν δημόσιες υπηρεσίες. Κάθε μία βλέπει, όπως κάθε site, τη διεύθυνση IP σου και όσα γράφονται εδώ.')
        : tr('Για ώρες, χάρτη και καιρό η εφαρμογή ρωτά δωρεάν δημόσιες υπηρεσίες. Κάθε μία βλέπει, όπως κάθε site, τη διεύθυνση IP σου και όσα γράφονται εδώ.')
    ];
    function draw() {
      const el = A.$('#privacybody');
      if (!el) return;
      const to = window.TCLinks?.mail;
      el.innerHTML = `<div class="pad" style="padding-top:0;padding-bottom:0">${intro()
        .map(p => `<p>${p}</p>`)
        .join('')}</div>${sections()
        .map(
          ([h, L]) =>
            `<div class="pad" style="padding-bottom:0"><h3 class="cap">${h}</h3></div><ul class="fnd prv">${L.map(([, t, w, who]) => `<li><b>${t}</b><p>${w}</p>${who ? `<small>${who}</small>` : ''}</li>`).join('')}</ul>`
        )
        .join(
          ''
        )}<div class="pad"><p class="muted">${tr('Θέση, κάμερα, μικρόφωνο και ειδοποιήσεις ζητούν άδεια μόνο όταν τα ανοίξεις.')}</p>${to ? `<p class="muted">${tr('Για ερωτήσεις')}: ${A.esc(to)}</p>` : ''}</div>`;
    }
    window.TCPrivacy = {sections, intro, HOSTS};
    return {
      init(api) {
        A = api;
      },
      views: {privacy: Object.assign(draw, {noTrip: true})}
    };
  })()
);

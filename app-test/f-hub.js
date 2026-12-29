/* Dromolo — every tool has one place and one clear name:
   · the «Tools» tab (#tools): three tools that help right now, then five categories by name only; each category is a page of its
     own (#g-train, #g-city…) where every tool has a line that explains it.
   · #settings: look, AI keys, notifications, GPS, backup, updates, checks.
   · the other tabs only get plain links where a tool belongs (pass check under the pass, group under the expenses).
   Plus the small motions: icons draw themselves, countdowns flip. All of it stops with reduced motion. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const I = {
      likes: 'M12 20l-7-7a4.5 4.5 0 0 1 7-5.6A4.5 4.5 0 0 1 19 13z',
      hours: 'M4 4h16v16H4zM12 8v4l3 2M4 8h2M18 8h2',
      next: 'M7 3h10a2 2 0 012 2v10H5V5a2 2 0 012-2zM5 11h14M8 19l-2 2M16 19l2 2M9 15h.01M15 15h.01',
      planb: 'M12 7v5l3 2M20.5 13A8.5 8.5 0 1118 6.3M21 3v4h-4',
      pass: 'M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM14 7v10',
      booking: 'M3 6h18v12H3zM3 6l9 7 9-7',
      docs: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
      phrases: 'M4 5h16v11H9l-5 4zM9 13l2.2-5 2.3 5M9.8 11.3h2.9',
      group:
        'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15.5 5.2a3 3 0 010 5.6M21 20c0-2.8-1.9-5.1-4.5-5.8',
      journal: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11',
      timeline: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4M15.5 9.5h.01',
      card: 'M12 3l2.4 6.3L21 12l-6.6 2.7L12 21l-2.4-6.3L3 12l6.6-2.7z',
      export: 'M12 15V3M7 8l5-5 5 5M4 15v6h16v-6',
      stats: 'M4 20V10M10 20V4M16 20v-7M2 20h20',
      wx: 'M7 18h10a4 4 0 00.6-7.95A6 6 0 006.2 11.1 3.5 3.5 0 007 18z',
      library: 'M4 4h4v16H4zM10 4h4v16h-4zM16 5.2l3.9 1-3.4 14.6-3.9-1z',
      ask: 'M4 5h16v11H9l-5 4z',
      onboard: 'M6 4h12v12H6zM6 10h12M9 20l-2 1M15 20l2 1M9 13h.01M15 13h.01M9 7h6',
      near: 'M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
      passport: 'M6 3h12v18H6zM12 13a3 3 0 100-6 3 3 0 000 6zM9 17h6',
      bingo: 'M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16',
      translate: 'M4 5h9M8.5 3v2M6 5c1 4 3.5 6.5 6 7.5M11 5c-1 4-3.5 6.5-6 7.5M13 21l4-9 4 9M14.5 18h5',
      memories: 'M4 6h12v12H4zM16 10l4-2v8l-4-2',
      times: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2M8 12.5l1.2 1.2',
      lists: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
      prep: 'M12 3v11M7 10l5 5 5-5M4 17v4h16v-4',
      check: 'M9 4H5v17h14V4h-4M9 3h6v3H9zM8.5 13l2.5 2.5 4.5-5',
      calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M9 15h6',
      seats: 'M7 4h6l1 9H8zM8 13l-1 4h11l-1-4h-3M9 17v4M16 17v4',
      rehearse: 'M4 5h16v14H4zM10 9l5 3-5 3z'
    };
    // key → name, what it does
    const T = () => ({
      next: [tr('Επόμενο τρένο'), tr('Πότε και από πού φεύγει, πώς πας στον σταθμό, αν προλαβαίνεις.')],
      times: [tr('Ισχύουν οι ώρες μου;'), window.TCServer.shut() ? tr('Η επίσημη σελίδα για κάθε τρένο σου.') : tr('Αν ισχύουν ακόμα οι ώρες σου, και τι άλλαξε.')],
      calendar: [tr('Τρένα στο ημερολόγιο του κινητού'), tr('Κάθε αναχώρηση στο ημερολόγιο του κινητού, με υπενθύμιση.')],
      onboard: [tr('Μέσα στο τρένο'), window.TCServer.shut() ? tr('Πού είσαι στη διαδρομή, ειδοποίηση πριν κατέβεις, τι βλέπεις από το παράθυρο.') : tr('Επόμενες στάσεις, ειδοποίηση πριν κατέβεις, τι βλέπεις από το παράθυρο.')],
      planb: [tr('Έχασα το τρένο'), window.TCServer.shut() ? tr('Ή καθυστερεί: τι αλλάζει στο πρόγραμμα, αποζημίωση.') : tr('Ή καθυστερεί: τα επόμενα τρένα, τι αλλάζει στο πρόγραμμα, αποζημίωση.')],
      pass: [tr('Τι καλύπτει το πάσο μου'), tr('Ποια τρένα θέλουν κράτηση θέσης και ποια δεν καλύπτονται.')],
      likes: [tr('Τι μου αρέσει'), tr('Για τις προτάσεις: μουσεία, φύση, φαγητό…')],
      hours: [tr('Είναι ανοιχτό;'), tr('Αν είναι ανοιχτό την ώρα που θα πας.')],
      near: [tr('Βρες κάτι κοντά μου'), tr('Φτηνό φαγητό, νερό, τουαλέτα, παγκάκι, φαρμακείο.')],
      phrases: [tr('Πες το στη γλώσσα τους'), tr('Δείξε τη φράση στη γλώσσα της χώρας· πρίζες, φιλοδώρημα, τηλέφωνα.')],
      translate: [tr('Διάβασε μια πινακίδα'), tr('Φωτογράφισε πινακίδα ή μενού και δες τι γράφει.')],
      wx: [tr('Καιρός'), tr('Πρόγνωση για κάθε μέρα και πόλη του ταξιδιού.')],
      docs: [tr('Εισιτήρια και έγγραφα'), tr('Εισιτήρια, κρατήσεις, ταυτότητα. Ανοίγουν χωρίς internet.')],
      booking: [tr('Βάλε κράτηση από email'), tr('Δώσε το PDF ή το email και μπαίνει μόνη της στο πρόγραμμα.')],
      check: [tr('Τι μπορεί να πάει στραβά'), tr('Έλεγχος πλάνου: ανταποκρίσεις, κρατήσεις, ώρες.')],
      seats: [tr('Κλείσε θέση στα τρένα'), tr('Τι θέλει κάθε τρένο, κωδικός, βαγόνι και θέση.')],
      rehearse: [tr('Κάνε πρόβα το ταξίδι'), tr('Ζήσε μια μέρα από πριν, με ψεύτικη ώρα.')],
      lists: [tr('Τι να ετοιμάσω'), tr('Προετοιμασία, σακίδιο, τι κάνεις κάθε βράδυ.')],
      prep: [tr('Έτοιμο χωρίς internet'), tr('Κατέβασε χάρτη, στάσεις και μέρη με ένα κουμπί.')],
      group: [tr('Παρέα'), tr('Ζωντανός συγχρονισμός, κοινά έξοδα, ψηφοφορίες.')],
      export: [tr('Μοίρασέ το'), tr('Το ταξίδι σε PDF, αρχείο ή κείμενο.')],
      journal: [tr('Το ημερολόγιό μου'), tr('Δυο λόγια και φωτογραφίες για κάθε μέρα.')],
      timeline: [tr('Οι φωτογραφίες ανά μέρα'), tr('Οι φωτογραφίες σου μπαίνουν μόνες τους στη σωστή μέρα.')],
      card: [tr('Εικόνα για stories'), tr('Το ταξίδι σου σε μία εικόνα για Instagram ή X.')],
      memories: [tr('Βίντεο και άλμπουμ'), tr('Βίντεο με μουσική και άλμπουμ PDF από τις φωτογραφίες.')],
      passport: [tr('Σφραγίδες'), tr('Μια σφραγίδα για κάθε χώρα και 13 επιτεύγματα.')],
      bingo: [tr('Bingo της πόλης'), tr('Εννιά πράγματα να βρεις σε κάθε πόλη.')],
      stats: [tr('Το ταξίδι σε αριθμούς'), tr('Χιλιόμετρα, χώρες, CO₂ σε σχέση με το αεροπλάνο.')],
      library: [tr('Έτοιμα ταξίδια'), tr('Διαδρομές Interrail για να ξεκινήσεις.')],
      ask: [tr('Βοηθός AI'), tr('Ρώτα ό,τι θέλεις για το ταξίδι ή ζήτα αλλαγή στο πρόγραμμα.')]
    });
    // other words for the same thing (the old names of the tools too): the search finds a tool by any of them, in Greek and in the language of the app
    const ALSO = () => ({
      next: tr('σταθμός αναχώρηση πλατφόρμα αποβάθρα πότε φεύγω δρομολόγιο'),
      times: tr('ώρες τρένων δρομολόγια έλεγχος άλλαξε η ώρα'),
      calendar: tr('ημερολόγιο Google calendar υπενθύμιση'),
      onboard: tr('στάσεις κατεβαίνω πού είμαι παράθυρο αξιοθέατα'),
      planb: tr('έχασα χάθηκε ακυρώθηκε καθυστέρηση επόμενα τρένα αποζημίωση απεργία'),
      pass: tr('έλεγχος πάσου interrail eurail συμπλήρωμα μέρες πάσου'),
      likes: tr('γούστα προτιμήσεις προτάσεις ενδιαφέροντα'),
      hours: tr('ωράρια ανοιχτά κλειστά μουσεία πότε ανοίγει κλείνει'),
      near: tr('κοντά μου τουαλέτα WC φαγητό πεινάω νερό βρύση σούπερ μάρκετ καφές φαρμακείο παγκάκι'),
      phrases: tr('φράσεις μιλάω γλώσσα ευχαριστώ πρίζα φιλοδώρημα τηλέφωνα χώρας'),
      translate: tr('μετάφραση μεταφραστής πινακίδα μενού κάμερα'),
      wx: tr('καιρός βροχή θερμοκρασία πρόγνωση ομπρέλα'),
      docs: tr('έγγραφα εισιτήρια διαβατήριο ταυτότητα PDF PIN ασφάλιση'),
      booking: tr('κράτηση email PDF επιβεβαίωση εισαγωγή'),
      check: tr('έλεγχος πλάνου λάθη προβλήματα ανταπόκριση'),
      seats: tr('κρατήσεις θέσεων κράτηση θέση βαγόνι'),
      rehearse: tr('πρόβα δοκιμή προσομοίωση ψεύτικη ώρα'),
      lists: tr('λίστες σακίδιο βαλίτσα τι να πάρω προετοιμασία'),
      prep: tr('χωρίς internet offline κατέβασε χάρτη χωρίς σήμα'),
      group: tr('παρέα φίλοι κοινά έξοδα ποιος χρωστάει ψηφοφορία πρόσκληση QR'),
      export: tr('εκτύπωση PDF κοινοποίηση στείλε αρχείο εξαγωγή'),
      journal: tr('ημερολόγιο σημειώσεις γράψε αναμνήσεις'),
      timeline: tr('χρονολόγιο φωτογραφίες'),
      card: tr('instagram story εικόνα μοιράσου'),
      memories: tr('βίντεο μουσική άλμπουμ'),
      passport: tr('σφραγίδες χώρες επιτεύγματα'),
      bingo: tr('παιχνίδι'),
      stats: tr('στατιστικά χιλιόμετρα CO2'),
      library: tr('έτοιμα ταξίδια ιδέες διαδρομές παραδείγματα'),
      ask: tr('βοηθός AI ρώτα ερώτηση αλλαγή προγράμματος chat')
    });
    // the tabs and the settings, for the search: address, name, what it is, other words
    const PLACES = () => [
      ['#sos', 'SOS', tr('Τηλέφωνο έκτακτης ανάγκης, πρεσβείες, η διεύθυνσή σου.'), tr('βοήθεια ανάγκη αστυνομία ασθενοφόρο γιατρός νοσοκομείο πρεσβεία έχασα διαβατήριο με έκλεψαν')],
      ['#money', tr('Έξοδα'), tr('Τι ξόδεψες, ποιος χρωστάει, μετατροπή νομίσματος.'), tr('συνάλλαγμα ισοτιμία νόμισμα μετατροπή ευρώ λεφτά χρήματα budget απόδειξη')],
      ['#map', tr('Χάρτης'), tr('Η διαδρομή σου. Διάλεξε μέρα και πάτα μια γραμμή για να δεις από πού πού πας.'), tr('διαδρομή πού είμαι GPS')],
      ['#edit', tr('Επεξεργασία'), tr('Μέρες, καταλύματα, εισιτήρια, λίστες.'), tr('άλλαξε διόρθωσε πρόσθεσε μέρα κατάλυμα ξενοδοχείο')],
      ['#trips', tr('Τα ταξίδια μου'), tr('Άνοιξε άλλο ταξίδι ή φτιάξε νέο.'), tr('νέο ταξίδι διαγραφή ταξιδιού άλλο ταξίδι')],
      ['#alerts', tr('Ειδοποιήσεις'), tr('Τι σου θυμίζει, και πόση ώρα πριν.'), tr('ξυπνητήρι ξύπνημα υπενθύμιση ήχος')],
      ['#backup', tr('Αντίγραφο ασφαλείας'), tr('Όλα σε ένα αρχείο· επαναφορά σε αυτό ή σε άλλο κινητό.'), tr('νέο κινητό επαναφορά μεταφορά αποθήκευση backup')],
      ['#aikeys', tr('Δωρεάν AI'), tr('Ο βοηθός και τα νέα ταξίδια, χωρίς κλειδί. Δικό σου κλειδί: προαιρετικό.'), tr('κλειδί AI τεχνητή νοημοσύνη Gemini API key')],
      ['#settings', tr('Ρυθμίσεις'), tr('Γλώσσα, μέγεθος γραμμάτων, εμφάνιση, GPS.'), tr('γλώσσα γράμματα μεγάλα σκούρο ανοιχτό θέμα αντίθεση GPS ζωντανή μέρα')],
      ['#privacy', tr('Απόρρητο'), tr('Τι φεύγει από το κινητό, πότε και για πού.'), tr('δεδομένα ασφάλεια προσωπικά')],
      ['#status', tr('Κατάσταση υπηρεσιών'), tr('Ποιες δωρεάν υπηρεσίες απαντούν τώρα.'), tr('δεν δουλεύει σύνδεση')],
      ['#report', tr('Κάτι δεν πάει καλά'), tr('Γράψε τι έγινε και στείλ’ το. Βλέπεις πρώτα τι θα σταλεί.'), tr('αναφορά πρόβλημα λάθος σφάλμα επικοινωνία')]
    ];
    const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ');
    // «έχασα», «τουαλέτες», «Toiletten»: the beginning of a word is enough, and its ending may differ
    function find(q) {
      const W = fold(q).split(/[^\p{L}\d]+/u).filter(w => w.length > 1);
      if (!W.length) return [];
      const N = T(),
        S = ALSO(),
        L = Object.keys(N).filter(has).map(k => ['#' + k, N[k][0], N[k][1], S[k] || '', k]).concat(PLACES());
      const hit = (s, w) => {
        const stem = w.length > 6 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w;
        return fold(s).split(/[^\p{L}\d]+/u).some(x => x.startsWith(stem));
      };
      return L.map(x => ({x, n: W.every(w => hit(x[1], w)) ? 3 : W.every(w => hit(x[1] + ' ' + x[3], w)) ? 2 : W.every(w => hit(x.slice(1, 4).join(' '), w)) ? 1 : 0}))
        .filter(o => o.n)
        .sort((a, b) => b.n - a.n)
        .slice(0, 6)
        .map(({x}) => `<a class="tl" href="${x[0]}">${x[4] ? svg(x[4]) : '<i></i>'}<span><b>${A.esc(x[1])}</b><small>${A.esc(x[2])}</small></span></a>`);
    }
    window.TCHub = {find};
    const GROUPS = () => [
      ['train', tr('Στο τρένο'), 'next', ['next', 'times', 'calendar', 'seats', 'onboard', 'planb', 'pass']],
      ['city', tr('Στην πόλη'), 'near', ['hours', 'likes', 'near', 'phrases', 'translate', 'wx']],
      ['papers', tr('Εισιτήρια και προετοιμασία'), 'docs', ['check', 'rehearse', 'docs', 'booking', 'lists', 'prep']],
      ['friends', tr('Με την παρέα'), 'group', ['group', 'export']],
      ['fun', tr('Αναμνήσεις'), 'journal', ['journal', 'timeline', 'memories', 'card', 'passport', 'bingo', 'stats']]
    ];
    const has = k => k !== 'pass' || !!A.T?.pass;
    const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}" pathLength="1"/></svg>`;
    const tool = (k, note) => {
      const [l, d] = T()[k];
      return `<a class="tl" href="#${k}">${svg(k)}<span><b>${A.esc(l)}</b><small>${A.esc(d)}</small></span><i>${note || ''}</i></a>`;
    };
    // the three tools that fit this moment
    function now() {
      const D = A.T.days,
        t = A.today(),
        h = TCClock.date().getHours();
      if (!D.length || t < D[0].date) return ['rehearse', 'check', 'lists', 'prep'];
      if (t > D[D.length - 1].date) return ['memories', 'card', 'stats'];
      const N = window.TCX.find(x => x._test?.ends)?._test,
        x = N?.next()?.x;
      if (x && [x.d.date, TCTime.dateOf(x.di, x.ri)].includes(t) && (h < 21 || x.w - TCClock.now() < 4 * 36e5)) return ['onboard', 'planb', 'near'];
      return h >= 19 ? ['journal', 'lists', 'near'] : ['near', 'phrases', 'docs'];
    }
    function note(k) {
      if (A.over() && /^(prep|check|seats)$/.test(k)) return '';
      if (k === 'prep') {
        const r = A.S.get('tc.ready.' + A.curId, null);
        return r ? `<span data-ready${r.pc >= 100 ? ' class="okt"' : ''}>${r.pc}%</span>${r.pc >= 100 ? A.mark() : ''}` : '';
      }
      if (k === 'check') {
        const n = window.TCCheck?.state().bad;
        return n ? `<span class="over">${n}</span>` : '';
      }
      if (k === 'seats') return window.TCSeats?.pending().length || '';
      if (k === 'docs') return A.S.get('tc.docs.' + A.curId, []).length || '';
      return '';
    }
    function render() {
      const el = A.$('#toolsbody');
      if (!el || !A.T) return;
      const row = (h, l, ic, n = '', d = '') =>
        `<a class="gcat" href="${h}">${ic ? svg(ic) : ''}<span><b>${l}</b>${d ? `<small>${A.esc(d)}</small>` : ''}</span>${n ? `<i>${n}</i>` : ''}</a>`;
      // what is inside, in the names of its tools
      const inside = L =>
        L.filter(has)
          .slice(0, 3)
          .map(k => T()[k][0])
          .join(', ') + (L.filter(has).length > 3 ? '…' : '');
      el.innerHTML = `<a class="srchl" href="#search"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L21 21"/></svg><span>${tr('Ψάξε οτιδήποτε…')}</span></a>
      <h3 class="cap">${tr('Χρήσιμα τώρα')}</h3><div class="tls">${now()
        .filter(has)
        .map(k => tool(k, note(k)))
        .join('')}</div>
      <h3 class="cap">${tr('Όλα τα εργαλεία')}</h3><nav class="gcats">${GROUPS()
        .map(([id, name, ic, L]) => row('#g-' + id, name, ic, id === 'papers' ? note('prep') : '', inside(L)))
        .join('')}</nav>
      <h3 class="cap">${tr('Εφαρμογή')}</h3><nav class="gcats">${row('#trips', tr('Τα ταξίδια μου'))}${row('#library', T().library[0])}${row('#settings', tr('Ρυθμίσεις'))}</nav>
      ${window.TCSecure?.remind?.() || ''}`;
    }
    // the page of one category
    function group(id) {
      const el = document.getElementById('v-g-' + id),
        g = GROUPS().find(x => x[0] === id);
      if (!el || !A.T) return;
      el.innerHTML = `<div class="hero"><h2>${g[1]}</h2></div><div class="tls stagger">${g[3]
        .filter(has)
        .map(k => tool(k, note(k)))
        .join('')}</div>`;
      el.querySelectorAll('.tls > *').forEach((x, i) => x.style.setProperty('--i', i));
    }
    function settings() {
      const el = A.$('#setmore');
      if (!el) return;
      const go = (h, l, d, v = '') =>
          `<a class="golink" href="${h}"><b>${l}</b><span>${d}</span>${v ? `<i class="to">${v}</i>` : ''}</a>`,
        yes = v => (v ? tr('ναι') : tr('όχι')),
        flip = (act, on, l, d) =>
          `<button class="golink" type="button" role="switch" aria-checked="${!!on}" data-act="${act}" data-set><b>${l}</b><span>${d}</span><i class="tog" aria-hidden="true"></i></button>`,
        free = A.S.get('tc.aifree', null),
        gps = A.S.get('tc.live', false),
        keys = ['gemini', 'openrouter', 'groq'].some(p => window.TCAI?.key(p)),
        u = window.TCWeb?.update || window.TCUpdate?.();
      el.innerHTML = `${u?.web ? `<button class="golink upd" type="button" data-act="webupd"><b class="okt">${A.mark()}${tr('Νέα έκδοση')} ${A.esc(u.v)}</b><span>${tr('Ενημέρωση τώρα: έχει κατέβει ήδη και τα δεδομένα σου μένουν.')}</span></button>` : u ? `<button class="golink upd" type="button" data-act="updwin"><b class="okt">${A.mark()}${tr('Νέα έκδοση')} ${A.esc(u.v)}</b><span>${tr('Δες τι αλλάζει και κατέβασέ τη. Τα δεδομένα σου μένουν.')}</span></button>` : ''}
      ${window.TCMove?.line() || ''}
      ${window.TCInApp?.is() ? `<button class="golink" type="button" data-act="iago"><b>${tr('Άνοιξέ την στον browser σου')}</b><span>${tr('Εδώ τα ταξίδια σου μένουν μέσα σε άλλη εφαρμογή.')}</span></button>` : ''}
      ${window.TCWeb?.wantsInstall() ? go('#install', tr('Βάλ’ τη στην οθόνη Αφετηρίας'), tr('Τρία βήματα, δωρεάν, χωρίς App Store.')) : ''}
      ${window.TCWeb?.droid() ? `<button class="golink" type="button" data-act="instgo" data-net><b>${tr('Έχεις Android; Κατέβασε την εφαρμογή')}</b><span>${tr('Με ειδοποιήσεις και widget.')}</span></button>` : ''}
      <h3 class="cap">${tr('Στο ταξίδι')}</h3>
      ${A.T ? go('#alerts', tr('Ειδοποιήσεις'), window.TCPlat.web ? tr('Μόνο στην εφαρμογή Android. Τι κάνεις εδώ.') : tr('Πριν από κάθε αναχώρηση, ξύπνημα, ώρα να φύγεις, βροχή.'), window.TCPlat.web ? '' : yes(A.S.get('tc.notif', {}).on)) : ''}
      ${flip(gps ? 'liveoff' : 'liveon', gps, tr('Ζωντανή μέρα με GPS'), tr('Δείχνει μόνη της το τρένο σου στον σταθμό και το check-in.'))}
      ${flip('autoprep', A.S.get('tc.auto', true), tr('Κατεβάζει μόνη της το ταξίδι'), tr('Για να δουλεύει χωρίς internet. Ο μεγάλος χάρτης μόνο με Wi-Fi.'))}
      ${go('#aikeys', tr('Δωρεάν AI'), tr('Ο βοηθός και τα νέα ταξίδια, χωρίς κλειδί. Δικό σου κλειδί: προαιρετικό.'), keys ? tr('με κλειδί') : free === true ? tr('ανοιχτό') : free === false ? tr('κλειστό') : tr('ρωτά πρώτα'))}
      <h3 class="cap">${tr('Τα δεδομένα μου')}</h3>
      ${go('#backup', tr('Αντίγραφο ασφαλείας'), tr('Όλα σε ένα αρχείο· επαναφορά σε αυτό ή σε άλλο κινητό.'))}
      ${A.T ? go('#docs', tr('Κλείδωμα εγγράφων'), window.TCPlat.web ? tr('PIN για ταυτότητα και διαβατήριο.') : tr('PIN ή δακτυλικό για ταυτότητα και διαβατήριο.'), yes(A.S.get('tc.pin', null))) : ''}
      ${go('#privacy', tr('Απόρρητο'), tr('Τι φεύγει από το κινητό, πότε και για πού.'))}
      ${window.TCServer.shut() ? '' : go('#sources', tr('Πηγές δρομολογίων'), tr('Από πού έρχονται οι ώρες, με ποια άδεια και τι λείπει.'))}
      <h3 class="cap">${tr('Βοήθεια')}</h3>
      ${A.T ? `<button class="golink" type="button" data-act="tour"><b>${tr('Περιήγηση της εφαρμογής')}</b><span>${tr('Τα βασικά, με τη σειρά.')}</span></button>` : ''}
      ${go('#status', tr('Κατάσταση υπηρεσιών'), tr('Ποιες δωρεάν υπηρεσίες απαντούν τώρα.'))}
      ${go('#diag', tr('Δοκιμή λειτουργιών'), window.TCPlat.web ? tr('Φωνή, GPS, QR, βίντεο, κοινοποίηση· αρχείο σφαλμάτων.') : tr('Ειδοποίηση, widget, φωνή, GPS, QR, βίντεο· αρχείο σφαλμάτων.'))}
      <button class="golink" type="button" data-act="shareapp"><b>${tr('Στείλε την εφαρμογή σε φίλο')}</b><span>${tr('Ένα μήνυμα με το link για iPhone και για Android.')}</span></button>
      <button class="golink" type="button" data-act="report"><b>${tr('Κάτι δεν πάει καλά')}</b><span>${tr('Γράψε τι έγινε και στείλ’ το. Βλέπεις πρώτα τι θα σταλεί.')}</span></button>
      ${go('#reports', tr('Οι αναφορές μου'), tr('Όσες έγραψες, και όσες περιμένουν internet.'))}
      <p class="muted">Dromolo ${A.esc(window.TC_VERSION || '')}</p>`;
    }
    // plain links on the other tabs, only where the tool belongs
    function links() {
      if (!A.T) return;
      const put = (sel, id, where, items) => {
        const v = A.$(sel);
        if (!v) return;
        document.getElementById(id)?.remove();
        const L = items.filter(has);
        if (L.length)
          v.insertAdjacentHTML(
            where,
            `<nav class="ctx" id="${id}">${L.map(k => `<a class="golink" href="#${k}"><b>${T()[k][0]}</b><span>${T()[k][1]}</span></a>`).join('')}</nav>`
          );
      };
      put('#board', 'ctxmoves', 'beforebegin', ['booking']);
    }
    // a countdown that changes its text flips like a timetable card
    function flipCountdowns() {
      new MutationObserver(ms =>
        ms.forEach(m => {
          const el = m.target.nodeType === 3 ? m.target.parentElement : m.target;
          if (el?.dataset && ('ncd' in el.dataset || 'cd' in el.dataset)) {
            el.classList.remove('flipnow');
            void el.offsetWidth;
            el.classList.add('flipnow');
          }
        })
      ).observe(document.getElementById('main'), {subtree: true, characterData: true, childList: true});
    }
    return {
      init(api) {
        A = api;
        setTimeout(flipCountdowns, 0);
        // a switch in the settings is handled by its own module; the row is drawn again after it
        document.addEventListener('click', e => {
          if (e.target.closest?.('[data-set]')) setTimeout(settings, 30);
        });
        GROUPS().forEach(([id]) => {
          if (document.getElementById('v-g-' + id)) return;
          const v = document.createElement('section');
          v.className = 'view';
          v.id = 'v-g-' + id;
          A.$('#v-tools').after(v);
        });
      },
      views: {
        tools: () => render(),
        ...Object.fromEntries(['train', 'city', 'papers', 'friends', 'fun'].map(id => ['g-' + id, () => group(id)])),
        settings: Object.assign(() => settings(), {noTrip: true})
      },
      route(v) {
        if (['moves', 'money'].includes(v)) links();
      },
      all: links,
      _test: {now, GROUPS, T}
    };
  })()
);

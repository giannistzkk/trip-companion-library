/* Trip Companion — survival cards per country, offline: phrases to show on the phone (station, ticket, food, emergency)
   in the local language, plus emergency numbers, tipping, plugs and currency. The day's country picks the card by itself;
   on the first day in a new country Today shows a short «welcome» box. Tap a phrase → full screen, big, to show someone. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      pick = null,
      big = null;
    // the phrases: the key is the app's own text (Greek, translated by i18n), the values are the local language
    const KEYS = [
      'Γεια σας',
      'Ευχαριστώ',
      'Συγγνώμη, μιλάτε αγγλικά;',
      'Ένα εισιτήριο για …, παρακαλώ',
      'Από ποια αποβάθρα φεύγει το τρένο για …;',
      'Αυτό το τρένο πάει στο …;',
      'Έχω πάσο Interrail.',
      'Πού είναι η τουαλέτα;',
      'Τον λογαριασμό, παρακαλώ.',
      'Νερό βρύσης, παρακαλώ.',
      'Είμαι χορτοφάγος.',
      'Έχω αλλεργία σε …',
      'Πόσο κάνει;',
      'Βοήθεια!',
      'Καλέστε ασθενοφόρο!',
      'Έχασα το διαβατήριό μου.'
    ];
    const GROUPS = [
      [tr('Βασικά'), [0, 1, 2, 12]],
      [tr('Σταθμός'), [3, 4, 5, 6]],
      [tr('Φαγητό'), [7, 8, 9, 10, 11]],
      [tr('Έκτακτη ανάγκη'), [13, 14, 15]]
    ];
    // i18n-off
    const L = {
      es: [
        'Hola',
        'Gracias',
        'Perdone, ¿habla inglés?',
        'Un billete para …, por favor',
        '¿De qué andén sale el tren a …?',
        '¿Este tren va a …?',
        'Tengo un pase Interrail.',
        '¿Dónde está el baño?',
        'La cuenta, por favor.',
        'Agua del grifo, por favor.',
        'Soy vegetariano/a.',
        'Soy alérgico/a a …',
        '¿Cuánto cuesta?',
        '¡Ayuda!',
        '¡Llame a una ambulancia!',
        'He perdido mi pasaporte.'
      ],
      fr: [
        'Bonjour',
        'Merci',
        'Excusez-moi, parlez-vous anglais ?',
        "Un billet pour …, s'il vous plaît",
        'De quel quai part le train pour … ?',
        'Ce train va-t-il à … ?',
        "J'ai un pass Interrail.",
        'Où sont les toilettes ?',
        "L'addition, s'il vous plaît.",
        "Une carafe d'eau, s'il vous plaît.",
        'Je suis végétarien(ne).',
        'Je suis allergique à …',
        'Combien ça coûte ?',
        'Au secours !',
        'Appelez une ambulance !',
        "J'ai perdu mon passeport."
      ],
      it: [
        'Buongiorno',
        'Grazie',
        'Mi scusi, parla inglese?',
        'Un biglietto per …, per favore',
        'Da quale binario parte il treno per …?',
        'Questo treno va a …?',
        'Ho un pass Interrail.',
        "Dov'è il bagno?",
        'Il conto, per favore.',
        'Acqua del rubinetto, per favore.',
        'Sono vegetariano/a.',
        'Sono allergico/a a …',
        'Quanto costa?',
        'Aiuto!',
        "Chiamate un'ambulanza!",
        'Ho perso il passaporto.'
      ],
      de: [
        'Guten Tag',
        'Danke',
        'Entschuldigung, sprechen Sie Englisch?',
        'Eine Fahrkarte nach …, bitte',
        'Von welchem Gleis fährt der Zug nach …?',
        'Fährt dieser Zug nach …?',
        'Ich habe einen Interrail-Pass.',
        'Wo ist die Toilette?',
        'Die Rechnung, bitte.',
        'Leitungswasser, bitte.',
        'Ich bin Vegetarier(in).',
        'Ich bin allergisch gegen …',
        'Wie viel kostet das?',
        'Hilfe!',
        'Rufen Sie einen Krankenwagen!',
        'Ich habe meinen Pass verloren.'
      ],
      pt: [
        'Olá',
        'Obrigado/a',
        'Desculpe, fala inglês?',
        'Um bilhete para …, por favor',
        'De que linha parte o comboio para …?',
        'Este comboio vai para …?',
        'Tenho um passe Interrail.',
        'Onde é a casa de banho?',
        'A conta, por favor.',
        'Água da torneira, por favor.',
        'Sou vegetariano/a.',
        'Sou alérgico/a a …',
        'Quanto custa?',
        'Socorro!',
        'Chame uma ambulância!',
        'Perdi o meu passaporte.'
      ],
      nl: [
        'Hallo',
        'Dank u wel',
        'Pardon, spreekt u Engels?',
        'Een kaartje naar …, alstublieft',
        'Van welk spoor vertrekt de trein naar …?',
        'Gaat deze trein naar …?',
        'Ik heb een Interrail-pas.',
        'Waar is het toilet?',
        'De rekening, alstublieft.',
        'Kraanwater, alstublieft.',
        'Ik ben vegetariër.',
        'Ik ben allergisch voor …',
        'Hoeveel kost het?',
        'Help!',
        'Bel een ambulance!',
        'Ik ben mijn paspoort kwijt.'
      ],
      cs: [
        'Dobrý den',
        'Děkuji',
        'Promiňte, mluvíte anglicky?',
        'Jednu jízdenku do …, prosím',
        'Z kterého nástupiště jede vlak do …?',
        'Jede tento vlak do …?',
        'Mám Interrail pas.',
        'Kde je toaleta?',
        'Zaplatím, prosím.',
        'Vodu z kohoutku, prosím.',
        'Jsem vegetarián(ka).',
        'Jsem alergický/á na …',
        'Kolik to stojí?',
        'Pomoc!',
        'Zavolejte sanitku!',
        'Ztratil(a) jsem pas.'
      ],
      sk: [
        'Dobrý deň',
        'Ďakujem',
        'Prepáčte, hovoríte po anglicky?',
        'Jeden lístok do …, prosím',
        'Z ktorého nástupišťa ide vlak do …?',
        'Ide tento vlak do …?',
        'Mám Interrail pas.',
        'Kde je toaleta?',
        'Účet, prosím.',
        'Vodu z vodovodu, prosím.',
        'Som vegetarián(ka).',
        'Som alergický/á na …',
        'Koľko to stojí?',
        'Pomoc!',
        'Zavolajte sanitku!',
        'Stratil(a) som pas.'
      ],
      pl: [
        'Dzień dobry',
        'Dziękuję',
        'Przepraszam, czy mówi Pan/Pani po angielsku?',
        'Jeden bilet do …, proszę',
        'Z którego peronu odjeżdża pociąg do …?',
        'Czy ten pociąg jedzie do …?',
        'Mam bilet Interrail.',
        'Gdzie jest toaleta?',
        'Poproszę rachunek.',
        'Poproszę wodę z kranu.',
        'Jestem wegetarianinem / wegetarianką.',
        'Mam alergię na …',
        'Ile to kosztuje?',
        'Pomocy!',
        'Proszę wezwać karetkę!',
        'Zgubiłem/Zgubiłam paszport.'
      ],
      hu: [
        'Jó napot',
        'Köszönöm',
        'Elnézést, beszél angolul?',
        'Egy jegyet kérek ide: …',
        'Melyik vágányról indul a vonat ide: …?',
        'Ez a vonat megy ide: …?',
        'Interrail bérletem van.',
        'Hol van a mosdó?',
        'A számlát, kérem.',
        'Csapvizet kérek.',
        'Vegetáriánus vagyok.',
        'Allergiás vagyok erre: …',
        'Mennyibe kerül?',
        'Segítség!',
        'Hívjon mentőt!',
        'Elvesztettem az útlevelemet.'
      ],
      hr: [
        'Dobar dan',
        'Hvala',
        'Oprostite, govorite li engleski?',
        'Jednu kartu do …, molim',
        'S kojeg perona polazi vlak za …?',
        'Ide li ovaj vlak u …?',
        'Imam Interrail propusnicu.',
        'Gdje je zahod?',
        'Račun, molim.',
        'Vodu iz slavine, molim.',
        'Ja sam vegetarijanac / vegetarijanka.',
        'Alergičan / alergična sam na …',
        'Koliko košta?',
        'Upomoć!',
        'Zovite hitnu pomoć!',
        'Izgubio / izgubila sam putovnicu.'
      ],
      sr: [
        'Dobar dan',
        'Hvala',
        'Izvinite, da li govorite engleski?',
        'Jednu kartu za …, molim',
        'Sa kog perona polazi voz za …?',
        'Da li ovaj voz ide za …?',
        'Imam Interrail kartu.',
        'Gde je toalet?',
        'Račun, molim.',
        'Vodu sa česme, molim.',
        'Ja sam vegetarijanac / vegetarijanka.',
        'Alergičan / alergična sam na …',
        'Koliko košta?',
        'Upomoć!',
        'Pozovite hitnu pomoć!',
        'Izgubio / izgubila sam pasoš.'
      ],
      sl: [
        'Dober dan',
        'Hvala',
        'Oprostite, govorite angleško?',
        'Eno vozovnico do …, prosim',
        'S katerega perona odpelje vlak za …?',
        'Ali ta vlak pelje v …?',
        'Imam vozovnico Interrail.',
        'Kje je stranišče?',
        'Račun, prosim.',
        'Vodo iz pipe, prosim.',
        'Sem vegetarijanec / vegetarijanka.',
        'Alergičen / alergična sem na …',
        'Koliko stane?',
        'Na pomoč!',
        'Pokličite rešilca!',
        'Izgubil(a) sem potni list.'
      ],
      ro: [
        'Bună ziua',
        'Mulțumesc',
        'Scuzați-mă, vorbiți engleză?',
        'Un bilet până la …, vă rog',
        'De la ce linie pleacă trenul spre …?',
        'Acest tren merge la …?',
        'Am un permis Interrail.',
        'Unde este toaleta?',
        'Nota, vă rog.',
        'Apă de la robinet, vă rog.',
        'Sunt vegetarian(ă).',
        'Sunt alergic(ă) la …',
        'Cât costă?',
        'Ajutor!',
        'Chemați o ambulanță!',
        'Mi-am pierdut pașaportul.'
      ],
      bg: [
        'Здравейте',
        'Благодаря',
        'Извинете, говорите ли английски?',
        'Един билет до …, моля',
        'От кой коловоз тръгва влакът за …?',
        'Този влак отива ли до …?',
        'Имам карта Interrail.',
        'Къде е тоалетната?',
        'Сметката, моля.',
        'Чешмяна вода, моля.',
        'Аз съм вегетарианец / вегетарианка.',
        'Алергичен / алергична съм към …',
        'Колко струва?',
        'Помощ!',
        'Извикайте линейка!',
        'Изгубих паспорта си.'
      ],
      sv: [
        'Hej',
        'Tack',
        'Ursäkta, talar du engelska?',
        'En biljett till …, tack',
        'Från vilket spår går tåget till …?',
        'Går det här tåget till …?',
        'Jag har ett Interrail-kort.',
        'Var är toaletten?',
        'Notan, tack.',
        'Kranvatten, tack.',
        'Jag är vegetarian.',
        'Jag är allergisk mot …',
        'Hur mycket kostar det?',
        'Hjälp!',
        'Ring en ambulans!',
        'Jag har tappat mitt pass.'
      ],
      da: [
        'Hej',
        'Tak',
        'Undskyld, taler du engelsk?',
        'En billet til …, tak',
        'Fra hvilket spor kører toget til …?',
        'Kører dette tog til …?',
        'Jeg har et Interrail-pas.',
        'Hvor er toilettet?',
        'Regningen, tak.',
        'Postevand, tak.',
        'Jeg er vegetar.',
        'Jeg er allergisk over for …',
        'Hvad koster det?',
        'Hjælp!',
        'Ring efter en ambulance!',
        'Jeg har mistet mit pas.'
      ],
      no: [
        'Hei',
        'Takk',
        'Unnskyld, snakker du engelsk?',
        'En billett til …, takk',
        'Fra hvilket spor går toget til …?',
        'Går dette toget til …?',
        'Jeg har et Interrail-pass.',
        'Hvor er toalettet?',
        'Regningen, takk.',
        'Springvann, takk.',
        'Jeg er vegetarianer.',
        'Jeg er allergisk mot …',
        'Hva koster det?',
        'Hjelp!',
        'Ring en ambulanse!',
        'Jeg har mistet passet mitt.'
      ],
      fi: [
        'Hei',
        'Kiitos',
        'Anteeksi, puhutteko englantia?',
        'Yksi lippu: …, kiitos',
        'Miltä raiteelta lähtee juna: …?',
        'Meneekö tämä juna: …?',
        'Minulla on Interrail-passi.',
        'Missä on vessa?',
        'Lasku, kiitos.',
        'Hanavettä, kiitos.',
        'Olen kasvissyöjä.',
        'Olen allerginen: …',
        'Paljonko se maksaa?',
        'Apua!',
        'Soittakaa ambulanssi!',
        'Kadotin passini.'
      ],
      tr: [
        'Merhaba',
        'Teşekkür ederim',
        'Affedersiniz, İngilizce biliyor musunuz?',
        "…'e bir bilet, lütfen",
        '… treni hangi perondan kalkıyor?',
        "Bu tren …'e gidiyor mu?",
        'Interrail kartım var.',
        'Tuvalet nerede?',
        'Hesap, lütfen.',
        'Musluk suyu, lütfen.',
        'Vejetaryenim.',
        "…'e alerjim var.",
        'Bu ne kadar?',
        'İmdat!',
        'Ambulans çağırın!',
        'Pasaportumu kaybettim.'
      ],
      en: [
        'Hello',
        'Thank you',
        'Excuse me, do you speak English?',
        'One ticket to …, please',
        'Which platform does the train to … leave from?',
        'Does this train go to …?',
        'I have an Interrail pass.',
        'Where is the toilet?',
        'The bill, please.',
        'Tap water, please.',
        'I am vegetarian.',
        'I am allergic to …',
        'How much is it?',
        'Help!',
        'Call an ambulance!',
        'I have lost my passport.'
      ],
      el: [
        'Γεια σας',
        'Ευχαριστώ',
        'Συγγνώμη, μιλάτε αγγλικά;',
        'Ένα εισιτήριο για …, παρακαλώ',
        'Από ποια αποβάθρα φεύγει το τρένο για …;',
        'Αυτό το τρένο πάει στο …;',
        'Έχω πάσο Interrail.',
        'Πού είναι η τουαλέτα;',
        'Τον λογαριασμό, παρακαλώ.',
        'Νερό βρύσης, παρακαλώ.',
        'Είμαι χορτοφάγος.',
        'Έχω αλλεργία σε …',
        'Πόσο κάνει;',
        'Βοήθεια!',
        'Καλέστε ασθενοφόρο!',
        'Έχασα το διαβατήριό μου.'
      ]
    };
    const LANGN = {
      es: 'Español',
      fr: 'Français',
      it: 'Italiano',
      de: 'Deutsch',
      pt: 'Português',
      nl: 'Nederlands',
      cs: 'Čeština',
      sk: 'Slovenčina',
      pl: 'Polski',
      hu: 'Magyar',
      hr: 'Hrvatski',
      sr: 'Srpski',
      sl: 'Slovenščina',
      ro: 'Română',
      bg: 'Български',
      sv: 'Svenska',
      da: 'Dansk',
      no: 'Norsk',
      fi: 'Suomi',
      tr: 'Türkçe',
      en: 'English',
      el: 'Ελληνικά'
    };
    // i18n-on
    // country → [names to match, language, local emergency numbers besides 112, plugs, tipping, currency]
    const C = [
      [/ισπαν|spain|españa|canar|καναρ/i, 'Ισπανία', 'es', '', 'C, F', 'Προαιρετικό· στρογγυλεύεις ή 5–10%.', 'EUR'],
      [/πορτογαλ|portugal/i, 'Πορτογαλία', 'pt', '', 'C, F', 'Προαιρετικό· 5–10% αν σου άρεσε.', 'EUR'],
      [
        /γαλλ|france|μονακ|monaco/i,
        'Γαλλία',
        'fr',
        '15 ασθενοφόρο · 17 αστυνομία · 18 πυροσβεστική',
        'C, E',
        'Το σέρβις περιλαμβάνεται· αφήνεις λίγα κέρματα.',
        'EUR'
      ],
      [
        /ιταλ|ital|βατικ|vatican|σαν μαρ/i,
        'Ιταλία',
        'it',
        '118 ασθενοφόρο · 113 αστυνομία',
        'C, F, L',
        'Υπάρχει «coperto» στον λογαριασμό· φιλοδώρημα προαιρετικό.',
        'EUR'
      ],
      [
        /ελβετ|switz|schweiz|suisse/i,
        'Ελβετία',
        'de',
        '144 ασθενοφόρο · 117 αστυνομία',
        'C, J',
        'Περιλαμβάνεται· στρογγυλεύεις.',
        'CHF'
      ],
      [
        /γερμαν|german|deutsch/i,
        'Γερμανία',
        'de',
        '110 αστυνομία',
        'C, F',
        'Στρογγυλεύεις ή 5–10%, το λες όταν πληρώνεις.',
        'EUR'
      ],
      [
        /αυστρ(?!αλ)|austria|österr/i,
        'Αυστρία',
        'de',
        '144 ασθενοφόρο · 133 αστυνομία',
        'C, F',
        'Στρογγυλεύεις ή ~10%, το λες όταν πληρώνεις.',
        'EUR'
      ],
      [/ολλανδ|netherl|holland/i, 'Ολλανδία', 'nl', '', 'C, F', 'Προαιρετικό· 5–10%.', 'EUR'],
      [/βέλγ|βελγ|belgi/i, 'Βέλγιο', 'fr', '101 αστυνομία', 'C, E', 'Περιλαμβάνεται· στρογγυλεύεις.', 'EUR'],
      [/λουξεμβ|luxemb/i, 'Λουξεμβούργο', 'fr', '113 αστυνομία', 'C, F', 'Περιλαμβάνεται· στρογγυλεύεις.', 'EUR'],
      [/τσεχ|czech/i, 'Τσεχία', 'cs', '155 ασθενοφόρο · 158 αστυνομία', 'C, E', '~10%.', 'CZK'],
      [/σλοβακ|slovak/i, 'Σλοβακία', 'sk', '155 ασθενοφόρο · 158 αστυνομία', 'C, E', '5–10%.', 'EUR'],
      [/πολων|poland|polska/i, 'Πολωνία', 'pl', '999 ασθενοφόρο · 997 αστυνομία', 'C, E', '~10%.', 'PLN'],
      [
        /ουγγαρ|hungar/i,
        'Ουγγαρία',
        'hu',
        '104 ασθενοφόρο · 107 αστυνομία',
        'C, F',
        '10–15%· δες αν υπάρχει ήδη service charge.',
        'HUF'
      ],
      [/σλοβεν|sloven/i, 'Σλοβενία', 'sl', '113 αστυνομία', 'C, F', 'Στρογγυλεύεις ή ~10%.', 'EUR'],
      [/κροατ|croat/i, 'Κροατία', 'hr', '194 ασθενοφόρο · 192 αστυνομία', 'C, F', '~10%.', 'EUR'],
      [/σερβ|serbia/i, 'Σερβία', 'sr', '194 ασθενοφόρο · 192 αστυνομία', 'C, F', '~10%.', 'RSD'],
      [/βοσν|bosni/i, 'Βοσνία', 'sr', '124 ασθενοφόρο · 122 αστυνομία', 'C, F', '~10%.', 'BAM'],
      [/μαυροβ|monteneg/i, 'Μαυροβούνιο', 'sr', '124 ασθενοφόρο · 122 αστυνομία', 'C, F', '~10%.', 'EUR'],
      [/ρουμαν|romani/i, 'Ρουμανία', 'ro', '', 'C, F', '~10%.', 'RON'],
      [/βουλγαρ|bulgar/i, 'Βουλγαρία', 'bg', '', 'C, F', '~10%.', 'EUR'],
      [/ελλ[αά]δ|greece/i, 'Ελλάδα', 'el', '166 ασθενοφόρο · 100 αστυνομία', 'C, F', 'Στρογγυλεύεις ή 5–10%.', 'EUR'],
      [/δαν[ιί]|denmark/i, 'Δανία', 'da', '', 'C, E, F, K', 'Περιλαμβάνεται.', 'DKK'],
      [/σουηδ|sweden/i, 'Σουηδία', 'sv', '', 'C, F', 'Περιλαμβάνεται· στρογγυλεύεις.', 'SEK'],
      [/νορβηγ|norway/i, 'Νορβηγία', 'no', '113 ασθενοφόρο', 'C, F', 'Περιλαμβάνεται.', 'NOK'],
      [/φινλανδ|finland/i, 'Φινλανδία', 'fi', '', 'C, F', 'Περιλαμβάνεται.', 'EUR'],
      [
        /βρετ|αγγλ|σκωτ|ουαλ|ηνωμένο βασ|united kingdom|\buk\b|england|scotland|wales|britain/i,
        'Ηνωμένο Βασίλειο',
        'en',
        '999',
        'G',
        '10–12,5% αν δεν υπάρχει service charge.',
        'GBP'
      ],
      [/ιρλανδ|ireland/i, 'Ιρλανδία', 'en', '999', 'G', '~10%.', 'EUR'],
      [/μάλτα|μαλτα|malta/i, 'Μάλτα', 'en', '', 'G', '5–10%.', 'EUR'],
      [/τουρκ|turk/i, 'Τουρκία', 'tr', '', 'C, F', '~10%.', 'TRY'],
      [/εσθον|estonia/i, 'Εσθονία', 'en', '', 'C, F', '~10%.', 'EUR'],
      [/λετον|latvia/i, 'Λετονία', 'en', '', 'C, F', '~10%.', 'EUR'],
      [/λιθουαν|lithuan/i, 'Λιθουανία', 'en', '', 'C, F', '~10%.', 'EUR'],
      [/μακεδον|σκόπια|macedon/i, 'Βόρεια Μακεδονία', 'sr', '194 ασθενοφόρο · 192 αστυνομία', 'C, F', '~10%.', 'MKD'],
      [/αλβαν|albani/i, 'Αλβανία', 'en', '127 ασθενοφόρο · 129 αστυνομία', 'C, F', '~10%.', 'ALL']
    ];
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    // the country a day ends in («Ισπανία → Γαλλία» → France)
    function countryOf(d) {
      const parts = plain(d?.country)
        .split(/[→,/–]/)
        .map(x => x.trim())
        .filter(Boolean);
      const last = parts[parts.length - 1] || '';
      return C.find(c => c[0].test(last)) || null;
    }
    const info = c => {
      const o = window.TCCfg?.rules()?.countries?.[c[1]];
      const b = info0(c);
      return o
        ? {
            ...b,
            ...(o.emerg ? {emerg: o.emerg} : {}),
            ...(o.plug ? {plug: o.plug} : {}),
            ...(o.tip ? {tip: o.tip} : {}),
            ...(o.cur ? {cur: o.cur} : {})
          }
        : b;
    };
    const info0 = c => ({
      name: tr(c[1]),
      lang: c[2],
      emerg: c[3].replace(/ασθενοφόρο|αστυνομία|πυροσβεστική/g, w => tr(w)),
      plug: c[4],
      tip: tr(c[5]),
      cur: c[6]
    });
    function tripCountries() {
      const seen = [];
      A.T.days.forEach(d =>
        plain(d.country)
          .split(/[→,/–]/)
          .forEach(p => {
            const c = C.find(x => x[0].test(p.trim()));
            if (c && !seen.includes(c)) seen.push(c);
          })
      );
      return seen;
    }
    function card(c, short) {
      const I = info(c);
      return `<dl class="kv svc"><dt>${tr('Έκτακτη ανάγκη')}</dt><dd><a href="tel:112"><b>112</b></a>${I.emerg ? ' · ' + A.esc(I.emerg) : ''}</dd>
      <dt>${tr('Νόμισμα')}</dt><dd>${I.cur}${I.cur !== A.CUR ? ' · ' + tr('άλλο νόμισμα από του ταξιδιού') : ''}</dd>
      <dt>${tr('Πρίζες')}</dt><dd>${tr('Τύπος')} ${I.plug}${/G|J|L/.test(I.plug) ? ' · ' + tr('χρειάζεσαι αντάπτορα') : ''}</dd>
      <dt>${tr('Φιλοδώρημα')}</dt><dd>${A.esc(I.tip)}</dd></dl>${short ? '' : ''}`;
    }
    function render() {
      const el = A.$('#phrasebody');
      if (!el || !A.T) return;
      const all = tripCountries(),
        today = countryOf(A.T.days[A.curDay()]);
      const c = pick ? C.find(x => x[1] === pick) : today || all[0];
      if (!c) {
        el.innerHTML = `<div class="pad"><p class="muted">${tr('Βάλε τη χώρα σε κάθε μέρα του ταξιδιού (Επεξεργασία → Μέρα → Χώρα) για να βγουν οι κάρτες.')}</p></div>`;
        return;
      }
      const I = info(c),
        loc = I.lang === (I18N.ui || (A.LANG === 'en' ? 'en' : 'el')) ? null : L[I.lang];
      el.innerHTML = `<div class="pad">${all.length > 1 ? `<label class="fl"><span>${tr('Χώρα')}</span><select id="phc">${all.map(x => `<option value="${x[1]}" ${x === c ? 'selected' : ''}>${tr(x[1])}</option>`).join('')}</select></label>` : `<h3 style="margin:0">${I.name}</h3>`}</div>
      <div class="sec"><h3>${tr('Κάρτα επιβίωσης')}</h3>${card(c)}</div>
      ${
        loc
          ? GROUPS.map(
              ([g, ix]) =>
                `<div class="sec"><h3>${g} · ${LANGN[I.lang]}</h3><ul class="phl">${ix.map(i => `<li><button type="button" data-phr="${I.lang}:${i}"><b lang="${I.lang}">${A.esc(loc[i])}</b><small>${tr(KEYS[i])}</small></button></li>`).join('')}</ul></div>`
            ).join('') +
            `<p class="muted pad">${tr('Πάτα μια φράση για να τη δείξεις μεγάλη. Στο … βάλε το όνομα του τόπου ή του φαγητού.')}</p>`
          : `<div class="pad"><p class="muted">${tr('Εδώ μιλούν τη γλώσσα της εφαρμογής· δεν χρειάζεσαι φράσεις.')}</p></div>`
      }`;
    }
    function show(lang, i) {
      big?.remove();
      big = document.createElement('div');
      big.className = 'phbig';
      big.setAttribute('role', 'dialog');
      big.innerHTML = `<button type="button" class="px" aria-label="${tr('Κλείσιμο')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><p lang="${lang}">${A.esc(L[lang][i])}</p><small>${A.esc(tr(KEYS[i]))}</small>`;
      big.onclick = () => {
        big.remove();
        big = null;
      };
      document.body.appendChild(big);
    }
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          if (e.target.id === 'phc') {
            pick = e.target.value;
            render();
          }
        });
      },
      views: {
        phrases() {
          render();
        }
      },
      route(v) {
        if (v !== 'phrases') {
          pick = null;
          big?.remove();
          big = null;
        }
      },
      click(t, ds) {
        if (ds.phr) {
          const [l, i] = ds.phr.split(':');
          show(l, +i);
          return true;
        }
        return false;
      },
      // first day in a new country: a short welcome box on Today
      todayMid(d, di) {
        const c = countryOf(d);
        if (!c) return '';
        const prev = di > 0 ? countryOf(A.T.days[di - 1]) : null;
        if (prev === c) return '';
        return `<div class="sec welcome"><span class="stamp" aria-hidden="true"><small>${A.esc(A.dm(d.date))}</small>${A.esc(A.capsText(info(c).name).toUpperCase())}</span><h3>${tr('Καλώς ήρθες')}: ${info(c).name}</h3>${card(c, true)}<div class="btns"><a class="btn small" href="#phrases">${tr('Φράσεις')} · ${LANGN[c[2]]}</a></div></div>`;
      },
      _test: {countryOf, L, KEYS, C, info}
    };
  })()
);

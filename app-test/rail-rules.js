/* Trip Companion — which trains the Interrail / Eurail pass covers and which want a seat reservation. Data only, one line per kind.
   Every line was read on the source page on the day in `checked`; what no page says is «unknown» (res: '?'), never a guess.
   re: how the train is written · in: both ends in these countries · x: from the one to the other · end: one end there
   cov: false = not in the pass · res: req (compulsory) / opt / none / '?' · fee: 2nd class, as the page says · n: a number to compare
   sup: a compulsory extra without a seat · low: few seats for pass holders · season: compulsory only then (the dates of 2026) */
window.TCRail = (() => {
  const B = 'https://www.interrail.com/en/',
    F = B + 'book-reservations/reservation-fees/',
    C = B + 'plan-your-trip/tips-and-tricks/trains-europe/';
  return {
    checked: '2026-12-23',
    src: {
      dom: F + 'domestic-train-reservation-fees',
      int: F + 'international-train-reservation-fees',
      night: F + 'night-train-reservation-fees',
      who: C + 'railway-companies',
      all: B + 'book-reservations/all-about-seat-reservations',
      fr: C + 'trains-country/trains-france',
      it: C + 'trains-country/trains-italy',
      at: C + 'trains-country/trains-austria'
    },
    // where a seat is booked
    book: {
      interrail: B + 'book-reservations',
      discovereu: 'https://youth.europa.eu/discovereu_en',
      rules: B + 'book-reservations/all-about-seat-reservations'
    },
    rules: [
      {re: 'ouigo', name: 'OUIGO', end: 'FR', res: 'req', fee: '10–20 €', n: 20, src: 'dom'},
      {re: 'ouigo', name: 'Ouigo', cov: false, src: 'who'},
      {re: 'avlo', name: 'Avlo', cov: false, src: 'who'},
      {re: 'italo', name: 'Italo', cov: false, src: 'who'},
      {re: 'flix\\s?train', name: 'FlixTrain', cov: false, src: 'who'},
      {re: 'iryo', name: 'iryo', res: 'req', fee: '10 €', n: 10, src: 'dom'},
      {re: 'regio\\s?jet', name: 'RegioJet', res: 'req', fee: '1–3 €', n: 3, src: 'dom'},
      {re: 'leo\\s?express', name: 'Leo Express', res: 'req', fee: '0 €', n: 0, src: 'dom'},
      {re: 'eurostar|thalys', name: 'Eurostar', res: 'req', fee: '22–35 €', n: 35, low: 1, src: 'int'},
      {
        re: 'nightjet|nj\\s?\\d+|euro\\s?night|en\\s?\\d{2,}|intercity notte|icn\\s?\\d+|night\\s?train|νυχτεριν[οόάήα]\\p{L}* τρ[εέ]ν\\p{L}*|sleeper|couchette|κουκέτ\\p{L}*',
        name: 'night',
        res: 'req',
        fee: '5–95 €',
        night: 1,
        src: 'night'
      },
      {re: 'ave', name: 'AVE', x: 'ES,FR', res: 'req', fee: '25 €', n: 25, src: 'int'},
      {re: 'ave', name: 'AVE', res: 'req', fee: '10 €', n: 10, src: 'dom'},
      {re: 'alvia|euromed', name: 'Alvia / Euromed', res: 'req', fee: '6,50 €', n: 6.5, src: 'dom'},
      {re: 'avant|media distancia', name: 'Avant / MD', in: 'ES', res: 'req', fee: '4 €', n: 4, src: 'dom'},
      {re: 'intercity|ic\\s?\\d*', name: 'Intercity', in: 'ES', res: 'req', fee: '6,50 €', n: 6.5, src: 'dom'},
      {re: 'tgv|inou?i|lyria', name: 'TGV', in: 'FR', res: 'req', fee: '10–20 €', n: 20, low: 1, src: 'dom'},
      {re: 'tgv|inou?i|lyria', name: 'TGV', res: 'req', fee: '19–35 €', n: 35, low: 1, src: 'int'},
      {
        re: 'frecciarossa|frecciargento|frecciabianca|frecce|fr\\s?\\d{3,4}',
        name: 'Frecce',
        res: 'req',
        fee: '10–13 €',
        n: 13,
        src: 'dom'
      },
      {re: 'intercit[ée]s', name: 'Intercités', in: 'FR', res: '?', src: 'fr'},
      {re: 'ter\\s+(nomad|fluo)', name: 'TER Nomad / Fluo', res: '?', src: 'fr'},
      {
        re: 'eurocity|ec\\s?\\d*',
        name: 'EuroCity',
        x: 'IT,CH',
        res: 'req',
        fee: '13–17 €',
        n: 17,
        src: 'int'
      },
      {
        re: 'railjet|rjx?\\s?\\d*|eurocity|ec\\s?\\d*',
        name: 'Railjet / EC (Brenner)',
        x: 'IT,AT|IT,DE',
        res: 'opt',
        fee: '',
        sup: '10 €',
        n: 10,
        src: 'int'
      },
      {re: 'intercity|ic\\s?\\d*', name: 'Intercity', end: 'IT', res: 'req', fee: '3 €', n: 3, src: 'dom'},
      {re: 'intercity|ic\\s?\\d*', name: 'InterCity', in: 'HU', res: 'req', fee: '2–3 €', n: 3, src: 'dom'},
      {
        re: 'intercity|ic\\s?\\d*|eurocity|ec\\s?\\d*',
        name: 'IC / EC',
        in: 'SK',
        res: 'req',
        fee: '5–10 €',
        n: 10,
        src: 'dom'
      },
      {
        re: 'inter\\s?regio|intercity|i[rc]\\s?\\d*',
        name: 'IC / IR',
        in: 'RO',
        res: 'req',
        fee: '1 €',
        n: 1,
        src: 'dom'
      },
      {
        re: 'intercity|ic\\s?\\d*|alfa( pendular)?',
        name: 'Alfa / IC',
        in: 'PT',
        res: 'req',
        fee: '5 €',
        n: 5,
        src: 'dom'
      },
      {re: 'intercity|ic\\s?\\d*', name: 'InterCity', in: 'GR', res: 'req', fee: '0 €', n: 0, src: 'dom'},
      {re: 'eip\\s?\\d*|pendolino', name: 'EIP', in: 'PL', res: 'req', fee: '10 €', n: 10, src: 'dom'},
      {
        re: 'super\\s?city|sc\\s?\\d+|pendolino',
        name: 'SuperCity',
        end: 'CZ',
        res: 'req',
        fee: '3 €',
        n: 3,
        src: 'dom'
      },
      {re: 'x\\s?2000|snabbt[åa]g', name: 'SJ', res: 'req', fee: '6,50 €', n: 6.5, src: 'dom'},
      {re: 'sn[äa]llt[åa]get', name: 'Snälltåget', res: 'req', fee: '4,50 €', n: 4.5, src: 'dom'},
      {
        re: 'ice\\s?\\d*',
        name: 'ICE',
        x: 'NL,DE',
        res: 'opt',
        fee: '5,50 €',
        season: ['06-26', '08-31'],
        n: 5.5,
        src: 'int'
      },
      {
        re: 'ice\\s?\\d*|intercity|ic\\s?\\d*|eurocity|ecx?\\s?\\d*',
        name: 'ICE / IC / EC',
        in: 'DE',
        res: 'opt',
        fee: '5,50 €',
        n: 5.5,
        src: 'dom'
      },
      {
        re: 'railjet|rjx?\\s?\\d*|westbahn|intercity|ic\\s?\\d*|eurocity|ec\\s?\\d*|ice\\s?\\d*',
        name: 'IC / EC / Railjet',
        end: 'AT',
        res: 'opt',
        fee: '3 €',
        n: 3,
        src: 'at'
      },
      {
        re: 'railjet|rjx?\\s?\\d*|intercity|ic\\s?\\d*|eurocity|ec\\s?\\d*',
        name: 'IC / EC / Railjet',
        in: 'CZ',
        res: 'opt',
        fee: '3,60 €',
        n: 3.6,
        src: 'dom'
      },
      {re: 'intercity|ic\\s?\\d*|ir\\s?\\d*', name: 'IC / IR', in: 'CH', res: 'opt', fee: '4,40 €', n: 4.4, src: 'dom'},
      {re: 'intercity|ic\\s?\\d*|lyn', name: 'InterCity', in: 'DK', res: 'opt', fee: '4 €', n: 4, src: 'dom'},
      {re: 'intercity|ic\\s?\\d*|sj', name: 'IC', in: 'SE', res: 'opt', fee: '3,50 €', n: 3.5, src: 'dom'},
      {
        re: 'eic|tlk|intercity|ic\\s?\\d*',
        name: 'EIC / IC / TLK',
        in: 'PL',
        res: 'opt',
        fee: '0,70 €',
        n: 0.7,
        src: 'dom'
      },
      {
        re: 'cercan[ií]as?|rodalies|ter|zou!?|regional\\p{L}*|regio|r(egio)?[ -]?express|rex?\\s?\\d*|rb\\s?\\d*|rv|s-?bahn|cjx?\\s?\\d*|trenord|trilex|sprinter',
        name: 'local',
        res: 'none',
        local: 1,
        src: 'all'
      },
      // the same names in a country that no page describes
      {
        re: 'railjet|rjx?\\s?\\d*|ice\\s?\\d*|intercity|ic\\s?\\d+|eurocity|ec\\s?\\d+|ic|ec|westbahn',
        name: 'IC / EC / ICE / Railjet',
        res: '?',
        src: 'all'
      }
    ]
  };
})();

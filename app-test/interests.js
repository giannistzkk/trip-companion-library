/* Trip Companion — what the traveller likes, in one place (window.TCLikes): which kinds of place and which words belong to each
   interest, and how much each thing weighs when a day is built (f-fill.js, f-day.js). Change the numbers here, nowhere else.
   kinds: numbers of KINDS in f-fill.js (0 museum, 1 palace, 2 church, 3 park, 4 view, 5 water, 6 market, 7 street/square,
   8 building, 9 sport, 10 night, 11 food). re: words of the Wikipedia description (English). find: an extra search when the
   traveller likes it a lot. weak: matches add points, but «no» does not throw the place out (a photogenic bridge is still a bridge). */
window.TCLikes = (() => {
  const tr = window.I18N ? I18N.t : s => s;
  const LIST = [
    {id: 'art', kinds: [0], re: /museum|gallery|\bart\b/i, find: 'museum OR gallery'},
    {
      id: 'history',
      kinds: [1, 2],
      re: /palace|castle|fortress|cathedral|basilica|monastery|roman|medieval|gothic|baroque|historic|gaud[ií]|architect|modernis|art nouveau|monument|old town|city hall|opera house/i,
      find: 'palace OR church OR castle OR monument'
    },
    {
      id: 'nature',
      kinds: [3, 4, 5],
      re: /park|garden|hill|mountain|beach|lake|viewpoint|forest|island/i,
      find: 'park OR garden OR hill OR beach'
    },
    {id: 'food', kinds: [6, 11], re: /market|food|caf[eé]|brewery|winery|chocolat/i, find: 'market OR café OR brewery'},
    {
      id: 'night',
      kinds: [10],
      re: /nightclub|music venue|jazz|cabaret|nightlife|\bbars?\b/i,
      find: 'nightclub OR "music venue" OR nightlife'
    },
    {
      id: 'photo',
      kinds: [],
      re: /viewpoint|observation|tower|bridge|skyscraper|ferris|fountain|gaud[ií]|square|panoram|hill|cable car|staircase/i,
      find: 'viewpoint OR tower OR bridge',
      weak: true
    },
    {
      id: 'sport',
      kinds: [9],
      re: /stadium|sports? venue|olympic|velodrome|racing circuit|swimming|ski jump/i,
      find: 'stadium OR "sports venue"'
    }
  ];
  // points: a high total goes first
  const WEIGHTS = {
    match: {1: 5, 2: 16}, // «a little», «a lot»
    both: 6, // for every other interest it also belongs to
    top: 14, // the one or two best known sights of the city
    topN: 2,
    fame: 0.55, // minus this for every place further down the list of the best known
    km: 6, // minus this for every km from the previous stop
    mine: 40, // what the traveller asked for by name
    paid: 14, // «mostly free»: minus this for a place that usually has a ticket
    same: 6, // the same kind twice in a row
    many: 18, // a third of the same kind in one day (a fourth never)
    late: 4, // a view late in the afternoon
    market: 12 // a market after 14:00
  };
  // gap between stops, most stops in a half or whole day, when the day starts and ends
  const PACE = {
    calm: {gap: 25, max: 4, from: 10 * 60, to: 18 * 60},
    normal: {gap: 10, max: 6, from: 9 * 60 + 30, to: 18 * 60 + 45},
    full: {gap: 5, max: 8, from: 9 * 60, to: 19 * 60 + 15}
  };
  // the longest walk between two stops, in minutes; further than that by public transport
  const WALK = {little: 18, normal: 40, much: 60};
  // places that usually sell a ticket (what it costs is not known here, so no price is written)
  const PAID = [0, 1, 9];
  const EMPTY = () => ({likes: {}, pace: '', free: false, walk: ''});
  const NAMES = () => ({
    art: tr('Μουσεία και τέχνη'),
    history: tr('Ιστορία και αρχιτεκτονική'),
    nature: tr('Φύση και θέα'),
    food: tr('Φαγητό και αγορές'),
    night: tr('Νυχτερινή ζωή'),
    photo: tr('Φωτογραφία'),
    sport: tr('Αθλητισμός')
  });
  // whole sentences, so that every language can say them its own way
  const WHY = () => ({
    art: tr('Επειδή σου αρέσουν τα μουσεία και η τέχνη'),
    history: tr('Επειδή σου αρέσει η ιστορία και η αρχιτεκτονική'),
    nature: tr('Επειδή σου αρέσει η φύση και η θέα'),
    food: tr('Επειδή σου αρέσουν το φαγητό και οι αγορές'),
    night: tr('Επειδή σου αρέσει η νυχτερινή ζωή'),
    photo: tr('Επειδή σου αρέσει η φωτογραφία'),
    sport: tr('Επειδή σου αρέσει ο αθλητισμός')
  });
  const on = P =>
    !!P && (Object.values(P.likes || {}).some(v => v !== undefined && v !== null) || !!P.pace || !!P.free || !!P.walk);
  const pace = P => PACE[P?.pace] || PACE.normal;
  // the interests a place belongs to
  const of = s => LIST.filter(i => i.kinds.includes(s.k?.i) || i.re.test(`${s.desc || ''}`));
  // something the traveller said «no» to: by its kind, or by its words when nothing they like speaks for it
  const no = (s, P) => {
    const L = P?.likes || {};
    if (s.mine) return false;
    return (
      LIST.some(
        i =>
          L[i.id] === 0 &&
          !i.weak &&
          (i.kinds.includes(s.k?.i) || (i.re.test(s.desc || '') && !of(s).some(j => L[j.id] > 0)))
      ) ||
      (L.photo === 0 && s.k?.i === 4 && !(L.nature > 0))
    );
  };
  const best = (s, P) =>
    of(s)
      .map(i => [i.id, P?.likes?.[i.id] || 0])
      .sort((a, b) => b[1] - a[1])[0] || ['', 0];
  // points of a place at this hour. c: {at, m, day: kinds already in the day, top: is one of the best known}
  function points(s, P, c) {
    const W = WEIGHTS,
      n = (c.day || []).filter(k => k === s.k.i).length;
    if (n >= 3 && ![7, 8].includes(s.k.i)) return -Infinity;
    return (
      (s.mine ? W.mine : 0) +
      (W.match[best(s, P)[1]] || 0) +
      Math.max(0, of(s).filter(i => P?.likes?.[i.id] > 0).length - 1) * W.both +
      (c.top ? W.top : 0) -
      (s.rank || 0) * W.fame -
      (c.km || 0) * W.km -
      (P?.free && PAID.includes(s.k.i) ? W.paid : 0) -
      ((c.day || []).at(-1) === s.k.i ? W.same : 0) -
      (n >= 2 ? W.many : 0) +
      (c.m > 16 * 60 && s.k.i === 4 ? W.late : 0) -
      (c.m > 14 * 60 && s.k.i === 6 ? W.market : 0) -
      (s.k.i === 8 ? 2 : 0)
    );
  }
  return {LIST, WEIGHTS, PACE, WALK, PAID, EMPTY, NAMES, WHY, on, pace, of, no, best, points};
})();

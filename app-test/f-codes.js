/* Trip Companion — what must not leave the phone by mistake (window.TCCodes): booking codes, PINs, passwords, door codes. They stand in their own
   boxes, but also inside the words of a row, a note or a list. Used before a trip is given away in any form (f-export.js, f-library.js), in the
   calendar file (f-cal.js) and in every request to the AI that needs no key (f-ai.js).
   · hide(text | row | trip) → the same with «•••» in their place. list(T) = the codes that are in the boxes.
   · A code is hidden only next to a word that says it is one, in the five languages; train numbers, hours, dates and prices stay. */
window.TCCodes = (() => {
  let A;
  const RX = (s, f = 'giu') => new RegExp(s, f);
  // i18n-off
  const B0 = '(?<![\\p{L}\\p{N}])',
    // (at most 12: with no limit a text full of such signs, made on purpose, kept the phone busy for ever)
    TAG = '(?:</?[bi]>|\\s|[*_"«»\'“”]){0,12}',
    // «number», «no.», «(PNR)» between the word and the code
    MID = `(?:${TAG}(?:confirmation|reservation|confirmaci[óo]n|reserva|conferma|prenotazione|επιβεβα[ίι]ωσης|numbers?|num(?:ber)?\\.?|n[or°º]\\.?|n[úu]mero|numero|nummer|codes?|c[óo]digo|codice|id|ref(?:erence)?\\.?|pnr|αριθμ[όο]ς|αρ\\.?|κωδικ[όο]ς|κρ[άα]τησης|\\([^()]{1,24}\\))(?![\\p{L}\\p{N}]))*`,
    SEP = `${TAG}(?:[:=#·]|[–—-](?=\\s)|\\.(?=\\s)|(?<!\\p{L})(?:is|are|ist|lautet|es|[èe]|είναι|ειναι)(?=[\\s:]))?${TAG}[:#]?${TAG}`;
  // bookings
  const BOOK = `(?:confirmation|reservation|booking(?:\\.com)?|order(?=\\s*(?:n|#|id|ref|code))|e-?ticket(?=\\s*(?:n|#|code))|ticket(?=\\s*(?:no|num|code|#))|pnr|(?:record\\s+)?locator|reference|ref\\.|voucher|dossier|itinerary(?=\\s*(?:n|#))|membership(?=\\s*(?:n|#))|passport(?:\\s+n\\p{L}*\\.?)?|κρ[άα]τησης?|επιβεβα[ίι]ωσης?|διαβατ[ήη]ριο|reservas?|confirmaci[óo]n|localizador|pasaporte|billete(?=\\s*n[úu])|pedido(?=\\s*(?:n|#))|buchung(?:s(?:nummer|nr\\.?|code|referenz))?|reservierung(?:s(?:nummer|nr\\.?|code))?|best[äa]tigung(?:s(?:nummer|nr\\.?|code))?|auftrag(?:s(?:nummer|nr\\.?))|bestell(?:nummer|nr\\.?)|vorgangs(?:nummer|nr\\.?)|referenz(?:nummer)?|(?:reise)?passnummer|prenotazion[ei]|conferma|passaporto|biglietto(?=\\s*n)|riferimento)`;
  // «code» alone, not the postal one, the dress code …
  const CODE = `(?:(?<!(?:zip|post|postal|dress|country|area|colou?r|source|qr)[ -]?)codes?|κωδικ(?:[όο]ς|ο[ίι]|[όο])|c[óo]digos?(?!\\s+postal)|codic[ei](?!\\s+(?:postale|fiscale)))`;
  // what opens something
  const OPEN = `(?:pin(?:\\s*-?\\s*code)?|pass(?:word|code|wort|phrase|w)|kennwort|zugangs(?:code|daten)|t[üu]r-?code|contrase[ñn]a|clave|(?:door|gate|entry|entrance|access|lock|key|building|alarm)\\s*-?\\s*codes?|key\\s*-?\\s*(?:box|safe)|lock\\s*-?\\s*box|schl[üu]ssel(?:box|safe|kasten|tresor)|κλειδοθ[ήη]κη|συνθηματικ[όο]|caja\\s+de\\s+llaves|cassetta\\s+(?:delle\\s+|di\\s+)?chiavi|combinaci[óo]n|combinazione|combination|(?:wi-?fi|wlan)\\s*-?\\s*(?:pass|key|code|pw|pwd|κλειδ[ίι])|(?:κλειδ[ίι]|pass|pw|pwd)(?=\\s*(?:wi-?fi|wlan|[:=]))|wpa2?|(?:κωδικ[όο]ς|c[óo]digo|codice)\\s+(?:(?:για|το|την|τη|του|της|de|del|della|la|il|el)\\s+){0,2}(?:wi-?fi|wlan|π[όο]ρτας?|εισ[όο]δου|puerta|entrada|porta|portone|ingresso|accesso|acceso))`;
  // «… for the door is»: a few small words, none of them about a journey
  const WORDS = `(?:\\s+(?!(?:train|bus|line|flight|tram|metro|room|platform|gate|track|τρ[έε]νο|λεωφορε[ίι]ο|γραμμ[ήη]|πτ[ήη]ση|δωμ[άα]τιο|zug|gleis|zimmer|linie|flug|tren|l[íi]nea|vuelo|and[ée]n|habitaci[óo]n|treno|volo|binario|camera|stanza|linea)(?![\\p{L}]))[\\p{L}/'’-]{1,16}){0,5}?`;
  const MONEY = '(?!\\s?(?:€|£|\\$|¥|zł|kč|ft|lei|kr|euro?s?|ευρώ|[A-Z]{3}(?![\\p{L}\\p{N}])))';
  const NOTIME = '(?![.:,/]\\d)';
  const VAL = `(?<v>\\d{2,}(?:[ .-]\\d{2,}){1,5}(?![\\p{L}\\p{N}])${NOTIME}|(?=[A-Za-z-]*\\d)[A-Za-z0-9][A-Za-z0-9-]{2,}(?![\\p{L}\\p{N}])${NOTIME})(?:#|\\*)*`,
    CAPS = `(?<v>[A-Z]{4,16})(?![\\p{L}\\p{N}-])`,
    ANY = `(?<v>[^\\s<>,;()"«»]{3,40})`;
  // the numbers of trains and flights that are written together
  const TRAIN = /^(?:ICE?|IR[E]?|IRN|EC[E]?|EN|NJ|RJX?|REX?|RB|RS|S|U|D|R|TGV|TER|AVE|AVLO|ALVIA|FR|FA|FB|REG|RV|EIP|EIC|TLK|SC|LE|RJ|OBB|FLX|EST|THA|SJ|IC|AVANT|MD|EUROCITY|BUS|LINE|A|B|N|M|T)-?\d{1,5}$/i,
    YEAR = /^20[2-4]\d$/;
  // i18n-on
  // is this word a code? strong: the word before it says so clearly («PIN», «number:»)
  const isCode = (v, strong, loud) => {
    const d = v.replace(/\D/g, '').length;
    if (TRAIN.test(v)) return false;
    if (/^\d{1,2}[ .-]\d{1,2}[ .-]\d{2,4}$/.test(v)) return false; // (a date)
    if (/^[\d .-]+$/.test(v)) return d >= (strong ? 3 : 5) && !(YEAR.test(v) && !strong);
    if (/^\d+(?:st|nd|rd|th|h|am|pm|min|km|m|x|η|ος)$/i.test(v)) return false;
    if (/^[A-Z]+$/.test(v) && loud) return false; // (RESERVATION REQUIRED)
    return d ? v.length >= 4 && (/[A-Z]/.test(v) || strong) : /^[A-Z]{5,}$/.test(v) || (/^[A-Z]{4,}$/.test(v) && strong);
  };
  const rBook = RX(`${B0}(?<k>${BOOK})(?<m>(?![\\p{L}\\p{N}])${MID})(?<s>${SEP})${VAL}${MONEY}`),
    rCode = RX(`${B0}(?<k>${CODE})(?<m>(?![\\p{L}\\p{N}])${MID})(?<s>${SEP}|${WORDS}${SEP})${VAL}${MONEY}`),
    rOpen = RX(`${B0}(?<k>${OPEN})(?<m>(?![\\p{L}\\p{N}])${MID})(?<s>${WORDS}${SEP})${VAL}${MONEY}`),
    // letters only: «RXKQPL»
    rCaps = RX(`${B0}(?<k>${BOOK}|${CODE}|${OPEN})(?<m>(?![\\p{L}\\p{N}])${MID})(?<s>${SEP})${CAPS}`),
    // «Wifi pass: hunter», «password = sunshine!»: with the sign, any word
    rWord = RX(`${B0}(?<k>${OPEN})(?<m>(?![\\p{L}\\p{N}])${MID})(?<s>${WORDS}${TAG}(?:[:=]|(?<!\\p{L})(?:is|ist|lautet|es|[èe]|είναι)(?=\\s))${TAG})${ANY}`),
    // «Wi-Fi: Hotel5 / hunter22»
    rWifi = RX(`${B0}(?<k>wi-?fi|wlan)(?<m>)(?<s>${TAG}[:=]${TAG}(?:[^\\s<>,;]{1,32}\\s*[/|,]\\s*)?)(?<v>(?=[^\\s<>,;]*\\d)[^\\s<>,;]{4,40})`);
  const put = (s, r, ok) =>
    s.replace(r, (...a) => {
      const g = a[a.length - 1];
      if (!ok(g)) return a[0];
      return g.k + g.m + g.s + '•••';
    });
  const FREE = /^(?:δωρε[άα]ν|free|gratis|kostenlos|ναι|yes|no|όχι|ja|nein|s[ìí]|none|open|ανοιχτ[όο])[.!]?$/i;
  function said(s) {
    if (!/\p{L}/u.test(s)) return s;
    s = put(s, rOpen, g => isCode(g.v, true));
    s = put(s, rWifi, g => !/•/.test(g.v));
    s = put(s, rWord, g => !/•/.test(g.v) && !FREE.test(g.v) && !/^\d{1,2}[:.]\d{2}$/.test(g.v));
    s = put(s, rBook, g => isCode(g.v, /[:=#]/.test(g.s) || !!g.m.trim()));
    s = put(s, rCode, g => isCode(g.v, true));
    return put(s, rCaps, g => isCode(g.v, /[:=#]/.test(g.s) || !!g.m.trim(), !/[:=#]/.test(g.s) && !/^pnr$/i.test(g.k) && g.k === g.k.toUpperCase()));
  }
  function list(T = A?.T) {
    if (!T) return [];
    const S = T === A.T ? A.S.get('tc.seats.' + A.curId, {}) : {};
    return [
      ...new Set(
        [T.pass?.ref, ...(T.tickets || []).map(t => t.code), ...(T.stays || []).map(s => s.code), ...Object.values(S).map(s => s.code)].flatMap(c => [
          String(c || '').trim(),
          ...String(c || '').split(/[\s,;/]+/)
        ])
      )
    ]
      .filter(c => c.length > 3 && (/\d/.test(c) || /^[A-Z]{5,}$/.test(c)))
      .sort((a, b) => b.length - a.length);
  }
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // (the code 1211 is not a part of 12115)
  const box = (s, L) => L.reduce((t, c) => (t.includes(c) ? t.replace(RX(`(?<![\\p{L}\\p{N}])${esc(c)}(?![\\p{L}\\p{N}])`, 'gu'), '•••') : t), s);
  // these hold no words
  const SKIP = new Set(['geom', 'id', 'date', 'lat', 'lon', 'mode', 'schema', 'currency']);
  function hide(x, L = list()) {
    if (typeof x === 'string') return said(box(x, L));
    if (Array.isArray(x)) return x.map(y => hide(y, L));
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, SKIP.has(k) ? v : hide(v, L)]));
    return x;
  }
  (window.TCX = window.TCX || []).push({init: api => (A = api)});
  return {hide: (x, L) => hide(x, L), list};
})();

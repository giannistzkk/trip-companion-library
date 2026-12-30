'use strict';
/* Dromolo — reads the confirmation of a stay (hostel, hotel, hut) from plain text, with rules and without internet, in the five languages of
   the app: name, arrival, departure, nights, room, meals, total, deposit and its last day, terms of cancellation, code. What is not written
   stays empty: the name of a person is not the name of a hut, and the last day of a payment is not a day of the trip.
   window.TCStayRead = {parse(text, {year, days, code}), words(text), cancelled(text)} */
window.TCStayRead = (() => {
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const pad = n => String(n).padStart(2, '0');
  // the same length as the text, so that a place found in one is the same place in the other
  const fold = s => [...String(s)].map(c => (c.length === 1 ? c.toLowerCase().normalize('NFD')[0] || c : c)).join('').replace(/ς/g, 'σ');
  const L0 = '(?<![\\p{L}\\p{N}])',
    L1 = '(?![\\p{L}\\p{N}])';
  const rx = (s, f = 'u') => new RegExp(`${L0}(?:${s})${L1}`, f);
  // i18n-off
  // words that only a place to sleep has (folded letters)
  const STRONG = [
    'hotel|hostel|ostello|albergue|albergo|jugendherberge|guest ?house|b&b|bed (?:and|&) breakfast|pension(?:e)?|gasthof|gasthaus|rifugio|refuge|refugio|(?:mountain )?hut|berghutte|hutte|camping|campsite|aparthotel|ξενοδοχει(?:ο|ου|α)|ξενων(?:ασ|α)|καταφυγι(?:ο|ου)|πανσιον',
    'dorm|dormitory|dormitorio|schlafsaal|matratzenlager|camerata|κοιτωνα(?:σ)?|(?:double|twin|single|triple|family|private|shared|deluxe|standard) room|rooms?|bed ?room|suite|apartment|studio|bungalow|δωματι(?:ο|α|ου)|διαμερισμα|habitacion(?:es)?|zimmer|(?:doppel|einzel|mehrbett|familien)zimmer|camer[ae]|stanz[ae]|apartamento|appartamento|ferienwohnung|unterkunft|alojamiento|alloggio|καταλυμα(?:τοσ)?|accommodation',
    'nights?|νυχτ(?:α|εσ|ων)|διανυκτερευσ(?:η|εισ|η)|noches?|nachte?n?|ubernachtung(?:en)?|nott[ei]|pernottament[oi]|pernoctacion(?:es)?',
    'your stay|the stay|stay in|stay at|διαμον(?:η|ησ|ησασ)|estancia|aufenthalt|soggiorno',
    'half[ -]?board|full[ -]?board|breakfast|ημιδιατροφη|πληρησ διατροφη|πρωινο|πρωινου|media pension|pension completa|desayuno|halbpension|vollpension|fruhstuck|mezza pensione|pensione completa|(?:prima )?colazione|all[ -]?inclusive',
    'check[ -]?out|check[ -]?in|anreise|abreise|(?:fecha de )?entrada|(?:data di )?arrivo e partenza|αφιξη και αναχωρηση'
  ].map(s => rx(s, 'gu'));
  const NOTSTAY = rx('flight|boarding|πτηση|vuelo|flug|volo|platform|αποβαθρα|gleis|binario|anden|coach|βαγονι|wagen|carrozza|train|τρενο|zug|tren|treno', 'gu');
  // a sentence about these holds a day that is not of the stay
  const PAY = rx('deposit|prepay(?:ment)?|pre-?payment|down ?payment|προκαταβολη(?:σ)?|προπληρωμη|anzahlung|vorauszahlung|deposito|senal|anticipo|acconto|caparra', 'gu'),
    CANCEL = rx('cancel(?:led|lation|ation|s|ed)?|ακυρωσ(?:η|εισ|ησ)|ακυρωσετε|ακυρωθει|cancela(?:r|cion|ciones|da)|stornier(?:en|bar|t|ung)|stornierungsbedingungen|storno|annull(?:are|amento|azione|ata)|cancellazione|disdetta|no-?show|refund(?:able|ed)?', 'gu'),
    OTHERDAY = rx('book(?:ed|ing) (?:on|date|made)|date of (?:booking|issue)|issued(?: on)?|order(?:ed)? (?:on|date)|invoice date|sent|ημερομηνια (?:κρατησησ|εκδοσησ)|fecha de (?:la )?(?:reserva|emision)|buchungsdatum|gebucht am|rechnungsdatum|data (?:di |della )?prenotazione|prenotato il|pay(?:able|ment)?(?: is)? (?:by|before|due|until)|to be paid|balance|due|πληρωμη|πληρωτεο|εξοφληση|υπολοιπο|pagar|pago|zahlbar|zahlung|bezahlen|restbetrag|pagamento|saldo', 'gu');
  const TOTAL = rx('grand total|total(?: (?:amount|price|cost|sum|due))?|amount(?: is)?|price|συνολο|συνολικ(?:ο|η|α)(?: (?:ποσο|τιμη|κοστοσ))?|τελικη τιμη|(?:importe|precio|coste) total|importe|gesamt(?:betrag|preis|summe)?|summe|endpreis|(?:prezzo|importo|costo) totale|totale', 'gu'),
    NOTTOTAL = rx('per night|a night|/ ?night|ανα (?:νυχτα|διανυκτερευση)|τη νυχτα|por noche|pro nacht|per notte|a notte|tax(?:es)?|φοροσ|φοροι|τελοσ|tasa(?:s)?|kurtaxe|ortstaxe|steuer|mwst|vat|φπα|iva|tassa|imposta|balance|remaining|rest(?:betrag)?|υπολοιπο|saldo|restante|resto|discount|εκπτωση|descuento|rabatt|sconto|per person|ανα ατομο|por persona|pro person|a persona|fee|extra', 'gu');
  const GONE =
    /(?:(?:has|have) been|was|were|is now|is|successfully) cancell?ed|cancell?ation (?:confirmation|confirmed)|confirmation of (?:your )?cancell?ation|we (?:have )?cancell?ed|(?:εχει )?ακυρωθηκε|ακυρωθει (?:η|με επιτυχια)|επιβεβαιωση ακυρωσησ|ha sido (?:cancelad|anulad)[ao]|(?:reserva|reservacion) cancelada|confirmacion de (?:la )?cancelacion|(?:wurde|ist) (?:\S+ )?storniert|stornierungsbestatigung|stornobestatigung|bestatigung (?:der|ihrer) stornierung|e stata (?:annullata|cancellata)|prenotazione (?:annullata|cancellata)|conferma (?:di )?(?:cancellazione|annullamento)|^\s*cancelled\s*$|^\W*(?:booking|reservation) cancell?ed/mu;
  const IFGONE = /\b(?:if|unless|when|free|until|before|can be|may be|will be|must be)\b|αν |εαν |δωρεαν|εωσ|μεχρι|\bsi\b|hasta|gratuit|gratis|\bwenn\b|\bfalls\b|kostenlos|kostenfrei|\bbis\b|\bse\b|entro|fino/u;
  const MONEY = '€|EUR|euros?|ευρώ|CHF|Fr\\.|US\\$|\\$|USD|£|GBP|kr\\.?|SEK|NOK|DKK|Kč|CZK|zł|PLN|Ft|HUF|lei|RON|RSD|din\\.?|ден|MKD|лв\\.?|BGN|KM|BAM|TRY|₺|ALL|CAD|AUD|JPY|¥',
    ISO = {'€': 'EUR', euro: 'EUR', euros: 'EUR', ευρώ: 'EUR', 'fr.': 'CHF', us$: 'USD', $: 'USD', '£': 'GBP', kč: 'CZK', zł: 'PLN', ft: 'HUF', lei: 'RON', din: 'RSD', 'din.': 'RSD', ден: 'MKD', лв: 'BGN', 'лв.': 'BGN', km: 'BAM', '₺': 'TRY', '¥': 'JPY'};
  const NUM = '\\d{1,3}(?:[.,\'’\\u00a0 ]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?',
    SUM = new RegExp(`(?<![\\p{L}\\p{N}.,])(?:(${MONEY})\\s?(${NUM})|(${NUM})(?:,[-–—])?\\s?(${MONEY}))(?![\\p{L}\\p{N}])`, 'giu');
  const ROOM = /(?:dorm(?:itory)?|room|suite|apartment|studio|bungalow|δωμάτιο|δωματιο|κοιτώνας|διαμέρισμα|habitaci[óo]n|dormitorio|apartamento|\p{L}*zimmer|schlafsaal|(?:matratzen)?lager|ferienwohnung|camera|camerata|stanza|appartamento)/iu;
  const BRAND = /^(?:booking(?:\.com)?|hostelworld|airbnb|agoda|expedia|hotels?\.com|trivago|tripadvisor|hotel|hostel|guest ?house|your|the|our|this)$/i;
  const NAMEW = 'Hotel|Hôtel|Hostel|Hostal|Ostello|Albergue|Albergo|Rifugio|Refuge|Refugio|Hütte|Berghütte|Jugendherberge|Guest ?[Hh]ouse|B&B|Bed (?:&|and) Breakfast|Pension|Pensione|Pensión|Gasthof|Gasthaus|Residence|Residenza|Camping|Aparthotel|Apartments|Apartamentos|Appartamenti|Inn|Lodge|Backpackers|Ξενοδοχείο|Ξενώνας|Καταφύγιο|Πανσιόν';
  // i18n-on
  const near = (r, s) => [...s.matchAll(r)].map(m => m.index);

  // the text in sentences: a full stop after a number or a short month does not end one
  function sentences(text) {
    const out = [];
    for (const line of text.split('\n')) {
      let at = 0;
      for (const m of line.matchAll(/(?<!\d)(?<!\b\p{L}{1,3})[.!?;](?:\s+)(?=[\p{Lu}\d"«(])/gu)) {
        out.push(line.slice(at, m.index + 1));
        at = m.index + m[0].length;
      }
      out.push(line.slice(at));
    }
    return out.map(s => s.trim()).filter(Boolean);
  }
  // every day in a text: [{iso, i, n}]. «6–8 July», «6. bis 8. Juli», «del 6 al 8 de julio»: the first takes the month of the second
  function dates(s, year, days = []) {
    const mon = w => window.TCDocs.monOf(w),
      out = [],
      put = (i, n, y, m, d) => {
        if (out.length > 40 || m < 1 || m > 12 || d < 1 || d > 31 || out.some(x => i < x.i + x.n && x.i < i + n)) return false;
        const t = new Date(Date.UTC(+y, m - 1, d));
        if (t.getUTCDate() !== +d) return false;
        out.push({iso: `${y}-${pad(m)}-${pad(d)}`, i, n});
        return true;
      },
      Y = y => (!y ? year : String(y).length === 2 ? '20' + y : y);
    for (const m of s.matchAll(/(?<!\d)(\d{4})-(\d\d)-(\d\d)(?!\d)/g)) put(m.index, m[0].length, m[1], +m[2], +m[3]);
    // numbers: the day first, unless that is not a day, or only the other way is in the trip
    const N = [...s.matchAll(/(?<![\d.,/])(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?![\d/])/g)],
      us = N.length && N.every(m => +m[1] <= 12) && (N.some(m => +m[3] > 12) || (!N.some(m => days.includes(`${Y(m[4])}-${pad(m[3])}-${pad(m[1])}`)) && N.some(m => days.includes(`${Y(m[4])}-${pad(m[1])}-${pad(m[3])}`))));
    N.forEach(m => (us ? put(m.index, m[0].length, Y(m[4]), +m[1], +m[3]) : put(m.index, m[0].length, Y(m[4]), +m[3], +m[1])));
    // «6/7 - 8/7/2027»: the first without a year
    for (const m of s.matchAll(/(?<![\d.,/])(\d{1,2})[./](\d{1,2})\.?(?=\s*(?:[-–—]|to|bis|al?|έως|ως|μέχρι)\s*\d{1,2}[./]\d{1,2}[./]\d{2,4})/giu)) put(m.index, m[0].length, year, +m[2], +m[1]);
    const W = `(\\d{1,2})(?:st|nd|rd|th|η|ης|ª|º|°|\\.)?\\s+(?:de\\s+|of\\s+|του\\s+)?(\\p{L}{3,12})\\.?(?:,?\\s+(?:de(?:l)?\\s+)?(\\d{4})(?!\\d))?`;
    for (const m of s.matchAll(new RegExp(`(?<![\\p{L}\\p{N}:.,/])(\\d{1,2})(?:st|nd|rd|th|η|ª|º|\\.)?\\s*(?:[-–—]|to|bis(?: zum)?|al?|έως(?: τις)?|ως|μέχρι(?: τις)?|fino al)\\s*(?=${W})`, 'giu')))
      if (mon(m[3])) put(m.index, m[1].length, Y(m[4]), mon(m[3]), +m[1]);
    for (const m of s.matchAll(new RegExp(`(?<![\\p{L}\\p{N}:/])${W}`, 'giu'))) if (mon(m[2])) put(m.index, m[0].length, Y(m[3]), mon(m[2]), +m[1]);
    for (const m of s.matchAll(/(?<![\p{L}\p{N}])(\p{L}{3,12})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*[-–—]\s*(\d{1,2})(?:st|nd|rd|th)?)?(?!\s*[:.]\d)(?:,?\s+(\d{4})(?!\d))?(?![\p{L}\d])/giu))
      if (mon(m[1])) {
        const k = m[0].indexOf(m[2], m[1].length);
        if (put(m.index, k + m[2].length, Y(m[4]), mon(m[1]), +m[2]) && m[3]) put(m.index + k + m[2].length + 1, 1, Y(m[4]), mon(m[1]), +m[3]);
      }
    return out.sort((a, b) => a.i - b.i);
  }
  const words = text => {
    const f = fold(text);
    return {stay: STRONG.filter(r => (r.lastIndex = 0, r.test(f))).length, move: new Set(f.match(NOTSTAY) || []).size};
  };
  const cancelled = text =>
    sentences(text).some(s => {
      const f = fold(s),
        m = GONE.exec(f);
      return !!m && !IFGONE.test(f.slice(Math.max(0, m.index - 40), m.index + m[0].length + 25));
    });

  function meals(text) {
    const f = fold(text),
      no = /(?:not? (?:included )?|without |χωρισ |δεν περιλαμβαν\S+ |sin |ohne |senza |non inclus\S )$/,
      has = r => [...f.matchAll(rx(r, 'gu'))].some(m => !no.test(f.slice(Math.max(0, m.index - 24), m.index)) && !/^\s*(?:is |are )?(?:not included|extra|nicht|non inclus|no inclu|δεν)/.test(f.slice(m.index + m[0].length)));
    if (has('all[ -]?inclusive')) return tr('όλα πληρωμένα');
    if (has('full[ -]?board|πληρησ διατροφη|pension completa|vollpension|pensione completa')) return tr('πλήρης διατροφή');
    if (has('half[ -]?board|ημιδιατροφη|media pension|halbpension|mezza pensione')) return tr('ημιδιατροφή');
    if (has('breakfast|πρωινο|desayuno|fruhstuck|(?:prima )?colazione')) return tr('με πρωινό');
    return '';
  }
  function room(S) {
    for (const s of S) {
      const m = ROOM.exec(s);
      if (!m) continue;
      const beds = /(?<!\d)((?!1[\s-]*beds?\s+in)\d{1,2}(?:\s?[-–/]\s?\d{1,2})?)[\s-]*(?:beds?|κρεβατι(?:α|ων)|κρεβάτια|κρεβατιών|camas|bett(?:en)?|letti|posti letto|persons?|personen|person)/iu.exec(s),
        n = +(/(?<![\d.,/-])(\d)\s*(?:x|×)?\s*(?:\p{L}+\s+){0,2}(?:rooms|δωμάτια|habitaciones|\p{L}*zimmer|camere)(?!\p{L})/iu.exec(s)?.[1] || /(?<![\d.,/-])(\d)\s*[x×]\s/iu.exec(s)?.[1] || 1);
      const many = t => (n > 1 ? `${n} × ${t}` : t);
      if (/dorm|κοιτ[ώω]ν|schlafsaal|lager|camerata/iu.test(m[0])) {
        const b = beds?.[1].replace(/\s/g, '').replace('–', '-');
        return many(b ? tr('κοιτώνας {n} κρεβατιών').replace('{n}', b) : tr('κοιτώνας'));
      }
      // «Room: Deluxe double», otherwise the words around it that say which
      const lab = /(?:^|[^\p{L}])(?:room(?: type)?|δωμάτιο|τύπος δωματίου|habitaci[óo]n|zimmer(?:typ|kategorie)?|camera)\s*:\s*([^\n,;]{3,60})/iu.exec(s);
      if (lab) return many(lab[1].trim());
      const k = new RegExp(`((?:(?!(?:x|in|at|a|an|the|your|one|for|with|of|and|is|to|στο|σε|ένα|μια|το|για|en|una?|el|la|su|para|de|im|ein(?:e|em)?|das|für|ihr|mit|per|di|in|con|vostra)(?!\\p{L}))\\p{L}[\\p{L}-]*\\s+){0,3})(${ROOM.source})((?:\\s+(?!(?:for|from|is|has|με|από|για|para|del|für|vom|von|per|dal|and|και|y|und|e)(?!\\p{L}))(?:doble|individual|triple|familiar|privada|doppia|singola|matrimoniale|tripla|familiare|privata|δίκλινο|μονόκλινο|τρίκλινο))?)`, 'iu').exec(s);
      const t = k ? (k[1] + k[2] + (k[3] || '')).trim() : m[0];
      return many(t);
    }
    return '';
  }
  // a name only when the text says it is one: a label, «your stay at …», or the words Hotel, Hostel, Rifugio next to capitals
  function name(text) {
    const cap = "[\\p{Lu}\\d][\\p{L}\\p{N}'’&.-]*",
      link = '(?:\\s+(?:de|di|del|della|dello|da|do|du|des|la|le|les|el|los|las|and|the|of|am|an|der|im|in|zum|zur|και|του|της|&|[-–])){0,2}',
      more = `(?:${link}\\s+${cap}){0,6}`;
    const good = s => {
      s = String(s || '')
        .replace(/[\s.,;:–-]+$/, '')
        .replace(/\s+(?:for|from|on|in|για|από|para|für|vom|per|dal)$/i, '')
        .trim();
      return s.length > 2 && s.length < 70 && !BRAND.test(s) && !/@|\bcom\b/.test(s) ? s : '';
    };
    // i18n-off
    const T = [
      new RegExp(`(?:^|\\n)\\s*(?:name of (?:the )?property|property(?: name)?|accommodation|hotel name|hostel name|hotel|hostel|hut|κατάλυμα|ξενοδοχείο|όνομα καταλύματος|alojamiento|nombre del (?:hotel|alojamiento)|unterkunft|name der unterkunft|struttura|alloggio|nome (?:della struttura|dell'hotel))\\s*:\\s*([^\\n]{3,70})`, 'iu'),
      new RegExp(`(?<![\\p{L}])(?:[Ss]tay|[Bb]ooking|[Rr]eservation|[Rr]oom|[Nn]ights?|διαμονή(?: σας| σου)?|κράτηση(?: σας| σου)?|[Rr]eserva|[Ee]stancia|[Bb]uchung|[Aa]ufenthalt|[Rr]eservierung|[Pp]renotazione|[Ss]oggiorno)\\s+(?:is confirmed\\s+)?(?:at|with|στο|στην?|στον|en(?: el| la)?|im|in der|bei|presso|all['’]|al|a)\\s+(?:the\\s+)?(${cap}${more})`, 'u'),
      new RegExp(`(?<![\\p{L}])((?:${cap}\\s+){1,4}(?:${NAMEW})(?:\\s+${cap}){0,3})`, 'u'),
      new RegExp(`(?<![\\p{L}])((?:${NAMEW})(?:${link}\\s+${cap})(?:${link}\\s+${cap}){0,4})`, 'u'),
      /(?<!\p{L})(\p{Lu}\p{L}+(?:hütte|haus))(?!\p{L})/u
    ];
    // i18n-on
    for (const [i, r] of T.entries())
      for (const l of i ? text.split('\n') : [text]) {
        let s = r.exec(l)?.[1];
        // «Your Hotel», «Dear Hotel guest», the shops that sell rooms: not a name
        if (s && i > 1) s = s.replace(/^(?:Your|The|Our|This|Dear|At|Welcome|Το|Στο|Su|El|Ihr|Il|Il Suo)\s+/u, '');
        s = good(s);
        if (s && !(i > 1 && /^(?:Hotel|Hostel|Hut|Pension)\s+(?:Details|Name|Address|Policy|Policies|Information|Confirmation|Booking|Reservation|Voucher)/i.test(s))) return s;
      }
    return '';
  }

  // days: the days of the trip (ISO). code(text): the code of the booking, by the rules of the tickets
  function parse(text, {year = '', days = [], code} = {}) {
    text = String(text || '')
      .slice(0, 60000)
      .replace(/\S{80,}/g, x => x.slice(0, 80)); // (no word is that long: a link, or something broken)
    const S = sentences(text),
      w = words(text);
    const R = {kind: 'stay', name: name(text), from: '', to: '', nights: 0, room: room(S), meals: meals(text), total: null, cur: '', dep: null, depcur: '', due: '', paid: false, terms: '', code: code ? code(text) : '', addr: '', phone: '', time: '', words: w, off: cancelled(text)};
    // ---------- the days
    const D = [];
    S.forEach((s, k) => {
      const f = fold(s),
        pay = near(PAY, f).length > 0,
        can = near(CANCEL, f).length > 0,
        other = near(OTHERDAY, f).length > 0;
      dates(s, year, days).forEach(d => {
        // what stands before a day in its own part of the sentence says what kind of day it is
        const sleep = STRONG.some(r => ((r.lastIndex = 0), r.test(f)));
        D.push({...d, k, kind: pay ? 'pay' : can ? 'cancel' : other && !sleep ? 'other' : 'stay'});
      });
    });
    // a label and its day may be on two lines: «Deposit due» / «10 Jan 2027»
    D.forEach(d => {
      if (d.kind !== 'stay' || d.k === 0 || S[d.k].length > 40) return;
      const f = fold(S[d.k - 1]);
      if (f.length > 60 || dates(S[d.k - 1], year, days).length) return;
      if (near(PAY, f).length) d.kind = 'pay';
      else if (near(CANCEL, f).length) d.kind = 'cancel';
      else if (near(OTHERDAY, f).length) d.kind = 'other';
    });
    const nm = /(?<![\d.,/-])(\d{1,2})\s*(?:nights?|νύχτ(?:α|ες)|νυχτ(?:α|ες)|διανυκτερεύσεις|διανυκτέρευση|noches?|n[äa]chte?|übernachtung(?:en)?|nott[ei]|pernottament[oi])(?!\p{L})/iu.exec(text),
      n = nm ? +nm[1] : 0;
    const all = [...new Set(D.filter(d => d.kind === 'stay').map(d => d.iso))],
      IN = 'check[ -]?in|arrival|arrive|arriving|αφιξη|llegada|entrada|anreise|ankunft|arrivo',
      OUT = 'check[ -]?out|departure|depart|leaving|αναχωρηση|salida|abreise|abfahrt|partenza';
    // the day that is nearest after its label
    const after = lab => {
      const f = S.map(fold);
      for (let k = 0; k < S.length; k++)
        for (const m of f[k].matchAll(rx(lab, 'gu'))) {
          const L = D.filter(d => d.kind === 'stay' && ((d.k === k && d.i > m.index) || (d.k === k + 1 && !D.some(q => q.k === k && q.i > m.index))));
          if (L[0]) return L[0].iso;
        }
      return '';
    };
    let a = after(IN),
      b = after(OUT);
    if (!(a && b && a < b)) {
      const two = all.length > 2 && days.length ? all.filter(x => days.includes(x) || days.includes(prev(x))) : all,
        L = (two.length >= 2 ? two : all).slice(0, 2).sort();
      [a, b] = L.length === 2 ? L : [L[0] || a || '', ''];
      // two days, but the nights say another thing: the nights count from the first
      if (a && b && n && diff(a, b) !== n && diff(a, b) > 60) b = '';
    }
    if (a && !b && n) b = plus(a, n);
    R.from = a;
    R.to = b;
    R.nights = a && b ? diff(a, b) : n;
    R.said = n; // (the nights that the text itself writes)
    // ---------- the amounts
    const M = [];
    S.forEach((s, k) => {
      const f = fold(s);
      for (const m of s.matchAll(SUM)) {
        const v = TCNum(String(m[2] || m[3]).replace(/[\s\u00a0'’]/g, '')),
          c = String(m[1] || m[4]).toLowerCase();
        if (v == null) continue;
        // the nearest word before it in its own part of the sentence, otherwise right after it, otherwise the line above
        const from = Math.max(0, ...[...s.slice(0, m.index).matchAll(/[;]|,\s|\s(?:and|και|y|und|e)\s/giu)].map(x => x.index + 1)),
          bef = f.slice(from, m.index),
          aft = f.slice(m.index + m[0].length, m.index + m[0].length + 26),
          up = bef.trim().length < 3 && k ? f0(S[k - 1]) : '';
        const last = r => Math.max(-1, ...near(r, bef)),
          kind = (() => {
            const P = [['pay', last(PAY)], ['no', last(NOTTOTAL)], ['total', last(TOTAL)]].sort((x, y) => y[1] - x[1])[0];
            if (near(NOTTOTAL, aft).some(i => i < 14)) return 'no';
            if (P[1] >= 0) return P[0];
            if (near(PAY, aft).some(i => i < 16)) return 'pay';
            if (up) return near(PAY, up).length ? 'pay' : near(NOTTOTAL, up).length ? 'no' : near(TOTAL, up).length ? 'total' : '';
            return '';
          })();
        M.push({v, c: ISO[c] || (/^kr/.test(c) ? 'kr' : c.toUpperCase()), kind, k});
      }
    });
    const tot = M.filter(m => m.kind === 'total').sort((x, y) => y.v - x.v)[0] || M.filter(m => !m.kind).sort((x, y) => y.v - x.v)[0],
      dep = M.find(m => m.kind === 'pay');
    if (tot) (R.total = tot.v), (R.cur = tot.c);
    if (dep) {
      R.dep = dep.v;
      R.depcur = dep.c;
      const d = D.find(x => x.kind === 'pay' && Math.abs(x.k - dep.k) <= 2);
      R.due = d ? d.iso : '';
      R.paid = S.slice(Math.max(0, dep.k - 1), dep.k + 2).some(s => /deposit (?:has been |was )?(?:paid|received)|(?:paid|received) (?:a |the |your )?deposit|προκαταβολη (?:πληρωθηκε|εχει πληρωθει|εισπραχθηκε)|λαβαμε την προκαταβολη|deposito (?:ha sido )?(?:pagado|recibido)|anzahlung (?:ist |wurde )?(?:bezahlt|erhalten|eingegangen)|acconto (?:e stato )?(?:pagato|versato|ricevuto)/u.test(fold(s)));
    }
    // ---------- the rest
    R.terms = (S.find(s => near(CANCEL, fold(s)).length && s.length > 12 && !GONE.test(fold(s))) || '').replace(/\s+/g, ' ').slice(0, 200);
    const line = r => (r.exec(text)?.[1] || '').trim().replace(/\s+/g, ' ');
    R.addr = line(/(?:^|\n)\s*(?:address|διεύθυνση|direcci[óo]n|adresse|anschrift|indirizzo)\s*:\s*([^\n]{5,120})/iu);
    R.phone = line(/(?:phone|telephone|tel\.?|τηλ(?:έφωνο|\.)?|tel[ée]fono|telefon|telefono)\s*(?:no\.?)?\s*:?\s*(\+?[\d(][\d ()/.-]{6,20}\d)/iu);
    R.time = line(/(?:check[ -]?in|άφιξη|llegada|anreise|arrivo)[^\n]{0,40}?(?:from|after|από|μετά τις|a partir de(?: las)?|desde(?: las)?|ab|dalle|dopo le)\s+(\d{1,2}[:.]\d{2})(?!\d)/iu).replace('.', ':');
    R.sure = !!R.from && (!!R.to || !!R.nights) && w.stay > 0;
    return R;
  }
  const f0 = s => (s.length < 60 ? fold(s) : ''),
    T = x => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)),
    diff = (a, b) => Math.round((T(b) - T(a)) / 864e5),
    plus = (a, n) => new Date(T(a) + n * 864e5).toISOString().slice(0, 10),
    prev = a => plus(a, -1);
  return {parse, words, cancelled, dates, sentences, plus, diff};
})();

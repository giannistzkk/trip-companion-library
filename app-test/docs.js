'use strict';
// Reads trip documents on the phone (no network, no AI): PDF, Word (.docx/.doc), .odt, .rtf, .txt/.md
// and turns free text into a draft trip (tripapp/1) with simple rules. window.TCDocs = {extract, textToTrip, voiceToTrip}
window.TCDocs = (() => {
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const utf8 = new TextDecoder('utf-8');

  // ---------- zip (docx / odt) with the browser's own inflate
  // (never more than max: a small file made on purpose can open to gigabytes and close the app)
  async function inflateRaw(u8, max = 60e6) {
    const r = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),
      L = [];
    let n = 0;
    for (let x; !(x = await r.read()).done; ) {
      if ((n += x.value.length) > max) {
        r.cancel().catch(() => {});
        throw new Error(tr('Το αρχείο είναι πολύ μεγάλο'));
      }
      L.push(x.value);
    }
    const out = new Uint8Array(n);
    let at = 0;
    for (const x of L) {
      out.set(x, at);
      at += x.length;
    }
    return out;
  }
  async function unzip(buf, want) {
    const u8 = new Uint8Array(buf),
      dv = new DataView(buf),
      out = {};
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error(tr('Το αρχείο δεν είναι έγκυρο Word/ODT.'));
    const n = dv.getUint16(e + 10, true);
    let p = dv.getUint32(e + 16, true);
    for (let i = 0; i < n && dv.getUint32(p, true) === 0x02014b50; i++) {
      const method = dv.getUint16(p + 10, true),
        csize = dv.getUint32(p + 20, true),
        nl = dv.getUint16(p + 28, true),
        xl = dv.getUint16(p + 30, true),
        cl = dv.getUint16(p + 32, true),
        off = dv.getUint32(p + 42, true);
      const name = utf8.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (!want(name)) continue;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true),
        data = u8.subarray(start, start + csize);
      out[name] = method === 0 ? data : await inflateRaw(data);
    }
    return out;
  }
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  function docxText(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml'),
      body = doc.getElementsByTagNameNS(W, 'body')[0];
    if (!body) return '';
    const pText = p => {
      let s = '';
      for (const n of p.getElementsByTagNameNS(W, '*')) {
        if (n.localName === 't') s += n.textContent;
        else if (n.localName === 'tab') s += '\t';
        else if (n.localName === 'br' || n.localName === 'cr') s += '\n';
      }
      return s;
    };
    const lines = [];
    for (const el of body.children) {
      if (el.localName === 'p') {
        const st = el.getElementsByTagNameNS(W, 'pStyle')[0]?.getAttributeNS(W, 'val') || '';
        const t = pText(el);
        lines.push(/heading|title|επικεφ/i.test(st) && t ? '## ' + t : t);
      } else if (el.localName === 'tbl')
        for (const tr of el.getElementsByTagNameNS(W, 'tr'))
          lines.push(
            '| ' +
              [...tr.children]
                .filter(c => c.localName === 'tc')
                .map(tc => [...tc.getElementsByTagNameNS(W, 'p')].map(pText).join(' ').trim())
                .join(' | ') +
              ' |'
          );
    }
    return lines.join('\n');
  }
  const ent = s =>
    s
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d))
      .replace(/&amp;/g, '&');
  function odtText(xml) {
    return ent(
      xml
        .replace(/<text:tab\/>/g, '\t')
        .replace(/<text:line-break\/>/g, '\n')
        .replace(/<\/table:table-cell>/g, ' | ')
        .replace(/<table:table-row[^>]*>/g, '\n| ')
        .replace(/<\/text:(p|h)>/g, '\n')
        .replace(/<[^>]+>/g, '')
    ).replace(/\|\s*\n(?!\|)/g, '|\n');
  }
  // legacy .doc: best effort — pick out readable text runs (UTF-16 for Greek, 8-bit for Latin)
  function docText(buf) {
    const u8 = new Uint8Array(buf),
      ok16 = c =>
        (c >= 32 && c < 0x250) ||
        (c >= 0x370 && c < 0x400) ||
        (c >= 0x2010 && c < 0x2070) ||
        c === 0x20ac ||
        c === 13 ||
        c === 9;
    const scan16 = o => {
      const runs = [];
      let r = '';
      for (let i = o; i + 1 < u8.length; i += 2) {
        const c = u8[i] | (u8[i + 1] << 8);
        if (ok16(c)) r += c === 13 ? '\n' : String.fromCharCode(c);
        else {
          if (r.replace(/[\s\W\d]/g, '').length >= 3) runs.push(r);
          r = '';
        }
      }
      if (r) runs.push(r);
      return runs.join('\n');
    };
    const a = scan16(0),
      b = scan16(1),
      t16 = a.length > b.length ? a : b;
    let t8 = '',
      r = '';
    for (const c of u8) {
      if ((c >= 32 && c < 127) || c === 13 || c === 9) r += c === 13 ? '\n' : String.fromCharCode(c);
      else {
        if (r.replace(/[^A-Za-z]/g, '').length >= 6) t8 += r + '\n';
        r = '';
      }
    }
    const letters = s => (s.match(/[A-Za-zΑ-Ωα-ωά-ώΆ-Ώ]/g) || []).length;
    return (letters(t16) >= letters(t8) * 0.6 ? t16 : t8).replace(/\n{3,}/g, '\n\n');
  }
  function rtfText(s) {
    const cp = /\\ansicpg(\d+)/.exec(s)?.[1] || '1252';
    let dec;
    try {
      dec = new TextDecoder('windows-' + cp);
    } catch (e) {
      dec = new TextDecoder('windows-1252');
    }
    s = s
      .replace(/\{\\\*[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '')
      .replace(/\{\\(fonttbl|colortbl|stylesheet|info)[\s\S]*?\}\}/g, '');
    return s
      .replace(/\\u(-?\d+)\??(\\'[0-9a-f]{2})?/gi, (m, n) => String.fromCharCode(n < 0 ? +n + 65536 : +n))
      .replace(/(\\'[0-9a-f]{2})+/gi, m =>
        dec.decode(
          new Uint8Array(
            m
              .split("\\'")
              .slice(1)
              .map(h => parseInt(h, 16))
          )
        )
      )
      .replace(/\\(par|line)\b ?/g, '\n')
      .replace(/\\tab\b ?/g, '\t')
      .replace(/\\cell\b ?/g, ' | ')
      .replace(/\\row\b ?/g, '\n')
      .replace(/\\[a-z]+-?\d* ?/gi, '')
      .replace(/\\([{}\\])/g, '$1')
      .replace(/[{}]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  async function pdfText(buf) {
    const lib = await import('./lib/pdf.min.js');
    lib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', document.baseURI).href;
    const pdf = await lib.getDocument({data: new Uint8Array(buf), isEvalSupported: false}).promise,
      out = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const items = (await (await pdf.getPage(i)).getTextContent()).items.filter(it => it.str !== undefined);
      const rows = new Map();
      items.forEach(it => {
        const y = Math.round(it.transform[5] / 3);
        (rows.get(y) || rows.set(y, []).get(y)).push(it);
      });
      [...rows.keys()]
        .sort((a, b) => b - a)
        .forEach(y => {
          const r = rows.get(y).sort((a, b) => a.transform[4] - b.transform[4]);
          let line = '',
            end = null;
          r.forEach(it => {
            const x = it.transform[4],
              h = Math.abs(it.transform[3]) || 10;
            if (end != null) line += x - end > h * 1.6 ? ' | ' : x - end > h * 0.15 ? ' ' : '';
            line += it.str;
            end = x + (it.width || 0);
          });
          if (line.trim()) out.push(line.includes(' | ') ? '| ' + line + ' |' : line);
        });
      out.push('');
    }
    return out.join('\n');
  }
  // file -> {kind: 'json'|'text', text}
  async function extract(file) {
    const name = (file.name || '').toLowerCase(),
      buf = await file.arrayBuffer(),
      head = new Uint8Array(buf.slice(0, 8));
    const isZip = head[0] === 0x50 && head[1] === 0x4b,
      isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46,
      isOle = head[0] === 0xd0 && head[1] === 0xcf;
    let text,
      inside = []; // the PDF tickets that an email carries
    if (isPdf || name.endsWith('.pdf')) text = await pdfText(buf);
    else if (isZip) {
      const f = await unzip(buf, n => n === 'word/document.xml' || n === 'content.xml');
      if (f['word/document.xml']) text = docxText(utf8.decode(f['word/document.xml']));
      else if (f['content.xml']) text = odtText(utf8.decode(f['content.xml']));
      else throw new Error(tr('Δεν αναγνωρίζω αυτό το αρχείο. Δοκίμασε PDF, Word (.docx) ή κείμενο.'));
    } else if (isOle || name.endsWith('.doc')) text = docText(buf);
    else if (window.TCMail?.is(new Uint8Array(buf), name, file.type)) {
      // an email saved as a file: its subject, its words, and the tickets attached to it (mail.js)
      const m = TCMail.read(new Uint8Array(buf)),
        T = [m.subject, m.text];
      for (const f of m.files) {
        const x = await pdfText(f.data.slice().buffer).catch(() => ''); // (a PDF that does not open: the words of the email are enough)
        T.push(x);
        inside.push(new File([f.data], f.name, {type: f.type}));
      }
      text = T.filter(Boolean).join('\n\n');
    } else {
      text = utf8.decode(buf).replace(/^\uFEFF/, '');
      if (/^\{\\rtf/.test(text)) text = rtfText(text);
      else if (/^\s*BEGIN:VCALENDAR/i.test(text)) text = window.TCMail?.ics(text) || text;
      else if (/\.x?html?$/.test(name) || /html/.test(file.type || '') || /^\s*(?:<!doctype html|<html[\s>])/i.test(text)) text = window.TCMail?.html(text) || text;
    }
    text = text
      .replace(/\r\n?/g, '\n')
      .replace(/[ \u00a0]+\n/g, '\n')
      .trim();
    const t = text.trimStart();
    return {
      kind: t.startsWith('{') && /"(days|title|schema)"/.test(t.slice(0, 4000)) ? 'json' : 'text',
      text,
      name: file.name || '',
      files: inside
    };
  }

  // ---------- free text -> draft trip
  const fold = s =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ς/g, 'σ');
  // the names of the months in the languages that a plan or a ticket comes in. A word is a month when it is one of them or its beginning
  // («Jul», «sept», «Ιουλ»); «Marseille» and «Augustiner» only look like one, and so do the short «set», «out»
  let MONTHS = null;
  function monOf(w) {
    if (!MONTHS) {
      MONTHS = [];
      ['el', 'en', 'es', 'de', 'it', 'fr', 'pt', 'nl'].forEach(l =>
        [{month: 'long'}, {month: 'long', day: 'numeric'}].forEach(o => {
          const f = new Intl.DateTimeFormat(l, {...o, timeZone: 'UTC'});
          for (let m = 0; m < 12; m++) {
            const x = f.formatToParts(new Date(Date.UTC(2027, m, 9))).find(p => p.type === 'month')?.value;
            if (x && /\p{L}/u.test(x)) MONTHS.push([fold(x), m + 1]);
          }
        })
      );
      // i18n-off
      'γεναρη φλεβαρη μαρτη απριλη μαη ιουνη ιουλη αυγουστο σεπτεμβρη οκτωβρη νοεμβρη δεκεμβρη'.split(' ').forEach((x, i) => MONTHS.push([x, i + 1], [x + 'σ', i + 1]));
      MONTHS.push(['maerz', 3], ['mrz', 3], ['ιανουαρη', 1], ['φεβρουαρη', 2], ['setiembre', 9]);
      // i18n-on
    }
    w = fold(w).replace(/[^\p{L}]/gu, '');
    return w.length < 3 || w === 'set' || w === 'out' ? 0 : MONTHS.find(([x]) => x.startsWith(w))?.[1] || 0;
  }
  const WDAY = /^(κυρ|δευ|τρι|τετ|πεμ|παρ|σαβ|mon|tue|wed|thu|fri|sat|sun)[a-zα-ω]*\.?,?\s+/;
  const pad = n => String(n).padStart(2, '0');
  // a date at the START of s (after weekday). returns {d, m, y, rest} or null
  function leadDate(s) {
    let f = fold(s).replace(WDAY, ''),
      cut = s.length - f.length,
      m;
    const mk = (d, mo, y, len) =>
      d >= 1 && d <= 31 && mo >= 1 && mo <= 12
        ? {d, m: mo, y: y ? (y < 100 ? 2000 + y : y) : 0, rest: s.slice(cut + len)}
        : null;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(f))) return mk(+m[3], +m[2], +m[1], m[0].length);
    if ((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d:])/.exec(f)))
      return mk(+m[1], +m[2], m[3] ? +m[3] : 0, m[0].length);
    if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/.exec(f))) return mk(+m[1], +m[2], +m[3], m[0].length);
    if ((m = /^(\d{1,2})(?:η|st|nd|rd|th)?\s+([a-zα-ω]{3,})\.?(?:\s+(\d{4}))?/.exec(f)) && monOf(m[2]))
      return mk(+m[1], monOf(m[2]), m[3] ? +m[3] : 0, m[0].length);
    if ((m = /^([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/.exec(f)) && monOf(m[1]))
      return mk(+m[2], monOf(m[1]), m[3] ? +m[3] : 0, m[0].length);
    return null;
  }
  const dayNo = s => /^(?:ημερα|μερα|day)\s*(\d{1,2})\b/.exec(fold(s));
  const TIME = /^(~|περ\.?\s*)?(\d{1,2})[:.](\d{2})(\s*[–-]\s*\d{1,2}[:.]\d{2})?\b/;
  const MOVE =
    /τρεν|train|λεωφορ|\bbus\b|μετρο|metro|u-bahn|s-bahn|τραμ|\btram\b|πτηση|flight|✈|πλοι|ferry|ουιγκο|ouigo|iryo|\bave\b|tgv|\bice\b|railjet|frecciarossa|italo|eurostar|flixbus|regionale|intercity|\bic\b|\bec\b|\brex\b|\bter\b|shuttle|τελεφερικ|cable car/;
  const modeOf = w => {
    w = fold(w);
    return /πτηση|flight|✈/.test(w)
      ? 'flight'
      : /πλοι|ferry/.test(w)
        ? 'ferry'
        : /μετρο|metro|u-bahn|subway/.test(w)
          ? 'metro'
          : /τραμ|\btram\b/.test(w)
            ? 'tram'
            : /λεωφορ|\bbus\b|flixbus|shuttle/.test(w)
              ? 'bus'
              : /τελεφερικ|cable car|gondola/.test(w)
                ? 'cable'
                : /περπατ|με τα ποδια|walk/.test(w)
                  ? 'walk'
                  : MOVE.test(w)
                    ? 'train'
                    : '';
  };
  const STAY =
    /hostel|hotel|ξενοδοχ|airbnb|καταλυμ|apartment|guest ?house|b&b|camping|ξενωνα|δωματι|jugendherberge|ostello|albergue|auberge/;
  const clean = s =>
    s
      .replace(/^[#>*\-–•\s|]+/, '')
      .replace(/[*_`]+/g, '')
      .replace(/\s*\|\s*$/, '')
      .replace(/^[·:,.\-–—\s]+/, '')
      .trim();
  const cells = l =>
    l
      .replace(/^\s*\|/, '')
      .replace(/\|\s*$/, '')
      .split('|')
      .map(c => c.trim());

  function textToTrip(text, opts = {}) {
    text = TCClock.h24(text);
    const lines = String(text).replace(/\r/g, '').split('\n'),
      now = TCClock.realDate();
    const yMatch = /\b(20\d{2})\b/.exec(text),
      Y = opts.year || (yMatch ? +yMatch[1] : 0);
    const iso = (d, m, y) => {
      let yy = y || Y;
      if (!yy) {
        yy = now.getFullYear();
        if (new Date(yy, m - 1, d) < new Date(now.getFullYear(), now.getMonth(), now.getDate())) yy++;
      }
      return yy + '-' + pad(m) + '-' + pad(d);
    };
    const days = new Map(),
      stays = [];
    let title = '',
      cur = null,
      row = null,
      startIso = null,
      numbered = {};
    const dayFor = (date, t) => {
      let d = days.get(date);
      if (!d) {
        d = {date, title: '', route: '', rows: [], sections: [], tags: []};
        days.set(date, d);
      }
      if (t && !d.title) {
        d.title = t;
        if (/→|->|—>/.test(t)) d.route = t.replace(/->|—>/g, '→');
      }
      return d;
    };
    for (let raw of lines) {
      const line = raw.trim();
      if (!line) {
        row = null;
        continue;
      }
      if (/^\|?[\s:|-]+\|?$/.test(line)) continue; // table separator
      const isTbl = line.startsWith('|'),
        cs = isTbl ? cells(line) : null;
      // --- day header?
      let hd = null,
        hdTitle = '';
      if (isTbl) {
        for (let k = 0; k < Math.min(2, cs.length); k++) {
          const ld = leadDate(cs[k]);
          if (ld && clean(ld.rest).length < 3) {
            hd = ld;
            hdTitle = clean(cs[k + 1] || '');
            break;
          }
        }
      } else {
        let s = clean(line),
          n = dayNo(s),
          nn = null;
        if (n) {
          nn = +n[1];
          s = clean(s.slice(n[0].length));
        }
        const ld = leadDate(s);
        if (ld) {
          hd = ld;
          hdTitle = clean(ld.rest).replace(/\s*·\s*(μερα|μέρα) πασου.*$/i, '');
          if (nn) numbered[nn] = iso(ld.d, ld.m, ld.y);
        } else if (nn && /^#|^(ημερα|μερα|day)/i.test(fold(line.replace(/^[#*\s]+/, '')))) {
          hd = {num: nn};
          hdTitle = s;
        }
      }
      if (hd) {
        const date = hd.num
          ? numbered[hd.num] || (startIso ? addD(startIso, hd.num - 1) : null)
          : iso(hd.d, hd.m, hd.y);
        if (date) {
          if (!startIso || date < startIso) startIso = startIso || date;
          cur = dayFor(date, hdTitle);
          row = null;
          continue;
        }
      }
      // --- time row?
      const src = isTbl ? cs[0] : line.replace(/^[-*•]\s*/, ''),
        tm = TIME.exec(src);
      if (tm && cur) {
        const t = src
          .slice(0, tm[0].length)
          .replace(/^περ\.?\s*/, '~')
          .trim();
        const what = clean(isTbl ? cs[1] || '' : src.slice(tm[0].length)),
          how = isTbl ? cs.slice(2).filter(Boolean).join(' · ') : '';
        const w = fold(what + ' ' + how),
          mode = modeOf(what) || (MOVE.test(w) ? modeOf(w) : '');
        const ft = /(.+?)\s*(?:→|->)\s*(.+?)(?:,|\s\(|$)/.exec(txtOnly(what));
        row = {t, what, how, move: !!mode && mode !== 'walk', mode};
        if (mode && ft) {
          row.from = {name: lastWords(ft[1])};
          row.to = {name: ft[2].trim()};
        }
        cur.rows.push(row);
        if (STAY.test(fold(what)) && /check-?in|κρατηση|μενεισ|ύπνος|υπνοσ/.test(fold(what))) addStay(cur, what);
        continue;
      }
      if (!cur) {
        if (!title && line.length < 90 && !isTbl) title = clean(line);
        continue;
      }
      const tx = clean(isTbl ? cs.join(' · ') : line);
      if (!tx) continue;
      if (row && !isTbl) {
        row.how = row.how ? row.how + ' ' + tx : tx;
        continue;
      }
      if (
        /^(καταλυμα|διαμονη|υπνοσ|hostel|hotel|ξενοδοχειο|accommodation|stay)(?![a-zα-ω])/.test(fold(tx)) &&
        tx.length < 120
      )
        addStay(cur, tx.replace(/^[^:]*:\s*/, ''));
      let sec = cur.sections[0];
      if (!sec) {
        sec = {h: tr('Σημειώσεις'), items: [], note: ''};
        cur.sections.push(sec);
      }
      if (sec.items.length < 25) sec.items.push(tx);
    }
    function addStay(day, s) {
      const name = clean(s)
        .replace(/^(check-?in|κρατηση|κράτηση)\s*(στο|στη|at)?\s*/i, '')
        .slice(0, 80);
      let i = stays.findIndex(x => fold(x.name) === fold(name));
      if (i < 0) {
        stays.push({name, city: day.title.replace(/.*→\s*/, '')});
        i = stays.length - 1;
      }
      day.stay = i;
    }
    // keep the main run of dates (drops stray dates such as booking deadlines)
    let list = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
    if (list.length > 2) {
      let best = [],
        run = [list[0]];
      for (let i = 1; i < list.length; i++) {
        if (diff(list[i - 1].date, list[i].date) <= 3) run.push(list[i]);
        else {
          if (run.length > best.length) best = run;
          run = [list[i]];
        }
      }
      if (run.length > best.length) best = run;
      list = best;
    }
    list.forEach(d => {
      if (!d.title && d.rows[0]) d.title = txtOnly(d.rows[0].what).slice(0, 40);
    });
    // nights: a day without stay sleeps where the previous one did, if the title has no arrow
    return {
      schema: 'tripapp/1',
      title: title || (list[0] ? tr('Ταξίδι') + ' ' + list[0].date.slice(0, 4) : tr('Ταξίδι')),
      days: list,
      stays
    };
  }
  const txtOnly = s => String(s).replace(/<[^>]+>/g, '');
  const lastWords = s =>
    s
      .replace(/^(?:.*(?<!\p{L}))?(στο|στη|στον|από|from|to)\s+/iu, '')
      .replace(/^(τρένο|train|μετρό|metro|λεωφορείο|bus|[A-Z]{1,4}\s?\d{1,5})\s+/i, '')
      .trim();
  const addD = (s, n) => {
    const d = new Date(s + 'T12:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };
  const diff = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

  // ---------- voice answers -> skeleton trip
  const NUMW = {
    ενα: 1,
    μια: 1,
    μιαν: 1,
    δυο: 2,
    τρεισ: 3,
    τρια: 3,
    τεσσερισ: 4,
    τεσσερα: 4,
    πεντε: 5,
    εξι: 6,
    επτα: 7,
    εφτα: 7,
    οκτω: 8,
    οχτω: 8,
    εννια: 9,
    εννεα: 9,
    δεκα: 10,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10
  };
  const numIn = s => {
    const f = fold(s),
      m = /\d+/.exec(f);
    if (m) return +m[0];
    for (const w of f.split(/\s+/)) if (NUMW[w]) return NUMW[w];
    return 0;
  };
  function allDates(s) {
    const out = [],
      words = String(s).split(/(?=\d)|(?<=\s)/);
    const f = String(s);
    for (let i = 0; i < f.length; i++) {
      if (!/\d/.test(f[i]) || (i && /\d/.test(f[i - 1]))) continue;
      const ld = leadDate(f.slice(i));
      if (ld) out.push(ld);
    }
    return out;
  }
  function voiceToTrip(a) {
    const ds = allDates(a.dates || ''),
      Y = /\b(20\d{2})\b/.exec(a.dates || '')?.[1];
    const iso = ld => {
      const now = TCClock.realDate();
      let y = ld.y || +Y || now.getFullYear();
      if (!ld.y && !Y && new Date(y, ld.m - 1, ld.d) < now) y++;
      return y + '-' + pad(ld.m) + '-' + pad(ld.d);
    };
    let start = ds[0] ? iso(ds[0]) : null,
      end = ds[1] ? iso(ds[1]) : null;
    // "Μιλάνο δύο νύχτες Βενετία μία και Βιέννη τρεις" (speech has no commas): a number closes a city
    const FILL = /^(και|μετα|μετά|στη|στην|στο|στον|στα|για|then|and|in|for|to|απο|από|θα|μεινω|μείνω|μενω|μένω)$/i,
      NIGHT = /^(νυχτ|νύχτ|βραδ|βράδ|μερ|μέρ|night|day)/i;
    const cities = [];
    let name = [];
    const close = n => {
      const nm = name.join(' ').trim();
      if (nm) cities.push({name: nm.replace(/^./, c => c.toUpperCase()), nights: n});
      name = [];
    };
    String(a.route || '')
      .replace(/[→;]|->/g, ',')
      .split(/(,)|\s+/)
      .filter(Boolean)
      .forEach(w => {
        if (w === ',') return close(0);
        const n = /^\d+$/.test(w) ? +w : NUMW[fold(w)] || 0;
        if (n && name.length) return close(n);
        if (NIGHT.test(w) || FILL.test(w)) {
          if (FILL.test(w) && /^(και|μετα|μετά|then|and)$/i.test(w) && name.length) close(0);
          return;
        }
        name.push(w.replace(/[.!?]+$/, ''));
      });
    close(0);
    if (!start) start = addD(TCClock.day(TCClock.realDate()), 30);
    const total = end ? diff(start, end) + 1 : Math.max(cities.reduce((n, c) => n + (c.nights || 1), 0) + 1, 1);
    const known = cities.reduce((n, c) => n + (c.nights || 0), 0),
      unknown = cities.filter(c => !c.nights).length;
    cities.forEach(c => {
      if (!c.nights) c.nights = Math.max(1, Math.round((total - 1 - known) / Math.max(1, unknown)));
    });
    const days = [];
    let di = 0,
      prev = a.from || '';
    cities.forEach((c, ci) => {
      for (let k = 0; k < c.nights && di < total; k++, di++)
        days.push({
          date: addD(start, di),
          title: k === 0 && prev ? prev + ' → ' + c.name : c.name,
          route: k === 0 && prev ? prev + ' → ' + c.name : '',
          night: c.name
        });
      prev = c.name;
    });
    while (di < total) {
      days.push({
        date: addD(start, di),
        title: di === total - 1 && prev ? prev + ' → ' + tr('επιστροφή') : prev || tr('Μέρα ') + (di + 1),
        night: ''
      });
      di++;
    }
    const f = fold(a.pass || ''),
      pass =
        /interrail|eurail|discover|πασο|pass/.test(f) && !/^(οχι|no)(?![a-zα-ω])/.test(f)
          ? {name: a.pass.trim().slice(0, 60), days: numIn(a.pass) || null}
          : null;
    const bud = numIn(a.budget || ''),
      cats = bud
        ? [
            ['food', tr('Φαγητό'), 0.3],
            ['move', tr('Μεταφορές'), 0.2],
            ['stay', tr('Διαμονή'), 0.35],
            ['see', tr('Αξιοθέατα'), 0.08],
            ['misc', tr('Διάφορα'), 0.07]
          ].map(([id, name, k]) => ({id, name, plan: Math.round(bud * k)}))
        : [];
    const stays = String(a.stays || '')
      .split(/\s*[,;]\s*|\s+(?:και|and)\s+/)
      .map(x => x.trim())
      .filter(x => x.length > 2)
      .map(name => ({name}));
    return {
      schema: 'tripapp/1',
      title:
        (a.title || '').trim() ||
        (cities.length ? cities[0].name + ' → ' + cities[cities.length - 1].name : tr('Νέο ταξίδι')),
      pass,
      days,
      stays,
      budget: cats.length ? {reserve: 0, cats} : undefined,
      info: a.extra ? [{h: tr('Σημειώσεις'), items: [a.extra.trim()]}] : []
    };
  }
  return {inflateRaw, extract, textToTrip, voiceToTrip, leadDate, monOf, fold};
})();

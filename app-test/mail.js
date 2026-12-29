'use strict';
/* Dromolo — reads an email that was saved as a file (.eml) on the phone: parts inside parts, base64, quoted-printable, any letters, headers
   with Greek, the plain text first, otherwise the HTML as clean lines, and the PDF or calendar that is attached. Nothing of it is ever put in
   the page as HTML and nothing is loaded from outside: DOMParser only makes a tree that is read. There are limits in size, parts and depth.
   window.TCMail = {is, read, html, ics, clean} */
window.TCMail = (() => {
  const MAX = {bytes: 25e6, parts: 60, depth: 6, text: 300000, files: 5, file: 15e6};
  const latin = u8 => {
    let s = '';
    for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    return s;
  };
  const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
  function letters(u8, charset) {
    const c = String(charset || '').trim().replace(/^"|"$/g, '').toLowerCase();
    // no charset, or «us-ascii» with other letters inside: UTF-8 when it is valid UTF-8, otherwise what old programs meant
    for (const x of [c && !/ascii/.test(c) ? c : 'utf-8', 'utf-8', 'windows-1252'])
      try {
        return new TextDecoder(x, {fatal: x !== 'windows-1252' && x !== c}).decode(u8);
      } catch (e) {}
    return latin(u8);
  }
  const b64 = s => {
    s = s.replace(/[^A-Za-z0-9+/]/g, '');
    if (s.length % 4 === 1) s = s.slice(0, -1);
    try {
      return bytes(atob(s));
    } catch (e) {
      return new Uint8Array(0);
    }
  };
  const qp = (s, head) =>
    bytes(
      (head ? s.replace(/_/g, ' ') : s.replace(/[ \t]+(?=\r?\n)/g, '').replace(/=\r?\n/g, '')).replace(/=([0-9A-Fa-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
    );
  // «=?utf-8?B?…?=»: words next to each other are one text (a letter may be cut between two of them)
  function word(s) {
    s = String(s || '').replace(/(\?=)\s+(?==\?)/g, '$1');
    const W = /(?:=\?[^?\s]+\?[BbQq]\?[^?]*\?=)+/g;
    const one = run => {
      const L = [...run.matchAll(/=\?([^?*\s]+)(?:\*[^?]*)?\?([BbQq])\?([^?]*)\?=/g)].map(m => [m[1].toLowerCase(), /b/i.test(m[2]) ? b64(m[3]) : qp(m[3], true)]);
      let out = '';
      for (let i = 0; i < L.length; ) {
        const same = [];
        const c = L[i][0];
        while (i < L.length && L[i][0] === c) same.push(...L[i++][1]);
        out += letters(Uint8Array.from(same), c);
      }
      return out;
    };
    // (letters that were written without being coded)
    return s
      .split(new RegExp(`(${W.source})`))
      .map(x => (/^=\?/.test(x) ? one(x) : /[\u0080-\u00ff]/.test(x) ? letters(bytes(x)) : x))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
  }
  // headers and body of a message or of a part (raw: one character = one byte)
  function split(raw) {
    const m = /\r?\n\r?\n/.exec(raw),
      top = m ? raw.slice(0, m.index) : raw,
      H = {};
    for (const l of top.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
      const x = /^([\w-]{1,60}):\s?(.*)$/.exec(l);
      if (x && !(x[1].toLowerCase() in H)) H[x[1].toLowerCase()] = x[2].slice(0, 4000);
    }
    return {H, body: m ? raw.slice(m.index + m[0].length) : ''};
  }
  // a value with parameters: «text/html; charset="utf-8"; name*0=…»
  function value(s) {
    const [v, ...rest] = String(s || '').match(/(?:[^;"]|"(?:\\.|[^"\\])*"?)+/g) || [''],
      P = {};
    rest.forEach(x => {
      const m = /^\s*([\w-]+)(\*\d+)?(\*)?\s*=\s*([^]*)$/.exec(x);
      if (!m) return;
      let t = m[4].trim().replace(/^"([^]*?)"?$/, '$1').replace(/\\(.)/g, '$1');
      const k = m[1].toLowerCase();
      if (m[3]) {
        const c = /^([\w-]*)'[^']*'([^]*)$/.exec(t);
        if (c) P[k + '|c'] = c[1];
        t = (c ? c[2] : t).replace(/%([0-9A-Fa-f]{2})/g, (a, h) => String.fromCharCode(parseInt(h, 16)));
        t = letters(bytes(t), P[k + '|c'] || 'utf-8');
      }
      P[k] = (P[k] && m[2] ? P[k] : '') + t;
    });
    return {v: v.trim().toLowerCase(), P};
  }
  const body = (H, s) => {
    const e = String(H['content-transfer-encoding'] || '').trim().toLowerCase();
    return e === 'base64' ? b64(s) : e === 'quoted-printable' ? qp(s) : bytes(s);
  };

  // ---------- HTML → lines of text
  const BLOCK = /^(P|DIV|TR|LI|UL|OL|DL|DT|DD|TABLE|TBODY|THEAD|TFOOT|H[1-6]|SECTION|ARTICLE|HEADER|FOOTER|BLOCKQUOTE|PRE|HR|ADDRESS|CENTER|FORM|BODY|CAPTION|FIGURE|MAIN|NAV|ASIDE)$/,
    SKIP = /^(SCRIPT|STYLE|HEAD|TITLE|TEMPLATE|NOSCRIPT|IFRAME|OBJECT|EMBED|SVG|MATH|SELECT|TEXTAREA|AUDIO|VIDEO|CANVAS)$/;
  function html(s) {
    const doc = new DOMParser().parseFromString(String(s).slice(0, 3e6), 'text/html');
    let out = '',
      n = 0;
    const walk = (el, deep) => {
      for (const x of el.childNodes) {
        if (out.length > MAX.text || ++n > 200000) return;
        if (x.nodeType === 3) out += x.data.replace(/[\s\u200b-\u200f\u00ad\u034f\ufeff]+/g, ' ');
        else if (x.nodeType === 1) {
          const t = x.tagName.toUpperCase();
          if (SKIP.test(t) || x.hasAttribute('hidden') || /display\s*:\s*none|mso-hide\s*:\s*all/i.test(x.getAttribute('style') || '')) continue;
          if (t === 'BR') {
            out += '\n';
            continue;
          }
          const b = BLOCK.test(t);
          if (b) out += '\n';
          if (deep < 400) walk(x, deep + 1);
          out += b ? '\n' : t === 'TD' || t === 'TH' ? '  ' : '';
        }
      }
    };
    if (doc.body) walk(doc.body, 0);
    return lines(out);
  }
  const lines = s =>
    s
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map(l => l.replace(/[ \t\u00a0]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  // ---------- a calendar (.ics) → what, where, when. An hour in UTC is not the hour of the station: it is left out, never guessed
  function ics(s) {
    const L = String(s)
      .slice(0, 400000)
      .replace(/\r?\n[ \t]/g, '')
      .split(/\r?\n/);
    const out = [];
    let ev = null;
    const un = v => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
    const at = v => {
      const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d*(Z)?)?/.exec(v || '');
      return m ? {d: `${m[1]}-${m[2]}-${m[3]}`, t: m[4] && !m[6] ? `${m[4]}:${m[5]}` : ''} : null;
    };
    for (const l of L) {
      if (/^BEGIN:VEVENT/i.test(l)) ev = {};
      else if (/^END:VEVENT/i.test(l) && ev) {
        const a = at(ev.DTSTART),
          b = at(ev.DTEND);
        out.push(
          [
            un(ev.SUMMARY || ''),
            /^CANCELLED$/i.test(ev.STATUS || '') ? 'Cancelled' : '',
            un(ev.LOCATION || ''),
            a ? `${a.d} ${a.t}`.trim() : '',
            b && (b.d !== a?.d || b.t !== a?.t) ? `${b.d} ${b.t}`.trim() : '',
            un(ev.DESCRIPTION || '')
          ]
            .filter(Boolean)
            .join('\n')
        );
        ev = null;
        if (out.length >= 20) break;
      } else if (ev) {
        const m = /^([A-Z-]+)(?:;[^:]*)?:([^]*)$/i.exec(l);
        if (m && !(m[1].toUpperCase() in ev)) ev[m[1].toUpperCase()] = m[2];
      }
    }
    return lines(out.join('\n\n'));
  }

  // is it an email? By its name, its kind, or because it begins with the headers of one
  const is = (u8, name = '', type = '') => {
    if (/\.eml$/i.test(name) || /message\/rfc822/i.test(type)) return true;
    const top = latin(u8.subarray(0, 6000)).replace(/^\uFEFF|^\u00ef\u00bb\u00bf/, '').split(/\r?\n\r?\n/)[0];
    const H = top.match(/^(?:return-path|received|from|to|subject|date|mime-version|message-id|delivered-to|content-type|x-[\w-]+|dkim-signature|arc-[\w-]+)(?=:)/gim) || [];
    return /^[\w-]+:/.test(top) && new Set(H.map(x => x.toLowerCase())).size >= 3 && /^(?:mime-version|message-id|received|content-type):/im.test(top);
  };
  // the whole message: {subject, text, files: [{name, type, data}], cut}
  function read(u8) {
    if (!(u8 instanceof Uint8Array)) u8 = new Uint8Array(u8);
    const R = {subject: '', text: '', files: [], cut: u8.length > MAX.bytes};
    let parts = 0;
    const T = [];
    const part = (raw, deep, top) => {
      if (++parts > MAX.parts || deep > MAX.depth) return void (R.cut = true);
      const {H, body: b} = split(raw),
        {v, P} = value(H['content-type'] || 'text/plain'),
        D = value(H['content-disposition']);
      if (top) R.subject = word(H.subject);
      if (/^multipart\//.test(v) && P.boundary) {
        const cut = ('\n' + b).split(new RegExp(`\\r?\\n--${P.boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(--)?[ \\t]*(?=\\r?\\n|$)`)),
          kids = [];
        // (split keeps the group: text, end mark, text, end mark…)
        for (let i = 2; i < cut.length; i += 2) {
          if (cut[i - 1] === '--') break;
          kids.push(cut[i].replace(/^\r?\n/, ''));
        }
        if (v === 'multipart/alternative') {
          // the same thing said in several ways: the plain text when it says something, otherwise the HTML; a calendar next to them counts too
          const was = T.length,
            K = kids.slice(0, 12).map(k => [value(split(k).H['content-type'] || 'text/plain').v, k]),
            plain = K.find(([t]) => t === 'text/plain'),
            rest = K.filter(k => k !== plain);
          if (plain) part(plain[1], deep + 1);
          const said = T.slice(was).join('').replace(/https?:\S+/g, '').replace(/\s/g, '').length;
          for (const [t, k] of rest) {
            if (/calendar/.test(t)) part(k, deep + 1);
            else if (said < 40) {
              const n = T.length;
              part(k, deep + 1);
              if (T.slice(n).join('').trim().length) T.splice(was, n - was);
            }
          }
        } else kids.forEach(k => part(k, deep + 1));
        return;
      }
      const name = word(D.P.filename || P.name || '');
      if (v === 'message/rfc822') return part(latin(body(H, b)), deep + 1, !R.subject);
      const data = body(H, b);
      if (/^text\/calendar$/.test(v) || /\.ics$/i.test(name)) return void T.push('\n' + ics(letters(data, P.charset)));
      if (v === 'application/pdf' || /\.pdf$/i.test(name)) {
        if (R.files.length < MAX.files && data.length < MAX.file) R.files.push({name: name || 'ticket.pdf', type: 'application/pdf', data});
        else R.cut = true;
        return;
      }
      if (D.v === 'attachment' && !/^text\/(plain|html)$/.test(v)) return;
      if (v === 'text/html') T.push(html(letters(data, P.charset || /<meta[^>]+charset=["']?([\w-]+)/i.exec(latin(data.subarray(0, 3000)))?.[1])));
      else if (/^text\/plain$/.test(v) || !v) T.push(lines(letters(data, P.charset).slice(0, MAX.text)));
    };
    part(latin(u8.subarray(0, MAX.bytes)).replace(/^\u00ef\u00bb\u00bf/, '').replace(/^\s+/, ''), 0, true);
    R.text = T.filter(Boolean).join('\n\n').slice(0, MAX.text).trim();
    return R;
  }
  // what is not said to the reader of bookings: addresses of email and of pages, and the lines «From: … To: …» of a copied message
  const clean = s =>
    String(s || '')
      .split('\n')
      .filter(l => !/^\s*[>*]*\s*(?:from|to|cc|bcc|reply-to|sent by|von|an|de|para|da|a|από|προς)\s*:[^\n]*[\w.+-]+@[\w-]+\.\w/i.test(l))
      .join('\n')
      .replace(/(?<![\w.+%-])[\w.+%-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/g, ' ')
      .replace(/<?\b(?:https?:\/\/|www\.)\S+/gi, ' ');
  return {is, read, html, ics, clean};
})();

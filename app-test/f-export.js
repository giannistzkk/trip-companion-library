/* Trip Companion — share the trip with friends: a PDF to read (any phone, no app needed), the trip file (.json) for
   friends who have the app (they open it from «Εισαγωγή»), or the plan as plain text for a chat.
   The PDF is drawn page by page on a canvas (A4, 150 dpi — so Greek and every other script just works, offline)
   and wrapped in a minimal PDF by hand: one JPEG per page. Booking codes and the pass number are left out unless
   the user keeps them. Expenses are never included. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const PW = 1240,
      PH = 1754,
      M = 96,
      INK = '#111111',
      MUTE = '#6b6b6b',
      LINE = '#d6d6d6',
      RED = '#e4002b';
    const F = (w, px) => `${w} ${px}px Archivo, sans-serif`;
    let A,
      codes = false;
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const up = s => (A.capsText ? A.capsText(String(s)) : String(s)).toUpperCase();

    // Booking codes stand in their own boxes, but also inside the words of a row (a booking read from an email writes them there).
    const SAID =
      /((?:κωδικ[όο]ς(?:\s+κράτησης)?|\bPNR|booking\s*(?:code|ref(?:erence)?|number)|reservation\s*(?:code|number)|\bcode|\bcódigo|\blocalizador|buchungs(?:code|nummer)|\bcodice|prenotazione)\s*[:#·.]?\s*)(?=[A-Z0-9-]*\d|[A-Z]{5,}\b)([A-Z0-9][A-Z0-9-]{3,})/gi;
    function codeList(T = A.T) {
      const S = T === A.T ? A.S.get('tc.seats.' + A.curId, {}) : {};
      return [
        ...new Set(
          [
            T.pass?.ref,
            ...(T.tickets || []).map(t => t.code),
            ...(T.stays || []).map(s => s.code),
            ...Object.values(S).map(s => s.code)
          ].flatMap(c => [String(c || '').trim(), ...String(c || '').split(/[\s,;/]+/)])
        )
      ]
        .filter(c => c.length > 3 && (/\d/.test(c) || /^[A-Z]{5,}$/.test(c)))
        .sort((a, b) => b.length - a.length);
    }
    const hideIn = (s, L) =>
      L.reduce((t, c) => t.split(c).join('•••'), s).replace(SAID, (m, a, b) =>
        /[A-Z]/.test(b) || /\d{5}/.test(b) ? a + '•••' : m
      );
    // the same thing (text, row, whole trip) without them
    function hide(x, L = codeList()) {
      if (typeof x === 'string') return hideIn(x, L);
      if (Array.isArray(x)) return x.map(y => hide(y, L));
      if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, hide(v, L)]));
      return x;
    }
    window.TCCodes = {hide: (x, L) => hide(x, L), list: T => codeList(T)};

    // the trip as it is shared: no expenses (never in the trip file), and — unless asked — no booking codes
    function cleanTrip(keep) {
      const T = JSON.parse(JSON.stringify(A.T));
      if (!keep) {
        if (T.pass) T.pass.ref = '';
        (T.tickets || []).forEach(x => {
          x.code = '';
        });
        (T.stays || []).forEach(x => {
          x.code = '';
        });
        return hide(T);
      }
      return T;
    }

    // ---------- plain text
    function text(T = cleanTrip(codes)) {
      const L = [
        plain(T.title),
        plain(T.sub),
        `${A.dm(T.days[0].date)} – ${A.dm(T.days[T.days.length - 1].date)} ${T.days[T.days.length - 1].date.slice(0, 4)}`,
        ''
      ];
      T.days.forEach((d, i) => {
        L.push(`${tr('Μέρα')} ${i + 1} · ${A.wd(d.date)} ${A.dm(d.date)} · ${plain(d.title || d.route)}`);
        d.rows.forEach(r => L.push(`  ${plain(r.t).padEnd(5)}  ${plain(r.what)}`));
        const s = d.stay != null ? T.stays[d.stay] : null;
        if (s) L.push(`  ${tr('Κατάλυμα')}: ${plain(s.name)}${s.addr ? ', ' + plain(s.addr) : ''}`);
        L.push('');
      });
      L.push('— Trip Companion');
      return L.join('\n');
    }

    // ---------- PDF pages on a canvas
    async function pages(T, step) {
      const out = [];
      let c,
        g,
        y,
        n = 0;
      const page = () => {
        c = document.createElement('canvas');
        c.width = PW;
        c.height = PH;
        g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, PW, PH);
        g.fillStyle = RED;
        g.fillRect(0, 0, PW, 10);
        n++;
        out.push(c);
        y = M;
        g.textBaseline = 'alphabetic';
      };
      const foot = () =>
        out.forEach((cv, i) => {
          const x = cv.getContext('2d');
          x.fillStyle = LINE;
          x.fillRect(M, PH - 78, PW - 2 * M, 1);
          x.fillStyle = MUTE;
          x.font = F(600, 20);
          x.fillText(clip(x, plain(T.title), PW - 2 * M - 200), M, PH - 46);
          x.textAlign = 'right';
          x.fillText(`Trip Companion · ${i + 1}/${out.length}`, PW - M, PH - 46);
          x.textAlign = 'left';
        });
      const need = h => {
        if (y + h > PH - 110) page();
      };
      const clip = (x, s, w) => {
        if (x.measureText(s).width <= w) return s;
        while (s.length > 1 && x.measureText(s + '…').width > w) s = s.slice(0, -1);
        return s + '…';
      };
      const wrap = (s, w) => {
        const o = [];
        let l = '';
        for (const word of s.split(' ')) {
          if (l && g.measureText(l + ' ' + word).width > w) {
            o.push(l);
            l = word;
          } else l = l ? l + ' ' + word : word;
        }
        if (l) o.push(l);
        return o;
      };
      // text block: wraps, breaks pages between lines
      const para = (s, x, w, font, col, lh) => {
        g.font = font;
        for (const l of wrap(s, w)) {
          need(lh);
          g.font = font;
          g.fillStyle = col;
          g.fillText(l, x, y + lh * 0.78);
          y += lh;
        }
      };
      const lab = (s, x, yy) => {
        g.fillStyle = MUTE;
        g.font = F(700, 18);
        g.letterSpacing = '2px';
        g.fillText(up(s), x, yy);
        g.letterSpacing = '0px';
      };

      page();
      // cover block
      lab(
        `${A.dm(T.days[0].date)} – ${A.dm(T.days[T.days.length - 1].date)} ${T.days[T.days.length - 1].date.slice(0, 4)} · ${T.days.length} ${trn(T.days.length, tr('μέρα'), tr('μέρες'))}`,
        M,
        y + 20
      );
      y += 40;
      para(plain(T.title), M, PW - 2 * M, F(800, 64), INK, 74);
      if (T.sub) para(plain(T.sub), M, PW - 2 * M, F(400, 30), MUTE, 42);
      y += 16;
      const stops = [];
      T.days.forEach(d => {
        const s = d.stay != null ? T.stays[d.stay] : null,
          nm = s ? plain(s.city || s.name) : '';
        if (nm && stops[stops.length - 1] !== nm) stops.push(nm);
      });
      if (stops.length) {
        g.fillStyle = INK;
        g.fillRect(M, y, PW - 2 * M, 3);
        y += 40;
        lab(tr('Διαδρομή'), M, y);
        y += 14;
        para(stops.join(' → '), M, PW - 2 * M, F(600, 28), INK, 40);
      }
      if (T.pass?.name) {
        y += 10;
        lab(tr('Πάσο'), M, y + 20);
        y += 30;
        para(
          [plain(T.pass.name), plain(T.pass.valid), T.pass.ref ? plain(T.pass.ref) : ''].filter(Boolean).join(' · '),
          M,
          PW - 2 * M,
          F(400, 26),
          INK,
          36
        );
      }
      y += 30;
      // days
      const tcol = 130;
      for (const [i, d] of T.days.entries()) {
        await step?.(i + 1, T.days.length);
        need(190);
        g.fillStyle = INK;
        g.fillRect(M, y, PW - 2 * M, 3);
        y += 12;
        g.fillStyle = INK;
        g.font = F(800, 58);
        g.fillText(String(i + 1), M, y + 56);
        lab(`${A.wd(d.date)} ${A.dm(d.date)}${d.country ? ' · ' + plain(d.country) : ''}`, M + tcol, y + 24);
        y += 32;
        para(plain(d.title || d.route) || '—', M + tcol, PW - 2 * M - tcol, F(800, 32), INK, 40);
        if (d.route && d.title) para(plain(d.route), M + tcol, PW - 2 * M - tcol, F(400, 24), MUTE, 32);
        y = Math.max(y, 0) + 12;
        d.rows.forEach(r => {
          g.font = F(600, 24);
          const what = wrap(plain(r.what), PW - 2 * M - tcol);
          g.font = F(400, 21);
          const how = r.how ? wrap(plain(r.how), PW - 2 * M - tcol) : [];
          need(Math.min(what.length * 34 + how.length * 30, 200) + 18);
          g.fillStyle = LINE;
          g.fillRect(M, y, PW - 2 * M, 1);
          y += 8;
          g.fillStyle = INK;
          g.font = F(800, 26);
          // «14:30–18:00» does not fit in the column: the end goes under the start
          const t = plain(r.t),
            span = /^(~?\d{1,2}:\d{2})\s*[–-]\s*(~?\d{1,2}:\d{2})/.exec(t),
            top = y,
            on = c;
          g.fillText(span ? span[1] : clip(g, t, tcol - 14), M, y + 28);
          if (span) {
            g.fillStyle = MUTE;
            g.font = F(600, 22);
            g.fillText('–' + span[2], M, y + 56);
          }
          para(plain(r.what), M + tcol, PW - 2 * M - tcol, F(600, 24), INK, 34);
          if (r.how) para(plain(r.how), M + tcol, PW - 2 * M - tcol, F(400, 21), MUTE, 30);
          if (span && c === on) y = Math.max(y, top + 62);
          y += 8;
        });
        const s = d.stay != null ? T.stays[d.stay] : null;
        if (s) {
          need(70);
          y += 4;
          lab(tr('Κατάλυμα'), M + tcol, y + 22);
          y += 30;
          para(
            [plain(s.name), plain(s.addr), plain(s.phone)].filter(Boolean).join(' · '),
            M + tcol,
            PW - 2 * M - tcol,
            F(600, 22),
            INK,
            32
          );
        }
        y += 28;
      }
      // stays + tickets
      if (T.stays?.length) {
        need(140);
        g.fillStyle = INK;
        g.fillRect(M, y, PW - 2 * M, 3);
        y += 44;
        lab(tr('Καταλύματα'), M, y);
        y += 16;
        T.stays.forEach(s => {
          need(90);
          para(
            `${plain(s.name)}${s.city ? ' · ' + plain(s.city) : ''}${s.nights ? ' · ' + plain(s.nights) : ''}`,
            M,
            PW - 2 * M,
            F(700, 24),
            INK,
            34
          );
          const rest = [plain(s.addr), plain(s.phone), s.code ? plain(s.code) : ''].filter(Boolean).join(' · ');
          if (rest) para(rest, M, PW - 2 * M, F(400, 21), MUTE, 30);
          y += 10;
        });
      }
      if (T.tickets?.length) {
        need(140);
        y += 10;
        g.fillStyle = INK;
        g.fillRect(M, y, PW - 2 * M, 3);
        y += 44;
        lab(tr('Εισιτήρια και κρατήσεις'), M, y);
        y += 16;
        T.tickets.forEach(x => {
          need(80);
          para(plain(x.title), M, PW - 2 * M, F(700, 24), INK, 34);
          const rest = [plain(x.when), x.code ? plain(x.code) : ''].filter(Boolean).join(' · ');
          if (rest) para(rest, M, PW - 2 * M, F(400, 21), MUTE, 30);
          y += 10;
        });
      }
      foot();
      return out;
    }
    // ---------- minimal PDF: one full-page JPEG per page
    // step(share of the work, what, which one): called often; the screen is painted in between, so that the phone never looks stuck
    async function pdf(T = cleanTrip(codes), step = () => {}) {
      await document.fonts?.load?.('800 40px Archivo');
      await document.fonts?.load?.('400 20px Archivo');
      const P = await pages(T, (i, n) => step((0.5 * i) / n, tr('Μέρα'), `${i}/${n}`));
      return pdfFrom(P, plain(T.title), (i, n) => step(0.5 + (0.5 * i) / n, tr('Σελίδα'), `${i}/${n}`));
    }
    // any list of A4 canvases (PW×PH) → a PDF blob; shared with the photo album (window.TCPdf)
    async function pdfFrom(cs, title, step) {
      const T = {title},
        enc = new TextEncoder(),
        parts = [],
        offs = [];
      let len = 0;
      const push = b => {
        if (typeof b === 'string') b = enc.encode(b);
        parts.push(b);
        len += b.length;
      };
      const obj = (i, body) => {
        offs[i] = len;
        push(`${i} 0 obj\n`);
        body();
        push('\nendobj\n');
      };
      push('%PDF-1.4\n');
      push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
      const n = cs.length,
        W = 595.28,
        H = 841.89;
      // ids: 1 catalog, 2 pages, 3 info, then per page: page, content, image
      const kids = cs.map((_, i) => `${4 + i * 3} 0 R`).join(' ');
      obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
      obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
      const hex = s =>
        'FEFF' +
        [...s]
          .map(ch => {
            const c = ch.codePointAt(0);
            if (c > 0xffff) {
              const v = c - 0x10000;
              return ((0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 1023)).toString(16)).toUpperCase();
            }
            return c.toString(16).padStart(4, '0').toUpperCase();
          })
          .join('');
      obj(3, () => push(`<< /Title <${hex(plain(T.title))}> /Producer (Trip Companion) >>`));
      for (let i = 0; i < n; i++) {
        await step?.(i + 1, n);
        const jpg = new Uint8Array(await (await new Promise(r => cs[i].toBlob(r, 'image/jpeg', 0.72))).arrayBuffer());
        const p = 4 + i * 3,
          cmd = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
        obj(p, () =>
          push(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`
          )
        );
        obj(p + 1, () => push(`<< /Length ${cmd.length} >>\nstream\n${cmd}\nendstream`));
        obj(p + 2, () => {
          push(
            `<< /Type /XObject /Subtype /Image /Width ${PW} /Height ${PH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`
          );
          push(jpg);
          push('\nendstream');
        });
      }
      const total = 4 + n * 3,
        xref = len;
      let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
      for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
      push(x + `trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
      return new Blob(parts, {type: 'application/pdf'});
    }

    // ---------- while the PDF is being made: the board, with how far it is
    let job = null; // {v, what, more, stop}
    const paint = () => new Promise(r => setTimeout(r, 16));
    function board() {
      const el = A.$('#xwork');
      if (!el || !job) return;
      job.stop?.();
      job.stop = A.aiWriting(el, tr('Φτιάχνω το PDF…'), [tr('Βάζω τις μέρες στη σειρά…')]);
      if (job.what) job.stop.phase(job.v, job.what, job.more);
    }
    async function make() {
      if (job) return;
      job = {v: 0};
      renderView();
      A.$('#xwork')?.scrollIntoView?.({block: 'nearest'});
      const name = fname('pdf');
      let last = 0;
      try {
        await paint();
        const bl = await pdf(undefined, (v, what, more) => {
          Object.assign(job, {v, what, more});
          job.stop?.phase(v, what, more);
          // the board moves ten times a second; more often would only make the work slower
          if (performance.now() - last < 90) return;
          return paint().then(() => (last = performance.now()));
        });
        done();
        TCFiles.share(bl, name).catch(e => A.toast(e.message || String(e)));
      } catch (e) {
        done();
        window.TCLog?.log('pdf', e.message || String(e));
        A.toast(`${tr('Το PDF δεν έγινε.')} ${e.message || e}`);
      }
    }
    function done() {
      job?.stop?.();
      job = null;
      renderView();
    }
    window.TCPdf = {fromCanvases: (cs, title) => pdfFrom(cs, title), W: PW, H: PH};
    function renderView() {
      const el = A.$('#exportbody');
      if (!el || !A.T) return;
      el.innerHTML = `<ul class="xopts">
      <li><button type="button" data-act="xpdf" ${job ? 'disabled' : ''}><b>${job ? tr('Φτιάχνω το PDF…') : 'PDF'}</b><span>${tr('Για να το διαβάσουν φίλοι σε οποιοδήποτε κινητό ή υπολογιστή, χωρίς την εφαρμογή. Όλες οι μέρες, ώρες, καταλύματα.')}</span><i>›</i></button><div id="xwork"></div></li>
      <li><button type="button" data-act="xjson"><b>${tr('Αρχείο ταξιδιού')} (.json)</b><span>${tr('Για φίλους που έχουν την εφαρμογή: το ανοίγουν από «Εισαγωγή» και έχουν το ίδιο ταξίδι, με χάρτη.')}</span><i>›</i></button></li>
      <li><button type="button" data-act="xtext"><b>${tr('Κείμενο')}</b><span>${tr('Το πρόγραμμα ως απλό κείμενο, για μήνυμα σε Viber, WhatsApp, Messenger.')}</span><i>›</i></button></li></ul>
      <div class="pad"><label class="opt"><input type="checkbox" id="xcodes" ${codes ? 'checked' : ''}> ${tr('Μαζί οι κωδικοί κρατήσεων και του πάσου')}</label>
      <p class="muted">${tr('Τα έξοδά σου δεν μπαίνουν ποτέ. Χωρίς το τικ, οι κωδικοί κρατήσεων και ο αριθμός του πάσου μένουν μόνο στο κινητό σου.')}</p></div>`;
      board();
    }
    const fname = ext => A.fileName(plain(A.T.title), ext);
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          if (e.target.id === 'xcodes') codes = e.target.checked;
        });
      },
      views: {
        export() {
          renderView();
        }
      },
      click(t, ds) {
        if (ds.act === 'xpdf') {
          make();
          return true;
        }
        if (ds.act === 'xjson') {
          A.flush();
          A.shareFile(fname('json'), JSON.stringify(cleanTrip(codes), null, 1), 'application/json');
          return true;
        }
        if (ds.act === 'xtext') {
          const s = text(),
            C = window.Capacitor;
          if (C?.isNativePlatform?.()) C.Plugins.Share.share({text: s, dialogTitle: tr('Κοινοποίηση')}).catch(() => {});
          else if (navigator.share) navigator.share({text: s}).catch(() => {});
          else A.copyText(s).then(ok => A.toast(ok ? tr('Αντιγράφηκε') : ''));
          return true;
        }
        return false;
      },
      _test: {pdf, text, cleanTrip, pages, make}
    };
  })()
);

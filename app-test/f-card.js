/* Dromolo — the trip as a picture to post: journal + statistics in two styles,
   «ticket» (a boarding pass) and «board» (a station departure board), sized for Instagram Story (1080×1920),
   Instagram Post (1080×1350) and X (1600×900). Drawn on a canvas on the phone, shared through the phone's share
   sheet with a ready caption (X takes picture + text, Instagram the picture). Settings in tc.card. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const FMT = {story: [1080, 1920], post: [1080, 1350], x: [1600, 900]};
    const INK = '#111111',
      PAPER = '#ffffff',
      RED = '#e4002b',
      MUTE = '#6b6b6b',
      LINE = '#d6d6d6';
    const F = (w, px) => `${w} ${Math.round(px)}px Archivo, sans-serif`;
    let A,
      busy = 0,
      imgCache = {},
      lastBlob = null,
      lastKey = '';
    const opts = () => ({style: 'ticket', fmt: 'post', photos: true, ...A.S.get('tc.card', {})});
    const plain = s => A.plain(s);
    const up = s => (A.capsText ? A.capsText(String(s)) : String(s)).toUpperCase();
    const num = n => Math.round(n || 0).toLocaleString(I18N.loc);

    // ---------- what goes on the card
    function data() {
      const T = A.T,
        J = A.S.get('tc.jr.' + A.curId, {});
      const S = window.TCX.find(x => x._test?.stats)?._test.stats() || {
        by: {},
        total: 0,
        countries: [],
        cities: [],
        nights: 0,
        co2: 0,
        flyAll: 0,
        legs: 0
      };
      const stops = [];
      T.days.forEach(d => {
        const s = d.stay != null ? T.stays[d.stay] : null;
        const n =
          plain(s ? s.city || s.name : '') ||
          plain(d.title)
            .split(/[·,→(]/)[0]
            .trim();
        if (!n) return;
        const last = stops[stops.length - 1];
        if (last && last.name === n) last.to = d.date;
        else stops.push({name: n, from: d.date, to: d.date});
      });
      const ph = [];
      for (const d of T.days) {
        const e = J[d.date];
        if (e?.photos?.[0]) ph.push(e.photos[0]);
        if (ph.length >= 6) break;
      }
      if (ph.length < 6)
        for (const d of T.days)
          for (const f of (J[d.date]?.photos || []).slice(1)) if (ph.length < 6 && !ph.includes(f)) ph.push(f);
      const trains = T.days.reduce((n, d) => n + d.rows.filter(r => r.mode === 'train').length, 0);
      const first = T.days[0].date,
        last = T.days[T.days.length - 1].date;
      return {
        T,
        S,
        stops,
        photos: ph,
        trains,
        first,
        last,
        days: T.days.length,
        ...(() => {
          // on the trip: what has happened until today, next to the whole
          const phase = window.TCTense?.phase() || 'after',
            W = phase === 'now' ? TCTense.stats(true) : S,
            t = A.today();
          return {
            phase,
            W,
            saved: Math.max(0, W.flyAll - W.co2),
            spared: num(Math.max(0, W.flyAll - W.co2)) + (phase === 'now' ? ` / ${num(Math.max(0, S.flyAll - S.co2))}` : ''),
            two: (a, b) => (window.TCTense ? TCTense.pair(a, b) : b),
            stopsNow: stops.filter(s => s.from <= t).length,
            trainsNow: T.days.reduce((n, d) => n + (d.date <= t ? d.rows.filter(r => r.mode === 'train').length : 0), 0)
          };
        })(),
        people: T.people || [],
        notes: Object.keys(J).length
      };
    }
    const fullDate = ds => `${ds.slice(8, 10)}/${ds.slice(5, 7)}/${ds.slice(0, 4)}`;
    const shortDate = ds => `${ds.slice(8, 10)}/${ds.slice(5, 7)}`;
    const code = s =>
      up(s)
        .replace(/[^\p{L}]/gu, '')
        .slice(0, 3) || '···';

    // ---------- canvas helpers
    const loadImg = u => A.loadImg(u);
    async function images(ids) {
      const out = [];
      for (const f of ids) {
        if (!(f in imgCache)) {
          const u = await TCFiles.url(f);
          imgCache[f] = u ? await loadImg(u) : null;
        }
        if (imgCache[f]) out.push(imgCache[f]);
      }
      return out;
    }
    function cover(g, im, x, y, w, h) {
      const k = Math.max(w / im.width, h / im.height),
        sw = w / k,
        sh = h / k;
      g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h);
    }
    function grid(g, imgs, x, y, w, h, gap = 8) {
      if (!imgs.length) return;
      const n = imgs.length,
        cols = n <= 3 ? n : n === 4 ? 2 : 3,
        rows = Math.ceil(n / cols);
      const cw = (w - gap * (cols - 1)) / cols,
        ch = (h - gap * (rows - 1)) / rows;
      imgs.forEach((im, i) => cover(g, im, x + (i % cols) * (cw + gap), y + Math.floor(i / cols) * (ch + gap), cw, ch));
    }
    function fitText(g, s, maxW, w, px, min = 14) {
      for (; px > min; px -= 2) {
        g.font = F(w, px);
        if (g.measureText(s).width <= maxW) break;
      }
      return px;
    }
    function clip(g, s, maxW) {
      if (g.measureText(s).width <= maxW) return s;
      while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1);
      return s.trim() + '…';
    }
    function wrap(g, s, maxW, maxLines = 9) {
      const out = [];
      let line = '';
      for (const w of TCFiles.words(g, s, maxW)) {
        if (line && g.measureText(line + ' ' + w).width > maxW) {
          out.push(line);
          line = w;
        } else line = line ? line + ' ' + w : w;
      }
      if (line) out.push(line);
      if (out.length > maxLines) {
        out.length = maxLines;
        out[maxLines - 1] = clip(g, out[maxLines - 1] + ' …', maxW);
      }
      return out;
    }
    function label(g, s, x, y, col = MUTE, px = 20, maxW = 0) {
      g.fillStyle = col;
      g.font = F(700, px);
      g.letterSpacing = '2px';
      if (maxW) for (; px > 15 && g.measureText(up(s)).width > maxW; ) g.font = F(700, --px); // (smaller before it is cut)
      g.fillText(maxW ? clip(g, up(s), maxW) : up(s), x, y);
      g.letterSpacing = '0px';
    }
    function barcode(g, seed, x, y, w, h, col = INK) {
      let v = 0;
      for (const c of seed) v = (v * 31 + c.charCodeAt(0)) >>> 0;
      g.fillStyle = col;
      let cx = x;
      while (cx < x + w) {
        v = (v * 1103515245 + 12345) >>> 0;
        const bw = 2 + ((v >> 16) % 5),
          gap = 2 + ((v >> 8) % 4);
        if (cx + bw > x + w) break;
        g.fillRect(cx, y, bw, h);
        cx += bw + gap;
      }
    }
    function routeText(D) {
      return D.stops.map(s => s.name).join(' → ');
    }

    // ---------- style 1: boarding pass
    async function ticket(g, W, H, D, imgs) {
      const land = W > H,
        m = land ? 48 : 56;
      g.fillStyle = INK;
      g.fillRect(0, 0, W, H);
      // ticket size: landscape = whole canvas minus margin; portrait = as tall as its content, centred
      const tw = W - 2 * m;
      const band = land ? 84 : 96,
        stubH = land ? 0 : 230,
        tear = land ? 0 : 44;
      const codesH = land ? 236 : 260,
        fieldsH = land ? 196 : 236;
      g.font = F(600, land ? 28 : 32);
      const mainW = land ? Math.round(tw * 0.71) : tw,
        pad = land ? 44 : 52,
        inner = mainW - 2 * pad;
      const routeLines = wrap(g, routeText(D), inner, land ? 2 : 4),
        routeH = 44 + routeLines.length * (land ? 38 : 44) + 16;
      let photoH = 0,
        th;
      if (land) {
        th = H - 2 * m;
        photoH = imgs.length ? Math.max(0, th - band - codesH - fieldsH - routeH - 24) : 0;
        if (photoH < 120) photoH = 0;
      } else {
        const fixed = band + codesH + fieldsH + routeH + tear + stubH + 40;
        const room = H - 2 * m - fixed;
        photoH = imgs.length ? Math.min(W > 0 && H > 1500 ? 760 : 420, room) : 0;
        if (photoH < 160) photoH = 0;
        th = fixed + (photoH ? photoH + 24 : 0);
      }
      const tx = m,
        ty = land ? m : Math.round((H - th) / 2);
      g.fillStyle = PAPER;
      g.fillRect(tx, ty, tw, th);
      // red band across the top
      g.fillStyle = RED;
      g.fillRect(tx, ty, tw, band);
      g.fillStyle = PAPER;
      g.textBaseline = 'middle';
      g.font = F(800, land ? 30 : 34);
      g.letterSpacing = '3px';
      g.fillText(up(tr('Κάρτα επιβίβασης')), tx + pad, ty + band / 2);
      g.letterSpacing = '0px';
      g.textAlign = 'right';
      g.font = F(600, land ? 24 : 26);
      TCMark.by(g, 'DROMOLO', tx + tw - pad, ty + band / 2);
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      // from → to
      let y = ty + band;
      const a = D.stops[0]?.name || '',
        b = D.stops[D.stops.length - 1]?.name || '';
      const cx = tx + pad,
        half = inner / 2;
      label(g, tr('Από'), cx, y + 54);
      label(g, tr('Προς'), cx + half + 40, y + 54);
      g.fillStyle = INK;
      g.font = F(800, land ? 116 : 150);
      g.fillText(code(a), cx, y + (land ? 168 : 200));
      g.fillText(code(b), cx + half + 40, y + (land ? 168 : 200));
      // a train between the two codes
      const mx = cx + half - 30,
        my = y + (land ? 128 : 160);
      g.strokeStyle = RED;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(mx - 40, my);
      g.lineTo(mx + 40, my);
      g.lineTo(mx + 22, my - 18);
      g.moveTo(mx + 40, my);
      g.lineTo(mx + 22, my + 18);
      g.stroke();
      g.fillStyle = MUTE;
      g.font = F(600, land ? 24 : 28);
      g.fillText(clip(g, a, half - 20), cx, y + codesH - 18);
      g.fillText(clip(g, b, half - 40), cx + half + 40, y + codesH - 18);
      y += codesH;
      // fields
      g.fillStyle = LINE;
      g.fillRect(cx, y, inner, 2);
      const fields = [
        [tr('Αναχώρηση'), fullDate(D.first)],
        [tr('Άφιξη'), fullDate(D.last)],
        [tr('Μέρες'), D.two(D.W.days, D.days)],
        [tr('Χώρες'), D.S.countries.length ? D.two(D.W.countries.length, D.S.countries.length) : '—'],
        [tr('Πόλεις'), D.two(D.stopsNow, D.stops.length)],
        [tr('Χιλιόμετρα'), D.S.total ? D.two(num(D.W.total), num(D.S.total)) : '—']
      ];
      const fw = inner / 3,
        fh = fieldsH / 2;
      fields.forEach(([l, v], i) => {
        const fx = cx + (i % 3) * fw,
          fy = y + Math.floor(i / 3) * fh;
        label(g, l, fx, fy + (land ? 40 : 46));
        g.fillStyle = INK;
        fitText(g, String(v), fw - 20, 800, land ? 50 : 58, 24);
        g.fillText(String(v), fx, fy + (land ? 90 : 104));
      });
      y += fieldsH;
      g.fillStyle = LINE;
      g.fillRect(cx, y, inner, 2);
      // route
      label(g, D.people.length ? `${tr('Στάσεις')} · ${D.people.join(', ')}` : tr('Στάσεις'), cx, y + 40, MUTE, 20, inner);
      g.fillStyle = INK;
      g.font = F(600, land ? 28 : 32);
      routeLines.forEach((l, i) => g.fillText(l, cx, y + 40 + (i + 1) * (land ? 38 : 44)));
      y += routeH;
      if (photoH) {
        grid(g, imgs, cx, y, inner, photoH);
        y += photoH + 24;
      }
      // stub: under a perforation (portrait) or to the right of it (landscape)
      const notch = (x0, y0) => {
        g.fillStyle = INK;
        g.beginPath();
        g.arc(x0, y0, 22, 0, Math.PI * 2);
        g.fill();
      };
      g.strokeStyle = '#9a9a9a';
      g.lineWidth = 3;
      g.setLineDash([12, 10]);
      if (land) {
        const sx = tx + mainW;
        g.beginPath();
        g.moveTo(sx, ty + band + 10);
        g.lineTo(sx, ty + th - 10);
        g.stroke();
        g.setLineDash([]);
        notch(sx, ty);
        notch(sx, ty + th);
        stub(g, sx + 40, ty + band, tw - mainW - 80, th - band, D, land);
      } else {
        const sy = ty + th - stubH - tear / 2;
        g.beginPath();
        g.moveTo(tx + 30, sy);
        g.lineTo(tx + tw - 30, sy);
        g.stroke();
        g.setLineDash([]);
        notch(tx, sy);
        notch(tx + tw, sy);
        stub(g, cx, sy + tear / 2, inner, stubH, D, land);
      }
    }
    function stub(g, x, y, w, h, D, land) {
      if (land) {
        label(g, window.TCTense?.co2() || tr('CO₂ που γλίτωσα'), x, y + 56, MUTE, 20, w);
        const big = D.saved >= 1 ? D.spared : '—';
        g.fillStyle = INK;
        fitText(g, big, w - 60, 800, 92, 40);
        g.fillText(big, x, y + 150);
        const bw = g.measureText(big).width;
        if (D.saved >= 1) {
          g.font = F(700, 30);
          g.fillText('kg', x + bw + 12, y + 150);
        }
        const rows = [
          [tr('Τρένα'), D.two(D.trainsNow, D.trains)],
          [tr('Νύχτες'), D.two(D.W.nights, D.S.nights)],
          [tr('Το ημερολόγιό μου'), D.notes ? `${D.notes}/${D.days}` : '—']
        ];
        rows.forEach(([l, v], i) => {
          label(g, l, x, y + 222 + i * 74);
          g.fillStyle = INK;
          g.font = F(800, 38);
          g.fillText(String(v), x, y + 262 + i * 74);
        });
        barcode(g, D.T.title + D.first, x, y + h - 150, w, 96);
        g.fillStyle = MUTE;
        g.font = F(600, 20);
        g.fillText(clip(g, plain(D.T.title), w), x, y + h - 26);
        return;
      }
      const col = w / 3;
      [
        [window.TCTense?.co2() || tr('CO₂ που γλίτωσα'), D.saved >= 1 ? `${D.spared} kg` : '—'],
        [tr('Τρένα'), D.two(D.trainsNow, D.trains)],
        [tr('Νύχτες'), D.two(D.W.nights, D.S.nights)]
      ].forEach(([l, v], i) => {
        label(g, l, x + i * col, y + 46, MUTE, 20, col - 16);
        g.fillStyle = INK;
        fitText(g, String(v), col - 24, 800, 52, 24);
        g.fillText(String(v), x + i * col, y + 104);
      });
      barcode(g, D.T.title + D.first, x, y + 134, w * 0.62, 70);
      g.fillStyle = MUTE;
      g.font = F(600, 22);
      g.textAlign = 'right';
      g.fillText(clip(g, plain(D.T.title), w * 0.34), x + w, y + 180);
      g.textAlign = 'left';
    }

    // ---------- style 2: departure board
    function flap(g, s, x, y, cw, ch, px, col = PAPER, gap = 4) {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = F(800, px);
      for (const c of s) {
        g.fillStyle = '#1f1f1f';
        g.fillRect(x, y, cw, ch);
        g.fillStyle = col;
        g.fillText(c, x + cw / 2, y + ch / 2 + px * 0.04);
        g.fillStyle = 'rgba(0,0,0,.6)';
        g.fillRect(x, y + ch / 2, cw, 1);
        x += cw + gap;
      }
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      return x;
    }
    async function board(g, W, H, D, imgs) {
      const land = W > H,
        p = land ? 56 : 64,
        today = A.today();
      g.fillStyle = '#0a0a0a';
      g.fillRect(0, 0, W, H);
      g.fillStyle = RED;
      g.fillRect(0, 0, W, 12);
      // header
      g.fillStyle = PAPER;
      const hp = fitText(g, up(tr('Αναχωρήσεις')), W * 0.6, 800, land ? 78 : 92, 40);
      g.fillText(up(tr('Αναχωρήσεις')), p, p + hp * 0.9);
      g.fillStyle = '#9a9a9a';
      g.font = F(600, land ? 28 : 32);
      g.fillText(clip(g, plain(D.T.title), W * 0.62), p, p + hp * 0.9 + (land ? 46 : 54));
      g.textAlign = 'right';
      g.fillStyle = PAPER;
      g.font = F(800, land ? 40 : 46);
      g.fillText(D.first.slice(0, 4), W - p, p + hp * 0.7);
      g.fillStyle = '#9a9a9a';
      g.font = F(600, land ? 24 : 28);
      g.fillText(`${shortDate(D.first)} – ${shortDate(D.last)}`, W - p, p + hp * 0.7 + 40);
      g.textAlign = 'left';
      let y = p + hp + (land ? 80 : 104);
      // photo column (landscape) or strip (portrait)
      const photoW = land && imgs.length ? Math.round(W * 0.3) : 0;
      const right = W - p - (photoW ? photoW + 40 : 0);
      const statsH = land ? 150 : 190,
        footH = land ? 56 : 80;
      let stripH = !land && imgs.length ? (H > 1500 ? 420 : 250) : 0;
      // columns
      const room0 = H - (y + 36) - statsH - footH - (stripH ? stripH + 30 : 0),
        want = Math.max(1, D.stops.length);
      const k = Math.max(1, Math.min(1.4, room0 / (want * (land ? 70 : 86))));
      const cw = Math.round((land ? 34 : 40) * k),
        ch = Math.round((land ? 54 : 64) * k),
        rh = ch + Math.round((land ? 16 : 22) * k);
      const dateW = 5 * (cw + 4),
        sx = p + dateW + 28,
        statusW = land ? 190 : 210;
      label(g, tr('Ημερ.'), p, y, '#8a8a8a', land ? 20 : 22);
      label(g, tr('Προορισμός'), sx, y, '#8a8a8a', land ? 20 : 22);
      g.textAlign = 'right';
      label(g, tr('Κατάσταση'), right, y, '#8a8a8a', land ? 20 : 22);
      g.textAlign = 'left';
      y += 18;
      g.fillStyle = '#333';
      g.fillRect(p, y, right - p, 2);
      y += 18;
      let rowsRoom = H - y - statsH - footH - (stripH ? stripH + 30 : 0);
      if (!land && stripH && Math.floor(rowsRoom / rh) < Math.min(D.stops.length, 5)) {
        stripH = 0;
        rowsRoom = H - y - statsH - footH;
      }
      const maxRows = Math.max(1, Math.floor(rowsRoom / rh));
      let list = D.stops;
      if (list.length > maxRows)
        list = [...D.stops.slice(0, maxRows - 2), {gap: D.stops.length - maxRows + 1}, D.stops[D.stops.length - 1]];
      // the destination cells shrink so the longest name fits whole (up to 16 letters)
      const avail = right - statusW - 24 - sx,
        longest = Math.min(16, Math.max(6, ...list.filter(x => !x.gap).map(x => x.name.length)));
      const ccw = Math.max(22, Math.min(cw - 4, Math.floor(avail / longest) - 4)),
        destCells = Math.max(6, Math.floor(avail / (ccw + 4)));
      for (const s of list) {
        if (s.gap) {
          g.fillStyle = '#6a6a6a';
          g.font = F(700, land ? 26 : 30);
          g.fillText(`··· +${s.gap}`, sx, y + ch / 2 + 10);
          y += rh;
          continue;
        }
        const st = s.to < today ? 'done' : s.from <= today ? 'now' : 'next';
        flap(g, shortDate(s.from), p, y, cw, ch, Math.round((land ? 34 : 40) * k), st === 'now' ? RED : PAPER);
        let name = up(s.name);
        if (name.length > destCells) name = name.slice(0, destCells - 1) + '.';
        flap(g, name, sx, y, ccw, ch, Math.round(Math.min((land ? 30 : 34) * k, ccw * 0.95)), PAPER, 4);
        g.textAlign = 'right';
        g.font = F(800, land ? 24 : 26);
        g.fillStyle = st === 'now' ? RED : st === 'done' ? '#8a8a8a' : PAPER;
        g.fillText(
          up(st === 'now' ? tr('Τώρα') : st === 'done' ? tr('Αναχώρησε') : tr('Προσεχώς')),
          right,
          y + ch / 2 + 9
        );
        g.textAlign = 'left';
        y += rh;
      }
      // photos
      if (photoW)
        grid(g, imgs.slice(0, 2), W - p - photoW, p + hp + 104, photoW, H - (p + hp + 104) - statsH - footH - 10);
      if (stripH) {
        const sy = H - statsH - footH - stripH - 10;
        grid(g, imgs.slice(0, 3), p, sy, W - 2 * p, stripH);
      }
      // numbers as flaps
      const sy = H - statsH - footH + 6;
      g.fillStyle = '#333';
      g.fillRect(p, sy - 14, W - 2 * p, 2);
      const nums = [
        [tr('Μέρες'), String(D.W.days)],
        [tr('Χώρες'), String(D.W.countries.length || 0)],
        ['km', D.W.total ? String(Math.round(D.W.total)) : '0'],
        [D.phase === 'before' ? tr('CO₂ λιγότερο') : tr('CO₂ γλίτωσα'), D.saved >= 1 ? Math.round(D.saved) + 'KG' : '0']
      ];
      const colW = (W - 2 * p) / nums.length,
        fcw = land ? 32 : 34,
        fch = land ? 54 : 62;
      nums.forEach(([l, v], i) => {
        const x = p + i * colW;
        label(g, l, x, sy + 26, '#8a8a8a', land ? 18 : 20);
        flap(g, v.slice(0, Math.floor((colW - 12) / (fcw + 3))), x, sy + 44, fcw, fch, land ? 32 : 36, PAPER, 3);
      });
      // footer
      g.fillStyle = '#8a8a8a';
      g.font = F(600, land ? 22 : 24);
      g.fillText(D.phase === 'now' ? `${tr('Ως σήμερα')} · ${tr('Σε όλο το ταξίδι')}: ${D.days} ${trn(D.days, tr('μέρα'), tr('μέρες'))}, ${num(D.S.total)} km` : `${D.stops.length} ${trn(D.stops.length, tr('στάση'), tr('στάσεις'))} · ${D.trains} ${trn(D.trains, tr('τρένο'), tr('τρένα'))}`, p, H - (land ? 24 : 34));
      g.textAlign = 'right';
      g.fillStyle = PAPER;
      g.font = F(700, land ? 22 : 24);
      TCMark.by(g, 'DROMOLO', W - p, H - (land ? 24 : 34));
      g.textAlign = 'left';
    }

    // ---------- render + share
    async function render(o = opts()) {
      await document.fonts?.load?.('800 40px Archivo');
      await document.fonts?.load?.('600 20px Archivo');
      const [W, H] = FMT[o.fmt] || FMT.post,
        D = data();
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      const imgs = o.photos ? await images(D.photos) : [];
      await (o.style === 'board' ? board : ticket)(g, W, H, D, imgs);
      return c;
    }
    const toBlob = c => new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    function caption(o = opts()) {
      const D = data(),
        T = D.T;
      const pass = /interrail|eurail|discover/i.test(plain(T.pass?.name) + ' ' + T.title)
        ? /discover/i.test(plain(T.pass?.name) + T.title)
          ? '#DiscoverEU #interrail'
          : '#interrail'
        : '#travel';
      const line = [
        `${D.days} ${trn(D.days, tr('μέρα'), tr('μέρες'))}`,
        D.S.countries.length ? `${D.S.countries.length} ${trn(D.S.countries.length, tr('χώρα'), tr('χώρες'))}` : '',
        D.stops.length ? `${D.stops.length} ${trn(D.stops.length, tr('πόλη'), tr('πόλεις'))}` : '',
        D.S.total ? `${num(D.S.total)} km` : ''
      ]
        .filter(Boolean)
        .join(' · ');
      const route = D.stops.length > 1 ? `${D.stops[0].name} → ${D.stops[D.stops.length - 1].name}` : plain(T.title);
      const so = D.phase === 'now' ? `${tr('Ως σήμερα')}: ${D.W.days} ${trn(D.W.days, tr('μέρα'), tr('μέρες'))} · ${num(D.W.total)} km\n${tr('Σε όλο το ταξίδι')}: ` : D.phase === 'before' ? `${tr('Το ταξίδι μου θα έχει')}: ` : '';
      let s = `${plain(T.title)}\n${route}\n${so}${line}${D.saved >= 1 ? `\n${window.TCTense?.line() || tr('CO₂ που γλίτωσα σε σχέση με το αεροπλάνο')}: ${num(D.saved)} kg` : ''}\n\n${pass} #traintravel #Dromolo`;
      if (o.fmt === 'x' && s.length > 270) s = s.slice(0, 268) + '…';
      return s;
    }
    async function paint() {
      const el = A.$('#cardprev');
      if (!el || !A.T) return;
      const o = opts(),
        key = JSON.stringify(o) + A.curId,
        my = ++busy;
      el.classList.add('wait');
      try {
        const c = await render(o);
        if (my !== busy) return;
        lastBlob = await toBlob(c);
        lastKey = key;
        const old = el.querySelector('img')?.src;
        const im = new Image();
        im.alt = tr('Προεπισκόπηση');
        im.src = URL.createObjectURL(lastBlob);
        el.innerHTML = '';
        el.appendChild(im);
        if (old) URL.revokeObjectURL(old);
        el.dataset.fmt = o.fmt;
      } catch (e) {
        el.textContent = TCNet.why(e);
      } finally {
        if (my === busy) el.classList.remove('wait');
      }
    }
    function seg(name, cur, items) {
      return `<div class="seg" role="group">${items.map(([v, l]) => `<button type="button" aria-pressed="${v === cur}" data-card="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
    }
    function renderView() {
      const el = A.$('#cardbody');
      if (!el || !A.T) return;
      const o = opts(),
        D = data();
      el.innerHTML = `<div class="pad cardopts">
        <div class="xl">${tr('Στυλ')}</div>${seg('style', o.style, [
          ['ticket', tr('Εισιτήριο')],
          ['board', tr('Πίνακας αναχωρήσεων')]
        ])}
        <div class="xl">${tr('Για')}</div>${seg('fmt', o.fmt, [
          ['story', 'Instagram Story'],
          ['post', 'Instagram Post'],
          ['x', 'X']
        ])}
        ${D.photos.length ? `<label class="opt"><input type="checkbox" data-card="photos" ${o.photos ? 'checked' : ''}> ${tr('Με φωτογραφίες από το ημερολόγιό μου')}</label>` : `<p class="muted">${tr('Βάλε φωτογραφίες στο «Το ημερολόγιό μου» για να μπουν και στην κάρτα.')}</p>`}
      </div>
      <div class="cardprev wait" id="cardprev"></div>
      <div class="pad"><div class="btns"><button class="btn pri" type="button" data-act="cardshare">${o.fmt === 'x' ? tr('Κοινοποίηση στο X') : o.fmt === 'story' ? tr('Κοινοποίηση στο Instagram Story') : tr('Κοινοποίηση στο Instagram')}</button><button class="btn" type="button" data-act="cardcap">${tr('Αντιγραφή λεζάντας')}</button></div>
      <p class="muted">${tr('Ανοίγει τη λίστα κοινοποίησης του κινητού: διάλεξε Instagram ή X.')}${TCHelp.q(tr('Η λεζάντα αντιγράφεται μόνη της, για να την επικολλήσεις.'))}</p>
      <pre class="capt">${A.esc(caption(o))}</pre></div>`;
      paint();
    }
    async function shareNow(t) {
      const o = opts(),
        key = JSON.stringify(o) + A.curId;
      t.disabled = true;
      try {
        if (!lastBlob || lastKey !== key) {
          lastBlob = await toBlob(await render(o));
          lastKey = key;
        }
        const cap = caption(o);
        await A.copyText(cap);
        const name = `${plain(A.T.title)
          .replace(/[^\p{L}\p{N}]+/gu, '-')
          .slice(0, 40)}-${o.fmt}.jpg`;
        await TCFiles.share(lastBlob, name, o.fmt === 'x' ? cap : '');
        A.toast(tr('Η λεζάντα αντιγράφηκε'));
      } catch (e) {
        A.toast(TCNet.why(e));
      } finally {
        t.disabled = false;
      }
    }
    return {
      init(api) {
        A = api;
        document.addEventListener('change', e => {
          if (e.target.dataset?.card === 'photos') {
            A.S.set('tc.card', {...opts(), photos: e.target.checked});
            paint();
          }
        });
      },
      views: {
        card() {
          renderView();
        }
      },
      click(t, ds) {
        if (ds.card && ds.v) {
          A.S.set('tc.card', {...opts(), [ds.card]: ds.v});
          renderView();
          return true;
        }
        if (ds.act === 'cardshare') {
          shareNow(t);
          return true;
        }
        if (ds.act === 'cardcap') {
          A.copyText(caption()).then(ok => A.toast(ok ? tr('Αντιγράφηκε') : ''));
          return true;
        }
        return false;
      },
      removed() {
        imgCache = {};
        lastBlob = null;
      },
      _test: {render, data, caption, FMT}
    };
  })()
);

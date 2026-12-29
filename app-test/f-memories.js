/* Dromolo — after the trip (#memories):
   · a short video of the trip made on the phone: title, the route drawing itself over the stops, the journal photos with
     a slow zoom and the day under them, and the numbers at the end — canvas + MediaRecorder (MP4 where the phone can, WebM
     otherwise), 9:16 for stories;
   · a printed album: the journal as a book (cover, then every day with its text and photos), A4 PDF with the PDF writer
     of «Μοίρασέ το» (window.TCPdf). */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const W = 720,
      H = 1280,
      FPS = 30;
    let A,
      vid = {busy: false, p: 0, url: '', blob: null, type: ''},
      alb = {busy: false, p: 0};
    const plain = s => A.plain(s);
    const F = (w, px) => `${w} ${px}px Archivo, sans-serif`;
    const loadImg = u => A.loadImg(u);
    function data() {
      const J = A.S.get('tc.jr.' + A.curId, {});
      const days = A.T.days.map((d, i) => ({d, i, e: J[d.date]})).filter(x => x.e && (x.e.text || x.e.photos?.length));
      const stops = [];
      A.T.days.forEach(d => {
        const s = d.stay != null ? A.T.stays[d.stay] : null;
        if (s && s.lat != null && (!stops.length || stops[stops.length - 1].name !== (s.city || s.name)))
          stops.push({name: plain(s.city || s.name), lat: s.lat, lon: s.lon});
      });
      const S = window.TCX.find(x => x._test?.stats)?._test.stats() || {total: 0, countries: [], co2: 0, flyAll: 0};
      return {days, stops, S};
    }
    function cover(g, im, x, y, w, h, z = 1, dx = 0) {
      const k = Math.max(w / im.width, h / im.height) * z,
        sw = w / k,
        sh = h / k;
      g.drawImage(
        im,
        Math.max(0, Math.min(im.width - sw, (im.width - sw) / 2 + dx * im.width)),
        (im.height - sh) / 2,
        sw,
        sh,
        x,
        y,
        w,
        h
      );
    }
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    // ---------- video
    async function video() {
      if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)
        throw new Error(tr('Αυτό το κινητό δεν μπορεί να γράψει βίντεο.'));
      await document.fonts?.load?.('800 40px Archivo');
      const D = data(),
        c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      const O = vopt(),
        maxPh = Math.max(2, Math.floor((O.dur - 8) / 2.3));
      const all = [];
      D.days.forEach(x => (x.e.photos || []).forEach(f => all.push({f, x})));
      const pickF =
        all.length <= maxPh ? all : Array.from({length: maxPh}, (_, i) => all[Math.floor((i * all.length) / maxPh)]);
      const photos = [];
      for (const {f, x} of pickF) {
        if (photos.length >= maxPh) break;
        const u = await TCFiles.url(f);
        const im = u && (await loadImg(u));
        if (im) photos.push({im, x});
      }
      // scenes: [duration s, draw(t 0..1)]
      const scenes = [];
      const T0 = plain(A.T.title),
        first = A.T.days[0].date,
        last = A.T.days[A.T.days.length - 1].date;
      scenes.push([
        2.6,
        t => {
          g.fillStyle = '#0b0b0b';
          g.fillRect(0, 0, W, H);
          g.fillStyle = '#e4002b';
          g.fillRect(0, 0, W * ease(Math.min(1, t * 2)), 10);
          g.globalAlpha = Math.min(1, t * 3);
          g.fillStyle = '#fff';
          g.font = F(800, 64);
          wrap(T0, 64, 560, 72, W - 128);
          g.font = F(600, 30);
          g.fillStyle = '#9a9a9a';
          g.fillText(`${A.dm(first)} – ${A.dm(last)} ${last.slice(0, 4)}`, 64, 640);
          g.globalAlpha = 1;
        }
      ]);
      if (D.stops.length >= 2) {
        const la = D.stops.map(s => s.lat),
          lo = D.stops.map(s => s.lon),
          mx = Math.cos((((Math.min(...la) + Math.max(...la)) / 2) * Math.PI) / 180);
        const x0 = Math.min(...lo) * mx,
          x1 = Math.max(...lo) * mx,
          y0 = Math.min(...la),
          y1 = Math.max(...la),
          k = Math.min((W - 160) / Math.max(1e-6, x1 - x0), (H - 520) / Math.max(1e-6, y1 - y0));
        const P = D.stops.map(s => ({
          x: 80 + (s.lon * mx - x0) * k + (W - 160 - (x1 - x0) * k) / 2,
          y: 300 + (y1 - s.lat) * k + (H - 520 - (y1 - y0) * k) / 2,
          n: s.name
        }));
        const segs = P.slice(1).map((p, i) => Math.hypot(p.x - P[i].x, p.y - P[i].y)),
          tot = segs.reduce((a, b) => a + b, 0) || 1;
        scenes.push([
          Math.min(9, 3 + D.stops.length * 0.5),
          t => {
            g.fillStyle = '#0b0b0b';
            g.fillRect(0, 0, W, H);
            g.fillStyle = '#9a9a9a';
            g.font = F(700, 24);
            g.fillText(A.capsText(tr('Η διαδρομή')).toUpperCase(), 64, 120);
            let left = ease(Math.min(1, t * 1.15)) * tot;
            g.strokeStyle = '#e4002b';
            g.lineWidth = 6;
            g.setLineDash([18, 12]);
            g.beginPath();
            g.moveTo(P[0].x, P[0].y);
            let reached = 0;
            for (let i = 0; i < segs.length; i++) {
              if (left <= 0) break;
              const f = Math.min(1, left / segs[i]);
              g.lineTo(P[i].x + (P[i + 1].x - P[i].x) * f, P[i].y + (P[i + 1].y - P[i].y) * f);
              left -= segs[i];
              if (f >= 1) reached = i + 1;
            }
            g.stroke();
            g.setLineDash([]);
            P.forEach((p, i) => {
              if (i > reached) return;
              g.fillStyle = '#fff';
              g.beginPath();
              g.arc(p.x, p.y, 8, 0, 7);
              g.fill();
              g.font = F(700, 24);
              g.fillText(p.n, Math.min(W - 20 - g.measureText(p.n).width, p.x + 14), p.y - 12);
            });
            g.fillStyle = '#fff';
            g.font = F(800, 46);
            g.fillText(
              `${Math.round((D.S.total || 0) * Math.min(1, t * 1.15)).toLocaleString(I18N.loc)} km`,
              64,
              H - 120
            );
          }
        ]);
      }
      photos.forEach((p, i) => {
        const dir = i % 2 ? -1 : 1;
        scenes.push([
          2.3,
          t => {
            g.fillStyle = '#000';
            g.fillRect(0, 0, W, H);
            g.globalAlpha = Math.min(1, t * 4, (1 - t) * 6 + 0.2);
            cover(g, p.im, 0, 0, W, H, 1.06 + 0.08 * t, dir * (t - 0.5) * 0.04);
            g.globalAlpha = 1;
            g.fillStyle = 'rgba(0,0,0,.62)';
            g.fillRect(0, H - 220, W, 220);
            g.fillStyle = '#fff';
            g.font = F(800, 54);
            g.fillText(String(p.x.i + 1), 56, H - 120);
            g.font = F(700, 28);
            g.fillText(
              plain(p.x.d.title || p.x.d.route).slice(0, 34),
              56 + g.measureText(String(p.x.i + 1)).width + 46,
              H - 132
            );
            g.font = F(600, 22);
            g.fillStyle = '#d0d0d0';
            g.fillText(`${A.wd(p.x.d.date)} ${A.dm(p.x.d.date)}`, 56 + 70, H - 98);
          }
        ]);
      });
      const C = D.S.countries?.length || 0,
        TT = window.TCTense,
        N = TT?.soFar() || D.S,
        two = (a, b) => (TT ? TT.pair(a.toLocaleString(I18N.loc), b.toLocaleString(I18N.loc)) : b.toLocaleString(I18N.loc)),
        saved = Math.max(0, (N.flyAll || 0) - (N.co2 || 0));
      scenes.push([
        3.2,
        t => {
          g.fillStyle = '#0b0b0b';
          g.fillRect(0, 0, W, H);
          const rows = [
            [tr('Μέρες'), two(N.days ?? A.T.days.length, A.T.days.length)],
            [tr('Χώρες'), two(N.countries?.length || 0, C)],
            ['km', two(Math.round(N.total || 0), Math.round(D.S.total || 0))],
            [TT?.co2() || tr('CO₂ που γλίτωσα'), two(Math.round(saved), Math.round(Math.max(0, (D.S.flyAll || 0) - (D.S.co2 || 0)))) + ' kg']
          ];
          rows.forEach(([l, v], i) => {
            const a = Math.max(0, Math.min(1, t * 4 - i * 0.5));
            g.globalAlpha = a;
            g.fillStyle = '#9a9a9a';
            g.font = F(700, 24);
            g.fillText(A.capsText(String(l)).toUpperCase(), 64, 360 + i * 190);
            g.fillStyle = '#fff';
            g.font = F(800, 96);
            for (let s = 96; s > 40 && g.measureText(v).width > W - 128; ) g.font = F(800, (s -= 6));
            g.fillText(v, 64, 460 + i * 190);
          });
          g.globalAlpha = 1;
          g.fillStyle = '#e4002b';
          g.fillRect(0, H - 10, W, 10);
          g.fillStyle = '#fff';
          g.font = F(700, 24);
          TCMark.by(g, 'DROMOLO', 64, H - 60);
        }
      ]);
      function wrap(s, x, y, lh, maxW) {
        const words = TCFiles.words(g, s, maxW);
        let line = '';
        for (const w of words) {
          if (g.measureText(line + w).width > maxW && line) {
            g.fillText(line.trim(), x, y);
            y += lh;
            line = '';
          }
          line += w + ' ';
        }
        g.fillText(line.trim(), x, y);
      }
      // record in real time
      const type =
        ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t =>
          MediaRecorder.isTypeSupported(t)
        ) || '';
      const raw = scenes.reduce((s, x) => s + x[0], 0),
        k = Math.max(0.6, Math.min(2.2, O.dur / raw));
      scenes.forEach(x => {
        x[0] *= k;
      });
      const stream = c.captureStream(FPS);
      let actx = null;
      if (O.music && window.AudioContext) {
        actx = new AudioContext();
        const dest = actx.createMediaStreamDestination();
        music(
          actx,
          dest,
          O.music,
          scenes.reduce((s, x) => s + x[0], 0)
        );
        dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      }
      const rec = new MediaRecorder(stream, {...(type ? {mimeType: type} : {}), videoBitsPerSecond: 4e6}),
        chunks = [];
      rec.ondataavailable = e => {
        if (e.data.size) chunks.push(e.data);
      };
      const total = scenes.reduce((s, x) => s + x[0], 0);
      const done = new Promise(res => {
        rec.onstop = res;
      });
      rec.start(500);
      const t0 = performance.now();
      await new Promise(res => {
        const step = () => {
          const el = (performance.now() - t0) / 1000;
          vid.p = Math.min(1, el / total);
          paintProgress();
          if (el >= total) {
            res();
            return;
          }
          let acc = 0;
          for (const [dur, draw] of scenes) {
            if (el < acc + dur) {
              draw((el - acc) / dur);
              break;
            }
            acc += dur;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      rec.stop();
      await done;
      actx?.close();
      return new Blob(chunks, {type: (type || 'video/webm').split(';')[0]});
    }
    // ---------- music made on the phone (no rights to clear): three small pieces from oscillators
    function music(ctx, dest, style, dur) {
      const out = ctx.createGain();
      out.connect(dest);
      const t0 = ctx.currentTime + 0.05;
      out.gain.setValueAtTime(0, t0);
      out.gain.linearRampToValueAtTime(0.8, t0 + 1);
      out.gain.setValueAtTime(0.8, t0 + dur - 2);
      out.gain.linearRampToValueAtTime(0, t0 + dur);
      const prog = [
        [220, 261.63, 329.63],
        [174.61, 220, 261.63],
        [261.63, 329.63, 392],
        [196, 246.94, 293.66]
      ]; // Am F C G
      const bpm = style === 'beat' ? 104 : style === 'piano' ? 84 : 76,
        beat = 60 / bpm,
        bar = beat * 4;
      const note = (f, at, len, type, vol, attack = 0.02) => {
        const o = ctx.createOscillator(),
          g = ctx.createGain();
        o.type = type;
        o.frequency.value = f;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(vol, at + attack);
        g.gain.exponentialRampToValueAtTime(0.0008, at + len);
        o.connect(g);
        g.connect(out);
        o.start(at);
        o.stop(at + len + 0.05);
      };
      let noise = null;
      if (style === 'beat') {
        noise = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      for (let b = 0; b * bar < dur; b++) {
        const ch = prog[b % 4],
          at = t0 + b * bar;
        if (style === 'calm') {
          ch.forEach(f => note(f, at, bar * 1.05, 'sine', 0.07, 0.6));
          for (let i = 0; i < 8; i++) note(ch[i % 3] * 2, at + (i * beat) / 2, beat * 0.9, 'triangle', 0.035);
        }
        if (style === 'piano') {
          note(ch[0] / 2, at, bar, 'triangle', 0.12);
          for (let i = 0; i < 4; i++) {
            note(ch[i % 3] * 2, at + i * beat, beat * 1.6, 'triangle', 0.09, 0.005);
            if (i % 2) note(ch[(i + 1) % 3] * 2, at + i * beat + beat / 2, beat, 'sine', 0.05, 0.005);
          }
        }
        if (style === 'beat') {
          for (let i = 0; i < 4; i++) {
            const k = ctx.createOscillator(),
              g = ctx.createGain(),
              t = at + i * beat;
            k.frequency.setValueAtTime(120, t);
            k.frequency.exponentialRampToValueAtTime(45, t + 0.12);
            g.gain.setValueAtTime(0.5, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
            k.connect(g);
            g.connect(out);
            k.start(t);
            k.stop(t + 0.22);
            const h = ctx.createBufferSource(),
              hf = ctx.createBiquadFilter(),
              hg = ctx.createGain();
            h.buffer = noise;
            hf.type = 'highpass';
            hf.frequency.value = 7000;
            hg.gain.value = 0.08;
            h.connect(hf);
            hf.connect(hg);
            hg.connect(out);
            h.start(t + beat / 2);
          }
          for (let i = 0; i < 8; i++) note(ch[0] / 2, at + (i * beat) / 2, beat * 0.45, 'square', 0.045, 0.005);
          for (let i = 0; i < 4; i++)
            note(ch[(i + b) % 3] * 2, at + i * beat + beat / 4, beat * 0.3, 'triangle', 0.04, 0.005);
        }
      }
    }
    const vopt = () => ({dur: 30, music: 'calm', ...A.S.get('tc.vidopt', {})});
    // ---------- album
    async function album() {
      const P = window.TCPdf;
      if (!P) throw new Error('PDF');
      await document.fonts?.load?.('800 40px Archivo');
      await document.fonts?.load?.('400 20px Archivo');
      const D = data(),
        PW = P.W,
        PH = P.H,
        M = 96,
        out = [];
      const page = () => {
        const c = document.createElement('canvas');
        c.width = PW;
        c.height = PH;
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, PW, PH);
        out.push(c);
        return g;
      };
      const wrapT = (g, s, x, y, w, lh, max = 99) => {
        const L = [];
        let line = '';
        for (const word of TCFiles.words(g, s, w)) {
          if (line && g.measureText(line + ' ' + word).width > w) {
            L.push(line);
            line = word;
          } else line = line ? line + ' ' + word : word;
        }
        if (line) L.push(line);
        L.slice(0, max).forEach((l, i) => g.fillText(l, x, y + i * lh));
        return Math.min(L.length, max) * lh;
      };
      // cover
      let g = page();
      g.fillStyle = '#e4002b';
      g.fillRect(0, 0, PW, 16);
      const hero = D.days.find(x => x.e.photos?.length);
      if (hero) {
        const u = await TCFiles.url(hero.e.photos[0]);
        const im = u && (await loadImg(u));
        if (im) cover(g, im, M, 200, PW - 2 * M, 900);
      }
      g.fillStyle = '#111';
      g.font = F(800, 84);
      wrapT(g, plain(A.T.title), M, 1240, PW - 2 * M, 92, 2);
      g.font = F(400, 32);
      g.fillStyle = '#6b6b6b';
      g.fillText(
        `${A.dm(A.T.days[0].date)} – ${A.dm(A.T.days[A.T.days.length - 1].date)} ${A.T.days[A.T.days.length - 1].date.slice(0, 4)}`,
        M,
        1460
      );
      g.font = F(600, 30);
      g.fillStyle = '#111';
      wrapT(g, D.stops.map(s => s.name).join(' → '), M, 1530, PW - 2 * M, 42, 4);
      for (const [k, x] of D.days.entries()) {
        alb.p = k / D.days.length;
        paintProgress();
        const ims = [];
        for (const f of x.e.photos || []) {
          const u = await TCFiles.url(f);
          const im = u && (await loadImg(u));
          if (im) ims.push(im);
        }
        let first = true;
        for (let s = 0; s < Math.max(1, Math.ceil(ims.length / 4)); s++) {
          g = page();
          let y = M;
          g.fillStyle = '#111';
          g.font = F(800, 64);
          g.fillText(String(x.i + 1), M, y + 50);
          g.font = F(700, 20);
          g.fillStyle = '#6b6b6b';
          g.fillText(A.capsText(`${A.wd(x.d.date)} ${A.dm(x.d.date)}`).toUpperCase(), M + 110, y + 10);
          g.font = F(800, 38);
          g.fillStyle = '#111';
          y += wrapT(g, plain(x.d.title || x.d.route), M + 110, y + 56, PW - 2 * M - 110, 44, 2) + 50;
          g.fillRect(M, y, PW - 2 * M, 3);
          y += 40;
          if (first && x.e.text) {
            g.font = F(400, 30);
            g.fillStyle = '#222';
            y += wrapT(g, x.e.text.replace(/\s+/g, ' '), M, y + 20, PW - 2 * M, 44, ims.length ? 12 : 30) + 30;
          }
          first = false;
          const chunk = ims.slice(s * 4, s * 4 + 4);
          if (chunk.length) {
            const room = PH - 120 - y,
              cols = chunk.length === 1 ? 1 : 2,
              rows = Math.ceil(chunk.length / cols),
              gap = 16,
              cw = (PW - 2 * M - gap * (cols - 1)) / cols,
              ch = Math.min(cw * 0.8, (room - gap * (rows - 1)) / rows);
            chunk.forEach((im, i) =>
              cover(g, im, M + (i % cols) * (cw + gap), y + Math.floor(i / cols) * (ch + gap), cw, ch)
            );
          }
          g.fillStyle = '#9a9a9a';
          g.font = F(600, 18);
          TCMark.by(g, `Dromolo · ${plain(A.T.title)}`, M, PH - 50);
        }
      }
      alb.p = 1;
      paintProgress();
      return P.fromCanvases(out, plain(A.T.title));
    }
    // ---------- the year in review: every trip of a year together
    let year = null;
    function yearStats(y) {
      const CO2 = window.TCX.find(x => x._test?.CO2)?._test.CO2 || {train: 35, flight: 200},
        P = window.TCX.find(x => x._test?.countryOf)?._test;
      const zero = () => ({trips: [], days: 0, km: 0, train: 0, co2: 0, fly: 0, countries: new Set()}),
        t0 = A.today(),
        out = {...zero(), was: zero()}; // was: only until today
      A.trips.forEach(t => {
        const T = A.S.get('tc.trip.' + t.id, null);
        if (!T?.days?.length) return;
        const days = T.days.filter(d => d.date.startsWith(String(y)));
        if (!days.length) return;
        out.trips.push(T.title);
        out.days += days.length;
        const past = days.filter(d => d.date <= t0);
        if (past.length) out.was.trips.push(T.title);
        out.was.days += past.length;
        days.forEach(d => {
          const c = P?.countryOf(d);
          if (c) for (const o of d.date <= t0 ? [out, out.was] : [out]) o.countries.add(tr(c[1]));
        });
        try {
          (window.TCMap?.legs(T) || [])
            .filter(l => !l.missing && T.days[l.di]?.date.startsWith(String(y)))
            .forEach(l => {
              for (const o of T.days[l.di].date <= t0 ? [out, out.was] : [out]) {
                o.km += l.dist;
                if (l.r.mode === 'train') o.train += l.dist;
                o.co2 += (l.dist * (CO2[l.r.mode] ?? 50)) / 1000;
                if (l.r.mode !== 'walk') o.fly += (l.dist * CO2.flight) / 1000;
              }
            });
        } catch (e) {}
      });
      // the numbers as they are read: «12 / 30» while the year is going on
      out.ph = !out.was.days ? 'before' : out.was.days < out.days ? 'now' : 'after';
      const n = f => {
        const x = Math.round(f(out)).toLocaleString(I18N.loc),
          w = Math.round(f(out.was)).toLocaleString(I18N.loc);
        return out.ph === 'now' && w !== x ? `${w} / ${x}` : x;
      };
      out.rows = [
        [tr('Ταξίδια'), n(o => o.trips.length)],
        [tr('Μέρες'), n(o => o.days)],
        [tr('Χώρες'), n(o => o.countries.size)],
        ['km', n(o => o.km)],
        [tr('με τρένο'), n(o => o.train)],
        [out.ph === 'after' ? tr('CO₂ γλίτωσα') : out.ph === 'now' ? tr('CO₂ λιγότερο') : tr('CO₂ που θα γλιτώσω'), n(o => Math.max(0, o.fly - o.co2)) + ' kg']
      ];
      out.say = out.ph === 'before' ? tr('Όπως τη σχεδίασες') : out.ph === 'now' ? tr('Ως σήμερα / σε όλη τη χρονιά') : '';
      return out;
    }
    function years() {
      const Y = new Set();
      A.trips.forEach(t => (A.S.get('tc.trip.' + t.id, null)?.days || []).forEach(d => Y.add(+d.date.slice(0, 4))));
      return [...Y].sort();
    }
    function yearHtml() {
      const Ys = years();
      if (!Ys.length) return '';
      if (!year || !Ys.includes(year))
        year = Ys.includes(TCClock.realDate().getFullYear()) ? TCClock.realDate().getFullYear() : Ys[Ys.length - 1];
      const Y = yearStats(year);
      return `<div class="sec"><h3>${tr('Η χρονιά σου')} · ${year}</h3>${Ys.length > 1 ? `<div class="seg" role="group">${Ys.map(y => `<button type="button" data-year="${y}" aria-pressed="${y === year}">${y}</button>`).join('')}</div>` : ''}
      ${Y.say ? `<p class="muted">${Y.say}</p>` : ''}
      ${[0, 3].map(k => `<div class="stbig">${Y.rows.slice(k, k + 3).map(([l, v]) => `<div><small>${l}</small><b>${v}</b></div>`).join('')}</div>`).join('')}
      <p class="muted">${A.esc(Y.trips.join(' · '))}${Y.countries.size ? ' — ' + A.esc([...Y.countries].join(', ')) : ''}</p>
      <div class="btns"><button class="btn small" type="button" data-act="myear">${tr('Κοινοποίηση εικόνας')}</button></div></div>`;
    }
    async function yearImage() {
      await document.fonts?.load?.('800 40px Archivo');
      const Y = yearStats(year),
        c = document.createElement('canvas');
      c.width = 1080;
      c.height = 1350;
      const g = c.getContext('2d');
      g.fillStyle = '#0a0a0a';
      g.fillRect(0, 0, 1080, 1350);
      g.fillStyle = '#e4002b';
      g.fillRect(0, 0, 1080, 14);
      g.fillStyle = '#9a9a9a';
      g.font = F(700, 28);
      g.fillText(A.capsText(tr('Η χρονιά σου')).toUpperCase(), 72, 120);
      g.fillStyle = '#fff';
      g.font = F(800, 170);
      g.fillText(String(year), 64, 290);
      if (Y.say) {
        g.fillStyle = '#d0d0d0';
        g.font = F(600, 30);
        g.fillText(Y.say, 72, 338);
      }
      Y.rows.forEach(([l, v], i) => {
        const x = 72 + (i % 2) * 480,
          y = 420 + Math.floor(i / 2) * 200;
        g.fillStyle = '#333';
        g.fillRect(x, y - 60, 420, 2);
        g.fillStyle = '#9a9a9a';
        const L = A.capsText(String(l)).toUpperCase();
        for (let s = 24; (g.font = F(700, s)), s > 15 && g.measureText(L).width > 420; ) s--;
        g.fillText(L, x, y - 20);
        g.fillStyle = '#fff';
        for (let s = 80; (g.font = F(800, s)), s > 34 && g.measureText(String(v)).width > 420; ) s -= 4;
        g.fillText(String(v), x, y + 70);
      });
      g.fillStyle = '#d0d0d0';
      g.font = F(600, 30);
      let yy = 1080;
      const txt = [...Y.countries].join(' · ');
      const words = TCFiles.words(g, txt, 936);
      let line = '';
      for (const w of words) {
        if (g.measureText(line + w).width > 936 && line) {
          g.fillText(line.trim(), 72, yy);
          yy += 42;
          line = '';
        }
        line += w + ' ';
      }
      if (line) g.fillText(line.trim(), 72, yy);
      g.fillStyle = '#fff';
      g.font = F(700, 26);
      TCMark.by(g, 'DROMOLO', 72, 1290);
      return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    }
    function paintProgress() {
      const v = A.$('#vidp');
      if (v) v.style.setProperty('--p', (vid.p * 100).toFixed(1) + '%');
      const a = A.$('#albp');
      if (a) a.style.setProperty('--p', (alb.p * 100).toFixed(1) + '%');
    }
    function render() {
      const el = A.$('#memobody');
      if (!el || !A.T) return;
      const D = data(),
        n = D.days.reduce((s, x) => s + (x.e.photos?.length || 0), 0);
      el.innerHTML = `<div class="sec"><h3>${tr('Βίντεο του ταξιδιού')}</h3><p class="muted">${tr('Κάθετο, για stories.')}${TCHelp.q(tr('Τίτλος, η διαδρομή που ζωγραφίζεται πάνω στον χάρτη, οι φωτογραφίες του ημερολογίου και οι αριθμοί στο τέλος.'))} ${n} ${trn(n, tr('φωτογραφία'), tr('φωτογραφίες'))}.</p>
        ${vid.busy ? `<div class="mbar" id="vidp"><i></i></div><p class="muted">${tr('Γράφεται σε πραγματικό χρόνο· άφησε την οθόνη ανοιχτή.')}</p>` : ''}
        ${vid.url ? `<video class="mvid" src="${vid.url}" controls playsinline></video>` : ''}
        <div class="xl">${tr('Διάρκεια')}</div><div class="seg" role="group">${[15, 30, 60].map(d => `<button type="button" data-vopt="dur:${d}" aria-pressed="${vopt().dur === d}">${d}″</button>`).join('')}</div>
        <div class="xl">${tr('Μουσική')}</div><div class="seg" role="group">${[
          ['', tr('Χωρίς')],
          ['calm', tr('Ήρεμη')],
          ['piano', tr('Πιάνο')],
          ['beat', tr('Ρυθμική')]
        ]
          .map(
            ([v, l]) =>
              `<button type="button" data-vopt="music:${v}" aria-pressed="${vopt().music === v}">${l}</button>`
          )
          .join('')}</div>
        <div class="btns"><button class="btn pri" type="button" data-act="mvid" ${vid.busy ? 'disabled' : ''}>${vid.url ? tr('Φτιάξε ξανά') : tr('Φτιάξε το βίντεο')}</button>${vid.blob ? `<button class="btn" type="button" data-act="mvidshare">${tr('Κοινοποίηση')}</button>` : ''}</div>
        ${vid.type && /webm/.test(vid.type) ? `<p class="muted">${tr('Το κινητό έγραψε WebM· το Instagram μπορεί να θέλει MP4 (το μετατρέπει η Συλλογή ή το CapCut).')}</p>` : ''}</div>
      ${yearHtml()}
      <div class="sec"><h3>${tr('Άλμπουμ σε PDF')}</h3><p class="muted">${tr('Το ημερολόγιο σαν βιβλίο: εξώφυλλο, και κάθε μέρα με το κείμενο και τις φωτογραφίες της.')}${TCHelp.q(tr('Για εκτύπωση ή για να το στείλεις.'))} ${D.days.length} ${trn(D.days.length, tr('μέρα'), tr('μέρες'))}.</p>
        ${alb.busy ? `<div class="mbar" id="albp"><i></i></div>` : ''}
        <div class="btns"><button class="btn" type="button" data-act="malbum" ${alb.busy || !D.days.length ? 'disabled' : ''}>${tr('Φτιάξε το άλμπουμ')}</button></div></div>
      ${!D.days.length ? `<div class="pad"><p class="muted">${tr('Γράψε στο «Το ημερολόγιό μου» ή βάλε φωτογραφίες στο «Οι φωτογραφίες ανά μέρα», για να βγουν βίντεο και άλμπουμ.')}</p><div class="btns"><a class="btn small" href="#journal">${tr('Το ημερολόγιό μου')}</a><a class="btn small" href="#timeline">${tr('Χρονολόγιο')}</a></div></div>` : ''}`;
      paintProgress();
    }
    const fname = ext => A.fileName(plain(A.T.title), ext);
    return {
      init(api) {
        A = api;
      },
      views: {
        memories() {
          render();
        }
      },
      click(t, ds) {
        if (ds.act === 'mvid') {
          if (vid.url) URL.revokeObjectURL(vid.url);
          vid = {busy: true, p: 0, url: '', blob: null, type: ''};
          render();
          video()
            .then(b => {
              vid.blob = b;
              vid.type = b.type;
              vid.url = URL.createObjectURL(b);
            })
            .catch(e => A.toast(TCNet.why(e)))
            .finally(() => {
              vid.busy = false;
              render();
            });
          return true;
        }
        if (ds.act === 'mvidshare' && vid.blob) {
          TCFiles.share(vid.blob, fname(/mp4/.test(vid.type) ? 'mp4' : 'webm')).catch(e =>
            A.toastTCNet.why(e)
          );
          return true;
        }
        if (ds.vopt) {
          const [k, v] = ds.vopt.split(':');
          A.S.set('tc.vidopt', {...vopt(), [k]: k === 'dur' ? +v : v});
          render();
          return true;
        }
        if (ds.year) {
          year = +ds.year;
          render();
          return true;
        }
        if (ds.act === 'myear') {
          yearImage()
            .then(b => TCFiles.share(b, `dromolo-${year}.jpg`))
            .catch(e => A.toast(TCNet.why(e)));
          return true;
        }
        if (ds.act === 'malbum') {
          alb = {busy: true, p: 0};
          render();
          album()
            .then(b => TCFiles.share(b, A.fileName(plain(A.T.title) + '-album', 'pdf')))
            .catch(e => A.toast(TCNet.why(e)))
            .finally(() => {
              alb.busy = false;
              render();
            });
          return true;
        }
        return false;
      },
      _test: {data, album, yearStats, years, music}
    };
  })()
);

/* Trip Companion — my trains in the phone's calendar (#calendar, window.TCCal), without a server and without a permission.
   One event for every journey that has a time: from, to, platform when written, seat when booked, the reminder that was chosen.
   · times: the zone of the station (TZID + VTIMEZONE made from the phone's own rules, so summer time and a change of country are right);
     after midnight = the next day; the arrival is in the zone of the station where it arrives
   · an estimate («~») is written as an estimate; a journey without a time is left out and the screen says which
   · booking codes are left out unless the traveller ticks them, also where the plan's own words have them
   · UID: kept in tc.cal.<id> = {ts, ev: {uid: {k, date, sig, seq, w, label}}}. The same journey keeps its UID when its time or day changes,
     so a calendar that looks at it updates the event. The screen knows what changed, what is new and what is gone since then
   · how it gets there: Android «open with» (a calendar opens .ics files, it does not take shared ones); iPhone: cal.html of the web app,
     in Safari (only a page that opens the file itself gets «Add all»), or the share sheet; other browsers: a download. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const MODES = ['train', 'bus', 'flight', 'ferry'],
      ALARMS = [0, 15, 30, 60, 120, 1440],
      MIN = 6e4;
    let A,
      codes = false, // asked every time
      missed = false, // it did not work the first way
      wait = null; // what was just given to the calendar, until the traveller says if it went in
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const has = p => p && typeof p === 'object' && p.lat != null && p.lon != null;
    const cfg = () => ({alarm: 60, off: [], ...A.S.get('tc.calcfg', {})});
    const rec = () => A.S.get('tc.cal.' + A.curId, null);
    const modeName = m =>
      ({train: tr('Τρένο'), bus: tr('Λεωφορείο'), flight: tr('Πτήση'), ferry: tr('Πλοίο')})[m] || tr('Μετακίνηση');

    // ---------- time zones
    const F = {};
    // «2027-07-01T09:00:00» on a clock of that zone
    function wall(t, z) {
      if (!z) {
        const d = new Date(t);
        return `${d.getFullYear()}-${A.pad(d.getMonth() + 1)}-${A.pad(d.getDate())}T${A.pad(d.getHours())}:${A.pad(d.getMinutes())}:00`;
      }
      F[z] ??= new Intl.DateTimeFormat('en-US', {
        timeZone: z,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      const p = Object.fromEntries(F[z].formatToParts(new Date(t)).map(x => [x.type, x.value]));
      return `${p.year}-${p.month}-${p.day}T${A.pad(+p.hour % 24)}:${p.minute}:${p.second}`;
    }
    const compact = s => s.replace(/[-:]/g, '');
    const utc = t => compact(new Date(t).toISOString().slice(0, 19)) + 'Z';
    const offset = (t, z) => Math.round((Date.parse(wall(t, z) + 'Z') - Math.floor(t / 1000) * 1000) / 1000); // seconds
    const hhmm = s => {
      const a = Math.abs(s),
        x = `${s < 0 ? '-' : '+'}${A.pad(Math.floor(a / 3600))}${A.pad(Math.floor((a % 3600) / 60))}`;
      return a % 60 ? x + A.pad(a % 60) : x;
    };
    // the changes of the clock around these days, written one by one
    function vtimezone(z, a, b) {
      const out = ['BEGIN:VTIMEZONE', `TZID:${z}`],
        DAY = 864e5,
        from = a - 400 * DAY,
        to = b + 400 * DAY;
      const part = (t, before, after, dst) =>
        out.push(
          `BEGIN:${dst ? 'DAYLIGHT' : 'STANDARD'}`,
          `DTSTART:${compact(new Date(t + before * 1000).toISOString().slice(0, 19))}`,
          `TZOFFSETFROM:${hhmm(before)}`,
          `TZOFFSETTO:${hhmm(after)}`,
          `END:${dst ? 'DAYLIGHT' : 'STANDARD'}`
        );
      const L = [];
      for (let t = from, o = offset(from, z); t < to; t += 7 * DAY) {
        const n = offset(t + 7 * DAY, z);
        if (n === o) continue;
        let lo = t,
          hi = t + 7 * DAY;
        while (hi - lo > MIN) {
          const m = Math.floor((lo + hi) / 2 / MIN) * MIN;
          if (offset(m, z) === o) lo = m;
          else hi = m;
        }
        L.push([hi, o, n]);
        o = n;
      }
      const std = Math.min(...L.map(x => Math.min(x[1], x[2])));
      const o = offset(from, z);
      part(from, o, o, L.length > 0 && o !== std);
      L.forEach(([t, p, n]) => part(t, p, n, n !== std));
      out.push('END:VTIMEZONE');
      return out;
    }

    // ---------- the journeys
    const ARR = /(?:άφιξη|φτάνεις|arriv\w*|arrivée|ankunft|llegada|arrivo)([^\d,.;]{0,14})(\d{1,2})[:.](\d{2})(?!\d)/i;
    // the next time that clock shows this hour; a later hour than 20h away is not an arrival («be at the station at 10:30», train 11:00)
    function after(w, m, z) {
      let d = A.addDays(wall(w, z).slice(0, 10), -1);
      for (let i = 0; i < 4; i++, d = A.addDays(d, 1)) {
        const t = +window.TCTime.at(d, m, z);
        if (t > w) return t - w < 20 * 60 * MIN ? t : null;
      }
      return null;
    }
    // when it arrives: the hour in the words (on the clock of the station it arrives at), else departure + how long it takes
    function arrive(x, w, z2, known) {
      const say = ARR.exec(plain(x.r.what));
      if (say) {
        const t = after(w, +say[2] * 60 + +say[3], z2);
        return t ? {t, est: /~|περίπου|approx|about|circa|ca\.|etwa|unos/i.test(say[1])} : null;
      }
      const range = /\d[:.]\d{2}\s*[–—-]\s*(\d{1,2})[:.](\d{2})/.exec(plain(x.r.t));
      if (range) {
        const t = after(w, +range[1] * 60 + +range[2], z2);
        return t ? {t, est: false} : null;
      }
      if (/^\d{1,2}:\d{2}$/.test(known?.arr || '')) {
        const t = after(w, A.mins(known.arr), z2);
        if (t) return {t, est: !!known.est};
      }
      return x.len > 0 ? {t: w + x.len * MIN, est: true} : null;
    }
    const clean = s => (codes ? s : window.TCCodes.hide(s));
    function journeys() {
      const T = A.T,
        TM = window.TCTime,
        out = [],
        none = [];
      if (!T || !TM) return {out, none};
      const seats = window.TCSeats?.list() || [];
      window.TCCheck.read(T).days.forEach(D =>
        D.rows.forEach(x => {
          const {r, d, di, ri} = x,
            mode = r.mode || (r.move ? 'train' : '');
          if (!MODES.includes(mode)) return;
          const e = window.TCNext.ends({r}),
            what = plain(r.what);
          if (!e.from && !e.to) return; // a ticket to buy
          if (mode === 'bus' && x.often && !/shuttle/i.test(what)) return; // a city bus: the next one comes
          const w0 = TM.when(di, ri);
          if (!w0) {
            if (!x.part) none.push({di, ri, d, mode, from: e.from, to: e.to});
            return;
          }
          // «shuttle → station → train → Graz»: the words tell the arrival of the last leg
          const last = x.next && x.next.m == null ? x.next.r.to : r.to,
            z = TM.zone(di, ri),
            z2 = (has(last) && TM.tzAt(+last.lat, +last.lon)) || z,
            w = +w0,
            K = window.TCTimes?.known(d, ri),
            a = x.got || (x.next && x.next.m != null) ? null : arrive(x, w, z2, K),
            seat = seats.find(s => s.di === di && s.ri === ri && s.st === 'done');
          out.push({
            di,
            ri,
            d,
            mode,
            w,
            z,
            z2,
            end: a ? a.t : null,
            endEst: !!a?.est,
            est: /~|περίπου|approx|ca\./i.test(plain(r.t)) || !!K?.est,
            got: x.got,
            from: clean(e.from),
            to: clean([e.to, last !== r.to ? last?.name : ''].filter(Boolean).join(' → ')),
            what: clean(what),
            platform: window.TCNext.platform(r),
            place: x.got ? r.to : r.from,
            src: K ? {name: K.src || TCServer.host() || tr('Δρομολόγιο'), day: A.ymd(new Date(K.ts))} : null,
            seat: seat?.s || null
          });
        })
      );
      return {out: out.sort((a, b) => a.w - b.w), none};
    }
    const hash = s => {
      const h = [2166136261, 3339675911];
      for (const c of s) h.forEach((v, i) => (h[i] = Math.imul(v ^ c.charCodeAt(0), i ? 16777633 : 16777619)));
      return h.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
    };
    const label = x => `${x.from || '…'} → ${x.to || '…'}`;
    const sig = x =>
      [x.w, x.z, x.end, x.est, x.endEst, x.platform, x.from, x.to, x.seat?.coach, x.seat?.seat].join('|');
    // every journey gets the name it had the last time: same ends and day first, then the same ends on the closest day
    function match(L, R = rec()) {
      const free = new Map(Object.entries(R?.ev || {}));
      const K = x => [x.mode, x.from, x.to].join('|');
      const take = (x, ok) => {
        const [u, o] =
          [...free].filter(([, o]) => ok(o)).sort((a, b) => Math.abs(a[1].w - x.w) - Math.abs(b[1].w - x.w))[0] || [];
        if (!u) return;
        free.delete(u);
        x.uid = u;
        x.old = o;
      };
      L.forEach(x => take(x, o => o.k === K(x) && o.date === x.d.date));
      L.forEach(x => x.uid || take(x, o => o.k === K(x)));
      const used = new Set(Object.keys(R?.ev || {}));
      L.forEach(x => {
        x.k = K(x);
        x.sig = sig(x);
        for (let n = 0; !x.uid; n++) {
          const u = hash([A.curId, x.k, x.d.date, n].join('|')) + '@trip-companion';
          if (!used.has(u)) used.add((x.uid = u));
        }
        x.seq = x.old ? x.old.seq + 1 : 0;
      });
      return {gone: [...free].map(([uid, o]) => ({uid, ...o}))};
    }
    // what the calendar has and what the plan says now; only journeys that have not left yet
    function state() {
      const {out, none} = journeys(),
        now = TCClock.now(),
        off = cfg().off,
        R = rec(),
        {gone} = match(out, R);
      const L = out.filter(x => x.w > now && !off.includes(x.mode));
      return {
        all: out,
        none,
        L,
        ts: R?.ts || 0,
        changed: L.filter(x => x.old && x.old.sig !== x.sig),
        added: R ? L.filter(x => !x.old) : [],
        gone: gone.filter(o => o.w > now)
      };
    }

    // ---------- the file
    const escT = s =>
      String(s ?? '')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\n/g, '\\n');
    // a line has at most 75 bytes; a letter is never cut in two
    function fold(s) {
      const E = new TextEncoder();
      let out = '',
        n = 0;
      for (const c of s) {
        const b = E.encode(c).length;
        if (n + b > 75) {
          out += '\r\n ';
          n = 1;
        }
        out += c;
        n += b;
      }
      return out;
    }
    const clock = (t, z) => wall(t, z).slice(11, 16);
    function words(x) {
      const day = z => (z ? ` (${z.split('/').pop().replace(/_/g, ' ')})` : '');
      const about = tr('εκτίμηση'),
        s = x.seat;
      return [
        x.what,
        x.got
          ? `${tr('Άφιξη')} ${x.est ? '~' : ''}${clock(x.w, x.z)}${day(x.z)}`
          : `${tr('Αναχώρηση')} ${x.est ? '~' : ''}${clock(x.w, x.z)}${day(x.z)}${x.est ? ` · ${about}` : ''}`,
        x.got
          ? ''
          : x.end
            ? `${tr('Άφιξη')} ${x.endEst || x.est ? '~' : ''}${clock(x.end, x.z2)}${day(x.z2)}${x.endEst || x.est ? ` · ${about}` : ''}`
            : tr('Ώρα άφιξης: δεν την ξέρω'),
        x.platform ? `${tr('Αποβάθρα')} ${x.platform}` : '',
        s?.coach ? `${tr('Βαγόνι')} ${s.coach}` : '',
        s?.seat ? `${tr('Θέση')} ${s.seat}` : '',
        codes && s?.code ? `${tr('Κωδικός')} ${s.code}` : '',
        x.src ? `${x.src.name}, ${tr('έλεγχος')} ${A.dm(x.src.day)}` : '',
        x.z ? '' : tr('Η ζώνη ώρας του σταθμού δεν είναι γνωστή.'),
        'Trip Companion'
      ]
        .filter(Boolean)
        .join('\n');
    }
    function ics(L, alarm = cfg().alarm) {
      const now = TCClock.real(),
        out = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'PRODID:-//Trip Companion//Trip Companion//EN',
          'CALSCALE:GREGORIAN',
          'METHOD:PUBLISH',
          `X-WR-CALNAME:${escT(plain(A.T.title))}`
        ];
      const zones = {};
      L.forEach(x =>
        [
          [x.z, x.w],
          [x.z2, x.end]
        ].forEach(([z, t]) => {
          if (z && t) (zones[z] = zones[z] || []).push(t);
        })
      );
      Object.entries(zones).forEach(([z, t]) => out.push(...vtimezone(z, Math.min(...t), Math.max(...t))));
      const time = (k, t, z) => `${k}${z ? `;TZID=${z}` : ''}:${compact(wall(t, z))}`;
      L.forEach(x => {
        out.push(
          'BEGIN:VEVENT',
          `UID:${x.uid}`,
          `DTSTAMP:${utc(now)}`,
          `LAST-MODIFIED:${utc(now)}`,
          `SEQUENCE:${x.seq}`,
          time('DTSTART', x.w, x.z),
          ...(x.end ? [time('DTEND', x.end, x.z2)] : []), // (unknown: left out, never made up)
          `SUMMARY:${escT(`${x.est ? '~ ' : ''}${x.got ? tr('Άφιξη') : modeName(x.mode)}: ${label(x)}`)}`,
          `DESCRIPTION:${escT(words(x))}`
        );
        const p = (x.got ? x.to : x.from) || '';
        if (p) out.push(`LOCATION:${escT(p)}`);
        if (has(x.place)) out.push(`GEO:${(+x.place.lat).toFixed(5)};${(+x.place.lon).toFixed(5)}`);
        out.push('TRANSP:OPAQUE');
        if (alarm && !x.got)
          out.push(
            'BEGIN:VALARM',
            'ACTION:DISPLAY',
            `DESCRIPTION:${escT(`${x.est ? '~' : ''}${clock(x.w, x.z)} ${label(x)}`)}`,
            `TRIGGER:-PT${alarm}M`,
            'END:VALARM'
          );
        out.push('END:VEVENT');
      });
      out.push('END:VCALENDAR');
      return out.map(fold).join('\r\n') + '\r\n';
    }

    // ---------- into the calendar
    const file = L => ({
      name: `trip-companion-${A.ymd(new Date(L[0].w))}.ics`,
      blob: new Blob([ics(L)], {type: 'text/calendar;charset=utf-8'})
    });
    const b64u = u8 => {
      let s = '';
      for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    // the address of the page that opens the file in Safari. Everything is after the «#»: it never leaves the phone
    async function link(L) {
      const z = await new Response(
        new Blob([ics(L)]).stream().pipeThrough(new CompressionStream('deflate-raw'))
      ).arrayBuffer();
      return `cal.html#${I18N.ui || 'en'}.${b64u(new Uint8Array(z))}`;
    }
    async function give(L, share) {
      const f = file(L);
      if (share) return (await TCFiles.share(f.blob, f.name)) !== false;
      const N = A.native && TCClock.plug('TCNative');
      if (N?.openFile) {
        try {
          await N.openFile({name: f.name, type: 'text/calendar', data: await TCFiles.b64(f.blob)});
          return true;
        } catch (e) {
          if (!/none/.test(e?.message || '')) throw e;
          if (
            !(await A.sure(
              tr(
                'Δεν βρέθηκε ημερολόγιο που ανοίγει το αρχείο. Στείλ’ το σε email ή αποθήκευσέ το και άνοιξέ το από εκεί.'
              ),
              tr('Κοινοποίηση')
            ))
          )
            return false;
          return (await TCFiles.share(f.blob, f.name)) !== false;
        }
      }
      TCFiles.save(f.blob, f.name);
      return true;
    }
    // it is written down only when the traveller says that they went in
    function keep(L) {
      const ev = {...rec()?.ev}; // (what is gone from the plan stays until «I deleted them»)
      L.forEach(x => (ev[x.uid] = {k: x.k, date: x.d.date, sig: x.sig, seq: x.seq, w: x.w, label: label(x)}));
      A.S.set('tc.cal.' + A.curId, {ts: TCClock.real(), ev});
    }

    // ---------- the screen
    const when = (t, z) => {
      const d = wall(t, z).slice(0, 10);
      return `${A.wd(d)} ${A.dm(d)}`;
    };
    const alarmName = n =>
      n === 0
        ? tr('Χωρίς')
        : n < 60
          ? `${n}′`
          : n === 1440
            ? tr('1 μέρα')
            : n === 60
              ? tr('1 ώρα')
              : `${n / 60} ${tr('ώρες')}`;
    function paint() {
      const el = A.$('#calbody');
      if (!el || !A.T) return;
      if (TCClock.on) {
        el.innerHTML = `<div class="pad"><p>${tr('Στην πρόβα δεν γράφεται τίποτα στο ημερολόγιό σου.')}</p></div>`;
        return;
      }
      const S = state(),
        c = cfg(),
        modes = MODES.filter(m => S.all.some(x => x.mode === m));
      const row = (x, o = '') =>
        `<li class="wide"><span class="lgr"><span class="lgt"><b>${x.est ? '~' : ''}${clock(x.w, x.z)}</b> <small>${when(x.w, x.z)}</small></span> <span class="lgs">${A.od(x.from || '…', x.to || '…')}<small>${[x.got ? tr('Άφιξη') : x.end ? `${tr('Άφιξη')} ${x.endEst || x.est ? '~' : ''}${clock(x.end, x.z2)}` : '', x.est ? `<span class="est">${tr('εκτίμηση')}</span>` : '', x.platform ? `${tr('Αποβάθρα')} ${A.esc(x.platform)}` : ''].filter(Boolean).join(' · ')}${o}</small></span></span></li>`;
      const diff = S.changed.length + S.added.length,
        part = S.ts && diff && diff < S.L.length;
      const pick = part ? [...S.changed, ...S.added] : S.L;
      const go = (L, id, text, cls) =>
        L.length
          ? P.ios
            ? `<a class="btn wide${cls}" data-cal="${id}" data-net target="_blank" rel="noopener">${text}</a>`
            : `<button class="btn wide${cls}" type="button" data-cal="${id}">${text}</button>`
          : '';
      const P = window.TCPlat || {};
      el.innerHTML = [
        wait
          ? `<div class="pad"><div class="note calask"><b>${tr('Μπήκαν στο ημερολόγιο;')}</b><p>${tr('Το ημερολόγιο δεν μας το λέει. Με το «Ναι» θα σε ειδοποιούμε αν αλλάξει κάποια ώρα.')}</p><div class="btns"><button class="btn pri" type="button" data-act="calyes">${tr('Ναι')}</button><button class="btn" type="button" data-act="calno">${tr('Όχι')}</button></div></div></div>`
          : '',
        missed
          ? `<div class="pad"><div class="note"><b>${tr('Δοκίμασε με το αρχείο')}</b><p>${P.ios ? tr('Πάτα «Στείλε το αρχείο» και διάλεξε το Mail. Άνοιξε το μήνυμα, πάτα το αρχείο και μετά «Προσθήκη όλων».') : tr('Πάτα «Στείλε το αρχείο» και στείλ’ το στο email σου. Άνοιξέ το από εκεί με το ημερολόγιο.')}</p></div></div>`
          : '',
        S.ts && (diff || S.gone.length)
          ? `<div class="pad"><div class="note bad"><b>${tr('Το ημερολόγιό σου είναι παλιό')}</b>${[
              ...S.changed.map(
                x =>
                  `<p>${A.esc(label(x))}: ${when(x.w, x.z)} ${x.est ? '~' : ''}${clock(x.w, x.z)}${x.old.w !== x.w ? ` <small>(${tr('ήταν')} ${when(x.old.w, x.z)} ${clock(x.old.w, x.z)})</small>` : ''}</p>`
              ),
              ...S.added.map(
                x => `<p>${tr('Καινούργιο')}: ${A.esc(label(x))}, ${when(x.w, x.z)} ${clock(x.w, x.z)}</p>`
              ),
              ...S.gone.map(o => `<p>${tr('Δεν υπάρχει πια, σβήσ’ το εσύ')}: ${A.esc(o.label)}, ${when(o.w)}</p>`)
            ].join(
              ''
            )}<p class="muted">${tr('Αν κάτι φανεί δύο φορές, σβήσε το παλιό. Για να τα βρεις όλα, γράψε «Trip Companion» στην αναζήτηση του ημερολογίου.')}</p>${S.gone.length ? `<button class="btn small" type="button" data-act="calgone">${tr('Τα έσβησα')}</button>` : ''}</div></div>`
          : S.ts
            ? `<div class="pad"><p class="muted">${tr('Το πρόγραμμα δεν άλλαξε από τότε που γέμισες το ημερολόγιο.')} (${A.dm(A.ymd(new Date(S.ts)))})</p></div>`
            : '',
        S.L.length ? '' : `<div class="pad"><p>${tr('Δεν υπάρχει μετακίνηση με ώρα από εδώ και πέρα.')}</p></div>`,
        `<div class="pad">${go(pick, part ? 'part' : 'all', part ? tr('Βάλε μόνο όσα άλλαξαν') + ` (${diff})` : tr('Βάλε τα στο ημερολόγιο') + ` (${S.L.length})`, ' pri')}${part ? go(S.L, 'all', tr('Βάλ’ τα όλα ξανά') + ` (${S.L.length})`, '') : ''}
        ${S.L.length ? `<p class="muted">${P.ios ? tr('Ανοίγει στο Safari. Εκεί πάτα «Προσθήκη όλων» και διάλεξε ημερολόγιο.') : A.native ? tr('Ανοίγει το ημερολόγιό σου: πάτα «Προσθήκη όλων» ή «Αποθήκευση».') : tr('Κατεβαίνει ένα αρχείο: άνοιξέ το με το ημερολόγιό σου.')}</p><button class="btn wide" type="button" data-cal="share">${tr('Στείλε το αρχείο')}</button>` : ''}</div>`,
        modes.length > 1
          ? `<div class="sec"><h3>${tr('Ποια να μπουν')}</h3><div class="opts" role="group">${modes.map(m => `<button type="button" data-calm="${m}" aria-pressed="${!c.off.includes(m)}">${{train: tr('Τρένα'), bus: tr('Λεωφορεία'), flight: tr('Πτήσεις'), ferry: tr('Πλοία')}[m]}</button>`).join('')}</div></div>`
          : '',
        `<div class="sec"><h3>${tr('Υπενθύμιση πριν από κάθε αναχώρηση')}</h3><div class="opts" role="group">${ALARMS.map(n => `<button type="button" data-calal="${n}" aria-pressed="${n === c.alarm}">${alarmName(n)}</button>`).join('')}</div><p class="muted">${A.native ? tr('Κάποια ημερολόγια βάζουν τη δική τους υπενθύμιση αντί γι’ αυτή. Οι ειδοποιήσεις της εφαρμογής δεν εξαρτώνται από το ημερολόγιο.') : tr('Κάποια ημερολόγια βάζουν τη δική τους υπενθύμιση αντί γι’ αυτή. Έλεγξε μία αφού μπουν.')}</p>${A.native ? `<a class="btn small" href="#alerts">${tr('Ειδοποιήσεις')}</a>` : ''}</div>`,
        `<div class="sec"><h3>${tr('Κωδικοί κράτησης')}</h3><div class="opts" role="group"><button type="button" data-calcode="" aria-pressed="${!codes}">${tr('Χωρίς κωδικούς')}</button><button type="button" data-calcode="1" aria-pressed="${codes}">${tr('Με κωδικούς')}</button></div><p class="muted">${tr('Το ημερολόγιο συγχρονίζεται συνήθως με τον λογαριασμό σου (Google, Apple) και ίσως το βλέπουν κι άλλοι.')}</p></div>`,
        S.L.length
          ? `<div class="sec"><h3>${tr('Τι θα μπει')}</h3><ul class="nxl call">${S.L.map(x => row(x)).join('')}</ul></div>`
          : '',
        S.none.length
          ? `<div class="sec"><h3>${tr('Δεν μπαίνουν: δεν έχουν ώρα')}</h3><ul class="nxl call">${S.none.map(x => `<li class="wide">${A.leg({t: '—', date: x.d.date, a: x.from || '…', b: x.to || '…', more: `<a class="btn small" href="#today" data-go="${x.di + 1}">${tr('Όλη η μέρα')} ${x.di + 1}</a>`})}</li>`).join('')}</ul></div>`
          : '',
        `<div class="pad"><p class="muted">${tr('Οι ώρες είναι στην τοπική ώρα κάθε σταθμού. Τα αστικά λεωφορεία μένουν έξω.')} ${tr('Αν το ημερολόγιο σε ρωτήσει πού να μπουν, διάλεξε ένα ξεχωριστό, π.χ. «Ταξίδι»: μετά τα σβήνεις όλα μαζί.')}</p></div>`
      ].join('');
      if (P.ios) {
        const id = part ? {part: pick, all: S.L} : {all: S.L};
        Object.entries(id).forEach(([k, L]) => {
          const a = el.querySelector(`a[data-cal="${k}"]`);
          if (a) link(L).then(h => (a.href = h));
        });
      }
    }
    // one line where the times are seen: only when the calendar was filled once and is old now
    function note() {
      if (!A.T || TCClock.on || !rec()) return '';
      const S = state(),
        n = S.changed.length + S.added.length + S.gone.length;
      return n
        ? `<a class="golink calold" href="#calendar"><b>${tr('Το ημερολόγιό σου είναι παλιό')}</b><span>${n === 1 ? tr('1 αλλαγή από τότε που το γέμισες.') : tr('{n} αλλαγές από τότε που το γέμισες.').replace('{n}', n)}</span></a>`
        : '';
    }
    function moves() {
      const v = A.$('#v-moves');
      if (!v || !A.T) return;
      let el = A.$('#calline');
      if (!el) {
        el = document.createElement('div');
        el.id = 'calline';
        el.className = 'pad';
        (A.$('#nexttrain') || v.firstElementChild).after(el);
      }
      el.innerHTML =
        note() ||
        (journeys().out.length
          ? `<a class="golink" href="#calendar"><b>${tr('Βάλε τα τρένα στο ημερολόγιο')}</b><span>${tr('Κάθε μετακίνηση με την ώρα της, στο ημερολόγιο του κινητού.')}</span></a>`
          : '');
    }
    window.TCCal = {state, note};
    return {
      init(api) {
        A = api;
      },
      views: {calendar: paint},
      all: moves,
      route(v) {
        if (v === 'moves' || v === 'trains') moves();
        if (v !== 'calendar') {
          wait = null;
          missed = false;
          codes = false;
        }
      },
      todayTop: () => {
        const n = note();
        return n ? `<div class="pad">${n}</div>` : '';
      },
      removed(id) {
        A.S.del('tc.cal.' + id);
      },
      click(t, ds) {
        if (ds.cal) {
          const S = state(),
            some = [...S.changed, ...S.added].sort((a, b) => a.w - b.w),
            L = ds.cal === 'part' ? some : S.L;
          if (!L.length) return true;
          const done = ok => {
            if (!ok) return;
            wait = L;
            paint();
            A.$('#main').scrollTop = 0;
          };
          if (t.tagName === 'A') {
            if (!t.getAttribute('href')) return true;
            setTimeout(() => done(true), 600); // (the link itself opens the page)
            return false;
          }
          give(L, ds.cal === 'share')
            .then(done)
            .catch(e => A.toast(e.message || String(e)));
          return true;
        }
        if (ds.act === 'calyes' || ds.act === 'calno') {
          if (ds.act === 'calyes' && wait) keep(wait);
          missed = ds.act === 'calno';
          wait = null;
          moves();
          A.renderToday();
          paint();
          return true;
        }
        if (ds.act === 'calgone') {
          const R = rec();
          state().gone.forEach(o => delete R.ev[o.uid]);
          A.S.set('tc.cal.' + A.curId, R);
          moves();
          A.renderToday();
          paint();
          return true;
        }
        const c = cfg();
        if (ds.calal != null) c.alarm = +ds.calal;
        else if (ds.calm) c.off = c.off.includes(ds.calm) ? c.off.filter(m => m !== ds.calm) : [...c.off, ds.calm];
        else if (ds.calcode != null) codes = !!ds.calcode;
        else return false;
        A.S.set('tc.calcfg', c);
        paint();
        return true;
      },
      _test: {ics, journeys, state, keep, fold, vtimezone, wall, link, calPaint: paint, setCodes: x => (codes = x)}
    };
  })()
);

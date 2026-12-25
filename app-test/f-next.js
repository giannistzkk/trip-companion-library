/* Trip Companion — «When and from where does my next train leave?» answered in one glance, offline:
   the next train (or, in a trip without trains, the next bus / flight / ferry) from the trip's own rows, in the local
   time of the country it leaves from, with the station, the countdown and the way to the station.
   Shown in full in #next, as a card at the top of «Μετακινήσεις» and as one line on Today. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    const MAIN = ['train', 'bus', 'flight', 'ferry'];
    const PLATFORM =
      /(?:πλατφόρμα|αποβάθρα|γραμμή|platform|track|gleis|bahnsteig|binario|voie|v[ií]a|and[eé]n|spoor|peron|nástupiště)\s*(?:n[oº.]?\s*)?([0-9]{1,2}[a-z]?)/i;
    let A,
      tick = 0;
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const nameOf = p => (!p ? '' : typeof p === 'string' ? p : p.name || '');
    const coords = p => (p && typeof p === 'object' && p.lat != null && p.lon != null ? `${p.lat},${p.lon}` : '');
    function when(d, di, r, ri) {
      const m = A.mins(r.t);
      if (m == null) return null;
      const T = window.TCTime;
      return T
        ? T.when(di, ri)
        : new Date(+d.date.slice(0, 4), +d.date.slice(5, 7) - 1, +d.date.slice(8, 10), Math.floor(m / 60), m % 60);
    }
    // all departures of the trip, in order; trains when the trip has any, otherwise the other main means
    function list() {
      const T = A.T;
      if (!T) return [];
      const all = [];
      T.days.forEach((d, di) =>
        d.rows.forEach((r, ri) => {
          const mode = r.mode || (r.move ? 'train' : '');
          if (!MAIN.includes(mode)) return;
          const w = when(d, di, r, ri);
          if (!w) return;
          const x = {w: +w, d, di, r, ri, mode};
          const e = ends(x);
          if (!e.from && !e.to) return; // a ticket to buy, not a departure
          all.push(x);
        })
      );
      const trains = all.filter(x => x.mode === 'train');
      return (trains.length ? trains : all).sort((a, b) => a.w - b.w);
    }
    // the next one, counting a train that left less than 2 minutes ago as still «now»
    window.TCNext = {
      ends: x => ends(x),
      list: () => list(),
      platform: r => PLATFORM.exec(plain(r.what) + ' ' + plain(r.how))?.[1] || ''
    };
    function next(now = TCClock.now()) {
      const L = list(),
        i = L.findIndex(x => x.w > now - 2 * 6e4);
      return {L, i, x: i >= 0 ? L[i] : null, trains: L.some(x => x.mode === 'train')};
    }
    // «A → B» in the text when the row has no from / to
    function ends(x) {
      let from = nameOf(x.r.from),
        to = nameOf(x.r.to);
      if (!from || !to) {
        const m = /([^,.;:()]+?)\s*(?:→|->|–>)\s*([^,.;:()]+)/.exec(plain(x.r.what));
        if (m) {
          from =
            from ||
            m[1]
              .replace(/^.*\b(?:τρένο|train|bus|λεωφορείο|πτήση|flight|πλοίο|ferry)\b/i, '')
              .replace(/^[^\p{L}]+/u, '')
              .trim();
          to = to || m[2].trim();
        }
      }
      return {from: from || '', to: to || ''};
    }
    const dur = ms => {
      const m = Math.max(0, Math.round(ms / 6e4));
      if (m < 1) return tr('φεύγει τώρα');
      const d = Math.floor(m / 1440),
        h = Math.floor((m % 1440) / 60),
        mi = m % 60;
      if (d >= 2) return `${tr('σε')} ${d} ${tr('μέρες')}`;
      if (d === 1) return `${tr('σε')} 1 ${tr('μέρα')} ${h}${tr('ω')}`;
      return h ? `${tr('σε')} ${h}${tr('ω')} ${String(mi).padStart(2, '0')}′` : `${tr('σε')} ${mi}′`;
    };
    const label = (mode, trains) =>
      trains
        ? tr('Επόμενο τρένο')
        : {bus: tr('Επόμενο λεωφορείο'), flight: tr('Επόμενη πτήση'), ferry: tr('Επόμενο πλοίο')}[mode] ||
          tr('Επόμενη μετακίνηση');
    const dayWord = x =>
      x.d.date === A.today()
        ? tr('Σήμερα')
        : x.d.date === A.addDays(A.today(), 1)
          ? tr('Αύριο')
          : `${A.wd(x.d.date)} ${A.dm(x.d.date)}`;
    function dirs(x, e) {
      const c = coords(x.r.from),
        q = c || (e.from ? e.from + (x.d.country ? ', ' + plain(x.d.country).split(/[→,]/)[0] : '') : '');
      return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}&travelmode=transit` : '';
    }
    // the full answer
    function card(big) {
      const {L, i, x, trains} = next();
      if (!L.length)
        return big
          ? `<div class="nxt empty"><p>${tr('Δεν υπάρχει τρένο ή άλλη μετακίνηση με ώρα στο πρόγραμμα του ταξιδιού.')}</p></div>`
          : '';
      if (!x)
        return big
          ? `<div class="nxt empty"><small>${label('', trains)}</small><p>${tr('Δεν έχεις άλλο τρένο σε αυτό το ταξίδι.')}</p></div>`
          : '';
      const e = ends(x),
        now = TCClock.now(),
        approx = /~|περίπου|approx|ca\./i.test(x.r.t);
      const pf = window.TCNext.platform(x.r),
        url = dirs(x, e);
      const soon = x.w - now < 3 * 3600e3;
      const ans = `${tr('Φεύγει')} <b>${dayWord(x).toLowerCase()} ${tr('στις')} ${A.esc(A.short(x.r.t))}</b>${e.from ? ` ${tr('από')} <b>${A.esc(e.from)}</b>` : ''}${e.to ? ` ${tr('για')} <b>${A.esc(e.to)}</b>` : ''}.`;
      const later = L.slice(i + 1, i + (big ? 4 : 1));
      return `<div class="nxt${soon ? ' soon' : ''}">
      <div class="nxh"><small>${label(x.mode, trains)}</small><b class="cd" data-ncd="${x.w}">${dur(x.w - now)}</b></div>
      <div class="nxm${A.short(x.r.t).length > 6 ? ' long' : ''}"><span class="t">${A.esc(A.short(x.r.t))}</span><div><span class="fr">${A.esc(e.from || plain(x.r.what).slice(0, 60))}</span>${e.to ? `<span class="to">→ ${A.esc(e.to)}</span>` : ''}<small>${dayWord(x)}${approx ? ' · ' + tr('ώρα κατά προσέγγιση') : ''}${pf ? ' · ' + tr('Αποβάθρα') + ' ' + A.esc(pf) : ''}</small>${window.TCTimes?.tag(x.d, x.ri) || ''}</div></div>
      ${big ? `<p class="ans">${ans}</p><div class="nxw">${A.rich(x.r.what)}${x.r.how ? `<p>${A.rich(x.r.how)}</p>` : ''}</div>` : ''}
      <div class="btns">${big ? (url ? `<a class="btn small pri" href="${url}" target="_blank" rel="noopener" data-net>${tr('Πώς πάω στον σταθμό')}</a>` : '') : `<a class="btn small pri" href="#next">${tr('Λεπτομέρειες')}</a>`}<a class="btn small" href="#onboard">${tr('Μέσα στο τρένο')}</a><a class="btn small" href="#planb">${tr('Το έχασα')}</a>${big ? `<a class="btn small" href="#today" data-go="${x.di + 1}">${tr('Όλη η μέρα')} ${x.di + 1}</a>` : ''}</div>
      ${
        big && later.length
          ? `<div class="sec"><h3>${tr('Μετά')}</h3><ul class="nxl">${later
              .map(y => {
                const f = ends(y);
                return `<li><span class="t">${A.esc(A.short(y.r.t))}</span><span>${A.esc(f.from && f.to ? f.from + ' → ' + f.to : plain(y.r.what).slice(0, 70))}</span><small>${dayWord(y)}</small></li>`;
              })
              .join('')}</ul></div>`
          : ''
      }
      ${big && !pf ? `<p class="muted pad0">${tr('Η αποβάθρα βγαίνει στους πίνακες του σταθμού συνήθως 10–20 λεπτά πριν. Ώρες στην τοπική ώρα της χώρας αναχώρησης.')}</p>` : ''}
    </div>`;
    }
    function paint() {
      A.$$('[data-ncd]').forEach(el => {
        el.textContent = dur(+el.dataset.ncd - TCClock.now());
      });
    }
    function moves() {
      const v = A.$('#v-moves');
      if (!v) return;
      let el = A.$('#nexttrain');
      if (!el) {
        el = document.createElement('div');
        el.id = 'nexttrain';
        v.prepend(el);
      }
      el.innerHTML = card(false);
    }
    return {
      init(api) {
        A = api;
        tick = setInterval(paint, 30e3);
      },
      views: {
        next() {
          const el = A.$('#nextbody');
          if (el) el.innerHTML = card(true);
        }
      },
      all() {
        moves();
      },
      tick: paint, // the clock of the rehearsal
      route(v) {
        if (v === 'moves' || v === 'trains') moves();
      },
      todayTop(d) {
        const {x, trains} = next();
        if (!x || (d.date !== A.today() && A.T.days.some(y => y.date === A.today()))) return '';
        const e = ends(x);
        return `<a class="nxline" href="#next"><small>${label(x.mode, trains)}</small><span class="t">${A.esc(A.short(x.r.t))}</span><span class="w">${A.esc(e.from && e.to ? e.from + ' → ' + e.to : plain(x.r.what).slice(0, 60))}${x.d.date !== A.today() ? ' · ' + dayWord(x) : ''}</span><b data-ncd="${x.w}">${dur(x.w - TCClock.now())}</b></a>`;
      },
      _test: {list, next, ends, card}
    };
  })()
);

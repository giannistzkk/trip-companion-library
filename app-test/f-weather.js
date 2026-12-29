/* Dromolo — weather per day from Open-Meteo (free, no key).
   Up to 16 days ahead: the forecast. Further away: what that date was like in the last 3 years (archive), marked as «usually».
   Kept on the phone (tc.wx.<trip id>) so it shows offline too. The place of a day = where you sleep, else where you end up. */
window.TCWeather =
  (window.TCX = window.TCX || []) &&
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      busy = null;
    const key = () => 'tc.wx.' + A.curId;
    // only numbers: what a service sends is written into the page
    const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const clean = w => {
      const r = {...w};
      for (const k of ['code', 'tmax', 'tmin', 'pp', 'mm', 'years', 'wet']) if (k in r) r[k] = num(r[k]);
      return r;
    };
    const data = () => {
      const D = A.S.get(key(), null) || {},
        L = Object.entries(D.days && typeof D.days === 'object' ? D.days : {});
      return {ts: num(D.ts) || 0, days: Object.fromEntries(L.filter(([, w]) => w && typeof w === 'object').map(([d, w]) => [d, clean(w)]))};
    };
    const WMO = c =>
      c == null
        ? ''
        : c === 0
          ? tr('Λιακάδα')
          : c <= 2
            ? tr('Λίγα σύννεφα')
            : c === 3
              ? tr('Συννεφιά')
              : c <= 48
                ? tr('Ομίχλη')
                : c <= 57
                  ? tr('Ψιχάλα')
                  : c <= 67
                    ? tr('Βροχή')
                    : c <= 77
                      ? tr('Χιόνι')
                      : c <= 82
                        ? tr('Μπόρες')
                        : c <= 86
                          ? tr('Χιονόπτωση')
                          : tr('Καταιγίδα');
    function placeOf(d) {
      const T = A.T,
        s = d.stay != null ? T.stays[d.stay] : null;
      if (s && s.lat != null) return {lat: s.lat, lon: s.lon, name: s.city || s.name};
      const rows = d.rows.filter(r => r.to?.lat != null || r.from?.lat != null);
      const last = rows[rows.length - 1];
      if (last) {
        const p = last.to?.lat != null ? last.to : last.from;
        return {lat: p.lat, lon: p.lon, name: (p.name || '').split(',')[0]};
      }
      return null;
    }
    const get = date => data().days[date] || null;
    async function refresh(force, quiet) {
      if (!A.T || !navigator.onLine) return false;
      const D = data();
      if (!force && TCClock.real() - D.ts < 3 * 3600e3) return false;
      if (busy) return busy;
      const have = Object.keys(D.days).length > 0;
      busy = TCNet.run(
        tr('Καιρός'),
        async () => {
          const today = A.today(),
            lim = A.addDays(today, 15);
          const need = A.T.days.map(d => ({d, p: placeOf(d)})).filter(x => x.p && x.d.date >= A.addDays(today, -1));
          const out = {...D.days};
          let ok = false;
          // places: one request for many (rounded to ~1 km so the same city is asked once)
          const uniq = list => {
            const m = new Map();
            list.forEach(x => {
              const k = x.p.lat.toFixed(2) + ',' + x.p.lon.toFixed(2);
              if (!m.has(k)) m.set(k, {k, lat: +x.p.lat.toFixed(2), lon: +x.p.lon.toFixed(2), items: []});
              m.get(k).items.push(x);
            });
            return [...m.values()];
          };
          const fc = uniq(need.filter(x => x.d.date <= lim)),
            cl = uniq(need.filter(x => x.d.date > lim));
          const chunk = (a, n) => a.reduce((r, x, i) => (i % n ? r[r.length - 1].push(x) : r.push([x]), r), []);
          for (const part of chunk(fc, 20)) {
            try {
              const u = `${window.TCCfg?.first('weather') || 'https://api.open-meteo.com/v1/forecast'}?latitude=${part.map(p => p.lat)}&longitude=${part.map(p => p.lon)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=auto&forecast_days=16`;
              let r = await (await TCNet.fetch(u)).json();
              if (!Array.isArray(r)) r = [r];
              part.forEach((p, i) => {
                const dd = r[i]?.daily;
                if (!dd) return;
                p.items.forEach(({d, p: pl}) => {
                  const j = dd.time.indexOf(d.date);
                  if (j < 0) return;
                  ok = true;
                  out[d.date] = {
                    kind: 'fc',
                    code: dd.weather_code[j],
                    tmax: dd.temperature_2m_max[j],
                    tmin: dd.temperature_2m_min[j],
                    pp: dd.precipitation_probability_max[j] ?? null,
                    mm: dd.precipitation_sum[j],
                    place: pl.name
                  };
                });
              });
            } catch (e) {}
          }
          // far dates: the same day in each of the last 3 years
          if (cl.length) {
            const dates = need
              .filter(x => x.d.date > lim)
              .map(x => x.d.date)
              .sort();
            const mmdd0 = dates[0].slice(4),
              span = A.dayDiff(dates[0], dates[dates.length - 1]);
            const acc = {}; // place key + mm-dd → [{tmax,tmin,mm}]
            if (span <= 120)
              for (const part of chunk(cl, 10))
                for (let k = 1; k <= 3; k++) {
                  const s = +dates[0].slice(0, 4) - k + mmdd0,
                    e = A.addDays(s, span);
                  try {
                    const u = `${window.TCCfg?.first('weatherArchive') || 'https://archive-api.open-meteo.com/v1/archive'}?latitude=${part.map(p => p.lat)}&longitude=${part.map(p => p.lon)}&start_date=${s}&end_date=${e}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code&timezone=auto`;
                    let r = await (await TCNet.fetch(u)).json();
                    if (!Array.isArray(r)) r = [r];
                    part.forEach((p, i) => {
                      const dd = r[i]?.daily;
                      if (!dd) return;
                      dd.time.forEach((t, j) => {
                        const kk = p.k + t.slice(4);
                        (acc[kk] = acc[kk] || []).push({
                          tmax: dd.temperature_2m_max[j],
                          tmin: dd.temperature_2m_min[j],
                          mm: dd.precipitation_sum[j],
                          code: dd.weather_code[j]
                        });
                      });
                    });
                  } catch (e2) {}
                }
            cl.forEach(p =>
              p.items.forEach(({d, p: pl}) => {
                const L = (acc[p.k + d.date.slice(4)] || []).filter(x => x.tmax != null);
                if (!L.length) return;
                ok = true;
                const avg = f => L.reduce((s, x) => s + x[f], 0) / L.length,
                  wet = L.filter(x => x.mm >= 1).length;
                out[d.date] = {
                  kind: 'clim',
                  tmax: avg('tmax'),
                  tmin: avg('tmin'),
                  pp: Math.round((wet / L.length) * 100),
                  years: L.length,
                  wet,
                  place: pl.name,
                  code: L.map(x => x.code).sort((a, b) => a - b)[Math.floor(L.length / 2)]
                };
              })
            );
          }
          if (ok) A.S.set(key(), {ts: TCClock.real(), days: out});
          busy = null;
          return ok;
        },
        {thin: !force, quiet: quiet || (!force && have), retry: () => refresh(true)}
      ).catch(() => {
        busy = null;
        return false;
      });
      return busy;
    }
    const deg = n => Math.round(n) + '°';
    function line(w, long) {
      if (!w) return '';
      const wet = w.pp != null && w.pp >= 60;
      if (w.kind === 'clim')
        return `<span class="wxd">${tr('Συνήθως')} ${deg(w.tmin)}–${deg(w.tmax)}</span><span class="wxp">${w.wet ? `${tr('έβρεξε')} ${w.wet}/${w.years} ${trn(w.years, tr('χρόνο'), tr('χρόνια'))}` : tr('ξηρή μέρα τα προηγούμενα χρόνια')}</span>`;
      return `<span class="wxd">${WMO(w.code)} ${deg(w.tmin)}–${deg(w.tmax)}</span><span class="wxp ${wet ? 'wet' : ''}">${w.pp != null ? `${tr('βροχή')} ${w.pp}%` : ''}${long && w.mm >= 0.5 ? ` · ${String(Math.round(w.mm * 10) / 10).replace('.', ',')} mm` : ''}</span>`;
    }
    function renderView() {
      const el = A.$('#wxbody');
      if (!el || !A.T) return;
      const D = data();
      // past days have no forecast: start from yesterday while the trip is on
      const from = A.T.days.findIndex(d => d.date >= A.addDays(A.today(), -1)),
        start = from > 0 ? from : 0;
      el.innerHTML = `<ul class="wxlist">${A.T.days
        .slice(start)
        .map((d, j) => {
          const i = start + j;
          const w = D.days[d.date];
          return `<li class="${d.date === A.today() ? 'now' : ''}"><button type="button" data-day="${i + 1}"><span class="dt"><b>${A.wd(d.date)} ${A.dm(d.date)}</b><small>${A.esc(w?.place || A.txt(d.title || d.route))}</small></span><span class="wx">${w ? line(w, true) : `<span class="wxd muted wxw">${busy ? tr('Φορτώνει…') : navigator.onLine === false ? tr('Χωρίς internet') : tr('Δεν το ξέρω')}</span>`}</span></button></li>`;
        })
        .join('')}</ul>
      <p class="muted pad">${tr('Πρόγνωση έως 16 μέρες μπροστά.')}${TCHelp.q(tr('Για πιο μακρινές μέρες: τι καιρό είχε η ίδια ημερομηνία τα 3 προηγούμενα χρόνια.'))} ${D.ts ? tr('Ενημέρωση') + ' ' + new Date(D.ts).toLocaleString(I18N.loc, {day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}) + '.' : ''} ${tr('Δεδομένα: Open-Meteo.').replace('Open-Meteo', '<a href="https://open-meteo.com/" target="_blank" rel="noopener" data-net>Open-Meteo</a>')}</p>
      <div class="btns pad"><button class="btn" type="button" data-act="wxrefresh" data-net>${tr('Ανανέωση')}</button></div>`;
    }
    const mod = {
      init(api) {
        A = api;
        addEventListener('online', () => refresh().then(ch => ch && A.renderToday()));
      },
      views: {
        wx() {
          refresh().then(ch => {
            if (ch || A.$('#wxbody .wxw')) renderView();
          });
          renderView();
        }
      },
      todayTop(d) {
        const w = get(d.date);
        if (!w) return '';
        return `<a class="wxline" href="#wx"><small>${tr('Καιρός')}${w.place ? ' · ' + A.esc(w.place) : ''}</small>${line(w)}</a>`;
      },
      all() {
        refresh().then(ch => {
          if (ch) {
            A.renderToday();
            A.hook('weather');
          }
        });
      },
      click(t, ds) {
        if (ds.act === 'wxrefresh') {
          t.disabled = true;
          refresh(true).then(ok => {
            A.toast(ok ? tr('Ενημερώθηκε') : tr('Δεν ενημερώθηκε'));
            renderView();
            A.renderToday();
          });
          return true;
        }
        return false;
      },
      removed(id) {
        A.S.del('tc.wx.' + id);
      },
      get,
      refresh,
      WMO,
      placeOf
    };
    window.TCX.push(mod);
    return mod;
  })();

/* Trip Companion — Today follows the moment, and one button for offline:
   · before the trip a countdown, the preparation list and how ready for offline the trip is; on a travel day the train
     first, with what helps if it is missed or late; in the evening tonight's place, tomorrow and the evening list.
   · «Get the trip ready for offline» (#prep): map, stops and sights, places near the stays, weather — one bar, the size
     in MB (tc.ready.<id>), with a reminder two days before.
   (Simple / Full mode is gone since v2.9: nothing is hidden, the Tools tab keeps everything in order.) */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      prep = null,
      ready = null;
    const plain = s =>
      A.txt(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    // ---------- how ready the trip is for offline
    // one number, kept in tc.ready.<id>; every place that shows it has data-ready and is updated when it changes
    const W = {map: 0.4, stops: 0.25, near: 0.2, weather: 0.15};
    const NAMES = () => ({
      map: tr('Χάρτης'),
      stops: tr('Στάσεις και αξιοθέατα'),
      near: tr('Μέρη γύρω από τα καταλύματα'),
      weather: tr('Καιρός')
    });
    const total = r => Math.floor(Object.keys(W).reduce((s, k) => s + W[k] * (r[k] || 0), 0) + 1e-6);
    const saved = () => (ready && ready.id === A.curId ? ready : A.S.get('tc.ready.' + A.curId, null));
    function show(r) {
      ready = {...r, id: A.curId, pc: total(r), ts: TCClock.real()};
      A.S.set('tc.ready.' + A.curId, ready);
      A.$$('[data-ready]').forEach(e => {
        const v = ready.pc + '%';
        if (e.textContent !== v) e.textContent = v;
      });
      prep?.tell?.();
      paint();
    }
    async function readiness() {
      const T = A.T,
        id = A.curId;
      if (!T || prep) return saved();
      let map = 0,
        mapMB = 0;
      try {
        const s = await TCMap.offlineStatus(T);
        map = s.have / Math.max(1, s.total);
        mapMB = s.bytesLeft / 1e6;
      } catch (e) {}
      if (A.curId !== id || prep) return saved();
      const trains = (window.TCOnboard?.trains() || []).filter(x => x.w > TCClock.now() - 864e5),
        S = A.S.get('tc.stops.' + id, {}),
        noS = trains.filter(x => !S[x.d.date + '|' + x.ri]).length;
      const withC = [...T.stays.entries()].filter(([, s]) => s.lat != null),
        N = A.S.get('tc.near.' + id, {}),
        noN = withC.filter(([i]) => !N[i]).length;
      const wx = A.S.get('tc.wx.' + id, {ts: 0});
      show({
        map: Math.floor(map * 100),
        stops: trains.length ? Math.floor((1 - noS / trains.length) * 100) : 100,
        near: withC.length ? Math.floor((1 - noN / withC.length) * 100) : 100,
        weather: wx.ts && TCClock.real() - wx.ts < 3 * 864e5 ? 100 : 0,
        mb: Math.round(mapMB) + Math.ceil(noS * 0.05) + Math.ceil(noN * 0.1)
      });
      return ready;
    }
    // the four parts, one after the other; goes on while other screens are open
    async function prepareAll() {
      if (prep || !A.T) return;
      await readiness();
      const T = A.T,
        id = A.curId,
        nm = NAMES();
      prep = {id, k: '', note: '', bytes: 0, fail: []};
      const part = (k, v, note) => {
        if (A.curId !== id) return; // another trip was opened: its number is not ours
        prep.note = note || '';
        show({...ready, [k]: Math.max(ready[k] || 0, Math.min(100, Math.floor(v * 100)))});
      };
      const steps = {
        weather: async () => {
          if (!(await window.TCWeather?.refresh(true, true))) throw new Error(tr('Η υπηρεσία δεν απαντά.'));
          part('weather', 1);
        },
        map: async () => {
          const r = await TCMap.download(T, (d, t, b) => {
            prep.bytes = b;
            part('map', d / Math.max(1, t), `${d}/${t}`);
          });
          prep.bytes = r.bytes;
          if (r.aborted) throw new Error(navigator.onLine ? tr('Σταμάτησε') : tr('Είσαι εκτός σύνδεσης.'));
          if (r.fail) throw new Error(`${r.fail} ${tr('από')} ${r.total} ${tr('δεν κατέβηκαν')}`);
        },
        stops: () => window.TCOnboard?.prepAll((v, n) => part('stops', v, n)),
        near: () => window.TCNear?.saveAll((v, n) => part('near', v, n))
      };
      try {
        await TCNet.run(
          tr('Έτοιμο χωρίς internet'),
          async p => {
            const tell = () =>
              p(
                ready.pc / 100,
                [nm[prep.k], prep.note, prep.bytes && prep.k === 'map' ? TCFiles.size(prep.bytes) : '']
                  .filter(Boolean)
                  .join(' · ')
              );
            prep.tell = tell; // the line under the header moves together with every other place
            try {
              for (const k of Object.keys(steps)) {
                if (A.curId !== id) break;
                prep.k = k;
                prep.note = '';
                paint();
                tell();
                try {
                  await steps[k]();
                } catch (e) {
                  window.TCLog?.log('prep', `${k}: ${e.message || e}`);
                  prep.fail.push([k, TCNet.why(e)]);
                }
              }
            } finally {
              prep.tell = null;
            }
            if (prep.fail.length) throw new Error(prep.fail.map(([k]) => nm[k]).join(', '));
          },
          {retry: prepareAll, href: '#prep'}
        );
      } catch (e) {}
      failed = A.curId === id ? prep.fail : [];
      prep = null;
      await readiness();
      paint();
      if (A.view === 'today') A.renderToday();
      if (!failed.length) A.toast(`${tr('Έτοιμο χωρίς internet')}: ${ready?.pc ?? 0}%`);
    }
    let failed = [];
    function paint() {
      const el = A.$('#prepbody');
      if (!el) return;
      const r = saved(),
        nm = NAMES(),
        on = prep && prep.id === A.curId,
        bad = on ? prep.fail : failed;
      // built once per state, then only the numbers change (the bars move instead of being drawn again)
      const st = [A.curId, !!r, on ? prep.k : '', bad.length, !on && r?.mb].join('|');
      if (el.dataset.st !== st) {
        el.dataset.st = st;
        el.innerHTML = `<div class="pad"><div class="readybig"><b data-ready></b><span>${tr('έτοιμο χωρίς internet')}</span></div>
      ${
        on
          ? `<p class="prepnow" role="status"><b>${tr('Κατεβαίνει τώρα')}: ${nm[prep.k] || ''}</b><span id="prepnote"></span></p><p class="muted">${tr('Συνεχίζει και όταν αλλάζεις οθόνη μέσα στην εφαρμογή.')}</p>`
          : `<div class="btns"><button class="btn pri" type="button" data-act="prepall" data-net>${bad.length ? tr('Δοκίμασε ξανά') : tr('Ετοίμασε τα όλα')}${r?.mb ? ` (~${r.mb} MB)` : ''}</button></div><p class="muted">${tr('Καλύτερα με Wi-Fi. Μπορείς να συνεχίσεις να χρησιμοποιείς την εφαρμογή.')}</p>`
      }</div>
      <ul class="cats">${Object.keys(W)
        .map(k => {
          const f = bad.find(x => x[0] === k);
          return `<li data-part="${k}"><div class="top"><b>${nm[k]}</b><span></span></div><div class="bar"><i></i></div>${f ? `<small class="err">${tr('Δεν ολοκληρώθηκε')}: ${A.esc(f[1])}</small>` : ''}</li>`;
        })
        .join('')}</ul>`;
      }
      el.querySelector('[data-ready]').textContent = r ? r.pc + '%' : '—';
      el.querySelectorAll('[data-part]').forEach(li => {
        const v = r?.[li.dataset.part] || 0;
        li.querySelector('.top span').textContent = v + '%';
        li.querySelector('.bar i').style.width = v + '%';
      });
      const n = el.querySelector('#prepnote');
      if (n) n.textContent = [prep.note, prep.bytes ? TCFiles.size(prep.bytes) : ''].filter(Boolean).join(' · ');
    }
    // a reminder two days before the trip (notification at 19:00, when notifications are on)
    function remind() {
      const LN = window.TCClock.plug('LocalNotifications'),
        c = A.S.get('tc.notif', {});
      if (!LN || !c.on || !A.T) return;
      const d = new Date(A.T.days[0].date + 'T19:00:00');
      d.setDate(d.getDate() - 2);
      if (d < TCClock.date()) return;
      LN.schedule({
        notifications: [
          {
            id: 8700,
            title: tr('Σε 2 μέρες φεύγεις'),
            body: tr('Ετοίμασε το ταξίδι για χωρίς internet όσο έχεις Wi-Fi.'),
            channelId: 'trip',
            smallIcon: 'ic_stat_trip',
            schedule: {at: d}
          }
        ]
      }).catch(() => {});
    }
    // ---------- Today, by moment
    function focus(d, di) {
      const today = A.today(),
        T = A.T,
        h = TCClock.date().getHours(),
        r = A.S.get('tc.ready.' + A.curId, null);
      const readyLine =
        r && r.pc < 100
          ? `<a class="readyline" href="#prep"><span>${tr('Έτοιμο χωρίς internet')}</span><b data-ready>${r.pc}%</b><i>${tr('Ετοίμασέ το')} ›</i></a>`
          : '';
      if (today < T.days[0].date) {
        const n = A.dayDiff(today, T.days[0].date),
          L = T.lists.find(l => !l.daily),
          items = L ? L.groups.flatMap(g => g.items) : [];
        const chk = A.S.get('tc.chk.' + A.curId, {}),
          done = L
            ? L.groups.reduce(
                (s, g, gi) =>
                  s +
                  g.items.filter(it => {
                    const k = L.name + '|' + gi + '|' + it.t;
                    return k in chk ? chk[k] : it.done;
                  }).length,
                0
              )
            : 0;
        return `<div class="focus pre"><small>${tr('Φεύγεις σε')}</small><b class="fbig">${n} ${n === 1 ? tr('μέρα') : tr('μέρες')}</b>
        ${L ? `<a class="fline" href="#lists"><span>${A.esc(L.name)}</span><b>${done}/${items.length}</b><i class="fbar"><em style="width:${items.length ? (done / items.length) * 100 : 0}%"></em></i></a>` : ''}
        ${readyLine || (r ? '' : `<a class="readyline" href="#prep"><span>${tr('Έτοιμο χωρίς internet')}</span><b>?</b><i>${tr('Έλεγξε')} ›</i></a>`)}
        ${n <= 2 && (!r || r.pc < 90) ? `<p class="note urgent">${tr('Σε 2 μέρες φεύγεις: ετοίμασε το ταξίδι για χωρίς internet όσο έχεις Wi-Fi.')}</p>` : ''}
        ${TCClock.on ? '' : `<a class="golink rehgo" href="#rehearse"><b>${tr('Κάνε πρόβα αυτή τη μέρα')}</b><span>${tr('Δες πώς θα δουλεύει η εφαρμογή στο ταξίδι, σαν να είναι σήμερα.')}</span></a>`}</div>`;
      }
      if (d.date !== today) return '';
      const N = window.TCX.find(x => x._test?.ends)?._test,
        nx = N?.next(),
        x = nx?.x;
      if (x && x.d.date === today && h < 21) {
        const e = N.ends(x),
          left = Math.round((x.w - TCClock.now()) / 6e4);
        return `<div class="focus train"><small>${tr('Το τρένο σου')}</small><div class="ftr"><span class="t">${A.esc(A.short(x.r.t))}</span><div><b>${A.esc(e.from || '')}</b>${e.to ? `<span>→ ${A.esc(e.to)}</span>` : ''}<em data-ncd="${x.w}">${left < 60 ? `${tr('σε')} ${Math.max(0, left)}′` : `${tr('σε')} ${Math.floor(left / 60)}${tr('ω')} ${String(left % 60).padStart(2, '0')}′`}</em></div></div>
        <div class="btns"><a class="btn small pri" href="#next">${tr('Πώς πάω')}</a><a class="btn small" href="#onboard">${tr('Μέσα στο τρένο')}</a><a class="btn small" href="#planb">${tr('Το έχασα')}</a></div></div>`;
      }
      if (h >= 19) {
        const t = T.days[di + 1],
          st = d.stay != null ? T.stays[d.stay] : null;
        if (!t && !st) return '';
        const mv = t?.rows.find(r => r.move || r.mode === 'train'),
          wx = t && window.TCWeather?.get(t.date),
          daily = T.lists.find(l => l.daily);
        return `<div class="focus eve">${st ? `<small>${tr('Απόψε')}</small><b class="fname">${A.esc(st.name)}</b>${st.addr ? `<a class="fline" href="${A.maps([st.name, st.addr].join(', '))}" target="_blank" rel="noopener"><span>${A.esc(st.addr)}</span><i>${tr('Χάρτης')} ›</i></a>` : ''}` : ''}
        ${t ? `<small>${tr('Αύριο')}</small><b class="fname">${A.esc(plain(t.title || t.route))}</b><p class="fmeta">${[t.wake ? `${tr('Ξύπνημα')} ${A.esc(A.short(t.wake))}` : '', mv ? `${A.esc(A.short(mv.t))} ${A.esc(plain(mv.what).slice(0, 50))}` : '', wx ? `${Math.round(wx.tmin)}–${Math.round(wx.tmax)}°${wx.pp >= 40 ? ` · ${tr('βροχή')} ${wx.pp}%` : ''}` : ''].filter(Boolean).join(' · ')}</p>` : ''}<div class="btns">${t ? `<button class="btn small" type="button" data-d="${di + 2}">${tr('Δες το αύριο')}</button>` : ''}${daily ? `<a class="btn small" href="#lists">${A.esc(daily.name)}</a>` : ''}</div></div>`;
      }
      return '';
    }
    function place() {
      const root = A.$('#today');
      if (!root || !A.T) return;
      const d = A.T.days[A.sel - 1];
      if (!d) return;
      root.querySelector('.focus')?.remove();
      const h = focus(d, A.sel - 1);
      if (!h) return;
      const anchor = root.querySelector('#nownext, .nownext') || root.querySelector(':scope > .sec');
      (anchor || root.lastElementChild).insertAdjacentHTML('beforebegin', h);
      // what the block already says is not said twice
      if (/focus (train|eve)/.test(h)) root.querySelector('.nxline')?.remove();
      if (/focus train/.test(h)) root.querySelector('#nownext .nn.move')?.remove();
      if (!root.querySelector('#nownext .nn')) root.querySelector('#nownext')?.remove();
    }
    return {
      saved() {
        if (ready && ready.id !== A.curId) ready = null;
      },
      init(api) {
        A = api;
        setTimeout(() => {
          if (!A.T) return;
          readiness().then(() => {
            if (A.view === 'today') place();
          });
          remind();
        }, 3000);
      },
      views: {
        prep() {
          paint();
          readiness().then(paint);
        }
      },
      todayAfter() {
        place();
      },
      click(t, ds) {
        if (ds.act === 'prepall') {
          prepareAll();
          return true;
        }
        return false;
      },
      _test: {readiness, focus, prepareAll, show}
    };
  })()
);

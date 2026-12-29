/* Dromolo — waiting for the network, and typing:
   · TCNet.run(label, fn, {retry, quiet, thin}): while fn works, a line under the header says what is loading (with a percentage when
     fn calls p(part 0..1, note)); after 8″ it says that it is slow; when it fails it says so, with «Try again».
     quiet: a refresh in the background, whose failure needs nobody (the saved data stay on screen).
     thin: it started by itself, so it is only a line without words that takes no room.
   · TCNet.fetch: fetch that gives up after 20″ instead of waiting forever.
   · the keyboard: the field being typed in stays visible right above it, together with its button; the tab bar steps aside;
     when the keyboard closes the screen returns to where it was. (MainActivity makes the page as tall as the free space.) */
(() => {
  const tr = window.I18N ? I18N.t : s => s;
  const SHOW = 250,
    SLOW = 8000;
  const T = new Map(); // running tasks and failures, by label
  let n = 0;
  const el = () => document.getElementById('netbar');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  function draw() {
    const b = el();
    if (!b) return;
    const L = [...T.values()]
      .filter(t => (!t.href || location.hash !== t.href) && (t.err || t.on))
      .sort((a, z) => z.id - a.id);
    const t = L.find(x => !x.err && !x.thin) || L.find(x => !x.err) || L[0];
    b.hidden = !t;
    if (!t) {
      b.innerHTML = '';
      b.dataset.k = '';
      return;
    }
    const k = t.id + (t.err ? 'e' : 'r');
    if (b.dataset.k !== k) {
      b.dataset.k = k;
      b.className = t.err ? 'err' : '';
      b.innerHTML = t.err
        ? `<span><b></b><small></small></span>${t.retry ? `<button type="button" data-net-act="retry">${tr('Δοκίμασε ξανά')}</button>` : ''}<button type="button" class="nx" data-net-act="close" aria-label="${tr('Κλείσιμο')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`
        : `<span><b></b><small></small></span><em></em><i></i>`;
      b._t = t;
    }
    const more = L.length > 1 && !t.err ? ` (+${L.length - 1})` : '';
    b.querySelector('b').textContent = (t.err ? tr('Δεν φορτώθηκε') + ': ' : '') + t.label + (t.err ? '' : more);
    b.querySelector('small').textContent = t.err
      ? t.err
      : [t.note, t.slow ? tr('Αργεί περισσότερο από το συνηθισμένο…') : ''].filter(Boolean).join(' · ') ||
        tr('Φορτώνει…');
    if (t.err) return;
    // only refreshes in the background: a thin line and nothing on the screen moves (a button must not slip from under the finger)
    b.classList.toggle('thin', !L.some(x => !x.thin));
    b.classList.toggle('go', t.pc == null);
    b.querySelector('em').textContent = t.pc == null ? '' : Math.round(t.pc * 100) + '%';
    b.querySelector('i').style.width = t.pc == null ? '' : t.pc * 100 + '%';
  }
  // what went wrong, in words and in the language of the traveller. Only a text of ours is shown as it is: what the phone,
  // the browser or a service says goes to the log
  const why = e => {
    if (I18N.ours(e?.message)) return e.message;
    window.TCLog?.log('why', `${e?.name || ''} ${e?.message || e}`);
    return navigator.onLine === false
      ? tr('Είσαι εκτός σύνδεσης.')
      : e?.name === 'AbortError' || e?.name === 'TimeoutError'
        ? tr('Η υπηρεσία άργησε πολύ να απαντήσει.')
        : /failed to fetch|network ?error|load failed|terminated/i.test(e?.message || '')
          ? tr('Η υπηρεσία δεν απαντά.')
          : /^HTTP (429|5\d\d)$/.test(e?.message || '')
            ? tr('Η υπηρεσία έχει φόρτο ή πρόβλημα. Δοκίμασε ξανά σε λίγα λεπτά.')
            : /^HTTP \d+$/.test(e?.message || '')
              ? tr('Η υπηρεσία δεν μπόρεσε να απαντήσει σε αυτό.')
              : /^(Syntax|Type|Reference|Range)Error$/.test(e?.name || '')
                ? tr('Η απάντηση κόπηκε στη μέση ή δεν διαβάζεται. Δοκίμασε ξανά.')
                : tr('Κάτι δεν πήγε καλά. Δοκίμασε ξανά.');
  };
  async function run(label, fn, {retry = null, quiet = false, thin = false, href = ''} = {}) {
    const t = {id: ++n, label, on: false, pc: null, note: '', retry, href, thin};
    T.set(label, t);
    const a = setTimeout(() => {
        t.on = true;
        draw();
      }, SHOW),
      slow = () => {
        clearTimeout(b);
        b = setTimeout(() => {
          t.slow = true;
          draw();
        }, SLOW);
      };
    let b;
    slow();
    const p = (pc, note) => {
      // it is slow when nothing has moved for a while
      if (pc !== t.pc || (note != null && note !== t.note)) {
        t.slow = false;
        slow();
      }
      t.pc = pc;
      if (note != null) t.note = note;
      if (t.on) draw();
    };
    const end = () => {
      clearTimeout(a);
      clearTimeout(b);
      if (T.get(label) === t) T.delete(label);
    };
    try {
      const r = await fn(p);
      end();
      draw();
      return r;
    } catch (e) {
      end();
      if (!quiet) T.set(label, {...t, err: why(e), at: TCClock.real(), off: navigator.onLine === false || /failed to fetch|network ?error|load failed|terminated/i.test(e?.message || '')});
      window.TCLog?.log('net', `${label}: ${e?.message || e}`);
      draw();
      throw e;
    }
  }
  // Wikipedia asks who is calling and where to write. In the Android app every request says it (MainActivity); a browser needs this header
  const who = u => window.TCPlat?.web && /^https:\/\/[a-z-]+\.wiki(pedia|media)\.org\/(w\/api\.php|api\/)/.test(u) && {'Api-User-Agent': `Dromolo/${window.TC_VERSION || 1} (${window.TCLinks.web}; ${window.TCLinks.mail})`};
  function nfetch(u, o = {}, ms = 20000) {
    const c = new AbortController(),
      to = setTimeout(() => c.abort(), ms);
    o.signal?.addEventListener?.('abort', () => c.abort());
    // the time counts for the whole answer: one that starts and never ends is no answer
    return (async () => {
      try {
        const r = await fetch(u, {...o, ...(who(u) ? {headers: {...o.headers, ...who(u)}} : {}), signal: c.signal});
        if (typeof Response === 'undefined' || !(r instanceof Response) || !r.body || r.status < 200) return r;
        return new Response(await r.arrayBuffer(), {status: r.status, statusText: r.statusText, headers: r.headers});
      } finally {
        clearTimeout(to);
      }
    })();
  }
  document.addEventListener('click', e => {
    const b = el();
    if (!b || !b.contains(e.target)) return;
    e.stopPropagation();
    const t = b._t,
      act = e.target.closest('[data-net-act]')?.dataset.netAct;
    if (!t) return;
    if (t.err) {
      T.delete(t.label);
      draw();
      if (act === 'retry') Promise.resolve(t.retry()).catch(() => {});
    } else if (t.href) location.hash = t.href;
  });
  addEventListener('hashchange', draw);
  // what the internet stopped is tried again by itself when it is back
  addEventListener('online', () =>
    setTimeout(() => {
      [...T.values()].forEach(t => {
        if (!t.err || !t.off || !t.retry || TCClock.real() - t.at > 6e5) return;
        T.delete(t.label);
        Promise.resolve(t.retry()).catch(() => {});
      });
      draw();
    }, 1500)
  );
  // true = Wi-Fi, false = mobile data or data saving, null = the phone does not say (every iPhone)
  const wifi = () => {
    const c = navigator.connection;
    if (!c) return null;
    if (c.saveData) return false;
    return !c.type || ['unknown', 'other'].includes(c.type) ? null : ['wifi', 'ethernet'].includes(c.type);
  };
  // what is coming, in its place, from the first moment: a title and the empty rows of what will stand there
  const wait = (title, rows = 4) =>
    `<div class="skel" role="status"><b>${title}</b>${'<i><u></u><s></s></i>'.repeat(rows)}</div>`;
  window.TCNet = {wait, run, fetch: nfetch, why, wifi, _test: {T, draw}};

  // ---------- the keyboard
  const typing = x =>
    x &&
    (x.tagName === 'TEXTAREA' ||
      (x.tagName === 'INPUT' && !/^(checkbox|radio|file|button|submit|range|color|date|time)$/.test(x.type)));
  let full = innerHeight,
    wide = innerWidth,
    before = null;
  const height = () => window.visualViewport?.height || innerHeight;
  const scroller = x => {
    for (let p = x.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p).overflowY;
      if ((s === 'auto' || s === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
    }
    return document.getElementById('main');
  };
  // the field and, when both fit, the button that sends or saves it
  function reveal() {
    const x = document.activeElement;
    if (!typing(x) || !document.body.classList.contains('kb')) return;
    const box = scroller(x),
      f = x.getBoundingClientRect(),
      v = box.getBoundingClientRect(),
      bottom = Math.min(v.bottom, height()) - 10,
      top = v.top + 10;
    const btn = x
      .closest('form, .step, .dform, .askf, .aikey, .psheet, .sec, .pad, .view')
      ?.querySelector('[type=submit], .btn.pri:not([hidden])');
    let low = f.bottom;
    const r = btn?.getBoundingClientRect();
    if (r && r.height && r.bottom > f.bottom && r.bottom - f.top < bottom - top) low = r.bottom;
    if (low > bottom) box.scrollTop += low - bottom;
    else if (f.top < top) box.scrollTop -= top - f.top;
  }
  function check() {
    if (innerWidth !== wide) {
      wide = innerWidth;
      full = innerHeight;
    }
    full = Math.max(full, innerHeight);
    const open = full - height() > 120 && typing(document.activeElement),
      B = document.body.classList,
      m = document.getElementById('main');
    if (open && !B.contains('kb')) {
      before = {top: m?.scrollTop, at: location.hash};
      B.add('kb');
    } else if (!open && B.contains('kb') && full - height() <= 120) {
      B.remove('kb');
      if (before && before.at === location.hash && m) {
        const y = before.top;
        requestAnimationFrame(() => (m.scrollTop = y));
      }
      before = null;
    }
    if (open) requestAnimationFrame(reveal);
  }
  addEventListener('resize', check);
  window.visualViewport?.addEventListener('resize', check);
  document.addEventListener('focusin', () => {
    check();
    setTimeout(check, 350);
  });
  document.addEventListener('focusout', () => setTimeout(check, 200));
  document.addEventListener('input', e => typing(e.target) && requestAnimationFrame(reveal));
})();

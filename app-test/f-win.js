/* Dromolo — every window of the app (window.TCWin): questions, sheets, «type this», lists to choose from, small messages.
   One family, drawn like railway paper. Three kinds that look different at once:
   · ask     a ticket that comes out of the machine from below: choose, askText, lists, dates, hours, PIN
   · info    a departure board: a black strip on top that flips once, then the words: explanations, sheets with content, new version
   · danger  a red line across the top and a red button: something will be deleted
   Rules: one window on the screen at a time (a new one hides the one under it, which comes back afterwards), one main button, buttons of
   at least 44px that wrap instead of being cut, the phone's Back and Escape close it, a finger pulls it down. Nothing waits for a
   movement: the answer is given at the tap. The movements are in f-motion.js. */
// One tap is one action. A nervous finger taps two or three times: what comes at the same place within TAP ms does nothing, whatever is
// there by then (the button again, the next row that moved up after a deletion, what was under a window that closed). Only the buttons
// that go one step (‹ ›, + −) take every tap.
(() => {
  const TAP = 400,
    STEP = /^[‹›+−–-]$/;
  let last = null;
  addEventListener(
    'click',
    e => {
      const t = e.target;
      if (!(e.isTrusted || window.TC_TAPTEST) || !e.detail || !t.closest || t.matches('input,select,textarea')) return; // (detail 0: a key, or the app itself)
      const b = t.closest('button,a,label,summary,[role="button"]'),
        near = last && e.timeStamp - last.t < TAP && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24;
      last = {t: e.timeStamp, x: e.clientX, y: e.clientY};
      if (!near || !b || STEP.test(b.textContent.trim()) || b.matches('[data-mstep],[data-mapstep],[data-legstep],[data-jd],[data-qr]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true
  );
})();
window.TCWin = (() => {
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  const M = () => window.TCMotion;
  // line drawings for the strip
  const PIC = {
    ask: 'M3 6h18v4a2 2 0 000 4v4H3v-4a2 2 0 000-4zM14 6v2M14 11v2M14 16v2',
    info: 'M3 5h18v12H3zM3 11h18M8 17v3M16 17v3',
    danger: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
    warn: 'M12 4l9 16H3zM12 10v4M12 17v.5',
    ok: 'M4 12.5l5 5L20 6.5',
    pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
    list: 'M4 6h16M4 12h16M4 18h16',
    day: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2',
    lock: 'M5 11h14v9H5zM8 11V8a4 4 0 018 0v3M12 15v2',
    bell: 'M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4',
    pin: 'M12 21s6-6 6-11a6 6 0 10-12 0c0 5 6 11 6 11zM12 8a2 2 0 100 4 2 2 0 000-4z',
    down: 'M12 3v12M7 10l5 5 5-5M4 20h16',
    map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
    ai: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
    photo: 'M4 7h4l2-2h4l2 2h4v12H4zM12 10a3 3 0 100 6 3 3 0 000-6z',
    people: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 19c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 000-6M17 14c2 0 4 2 4 5',
    play: 'M7 4l13 8-13 8z'
  };
  const svg = (p, c = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${c ? ` class="${c}"` : ''}><path pathLength="1" d="${PIC[p] || p}"/></svg>`;
  const L = []; // open windows, the last one is on the screen
  const top = () => L[L.length - 1];
  let old = null; // the one that is leaving
  function clean() {
    old?.remove();
    old = null;
  }
  const lock = () => document.body.classList.toggle('noscroll', !!L.length || !!document.querySelector('.cam, .viewer'));

  // kind, title, icon (a name of PIC or a path), cls (more classes), html (everything under the strip), tag of the box
  // → {el, box, close(value), done: Promise of the value ('' = closed without an answer)}
  function open({kind = 'info', title = '', icon = '', cls = '', html = '', tag = 'div', strip = title, drag = true} = {}) {
    clean();
    const under = top();
    const from = document.activeElement;
    const el = document.createElement('div');
    el.className = `psheet wnd ${kind}${cls ? ' ' + cls : ''}`;
    el.innerHTML = `<div class="pback" data-c="" data-pclose></div><${tag} class="pbox" role="${kind === 'danger' ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><div class="wred" aria-hidden="true"></div><div class="phead"><i class="wic" aria-hidden="true">${svg(icon || kind)}</i><b>${esc(strip)}</b><button type="button" class="px" data-c="" data-pclose aria-label="${tr('Κλείσιμο')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="wbody">${html}</div></${tag}>`;
    const w = {el, box: el.querySelector('.pbox'), kind, at: performance.now(), hash: location.hash, from};
    w.done = new Promise(res => (w.res = res));
    w.close = (v = '') => {
      const i = L.indexOf(w);
      if (i < 0) return;
      const shown = top() === w;
      L.splice(i, 1);
      w.res(v ?? '');
      w.onclose?.(v ?? '');
      el.classList.add('off');
      el.classList.remove('on');
      if (!shown) el.remove();
      else {
        clean();
        old = el;
        const last = () => (old === el ? clean() : el.remove());
        M() ? M().winOut(w, last) : last();
      }
      const n = top();
      if (n) n.el.classList.remove('aside');
      lock();
      if (shown && from?.isConnected && from !== document.body) from.focus?.({preventScroll: true});
    };
    el.addEventListener('click', e => {
      const c = e.target.closest('[data-c]');
      if (!c || !el.contains(c)) return;
      e.stopPropagation();
      w.close(c.dataset.c || '');
    });
    under?.el.classList.add('aside');
    L.push(w);
    document.body.appendChild(el);
    lock();
    el.classList.add('on');
    w.box.focus({preventScroll: true});
    M()?.winIn(w);
    if (drag) M()?.winDrag(w);
    return w;
  }

  const act = opts =>
    `<div class="wact">${opts.map(([v, l], i) => `<button type="button" class="btn wide${i ? '' : ' pri'}" data-c="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  // a small question; answers with the value of the button, or null
  const choose = (title, text, opts, small = '', {kind = 'ask', icon = ''} = {}) =>
    open({
      kind,
      icon,
      title,
      cls: 'choose',
      html: `<div class="wtxt pad"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}</div>${act(opts)}`,
      strip: small || {ask: tr('Ερώτηση'), info: tr('Πληροφορία'), danger: tr('Πρόσεξε')}[kind]
    }).done.then(v => v || null);
  // something to read or a few buttons, that scrolls; answers {el, close}
  const sheet = (title, html, {icon = ''} = {}) => open({kind: 'info', icon, title, cls: 'choose', html: `<div class="sheetb">${html}</div>`});
  // «are you sure?»: red when something is lost
  // (a short question is its own title; of a longer one the first sentence)
  const sure = async (text, yes, {kind = 'danger', icon = ''} = {}) => {
    const [, q, more = ''] = /^(.{3,70}?[;?.!])(?:\s+(\S[^]*))?$/.exec(text) || [];
    return (await choose(
      q || (kind === 'danger' ? tr('Σίγουρα;') : text),
      q ? more : kind === 'danger' ? text : '',
      [
        ['yes', yes || tr('Διαγραφή')],
        ['', tr('Άκυρο')]
      ],
      '',
      {kind, icon: icon || (kind === 'danger' && yes ? 'warn' : '')}
    )) === 'yes';
  };
  // one line to type; '' = nothing
  function askText(title, type = 'text', {text = '', label = '', attr = '', yes = tr('Συνέχεια'), cls = '', icon = ''} = {}) {
    const w = open({
      kind: 'ask',
      tag: 'form',
      icon: icon || (type === 'password' ? 'lock' : 'pen'),
      title,
      cls: 'choose' + (cls ? ' ' + cls : ''),
      html: `<div class="wtxt pad">${text ? `<p>${esc(text)}</p>` : ''}<label class="fl"><span>${esc(label || title)}</span><input type="${type}" autocomplete="off" ${attr}></label></div><div class="wact"><button class="btn pri wide">${esc(yes)}</button><button type="button" class="btn wide" data-c="">${tr('Άκυρο')}</button></div>`
    });
    const inp = w.el.querySelector('input');
    w.box.onsubmit = e => {
      e.preventDefault();
      e.stopPropagation();
      w.close(inp.value);
    };
    inp.focus({preventScroll: true});
    return w.done;
  }

  // ---------- small messages: they slide in from the right and leave to the right
  let toastT;
  function hush() {
    clearTimeout(toastT);
    const el = document.querySelector('.toast');
    if (!el || el.hidden || el._bye) return;
    const gone = () => {
      if (el._bye) el.hidden = true;
      el._bye = null;
    };
    el._bye = true;
    M() ? M().slideOut(el, gone) : gone();
  }
  // act: {label, run} = a button; kind: 'ok' (done: green tick) · 'bad' · ''
  function toast(m, act, kind = '') {
    if (!m) return;
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el._bye = null;
    el.className = 'toast' + (kind ? ' ' + kind : '') + (top() ? ' up' : '');
    el.innerHTML = `${kind ? svg(kind === 'ok' ? 'ok' : 'warn', 'tk') : ''}<span></span>`;
    el.querySelector('span').textContent = m;
    const ms = act ? 7000 : Math.min(5200, 2400 + String(m).length * 22);
    if (act) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = act.label;
      b.onclick = () => {
        hush();
        act.run();
      };
      el.append(b, Object.assign(document.createElement('i'), {className: 'left'}));
      M()?.drain(el.querySelector('.left'), ms);
    }
    el.hidden = false;
    M()?.slideIn(el);
    if (kind === 'ok') M()?.tick(el.querySelector('.tk'));
    clearTimeout(toastT);
    toastT = setTimeout(hush, ms);
  }

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && top()) {
      e.preventDefault();
      top().close('');
    }
  });
  // another screen: a question about the old one makes no sense any more (one that has just opened belongs to the new screen)
  addEventListener('hashchange', () => {
    for (const w of [...L]) {
      // (a slow phone tells late about a change made before the window opened: the screen is still the one of the window)
      if (w.hash === location.hash || w.stay) continue;
      if (performance.now() - w.at > 400) w.close('');
      else w.hash = location.hash;
    }
  });
  return {
    open,
    choose,
    sheet,
    sure,
    askText,
    toast,
    hush,
    svg,
    top,
    // the phone's Back: closes the one on the screen
    back() {
      if (!top()) return false;
      top().close('');
      return true;
    },
    // may something that nobody asked for open now?
    busy: () =>
      !!top() ||
      !!document.querySelector('.cam, .viewer, .tour, .phbig, .bigstamp, .waitcover, .fabink, #boot') ||
      document.body.classList.contains('kb')
  };
})();

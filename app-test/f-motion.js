/* Trip Companion — small movements that say what happened (window.TCMotion): a row that is added opens, a row that is removed
   closes, a tool opens out of the row that was tapped. The windows of f-win.js move here too: a question comes out like a ticket, the
   strip of a notice flips like a departure board, a warning gets a red line; a small message slides in and out on the same side; a tick
   is drawn with one stroke. Only transform and opacity move, for 150–300 ms (the new version up to 900), leaving is faster than coming,
   nothing repeats, and with reduced motion everything is simply there. */
(() => {
  const EASE = 'cubic-bezier(.2,.75,.25,1)';
  const calm = el => !el?.animate || !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  // closes the row, then runs f (which takes it out for good)
  function out(el, f) {
    if (!el || calm(el)) return f?.();
    if (el._out) return;
    el._out = true;
    el.style.overflow = 'hidden';
    const h = el.offsetHeight,
      a = el.animate(
        [
          {height: h + 'px', opacity: 1, transform: 'none'},
          {height: h + 'px', opacity: 0, transform: 'translateX(-24px)', offset: 0.45},
          {height: 0, minHeight: 0, paddingTop: 0, paddingBottom: 0, opacity: 0, transform: 'translateX(-24px)'}
        ],
        {duration: 260, easing: EASE}
      );
    a.onfinish = a.oncancel = () => f?.();
  }
  function enter(el) {
    if (!el || calm(el)) return;
    el.style.overflow = 'hidden';
    const a = el.animate(
      [
        {height: 0, paddingTop: 0, paddingBottom: 0, opacity: 0},
        {height: el.offsetHeight + 'px', opacity: 1}
      ],
      {duration: 280, easing: EASE}
    );
    a.onfinish = a.oncancel = () => (el.style.overflow = '');
  }
  // the page of a tool opens from the row that was tapped
  let from = null;
  document.addEventListener(
    'click',
    e => {
      const a = e.target.closest?.('a.tl, a.golink, a.gcat, .choice a');
      if (!a) return;
      const r = a.getBoundingClientRect(),
        m = document.getElementById('main').getBoundingClientRect();
      from = {t: r.top - m.top, b: m.bottom - r.bottom, ts: TCClock.real()};
    },
    true
  );
  (window.TCX = window.TCX || []).push({
    route(v, was) {
      const f = from;
      from = null;
      if (!f || v === was || TCClock.real() - f.ts > 500) return;
      const el = document.querySelector('.view.on');
      if (calm(el)) return;
      el.classList.remove('enter');
      el.animate(
        [
          {clipPath: `inset(${Math.max(0, f.t)}px 0 calc(100% - ${Math.max(0, f.t) + 64}px) 0)`, opacity: 0.4},
          {clipPath: 'inset(0 0 0 0)', opacity: 1}
        ],
        {duration: 300, easing: EASE}
      );
    }
  });
  // ---------- windows (w: {el, box, kind} of f-win.js)
  const still = () => calm(document.body);
  const stop = (...L) => L.forEach(x => x?.getAnimations?.().forEach(a => a.cancel()));
  const parts = w => ({b: w.box, k: w.el.querySelector('.pback'), h: w.box.querySelector('.phead'), t: w.box.querySelector('.wbody'), r: w.box.querySelector('.wred')});
  const FLIP = 'perspective(600px) rotateX(-92deg)';
  function winIn(w) {
    if (still()) return;
    const {b, k, h, t, r} = parts(w),
      ms = {ask: 260, info: 180, danger: 120}[w.kind] || 200;
    k.animate([{opacity: 0}, {opacity: 1}], {duration: ms, easing: 'linear'});
    if (w.kind === 'info') {
      b.animate([{opacity: 0}, {opacity: 1}], {duration: 90, easing: 'linear'});
      h.animate([{transform: FLIP}, {transform: 'perspective(600px) rotateX(0)'}], {duration: 190, easing: EASE});
      t.animate([{opacity: 0}, {opacity: 1}], {duration: 120, delay: 150, fill: 'backwards', easing: 'linear'});
    } else if (w.kind === 'danger') {
      b.animate([{opacity: 0, transform: 'translateY(18px)'}, {opacity: 1, transform: 'none'}], {duration: 150, easing: 'cubic-bezier(.1,.9,.2,1)'});
      r.animate([{transform: 'scaleX(0)'}, {transform: 'none'}], {duration: 260, delay: 40, fill: 'backwards', easing: EASE});
    } else b.animate([{transform: 'translateY(100%)'}, {transform: 'none'}], {duration: ms, easing: EASE});
  }
  // from where it is now (also in the middle of coming, or under the finger) back to where it came from
  function winOut(w, f) {
    if (still()) return f();
    const {b, k, h, t, r} = parts(w),
      at = getComputedStyle(b).transform,
      dim = getComputedStyle(k).opacity,
      down = w.kind === 'ask' || w.pulled,
      o = {fill: 'forwards', easing: 'cubic-bezier(.5,0,.9,.5)'};
    const flat = getComputedStyle(t).opacity;
    stop(b, k, h, t, r);
    k.animate([{opacity: dim}, {opacity: 0}], {duration: 150, fill: 'forwards'});
    let last;
    if (down) last = b.animate([{transform: at === 'none' ? 'translateY(0)' : at}, {transform: 'translateY(100%)'}], {...o, duration: 170});
    else if (w.kind === 'info') {
      t.animate([{opacity: flat}, {opacity: 0}], {duration: 60, fill: 'forwards'});
      last = h.animate([{transform: 'perspective(600px) rotateX(0)'}, {transform: FLIP}], {...o, duration: 110, delay: 40});
    } else {
      r.animate([{transform: 'none'}, {transform: 'scaleX(0)'}], {...o, duration: 100});
      last = b.animate([{opacity: 1}, {opacity: 0}], {...o, duration: 120});
    }
    const end = once(f);
    last.onfinish = end;
    setTimeout(end, 400); // (a page in the background finishes no movement)
  }
  const once = f => {
    let n = 0;
    return () => n++ || f();
  };
  // the finger pulls the window down: from its strip always, from the words only when they are at their top
  function winDrag(w) {
    const {b, k} = parts(w);
    let y0 = null,
      x0,
      on = false,
      d = 0,
      seen = [];
    const z = () => +getComputedStyle(document.body).zoom || 1;
    b.addEventListener(
      'touchstart',
      e => {
        y0 = null;
        if (e.touches.length !== 1 || e.target.closest('input, textarea, .whl, canvas, [data-nopull]')) return;
        for (let n = e.target; n && n !== b; n = n.parentElement) if (n.scrollTop > 0) return;
        y0 = e.touches[0].clientY;
        x0 = e.touches[0].clientX;
        on = false;
        d = 0;
        seen = [[e.timeStamp, y0]];
      },
      {passive: true}
    );
    b.addEventListener(
      'touchmove',
      e => {
        if (y0 == null) return;
        const y = e.touches[0].clientY - y0,
          x = e.touches[0].clientX - x0;
        if (!on) {
          if (Math.hypot(x, y) < 7) return;
          if (y < 0 || Math.abs(x) > y || !e.cancelable) return void (y0 = null);
          on = true;
          stop(b, k);
        }
        e.preventDefault();
        d = Math.max(0, y / z());
        seen = [...seen.slice(-4), [e.timeStamp, e.touches[0].clientY]];
        b.style.transform = `translateY(${d}px)`;
        k.style.opacity = Math.max(0.15, 1 - d / b.offsetHeight);
      },
      {passive: false}
    );
    const end = e => {
      if (y0 == null || !on) return;
      y0 = null;
      const [a, c] = [seen[0], seen[seen.length - 1]],
        fast = (c[1] - a[1]) / Math.max(1, c[0] - a[0]) > 0.5;
      if (e.type === 'touchend' && (d > b.offsetHeight * 0.33 || (fast && d > 24))) {
        w.pulled = true;
        return w.close('');
      }
      const from = b.style.transform,
        dim = k.style.opacity;
      b.style.transform = k.style.opacity = '';
      if (still()) return;
      b.animate([{transform: from}, {transform: 'none'}], {duration: 180, easing: EASE});
      k.animate([{opacity: dim}, {opacity: 1}], {duration: 180});
    };
    b.addEventListener('touchend', end);
    b.addEventListener('touchcancel', end);
  }
  // ---------- small messages
  function slideIn(el) {
    stop(el);
    if (still()) return;
    el.animate([{transform: 'translateX(108%)'}, {transform: 'none'}], {duration: 240, easing: EASE});
  }
  function slideOut(el, f) {
    if (still()) return f();
    const end = once(f);
    stop(el);
    el.animate([{transform: 'none'}, {transform: 'translateX(108%)'}], {duration: 160, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards'}).onfinish = end;
    setTimeout(end, 400);
  }
  // how much time is left for «Undo»
  function drain(el, ms) {
    if (still()) return void (el.hidden = true);
    el.animate([{transform: 'none'}, {transform: 'scaleX(0)'}], {duration: ms, easing: 'linear', fill: 'forwards'});
  }
  // a tick (or any line drawing whose path has pathLength 1) is drawn with one stroke
  function tick(svg) {
    const p = svg?.querySelector('path');
    if (!p || calm(p)) return;
    p.style.strokeDasharray = 1;
    p.animate([{strokeDashoffset: 1}, {strokeDashoffset: 0}], {duration: 280, easing: 'cubic-bezier(.4,0,.3,1)'}).onfinish = () =>
      (p.style.strokeDasharray = '');
  }
  // ---------- a number of the station board: from the old one to the new one, letter by letter
  function flap(el, from, to, total = 900) {
    // part by part, the last digits under each other: 0.5.9 → 0.5.10 → 0.6.1 (only the new number has places)
    const old = from.split('.'),
      B = to,
      A = B.split('.')
        .map((p, i) => (old[i] || '').slice(-p.length).padStart(p.length))
        .join('.'),
      diff = [...B].map((c, i) => c !== A[i]);
    el.setAttribute('aria-label', to);
    el.innerHTML = [...B].map((c, i) => `<i aria-hidden="true"${c === '.' ? ' class="dot"' : ''}>${c}</i>`).join('');
    if (still()) return;
    const L = diff.flatMap((d, i) => (d ? [i] : [])),
      one = 320,
      gap = L.length > 1 ? Math.min(150, (total - one) / (L.length - 1)) : 0;
    L.forEach((i, k) => {
      const c = el.children[i],
        now = B[i],
        // digits pass over the ones between, as the leaves of a board do
        steps = /\d/.test(A[i]) && /\d/.test(B[i]) ? [A[i], String((+A[i] + 5) % 10), now] : [A[i].trim(), now],
        half = one / (steps.length - 1) / 2;
      c.textContent = steps[0];
      const turn = s => {
        if (!c.isConnected) return;
        c.animate([{transform: 'perspective(200px) rotateX(0)'}, {transform: 'perspective(200px) rotateX(-90deg)'}], {duration: half, fill: 'forwards'}).onfinish = () => {
          c.textContent = steps[s];
          c.getAnimations().forEach(a => a.cancel());
          const up = c.animate([{transform: 'perspective(200px) rotateX(90deg)'}, {transform: 'perspective(200px) rotateX(0)'}], {duration: half});
          if (s < steps.length - 1) up.onfinish = () => turn(s + 1);
        };
      };
      setTimeout(() => turn(1), k * gap);
      setTimeout(() => (c.textContent = now), total + 100); // whatever happened in between, the right number stays
    });
  }
  // one after the other
  function stagger(L, {from = 0, gap = 70, ms = 200} = {}) {
    if (still()) return;
    [...L].forEach((x, i) =>
      x.animate([{opacity: 0, transform: 'translateX(-14px)'}, {opacity: 1, transform: 'none'}], {duration: ms, delay: from + i * gap, fill: 'backwards', easing: EASE})
    );
  }
  // a line above the page: it is there at once, and what is under it slides to its place
  function push(bar, page, show) {
    const h = bar.hidden ? 0 : bar.offsetHeight;
    stop(page);
    if (show) {
      if (!bar.hidden) return;
      bar.hidden = false;
      if (!still()) page.animate([{transform: `translateY(${-bar.offsetHeight}px)`}, {transform: 'none'}], {duration: 260, easing: EASE});
    } else {
      const end = once(() => (bar.hidden = true));
      if (still() || !h) return end();
      page.animate([{transform: 'none'}, {transform: `translateY(${-h}px)`}], {duration: 170, easing: 'cubic-bezier(.4,0,.6,1)'}).onfinish = end;
      setTimeout(end, 400);
    }
  }
  window.TCMotion = {out, enter, winIn, winOut, winDrag, slideIn, slideOut, drain, tick, flap, stagger, push, still};
})();

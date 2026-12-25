/* Trip Companion — swipe left / right between the tabs, like a carousel: the screen follows the finger, the next tab
   slides in beside it, and a short or slow drag springs back. Horizontal lists (day strip, photos, tables), the map
   itself and text fields keep their own gestures. */
(window.TCX = window.TCX || []).push(
  (() => {
    const TABS = ['today', 'moves', 'map', 'money', 'tools'];
    const SKIP = '#mapel, .maplibregl-map, .maplist, input, textarea, select, [data-noswipe], .viewer';
    let A,
      g = null;
    const main = () => document.getElementById('main');
    const cur = () => location.hash.slice(1).replace(/^trains$/, 'moves') || 'today';
    // a horizontally scrollable box under the finger keeps the gesture
    function scrollsX(el, stop) {
      for (; el && el !== stop; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth + 2) {
          const o = getComputedStyle(el).overflowX;
          if (o === 'auto' || o === 'scroll') return true;
        }
      }
      return false;
    }
    function start(e) {
      g = null;
      if (!A.T || e.touches.length !== 1 || document.body.classList.contains('noscroll')) return;
      const v = cur(),
        i = TABS.indexOf(v);
      if (i < 0) return;
      const t = e.touches[0],
        m = main();
      if (t.clientX < 22 || t.clientX > innerWidth - 22) return; // Android's own back gesture lives at the edges
      if (e.target.closest(SKIP) || scrollsX(e.target, m)) return;
      g = {x0: t.clientX, y0: t.clientY, t0: performance.now(), i, dx: 0, lock: 0, w: m.clientWidth};
    }
    function setup() {
      const m = main(),
        d = g.dx < 0 ? 1 : -1,
        j = g.i + d;
      g.dir = d;
      g.cur = document.getElementById('v-' + TABS[g.i]);
      g.next = j >= 0 && j < TABS.length ? document.getElementById('v-' + TABS[j]) : null;
      if (g.next) {
        Object.assign(g.next.style, {
          display: 'block',
          position: 'absolute',
          left: '0',
          right: '0',
          top: m.scrollTop + 'px',
          height: m.clientHeight + 'px',
          overflow: 'hidden',
          pointerEvents: 'none'
        });
        g.next.classList.add('peek');
      }
      m.classList.add('swiping');
    }
    function move(e) {
      if (!g) return;
      const t = e.touches[0],
        dx = t.clientX - g.x0,
        dy = t.clientY - g.y0;
      if (!g.lock) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          g = null;
          return;
        }
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
        g.lock = 1;
        g.dx = dx;
        setup();
      }
      e.preventDefault();
      // changing direction mid-drag: swap the neighbour
      if ((dx < 0 ? 1 : -1) !== g.dir) {
        clean(true);
        g.dx = dx;
        setup();
      }
      g.dx = g.next ? dx : dx / 3; // no neighbour at the ends: rubber band
      paint();
    }
    function paint(anim) {
      const tr = anim ? 'transform .24s cubic-bezier(.2,.75,.25,1)' : 'none';
      g.cur.style.transition = tr;
      g.cur.style.transform = `translateX(${g.dx}px)`;
      if (g.next) {
        g.next.style.transition = tr;
        g.next.style.transform = `translateX(${g.dx + g.dir * g.w}px)`;
      }
      const ind = document.querySelector('#tabs .ind');
      if (ind) {
        ind.style.transition = anim ? '' : 'none';
        ind.style.transform = `translateX(${(g.i - g.dx / g.w) * 100}%)`;
      }
    }
    function clean(keep) {
      [g.cur, g.next].forEach(v => {
        if (!v) return;
        v.style.cssText = '';
        v.classList.remove('peek');
      });
      const ind = document.querySelector('#tabs .ind');
      if (ind) ind.style.transition = '';
      if (!keep) main().classList.remove('swiping');
    }
    function end() {
      if (!g || !g.lock) {
        g = null;
        return;
      }
      const s = g,
        v = Math.abs(s.dx) / Math.max(1, performance.now() - s.t0);
      const go = s.next && (Math.abs(s.dx) > s.w * 0.28 || (v > 0.45 && Math.abs(s.dx) > 40));
      s.dx = go ? -s.dir * s.w : 0;
      paint(true);
      const done = () => {
        g = s;
        const fin = () =>
          requestAnimationFrame(() => {
            g = s;
            clean();
            delete main().dataset.swipe;
            if (!go) {
              const ind = document.querySelector('#tabs .ind');
              if (ind) ind.style.transform = `translateX(${s.i * 100}%)`;
            }
            g = null;
          });
        if (!go) {
          fin();
          return;
        }
        main().dataset.swipe = '1';
        // tidy up only after the app has switched the tab, so nothing flickers
        let t = 0;
        const once = () => {
          clearTimeout(t);
          removeEventListener('hashchange', once);
          setTimeout(fin, 0);
        };
        addEventListener('hashchange', once);
        t = setTimeout(once, 400);
        location.hash = '#' + TABS[s.i + s.dir];
      };
      setTimeout(done, 250);
    }
    return {
      init(api) {
        A = api;
        const m = main();
        if (!m) return;
        m.addEventListener('touchstart', start, {passive: true});
        m.addEventListener('touchmove', move, {passive: false});
        m.addEventListener('touchend', end, {passive: true});
        m.addEventListener('touchcancel', end, {passive: true});
      }
    };
  })()
);

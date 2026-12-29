// Lists that open: one at a time among neighbours, what was tapped stays in sight, the same movement when they open and when they close.
// The one mechanism of the whole app. Works by itself for every <details>, now and in what is added later, also when code opens one.
// data-solo leaves one out; so do «more» in the form of an expense (nothing half-written is hidden) and «before → after» (f-say.js), which are compared.
// Rows of a list (<li class="open">), the blocks of Today and what is drawn again when it opens (the editor, the seats) come here by hand.
(() => {
  const OUT = '#addmore, [data-solo], .say details';
  const MS = 260;
  const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const up = d => d.parentElement?.closest('details');
  const near = d =>
    [...(d.closest('.view, .psheet, .wnd') || document).querySelectorAll('details[open]')].filter(
      x => x !== d && !x.matches(OUT) && !x.classList.contains('closing') && up(x) === up(d)
    );
  // from the height it has to the height it gets. set(true / false) shows and hides its content, which stays until the end of the closing
  function slide(el, set, open, from = el.offsetHeight, done) {
    const old = el._an;
    el._an = null;
    old?.cancel();
    el.classList.remove('closing');
    el.style.overflow = '';
    set(open);
    const to = el.offsetHeight;
    if (calm() || !el.animate || from === to) return done?.();
    if (!open) {
      set(true);
      el.classList.add('closing');
    }
    el.style.overflow = 'hidden';
    // (of a very long one only as much as fits on the screen moves: the rest would pass in one frame)
    const top = Math.min(from, to) + innerHeight,
      px = h => Math.min(h, top) + 'px';
    const an = (el._an = el.animate([{height: px(from)}, {height: px(to)}], {duration: MS, easing: 'cubic-bezier(.2,.75,.25,1)'}));
    an.onfinish = () => {
      if (el._an !== an) return;
      el._an = null;
      el.style.overflow = '';
      el.classList.remove('closing');
      set(open);
      done?.();
    };
  }
  const list = (d, open) => slide(d, v => (d.open = v), open);
  // what was tapped stays on the screen when something above it closes
  function keep(el) {
    setTimeout(() => {
      const m = document.querySelector('#main');
      if (!m || !el.isConnected) return;
      const y = el.getBoundingClientRect().top - m.getBoundingClientRect().top;
      if (y < 0) m.scrollBy?.({top: y, behavior: calm() ? 'auto' : 'smooth'});
    }, MS + 20);
  }
  document.addEventListener('click', e => {
    const s = e.target.closest?.('summary'),
      d = s?.parentElement;
    if (!d || e.defaultPrevented) return;
    e.preventDefault();
    const open = !d.open || d.classList.contains('closing');
    // (one that is drawn again by its own screen when it opens)
    if (!d.dispatchEvent(new CustomEvent('tcfold', {bubbles: true, cancelable: true, detail: open}))) return;
    if (open && !d.matches(OUT)) near(d).forEach(x => list(x, false));
    list(d, open);
    if (open) keep(s);
  });
  // opened by code
  document.addEventListener(
    'toggle',
    e => {
      const d = e.target;
      if (d.tagName === 'DETAILS' && d.open && !d.classList.contains('closing') && !d.matches(OUT)) near(d).forEach(x => (x.open = false));
    },
    true
  );
  window.TCFold = {
    slide,
    keep,
    // rows of a list (<li class="open">): their height moves by css
    rows(li) {
      if (li.classList.contains('open')) return;
      const L = [...li.parentElement.children].filter(x => x !== li && x.classList.contains('open'));
      L.forEach(x => {
        x.classList.remove('open');
        x.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', 'false');
      });
      if (L.length) keep(li);
    },
    // a screen that is drawn again when one of its lists opens. id: the name of a list · panel: what is inside it
    redraw(root, sel, id, panel, render) {
      const all = () => [...root.querySelectorAll(sel)],
        body = x => x.querySelector(':scope > ' + panel),
        shown = x => (x.tagName === 'DETAILS' ? x.open : !!body(x)),
        was = new Map(all().map(x => [id(x), {h: x.offsetHeight, open: shown(x), body: body(x)}]));
      render();
      all().forEach(x => {
        const o = was.get(id(x)),
          open = shown(x);
        if (!o || o.open === open) return;
        if (open) {
          slide(x, () => {}, true, o.h);
          keep(x);
          return;
        }
        // its old content is seen until it is closed
        if (calm() || !x.animate || !o.body) return;
        o.body.inert = true;
        const mine = body(x);
        if (mine) mine.replaceWith(o.body);
        else x.append(o.body);
        const set = v => (x.tagName === 'DETAILS' ? (x.open = v) : (o.body.hidden = !v));
        slide(x, set, false, o.h, () => (mine ? o.body.replaceWith(mine) : o.body.remove()));
      });
    }
  };
})();

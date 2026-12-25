/* Trip Companion — small movements that say what happened (window.TCMotion): a row that is added opens, a row that is removed
   closes, a tool opens out of the row that was tapped. All of them are short and stop with reduced motion. */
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
  window.TCMotion = {out, enter};
})();

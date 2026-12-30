'use strict';
// The route on the map before the map: an SVG made at once from the points that the trip already has (lines, places to stay with their towns),
// in the same place and scale where MapLibre will put them (Web Mercator, the same frame), so nothing jumps when the real one comes from
// behind. On a slow phone and a slow net the map stood black for more than 8 seconds. window.TCSketch = {svg, put, clear, off}
window.TCSketch = (() => {
  const mx = lon => (lon + 180) / 360,
    my = lat => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  const DASH = {bus: [0.6, 1.4], car: [0.6, 1.4], ferry: [4, 2], train: [3, 1.6], metro: [2, 1.2], tram: [2, 1.2], cable: [0.4, 0.8], flight: [1, 2.5]},
    WIDE = {train: 3.5, bus: 3, car: 3, metro: 2.5, tram: 2.5, ferry: 2.5};
  // how a frame [[w, s], [e, n]] fits in W × H with the margins p, as fitBounds does
  function fit([[w, s], [e, n]], W, H, p) {
    const x0 = mx(w),
      x1 = mx(e),
      y0 = my(n),
      y1 = my(s),
      k = Math.min((W - p.left - p.right) / Math.max(1e-9, x1 - x0), (H - p.top - p.bottom) / Math.max(1e-9, y1 - y0), 512 * 2 ** 14);
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2,
      ox = W / 2 + (p.left - p.right) / 2,
      oy = H / 2 + (p.top - p.bottom) / 2;
    return {z: Math.log2(k / 512), at: ([lon, lat]) => [(mx(lon) - cx) * k + ox, (my(lat) - cy) * k + oy]};
  }
  function svg(T, day, W, H) {
    const F = TCMap.frame(T, day);
    if (!F || W < 60 || H < 60) return '';
    const v = fit(F.b, W, H, F.pad),
      g = Math.max(0.7, Math.min(1.4, 0.7 + ((v.z - 4) / 8) * 0.7));
    const lines = F.legs
      .filter(l => day != null || !l.local || v.z > 11)
      .map(l => {
        // a point for every pixel and a half is enough
        let last = null,
          d = '';
        l.path.forEach((c, i) => {
          const q = v.at(c);
          if (last && i < l.path.length - 1 && Math.hypot(q[0] - last[0], q[1] - last[1]) < 1.5) return;
          d += (last ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1);
          last = q;
        });
        const m = l.r.mode,
          rough = !l.routed && !['flight', 'cable'].includes(m),
          w = rough ? 2 : (WIDE[m] || 2) * g,
          a = rough ? [1, 2.5] : DASH[m];
        return `<path d="${d}" class="${rough ? 'rough' : ''}" stroke-width="${w.toFixed(1)}"${a ? ` stroke-dasharray="${a.map(x => (x * w).toFixed(1)).join(' ')}"` : ''}${m === 'walk' ? ' opacity=".45"' : ''}/>`;
      })
      .join('');
    // the towns, each once, where their name does not fall on another one
    const seen = new Set(),
      box = [[0, 0, 68, 116], [W - 68, 0, W, 160]]; // (the buttons of the map stand there)
    let dots = '',
      names = '';
    F.stays.forEach(s => {
      const [x, y] = v.at([s.lon, s.lat]),
        n = String(s.city || s.name || '').split(',')[0].trim();
      if (x < 0 || y < 0 || x > W || y > H) return;
      dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
      if (!n || seen.has(n)) return;
      seen.add(n);
      const wide = n.length * 8;
      for (const [dx, dy, an] of [[9, 5, 'start'], [-9, 5, 'end'], [0, -10, 'middle'], [0, 20, 'middle']]) {
        const l = x + dx - (an === 'end' ? wide : an === 'middle' ? wide / 2 : 0),
          b = [l, y + dy - 13, l + wide, y + dy + 4];
        if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 16 || box.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
        box.push(b);
        names += `<text x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${an}">${esc(n)}</text>`;
        break;
      }
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${lines}${dots}${names}</svg>`;
  }
  let box = null,
    eye = null,
    t = 0;
  const off = () => {
    clearTimeout(t);
    eye?.disconnect();
    box?.remove();
    box = null;
  };
  return {
    svg,
    fit,
    // over the empty map, at once
    put(el, T, day) {
      const s = svg(T, day, el.clientWidth, el.clientHeight);
      off();
      if (!s) return false;
      box = document.createElement('div');
      box.className = 'mapsk';
      box.innerHTML = s;
      el.after(box);
      // a line above the map came or went: the frame is another one
      const b = box;
      let was = el.clientWidth + 'x' + el.clientHeight;
      eye = window.ResizeObserver && new ResizeObserver(() => {
        const now = el.clientWidth + 'x' + el.clientHeight;
        if (now === was || box !== b || b.classList.contains('thru')) return;
        was = now;
        b.innerHTML = svg(T, day, el.clientWidth, el.clientHeight);
      });
      eye?.observe(el);
      return true;
    },
    // the lines of the map are there: the background goes, and with the first full picture the rest (ms at most)
    clear(map, ms = 6000) {
      if (!box) return;
      const b = box,
        go = () => {
          if (box !== b) return;
          b.classList.add('go');
          t = setTimeout(off, 260);
        };
      b.classList.add('thru');
      map.once('idle', go);
      // somebody moves the map already: the drawing would stay behind
      map.once('movestart', e => e.originalEvent && off());
      t = setTimeout(go, ms);
    },
    off
  };
})();

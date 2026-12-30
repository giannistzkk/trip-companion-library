/* Dromolo — the mark on a canvas (cards, stamps, PDF). Written by make_icons.py: change the drawing there.
   TCMark(g, x, y, size, colour): below 32 px on the screen the simple form, without the airplane (big = false). */
window.TCMark = (() => {
  const LINE = 'M21 75V15H49A35 35 0 0 1 49 85H31',
    PLANE =
      'M0 -.5C.05 -.46 .075 -.38 .075 -.28V-.13L.47 .13Q.5 .15 .5 .19V.23L.075 .1V.31L.19 .4V.46L0 .41L-.19 .46V.4L-.075 .31V.1L-.5 .23V.19Q-.5 .15 -.47 .13L-.075 -.13V-.28C-.075 -.38 -.05 -.46 0 -.5Z',
    AT = [53.5, 50, 45, 36.5],
    BIG = {move: [1.5, -1], width: 15, dots: 'M5.5 85a15.5 15.5 0 1 0 31 0a15.5 15.5 0 1 0 -31 0ZM14.5 85a6.5 6.5 0 1 1 13 0a6.5 6.5 0 1 1 -13 0Z', plane: true},
    SMALL = {move: [1.5, 0], width: 14, dots: 'M6 85a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM14.7 85a6.3 6.3 0 1 1 12.6 0a6.3 6.3 0 1 1 -12.6 0ZM6 15a15 15 0 1 0 30 0a15 15 0 1 0 -30 0Z', plane: false};
  const mark = (g, x, y, size, colour, big = false) => {
    if (!window.Path2D) return;
    const F = big ? BIG : SMALL;
    g.save();
    g.translate(x, y);
    g.scale(size / 100, size / 100);
    g.translate(...F.move);
    g.strokeStyle = g.fillStyle = colour;
    g.lineJoin = 'round';
    g.lineWidth = F.width;
    g.stroke(new Path2D(LINE));
    g.fill(new Path2D(F.dots));
    if (F.plane) {
      g.translate(AT[0], AT[1]);
      g.rotate((AT[2] * Math.PI) / 180);
      g.scale(AT[3], AT[3]);
      g.lineWidth = 0.03;
      g.fill(new Path2D(PLANE));
      g.stroke(new Path2D(PLANE));
    }
    g.restore();
  };
  // the name with the mark in front of it, where the text would be (alignment, letters and colour as they are set)
  mark.by = (g, text, x, y) => {
    const px = +(/([\d.]+)px/.exec(g.font) || [0, 24])[1],
      s = px * 1.5,
      w = g.textAlign === 'right' ? (g.measureText(text)?.width || 0) + s : 0;
    mark(g, x - w, y - (g.textBaseline === 'middle' ? 0 : px * 0.36) - s / 2, s, g.fillStyle);
    g.fillText(text, g.textAlign === 'right' ? x : x + s * 1.04, y);
  };
  return mark;
})();

/* Trip Companion — interests of a trip (#likes in Tools, a step of the step-by-step trip): seven things with «no / a little / a lot», the
   pace, mostly free, how far one walks. Kept only on the phone, in tc.prefs.<trip id> (the draft of a new trip keeps its own).
   What they mean for the choice of places is in interests.js. Changing them never touches a plan that exists: they are used by
   new proposals (step by step) and are told to the assistant. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      other = null; // {get, set}: the draft of the wizard while its step is open
    const L = window.TCLikes;
    const key = () => 'tc.prefs.' + A.curId;
    const get = () => ({...L.EMPTY(), ...(other ? other.get() : A.S.get(key(), {}))});
    const set = P => (other ? other.set(P) : A.S.set(key(), P));
    const seg = (k, v, O) =>
      `<div class="opts lks" role="group">${O.map(([id, n]) => `<button type="button" data-lk="${k}|${id}" aria-pressed="${String(v) === String(id)}">${n}</button>`).join('')}</div>`;
    function html(P = get()) {
      const N = L.NAMES(),
        DEG = [
          [0, tr('όχι')],
          [1, tr('λίγο')],
          [2, tr('πολύ')]
        ];
      return `<div class="lkl">${L.LIST.map(i => `<div class="lkr"><b>${N[i.id]}</b>${seg(i.id, P.likes[i.id], DEG)}</div>`).join('')}
        <div class="lkr"><b>${tr('Ρυθμός')}</b>${seg('pace', P.pace, [
          ['calm', tr('χαλαρός')],
          ['normal', tr('κανονικός')],
          ['full', tr('γεμάτος')]
        ])}</div>
        <div class="lkr"><b>${tr('Περπάτημα')}</b>${seg('walk', P.walk, [
          ['little', tr('λίγο')],
          ['normal', tr('κανονικό')],
          ['much', tr('πολύ')]
        ])}</div>
        <div class="lkr"><b>${tr('Κυρίως δωρεάν')}</b>${seg('free', P.free ? 1 : '', [[1, tr('ναι')]])}</div></div>`;
    }
    const draw = () => {
      const el = A.$('#likesbody');
      if (el)
        el.innerHTML = `<div class="pad">${html()}<p class="muted">${tr('Το πρόγραμμα που έχεις δεν αλλάζει. Τα χρησιμοποιεί ο βοηθός όταν του ζητάς ιδέες.')}</p></div>`;
    };
    // in words, for the AI
    function words(P) {
      if (!L.on(P)) return '';
      const N = L.NAMES(),
        by = n => L.LIST.filter(i => P.likes?.[i.id] === n).map(i => N[i.id]);
      return [
        [tr('Μου αρέσει πολύ'), by(2)],
        [tr('Μου αρέσει λίγο'), by(1)],
        [tr('Δεν θέλω'), by(0)]
      ]
        .filter(x => x[1].length)
        .map(x => `${x[0]}: ${x[1].join(', ')}.`)
        .concat(
          P.pace
            ? `${tr('Ρυθμός')}: ${{calm: tr('χαλαρός'), normal: tr('κανονικός'), full: tr('γεμάτος')}[P.pace]}.`
            : [],
          P.walk
            ? `${tr('Περπάτημα')}: ${{little: tr('λίγο'), normal: tr('κανονικό'), much: tr('πολύ')}[P.walk]}.`
            : [],
          P.free ? `${tr('Κυρίως δωρεάν')}.` : []
        )
        .join(' ');
    }
    Object.assign(L, {html, words, bind: o => (other = o), forTrip: id => A.S.get('tc.prefs.' + id, null)});
    return {
      init(api) {
        A = api;
      },
      views: {
        likes() {
          other = null;
          draw();
        }
      },
      click(t, ds) {
        if (!ds.lk) return false;
        const [k, v] = ds.lk.split('|'),
          P = get(),
          on = t.getAttribute('aria-pressed') === 'true';
        P.likes = {...P.likes};
        if (k === 'pace' || k === 'walk') P[k] = on ? '' : v;
        else if (k === 'free') P.free = !on;
        else if (on) delete P.likes[k];
        else P.likes[k] = +v;
        set(P);
        const b = t.closest('.lks');
        [...b.children].forEach(x => x.setAttribute('aria-pressed', x === t && !on));
        return true;
      },
      removed(id) {
        A.S.del('tc.prefs.' + id);
      },
      _test: {words, html, likes: true}
    };
  })()
);

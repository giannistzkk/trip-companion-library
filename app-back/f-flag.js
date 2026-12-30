/* Dromolo — what an AI wrote says so, and can be reported on the spot (window.TCFlag). Only in the version of Google Play, whose rules
   ask for it: under every answer of the assistant, a trip or a translation by AI. One tap, one reason, and the report form of f-report.js opens
   inside the app with that text in it. Nothing is sent by itself. tc.aitrips = [ids of the trips that an AI wrote]. */
window.TCFlag = (() => {
  const tr = s => (window.I18N ? I18N.t(s) : s),
    on = () => !!window.TCPlat?.play;
  // k: what it belongs to, «ask|3» · «trip» · «smart»
  const line = k =>
    on()
      ? `<div class="aifl"><small>${tr('Κείμενο από AI: μπορεί να έχει λάθη.')}</small><button type="button" class="btn small" data-aifl="${k}">${tr('Αναφορά')}</button></div>`
      : '';
  return {on, line, trip: id => on() && id && window.TCFlag._add?.(id)};
})();
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const KEY = 'tc.aitrips',
      list = () => A.S.get(KEY, []);
    // the words that the button stands under
    function words(t, k) {
      const [w, i] = k.split('|');
      if (w === 'ask') return A.S.get('tc.chat.' + A.curId, [])[+i]?.text || t.closest('li')?.textContent || '';
      if (w === 'day') {
        const d = A.T.days[A.sel - 1];
        return [`${d.date} ${A.txt(d.title || d.route || '')}`, ...d.rows.map(r => `${r.t} ${A.txt(r.what)}. ${A.txt(r.how)}`)].join('\n');
      }
      return t.closest('.aifl').parentElement.textContent;
    }
    async function report(t, k) {
      const text = words(t, k).replace(tr('Κείμενο από AI: μπορεί να έχει λάθη.'), '').replace(/[ \t]+/g, ' ').trim().slice(0, 2000),
        L = [
          ['bad', tr('Προσβλητικό ή ακατάλληλο')],
          ['risk', tr('Επικίνδυνη συμβουλή')],
          ['wrong', tr('Λάθος πληροφορία')]
        ],
        c = await A.choose(tr('Τι δεν πάει καλά;'), tr('Μετά βλέπεις τι θα σταλεί.'), L);
      if (c) window.TCReport.begin('ai', {why: L.find(x => x[0] === c)[1], text});
    }
    function today() {
      A.$('#aiday')?.remove();
      const el = A.$('#today');
      if (!el || !window.TCFlag.on() || !A.T || !list().includes(A.curId)) return;
      const b = document.createElement('div');
      b.id = 'aiday';
      b.className = 'pad';
      b.innerHTML = window.TCFlag.line('day');
      el.append(b);
    }
    return {
      init(api) {
        A = api;
        window.TCFlag._add = id => A.S.set(KEY, [...new Set([...list(), id])]);
      },
      todayAfter: today,
      removed(id) {
        if (list().includes(id)) A.S.set(KEY, list().filter(x => x !== id));
      },
      click(t, ds) {
        if (!ds.aifl) return false;
        report(t, ds.aifl);
        return true;
      }
    };
  })()
);

/* Dromolo — few words on the screen, the rest one tap away.
   · the «?»: TCHelp.q(html) after a short sentence = a small square; a tap opens the longer explanation in a window. In index.html the same
     is written by hand: <button class="qm" data-act="help">?</button><span class="qx" hidden>…</span>. What is about safety, lost data, money
     or privacy never goes behind it.
   · one sentence at the top of each tab the first time it opens (instead of a tour of seven windows over the traveller's own trip). It
     covers nothing, and goes with its × or when another screen opens. tc.tips = {tab: 1}. The whole tour stays in the settings. */
window.TCHelp = {
  q: html =>
    `<button class="qm" type="button" data-act="help" aria-label="${window.I18N ? I18N.t('Περισσότερα') : ''}">?</button><span class="qx" hidden>${html}</span>`
};
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A,
      on = '';
    const TIPS = () => ({
      today: tr('Εδώ βλέπεις τι κάνεις τώρα. Σύρε στο πλάι για άλλη μέρα.'),
      moves: tr('Όλα τα τρένα σου με τη σειρά. Πάτα μια μέρα.'),
      map: tr('Η διαδρομή σου. Πάτα μια γραμμή για λεπτομέρειες.'),
      money: tr('Γράψε ποσό και πάτα «Πρόσθεσε έξοδο».'),
      tools: tr('Ό,τι άλλο χρειάζεσαι. Το SOS είναι πάντα πάνω δεξιά.')
    });
    const drop = () => {
      document.querySelectorAll('.tabtip').forEach(x => x.remove());
      on = '';
    };
    function tip(v) {
      if (on && on !== v) drop();
      if (!A.T || window.TCClock?.on) return;
      // somebody who has used it before knows
      if (!A.S.get('tc.tips', null)) {
        if (A.S.get('tc.tour29', false)) return;
        A.S.set('tc.tips', {at: TCClock.real()});
      }
      if (!A.S.get('tc.tour29', false)) A.S.set('tc.tour29', true);
      const seen = A.S.get('tc.tips', {}),
        t = TIPS()[v];
      if (!t || seen[v]) return;
      A.S.set('tc.tips', {...seen, [v]: 1});
      on = v;
      document
        .getElementById('v-' + v)
        ?.insertAdjacentHTML(
          'afterbegin',
          `<div class="tabtip" role="note"><p>${t}</p><button type="button" data-act="tipx" aria-label="${tr('Κλείσιμο')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`
        );
    }
    return {
      init(api) {
        A = api;
      },
      route: tip,
      click(t, ds) {
        if (ds.act === 'tipx') {
          drop();
          return true;
        }
        if (ds.act !== 'help') return false;
        const x = t.nextElementSibling;
        // the title of what it explains
        let h = '';
        (t.closest('.view') || document).querySelectorAll('h2, h3').forEach(e => {
          if (e.compareDocumentPosition(t) & 4 && !e.closest('[hidden]')) h = e.textContent;
        });
        if (x?.classList.contains('qx')) A.sheet(h.replace(/\?$/, '').trim() || tr('Περισσότερα'), `<div class="pad"><p>${x.innerHTML}</p></div>`);
        return true;
      },
      _test: {TIPS, tip}
    };
  })()
);

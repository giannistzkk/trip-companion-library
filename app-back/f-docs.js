/* Dromolo — documents wallet: tickets, bookings, boarding passes, ID, insurance (PDF or photo).
   Kept on the phone (TCFiles / IndexedDB), opened offline; each can belong to a day. List: tc.docs.<trip id>. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    const KINDS = () => [
      ['ticket', tr('Εισιτήρια και κρατήσεις')],
      ['stay', tr('Καταλύματα')],
      ['id', tr('Ταυτότητα, διαβατήριο, ασφάλιση')],
      ['other', tr('Άλλα')]
    ];
    const list = () => A.S.get('tc.docs.' + A.curId, []);
    const save = l => A.S.set('tc.docs.' + A.curId, l);
    let editing = null,
      fresh = [];
    const dayLabel = date => {
      const i = A.T.days.findIndex(d => d.date === date);
      return i < 0 ? '' : `${tr('Μέρα')} ${i + 1} · ${A.wd(date)} ${A.dm(date)}`;
    };
    const kindOf = d => (KINDS().find(k => k[0] === d.kind) || KINDS()[3])[1];
    const ext = d => (d.kind === 'id' && window.TCSecure?.pin() ? tr('κλειδωμένο') + ' · ' : '') + ext0(d);
    const ext0 = d =>
      /pdf/.test(d.type) || /\.pdf$/i.test(d.name)
        ? 'PDF'
        : /^image\//.test(d.type)
          ? tr('Φωτογραφία')
          : (d.name.split('.').pop() || '').toUpperCase();
    const row = d =>
      `<li><button type="button" class="fopen" data-doc="${A.esc(d.id)}"><b>${A.esc(d.title || d.name)}</b><small>${[d.date ? dayLabel(d.date) : '', ext(d), TCFiles.size(d.size || 0)].filter(Boolean).join(' · ')}</small></button><button type="button" class="fmore" data-docedit="${A.esc(d.id)}" aria-label="${tr('Επεξεργασία')}"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg></button></li>`;

    function form(d) {
      const days = A.T.days
        .map(
          (x, i) =>
            `<option value="${x.date}" ${x.date === d.date ? 'selected' : ''} ${A.opt({n: i + 1, date: x.date, a: x.title ? A.txt(x.title) : `${tr('Μέρα')} ${i + 1}`})}>${tr('Μέρα')} ${i + 1} · ${A.wd(x.date)} ${A.dm(x.date)}${x.title ? ' · ' + A.esc(A.txt(x.title).slice(0, 28)) : ''}</option>`
        )
        .join('');
      return `<div class="dform" data-dform="${A.esc(d.id)}">
      <label class="fl"><span>${tr('Όνομα')}</span><input type="text" data-df="title" value="${A.esc(d.title || d.name)}" maxlength="80"></label>
      <label class="fl"><span>${tr('Είδος')}</span><select data-df="kind">${KINDS()
        .map(([k, n]) => `<option value="${k}" ${k === d.kind ? 'selected' : ''}>${n}</option>`)
        .join('')}</select></label>
      <label class="fl"><span>${tr('Μέρα')}</span><select data-df="date"><option value="">${tr('Όλο το ταξίδι')}</option>${days}</select></label>
      <div class="btns"><button class="btn pri" type="button" data-docok="${A.esc(d.id)}">${tr('Εντάξει')}</button><button class="btn" type="button" data-docopen="${A.esc(d.id)}">${tr('Άνοιγμα')}</button><button class="btn" type="button" data-docdel="${A.esc(d.id)}">${tr('Διαγραφή')}</button></div></div>`;
    }
    function render() {
      const L = list(),
        el = A.$('#docsbody');
      if (!el) return;
      const groups = KINDS()
        .map(([k, n]) => [n, L.filter(d => (d.kind || 'other') === k)])
        .filter(g => g[1].length);
      el.innerHTML =
        window.TCX.map(m => m.docsTop?.() || '').join('') +
        (L.length
          ? groups
              .map(
                ([n, l]) =>
                  `<div class="sec"><h3>${n}</h3><ul class="flist">${l
                    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts)
                    .map(d => (editing === d.id ? `<li class="ed">${form(d)}</li>` : row(d)))
                    .join('')}</ul></div>`
              )
              .join('')
          : `<div class="empty"><p>${tr('Δεν έχεις βάλει έγγραφα ακόμα.')}${TCHelp.q(tr('Πρόσθεσε εισιτήρια, κρατήσεις, boarding pass, φωτογραφία της ταυτότητας και της κάρτας ασφάλισης.'))}</p></div>`);
    }
    async function add(camera) {
      const files = await TCFiles.pick({
        accept: camera ? 'image/*' : 'image/*,application/pdf',
        multiple: !camera,
        camera,
        doc: true,
        many: true
      });
      if (!files.length) return;
      let last,
        n = 0;
      const no = []; // photos that do not open here
      for (const f of files) {
        if (f.size > 40e6) {
          A.toast(tr('Το αρχείο είναι πολύ μεγάλο'));
          continue;
        }
        const b = await TCFiles.shrink(f).catch(e => no.push([f, e]) && null);
        if (!b) continue;
        const fid = await TCFiles.put(b, f.name || 'photo.jpg').catch(() => null); // (said by TCFiles)
        if (!fid) break;
        const date = A.T.days[A.curDay()]?.date || '';
        const title =
          (f.name || '')
            .replace(/\.[^.]+$/, '')
            .replace(/[_-]+/g, ' ')
            .trim() || (camera ? tr('Φωτογραφία') + ' ' + A.dm(A.today()) : tr('Έγγραφο'));
        const kind = /boarding|ticket|εισιτ|κράτηση|booking|reserv|pass/i.test(f.name || '')
          ? 'ticket'
          : /id|ταυτ|passport|διαβατ|insur|ασφάλ/i.test(f.name || '')
            ? 'id'
            : 'ticket';
        const L = list();
        const doc = {
            id: fid,
            name: f.name || 'photo.jpg',
            title,
            kind,
            date: kind === 'id' ? '' : date,
            type: b.type,
            size: b.size,
            ts: TCClock.real()
          };
        // each one is on the list as soon as it is kept: an app closed in the middle loses none
        if (!save([...L, doc])) {
          TCFiles.del(fid);
          break;
        }
        last = doc;
        n++;
      }
      editing = last?.id || null;
      render();
      TCFiles.sorry(no);
      if (n) A.done(n.length > 1 ? tr('Προστέθηκαν') + ' ' + n : tr('Προστέθηκε'));
    }
    function docsFor(date) {
      return list().filter(d => d.date === date);
    }
    return {
      init(api) {
        A = api;
      },
      views: {
        docs() {
          if (A.view !== 'docs') editing = null;
          render();
        }
      },
      todayMid(d) {
        const l = docsFor(d.date);
        if (!l.length) return '';
        return `<div class="sec"><h3>${tr('Έγγραφα της μέρας')}</h3><ul class="flist">${l.map(row).join('')}</ul></div>`;
      },
      sos() {
        const l = list().filter(d => d.kind === 'id');
        const box = A.$('#sosmore');
        if (!box) return;
        box.querySelector('.sosdocs')?.remove();
        box.insertAdjacentHTML(
          'afterbegin',
          `<details class="sosdocs"><summary>${tr('Τα έγγραφά μου')}</summary><div>${l.length ? `<ul class="flist">${l.map(row).join('')}</ul>` : `<p class="muted">${tr('Βάλε φωτογραφία της ταυτότητας ή του διαβατηρίου και της κάρτας ασφάλισης στα Έγγραφα: αν τα χάσεις, τα έχεις στο κινητό.')}</p>`}<div class="btns"><a class="btn" href="#docs">${tr('Έγγραφα')}</a></div></div></details>`
        );
      },
      click(t, ds) {
        if (ds.act === 'docadd') {
          add(false);
          return true;
        }
        if (ds.act === 'doccam') {
          add(true);
          return true;
        }
        if (ds.doc) {
          const d = list().find(x => x.id === ds.doc);
          if (d) TCFiles.view(d.id, d.title || d.name);
          return true;
        }
        if (ds.docopen) {
          const d = list().find(x => x.id === ds.docopen);
          if (d) TCFiles.view(d.id, d.title || d.name);
          return true;
        }
        if (ds.docedit) {
          editing = ds.docedit;
          if (A.view !== 'docs') {
            location.hash = '#docs';
            setTimeout(() => {
              editing = ds.docedit;
              render();
            }, 0);
          } else render();
          return true;
        }
        if (ds.docok) {
          const L = list(),
            d = L.find(x => x.id === ds.docok),
            f = t.closest('[data-dform]');
          if (d && f) {
            f.querySelectorAll('[data-df]').forEach(i => {
              d[i.dataset.df] = i.value.trim();
            });
            if (!d.title) d.title = d.name;
            save(L);
          }
          editing = null;
          render();
          A.renderToday();
          return true;
        }
        if (ds.docdel) {
          const id = ds.docdel;
          A.sure(tr('Διαγραφή του εγγράφου από το κινητό;')).then(y => {
            if (!y) return;
            save(list().filter(x => x.id !== id));
            TCFiles.del(id);
            editing = null;
            render();
            A.renderToday();
          });
          return true;
        }
        return false;
      },
      // backup / trip removal
      files: id => A.S.get('tc.docs.' + id, []).map(d => d.id)
    };
  })()
);

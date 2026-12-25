/* Trip Companion — every <select> gets the app's own picker instead of the phone's default list:
   a button that looks like the field, and a sheet that slides up from the bottom (timetable rows, hairlines,
   the chosen one marked; a search box when the list is long). The <select> stays in the page, hidden, and keeps
   the value, so the rest of the app reads it and hears its «change» exactly as before.
   The same for <input type="date"> (months one under the other, one tap) and <input type="time"> (two wheels).
   Owner's rule: no control of the browser is ever shown — lists, calendars, clocks, dialogs are always the app's own. */
(window.TCX = window.TCX || []).push(
  (() => {
    const tr = window.I18N ? I18N.t : s => s;
    let A;
    // what an option shows: its text, or a line of a timetable (A.opt)
    const face = (el, o) => {
      const L = o?.dataset.leg;
      if (L && A) el.innerHTML = A.leg(JSON.parse(L));
      else el.textContent = o ? o.textContent : '';
      return !!L;
    };
    const VAL = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    const IDX = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
    const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    let sheet = null;
    // the app sets .value / .selectedIndex directly in places (quick buttons, forms): keep the button's text in step
    try {
      Object.defineProperty(HTMLSelectElement.prototype, 'value', {
        configurable: true,
        enumerable: VAL.enumerable,
        get() {
          return VAL.get.call(this);
        },
        set(v) {
          VAL.set.call(this, v);
          if (this._pick) sync(this);
        }
      });
      Object.defineProperty(HTMLSelectElement.prototype, 'selectedIndex', {
        configurable: true,
        enumerable: IDX.enumerable,
        get() {
          return IDX.get.call(this);
        },
        set(v) {
          IDX.set.call(this, v);
          if (this._pick) sync(this);
        }
      });
    } catch (e) {}
    const label = sel =>
      sel.getAttribute('aria-label') ||
      (sel.id && document.querySelector(`label[for="${sel.id}"]`)?.textContent) ||
      sel.closest('.fl,.xrow')?.querySelector('span,.xl,label')?.textContent ||
      '';
    function sync(sel) {
      const b = sel._pick;
      if (!b) return;
      const o = sel.options[IDX.get.call(sel)];
      b.classList.toggle('two', face(b.querySelector('span'), o));
      b.disabled = sel.disabled;
    }
    function enhance(sel) {
      if (!document?.body || sel._pick || sel.multiple || sel.hasAttribute('data-native')) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
      b.innerHTML = '<span></span>' + CHEV;
      b.setAttribute('aria-haspopup', 'listbox');
      const l = label(sel).trim();
      if (l) b.setAttribute('aria-label', l);
      if (sel.id) b.dataset.for = sel.id;
      sel._pick = b;
      sel.classList.add('picked');
      sel.after(b);
      // the app sets .value directly in places (quick buttons, forms): keep the button's text in step
      sel.addEventListener('change', () => sync(sel));
      new MutationObserver(() => sync(sel)).observe(sel, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled', 'selected']
      });
      b.addEventListener('click', e => {
        e.stopPropagation();
        open(sel);
      });
      sync(sel);
    }
    function scan(root) {
      if (root.nodeType !== 1) return;
      if (root.tagName === 'SELECT') enhance(root);
      else if (root.matches?.(WHEN)) when(root);
      else {
        root.querySelectorAll?.('select').forEach(enhance);
        root.querySelectorAll?.(WHEN).forEach(when);
      }
    }

    // ---------- dates and times
    const WHEN = 'input[type=date],input[type=time]';
    const RAW = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    const loc = () => window.I18N?.loc || 'el-GR',
      pad = n => String(n).padStart(2, '0'),
      iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      day = v => new Date(v + 'T12:00:00'),
      caps = s =>
        s
          .toLocaleUpperCase(loc())
          .normalize('NFD')
          .replace(/[\u0301\u0300\u0342]/g, '')
          .normalize('NFC');
    function shown(inp) {
      const v = RAW.get.call(inp),
        b = inp._pick.querySelector('span');
      b.textContent = !v
        ? inp.getAttribute('type') === 'date'
          ? tr('Διάλεξε μέρα')
          : tr('Διάλεξε ώρα')
        : inp.getAttribute('type') === 'time'
          ? v.slice(0, 5)
          : day(v).toLocaleDateString(loc(), {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'});
      b.classList.toggle('none', !v);
      inp._pick.disabled = inp.disabled;
    }
    function when(inp) {
      if (inp._pick) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick when';
      b.innerHTML =
        '<span></span>' +
        (inp.getAttribute('type') === 'date'
          ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/></svg>'
          : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg>');
      b.setAttribute('aria-haspopup', 'dialog');
      const l = label(inp).trim();
      if (l) b.setAttribute('aria-label', l);
      inp._pick = b;
      inp.classList.add('picked');
      inp.after(b);
      Object.defineProperty(inp, 'value', {
        configurable: true,
        get() {
          return RAW.get.call(this);
        },
        set(v) {
          RAW.set.call(this, v);
          shown(this);
        }
      });
      inp.focus = () => b.focus();
      inp.addEventListener('change', () => shown(inp));
      new MutationObserver(() => shown(inp)).observe(inp, {attributes: true, attributeFilter: ['disabled', 'value']});
      const go = e => {
        e.preventDefault();
        e.stopPropagation();
        (inp.getAttribute('type') === 'date' ? calendar : clock)(inp);
      };
      b.addEventListener('click', go);
      inp.addEventListener('click', go); // its label was tapped
      shown(inp);
    }
    function put(inp, v) {
      if (v !== RAW.get.call(inp)) {
        inp.value = v;
        inp.dispatchEvent(new Event('input', {bubbles: true}));
        inp.dispatchEvent(new Event('change', {bubbles: true}));
      }
      close();
    }
    function calendar(inp) {
      const v = RAW.get.call(inp),
        now = iso(TCClock.realDate()),
        min = inp.min || '',
        max = inp.max || '',
        a = day(v && v < now ? v : now),
        wd = Array.from({length: 7}, (_, i) =>
          caps(new Date(2024, 0, 1 + i, 12).toLocaleDateString(loc(), {weekday: 'short'}).slice(0, 3))
        );
      let h = '';
      const M = new Date(a.getFullYear(), a.getMonth() - (min && min >= now ? 0 : 1), 1, 12);
      for (let k = 0; k < 30; k++) {
        const y = M.getFullYear(),
          m = M.getMonth(),
          skip = (new Date(y, m, 1, 12).getDay() + 6) % 7,
          n = new Date(y, m + 1, 0, 12).getDate();
        h += `<section data-m="${y}-${pad(m + 1)}"><h4>${caps(new Date(y, m, 1, 12).toLocaleDateString(loc(), {month: 'long', year: 'numeric'}))}</h4><div class="cgrid">`;
        for (let d = 1; d <= n; d++) {
          const x = `${y}-${pad(m + 1)}-${pad(d)}`;
          h += `<button type="button" data-day="${x}"${d === 1 && skip ? ` style="grid-column:${skip + 1}"` : ''}${x === now ? ' class="now"' : ''}${x === v ? ' aria-pressed="true"' : ''}${(min && x < min) || (max && x > max) ? ' disabled' : ''}>${d}</button>`;
        }
        h += '</div></section>';
        M.setMonth(m + 1);
      }
      frame(
        inp,
        `<div class="cwd" aria-hidden="true">${wd.map(w => `<span>${w}</span>`).join('')}</div><div class="cal">${h}</div>`
      );
      sheet.addEventListener('click', e => {
        const b = e.target.closest('[data-day]');
        if (b) put(inp, b.dataset.day);
      });
      const box = sheet.querySelector('.cal'),
        at = sheet.querySelector(`[data-m="${(v || now).slice(0, 7)}"]`);
      if (at) box.scrollTop = at.offsetTop - box.offsetTop;
    }
    // two wheels, hours and minutes, that go round without an end; the time is what stands between the two lines
    function clock(inp) {
      const v = RAW.get.call(inp),
        T = (v || '09:00').split(':').map(Number),
        MAX = [24, 60],
        name = [tr('Ώρα'), tr('Λεπτά')],
        n3 = n => Array.from({length: n * 3}, (_, i) => i % n);
      const wheel = k =>
        `<div class="whl" data-w="${k}" role="spinbutton" tabindex="0" aria-label="${name[k]}" aria-valuemin="0" aria-valuemax="${MAX[k] - 1}"><ul>${n3(
          MAX[k]
        )
          .map(x => `<li data-${'hm'[k]}="${x}">${pad(x)}</li>`)
          .join('')}</ul></div>`;
      frame(
        inp,
        `<div class="clk"><div class="whls">${wheel(0)}<i aria-hidden="true">:</i>${wheel(1)}</div>
        <div class="btns">${v ? `<button type="button" class="btn" data-no>${tr('Χωρίς ώρα')}</button>` : ''}<button type="button" class="btn pri" data-ok>${tr('Έτοιμο')}</button></div></div>`
      );
      [...sheet.querySelectorAll('.whl')].forEach((w, k) => {
        const n = MAX[k],
          L = w.querySelectorAll('li');
        let goal = -1, // a number was tapped: the ones that pass on the way do not count
          at = -1,
          still;
        const row = () => w.scrollHeight / (n * 3 + 4) || 1, // (two empty rows above and below)
          show = i => {
            if (i === at) return;
            L[at]?.classList.remove('on');
            L[(at = i)].classList.add('on');
            T[k] = i % n;
            w.setAttribute('aria-valuenow', T[k]);
            w.setAttribute('aria-valuetext', pad(T[k]));
          },
          go = (i, soft) => {
            goal = soft ? i : -1;
            show(i);
            w.scrollTo?.({top: i * row(), behavior: soft ? 'smooth' : 'instant'});
          };
        w.addEventListener('scroll', () => {
          const i = Math.min(n * 3 - 1, Math.max(0, Math.round(w.scrollTop / row())));
          if (goal < 0) show(i);
          clearTimeout(still);
          still = setTimeout(() => {
            // it has stopped: back to the same number of the middle round, so there is always more on both sides
            if (at < n || at >= 2 * n) go(n + (at % n));
            goal = -1;
          }, 140);
        });
        ['pointerdown', 'wheel'].forEach(t => w.addEventListener(t, () => (goal = -1), {passive: true}));
        w.addEventListener('click', e => {
          const i = [...L].indexOf(e.target.closest('li'));
          if (i >= 0) go(i, true);
        });
        w.addEventListener('keydown', e => {
          const d = {ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5}[e.key];
          if (!d) return;
          e.preventDefault();
          go(n + ((T[k] + d + n) % n));
        });
        go(n + T[k]);
      });
      sheet.addEventListener('click', e => {
        const d = e.target.closest('button')?.dataset;
        if (d && 'ok' in d) put(inp, T.map(pad).join(':'));
        else if (d && 'no' in d) put(inp, '');
      });
    }
    // the sheet itself: what it is for, a close button, what is inside
    function frame(ctl, inner) {
      close(true);
      const l = label(ctl).trim();
      sheet = document.createElement('div');
      sheet.className = 'psheet';
      sheet.innerHTML = `<div class="pback" data-pclose></div><div class="pbox" role="dialog">
      <div class="phead"><b></b><button type="button" class="px" data-pclose aria-label="${tr('Κλείσιμο')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${inner}</div>`;
      sheet.querySelector('.phead b').textContent = l;
      sheet.querySelector('.pbox').setAttribute('aria-label', l);
      sheet.addEventListener('click', e => {
        if (e.target.closest('[data-pclose]')) close();
      });
      document.body.appendChild(sheet);
      document.body.classList.add('noscroll');
      sheet._sel = ctl;
      ctl._pick?.setAttribute('aria-expanded', 'true');
      history.pushState({pick: 1}, '');
      const me = sheet;
      requestAnimationFrame(() => me.classList.add('on'));
    }
    function open(sel) {
      const opts = [...sel.options],
        cur = IDX.get.call(sel),
        long = opts.length > 14;
      frame(
        sel,
        `${long ? `<div class="psearch"><input type="search" placeholder="${tr('Αναζήτηση')}" aria-label="${tr('Αναζήτηση')}" autocomplete="off" spellcheck="false"></div>` : ''}<ul class="plist" role="listbox"></ul>`
      );
      const ul = sheet.querySelector('.plist');
      opts.forEach((o, i) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === cur));
        li.innerHTML = `<button type="button" ${o.disabled ? 'disabled' : ''}><span></span><i aria-hidden="true"></i></button>`;
        li.classList.toggle('two', face(li.querySelector('span'), o));
        li.dataset.q = (o.textContent + ' ' + o.value).toLowerCase();
        li.querySelector('button').onclick = () => {
          if (i !== IDX.get.call(sel)) {
            IDX.set.call(sel, i);
            sync(sel);
            sel.dispatchEvent(new Event('input', {bubbles: true}));
            sel.dispatchEvent(new Event('change', {bubbles: true}));
          }
          close();
        };
        ul.appendChild(li);
      });
      const q = sheet.querySelector('.psearch input');
      if (q)
        q.addEventListener('input', () => {
          const s = q.value.trim().toLowerCase();
          ul.querySelectorAll('li').forEach(li => {
            li.hidden = !!s && !li.dataset.q.includes(s);
          });
        });
      const on = ul.querySelector('[aria-selected=true]');
      if (on) ul.scrollTop = Math.max(0, on.offsetTop - ul.clientHeight / 2 + on.offsetHeight / 2);
    }
    function close(silent) {
      if (!sheet) return;
      const s = sheet;
      sheet = null;
      document.body.classList.remove('noscroll');
      s.classList.remove('on');
      s.classList.add('off');
      setTimeout(() => s.remove(), 220);
      s._sel?._pick?.setAttribute('aria-expanded', 'false');
      if (!silent && history.state?.pick) history.back();
    }
    addEventListener('popstate', () => {
      if (sheet) {
        const s = sheet;
        sheet = null;
        s._sel?._pick?.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('noscroll');
        s.classList.add('off');
        setTimeout(() => s.remove(), 220);
      }
    });
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && sheet) close();
    });
    return {
      init(api) {
        A = api;
        scan(document.body);
        new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(scan))).observe(document.body, {
          childList: true,
          subtree: true
        });
      },
      _test: {open, close, isOpen: () => !!sheet}
    };
  })()
);

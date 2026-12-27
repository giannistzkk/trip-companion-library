/* Trip Companion — the AI engine (window.TCAI.run), used by every AI feature through A.gemini().
   Three free providers with the user's own keys: Google Gemini, OpenRouter (free models), Groq (short questions).
   · Model names change often: the list comes from config.json in the library repo («ai»), and Gemini's own model list
     (once a day, with the user's key) removes the retired ones and adds new «flash» models.
   · Racing: when the first model has not started to answer after a few seconds, the next one starts beside it; the first
     complete answer wins and the others stop. An error moves on at once.
   · Memory: a busy model rests 90″, one over its limit rests as long as the service says (tc.aicool), so the next
     question goes straight to a model that works.
   · Without a key: quick() sends small questions to free services that ask for none (list: config.json «ai.free»), after the
     traveller said yes once (allow()); personal details are taken out first. Whole trips and photos still need a key.
   · #aikeys: the keys, and a test that shows which models answer now. */
(() => {
  const tr = window.I18N ? I18N.t : s => s;
  const MODELS = {
    gemini: [
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.6-flash',
      'gemini-3.1-flash-lite',
      'gemini-flash-latest'
    ],
    openrouter: ['z-ai/glm-5.3:free', 'google/gemma-4-31b-it:free', 'openrouter/free'],
    groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']
  };
  const VISION = /^google\/gemma|^openrouter\/free|^gemini/;
  const GROQ_TPM = 7600; // free tier: 8000 tokens a minute, question and answer together
  const NAMES = {gemini: 'Gemini', openrouter: 'OpenRouter', groq: 'Groq'};
  const T = {hedge: 6000, first: 40000, stall: 20000, total: 150000, pause: 4000};
  const S = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {}
    }
  };
  const key = p => (window.TCKeys ? TCKeys.get(p) : S.get('tc.' + p, ''));
  const hasKey = () => !!(key('gemini') || key('openrouter') || key('groq'));
  const base = p =>
    ({
      gemini: 'https://generativelanguage.googleapis.com/v1beta',
      openrouter: 'https://openrouter.ai/api/v1',
      groq: 'https://api.groq.com/openai/v1'
    })[p];
  const list = p => {
    const r = window.TCCfg?.cfg?.()?.ai?.[p];
    return Array.isArray(r) && r.length ? r.filter(x => typeof x === 'string') : MODELS[p];
  };

  // ---------- which models exist (Gemini tells us, once a day)
  async function discover() {
    const k = key('gemini'),
      c = S.get('tc.aimodels', null);
    if (!k || (c && TCClock.real() - c.ts < 864e5)) return;
    try {
      const r = await fetch(base('gemini') + '/models?pageSize=200', {headers: {'x-goog-api-key': k}});
      if (!r.ok) return;
      const L = ((await r.json()).models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => m.name.replace(/^models\//, ''));
      if (L.length) S.set('tc.aimodels', {ts: TCClock.real(), list: L});
    } catch (e) {}
  }
  const ver = m => parseFloat((/^gemini-(\d+(?:\.\d+)?)/.exec(m) || [])[1] || 0);
  function geminiModels() {
    const L = S.get('tc.aimodels', null)?.list,
      want = list('gemini');
    if (!L) return want;
    const known = want.filter(m => L.includes(m)),
      extra = L.filter(m => /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(m) && ver(m) >= 3 && !want.includes(m)).sort(
        (a, b) => ver(b) - ver(a)
      );
    const out = [...known, ...extra];
    return out.length ? out : want;
  }

  // ---------- models that need a rest
  const cool = () => {
    const c = S.get('tc.aicool', {}),
      now = TCClock.real();
    Object.keys(c).forEach(k => {
      if (c[k] < now) delete c[k];
    });
    return c;
  };
  const rest = (c, ms) => {
    const x = cool();
    x[c.p + '|' + c.m] = TCClock.real() + ms;
    S.set('tc.aicool', x);
  };

  // ---------- one request
  const tokens = s => {
    const a = (s.match(/[\x00-\x7f]/g) || []).length;
    return Math.ceil(a / 4 + (s.length - a) / 2);
  };
  const turns = (prompt, o) => o.contents || [{role: 'user', parts: [{text: prompt}]}];
  const inline = p => p.inlineData || p.inline_data;
  const hasImage = C => C.some(c => (c.parts || []).some(inline));
  const err = (msg, kind, x) => Object.assign(new Error(msg), {kind}, x);

  function request(c, prompt, o, plain) {
    const C = turns(prompt, o);
    if (c.p === 'gemini') {
      const lite = /lite/.test(c.m);
      return [
        `${base('gemini')}/models/${c.m}:streamGenerateContent?alt=sse`,
        {'Content-Type': 'application/json', 'x-goog-api-key': key('gemini')},
        {
          contents: C,
          ...(o.system ? {systemInstruction: {parts: [{text: o.system}]}} : {}),
          generationConfig: {
            responseMimeType: 'application/json',
            ...(plain ? {} : {thinkingConfig: {thinkingLevel: o.think || (lite ? 'minimal' : 'low')}})
          }
        }
      ];
    }
    const messages = [
      ...(o.system ? [{role: 'system', content: o.system}] : []),
      ...C.map(x => {
        const parts = x.parts || [],
          text = parts
            .filter(p => p.text)
            .map(p => p.text)
            .join('\n');
        return {
          role: x.role === 'model' ? 'assistant' : 'user',
          content: parts.some(inline)
            ? [
                {type: 'text', text: text || 'Answer in JSON.'},
                ...parts.filter(inline).map(p => {
                  const d = inline(p);
                  return {type: 'image_url', image_url: {url: `data:${d.mimeType || d.mime_type};base64,${d.data}`}};
                })
              ]
            : text
        };
      })
    ];
    if (!/json/i.test(JSON.stringify(messages).slice(0, 2e5)))
      messages.push({role: 'user', content: 'Answer in JSON.'});
    return [
      base(c.p) + '/chat/completions',
      {'Content-Type': 'application/json', Authorization: 'Bearer ' + key(c.p)},
      {
        model: c.m,
        messages,
        stream: true,
        ...(plain ? {} : {response_format: {type: 'json_object'}}),
        ...(c.p === 'groq'
          ? {reasoning_effort: 'low', max_completion_tokens: Math.min(4000, GROQ_TPM - c.size)}
          : {max_tokens: 16000})
      }
    ];
  }
  // what went wrong, and how long this model should rest
  async function problem(c, r) {
    const j = await r.json().catch(() => ({})),
      e = (Array.isArray(j) ? j[0] : j)?.error || {},
      msg = String(e.message || ''),
      raw = JSON.stringify(e);
    if (r.status === 401 || /API key not valid|API_KEY_INVALID|invalid api key/i.test(raw))
      return err(`${tr('Το κλειδί δεν δουλεύει')}: ${NAMES[c.p]}.`, 'key');
    if (r.status === 404 || (r.status === 400 && /decommission|not found|no longer/i.test(msg))) {
      rest(c, 864e5);
      return err(msg, 'gone');
    }
    if (r.status === 429 || r.status === 402 || e.status === 'RESOURCE_EXHAUSTED') {
      const d = /"retryDelay":"(\d+(?:\.\d+)?)s"/.exec(raw) || /try again in (\d+(?:\.\d+)?)s/i.exec(msg),
        day = /PerDay|per day|per-day|limit: 0\b/i.test(raw),
        after = +(r.headers?.get?.('retry-after') || 0);
      const ms = day ? 6 * 3600e3 : Math.min(3600, Math.max(15, d ? +d[1] : after || 60)) * 1000;
      rest(c, ms);
      return err(msg, day ? 'day' : 'limit');
    }
    if (r.status === 413) return err(msg, 'big');
    if (r.status >= 500 || r.status === 408 || /overload|unavailable/i.test(msg)) {
      rest(c, 90e3);
      return err(msg, 'load');
    }
    return err(`${NAMES[c.p]}: ${msg || 'HTTP ' + r.status}`, r.status === 400 ? 'bad' : 'other');
  }
  async function call(c, prompt, o, ac, onBytes) {
    let to,
      why = '';
    const arm = ms => {
      clearTimeout(to);
      to = setTimeout(() => {
        why = 'slow';
        ac.abort();
      }, ms);
    };
    arm(T.first);
    try {
      let r;
      for (const plain of [false, true]) {
        const [url, headers, body] = request(c, prompt, o, plain);
        r = await fetch(url, {method: 'POST', signal: ac.signal, headers, body: JSON.stringify(body)});
        if (r.ok) break;
        const p = await problem(c, r);
        // an option this model does not know: once more without it
        if (p.kind !== 'bad' || plain) throw p;
      }
      let out = '',
        reason = '';
      const take = j => {
        if (j.error) throw err(String(j.error.message || ''), 'load');
        const g = j.candidates?.[0],
          x = j.choices?.[0];
        reason = g?.finishReason || x?.finish_reason || reason;
        out += g
          ? (g.content?.parts || [])
              .filter(p => !p.thought)
              .map(p => p.text || '')
              .join('')
          : x?.delta?.content || x?.message?.content || '';
      };
      if (r.body?.getReader) {
        const rd = r.body.getReader(),
          dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const {done, value} = await rd.read();
          buf += done ? '\n' : dec.decode(value, {stream: true});
          let k;
          while ((k = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, k).trim();
            buf = buf.slice(k + 1);
            if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
            let j;
            try {
              j = JSON.parse(line.slice(5));
            } catch (e) {
              continue;
            }
            take(j);
            arm(T.stall);
            onBytes(out.length);
          }
          if (done) break;
        }
      } else {
        const j = await r.json();
        (Array.isArray(j) ? j : [j]).forEach(take);
      }
      out = out.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '').trim();
      if (!out)
        throw err(
          reason === 'SAFETY' || reason === 'content_filter'
            ? tr('Το AI δεν απάντησε σε αυτό το κείμενο.')
            : tr('Το AI δεν έδωσε απάντηση. Δοκίμασε ξανά.'),
          'empty'
        );
      let whole = true;
      try {
        JSON.parse(out);
      } catch (e) {
        whole = false;
      }
      if (!whole) throw err(tr('Η απάντηση του AI κόπηκε στη μέση.'), 'cut', {text: out});
      return out;
    } catch (e) {
      if (e.kind) throw e;
      if (e.name === 'AbortError') {
        if (why === 'slow') rest(c, 120e3);
        throw err(tr('Το AI άργησε πολύ να απαντήσει.'), why || 'stopped');
      }
      throw err(tr('Δεν υπάρχει σύνδεση με το AI.'), 'net');
    } finally {
      clearTimeout(to);
    }
  }

  // ---------- who is asked, in what order
  function candidates(prompt, o) {
    const C = turns(prompt, o),
      img = hasImage(C),
      size = tokens((o.system || '') + C.map(c => (c.parts || []).map(p => p.text || '').join('\n')).join('\n'));
    const of = (p, L) => (key(p) ? L.map(m => ({p, m, size})) : []);
    let G = of('gemini', geminiModels());
    // short answers: the light model first (faster, much higher free limits); a whole trip: the stronger one first
    if (!o.stream) G = [...G.filter(c => /lite/.test(c.m)), ...G.filter(c => !/lite/.test(c.m))];
    const R = of('openrouter', list('openrouter')).filter(c => !img || VISION.test(c.m)),
      Q = img || o.stream || size + 1200 > GROQ_TPM ? [] : of('groq', list('groq'));
    // one of each provider first: when a whole service is busy, its other models usually are too
    const out = [],
      rows = [G, Q, R];
    for (let i = 0; rows.some(r => r[i]); i++) rows.forEach(r => r[i] && out.push(r[i]));
    const c = cool(),
      free = out.filter(x => !c[x.p + '|' + x.m]);
    if (free.length) return free;
    // everything rests: the ones that come back first
    return out.sort((a, b) => c[a.p + '|' + a.m] - c[b.p + '|' + b.m]).slice(0, 4);
  }

  function race(L, prompt, o) {
    return new Promise((res, rej) => {
      const run = new Map(),
        fails = [];
      let i = 0,
        done = false,
        hedge,
        best = 0;
      const finish = (f, v) => {
        if (done) return;
        done = true;
        clearTimeout(hedge);
        clearTimeout(cap);
        run.forEach(ac => ac.abort());
        f(v);
      };
      const cap = setTimeout(() => finish(rej, fails), T.total);
      const later = () => {
        clearTimeout(hedge);
        // (a long job sends many questions: there a second model starts only when the first is really late)
        if (i < L.length && run.size < (o.solo ? 2 : 3)) hedge = setTimeout(next, o.solo ? 25000 : T.hedge);
      };
      function next() {
        if (done) return;
        if (i >= L.length) {
          if (!run.size) finish(rej, fails);
          return;
        }
        const c = L[i++],
          ac = new AbortController();
        run.set(c, ac);
        o.onModel?.(`${NAMES[c.p]} · ${c.m.replace(/^.*\//, '').replace(/^gemini-|:free$/g, '')}`);
        call(c, prompt, o, ac, n => {
          if (!run.size || done) return;
          clearTimeout(hedge); // somebody is writing: no need for one more
          if (n > best) {
            best = n;
            o.onProgress?.(n, c.m);
          }
        }).then(
          text => {
            S.set('tc.ailast', {p: c.p, m: c.m, ts: TCClock.real()});
            finish(res, text);
          },
          e => {
            run.delete(c);
            if (done) return;
            fails.push({c, e});
            window.TCLog?.log('ai', `${c.m}: ${e.kind} ${String(e.message).slice(0, 120)}`);
            if (e.kind === 'key') for (let k = L.length - 1; k >= i; k--) if (L[k].p === c.p) L.splice(k, 1);
            if (e.kind === 'net' && navigator.onLine === false) return finish(rej, fails);
            next();
          }
        );
        later();
      }
      next();
    });
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function explain(fails) {
    const k = fails.map(f => f.e.kind);
    const bad = fails.find(f => f.e.kind === 'key');
    if (bad && k.every(x => x === 'key')) return Object.assign(new Error(bad.e.message), {fatal: true, kind: 'key'});
    if (k.length && k.every(x => x === 'net'))
      return Object.assign(new Error(tr('Δεν υπάρχει σύνδεση με το AI.')), {kind: 'net'});
    const real = fails.find(f => ['bad', 'other', 'empty'].includes(f.e.kind));
    if (real && !k.some(x => ['load', 'limit', 'day', 'slow'].includes(x)))
      return Object.assign(new Error(real.e.message), {kind: 'other'});
    const m =
      k.length && k.every(x => ['day', 'limit'].includes(x))
        ? tr('Έφτασες το δωρεάν όριο του AI για τώρα.')
        : tr('Όλα τα δωρεάν AI έχουν φόρτο αυτή τη στιγμή.');
    return Object.assign(new Error(m + ' ' + tr('Δοκίμασε ξανά σε λίγα λεπτά.')), {kind: 'busy'});
  }
  async function run(prompt, o = {}) {
    if (!hasKey()) throw Object.assign(new Error(tr('Βάλε πρώτα ένα δωρεάν κλειδί AI.')), {fatal: true, kind: 'nokey'});
    if (navigator.onLine === false) throw Object.assign(new Error(tr('Δεν υπάρχει σύνδεση με το AI.')), {kind: 'net'});
    discover();
    let all = [];
    for (let round = 0; round < 2; round++) {
      if (round) {
        o.onRetry?.(round);
        await wait(T.pause);
      }
      const L = candidates(prompt, o);
      if (!L.length)
        throw Object.assign(new Error(tr('Για φωτογραφίες χρειάζεται κλειδί Gemini ή OpenRouter.')), {kind: 'nokey'});
      try {
        return await race(L, prompt, o);
      } catch (fails) {
        if (!Array.isArray(fails)) throw fails;
        all = all.concat(fails);
        const cut = all.find(f => f.e.kind === 'cut');
        // not JSON but still an answer: better than nothing for a chat (a cut trip is refused by the importer)
        if (cut && !o.stream) return cut.e.text;
        if (!fails.some(f => ['load', 'limit', 'slow', 'net', 'cut', 'gone'].includes(f.e.kind))) break;
        if (navigator.onLine === false) break;
      }
    }
    throw explain(all);
  }
  // asks every model one tiny question, for the test on #aikeys
  let testing = false;
  async function test(onRow) {
    await discover();
    const L = [
      ...(key('gemini') ? geminiModels().map(m => ({p: 'gemini', m, size: 20})) : []),
      ...(key('openrouter') ? list('openrouter').map(m => ({p: 'openrouter', m, size: 20})) : []),
      ...(key('groq') ? list('groq').map(m => ({p: 'groq', m, size: 20})) : [])
    ];
    const rows = L.map(c => ({c}));
    onRow(rows);
    await Promise.all(
      rows.map(async r => {
        const t0 = TCClock.real(),
          ac = new AbortController(),
          to = setTimeout(() => ac.abort(), 25000);
        try {
          await call(r.c, 'Reply with this JSON only: {"ok":true}', {}, ac, () => {});
          r.ms = TCClock.real() - t0;
          const x = cool();
          delete x[r.c.p + '|' + r.c.m];
          S.set('tc.aicool', x);
        } catch (e) {
          r.kind = e.kind === 'stopped' ? 'slow' : e.kind;
        }
        clearTimeout(to);
        onRow(rows);
      })
    );
    return rows;
  }
  // ---------- without a key
  const KILO = 'https://api.kilo.ai/api/gateway/chat/completions',
    OVH = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions';
  const FREE = [
    {url: KILO, model: 'upstage/solar-mini-4-5-free', use: 'json', body: {reasoning: {enabled: false}}},
    {url: KILO, model: 'reflection/beam-contributor', use: 'chat'},
    {url: KILO, model: 'openrouter/free', use: 'json chat', body: {reasoning: {enabled: false}}},
    {url: OVH, model: 'Qwen3.8-27B', use: 'json chat', max: 500, body: {reasoning_effort: 'none'}}
  ];
  const freeList = use => {
    const r = window.TCCfg?.cfg?.()?.ai?.free;
    return (Array.isArray(r) && r.length ? r : FREE).filter(
      x => /^https:\/\//.test(x?.url) && typeof x.model === 'string' && String(x.use || '').includes(use)
    );
  };
  // nothing that says who is asking: addresses of people, phones, links, booking codes, PINs and passwords (f-codes.js)
  const strip = s =>
    (window.TCCodes ? TCCodes.hide(String(s)) : String(s))
      .replace(/\S+@\S+\.\S+/g, '…')
      .replace(/https?:\/\/\S+/g, '…')
      .replace(/(?<![\d-])\+?\d(?:[ ()]?\d){8,}/g, '…')
      .replace(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,}\b/g, '…');
  async function free(c, messages, ac, json) {
    const r = await fetch(c.url, {
      method: 'POST',
      signal: ac.signal,
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        model: c.model,
        messages,
        max_tokens: c.max || 2500,
        ...(json ? {response_format: {type: 'json_object'}} : {}),
        ...(c.body || {})
      })
    });
    const f = {p: 'free', m: c.model};
    if (!r.ok) {
      const after = +(r.headers?.get?.('retry-after') || 0);
      rest(f, r.status === 404 ? 864e5 : r.status === 429 ? Math.min(3600, after || 300) * 1000 : 120e3);
      throw err('HTTP ' + r.status, r.status === 429 ? 'limit' : 'load');
    }
    const j = await r.json(),
      out = String(j.choices?.[0]?.message?.content || '')
        .replace(/<think>[\s\S]*?<\/think>/g, '')
        .replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')
        .trim();
    if (!out) throw err('empty', 'empty');
    if (json) JSON.parse(out.replace(/^[^{]*/, '').replace(/[^}]*$/, ''));
    return out;
  }
  const canQuick = () => hasKey() || S.get('tc.aifree', null) === true;
  // may the words go to a free service? asked once; «no» can be changed in the settings (#aikeys)
  let asking = null; // two screens may ask at once: one question
  // plan: the whole plan goes too (a change of the trip). Whoever said yes before the question named the plan is asked once more
  const allow = plan => (asking = asking || ask(plan === true).finally(() => (asking = null)));
  async function ask(plan) {
    const old = S.get('tc.aifree', null) === true,
      said = S.get('tc.aiplan', null);
    if (hasKey() || (old && (!plan || said === true))) return true;
    if (S.get('tc.aifree', null) === false || !A || (old && said === false)) return false;
    const r = await A.choose(
      tr('Να βοηθήσει το AI;'),
      tr(
        'Δωρεάν και χωρίς κλειδί. Όσα γράφεις εδώ και το πρόγραμμά σου (μέρες, πόλεις, στάσεις, ώρες) πηγαίνουν σε εξωτερική υπηρεσία AI (Kilo ή OVHcloud), που μπορεί να τα κρατήσει. Μη γράφεις προσωπικά στοιχεία. Ονόματα, τηλέφωνα και κωδικούς του ταξιδιού δεν τα στέλνω.'
      ),
      [
        ['yes', tr('Ναι, βοήθησέ με')],
        ['no', tr('Όχι, χωρίς AI')]
      ]
    );
    if (r) {
      S.set('tc.aiplan', r === 'yes');
      if (!old) S.set('tc.aifree', r === 'yes');
    }
    return r === 'yes';
  }
  // one small question. o: {json, system, turns: [{role, content}]}
  async function quick(prompt, o = {}) {
    if (hasKey())
      return run(prompt, {
        ...(o.system ? {system: o.system + (o.json ? '' : '\nAnswer ONLY with JSON: {"reply": "…"}')} : {}),
        ...(o.turns
          ? {contents: o.turns.map(t => ({role: t.role === 'user' ? 'user' : 'model', parts: [{text: t.content}]}))}
          : {})
      });
    if (!canQuick()) throw err(tr('Βάλε πρώτα ένα δωρεάν κλειδί AI.'), 'nokey');
    if (navigator.onLine === false) throw err(tr('Δεν υπάρχει σύνδεση με το AI.'), 'net');
    const M = [
      ...(o.system ? [{role: 'system', content: strip(o.system)}] : []),
      ...(o.turns || [{role: 'user', content: prompt}]).map(t => ({role: t.role, content: strip(t.content)}))
    ];
    const c = cool(),
      L = freeList(o.json ? 'json' : 'chat').filter(x => !c['free|' + x.model]);
    return new Promise((res, rej) => {
      const run = new Set();
      let i = 0,
        done = false,
        hedge;
      const end = (f, v) => {
        if (done) return;
        done = true;
        clearTimeout(hedge);
        clearTimeout(cap);
        run.forEach(ac => ac.abort());
        f(v);
      };
      const busy = () =>
        end(rej, err(tr('Το δωρεάν AI έχει φόρτο αυτή τη στιγμή.') + ' ' + tr('Δοκίμασε ξανά σε λίγα λεπτά.'), 'busy'));
      const cap = setTimeout(busy, 45000);
      const next = () => {
        clearTimeout(hedge);
        if (done) return;
        if (i >= L.length) return run.size ? 0 : busy();
        const x = L[i++],
          ac = new AbortController();
        run.add(ac);
        free(x, M, ac, o.json).then(
          t => end(res, t),
          e => {
            run.delete(ac);
            if (done) return;
            window.TCLog?.log('ai', `${x.model}: ${String(e.message).slice(0, 120)}`);
            next();
          }
        );
        hedge = setTimeout(next, 9000);
      };
      next();
    });
  }
  window.TCAI = {
    quick,
    canQuick,
    allow,
    strip,
    run,
    hasKey,
    key,
    test,
    NAMES,
    _test: {candidates, cool, T, MODELS, geminiModels, tokens, FREE}
  };

  // ---------- #aikeys
  let A,
    rows = null;
  const PROV = () => [
    [
      'gemini',
      tr('Της Google. Το πιο δυνατό δωρεάν· φτιάχνει ολόκληρα ταξίδια και διαβάζει φωτογραφίες.'),
      'https://aistudio.google.com/apikey',
      'AIza…'
    ],
    [
      'openrouter',
      tr('Πολλά δωρεάν μοντέλα μαζί. Απαντά όταν το Gemini έχει φόρτο.'),
      'https://openrouter.ai/settings/keys',
      'sk-or-…'
    ],
    ['groq', tr('Πολύ γρήγορο, για σύντομες ερωτήσεις.'), 'https://console.groq.com/keys', 'gsk_…']
  ];
  const WORD = k =>
    ({
      load: tr('φόρτος'),
      limit: tr('όριο λεπτού'),
      day: tr('όριο μέρας'),
      slow: tr('αργεί'),
      gone: tr('δεν υπάρχει πια'),
      key: tr('λάθος κλειδί'),
      net: tr('χωρίς σύνδεση')
    })[k] || tr('δεν απάντησε');
  function render() {
    const el = A.$('#aikeysbody');
    if (!el) return;
    const block = ([p, d, url, ph]) =>
      key(p)
        ? `<div class="aikey on"><h3>${NAMES[p]} <em>${tr('έτοιμο')}</em></h3><p>${d}</p><div class="btns"><button class="btn small" type="button" data-aidel="${p}">${tr('Αφαίρεση')}</button></div></div>`
        : `<div class="aikey"><h3>${NAMES[p]}</h3><p>${d}</p><div class="btns"><a class="btn small" href="${url}" target="_blank" rel="noopener" data-net>1. ${tr('Πάρε κλειδί')}</a></div>
             <form data-aiform="${p}"><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${tr('Κλειδί')} ${NAMES[p]}" placeholder="2. ${tr('Επικόλλησέ το εδώ')} (${ph})"><button class="btn small pri" type="submit">${tr('Αποθήκευση')}</button></form></div>`;
    const [gem, ...more] = PROV();
    el.innerHTML = `<div class="pad"><h3>${tr('Χωρίς κλειδί')}</h3><p class="muted">${tr('Το «βήμα βήμα» και ο βοηθός χρησιμοποιούν ένα δωρεάν AI χωρίς κλειδί. Όσα γράφεις εκεί και το πρόγραμμα του ταξιδιού πηγαίνουν σε εξωτερική υπηρεσία (Kilo ή OVHcloud), που μπορεί να τα κρατήσει.')} <a href="https://kilo.ai/terms" target="_blank" rel="noopener">${tr('Όροι')}</a></p>
      <div class="opts">${[
        [true, tr('Ναι')],
        [false, tr('Όχι')]
      ]
        .map(
          ([v, l]) =>
            `<button type="button" data-aifree="${v}" aria-pressed="${S.get('tc.aifree', null) === v}">${l}</button>`
        )
        .join('')}</div>
      <h3 style="margin-top:22px">${tr('Με δικό σου κλειδί (προαιρετικό)')}</h3><p class="muted">${tr('Πιο δυνατό AI: ολόκληρα ταξίδια με κάθε λεπτομέρεια, αλλαγές στο πρόγραμμα από τον βοηθό, φωτογραφίες.')} ${tr('Ένα κλειδί αρκεί: το Gemini της Google. Δωρεάν, χωρίς κάρτα, μένει μόνο σε αυτό το κινητό.')}</p></div>
    ${block(gem)}
    <details class="aimore" ${more.some(m => key(m[0])) ? 'open' : ''}><summary>${tr('Άλλες υπηρεσίες AI (δεν χρειάζονται)')}</summary>${more.map(block).join('')}</details>
    ${
      hasKey()
        ? `<div class="sec"><h3>${tr('Δουλεύει τώρα;')}</h3>${rows ? `<ul class="svc ait">${rows.map(r => `<li><b>${A.esc(r.c.m.replace(/^.*\//, ''))}</b><span class="${r.ms ? 'ok' : r.kind ? 'no' : ''}">${r.ms ? `✓ ${(r.ms / 1000).toFixed(1)}″` : r.kind ? '✗ ' + WORD(r.kind) : '…'}</span></li>`).join('')}</ul>` : ''}<div class="btns"><button class="btn" type="button" data-act="aitest" data-net>${tr('Δοκίμασε τα μοντέλα')}</button></div><p class="muted">${tr('Αρκεί ένα ✓: η εφαρμογή διαλέγει μόνη της όποιο απαντά πρώτο.')}</p></div>`
        : ''
    }`;
  }
  (window.TCX = window.TCX || []).push({
    init(api) {
      A = api;
      document.addEventListener('submit', async e => {
        const p = e.target.dataset?.aiform;
        if (!p) return;
        e.preventDefault();
        const v = e.target.querySelector('input').value.trim();
        if (!/^[\w-]{20,}$/.test(v)) {
          A.toast(tr('Αυτό δεν μοιάζει με κλειδί.'));
          return;
        }
        await save(p, v);
        A.done(tr('Το κλειδί αποθηκεύτηκε'));
        rows = null;
        render();
      });
    },
    views: {
      aikeys: Object.assign(() => render(), {noTrip: true})
    },
    click(t, ds) {
      if (ds.aifree) {
        S.set('tc.aifree', ds.aifree === 'true');
        S.set('tc.aiplan', ds.aifree === 'true');
        render();
        return true;
      }
      if (ds.aidel) {
        save(ds.aidel, '').then(render);
        rows = null;
        return true;
      }
      if (ds.act === 'aitest') {
        t.disabled = true;
        if (testing) return true;
        testing = true;
        test(r => {
          rows = r;
          render();
        }).finally(() => (testing = false));
        return true;
      }
      return false;
    }
  });
  async function save(p, v) {
    if (window.TCKeys) await TCKeys.set(p, v);
    else S.set('tc.' + p, v);
    S.set('tc.aicool', {});
    localStorage.removeItem('tc.aimodels');
  }
  window.TCAI.save = save;
})();

/* Trip Companion — photos of the places in a day's title.
   Free and keyless: Wikipedia (find the place, its English article) + the article's own photos (Wikimedia Commons).
   Results are remembered in localStorage and the pictures are kept in Cache Storage, so they also show offline. */
window.TCPhotos = (() => {
  const KEY = 'tc.img',
    CACHE = 'tc-img',
    H = {headers: {'Api-User-Agent': 'TripCompanion/1.7 (offline travel app)'}};
  let memo;
  try {
    memo = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    memo = {};
  }
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(memo));
    } catch (e) {}
  };
  const api = (host, p) => `https://${host}/w/api.php?format=json&origin=*&` + new URLSearchParams(p);
  const getJ = async u => {
    const r = await TCNet.fetch(u, H);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  };
  const norm = s =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const BAD =
    /map|karte|carte|flag|flagge|coat|wappen|escudo|logo|locator|lageplan|montage|collage|diagram|plan\b|signature|stamp|banknote/i;

  // "Μαδρίτη → Βαρκελώνη", "Μασσαλία → Νίκαια + Μονακό", "Γκρατς ↔ F1 κατατακτήριες · Freizeit-Ticket"
  function places(title) {
    return String(title || '')
      .replace(/<[^>]+>/g, ' ')
      .split(/\s*(?:→|↔|←|\+|·|,|\/|\||\s–\s|\s-\s|\(|\))\s*/)
      .map(s => s.trim())
      .filter(s => s.length > 1 && !/^\d/.test(s))
      .slice(0, 4);
  }
  // place name → English Wikipedia title (or null when nothing matches it well)
  async function article(name) {
    const greek = /[\u0370-\u03ff]/.test(name);
    const r = await getJ(
      api(greek ? 'el.wikipedia.org' : 'en.wikipedia.org', {
        action: 'query',
        generator: 'search',
        gsrsearch: name,
        gsrlimit: 1,
        prop: 'langlinks',
        lllang: 'en',
        redirects: 1
      })
    );
    const p = Object.values(r.query?.pages || {})[0];
    if (!p) return null;
    const a = norm(name),
      b = norm(p.title);
    if (!(b.startsWith(a.slice(0, 4)) || a.startsWith(b.slice(0, 4)) || b.includes(a))) return null; // a different thing
    return greek ? p.langlinks?.[0]?.['*'] || null : p.title;
  }
  // the article's gallery photos (landscape jpgs, not maps or flags)
  async function photosOf(title) {
    const r = await getJ(
      `https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title.replace(/ /g, '_'))}?redirect=true`
    );
    return (r.items || [])
      .filter(
        i =>
          i.type === 'image' &&
          i.showInGallery !== false &&
          /\.jpe?g$/i.test(i.title) &&
          !BAD.test(i.title) &&
          i.srcset?.length
      )
      .map(i => {
        const s = i.srcset.find(x => x.scale === '1.5x') || i.srcset[i.srcset.length - 1];
        return {
          u: 'https:' + s.src.replace(/^https?:/, ''),
          p: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(i.title.replace(/ /g, '_'))
        };
      })
      .slice(0, 6);
  }
  let chain = Promise.resolve(); // one request at a time: gentle with the free servers
  const queue = f => (chain = chain.then(f, f));
  async function forPlace(name) {
    const k = norm(name);
    if (memo[k]) return memo[k];
    if (!navigator.onLine) return null;
    return queue(async () => {
      if (memo[k]) return memo[k];
      try {
        const t = await article(name);
        memo[k] = t ? await photosOf(t) : [];
        save();
        return memo[k];
      } catch (e) {
        return null;
      }
    });
  }
  // up to n photos for a day: round-robin over the places, so each place gets a picture
  async function forDay(title, fallback, n = 3) {
    let lists = (await Promise.all(places(title).map(forPlace))).filter(l => l && l.length);
    if (!lists.length && fallback)
      lists = (await Promise.all(places(fallback).map(forPlace))).filter(l => l && l.length);
    const out = [];
    for (let i = 0; out.length < n && i < 6; i++)
      lists.forEach(l => {
        if (l[i] && out.length < n) out.push(l[i]);
      });
    return out;
  }
  const known = title => places(title).every(p => memo[norm(p)]);
  // picture bytes: from Cache Storage, else the network (then kept for offline)
  async function src(u) {
    try {
      const c = await caches.open(CACHE);
      let r = await c.match(u);
      if (!r) {
        if (!navigator.onLine) return null;
        r = await TCNet.fetch(u, {mode: 'cors'});
        if (!r.ok) return null;
        await c.put(u, r.clone());
      }
      return URL.createObjectURL(await r.blob());
    } catch (e) {
      return navigator.onLine ? u : null;
    }
  }
  // fill the whole trip in the background (so the photos are there offline too)
  async function prefetch(days) {
    for (const d of days) {
      if (!navigator.onLine) return;
      const list = await forDay(d.title || d.route, d.night);
      for (const x of list) {
        await src(x.u).then(b => b && b.startsWith('blob:') && URL.revokeObjectURL(b));
      }
    }
  }
  return {places, forDay, src, prefetch, known};
})();

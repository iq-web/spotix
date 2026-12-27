/* Spotix: where the music comes from.
   yt = full songs on the artists' own verified channels, in YouTube's own player
   audius = full songs their makers publish for free; radio = live */
'use strict';
const Data = (() => {
  const AUD = 'https://api.audius.co/v1', APP = 'app_name=Spotix';
  const https = u => typeof u === 'string' && /^https:\/\//.test(u) ? u : '';

  /* ---- the catalogue ---- */
  const C = window.CATALOG, REG = { iq: 'عراقي', eg: 'مصري', lb: 'لبناني', gulf: 'خليجي', world: 'عالمي', sy: 'سوري', ma: 'مغاربي', jo: 'أردني', tr: 'تركي', ku: 'كردي' };
  const fromYt = ([v, title, ak, en, mood, shown]) => ({
    id: 'y:' + v, vid: v, src: 'yt', title, en, ak, mood, reg: C.artists[ak][1], artist: shown || C.artists[ak][0], artistId: ak,
    art: `https://i.ytimg.com/vi/${v}/mqdefault.jpg`, big: `https://i.ytimg.com/vi/${v}/hq720.jpg`, dur: 0, bpm: 0, genre: mood, link: 'https://www.youtube.com/watch?v=' + v,
  });
  const cat = C.songs.map(fromYt), byId = new Map(cat.map(t => [t.id, t]));
  const group = new Map(); cat.forEach(t => { const g = group.get(t.ak); g ? g.push(t) : group.set(t.ak, [t]); });
  const artists = Object.entries(C.artists).map(([k, [name, reg, en]]) => ({ k, name, reg, en, songs: group.get(k) || [] })).filter(a => a.songs.length > 1);

  /* any song by its YouTube link: the title comes from YouTube itself */
  const vidOf = s => (/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/.exec(s) || [])[1];
  function keep(t) { if (!byId.has(t.id)) { byId.set(t.id, t); cat.push(t); } return byId.get(t.id); }
  async function byLink(v) {
    if (byId.has('y:' + v)) return byId.get('y:' + v);
    const d = await json('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + v)), who = d.author_name.replace(/ - Topic$/, '');
    return { id: 'y:' + v, vid: v, src: 'yt', title: d.title.replace(/[([][^)\]]*(official|video|audio|lyric|حصري|كليب|فيديو)[^)\]]*[)\]]/gi, '').trim().slice(0, 70) || d.title, en: '', ak: '', mood: '', reg: '', artist: who, artistId: '', art: `https://i.ytimg.com/vi/${v}/mqdefault.jpg`, big: `https://i.ytimg.com/vi/${v}/hq720.jpg`, dur: 0, bpm: 0, genre: '', link: 'https://www.youtube.com/watch?v=' + v };
  }

  const mem = new Map();
  async function json(url) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
    try { const r = await fetch(url, { signal: stop.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(timer); }
  }
  async function tracks(url, map) {
    if (mem.has(url)) return mem.get(url);
    const key = 'sx2:' + url;
    try { const s = JSON.parse(sessionStorage.getItem(key)); if (s && Date.now() - s.t < 18e5) return s.d; } catch {}
    const d = map(await json(url));
    if (d.length) { mem.set(url, d); try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d })); } catch {} }
    return d;
  }

  const fromAudius = t => ({
    id: 'a:' + t.id, src: 'audius', title: t.title, artist: t.user?.name || '', artistId: t.user?.id, art: https(t.artwork?.['150x150']), big: https(t.artwork?.['480x480']),
    dur: t.duration, bpm: t.bpm || 0, key: t.musical_key || '', genre: t.genre || '', dl: !!(t.is_downloadable && t.access?.download !== false && !t.is_download_gated),
    link: t.permalink ? 'https://audius.co' + t.permalink : '', url: `${AUD}/tracks/${t.id}/stream?${APP}`,
  });
  const mapAudius = d => (d.data || []).filter(t => t.is_streamable !== false && !t.is_stream_gated && !t.is_delete && t.duration > 45 && t.duration < 900 && t.artwork).map(fromAudius);

  const fromRadio = s => ({
    id: 'r:' + s.stationuuid, src: 'radio', title: s.name.trim().slice(0, 60), artist: (s.countrycode === 'IQ' ? 'راديو العراق' : s.country || 'راديو') + ' · مباشر',
    art: https(s.favicon), big: https(s.favicon), dur: 0, bpm: 0, genre: 'radio', link: https(s.homepage), url: s.url_resolved,
  });
  const mapRadio = d => { const seen = new Set(); return (d || []).filter(s => !s.hls && https(s.url_resolved) && s.name).filter(s => { const k = s.name.toLowerCase().replace(/\s/g, ''); return !seen.has(k) && seen.add(k); }).map(fromRadio); };
  async function radioApi(path) { let last; for (const h of ['de1', 'de2', 'fi1', 'all']) try { return await tracks(`https://${h}.api.radio-browser.info/json/stations/${path}`, mapRadio); } catch (e) { last = e; } throw last; }

  /* ten seconds of a song for the guessing game only */
  const GAME = { 338596626: 'كاظم الساهر', 1091953119: 'سيف نبيل', 1000638938: 'أصيل هميم', 161709311: 'ماجد المهندس', 930009495: 'رحمة رياض', 591024260: 'محمد السالم', 733870003: 'حاتم العراقي', 15869915: 'عمرو دياب', 14826472: 'نانسي عجرم', 14602059: 'فيروز', 287410418: 'شيرين', 28117976: 'إليسا', 873870494: 'حسين الجسمي', 81179580: 'أم كلثوم' };
  const mapGame = d => (d.results || []).filter(t => t.kind === 'song' && t.previewUrl && GAME[t.artistId]).map(t => ({ id: t.trackId, title: t.trackName, artist: GAME[t.artistId], art: https(t.artworkUrl100).replace('100x100', '400x400'), url: https(t.previewUrl) }));

  const MOODS = [
    { id: 'joy', name: 'فرحان', hue: 85 }, { id: 'love', name: 'رومانسي', hue: 5 }, { id: 'sad', name: 'زعلان', hue: 245 }, { id: 'fire', name: 'متحمس', hue: 40 },
    { id: 'calm', name: 'رايق', hue: 185 }, { id: 'east', name: 'شرقي', hue: 330 }, { id: 'night', name: 'سهران', hue: 285 },
  ];
  const trending = (genre = '', time = 'week', limit = 40) => tracks(`${AUD}/tracks/trending?${APP}&limit=${limit}&time=${time}${genre ? '&genre=' + encodeURIComponent(genre) : ''}`, mapAudius);
  const findFull = (q, limit = 30, more = '') => tracks(`${AUD}/tracks/search?${APP}&limit=${limit}&query=${encodeURIComponent(q)}${more}`, mapAudius);
  return {
    MOODS, REG, vidOf, byLink, keep, cat, artists, byId, trending, findFull,
    mood: async id => ({ calm: () => trending('Lo-Fi', 'month'), fire: () => trending('Trap', 'month'), east: () => findFull('arabic house', 40), night: () => trending('Deep House', 'month') }[id] || (() => cat.filter(t => t.mood === id)))(),
    free: async more => { const got = await Promise.allSettled([trending('', 'allTime', 100), trending('', 'month', 100), ...(more ? [trending('Lo-Fi', 'allTime', 100), trending('Pop', 'allTime', 100), trending('Hip-Hop/Rap', 'allTime', 100), trending('Electronic', 'allTime', 100), findFull('oud', 100, '&only_downloadable=true')] : [])]), seen = new Set(); if (got.every(g => g.status === 'rejected')) throw got[0].reason; return got.flatMap(g => g.value || []).filter(t => t.dl && t.dur > 90 && !seen.has(t.title) && seen.add(t.title)); },
    audiusArtist: id => tracks(`${AUD}/users/${id}/tracks?${APP}&limit=50&sort=plays`, mapAudius),
    one: async id => byId.get(id) || (/^y:[\w-]{11}$/.test(id) ? byLink(id.slice(2)) : id.startsWith('a:') ? mapAudius({ data: [(await json(`${AUD}/tracks/${encodeURIComponent(id.slice(2))}?${APP}`)).data] })[0] : null),
    radios: cc => radioApi(`search?countrycode=${cc}&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=40`),
    findRadios: q => radioApi(`search?name=${encodeURIComponent(q)}&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=12`),
    game: () => tracks(`https://itunes.apple.com/lookup?entity=song&country=sa&limit=12&id=${Object.keys(GAME).join(',')}`, mapGame), gameNames: Object.values(GAME),
  };
})();

/* ---------- downloads: only songs whose makers allow it; they play without a connection ---------- */
const Saved = (() => {
  let db; const urls = new Map();
  const open = () => db ||= new Promise((ok, no) => { const r = indexedDB.open('spotix-saved', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('songs', mode), q = f(t.objectStore('songs')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
  const keep = r => { if (!urls.has(r.id)) urls.set(r.id, { url: URL.createObjectURL(r.file), art: r.cover ? URL.createObjectURL(r.cover) : '', size: r.file.size }); };
  let list = [];
  const busy = new Map();
  return {
    busy, has: id => urls.has(id), url: id => urls.get(id)?.url, size: () => [...urls.values()].reduce((a, u) => a + u.size, 0),
    get list() { return list; },
    async open() { const all = (await run('readonly', s => s.getAll())).sort((a, b) => b.at - a.at); all.forEach(keep); list = all.map(r => ({ ...r.track, art: urls.get(r.id).art || r.track.art, big: urls.get(r.id).art || r.track.big })); },
    async add(t, step) {
      if (urls.has(t.id) || busy.has(t.id)) return; busy.set(t.id, 0);
      try {
        const r = await fetch(t.url); if (!r.ok) throw new Error('HTTP ' + r.status);
        const all = +r.headers.get('content-length') || 0, read = r.body.getReader(), bits = []; let got = 0;
        for (;;) { const { done, value } = await read.read(); if (done) break; bits.push(value); got += value.length; const p = all ? got / all : Math.min(.95, got / 6e6); busy.set(t.id, p); step(p); }
        let cover = null; try { cover = await (await fetch(t.big || t.art)).blob(); } catch {}
        const rec = { id: t.id, track: t, file: new Blob(bits, { type: r.headers.get('content-type') || 'audio/mpeg' }), cover, at: Date.now() };
        await run('readwrite', s => s.put(rec)); keep(rec); list = [{ ...t, art: urls.get(t.id).art || t.art, big: urls.get(t.id).art || t.big }, ...list];
      } finally { busy.delete(t.id); }
    },
    async remove(id) { await run('readwrite', s => s.delete(id)); const u = urls.get(id); if (u) { if (Sound.track?.id !== id) URL.revokeObjectURL(u.url); urls.delete(id); } list = list.filter(t => t.id !== id); },
  };
})();

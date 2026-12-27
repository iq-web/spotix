/* Spotix sense: it learns only inside this browser what the listener likes, understands loose words, and picks what comes next */
'use strict';
const Smart = (() => {
  const plain = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670ـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/گ|ك/g, 'ك').replace(/چ/g, 'ج').replace(/ڤ/g, 'ف').replace(/پ/g, 'ب').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const words = s => plain(s).split(' ').filter(Boolean).map(w => w.length > 4 ? w.replace(/^ال/, '') : w);
  function near(a, b) { /* how far two words are, up to 2 slips */
    if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 3;
    let p = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; }
    return p[b.length];
  }
  /* made in small slices while the page rests, so typing never waits for it */
  const index = [], whoOf = new Map();
  function build(stop = Infinity) {
    const end = Math.min(Data.cat.length, stop);
    while (index.length < end) { const t = Data.cat[index.length], k = t.ak || t.artist; if (!whoOf.has(k)) { const a = Data.artists.find(x => x.k === t.ak); whoOf.set(k, words(a ? a.name + ' ' + a.en : t.artist)); } const n = words(t.title); index.push({ t, n: n.length, title: t.en ? [...n, ...words(t.en)] : n, who: / و|, /.test(t.artist) ? [...whoOf.get(k), ...words(t.artist)] : whoOf.get(k) }); }
    return index;
  }
  setTimeout(function slice() { build(index.length + 250); if (index.length < Data.cat.length) setTimeout(slice, 40); }, 2500);
  const fit = (w, list, loose = true) => { let best = 0; for (const x of list) { if (x === w) return 1; if (w.length > 1 && x.startsWith(w)) best = Math.max(best, .85); else if (loose && w.length > 3 && Math.abs(w.length - x.length) < 3) { const d = near(w, x); if (d === 1) best = Math.max(best, .7); else if (d === 2 && w.length > 5) best = Math.max(best, .45); } } return best; };

  /* words that mean a feeling or a place, not a name */
  const SAY = [
    [/حزين|حزن|زعل|ضايج|مكسور|ابجي|ابكي|فراق|sad/, { mood: 'sad' }], [/رومانس|حب$|حب |عشق|حبيب|love|romantic/, { mood: 'love' }], [/فرح|يونس|رقص|حفل|عرس|دبك|سعيد|مبسوط|happy|party|dance/, { mood: 'joy' }],
    [/هاد|رايق|روقان|دراس|ادرس|نوم|انام|تركيز|calm|study|sleep|chill/, { mood: 'calm' }], [/جم$|جم |حماس|متحمس|رياض[هة]|تمرين|سيار|gym|workout/, { mood: 'fire' }], [/ليل|سهر|night/, { mood: 'night' }],
    [/عراقي/, { reg: 'iq' }], [/مصري/, { reg: 'eg' }], [/لبناني/, { reg: 'lb' }], [/خليجي/, { reg: 'gulf' }], [/سوري/, { reg: 'sy' }], [/مغربي|مغاربي|جزايري/, { reg: 'ma' }], [/اردني/, { reg: 'jo' }], [/تركي/, { reg: 'tr' }], [/كردي/, { reg: 'ku' }], [/اجنبي|انجليزي|انكليزي|عالمي|english/, { reg: 'world' }],
  ];
  function sense(q) { const p = plain(q), o = {}; for (const [r, v] of SAY) if (r.test(p)) Object.assign(o, v); return o; }
  function find(q, n = 60) {
    const w = words(q).filter(x => !/^(شي|اغنيه|اغاني|اغنيه|اريد|شغل|شغلي|لي|من|في|the|song)$/.test(x)); if (!w.length) return []; if (w.every(x => SAY.some(([r]) => r.test(x) || r.test(x + ' ')))) return Data.cat.filter(t => plain(t.title) === plain(q));
    /* exact words first; slips of the finger are only looked for when that finds nothing */
    const look = (loose, all) => all.map(({ t, n, title, who }) => { let s = 0, hit = 0; for (const x of w) { const a = fit(x, title, loose), b = fit(x, who, loose), m = Math.max(a * 1.1, b); if (m) hit++; s += m; } return { t, s: hit === w.length ? s / w.length + (n === w.length ? .06 + (w.every((x, i) => title[i] === x) ? .03 : 0) : 0) : hit / w.length > .6 ? s / w.length * .6 : 0 }; })
      .filter(x => x.s > .42).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.t);
    const all = build(), sure = look(false, all); return sure.length ? sure : look(true, all);
  }
  function wish(q) { const o = sense(q); if (!o.mood && !o.reg) return null; const l = Data.cat.filter(t => (!o.reg || t.reg === o.reg) && (!o.mood || t.mood === o.mood)); return { ...o, list: l.length > 3 ? score(l) : [] }; }

  /* ---- taste ---- */
  const T = () => S.taste ||= { who: {}, mood: {}, reg: {}, genre: {} };
  const bump = (o, k, v) => { if (k) o[k] = Math.max(-6, Math.min(40, (o[k] || 0) + v)); };
  function learn(t, v) { if (!t || t.src === 'radio') return; const x = T(); if (t.src === 'yt') { bump(x.who, t.ak, v); bump(x.mood, t.mood, v * .6); bump(x.reg, t.reg, v * .5); } else { bump(x.who, t.artistId, v); bump(x.genre, t.genre, v); } }
  const part = (h = new Date().getHours()) => h < 5 ? 'late' : h < 12 ? 'morning' : h < 17 ? 'noon' : h < 21 ? 'evening' : 'late';
  const lean = { morning: { joy: 1.6, love: 1.1 }, noon: { joy: 1.5 }, evening: { love: 1.4, joy: 1.2 }, late: { sad: 1.5, love: 1.6 } };
  /* weighted luck: loved things come more often, fresh ones still get their chance */
  function score(list) {
    const x = T(), old = new Set(S.recent.slice(0, 25).map(t => t.id)), bad = new Set(S.bad || []), by = lean[part()];
    return list.filter(t => !bad.has(t.id)).map(t => { const w = Math.max(.15, 1 + (x.who[t.ak] || 0) * .35 + (x.mood[t.mood] || 0) * .12 + (x.reg[t.reg] || 0) * .14) * (by[t.mood] || 1) * (old.has(t.id) ? .12 : 1); return { t, r: Math.pow(Math.random(), 1 / w) }; }).sort((a, b) => b.r - a.r).map(o => o.t);
  }
  /* no two songs of one singer in a row */
  function spread(l) { const out = [], rest = [...l]; while (rest.length) { const i = rest.findIndex(t => t.ak !== out.at(-1)?.ak); out.push(rest.splice(i < 0 ? 0 : i, 1)[0]); } return out; }
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).filter(e => e[1] > 0).map(e => e[0]);

  return {
    plain, find, wish, close: (q, l) => { const w = words(q); return l.filter(t => { const x = words(t.title + ' ' + t.artist); return w.filter(k => fit(k, x) > .65).length >= Math.ceil(w.length / 2); }); }, learn, part, top,
    mix(n = 30) { const base = Object.keys(T().reg).length ? Data.cat : Data.cat.filter(t => t.reg === 'iq' || Math.random() < .35); return spread(score(base).slice(0, n)); },
    why() { const x = T(), a = top(x.who).map(k => Data.artists.find(z => z.k === k)?.name).filter(Boolean).slice(0, 2); return a.length ? 'لأنك تحب ' + a.join(' و') : 'اسمع كم أغنية وتصير على ذوقك'; },
    after(t, have) { const l = Data.cat.filter(x => !have.has(x.id) && (x.reg === t.reg || (t.mood && x.mood === t.mood))); return spread(score(l).slice(0, 12)); },
    stars() { const x = T().who; return [...Data.artists].sort((a, b) => (x[b.k] || 0) - (x[a.k] || 0) || (b.reg === 'iq') - (a.reg === 'iq') || b.songs.length - a.songs.length); },
    /* a DJ's order: near tempo, matching key */
    dj(l) {
      const K = ['C', 'G', 'D', 'A', 'E', 'B', 'G flat', 'D flat', 'A flat', 'E flat', 'B flat', 'F'], pos = k => { const m = /^([A-G](?: flat| sharp)?) (major|minor)$/.exec(k || ''); if (!m) return -1; const n = { 'F sharp': 'G flat', 'C sharp': 'D flat', 'G sharp': 'A flat', 'D sharp': 'E flat', 'A sharp': 'B flat' }[m[1]] || m[1], i = K.indexOf(n); return m[2] === 'minor' ? (i + 9) % 12 : i; };
      const cost = (a, b) => { const r = a.bpm / b.bpm, d = Math.min(...[r, r * 2, r / 2].map(v => Math.abs(Math.log2(v)))), p = pos(a.key), q = pos(b.key), k = p < 0 || q < 0 ? 3 : Math.min((p - q + 12) % 12, (q - p + 12) % 12); return d * 30 + k; };
      const rest = l.slice(1), out = [l[0]]; while (rest.length) { let b = 0; rest.forEach((t, i) => { if (cost(out.at(-1), t) < cost(out.at(-1), rest[b])) b = i; }); out.push(rest.splice(b, 1)[0]); } return out;
    },
  };
})();

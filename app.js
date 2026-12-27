/* Spotix app: pages, queue, library, and every button */
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clock = s => { s = Math.max(0, Math.floor(s || 0)); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const ic = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const day = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const songs = n => n === 1 ? 'أغنية وحدة' : n === 2 ? 'أغنيتين' : n >= 3 && n <= 10 ? n + ' أغاني' : n + ' أغنية';

/* ---------- what is remembered in this browser ---------- */
const base = { likes: [], lists: [], recent: [], stats: { sec: 0, days: {}, who: {} }, vol: .9, fade: 4, fx: null, night: false, shape: 'disc', repeat: 'off', shuffle: false, q: [], i: -1, asked: [], taste: null, bad: [], best: 0, maxDays: 0, mine: [] };
let S = { ...base };
try { S = { ...base, ...JSON.parse(localStorage.getItem('spotix') || '{}') }; } catch {}
for (const k of ['likes', 'recent', 'q']) S[k] = S[k].filter(t => !/itunes|local/.test(t.src)); S.lists.forEach(l => { l.t = l.t.filter(t => !/itunes|local/.test(t.src)); });
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 300); };
function flush() { try { localStorage.setItem('spotix', JSON.stringify({ ...S, q: S.q.slice(Math.max(0, S.i - 20), S.i + 80), i: Math.min(S.i, 20) })); } catch {} }
addEventListener('pagehide', flush);

const known = new Map();
const learn = l => { l.forEach(t => known.set(t.id, t)); return l; };
const isLiked = id => S.likes.some(t => t.id === id);
const local = l => l.map(t => Saved.has(t.id) ? Saved.list.find(x => x.id === t.id) || t : t);

let toastT;
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 2600); }
function ask({ title, body = '', ok }) {
  const d = $('#ask'); $('#ask-title').textContent = title; $('#ask-body').innerHTML = body; $('#ask-ok').textContent = ok;
  d.returnValue = ''; d.showModal(); $('input', d)?.focus();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'ok' ? ($('input', d)?.value.trim() ?? true) : null), { once: true }));
}

/* ---------- pieces ---------- */
const art = (t, big) => { const u = big && t.src !== 'yt' ? t.big || t.art : t.art, h = Look.hash(t.title) % 360, f = `<span class="noart" style="--h:${h}">${esc([...(t.title || '♪').trim()][0])}</span>`; return u ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" data-h="${h}" data-l="${esc([...(t.title || '♪').trim()][0])}">` : f; };
addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && i.dataset.h) { const s = document.createElement('span'); s.className = 'noart'; s.style.setProperty('--h', i.dataset.h); s.textContent = i.dataset.l; i.replaceWith(s); } }, true);
const playing = id => Sound.track?.id === id ? ' is-now' : '';
const card = (t, from) => `<li class="card${t.src === 'yt' ? ' wide' : ''}${playing(t.id)}" data-id="${esc(t.id)}"><button data-act="play" data-from="${from}"><span class="slab">${art(t, true)}</span><span class="names"><b dir="auto">${esc(t.title)}</b><small dir="auto">${esc(t.artist)}</small></span></button></li>`;
const row = (t, from, n, x = {}) => `<li class="row${playing(t.id)}" data-id="${esc(t.id)}" data-i="${n}">${x.grip ? `<span class="key grip" data-grip>${ic('grip')}</span>` : ''}
<button class="row-main" data-act="play" data-from="${from}"><span class="num">${Sound.track?.id === t.id ? '<span class="bars"><i></i><i></i><i></i></span>' : n + 1}</span><span class="slab mini">${art(t)}</span><span class="names"><b dir="auto">${esc(t.title)}</b><small dir="auto">${esc(t.artist)}</small></span></button>
${t.dur ? `<time>${clock(t.dur)}</time>` : ''}${!x.queue && (t.dl || Saved.has(t.id)) ? getBtn(t) : ''}
${x.queue ? `<button class="key" data-act="unqueue" aria-label="شيلها من الطابور">${ic('x')}</button>` : `<button class="key like" data-act="like" aria-label="أحبها" aria-pressed="${isLiked(t.id)}">${ic('heart')}</button><button class="key" data-act="more" data-list="${x.list || ''}" aria-label="خيارات">${ic('more')}</button>`}</li>`;
const getBtn = t => { const on = Saved.has(t.id), p = Saved.busy.get(t.id); return `<button class="key get${on ? ' got' : ''}${p != null ? ' busy' : ''}" style="--p:${p || 0}" data-act="get" aria-label="${on ? 'محفوظة، دوس للخيارات' : 'نزّلها'}">${ic(on ? 'check' : 'down2')}</button>`; };
const bones = (n, w = 'card') => `<ul class="shelf" aria-hidden="true">${`<li class="${w}"><span class="bone" style="display:block;aspect-ratio:1"></span></li>`.repeat(n)}</ul>`;
const pools = new Map();
const pool = (k, l) => { pools.set(k, learn(l)); return l; };
const shelf = (title, key, l, chip = '') => { pool(key, l); return `<div class="shelf-head"><h2>${title}</h2>${chip && `<span class="chip">${chip}</span>`}</div><ul class="shelf">${l.map(t => card(t, key)).join('')}</ul>`; };
const flow = (title, key, l) => { pool(key, l); return `<div class="shelf-head"><h2>${title}</h2></div><ul class="shelf flow">${l.map(t => card(t, key)).join('')}</ul>`; };
const failed = (what, retry) => `<div class="empty glass"><h3>${what} ما وصلت</h3><p>شوف النت وجرّب مرة ثانية.</p><button class="btn quiet" data-act="again" data-what="${retry}">جرّب مرة ثانية</button></div>`;

/* ---------- queue ---------- */
const mix = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };
let fails = 0, heard = 0;
function start(t, list) {
  list = (list || [t]).filter(Boolean);
  if (S.shuffle) { S.q = [t, ...mix(list.filter(x => x.id !== t.id))]; S.i = 0; } else { S.q = [...list]; S.i = list.findIndex(x => x.id === t.id); }
  go(t);
}
function go(t, melt = .35) {
  if (!t) return; heard = 0;
  Sound.load(t, { melt }); save();
  S.recent = [t, ...S.recent.filter(x => x.id !== t.id)].slice(0, 40);
}
let growing = false;
async function grow() {
  /* the music does not stop at the end of a list: more of the same feeling follows */
  if (growing || S.repeat !== 'off') return; const t = S.q[S.i]; if (!t || t.src === 'radio' || S.i < S.q.length - 2) return;
  growing = true;
  try {
    let l = [];
    if (t.src === 'yt') l = Smart.after(t, new Set(S.q.map(x => x.id)));
    else l = await Data.trending(t.src === 'audius' ? t.genre : '', 'month', 40);
    const have = new Set(S.q.map(x => x.id)); S.q.push(...mix(learn(l).filter(x => !have.has(x.id))).slice(0, 12)); save(); if (panel === 'queue') drawPanel();
  } catch {} growing = false;
}
async function next(auto, melt) {
  if (!auto && Sound.track && Sound.time > 1 && Sound.time < Sound.length * .25) Smart.learn(Sound.track, -1.5);
  if (auto && S.repeat === 'one') { Sound.load(S.q[S.i], { melt: .1 }); return; }
  if (S.i >= S.q.length - 1) { if (S.repeat === 'all') S.i = -1; else { await grow(); if (S.i >= S.q.length - 1) { if (auto) Sound.toggle(false); else toast('ماكو بعد أغاني بالطابور'); return; } } }
  S.i++; go(S.q[S.i], melt ?? .5);
}
function prev() { if (Sound.time > 4 && Sound.track?.src !== 'radio') return Sound.seek(0); if (S.i > 0) { S.i--; go(S.q[S.i]); } else Sound.seek(0); }

/* ---------- pages ---------- */
let page = 0, mood = '';
const main = $('#main');
const HI = { morning: 'صباح الخير', noon: 'هلا بيك', evening: 'مساء الخير', late: 'سهرة حلوة' };
const heroHtml = () => `<section class="hero"><div class="hero-words" id="hero-words"></div><div class="hero-stage" id="hero-stage"></div></section>`;
/* words rise one after the other; Arabic letters stay joined because only whole words move */
const split = s => (String(s).match(/[A-Za-zÀ-ɏ0-9'’.&-]+(?: +[A-Za-zÀ-ɏ0-9'’.&-]+)*|\S+/g) || []).map(w => `<span class="w"><span>${esc(w)}</span></span>`).join(' ');
const side = s => /[\u0590-\u08ff]/.test(s) ? 'rtl' : 'ltr';
function rise(e) { if (still()) return; $$('.w>span', e).forEach((w, i) => w.animate([{ transform: 'translateY(105%) rotate(7deg)' }, { transform: 'none' }], { duration: 780, delay: 90 + i * 75, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' })); $$('p,.hero-row>*', e).forEach((w, i) => w.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 260 + i * 80, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' })); }
function heroWords() {
  const w = $('#hero-words'); if (!w) return; const t = Sound.track; if (!t) return;
  w.innerHTML = `<h1 dir="${side(t.title)}" class="${t.title.length > 22 ? 'long' : ''}">${split(t.title)}</h1><p dir="auto">${esc(t.artist)}</p><div class="hero-row"><button class="power big" data-act="toggle" aria-label="تشغيل"><i class="pp"></i></button><button class="btn quiet" data-act="open-now">افتح المسرح</button><button class="key like" data-act="like-now" aria-label="أحبها" aria-pressed="${isLiked(t.id)}">${ic('heart')}</button><button class="key" data-act="card" aria-label="بطاقة الأغنية">${ic('share')}</button></div>`;
  rise(w);
}
async function fill(id, job, draw, what) {
  const my = page, e = $('#' + id); if (!e) return;
  try { const d = await job(); if (my === page && e.isConnected) { if (d.length) { e.innerHTML = draw(d); reveal(e); } else e.remove(); } }
  catch { if (my === page) e.innerHTML = failed(what, id); }
}
const jobs = {
  full: () => fill('full', () => Data.trending('', 'week', 40), l => shelf('طالعة عالمياً هالأسبوع', 'full', l.slice(0, 20)), 'الأغاني'),
  free: () => fill('free', () => Data.free(), l => shelf('تنزّلها وتسمعها بدون نت', 'free', l, 'تنزيل مجاني'), 'الأغاني'),
  live: () => fill('live', () => Data.radios('IQ'), l => shelf('راديو العراق', 'live', l.slice(0, 16), 'مباشر'), 'الراديوات'),
};
const region = (r, n = 18) => Smart.mix(400).filter(t => t.reg === r).slice(0, n);
const ofReg = (r, n = 18) => { const l = region(r, n); if (l.length >= n) return l; const h = new Set(l.map(t => t.id)); return [...l, ...mix(Data.cat.filter(t => t.reg === r && !h.has(t.id)))].slice(0, n); };
const starCard = a => `<li class="card round-card"><button data-act="artist" data-artist="y:${a.k}"><span class="slab">${art({ ...a.songs[0], title: a.name })}</span><span class="names"><b>${esc(a.name)}</b><small>${songs(a.songs.length)}</small></span></button></li>`;
/* each mood is a small living scene */
const SCENE = {
  joy: '<g class="spin"><path d="M50 8v12M50 80v12M8 50h12M80 50h12M20 20l9 9M71 71l9 9M80 20l-9 9M29 71l-9 9"/></g><circle cx="50" cy="50" r="19" class="f"/>',
  love: '<path class="f beat" d="M50 82S16 62 16 38a18 18 0 0 1 34-9 18 18 0 0 1 34 9c0 24-34 44-34 44Z"/>',
  sad: '<path class="f" d="M28 52a16 16 0 0 1 3-32 21 21 0 0 1 40 4 14 14 0 0 1 1 28Z"/><path class="fall" d="M32 64v10M46 68v12M60 64v10M72 68v10"/>',
  fire: '<path class="eq1" d="M18 82V48"/><path class="eq2" d="M34 82V22"/><path class="eq3" d="M50 82V36"/><path class="eq2" d="M66 82V14"/><path class="eq1" d="M82 82V42"/>',
  calm: '<path class="wv" d="M-20 38q12-14 24 0t24 0 24 0 24 0 24 0 24 0"/><path class="wv b" d="M-20 56q12-14 24 0t24 0 24 0 24 0 24 0 24 0"/><path class="wv" d="M-20 74q12-14 24 0t24 0 24 0 24 0 24 0 24 0"/>',
  east: '<g class="spin"><path d="M24 24h52v52H24z"/><path d="M50 13 87 50 50 87 13 50z"/></g><g class="spin back"><path class="f" d="M38 38h24v24H38zM50 33 67 50 50 67 33 50z"/></g>',
  night: '<path class="f" d="M74 60A32 32 0 0 1 38 18a34 34 0 1 0 36 42Z"/><path class="tw" d="M74 18v10M69 23h10"/><path class="tw b" d="M88 40v8M84 44h8"/>',
};
const moodTile = m => `<button class="mood" style="--m:${m.hue}" data-act="mood" data-mood="${m.id}" aria-pressed="${mood === m.id}"><svg viewBox="0 0 100 100" aria-hidden="true">${SCENE[m.id]}</svg><b>${m.name}</b></button>`;

const pages = {
  home() {
    const you = pool('you', Smart.mix(30));
    main.innerHTML = heroHtml() + `<section class="bento">
<button class="tile you glass" data-act="play-all" data-from="you"><span class="fan">${you.slice(0, 5).map(t => `<span class="slab">${art(t)}</span>`).join('')}</span><span class="tile-t"><b>خلطتك</b><small>${esc(Smart.why())}</small></span></button>
<button class="tile dice" data-act="surprise"><span class="cube" aria-hidden="true">${'<i></i>'.repeat(6)}</span><span class="tile-t"><b>فاجئني</b><small>أغنية ما توقعتها</small></span></button>
<button class="tile quiz" data-act="game"><span class="disc3" aria-hidden="true"><i></i><i></i><i></i></span><span class="tile-t"><b>منو يغني؟</b><small>${S.best ? 'رقمك القياسي ' + S.best : 'عشر ثواني وتحزر'}</small></span></button></section>
<section><div class="shelf-head"><h2>شلون مزاجك؟</h2></div><div class="moods">${Data.MOODS.map(moodTile).join('')}</div></section>
<section>${flow('عراقي للگلب', 'iq', ofReg('iq', 15))}</section>
<section><div class="shelf-head"><h2>نجومك</h2></div><ul class="shelf">${Smart.stars().slice(0, 60).map(starCard).join('')}</ul></section>
<section>${shelf('مصري يطرب', 'eg', ofReg('eg'))}</section><section>${shelf('لبناني يرگصك', 'lb', ofReg('lb'))}</section><section id="free">${bones(6)}</section><section id="live">${bones(7)}</section>
<section>${shelf('عالمي', 'world', ofReg('world'))}</section><section>${shelf('خليجي', 'gulf', ofReg('gulf', 12))}</section><section>${shelf('سوري', 'sy', ofReg('sy'))}</section><section>${shelf('مغاربي', 'ma', ofReg('ma'))}</section><section id="full">${bones(7)}</section>
<p class="foot">أغاني النجوم كاملة من قنواتهم الموثقة، بمشغّل يوتيوب الرسمي. الباقي من فنانين ينشرون مجاناً على Audius. الراديو بث مباشر من محطاته.</p>`;
    heroWords(); jobs.free(); jobs.live(); jobs.full();
  },
  search(q = '') {
    main.innerHTML = `<form class="find glass page-find" id="find2" role="search">${ic('search')}<input id="q2" type="search" placeholder="اكتب أغنية أو گول «شي حزين»" aria-label="ابحث" autocomplete="off" enterkeyhint="search" maxlength="200" value="${esc(q)}">${canHear ? `<button type="button" class="key" data-act="voice" aria-label="ابحث بصوتك">${ic('mic')}</button>` : ''}</form><div id="found"></div>`;
    $('#q').value = q; found(q);
  },
  async radio() {
    const my = page, L = [['IQ', 'العراق'], ['SA', 'السعودية'], ['LB', 'لبنان'], ['EG', 'مصر'], ['AE', 'الإمارات'], ['SY', 'سوريا'], ['TR', 'تركيا']], cc = radioCc;
    main.innerHTML = `<section class="list-head"><div><h1>راديو مباشر</h1><p>محطات حقيقية تبث هسه</p></div></section><section><div class="filters">${L.map(([c, n]) => `<button class="pill" data-act="cc" data-cc="${c}" aria-pressed="${c === cc}">${n}</button>`).join('')}</div></section><section id="stations">${bones(6)}</section>`;
    try { const l = await Data.radios(cc); if (my !== page) return; pool('radio', l); $('#stations').innerHTML = l.length ? `<ul class="two">${l.map((t, i) => row(t, 'radio', i)).join('')}</ul>` : '<div class="empty glass"><h3>ماكو محطات هسه</h3><p>جرّب بلد ثاني.</p></div>'; reveal($('#stations')); }
    catch { if (my === page) $('#stations').innerHTML = failed('المحطات', 'page'); }
  },
  saved() {
    const my = page, l = pool('saved', Saved.list), mb = Math.max(1, Math.round(Saved.size() / 1048576));
    main.innerHTML = `<section class="list-head"><div><h1>تنزيلاتي</h1><p>${l.length ? `${songs(l.length)}، ${mb} ميگا. تشتغل بدون نت` : 'أغانيك اللي تشتغل بدون نت'}</p>${l.length ? '<div class="hero-row"><button class="btn" data-act="play-all" data-from="saved">شغّلها</button><button class="btn quiet" data-act="play-mix" data-from="saved">خلطها</button></div>' : ''}</div></section>
<section>${l.length ? `<ul class="rows">${l.map((t, i) => row(t, 'saved', i)).join('')}</ul>` : `<div class="empty glass"><h3>بعد ما نزّلت شي</h3><p>دوس السهم ${ic('down2')} يم أي أغنية من اللي جوه.</p></div>`}</section><section id="free">${bones(6)}</section>
<p class="foot">التنزيل للأغاني اللي أصحابها سامحين بيه. أغاني النجوم ما ينسمح تنزيلها، تنسمع أونلاين.</p>`;
    fill('free', () => Data.free(true), d => { pool('free', d); return `<div class="shelf-head"><h2>تگدر تنزّل هاي</h2></div><ul class="two">${d.filter(t => !Saved.has(t.id)).map((t, i) => row(t, 'free', i)).join('')}</ul>`; }, 'الأغاني');
  },
  library() {
    const w = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { n: 'حنثرخجس'[d.getDay()], v: (S.stats.days[day(d)] || 0) / 60 }; }), top = Math.max(10, ...w.map(x => x.v));
    const star = Object.entries(S.stats.who).sort((a, b) => b[1] - a[1])[0], min = Math.round(S.stats.sec / 60), likes = pool('likes', local(S.likes)), rec = pool('recent', local(S.recent)), fire = streak();
    const M = [['أول أغنية', min >= 1, 'i-play'], ['ساعة سمع', min >= 60, 'i-clock'], ['ثلاث أيام ورا بعض', S.maxDays >= 3 || fire >= 3, 'i-fire'], ['عشر قلوب', S.likes.length >= 10, 'i-heart'], ['سمّيع', (S.best || 0) >= 350, 'i-ear'], ['عشر ساعات', min >= 600, 'i-star']];
    main.innerHTML = `<section class="list-head"><div><h1>مكتبتي</h1><div class="hero-row"><button class="btn" data-act="go" data-to="#/saved">${ic('down2')}تنزيلاتي</button><button class="btn quiet" data-act="new-list">قائمة جديدة</button><button class="btn quiet" data-act="install" ${acts.app ? '' : 'hidden'}>ثبّت Spotix بجهازك</button></div></div></section>
<section class="pulse glass"><div class="pulse-n"><div><strong data-count="${min}">${min}</strong>دقيقة سمعت</div><div><strong data-count="${fire}">${fire}</strong>${fire === 1 ? 'يوم' : 'أيام'} ورا بعض</div>${star ? `<p>أكثر واحد: <b dir="auto">${esc(star[0])}</b></p>` : '<p>شغّل أغنية ويبدي العد</p>'}</div><div class="tubes" role="img" aria-label="دقايق آخر سبع أيام: ${w.map(x => Math.round(x.v)).join('، ')}">${w.map(x => `<div class="tube"><i style="--v:${(x.v / top).toFixed(3)}"></i>${x.n}</div>`).join('')}</div></section>
<section><div class="shelf-head"><h2>أوسمتك</h2></div><ul class="medals">${M.map(([n, on, i]) => `<li class="medal${on ? ' won' : ''}"><span><svg class="ic" aria-hidden="true"><use href="#${i}"/></svg></span>${n}${on ? '' : '<small>بعد شوية</small>'}</li>`).join('')}</ul></section>
<section><div class="shelf-head"><h2>قوائمي</h2></div><ul class="shelf"><li class="card"><button data-act="go" data-to="#/list/likes"><span class="slab">${likes[0] ? art(likes[0]) : '<span class="noart" style="--h:10">♥</span>'}</span><span class="names"><b>اللي أحبها</b><small>${songs(likes.length)}</small></span></button></li>${S.lists.map(l => { const t = local(l.t); return `<li class="card"><button data-act="go" data-to="#/list/${l.id}"><span class="slab">${t[0] ? art(t[0]) : `<span class="noart" style="--h:${Look.hash(l.name) % 360}">${esc([...l.name][0])}</span>`}</span><span class="names"><b dir="auto">${esc(l.name)}</b><small>${songs(t.length)}</small></span></button></li>`; }).join('')}</ul></section>
${S.mine.length ? `<section>${shelf('أغاني جبتها برابط', 'mine', S.mine)}</section>` : ''}${rec.length ? `<section>${shelf('سمعتها قبل شوية', 'recent', rec.slice(0, 20))}</section>` : ''}`;
    count(main);
  },
  list(id) {
    const like = id === 'likes', l = like ? { name: 'اللي أحبها', t: S.likes } : S.lists.find(x => x.id === id); if (!l) { location.hash = '#/library'; return; }
    const t = pool('list', local(l.t));
    main.innerHTML = `<section class="list-head"><span class="slab">${t[0] ? art(t[0], true) : `<span class="noart" style="--h:${Look.hash(l.name) % 360}">${like ? '♥' : esc([...l.name][0])}</span>`}</span><div><h1 dir="auto">${esc(l.name)}</h1><p>${songs(t.length)}</p><div class="hero-row">${t.length ? '<button class="btn" data-act="play-all" data-from="list">شغّلها</button><button class="btn quiet" data-act="play-mix" data-from="list">خلطها</button>' : ''}${like ? '' : `<button class="btn quiet" data-act="drop-list" data-list="${id}">احذف القائمة</button>`}</div></div></section>
<section>${t.length ? `<ul class="rows">${t.map((x, i) => row(x, 'list', i, { list: like ? '' : id })).join('')}</ul>` : `<div class="empty glass"><h3>بعدها فارغة</h3><p>${like ? 'دوس القلب يم أي أغنية وتجي هنا.' : 'دوس النقاط الثلاث يم أي أغنية واختار «ضيفها لقائمة».'}</p></div>`}</section>`;
  },
  async artist(ref) {
    const my = page, id = ref.slice(2), y = ref[0] === 'y', a = y && Data.artists.find(x => x.k === id); let l = a?.songs;
    if (!y) { main.innerHTML = `<section class="list-head"><span class="slab bone" style="width:180px"></span></section>`; try { l = await Data.audiusArtist(id); } catch { if (my === page) main.innerHTML = failed('أغاني الفنان', 'page'); return; } }
    if (my !== page) return; if (!l?.length) { main.innerHTML = '<div class="empty glass"><h3>ماكو أغاني لهالفنان</h3></div>'; return; }
    pool('artist', l);
    main.innerHTML = `<section class="list-head"><span class="slab">${art(l[0], true)}</span><div><h1 dir="auto">${esc(a ? a.name : l[0].artist)}</h1><p>${songs(l.length)} كاملة${a ? '، ' + Data.REG[a.reg] : ''}</p><div class="hero-row"><button class="btn" data-act="play-all" data-from="artist">شغّلها</button><button class="btn quiet" data-act="play-mix" data-from="artist">خلطها</button></div></div></section><section><ul class="rows">${l.map((t, i) => row(t, 'artist', i)).join('')}</ul></section>`;
  },
};
/* days in a row */
function streak() { let n = 0; const d = new Date(); if (!S.stats.days[day(d)]) d.setDate(d.getDate() - 1); while (S.stats.days[day(d)]) { n++; d.setDate(d.getDate() - 1); } if (n > (S.maxDays || 0)) { S.maxDays = n; save(); } return n; }
let radioCc = 'IQ', filter = 'all', findNo = 0;
async function found(q) {
  const my = ++findNo, e = $('#found'); if (!e) return;
  if (!q) {
    e.innerHTML = `<div class="shelf-head"><h2>گول شتريد</h2></div><div class="grid-pills">${[...S.asked, 'شي حزين', 'رومانسي عراقي', 'فرح لبناني', 'هادئ للدراسة', 'حماس للجم', 'مصري', 'سيف نبيل', 'نور العين'].filter((x, i, a) => a.indexOf(x) === i).slice(0, 14).map(x => `<button class="pill" data-act="ask" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div><div class="shelf-head" style="margin-top:40px"><h2>النجوم</h2></div><ul class="stars">${Smart.stars().map(starCard).join('')}</ul>`; reveal(e); return;
  }
  const v = Data.vidOf(q);
  if (v) {
    e.innerHTML = bones(1);
    try { const t = Data.keep(await Data.byLink(v)); if (my !== findNo) return; if (!S.mine.some(x => x.id === t.id) && !t.ak) { S.mine = [t, ...S.mine].slice(0, 300); save(); } pool('link', [t]); e.innerHTML = `<div class="shelf-head"><h2>هاي هي</h2></div><ul class="two">${row(t, 'link', 0)}</ul>`; }
    catch { if (my === findNo) e.innerHTML = '<div class="empty glass"><h3>هالرابط ما ينفتح هنا</h3><p>صاحب الفيديو ما سامح بتشغيله بمواقع ثانية، أو الرابط ناقص. جرّب نسخة ثانية من الأغنية.</p></div>'; }
    return;
  }
  /* the catalogue answers at once; the network adds the rest */
  const w = Smart.wish(q), names = Smart.find(q), who = Data.artists.filter(a => { const p = Smart.plain(q); return p.length > 2 && (Smart.plain(a.name).includes(p) || Smart.plain(a.en).includes(p) || p.includes(Smart.plain(a.name))); }).slice(0, 4), ytl = names.length ? names : w?.list || [];
  let f = [], r = [], more = true; const yt = `<a class="btn quiet" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}" target="_blank" rel="noopener">دوّر باليوتيوب</a>`;
  const draw = () => {
    const sets = { all: [[names.length ? 'أغاني النجوم' : w?.list.length ? 'هاي تناسب طلبك' : '', 'fc', ytl.slice(0, 24)], ['من فنانين مستقلين', 'ff', f.slice(0, 10)], ['راديو', 'fr', r.slice(0, 4)]], c: [['', 'fc', ytl]], f: [['', 'ff', f]], r: [['', 'fr', r]] }[filter].filter(s => s[2].length);
    pool('fc', ytl); pool('ff', f); pool('fr', r);
    e.innerHTML = `<div class="filters" style="margin-bottom:22px">${[['all', 'الكل'], ['c', 'نجوم'], ['f', 'مستقلين'], ['r', 'راديو']].map(([k, n]) => `<button class="pill" data-act="filter" data-f="${k}" aria-pressed="${filter === k}">${n}</button>`).join('')}</div>${who.length && filter === 'all' ? `<ul class="shelf">${who.map(starCard).join('')}</ul>` : ''}` + (sets.length ? sets.map(([n, k, l]) => `<section style="margin-bottom:34px">${n ? `<div class="shelf-head"><h2>${n}</h2></div>` : ''}<ul class="two">${l.map((t, i) => row(t, k, i)).join('')}</ul></section>`).join('') : more ? bones(5) : `<div class="empty glass"><h3>ما لگيناها هنا</h3><p>افتحها باليوتيوب، انسخ رابطها، والصقه بخانة البحث. تشتغل كاملة وتبقى محفوظة عندك.</p>${yt}</div>`) + (sets.length && !more ? `<div class="empty glass"><p>مو هاي اللي تريدها؟ جيب رابطها من اليوتيوب والصقه بالبحث.</p>${yt}</div>` : '');
  };
  found.draw = draw; draw();
  const got = await Promise.allSettled([w?.mood && ['calm', 'fire', 'night'].includes(w.mood) ? Data.mood(w.mood) : w && !names.length ? Promise.resolve([]) : Data.findFull(q), w && !names.length ? Promise.resolve([]) : Data.findRadios(q)]); if (my !== findNo || !e.isConnected) return;
  [f, r] = got.map(x => x.status === 'fulfilled' ? x.value : []); if (!w || names.length) { f = Smart.close(q, f); r = Smart.close(q, r); } more = false; draw();
  if (ytl.length || f.length) { S.asked = [q, ...S.asked.filter(x => x !== q)].slice(0, 5); save(); }
}
/* voice */
const Hear = window.SpeechRecognition || window.webkitSpeechRecognition, canHear = !!Hear;
function voice() {
  const r = new Hear(); r.lang = 'ar-IQ'; r.maxAlternatives = 1; const was = Sound.playing; if (was) Sound.toggle(false); document.body.classList.add('hearing'); toast('أسمعك، گول اسم الأغنية…');
  r.onresult = e => { const q = e.results[0][0].transcript.trim(); location.hash = '#/search/' + encodeURIComponent(q); };
  r.onerror = e => toast(e.error === 'not-allowed' ? 'اسمح للمايك حتى أسمعك' : 'ما سمعتك زين، جرّب مرة ثانية'); r.onend = () => document.body.classList.remove('hearing'); r.start();
}

/* ---------- movement ---------- */
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches || document.hidden;
const eyes = new IntersectionObserver(l => l.forEach(x => { if (!x.isIntersecting) return; eyes.unobserve(x.target); x.target.classList.remove('sleep'); if (still()) return;
  const k = $$('.card,.row,.mood,.tile,.medal,.shelf-head h2,.tube', x.target).filter(c => { const b = c.getBoundingClientRect(); return b.left < innerWidth && b.right > 0 && b.top < innerHeight + 200; }).slice(0, 26);
  k.forEach((c, i) => { const slab = c.matches('.card') ? c.firstElementChild : c; slab.animate([{ opacity: 0, transform: 'perspective(900px) translateY(64px) rotateX(-24deg) scale(.9)' }, { opacity: 1, transform: 'perspective(900px) translateY(0) rotateX(0deg) scale(1)' }], { duration: 760, delay: i * 48, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }); }); }), { rootMargin: '0px 0px -6% 0px' });
function reveal(r = main) { if (still()) return; (r === main ? $$('#main>section:not(.hero)') : [r]).forEach(s => { s.classList.add('sleep'); eyes.observe(s); setTimeout(() => s.classList.remove('sleep'), 6000); }); }
function count(r) { if (still()) return; $$('[data-count]', r).forEach(e => { const n = +e.dataset.count, t0 = performance.now(); (function go(t) { const x = Math.min(1, Math.max(0, t - t0) / 1100); e.textContent = Math.round(n * (1 - (1 - x) ** 4)); if (x < 1) requestAnimationFrame(go); })(t0); setTimeout(() => e.textContent = n, 1300); }); }
/* the cover jumps out of its place and lands in the player */
function fly(from) {
  const s = from?.querySelector('.slab'), d = $('.d-song .slab'); if (!s || !d || still() || $('#dock').hidden) return; const a = s.getBoundingClientRect(), b = d.getBoundingClientRect(), g = s.cloneNode(true); if (!a.width || !b.width) return;
  g.className = 'slab flyer'; g.style.cssText = `left:${a.x}px;top:${a.y}px;width:${a.width}px;height:${a.height}px`; document.body.append(g);
  const x = b.x - a.x + (b.width - a.width) / 2, y = b.y - a.y + (b.height - a.height) / 2, k = b.width / a.width;
  const m = g.animate([{ transform: 'none' }, { transform: `translate(${x * .35}px,${Math.min(y * .2, 0) - 90}px) scale(1.08) rotate(-8deg)`, offset: .38 }, { transform: `translate(${x}px,${y}px) scale(${k}) rotate(0)` }], { duration: 720, easing: 'cubic-bezier(.5,0,.2,1)' }); const end = () => { g.remove(); d.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }; m.onfinish = end; setTimeout(() => g.remove(), 1200);
}
/* little sparks from a button */
function burst(b) {
  if (!b || still()) return; const r = b.getBoundingClientRect();
  for (let i = 0; i < 14; i++) { const p = document.createElement('i'), a = i / 14 * 6.283 + Math.random() * .4, d = 46 + Math.random() * 54; p.className = 'spark'; p.style.cssText = `left:${r.x + r.width / 2}px;top:${r.y + r.height / 2}px;--z:${6 + Math.random() * 9}px;background:var(${i % 2 ? '--accent' : '--two'})`; (b.closest('dialog') || document.body).append(p); p.animate([{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(1) rotate(180deg)`, offset: .55 }, { transform: `translate(${Math.cos(a) * d * 1.2}px,${Math.sin(a) * d * 1.2 + 24}px) scale(0) rotate(300deg)` }], { duration: 780, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = () => p.remove(); setTimeout(() => p.remove(), 1200); }
}
/* one glass pill slides between the choices */
function pill(box, on) { if (!box || !on) return; box.style.setProperty('--px', on.offsetLeft + 'px'); box.style.setProperty('--py', on.offsetTop + 'px'); box.style.setProperty('--pw', on.offsetWidth + 'px'); box.style.setProperty('--ph', on.offsetHeight + 'px'); }

let booted = false;
function route() {
  const [p = '', ...a] = location.hash.replace(/^#\/?/, '').split('/'); let arg = a.join('/'); try { arg = decodeURIComponent(arg); } catch {}
  page++; closeMenu(); if (!$('#now').hidden) closeNow(true);
  if (p === 'song') { openShared(arg); return; }
  const n = pages[p] ? p : 'home';
  $$('[data-nav]').forEach(x => (x.dataset.nav === n || (/list|saved/.test(n) && x.dataset.nav === 'library')) ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  const paint = () => { pages[n](arg); scrollTo(0, 0); if (n === 'home' && Stage.host) Stage.move($('#hero-stage')); TV.place(true); reveal(); };
  if (booted && document.startViewTransition && !still() && !TV.up) document.startViewTransition(paint).finished.catch(() => {}); else paint();
  pill($('#rail'), $('[data-nav][aria-current]')); booted = true;
}
async function openShared(id) {
  history.replaceState(0, '', '#/'); route();
  try { const t = await Data.one(id); if (t) { known.set(t.id, t); S.q = [t]; S.i = 0; Sound.load(t, { play: false }); } else toast('هالأغنية ما موجودة بعد'); } catch { toast('ما گدرنا نفتح الأغنية'); }
}

/* ---------- the full stage ---------- */
let panel = 'queue', backTo;
function openNow(tab) {
  if (!Sound.track) return; if (tab) panel = tab; const n = $('#now'); backTo = document.activeElement; n.hidden = false; n.classList.remove('leaving'); document.body.style.overflow = 'hidden';
  Stage.move($('#now-stage')); TV.place(); drawPanel(); $('.now-top button').focus({ preventScroll: true });
  if (tab && innerWidth < 900) $('.tabs').scrollIntoView({ block: 'start' });
}
function closeNow(fast) {
  const n = $('#now'); if (n.hidden) return; if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  document.body.style.overflow = ''; n.classList.add('leaving'); TV.place();
  setTimeout(() => { n.hidden = true; const h = $('#hero-stage'); if (h) Stage.move(h); TV.place(); backTo?.isConnected && backTo.focus({ preventScroll: true }); }, fast === true ? 0 : 320);
}
function drawPanel() {
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === panel)); pill($('.tabs'), $('.tabs [aria-selected=true]')); const p = $('#panel'), fx = Sound.fx;
  if (panel === 'queue') { const l = S.q.slice(S.i + 1, S.i + 41); learn(l); p.innerHTML = l.length ? `${l.filter(t => t.bpm).length > 3 ? '<button class="pill" data-act="dj" style="margin-bottom:10px">رتّبها مثل الدي جي</button>' : ''}<ul class="rows">${l.map((t, i) => row(t, 'queue', S.i + 1 + i, { queue: 1, grip: 1 })).join('')}</ul>` : '<p>ماكو شي بعدها. من تخلص، نكمّل بأغاني من نفس الجو.</p>'; }
  if (panel === 'sound') {
    p.innerHTML = `<div class="grid-pills">${Object.entries(Sound.PRESETS).map(([k, v]) => `<button class="pill" data-act="preset" data-p="${k}" aria-pressed="${fx.preset === k}">${v.name}</button>`).join('')}</div>
<h3>عدّلها بيدك</h3><div class="eq">${['عميق', 'بيس', 'وسط', 'واضح', 'حاد'].map((n, i) => `<label><span><input type="range" min="-12" max="12" step="1" value="${fx.eq[i]}" data-band="${i}" aria-label="${n}"></span>${n}</label>`).join('')}</div>
<h3>أجواء ويه الأغنية</h3><div class="airs">${Object.entries(Air.KIND).map(([k, n]) => `<label class="set"><span>${n}</span><input type="range" min="0" max="100" value="${Air.level(k) * 100}" data-air="${k}" aria-label="صوت ${n}"></label>`).join('')}</div>
<h3>ذوبان الأغاني ببعض</h3><div class="set"><input type="range" id="fade" min="0" max="12" step="1" value="${Sound.fade}" aria-label="مدة الذوبان"><output>${Sound.fade ? Sound.fade + ' ثانية' : 'بدون'}</output></div>
<h3>ينطفي وحده</h3><div class="grid-pills">${[[0, 'لا'], [15, '15 دقيقة'], [30, '30 دقيقة'], [60, 'ساعة'], ['end', 'بعد هالأغنية']].map(([v, n]) => `<button class="pill" data-act="sleep" data-v="${v}" aria-pressed="${String(Sound.sleeping) === String(v)}">${n}</button>`).join('')}</div>`;
    if (/radio|yt/.test(Sound.track?.src)) p.insertAdjacentHTML('afterbegin', '<p class="hint">البيس والمؤثرات تشتغل ويه الأغاني المستقلة والتنزيلات. الأجواء والمؤقت يشتغلون ويه الكل.</p>');
    ranges(p);
  }
  if (panel === 'shape') p.innerHTML = `<div class="shapes">${[['disc', 'قرص', ''], ['slab', 'لوح', 'slab-i'], ['drop', 'قطرة', 'drop-i']].map(([k, n, c]) => `<button data-act="shape" data-s="${k}" aria-pressed="${S.shape === k}"><i class="${c}"></i>${n}</button>`).join('')}</div><h3>بيدك</h3><p>اسحب الزجاج يمين ويسار حتى تقدّم وترجّع الأغنية. دوس عليه حتى يشتغل ويوگف.</p>`;
}
const ranges = r => $$('input[type=range]:not(.seek)', r).forEach(i => i.style.setProperty('--v', (i.value - i.min) / (i.max - i.min) * 100 + '%'));

/* ---------- small menu ---------- */
let menuFor, menuBtn;
function openMenu(btn, html) {
  const m = $('#menu'); m.innerHTML = html; m.hidden = false; menuBtn = btn; const b = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(10, Math.min(innerWidth - w - 10, b.left)) + 'px'; m.style.top = (b.bottom + h + 10 > innerHeight ? Math.max(10, b.top - h - 6) : b.bottom + 6) + 'px'; $('button,a', m)?.focus({ preventScroll: true });
}
function closeMenu() { const m = $('#menu'); if (!m.hidden) { m.hidden = true; menuBtn?.isConnected && menuBtn.focus({ preventScroll: true }); } }
const songMenu = (t, list) => `<button data-m="next">شغّلها بعد هاي</button><button data-m="last">آخر الطابور</button>${t.src !== 'radio' ? '<button data-m="lists">ضيفها لقائمة</button>' : ''}${list ? '<button data-m="unlist">شيلها من القائمة</button>' : ''}${t.artistId ? '<button data-m="artist">كل أغاني الفنان</button>' : ''}${t.src !== 'radio' ? '<button data-m="card">بطاقة الأغنية</button><button data-m="share">شارك الرابط</button>' : ''}${Saved.has(t.id) ? '<button data-m="file">احفظها ملف بالجهاز</button><button data-m="erase">احذف التنزيل</button>' : t.dl ? '<button data-m="get">نزّلها</button>' : ''}${t.link && t.src !== 'radio' ? `<a href="${esc(t.link)}" target="_blank" rel="noopener">صفحتها ${t.src === 'yt' ? 'باليوتيوب' : 'بـ Audius'}</a>` : ''}`;
const refresh = () => { const y = scrollY; const h = location.hash; if (/library|list|saved/.test(h)) { route(); scrollTo(0, y); } };
async function newList(t) {
  const n = await ask({ title: 'شنو اسم القائمة؟', body: '<input maxlength="40" required aria-label="اسم القائمة">', ok: 'سوّيها' }); if (!n) return;
  S.lists.unshift({ id: Date.now().toString(36), name: n, t: t ? [t] : [] }); save(); refresh(); toast(t ? 'انضافت إلى ' + n : 'صارت القائمة');
}
async function menuPick(b) {
  const t = menuFor.t, m = b.dataset.m, btn = menuBtn;
  if (m === 'lists') return openMenu(btn, `<button data-m="fresh">قائمة جديدة</button>${S.lists.map(l => `<button data-m="into" data-l="${l.id}" dir="auto">${esc(l.name)}</button>`).join('')}`);
  closeMenu();
  if (m === 'next' || m === 'last') { if (!S.q.length || !Sound.track) return start(t); m === 'next' ? S.q.splice(S.i + 1, 0, t) : S.q.push(t); save(); if (!$('#now').hidden) drawPanel(); toast(m === 'next' ? 'تجي بعد هاي' : 'صارت بآخر الطابور'); }
  if (m === 'fresh') newList(t);
  if (m === 'into') { const l = S.lists.find(x => x.id === b.dataset.l); if (l.t.some(x => x.id === t.id)) toast('موجودة بيها أصلاً'); else { l.t.push(t); save(); toast('انضافت إلى ' + l.name); } }
  if (m === 'unlist') { const l = S.lists.find(x => x.id === menuFor.list); l.t = l.t.filter(x => x.id !== t.id); save(); refresh(); }
  if (m === 'artist') location.hash = `#/artist/${t.src === 'yt' ? 'y' : 'a'}:${t.artistId}`;
  if (m === 'share') { const url = location.href.split('#')[0] + '#/song/' + t.id; try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: t.title, url }); else { await navigator.clipboard.writeText(url); toast('انتسخ الرابط'); } } catch (e) { if (e.name !== 'AbortError') toast('المتصفح ما سمح بالنسخ'); } }
  if (m === 'card') card2(t); if (m === 'get') get(t);
  if (m === 'file') { const a = document.createElement('a'); a.href = Saved.url(t.id); a.download = `${t.artist} - ${t.title}.mp3`.replace(/[\\/:*?"<>|]/g, ' '); a.click(); }
  if (m === 'erase' && await ask({ title: `تحذف «${t.title}» من التنزيلات؟`, body: '<p>تبقى تگدر تسمعها أونلاين.</p>', ok: 'احذفها' })) { await Saved.remove(t.id); refresh(); gotten(t); }
}
function like(t) {
  if (!t) return; const had = isLiked(t.id); Smart.learn(t, had ? -3 : 3); S.likes = had ? S.likes.filter(x => x.id !== t.id) : [t, ...S.likes]; save();
  $$(`[data-id="${CSS.escape(t.id)}"] .like`).forEach(b => b.setAttribute('aria-pressed', !had)); marks();
}
const gotten = t => $$(`.row[data-id="${CSS.escape(t.id)}"] .get`).forEach(b => { b.outerHTML = getBtn(t); });
async function get(t) {
  if (Saved.busy.has(t.id)) return; toast('يتنزّل…');
  const job = Saved.add(t, p => $$(`.row[data-id="${CSS.escape(t.id)}"] .get`).forEach(b => b.style.setProperty('--p', p))); gotten(t);
  try { await job; Smart.learn(t, 2); toast('صارت بتنزيلاتك'); const b = $(`.row[data-id="${CSS.escape(t.id)}"] .get`); gotten(t); burst($(`.row[data-id="${CSS.escape(t.id)}"] .get`)); if (/#\/saved/.test(location.hash)) refresh(); } catch (e) { gotten(t); toast(e?.name === 'QuotaExceededError' ? 'المساحة بالمتصفح ما تكفي' : 'التنزيل ما كمل، جرّب مرة ثانية'); }
}
async function card2(t) {
  if (!t) return; toast('نرسم البطاقة…'); const b = await songCard(t), f = new File([b], 'spotix.png', { type: 'image/png' });
  try { if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { await navigator.share({ files: [f], title: t.title }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = `Spotix - ${t.title}.png`.replace(/[\\/:*?"<>|]/g, ' '); a.click(); setTimeout(() => URL.revokeObjectURL(u), 9000); toast('انحفظت البطاقة صورة بجهازك');
}

/* ---------- every press comes through here ---------- */
const trackOf = b => known.get(b.closest('[data-id]')?.dataset.id);
const acts = {
  play(b) { const t = trackOf(b); if (!t) return; if (Sound.track?.id === t.id && b.dataset.from !== 'queue') return Sound.toggle(); if (b.dataset.from === 'queue') { S.i = +b.closest('.row').dataset.i; go(S.q[S.i]); return; } mood = ''; fly(b.closest('.card,.row')); start(t, pools.get(b.dataset.from)); },
  toggle() { if (Sound.track) Sound.toggle(); }, prev, next: () => next(),
  shuffle() { S.shuffle = !S.shuffle; if (S.shuffle) S.q = [...S.q.slice(0, S.i + 1), ...mix(S.q.slice(S.i + 1))]; save(); marks(); if (!$('#now').hidden && panel === 'queue') drawPanel(); toast(S.shuffle ? 'انخلط الطابور' : 'رجع بالترتيب'); },
  repeat() { S.repeat = { off: 'all', all: 'one', one: 'off' }[S.repeat]; save(); marks(); toast({ off: 'بدون تكرار', all: 'يعيد القائمة', one: 'يعيد هالأغنية' }[S.repeat]); },
  like(b) { const t = trackOf(b), had = isLiked(t.id); like(t); if (!had) burst(b); }, 'like-now'(b) { const t = Sound.track, had = t && isLiked(t.id); like(t); if (!had) { burst(b); Stage.burst(.7); } },
  get(b) { const t = trackOf(b); if (Saved.has(t.id)) { menuFor = { t, list: '' }; openMenu(b, songMenu(t)); } else get(t); }, card: () => card2(Sound.track), voice, game: () => Game.start(), 'game-end': () => $('#game').close(),
  dj() { const l = S.q.slice(S.i + 1), b = l.filter(t => t.bpm), o = l.filter(t => !t.bpm); S.q = [...S.q.slice(0, S.i + 1), ...Smart.dj([S.q[S.i].bpm ? S.q[S.i] : b[0], ...b.filter(t => t !== b[0] || S.q[S.i].bpm)]).slice(S.q[S.i].bpm ? 1 : 0), ...o]; save(); drawPanel(); toast('كل أغنية تركب ويه اللي بعدها'); },
  surprise(b) { const c = $('.cube', b); c?.animate([{ transform: getComputedStyle(c).transform }, { transform: 'rotateX(740deg) rotateY(1120deg)' }], { duration: 1100, easing: 'cubic-bezier(.2,.8,.2,1)' }); const old = new Set(S.recent.map(t => t.id)), l = mix(Data.cat.filter(t => !old.has(t.id))); setTimeout(() => { start(l[0], l.slice(0, 30)); scrollTo({ top: 0, behavior: 'smooth' }); }, still() ? 0 : 520); },
  'tv-side': () => TV.swap(),
  install() { acts.app?.prompt(); acts.app = null; $$('[data-act=install]').forEach(x => x.hidden = true); },
  more(b) { const t = trackOf(b); menuFor = { t, list: b.dataset.list }; openMenu(b, songMenu(t, b.dataset.list)); },
  'open-now': () => openNow(), 'open-sound': () => openNow('sound'), 'close-now': closeNow,
  full() { document.fullscreenElement ? document.exitFullscreen() : $('#now').requestFullscreen?.().catch(() => toast('المتصفح ما يدعم ملء الشاشة')); },
  tab(b) { panel = b.dataset.tab; drawPanel(); $('#panel').scrollTop = 0; },
  preset(b) { Sound.preset(b.dataset.p); S.fx = Sound.fx; save(); drawPanel(); },
  shape(b) { S.shape = b.dataset.s; Stage.shape(S.shape); save(); drawPanel(); },
  sleep(b) { const v = b.dataset.v === 'end' ? 'end' : +b.dataset.v; clearTimeout(acts.t); Sound.sleep(v); if (v > 0) acts.t = setTimeout(() => { Sound.toggle(false); Sound.sleep(0); }, v * 6e4); drawPanel(); toast(v ? 'تمام، ينطفي وحده' : 'ما راح ينطفي'); },
  unqueue(b) { S.q.splice(+b.closest('.row').dataset.i, 1); save(); drawPanel(); },
  night() { S.night = !S.night; Look.setNight(S.night); save(); },
  mute() { Sound.setVolume(Sound.volume, !Sound.muted); },
  go(b) { location.hash = b.dataset.to; }, artist(b) { location.hash = '#/artist/' + b.dataset.artist; },
  ask(b) { location.hash = '#/search/' + encodeURIComponent(b.dataset.q); }, filter(b) { filter = b.dataset.f; found.draw?.(); },
  cc(b) { radioCc = b.dataset.cc; route(); }, again(b) { jobs[b.dataset.what] ? jobs[b.dataset.what]() : route(); },
  'new-list': () => newList(),
  'play-all'(b) { const l = pools.get(b.dataset.from); start(l[0], l); if (b.matches('.tile')) scrollTo({ top: 0, behavior: 'smooth' }); }, 'play-mix'(b) { const l = mix(pools.get(b.dataset.from)); start(l[0], l); },
  async 'drop-list'(b) { const l = S.lists.find(x => x.id === b.dataset.list); if (await ask({ title: `تحذف قائمة «${l.name}»؟`, body: '<p>الأغاني نفسها ما تنحذف.</p>', ok: 'احذفها' })) { S.lists = S.lists.filter(x => x !== l); save(); location.hash = '#/library'; } },
  async mood(b) {
    const m = Data.MOODS.find(x => x.id === b.dataset.mood); mood = m.id; $$('.mood').forEach(x => x.setAttribute('aria-pressed', x === b)); Look.hue(m.hue);
    try { const l = learn(mix(await Data.mood(m.id))); if (mood !== m.id) return; if (!l.length) throw 0; start(l[0], l); scrollTo({ top: 0, behavior: 'smooth' }); } catch { toast('الأغاني ما وصلت، جرّب مرة ثانية'); }
  },
};
document.addEventListener('click', e => {
  const m = e.target.closest('[data-m]'); if (m) return void menuPick(m);
  const g = e.target.closest('[data-guess]'); if (g) return void Game.guess(g.dataset.guess);
  const b = e.target.closest('[data-act]'); if (!e.target.closest('#menu') && !$('#menu').hidden) { closeMenu(); if (!b) return; }
  if (b) acts[b.dataset.act]?.(b);
});
document.addEventListener('submit', e => { if (/^find/.test(e.target.id)) { e.preventDefault(); const q = $('input', e.target).value.trim(); document.activeElement.blur(); location.hash = '#/search' + (q ? '/' + encodeURIComponent(q) : ''); } });
if (!canHear) $('#mic').hidden = true;
let typing;
document.addEventListener('input', e => {
  const i = e.target;
  if (i.id === 'q' || i.id === 'q2') { clearTimeout(typing); typing = setTimeout(() => { const q = i.value.trim(), h = '#/search' + (q ? '/' + encodeURIComponent(q) : ''); if (/^#\/search/.test(location.hash)) { history.replaceState(0, '', h); found(q); } else if (q) location.hash = h; }, 650); }
  if (i.type === 'range') ranges(i.parentElement);
  if (i.id === 'vol') Sound.setVolume(i.value / 100);
  if (i.id === 'fade') { Sound.setFade(+i.value); S.fade = +i.value; i.nextElementSibling.textContent = +i.value ? i.value + ' ثانية' : 'بدون'; save(); }
  if (i.dataset.air) Air.set(i.dataset.air, i.value / 100);
  if (i.dataset.band) { Sound.band(+i.dataset.band, +i.value); S.fx = Sound.fx; save(); $$('[data-p]').forEach(p => p.setAttribute('aria-pressed', false)); }
  if (i.classList.contains('seek')) { hold = i.value / 1000; times(hold * Sound.length); }
});
document.addEventListener('change', e => { if (e.target.classList.contains('seek')) { Sound.seek(hold * Sound.length); hold = null; } });

/* queue order by hand */
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-grip]'); if (!g) return; e.preventDefault(); const r = g.closest('.row'), ul = r.parentElement; r.classList.add('drag');
  const mv = v => { const o = document.elementFromPoint(ul.getBoundingClientRect().left + 40, v.clientY)?.closest('.row'); if (o && o !== r && o.parentElement === ul) { const b = o.getBoundingClientRect(); v.clientY > b.y + b.height / 2 ? o.after(r) : o.before(r); } };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); const o = $$('.row', ul).map(x => S.q[+x.dataset.i]); S.q.splice(S.i + 1, o.length, ...o); save(); drawPanel(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
/* covers at the edge of a shelf stand turned, and open up as they come in */
const swung = new Set();
function swing(u) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const b = u.getBoundingClientRect(), l = [...u.children].map(c => c.offsetLeft - u.offsetLeft - (u.scrollLeft)), w = u.children[0]?.offsetWidth || 1;
  if (u.classList.contains('flow')) { const mid = b.width / 2; [...u.children].forEach((c, i) => { const o = Math.max(-2.4, Math.min(2.4, (l[i] + w / 2 - mid) / (w * .92))), a = Math.abs(o); c.style.setProperty('--turn', o * -30 + 'deg'); c.style.setProperty('--far', 1.08 - Math.min(a, 2) * .15); c.style.setProperty('--dim', 1 - Math.max(0, a - 1) * .3); c.style.zIndex = 20 - Math.round(a * 4); }); return; }
  [...u.children].forEach((c, i) => {
    const x = l[i], out = x < 0 ? x / w : x + w > b.width ? (x + w - b.width) / w : 0; if (Math.abs(out) > 1.5) return;
    if (!out) { if (c.style.length) c.removeAttribute('style'); return; }
    const o = Math.max(-1, Math.min(1, out)); c.style.setProperty('--turn', o * -46 + 'deg'); c.style.setProperty('--far', 1 - Math.abs(o) * .14); c.style.setProperty('--dim', 1 - Math.abs(o) * .5);
  });
}
document.addEventListener('scroll', e => { const u = e.target; if (!u.classList?.contains('shelf') || swung.has(u)) return; swung.add(u); requestAnimationFrame(() => { swung.delete(u); swing(u); }); }, { capture: true, passive: true });
new MutationObserver(() => $$('.shelf:not([data-s])').forEach(u => { u.dataset.s = 1; if (u.classList.contains('flow') && u.children[2]) { const c = u.children[innerWidth < 900 ? 1 : 2]; u.scrollLeft = c.offsetLeft - u.offsetLeft - (u.clientWidth - c.offsetWidth) / 2; } swing(u); })).observe(main, { childList: true, subtree: true });
/* covers lean towards the pointer and the light slides over them */
if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
  let last; document.addEventListener('pointermove', e => {
    const c = e.target.closest?.('.card,.list-head')?.querySelector('.slab'); if (last && last !== c) ['--rx', '--ry', '--mx', '--my'].forEach(k => last.style.removeProperty(k)); last = c; if (!c) return;
    const b = c.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - b.x) / b.width)), y = Math.max(0, Math.min(1, (e.clientY - b.y) / b.height));
    c.style.setProperty('--ry', (x - .5) * 24 + 'deg'); c.style.setProperty('--rx', (.5 - y) * 22 + 'deg'); c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%');
  }, { passive: true });
}
document.addEventListener('keydown', e => {
  const n = $('#now'), m = $('#menu');
  if (e.key === 'Escape') { if (!m.hidden) closeMenu(); else if (!n.hidden && !$('#ask').open) closeNow(); return; }
  if (!m.hidden && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const l = $$('button,a', m), i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); return; }
  if (e.key === 'Tab' && !n.hidden && m.hidden && !$('#ask').open) { const l = $$('button,input,a', n).filter(x => x.offsetParent), a = document.activeElement; if (e.shiftKey && a === l[0]) { e.preventDefault(); l.at(-1).focus(); } else if (!e.shiftKey && (a === l.at(-1) || !n.contains(a))) { e.preventDefault(); l[0].focus(); } }
  if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey || $('#ask').open) return;
  if (e.code === 'Space' && !e.target.closest('button,a')) { e.preventDefault(); acts.toggle(); }
  const k = { ArrowRight: () => Sound.seek(Sound.time + 5), ArrowLeft: () => Sound.seek(Sound.time - 5), KeyN: () => next(), KeyP: prev, KeyL: () => like(Sound.track), KeyM: acts.mute, KeyS: acts.shuffle, KeyF: () => n.hidden ? openNow() : closeNow(), Slash: () => $('#q').offsetParent ? $('#q').focus() : location.hash = '#/search' }[e.code];
  if (k && !e.repeat || k && /Arrow/.test(e.code)) { e.preventDefault(); k(); }
});

/* ---------- the sound speaks to the page ---------- */
let hold = null, shown = -1;
function times(s) { if (Math.floor(s) === shown && hold === null) return; shown = Math.floor(s); $$('.t-now').forEach(e => e.textContent = clock(s)); const l = Sound.length; $$('.t-end').forEach(e => e.textContent = Sound.track?.src === 'radio' ? 'مباشر' : clock(l)); if (hold === null) $$('.seek').forEach(i => { i.value = l ? s / l * 1000 : 0; i.setAttribute('aria-valuetext', clock(s)); }); }
function marks() {
  const t = Sound.track; $$('[data-act=like-now]').forEach(b => b.setAttribute('aria-pressed', !!t && isLiked(t.id)));
  $$('[data-act=shuffle]').forEach(b => b.setAttribute('aria-pressed', S.shuffle)); $$('[data-act=repeat]').forEach(b => { b.setAttribute('aria-pressed', S.repeat !== 'off'); b.classList.toggle('one', S.repeat === 'one'); });
}
Sound.on('track', t => {
  known.set(t.id, t); $('#dock').hidden = false; $('#d-title').textContent = $('#n-title').textContent = t.title; $('#d-artist').textContent = $('#n-artist').textContent = t.artist;
  $('.d-song .slab').innerHTML = art(t); document.body.classList.toggle('live', t.src === 'radio');
  $$('.is-now').forEach(e => { e.classList.remove('is-now'); const n = $('.num', e); if (n) n.textContent = +e.dataset.i + 1; });
  $$(`[data-id="${CSS.escape(t.id)}"]`).forEach(e => { e.classList.add('is-now'); const n = $('.num', e); if (n) n.innerHTML = '<span class="bars"><i></i><i></i><i></i></span>'; });
  shown = -1; hold = null; times(0); marks(); heroWords(); flatArt(t); if (t.src !== 'yt') Stage.tv(false); Look.from(t); Stage.cover(t); if (!$('#now').hidden && panel === 'queue') drawPanel(); grow(); dockSize();
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: 'Spotix', artwork: /^https/.test(t.big || '') ? [{ src: t.big, sizes: '480x480' }] : [] });
});
function flatArt(t) { if (document.documentElement.classList.contains('no3d')) $$('#hero-stage,#now-stage').forEach(h => { h.querySelector('.flat')?.remove(); h.insertAdjacentHTML('beforeend', `<div class="flat"><span class="slab">${art(t, true)}</span></div>`); }); }
Sound.on('state', p => {
  document.body.classList.toggle('on', p); document.body.classList.toggle('playing', p); $$('[data-act=toggle]').forEach(b => b.setAttribute('aria-label', p ? 'إيقاف' : 'تشغيل'));
  document.title = p && Sound.track ? `${Sound.track.title} · Spotix` : 'Spotix'; if ('mediaSession' in navigator) navigator.mediaSession.playbackState = p ? 'playing' : 'paused';
});
Sound.on('wait', w => document.body.classList.toggle('wait', w));
Sound.on('time', s => { if (hold === null) times(s); if (s > 1) fails = 0; const t = Sound.track; if (t && !heard && s > 30 && (s > Sound.length * .5 || s > 100)) { heard = 1; Smart.learn(t, 1); } });
Sound.on('stuck', () => toast('دوس على الفيديو مرة وحدة حتى يبدي'));
Sound.on('near', f => { if (S.repeat === 'one' || (S.i >= S.q.length - 1 && S.repeat !== 'all')) return; next(true, f); });
Sound.on('end', () => { if (Sound.sleeping === 'end') { Sound.sleep(0); Sound.toggle(false); return; } next(true, .1); });
Sound.on('fail', () => { const t = Sound.track; if (t.src === 'yt' && navigator.onLine) { S.bad = [...(S.bad || []), t.id].slice(-200); save(); } if (++fails > 3 || t.src === 'radio') { fails = 0; Sound.toggle(false); toast(t.src === 'radio' ? 'هالمحطة ما ترد هسه' : 'الأغاني ما تشتغل، شوف النت'); return; } if (!Sound.playing) return; toast('هالأغنية ما اشتغلت، ننتقل للبعدها'); next(true, .1); });
Sound.on('volume', (v, m) => { document.body.classList.toggle('muted', m || !v); const i = $('#vol'); i.value = m ? 0 : v * 100; ranges(i.parentElement); S.vol = v; save(); });
if ('mediaSession' in navigator) for (const [k, f] of [['play', () => Sound.toggle(true)], ['pause', () => Sound.toggle(false)], ['nexttrack', () => next()], ['previoustrack', prev], ['seekto', d => Sound.seek(d.seekTime)]]) try { navigator.mediaSession.setActionHandler(k, f); } catch {}

Stage.on('tap', () => acts.toggle());
Stage.on('scrub', f => { const l = Sound.length; if (!l || Sound.track.src === 'radio') return; hold = Math.max(0, Math.min(1, (Sound.time + f * Math.min(60, l)) / l)); times(hold * l); });
Stage.on('drop', ok => { if (hold !== null && ok) Sound.seek(hold * Sound.length); hold = null; });

let waveT = 0;
(function line(t) { requestAnimationFrame(line); if (document.hidden || t - waveT < 32 || document.body.classList.contains('live')) return; waveT = t; const f = hold ?? (Sound.length ? Sound.time / Sound.length : 0), c = $($('#now').hidden ? '.dock .line canvas' : '#now .line canvas'); if (c && Sound.track) Look.wave(c, Math.min(1, f), Sound.playing ? Sound.levels.bass * .5 + Sound.levels.mid * .5 : 0, t); })(0);
setInterval(() => { if (!Sound.playing || !Sound.track) return; const s = S.stats, d = day(); s.sec += 5; s.days[d] = (s.days[d] || 0) + 5; if (Sound.track.src !== 'radio') s.who[Sound.track.artist] = (s.who[Sound.track.artist] || 0) + 5; save(); }, 5000);
const dockSize = () => document.documentElement.style.setProperty('--dock', innerHeight - ($('#dock').hidden ? innerHeight : $('#dock').offsetTop) + 'px');
addEventListener('resize', () => { dockSize(); TV.place(true); pill($('#rail'), $('[data-nav][aria-current]')); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); acts.app = e; $$('[data-act=install]').forEach(x => x.hidden = false); });
$('#game').addEventListener('close', () => Game.close()); addEventListener('hashchange', route);

/* ---------- start ---------- */
(async () => {
  Look.setNight(S.night); Sound.setVolume(S.vol); Sound.setFade(S.fade); if (S.fx) Sound.restore(S.fx); Stage.shape(S.shape);
  try { await Saved.open(); learn(Saved.list); } catch {}
  S.mine.forEach(Data.keep);
  S.q = local(S.q); if (S.i >= S.q.length) S.i = S.q.length - 1; if (!S.q.length) { S.q = Smart.mix(30); S.i = 0; } const t = S.q[S.i]; learn(Data.cat);
  if (t && !/^#\/song/.test(location.hash)) Sound.load(t, { play: false }); route(); TV.warm();
  await Stage.start($('#hero-stage') || $('#now-stage')); if (!$('#now').hidden) Stage.move($('#now-stage')); else if ($('#hero-stage')) Stage.move($('#hero-stage'));
  if (Sound.track) flatArt(Sound.track);
  Look.lens($('#dock'), 30, 54); Look.lens($('#rail'), 26, 46); Look.lens($('#find'), 20, 34); marks();
  if ('serviceWorker' in navigator && location.protocol === 'https:')  navigator.serviceWorker.register('sw.js').catch(() => {});
})();

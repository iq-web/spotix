/* Spotix look: the song's colours, glass that bends light, and the living progress line */
'use strict';
const Look = (() => {
  const root = document.documentElement;

  /* ---- OKLCH both ways ---- */
  const lin = v => (v /= 255) <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  function toLch(r, g, b) {
    r = lin(r); g = lin(g); b = lin(b);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b),
      m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b),
      s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    const L = .2104542553 * l + .793617785 * m - .0040720468 * s,
      A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
    return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
  }
  /* linear RGB 0..1, for the 3D scene */
  function toRgb(L, C, H) {
    const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]
      .map(v => Math.max(0, Math.min(1, v)));
  }

  const hash = s => { let h = 7; for (const c of s || '') h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const gap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

  const image = src => new Promise((ok, no) => {
    if (!src) return no();
    const i = new Image(); i.crossOrigin = 'anonymous'; i.decoding = 'async';
    i.onload = () => i.naturalWidth > 120 || !/ytimg/.test(src) ? ok(i) : no(); i.onerror = no; i.src = src;
  });

  /* two hues out of a cover: the strongest, and the strongest that is clearly different */
  function pick(img, seed) {
    const n = 48, c = document.createElement('canvas'); c.width = c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data, bin = new Float64Array(36), chroma = new Float64Array(36);
    for (let i = 0; i < d.length; i += 4) {
      const [L, C, H] = toLch(d[i], d[i + 1], d[i + 2]);
      if (L < .18 || L > .97 || C < .03) continue;
      const k = Math.floor(H / 10) % 36, w = C * C * (1 - Math.abs(L - .62));
      bin[k] += w; chroma[k] += w * C;
    }
    const soft = [...bin].map((v, i) => v + .6 * (bin[(i + 1) % 36] + bin[(i + 35) % 36]));
    const a = soft.indexOf(Math.max(...soft));
    if (soft[a] < .12) return { h1: hash(seed) % 360, h2: (hash(seed) + 60) % 360, c: .55 };
    let b = -1;
    soft.forEach((v, i) => { if (gap(i * 10, a * 10) >= 40 && v > soft[a] * .06 && (b < 0 || v > soft[b])) b = i; });
    const h1 = a * 10 + 5;
    return { h1, h2: b < 0 ? (h1 + 55) % 360 : b * 10 + 5, c: Math.max(.6, Math.min(1.15, chroma[a] / bin[a] / .12)) };
  }

  /* the new colour floods the page from the place that was pressed */
  let spot = null, last = '';
  addEventListener('pointerdown', e => { spot = [e.clientX, e.clientY, Date.now()]; }, { passive: true, capture: true });
  function flood(s) {
    const sky = document.querySelector('.sky'), sig = s.a + s.b + s.c; if (!sky || sig === last) return; last = sig;
    const l = document.createElement('i'); l.style.cssText = `--sa:${s.a};--sb:${s.b};--sc:${s.c}`; const first = !sky.children.length, old = [...sky.children]; sky.append(l);
    const clear = () => old.forEach(o => o.remove()); if (first || matchMedia('(prefers-reduced-motion:reduce)').matches || document.hidden) return clear();
    const [x, y] = spot && Date.now() - spot[2] < 4000 ? spot : [innerWidth * .3, innerHeight * .4], r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 90;
    const a = l.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }], { duration: 1150, easing: 'cubic-bezier(.3,.1,.2,1)' }); a.onfinish = a.oncancel = clear; setTimeout(clear, 1600);
  }

  let now = { h1: 62, h2: 12, c: 1 }, night = false, turn = 0;
  const watchers = [];
  function paint(p = now) {
    now = p; const { h1, h2, c } = p, o = (l, k, h) => `oklch(${l} ${(k * c).toFixed(3)} ${h})`;
    const s = night
      ? { a: o(.36, .11, h1), b: o(.31, .1, h2), c: o(.19, .04, h1), ink: o(.97, .012, h1), soft: o(.84, .035, h1), accent: o(.84, .15, h1), on: o(.2, .05, h1), two: o(.8, .14, h2) }
      : { a: o(.83, .125, h1), b: o(.87, .115, h2), c: o(.925, .06, h1), ink: o(.21, .055, h1), soft: o(.36, .07, h1), accent: o(.43, .16, h1), on: o(.99, .01, h1), two: o(.55, .17, h2) };
    for (const k in s) root.style.setProperty('--' + k, s[k]);
    flood(s);
    root.dataset.sky = night ? 'night' : 'day';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', night ? '#1c1a22' : '#ffffff');
    watchers.forEach(f => f(now, night));
  }

  /* ---- glass that really bends what lies under its rim (Chromium on a computer) ---- */
  const bends = !!navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium') && matchMedia('(hover:hover) and (pointer:fine)').matches;
  let defs, count = 0;
  function lens(el, rim = 26, power = 46) {
    if (!bends) return;
    if (!defs) {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('width', 0); s.setAttribute('height', 0); s.setAttribute('aria-hidden', 'true'); s.style.position = 'absolute';
      document.body.append(s); defs = s;
    }
    const id = 'lens' + ++count; let last = '';
    const make = () => {
      const w = el.offsetWidth, h = el.offsetHeight; if (!w || !h || last === w + 'x' + h) return; last = w + 'x' + h;
      const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2), q = 2, W = Math.ceil(w / q), H = Math.ceil(h / q);
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const px = i * q + 1 - w / 2, py = j * q + 1 - h / 2, qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r;
        const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
        let nx = 0, ny = 0;
        if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; nx = qx / l; ny = qy / l; } else if (qx > qy) nx = 1; else ny = 1;
        const m = Math.pow(Math.max(0, 1 + out / rim), 2.2), k = (j * W + i) * 4;
        d[k] = 128 - Math.sign(px) * nx * m * 127; d[k + 1] = 128 - Math.sign(py) * ny * m * 127; d[k + 2] = 128; d[k + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      document.getElementById(id)?.remove();
      defs.insertAdjacentHTML('beforeend', `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="${power}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
      el.style.backdropFilter = `blur(5px) url(#${id}) saturate(1.5)`;
    };
    new ResizeObserver(make).observe(el); make();
  }

  /* ---- progress as a string: the played part swings with the sound ---- */
  function wave(cv, frac, level, t) {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
    const k = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
    const x = cv.getContext('2d'), st = getComputedStyle(cv);
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h);
    const y = h / 2, p = 8 + (w - 16) * frac; x.lineCap = 'round';
    x.globalAlpha = .24; x.strokeStyle = st.color; x.lineWidth = 5; x.beginPath(); x.moveTo(p, y); x.lineTo(w - 5, y); x.stroke(); x.globalAlpha = 1;
    x.strokeStyle = st.getPropertyValue('--accent'); x.lineWidth = 5; x.beginPath();
    const amp = Math.min(h * .3, 1 + level * h * .62);
    for (let i = 5; i <= p; i += 2) {
      const e = Math.min(1, (i - 5) / 24, (p - i) / 24), v = y + Math.sin(i * .11 - t * .006) * amp * Math.max(0, e);
      i === 5 ? x.moveTo(i, v) : x.lineTo(i, v);
    }
    x.stroke();
    const g = x.createRadialGradient(p - 2, y - 3, 1, p, y, 8); g.addColorStop(0, '#fff'); g.addColorStop(1, st.getPropertyValue('--accent'));
    x.fillStyle = g; x.beginPath(); x.arc(p, y, 7.5, 0, 7); x.fill();
  }

  return {
    toRgb, hash, image, lens, wave, paint,
    onPaint: f => watchers.push(f),
    get now() { return now; }, get night() { return night; },
    setNight(v) { night = v; paint(); },
    hue(h) { turn++; paint({ h1: h, h2: (h + 48) % 360, c: 1.1 }); },
    async from(t) {
      const my = ++turn; let p;
      try { p = pick(await image(t.art || t.big), t.title); } catch { p = { h1: hash(t.title) % 360, h2: (hash(t.title) + 55) % 360, c: 1 }; }
      if (my === turn) paint(p);
    },
  };
})();

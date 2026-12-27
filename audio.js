/* Spotix sound engine: two decks that melt into each other, five-band EQ, space, reverb, live analysis */
'use strict';
const Sound = (() => {
  const on = {};
  const emit = (n, ...a) => (on[n] || []).forEach(f => f(...a));
  const BANDS = [60, 230, 910, 3600, 12000];

  const PRESETS = {
    flat: { name: 'طبيعي', eq: [0, 0, 0, 0, 0] },
    bass: { name: 'بيس ثقيل', eq: [9, 6, 0, 0, 1] },
    clear: { name: 'صوت المطرب', eq: [-4, -1, 4, 5, 2] },
    car: { name: 'سيارة', eq: [6, 2, -2, 3, 5] },
    space: { name: 'يدور حولك', eq: [3, 1, 0, 2, 3], spin: 1 },
    slow: { name: 'بطيء وصدى', eq: [4, 2, 0, -1, -2], rate: .84, wet: .38 },
    fast: { name: 'سريع', eq: [2, 0, 1, 2, 3], rate: 1.2 },
    solo: { name: 'بدون مطرب', eq: [2, 0, 0, 1, 1], solo: 1 },
  };

  let ctx, whole, voice, bus, eq = [], pan, dry, wet, an, master, spinTimer, spinT = 0;
  let decks = [], cur = 0, radio;
  let track = null, want = false, volume = .9, muted = false;
  let fx = { preset: 'flat', eq: [0, 0, 0, 0, 0], rate: 1, wet: 0, spin: 0 }, fade = 4, sleeping = 0;
  let melting = false, token = 0;
  const freq = new Uint8Array(512), levels = { bass: 0, mid: 0, high: 0, beat: 0, all: 0 };
  let avg = 0, lastBeat = 0;

  const deck = () => decks[cur];
  const isRadio = () => track?.src === 'radio', isTv = () => track?.src === 'yt', isOut = () => isRadio() || isTv();
  const el = () => isRadio() ? radio : isTv() ? TV : deck()?.el;

  function boot() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    bus = ctx.createGain();
    let n = bus;
    eq = BANDS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking';
      b.frequency.value = f; b.Q.value = .9; n.connect(b); n = b; return b;
    });
    pan = ctx.createStereoPanner();
    /* a voice usually stands in the middle: left minus right takes most of it away */
    whole = ctx.createGain(); voice = ctx.createGain(); voice.gain.value = 0; n.connect(whole).connect(pan);
    const cut = ctx.createChannelSplitter(2), inv = ctx.createGain(), sum = ctx.createGain(), low = ctx.createBiquadFilter(); inv.gain.value = -1; low.type = 'lowpass'; low.frequency.value = 140;
    n.connect(cut); cut.connect(sum, 0); cut.connect(inv, 1); inv.connect(sum); n.connect(low).connect(voice); sum.connect(voice); voice.connect(pan);
    dry = ctx.createGain(); wet = ctx.createGain(); wet.gain.value = 0;
    const room = ctx.createConvolver(), len = ctx.sampleRate * 2.6 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8); }
    room.buffer = ir;
    const mix = ctx.createGain();
    pan.connect(dry).connect(mix); pan.connect(room).connect(wet).connect(mix);
    an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .78;
    const guard = ctx.createDynamicsCompressor(); guard.threshold.value = -4; guard.ratio.value = 12; guard.attack.value = .003;
    master = ctx.createGain(); master.gain.value = muted ? 0 : volume;
    mix.connect(an); mix.connect(guard).connect(master).connect(ctx.destination);
    for (let i = 0; i < 2; i++) {
      const a = new Audio(); a.crossOrigin = 'anonymous'; a.preload = 'auto';
      const g = ctx.createGain(); g.gain.value = 0;
      ctx.createMediaElementSource(a).connect(g).connect(bus);
      const d = { el: a, g };
      a.addEventListener('timeupdate', () => { if (d === deck() && !isOut()) tick(); });
      a.addEventListener('ended', () => { if (d === deck() && !melting && !isOut()) emit('end'); });
      a.addEventListener('error', () => { if (d === deck() && a.getAttribute('src') && !isOut()) emit('fail'); });
      a.addEventListener('waiting', () => { if (d === deck() && !isOut()) emit('wait', true); });
      a.addEventListener('playing', () => { if (d === deck() && !isOut()) emit('wait', false); });
      decks.push(d);
    }
    radio = new Audio(); radio.preload = 'none';
    radio.addEventListener('error', () => { if (isRadio() && radio.getAttribute('src')) emit('fail'); });
    radio.addEventListener('waiting', () => isRadio() && emit('wait', true));
    radio.addEventListener('playing', () => isRadio() && emit('wait', false));
    apply();
  }
  const ramp = (p, v, s) => { const t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + s); };
  function curve(g, up, s) {
    const t = ctx.currentTime, n = 32, c = new Float32Array(n), from = g.gain.value;
    for (let i = 0; i < n; i++) { const x = i / (n - 1); c[i] = up ? Math.sin(x * Math.PI / 2) : from * Math.cos(x * Math.PI / 2); }
    g.gain.cancelScheduledValues(t); g.gain.setValueCurveAtTime(c, t, s);
  }
  const setRate = (a, r) => { a.preservesPitch = a.webkitPreservesPitch = fx.rate === 1; a.playbackRate = r; };

  function tick() {
    const a = el(); if (!a) return;
    emit('time', a.currentTime, length());
    if (isOut() || melting || !want || sleeping === 'end') return;
    const left = (length() - a.currentTime) / (a.playbackRate || 1);
    const f = Math.min(fade, length() / 5);
    if (f > .4 && length() > 8 && left < f && left > .1) emit('near', f);
  }
  const length = () => { const a = el(); return isRadio() ? 0 : a && isFinite(a.duration) && a.duration ? a.duration : track?.dur || 0; };

  function quiet(my, s) { decks.forEach(d => { if (!d.el.paused) { curve(d.g, false, s); setTimeout(() => { if (my === token) d.el.pause(); }, s * 1000 + 20); } }); }
  /* start a track; the old one melts away for `melt` seconds */
  async function load(t, { melt = .35, at = 0, play = true } = {}) {
    boot();
    const my = ++token, prev = track, old = deck();
    if (play) ctx.resume().catch(() => {});
    want = play; track = t; emit('track', t);
    if (prev && prev.src === 'radio') { radio.pause(); radio.removeAttribute('src'); radio.load(); }
    if (t.src !== 'yt') TV.close();
    if (t.src === 'yt') {
      quiet(my, Math.max(.3, Math.min(melt, 2)));
      emit('state', want); emit('wait', play); if (!play) { emit('wait', false); TV.close(); return; }
      try { await TV.open(t.vid, true, at); } catch { if (my === token) emit('fail'); } return;
    }
    if (t.src === 'radio') {
      quiet(my, .3);
      radio.src = t.url; radio.volume = muted ? 0 : volume;
      emit('state', want);
      if (play) try { await radio.play(); } catch (e) { if (my === token && e.name === 'NotAllowedError') halt(); }
      return;
    }
    cur = 1 - cur;
    const d = deck();
    d.el.pause(); d.g.gain.cancelScheduledValues(0); d.g.gain.value = 0;
    d.el.src = Saved.url(t.id) || t.url;
    let rate = fx.rate;
    /* close tempos: the new song enters on the old one's speed, then relaxes to its own */
    if (melt > 1 && prev?.bpm && t.bpm && fx.rate === 1) { const r = prev.bpm / t.bpm; if (Math.abs(r - 1) < .08) rate = r; }
    setRate(d.el, rate);
    if (at) d.el.currentTime = at;
    emit('state', want); emit('wait', play);
    if (!play) { old.el.pause(); d.g.gain.value = 1; return; }
    try { await d.el.play(); } catch (e) {
      if (my !== token) return;
      if (e.name === 'NotAllowedError') halt();
      return;
    }
    if (my !== token) return;
    if (!want) { d.el.pause(); d.g.gain.value = 1; old.el.pause(); return; }
    melting = melt > 1;
    curve(d.g, true, melt);
    if (!old.el.paused) curve(old.g, false, melt);
    setTimeout(() => {
      if (my !== token) return;
      melting = false; old.el.pause(); old.el.removeAttribute('src'); old.el.load();
      if (rate !== fx.rate) { let i = 0; const go = setInterval(() => { if (my !== token || ++i > 40) { clearInterval(go); if (my === token) setRate(d.el, fx.rate); return; } setRate(d.el, rate + (fx.rate - rate) * i / 40); }, 60); }
    }, melt * 1000 + 40);
  }
  function halt() { want = false; emit('state', false); emit('wait', false); }

  /* switch on and off like a real turntable: the platter gains speed, the platter runs down */
  let spinner;
  function platter(a, from, to, ms, then) {
    clearInterval(spinner); const t0 = performance.now();
    a.preservesPitch = a.webkitPreservesPitch = false;
    spinner = setInterval(() => {
      const x = Math.min(1, (performance.now() - t0) / ms), r = from + (to - from) * (to > from ? x : x * x);
      a.playbackRate = Math.max(.0626, r);
      if (x === 1) { clearInterval(spinner); setRate(a, fx.rate); then && then(); }
    }, 25);
  }
  async function toggle(force) {
    if (!track) return;
    const go = force ?? !want; if (go === want) return;
    want = go; emit('state', want);
    const a = el(), d = deck();
    if (go) ctx.resume().catch(() => {});
    if (isRadio()) {
      if (go) { radio.src = track.url; radio.play().catch(() => emit('fail')); } else { radio.pause(); radio.removeAttribute('src'); radio.load(); }
      return;
    }
    if (isTv()) { if (!go) TV.pause(); else if (TV.up) TV.play(); else { emit('wait', true); TV.open(track.vid, true, 0).catch(() => emit('fail')); } return; }
    if (go) {
      try { await a.play(); } catch (e) { if (want && e.name !== 'AbortError') halt(); return; }
      if (!want) return;
      ramp(d.g.gain, 1, .28); platter(a, .4 * fx.rate, fx.rate, 320);
    } else {
      if (melting) { const o = decks[1 - cur]; o.el.pause(); melting = false; token++; }
      const t = track;
      d.g.gain.cancelScheduledValues(0); ramp(d.g.gain, 0, .42);
      platter(a, fx.rate, .1, 420, () => { if (!want && t === track) a.pause(); });
    }
  }

  function apply() {
    if (!ctx) return;
    eq.forEach((b, i) => ramp(b.gain, fx.eq[i], .15));
    ramp(whole.gain, fx.solo ? 0 : 1, .3); ramp(voice.gain, fx.solo ? 1.15 : 0, .3); ramp(wet.gain, fx.wet, .3); ramp(dry.gain, 1 - fx.wet * .4, .3);
    decks.forEach(d => setRate(d.el, fx.rate));
    clearInterval(spinTimer);
    if (fx.spin) spinTimer = setInterval(() => { spinT += .05; pan.pan.linearRampToValueAtTime(Math.sin(spinT * .8) * .92, ctx.currentTime + .05); }, 50);
    else ramp(pan.pan, 0, .3);
  }
  function setVolume(v, m = false) {
    volume = v; muted = m; const x = m ? 0 : v;
    if (ctx) ramp(master.gain, x, .06);
    if (radio) radio.volume = x; TV.volume(v, m);
    emit('volume', v, m);
  }

  /* read once per frame by the 3D stage */
  function read(now) {
    const live = want && track;
    let b = 0, m = 0, h = 0;
    if (live && !isOut() && an) {
      an.getByteFrequencyData(freq);
      for (let i = 1; i < 7; i++) b += freq[i];
      for (let i = 12; i < 70; i++) m += freq[i];
      for (let i = 90; i < 260; i++) h += freq[i];
      b /= 6 * 255; m /= 58 * 255; h /= 170 * 255;
    } else if (live) {
      /* a station or a video cannot be analysed, so the glass moves by itself, softly */
      const t = now / 1000, u = isTv() ? 1.5 : 1; b = .36 + .14 * Math.sin(t * 2.1 * u) + .06 * Math.sin(t * 5.3); m = .3 + .09 * Math.sin(t * 1.3 * u + 1); h = .16 + .05 * Math.sin(t * 3.1);
      for (let i = 0; i < 512; i++) freq[i] = 96 + 42 * Math.sin(t * 1.6 * u + i * .09) + 26 * Math.sin(t * 2.9 - i * .23);
    } else for (let i = 0; i < 512; i++) freq[i] *= .9;
    const k = (a, v, s) => a + (v - a) * s;
    levels.bass = k(levels.bass, b, b > levels.bass ? .55 : .12);
    levels.mid = k(levels.mid, m, .25); levels.high = k(levels.high, h, .3);
    levels.all = k(levels.all, (b + m + h) / 3, .2);
    avg = k(avg, b, .03);
    if (live && !isOut() && b > avg * 1.14 && b > .4 && now - lastBeat > 260) { lastBeat = now; levels.beat = 1; } else levels.beat *= .9;
    return levels;
  }

  TV.on('end', () => { if (isTv()) emit('end'); }); TV.on('fail', () => { if (isTv()) emit('fail'); }); TV.on('stuck', () => emit('stuck'));
  TV.on('wait', w => { if (isTv()) emit('wait', w); });
  TV.on('playing', () => { if (isTv() && !want) { want = true; emit('state', true); } }); TV.on('paused', () => { if (isTv() && want && !document.hidden) { want = false; emit('state', false); } });
  setInterval(() => { if (isTv() && want) emit('time', TV.currentTime, length()); }, 250);
  return {
    PRESETS, freq, levels, read, load, toggle,
    on: (n, f) => (on[n] ||= []).push(f),
    seek(s) { const a = el(); if (a && !isRadio() && (!isTv() || TV.up) && length()) { a.currentTime = Math.max(0, Math.min(length() - .2, s)); emit('time', a.currentTime, length()); } },
    get time() { return el()?.currentTime || 0; }, get length() { return length(); },
    get playing() { return want; }, get track() { return track; }, get volume() { return volume; }, get muted() { return muted; },
    get fx() { return fx; }, get fade() { return fade; },
    setVolume,
    preset(id) { const p = PRESETS[id]; if (!p) return; fx = { preset: id, eq: [...p.eq], rate: p.rate || 1, wet: p.wet || 0, solo: p.solo || 0, spin: p.spin || 0 }; apply(); },
    band(i, v) { fx.eq[i] = v; fx.preset = 'mine'; apply(); },
    restore(o) { if (o) { fx = { ...fx, ...o, eq: (o.eq || fx.eq).slice(0, 5).map(Number) }; } apply(); },
    setFade(s) { fade = s; },
    sleep(v) { sleeping = v; }, get sleeping() { return sleeping; },
  };
})();

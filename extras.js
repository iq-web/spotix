/* Spotix extras: air (rain, sea, fire, night) made live, the guessing game, and the song card */
'use strict';
const Air = (() => {
  let ctx, noise; const on = {}, KIND = { rain: 'مطر', sea: 'بحر', fire: 'نار', night: 'ليل' };
  function start(k) {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + .04 * w) / 1.02; d[i] = w * .35 + b * 3; } }
    const out = ctx.createGain(), all = []; out.gain.value = 0; out.connect(ctx.destination);
    const hiss = (type, f, q, g) => { const s = ctx.createBufferSource(), a = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = noise; s.loop = true; s.loopStart = Math.random(); a.type = type; a.frequency.value = f; a.Q.value = q; v.gain.value = g; s.connect(a).connect(v).connect(out); s.start(0, Math.random() * 3); all.push(s); return v; };
    const swell = (v, hz, depth) => { const l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = hz; g.gain.value = depth; l.connect(g).connect(v.gain); l.start(); all.push(l); };
    let timer; const tick = (f, lo, hi) => { const go = () => { f(); timer = setTimeout(go, lo + Math.random() * (hi - lo)); }; go(); };
    const pip = (f, len, g, type = 'sine') => { const o = ctx.createOscillator(), v = ctx.createGain(), t = ctx.currentTime; o.type = type; o.frequency.value = f; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .004); v.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(v).connect(out); o.start(t); o.stop(t + len); };
    if (k === 'rain') { hiss('highpass', 1800, .4, .5); hiss('bandpass', 700, .5, .35); tick(() => pip(900 + Math.random() * 1800, .05, .05), 30, 160); }
    if (k === 'sea') { const a = hiss('lowpass', 520, .3, .7); swell(a, .09, .5); const b = hiss('highpass', 2400, .3, .12); swell(b, .09, .11); }
    if (k === 'fire') { hiss('lowpass', 240, .4, 1.1); tick(() => pip(140 + Math.random() * 1400, .02 + Math.random() * .03, .16, 'square'), 25, 320); }
    if (k === 'night') { hiss('lowpass', 300, .3, .22); tick(() => { for (let i = 0; i < 4; i++) setTimeout(() => pip(4300 + Math.random() * 120, .045, .05), i * 62); }, 700, 1700); }
    return { out, stop() { clearTimeout(timer); out.gain.linearRampToValueAtTime(0, ctx.currentTime + .4); setTimeout(() => { all.forEach(s => s.stop()); out.disconnect(); }, 500); } };
  }
  return { KIND, level: k => on[k]?.v || 0, set(k, v) { if (!v) { on[k]?.n.stop(); delete on[k]; return; } on[k] ||= { n: start(k) }; on[k].v = v; const g = on[k].n.out.gain; g.cancelScheduledValues(0); g.setTargetAtTime(v * .55, ctx.currentTime, .12); }, get any() { return Object.keys(on).length > 0; } };
})();

/* who is singing? five rounds, ten seconds each */
const Game = (() => {
  const a = new Audio(); let pool = [], round = 0, points = 0, song, t0, timer, open = false;
  const box = () => document.querySelector('#game-in');
  const show = h => { const b = box(); b.innerHTML = h; b.firstElementChild?.animate?.([{ opacity: 0, transform: 'translateY(26px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' }); };
  const stop = () => { clearTimeout(timer); a.pause(); a.removeAttribute('src'); };
  async function ask() {
    song = pool.pop(); if (!song || round >= 5) return finish(); round++;
    const names = [song.artist, ...mix(Data.gameNames.filter(n => n !== song.artist)).slice(0, 3)];
    show(`<div class="game-q"><p>${round} من 5</p><div class="game-disc"><i></i><i></i><i></i><i></i><i></i></div><h2>منو يغني؟</h2><div class="game-time"><i></i></div><div class="game-a">${mix(names).map(n => `<button class="btn quiet" data-guess="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>`);
    a.src = song.url; a.volume = .9; try { await a.play(); } catch { if (open) return ask(); return; }
    if (!open) return stop(); t0 = performance.now(); $('.game-time i', box())?.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 10000, fill: 'forwards' }); timer = setTimeout(() => guess(null), 10000);
  }
  function guess(name) {
    if (!t0) return; const right = name === song.artist, p = right ? Math.max(20, Math.round(100 - (performance.now() - t0) / 125)) : 0; t0 = 0; clearTimeout(timer); points += p;
    $$('[data-guess]', box()).forEach(b => { b.disabled = true; b.classList.add(b.dataset.guess === song.artist ? 'right' : b.dataset.guess === name ? 'wrong' : 'off'); });
    $('.game-q h2', box()).textContent = right ? `صح! +${p}` : `هذا ${song.artist}`; if (right) burst($('.right', box()));
    timer = setTimeout(() => open && ask(), 1900);
  }
  function finish() { stop(); const best = points > (S.best || 0); if (best) { S.best = points; save(); } show(`<div class="game-q"><h2>${points >= 350 ? 'سمّيع درجة أولى!' : points >= 180 ? 'أذنك زينة' : 'جرّب مرة ثانية'}</h2><strong class="game-n">${points}</strong><p>${best ? 'رقمك القياسي الجديد' : 'أعلى نتيجة إلك: ' + (S.best || 0)}</p><button class="btn" data-act="game">العب بعد</button></div>`); if (best) burst($('.game-n', box())); }
  return {
    async start() { open = true; round = points = 0; const d = $('#game'); if (!d.open) d.showModal(); Sound.toggle(false); show('<div class="game-q"><h2>نجهّز الأغاني…</h2></div>'); try { pool = mix(await Data.game()); if (open) ask(); } catch { show('<div class="game-q"><h2>اللعبة ما وصلت</h2><p>شوف النت وجرّب مرة ثانية.</p></div>'); } },
    guess, close() { open = false; t0 = 0; stop(); },
  };
})();

/* a picture of the song in its own colours, to send to friends */
async function songCard(t) {
  await document.fonts.ready; const c = document.createElement('canvas'), W = c.width = 1080, H = c.height = 1350, x = c.getContext('2d'), p = Look.now, o = (l, k, h, a = 1) => `oklch(${l} ${k * p.c} ${h} / ${a})`;
  x.fillStyle = o(.92, .06, p.h1); x.fillRect(0, 0, W, H);
  for (const [cx, cy, r, h] of [[900, 180, 900, p.h1], [80, 900, 850, p.h2], [900, 1350, 600, p.h1]]) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, o(.8, .15, h)); g.addColorStop(1, o(.8, .15, h, 0)); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  const R = (a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  x.save(); x.shadowColor = o(.3, .08, p.h1, .5); x.shadowBlur = 70; x.shadowOffsetY = 44; x.fillStyle = 'rgba(255,255,255,.55)'; R(150, 130, 780, 780, 96); x.fill(); x.restore(); x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 5; R(150, 130, 780, 780, 96); x.stroke();
  x.save(); R(184, 164, 712, 712, 70); x.clip(); let i; try { i = await Look.image(t.big || t.art); } catch { try { i = await Look.image(t.art); } catch {} } if (i) { const s = Math.min(i.width, i.height); x.drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 184, 164, 712, 712); } const g = x.createLinearGradient(184, 164, 896, 876); g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(.36, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(184, 164, 712, 712); x.restore();
  x.textAlign = 'center'; x.fillStyle = o(.22, .06, p.h1); let z = 92; do x.font = `800 ${z}px Alexandria, sans-serif`; while (x.measureText(t.title).width > 920 && (z -= 4) > 40); x.fillText(t.title, W / 2, 1050, 940); x.font = '500 50px Alexandria, sans-serif'; x.fillStyle = o(.36, .07, p.h1); x.fillText(t.artist, W / 2, 1138, 940); x.font = '800 44px Alexandria, sans-serif'; x.fillStyle = o(.43, .16, p.h1); x.fillText('Spotix', W / 2, 1270);
  return new Promise(r => c.toBlob(r, 'image/png'));
}

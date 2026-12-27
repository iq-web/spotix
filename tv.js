/* Spotix screen: YouTube's own player inside a glass frame. It always stays visible while it plays, as YouTube asks. */
'use strict';
const TV = (() => {
  const box = document.createElement('div'); box.id = 'tv'; box.className = 'tv'; box.hidden = true; box.innerHTML = '<button class="tv-side" data-act="tv-side" aria-label="انقل الشاشة للجهة الثانية"><span><svg class="ic"><use href="#i-swap"/></svg></span></button><div class="tv-in"><div id="tv-yt"></div></div>';
  let api, player, ready, vid = '', wish = false, vol = 90, shut = false, on = {}, mode = '', ramp;
  const load = () => api ||= new Promise((ok, no) => {
    const old = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { old?.(); ok(); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; no(new Error('youtube')); }; document.head.append(s);
  });
  const make = () => ready ||= load().then(() => new Promise(ok => {
    player = new YT.Player('tv-yt', { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, origin: location.origin }, events: {
      onReady: () => ok(player), onError: e => on.fail?.(e.data), onAutoplayBlocked: () => { if (vid && wish) on.stuck?.(); },
      onStateChange: e => { const s = e.data; if (s === 1) { on.wait?.(false); on.playing?.(); } else if (s === 3) on.wait?.(true); else if (s === 0) on.end?.(); else if (s === 2) on.paused?.(); },
    } });
  })).catch(e => { ready = null; throw e; });
  const setVol = v => { try { player?.setVolume(Math.round(v)); } catch {} };
  function slide(to, ms, then) { clearInterval(ramp); let from = 0; try { from = player.getVolume(); } catch {} const t0 = performance.now(); ramp = setInterval(() => { const x = Math.min(1, (performance.now() - t0) / ms); setVol(from + (to - from) * x); if (x === 1) { clearInterval(ramp); then?.(); } }, 30); }
  const loud = () => shut ? 0 : vol;

  /* ---- where the screen stands: in the hero, on the stage, or small in the corner ---- */
  let raf = 0, right = false;
  function place(jump) {
    if (box.hidden) return;
    const now = document.querySelector('#now'), host = !now.hidden && !now.classList.contains('leaving') ? document.querySelector('#now-stage') : document.querySelector('#hero-stage');
    let m = 'mini', r;
    if (host) { const b = host.getBoundingClientRect(), s0 = host.id === 'now-stage' ? now.getBoundingClientRect().y : 0, s = Stage.slot(b.width, b.height); r = { x: b.x + s.x, y: b.y - s0 + s.y, w: s.w, h: s.h }; if (host.id === 'now-stage') m = 'now'; else if (b.width && r.y > -r.h * .35) m = 'hero'; }
    if (m === 'mini') { const small = innerWidth < 900, w = small ? 208 : 356; r = { w, h: 200, x: right ? innerWidth - w - (small ? 24 : 170) : small ? 14 : 30, y: innerHeight - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dock') || 0) - 214 }; }
    const was = mode, old = was && !jump && box.getBoundingClientRect(); mode = m; box.dataset.at = m;
    const top = m === 'hero' ? r.y + scrollY : r.y; box.style.position = m === 'hero' ? 'absolute' : 'fixed';
    box.style.left = r.x + 'px'; box.style.top = top + 'px'; box.style.width = r.w + 'px'; box.style.height = r.h + 'px';
    box.classList.toggle('gone', m === 'mini' && !wish);
    if (old && was !== m && old.width) box.animate([{ transform: `translate(${old.x - r.x}px,${old.y - r.y}px) scale(${old.width / r.w},${old.height / r.h})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 620, easing: 'cubic-bezier(.2,.9,.2,1)' });
  }
  const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };
  addEventListener('scroll', soon, { passive: true, capture: true }); addEventListener('resize', () => place(true));
  document.addEventListener('DOMContentLoaded', () => document.body.append(box)); if (document.body) document.body.append(box);

  return {
    box, place, swap() { const a = box.getBoundingClientRect(); right = !right; place(true); const b = box.getBoundingClientRect(); box.animate([{ transform: `translateX(${a.x - b.x}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.2,1)' }); }, warm: () => load().catch(() => {}), on: (n, f) => { on[n] = f; },
    async open(id, play, at = 0) {
      wish = play; box.hidden = false; document.body.classList.add('tv-on'); Stage.tv(true); place();
      const same = vid === id; vid = id; const p = await make(); if (vid !== id) return; clearInterval(ramp);
      if (same && p.getPlayerState() > 0) { p.seekTo(at, true); if (wish) p.playVideo(); } else wish ? p.loadVideoById(id, at) : p.cueVideoById(id, at);
      setVol(0); slide(loud(), 500);
      setTimeout(() => { if (vid === id && wish && p.getPlayerState() === 5) on.stuck?.(); }, 5000); /* -1 is also an ad playing first: no hint then */
    },
    close() { if (box.hidden) return; vid = ''; wish = false; const end = () => { if (vid) return; try { player?.stopVideo(); } catch {} box.hidden = true; mode = ''; document.body.classList.remove('tv-on'); Stage.tv(false); }; player?.getVolume ? slide(0, 260, end) : end(); },
    play() { wish = true; try { player.playVideo(); } catch {} slide(loud(), 300); place(); },
    pause() { wish = false; if (!player?.pauseVideo) return; slide(0, 320, () => { if (!wish) { player.pauseVideo(); place(); } }); },
    get up() { return !!vid; }, get started() { return !!vid && !!player?.getPlayerState; },
    get currentTime() { try { return player.getCurrentTime() || 0; } catch { return 0; } }, set currentTime(s) { try { player.seekTo(s, true); } catch {} },
    get duration() { try { return player.getDuration() || 0; } catch { return 0; } }, playbackRate: 1,
    volume(v, m) { vol = v * 100; shut = m; if (wish) { clearInterval(ramp); setVol(loud()); } },
  };
})();

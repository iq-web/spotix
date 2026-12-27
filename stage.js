/* Spotix stage: a real 3D glass body with the cover cast inside, moved by the sound */
'use strict';
const Stage = (() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
  const touch = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)');
  const PINS = 84, SHARDS = touch ? 90 : 170;
  let intro = 1, frameBox, shards, bits = [], tvOn = false, lay = [], sharp = touch ? 520000 : 900000, bead, glow, T, R, scene, cam, world, spin, art, glass, crown, drops = [], bodies = {}, shape = 'disc', envRT, pm;
  let box, seen = true, busy = false, lastScroll = 0, slow = 0, frames = 0, prevT = 0, level = 0;
  let yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0, turn = 0, speed = 0, flip = 1, nextArt = null, pop = 0;
  const cbs = { tap() {}, scrub() {}, drop() {} };
  const canvas = document.createElement('canvas');
  canvas.className = 'stage-canvas'; canvas.setAttribute('aria-hidden', 'true');

  async function start(host) {
    move(host);
    if (/[?&]flat\b/.test(location.search)) { document.documentElement.classList.add('no3d'); return false; }
    try {
      T = await import(CDN);
      R = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { document.documentElement.classList.add('no3d'); return false; }
        R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
    if ('transmissionResolutionScale' in R) R.transmissionResolutionScale = touch ? .6 : 1;
    scene = new T.Scene(); cam = new T.PerspectiveCamera(30, 1, .1, 50); cam.position.z = 8.5; intro = 0;
    pm = new T.PMREMGenerator(R);
    world = new T.Group(); spin = new T.Group(); world.add(spin); scene.add(world);
    const sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(-3, 5, 6); scene.add(sun);

    /* the light behind the glass: this is what the glass bends */
    glow = new T.Mesh(new T.PlaneGeometry(7.4, 7.4), new T.ShaderMaterial({
      blending: T.NoBlending, depthWrite: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() }, c: { value: new T.Color() }, t: { value: 0 }, l: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform vec3 a, b, c; uniform float t, l;
        void main(){
          float r = length(v), g = atan(v.y, v.x);
          float w = sin(v.x * 5. + sin(v.y * 4. + t * .5) * 1.4 + t * .4) * .5 + .5;
          vec3 k = mix(a, b, smoothstep(-.7, .7, v.x * .8 - v.y * .6 + sin(t * .3) * .25));
          k = mix(k, c, w * w * .55 + .25 * smoothstep(.0, .5, .5 - abs(r - .34 - l * .08) * 7.));
          float m = 1. - smoothstep(.6 + .012 * sin(g * 5. + t), .755, r);
          gl_FragColor = vec4(k, 1.);
          #include <colorspace_fragment>
          gl_FragColor *= vec4(m);
        }`,
    }));
    glow.position.z = -1.1; glow.renderOrder = -1; scene.add(glow);

    glass = new T.MeshPhysicalMaterial({
      transmission: 1, thickness: .55, ior: 1.47, roughness: .025, metalness: 0, clearcoat: 1, clearcoatRoughness: .02,
      iridescence: .3, iridescenceIOR: 1.35, iridescenceThicknessRange: [120, 420], dispersion: 1.6, envMapIntensity: .95, attenuationDistance: 3.2,
    });
    bodies = { disc: disc(), slab: slab(), drop: drop() };
    for (const k in bodies) { spin.add(bodies[k]); bodies[k].visible = !tvOn && k === shape; }

    const pin = new T.CapsuleGeometry(.026, 1, 4, 10); pin.translate(0, .5, 0);
    crown = new T.InstancedMesh(pin, new T.MeshPhysicalMaterial({ roughness: .18, clearcoat: 1, envMapIntensity: 1.1 }), PINS);
    crown.frustumCulled = false; world.add(crown);
    bead = new T.MeshPhysicalMaterial({ transparent: true, opacity: .38, roughness: .04, clearcoat: 1, envMapIntensity: .9 });
    const ball = new T.SphereGeometry(1, 40, 28);
    for (let i = 0; i < 6; i++) { const m = new T.Mesh(ball, bead); m.userData = { a: i / 6 * 6.283, r: 1.96 + (i % 3) * .08, s: .07 + (i * 37 % 10) * .011 }; drops.push(m); world.add(m); }

    /* splinters of glass that ride around the body and fly apart when the song changes */
    shards = new T.InstancedMesh(new T.OctahedronGeometry(1, 0), new T.MeshPhysicalMaterial({ roughness: .08, clearcoat: 1, envMapIntensity: 1.5, flatShading: true }), SHARDS); shards.frustumCulled = false; world.add(shards);
    for (let i = 0; i < SHARDS; i++) bits.push({ a: Math.random() * 6.283, r: 2.05 + Math.random() * .32, z: (Math.random() - .5) * 1.1, s: .012 + Math.pow(Math.random(), 3) * .05, w: .05 + Math.random() * .16, v: 0, q: Math.random() * 6, d: 0 });
    tint(Look.now, Look.night); Look.onPaint(tint);
    if (nextArt) { const n = nextArt; nextArt = null; await cover(n, true); }
    if (tvOn) tv(true);
    new ResizeObserver(size).observe(canvas); size();
    new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }).observe(canvas);
    addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
    hands(); requestAnimationFrame(frame);
    return true;
  }

  /* a turned glass puck; its rim is cut with real grooves like a record */
  function disc() {
    const p = [], r = 1.52, h = .2, b = .15, v = (x, y) => p.push(new T.Vector2(x, y));
    v(0, -h); v(r - b, -h);
    for (let i = 1; i < 14; i++) { const a = -Math.PI / 2 + i / 14 * Math.PI; v(r - b + Math.cos(a) * b, Math.sin(a) * h); }
    for (let i = 0; i <= 80; i++) { const x = (r - b) - i / 80 * (r - b - 1.0); v(x, h + .011 * Math.sin(x * 92) * Math.sin(i / 80 * Math.PI)); }
    for (let i = 1; i <= 12; i++) { const k = 1 - i / 12; v(1.0 * k, h + .05 * (1 - k * k)); }
    const g = new T.LatheGeometry(p, touch ? 96 : 160); g.rotateX(Math.PI / 2);
    const o = new T.Group(); o.add(new T.Mesh(g, glass));
    const a = face(new T.CircleGeometry(1.0, 90)); a.position.z = -.02; o.add(a);
    const hub = new T.Mesh(new T.SphereGeometry(.085, 32, 20), glass); hub.position.z = .27; hub.scale.z = .5; o.add(hub);
    return o;
  }
  function round(w, r, h = w, s = new T.Shape()) {
    const a = w / 2, b = h / 2;
    s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2);
    s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
    return s;
  }
  function slab() {
    const o = new T.Group(), g = new T.ExtrudeGeometry(round(2.1, .3), { depth: .3, bevelEnabled: true, bevelSize: .13, bevelThickness: .13, bevelSegments: 10, curveSegments: 20 });
    g.translate(0, 0, -.15); o.add(new T.Mesh(g, glass));
    const f = new T.ShapeGeometry(round(1.86, .2), 16), u = f.attributes.uv, q = f.attributes.position;
    for (let i = 0; i < u.count; i++) u.setXY(i, q.getX(i) / 1.86 + .5, q.getY(i) / 1.86 + .5);
    const a = face(f); a.position.z = -.1; o.add(a); return o;
  }
  /* the glass frame around the video, cut to the size of the screen */
  const slot = (w, h) => { let vw = Math.min(w * .8, (h - 60) * 1.45, 980), vh = Math.max(200, vw * 9 / 16); if (vw < 200) vw = 200; return { x: (w - vw) / 2, y: (h - vh) / 2, w: vw, h: vh }; };
  function setFrame() {
    if (!T || !tvOn) return; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return;
    const u = 2 * 8.5 * Math.tan(cam.fov * Math.PI / 360) / h, s = slot(w, h), W = s.w * u, H = s.h * u, e = .13;
    if (frameBox) { frameBox.geometry.dispose(); world.remove(frameBox); }
    const o = round(W + e * 2, .34, H + e * 2); o.holes.push(round(W - .06, .2, H - .06, new T.Path()));
    const g = new T.ExtrudeGeometry(o, { depth: .14, bevelEnabled: true, bevelSize: .07, bevelThickness: .09, bevelSegments: 8, curveSegments: 18 }); g.translate(0, 0, -.07);
    frameBox = new T.Mesh(g, glass); world.add(frameBox);
    /* the sound pins walk around the frame instead of a circle */
    const A = W / 2 + .3, B = H / 2 + .3, r = .42, side = [2 * (A - r), 2 * (B - r)], arc = Math.PI * r / 2, all = 2 * (side[0] + side[1]) + 4 * arc; lay = [];
    for (let i = 0; i < PINS; i++) {
      let d = ((i + .5) / PINS * all + side[0] / 2) % all, x, y, a;
      const seg = [[side[0], t => [-A + r + t, B, Math.PI / 2]], [arc, t => { const q = Math.PI / 2 - t / r; return [A - r + Math.cos(q) * r, B - r + Math.sin(q) * r, q]; }], [side[1], t => [A, B - r - t, 0]], [arc, t => { const q = -t / r; return [A - r + Math.cos(q) * r, -B + r + Math.sin(q) * r, q]; }], [side[0], t => [A - r - t, -B, -Math.PI / 2]], [arc, t => { const q = -Math.PI / 2 - t / r; return [-A + r + Math.cos(q) * r, -B + r + Math.sin(q) * r, q]; }], [side[1], t => [-A, -B + r + t, Math.PI]], [arc, t => { const q = Math.PI - t / r; return [-A + r + Math.cos(q) * r, B - r + Math.sin(q) * r, q]; }]];
      for (const [l, f] of seg) { if (d <= l) { [x, y, a] = f(d); break; } d -= l; } lay.push([x, y, a]);
    }
  }
  function tv(v) { tvOn = v; if (!T) return; for (const k in bodies) bodies[k].visible = !v && k === shape; if (frameBox) frameBox.visible = v; if (v) { setFrame(); burst(.8); } }
  function burst(p = 1) { if (calm.matches) return; bits.forEach(b => { b.v += p * (.5 + Math.random() * 1.5); b.d += (Math.random() - .5) * 9 * p; }); pop = Math.max(pop, .09 * p); }
  function drop() {
    const o = new T.Group(), g = new T.SphereGeometry(1.42, touch ? 56 : 88, touch ? 36 : 56), m = new T.Mesh(g, glass);
    m.userData.dir = g.attributes.normal.array.slice(); o.add(m); o.userData.skin = m;
    const a = face(new T.CircleGeometry(1.12, 80)); a.position.z = -.35; o.add(a); return o;
  }
  function face(g) {
    art ||= new T.MeshBasicMaterial({ toneMapped: false, side: 2 });
    return new T.Mesh(g, art);
  }
  /* a drop of glass whose skin is pushed by the sound; normals are exact, so there is no seam */
  function melt(t, l) {
    const m = bodies.drop.userData.skin, d = m.userData.dir, p = m.geometry.attributes.position, n = m.geometry.attributes.normal, P = p.array, N = n.array;
    const A = .018 + l.bass * .075, B = .008 + l.high * .05;
    for (let i = 0; i < d.length; i += 3) {
      const x = d[i], y = d[i + 1], z = d[i + 2];
      const a = x * 2.4 + t, b = y * 3 + t * 1.3, c = z * 2.7 - t * .9, e = (x + y) * 7 + t * 2.6;
      const f = 1 + A * (Math.sin(a) + Math.sin(b) + Math.sin(c)) + B * Math.sin(e), ce = B * 7 * Math.cos(e);
      const gx = A * 2.4 * Math.cos(a) + ce, gy = A * 3 * Math.cos(b) + ce, gz = A * 2.7 * Math.cos(c), k = gx * x + gy * y + gz * z;
      let nx = x * f - (gx - x * k), ny = y * f - (gy - y * k), nz = z * f - (gz - z * k); const q = 1 / Math.hypot(nx, ny, nz);
      P[i] = x * f * 1.42; P[i + 1] = y * f * 1.42; P[i + 2] = z * f * 1.42; N[i] = nx * q; N[i + 1] = ny * q; N[i + 2] = nz * q;
    }
    p.needsUpdate = n.needsUpdate = true;
  }

  /* the room reflected in the glass is lit in the song's colours */
  function tint(p, night) {
    if (!T) return;
    const col = (l, c, h) => new T.Color(...Look.toRgb(l, c * p.c, h)), room = new T.Scene(), keep = [];
    const add = (geo, c, k, x, y, z, sx, sy, sz) => { const m = new T.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), side: 2 }); const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.lookAt(0, 0, 0); room.add(o); keep.push(m); };
    const S = new T.SphereGeometry(1, 24, 16), B = new T.PlaneGeometry(1, 1), W = new T.Color(1, 1, 1);
    add(S, col(night ? .34 : .86, .08, p.h1), 1, 0, 0, 0, 20, 20, 20);
    add(B, W, 9, -5, 6, 5, 5, 2.4, 1); add(B, W, 5, 7, 2, 4, 1.2, 7, 1); add(B, W, 3, 0, -7, 3, 8, 1, 1);
    add(B, col(.72, .19, p.h1), 4, -7, -2, 2, 3, 6, 1); add(B, col(.76, .18, p.h2), 4, 6, -4, -3, 6, 4, 1); add(B, col(.12, .04, p.h1), 1, 0, 0, 9, 13, 13, 1);
    const old = envRT; envRT = pm.fromScene(room, .015); scene.environment = envRT.texture; old?.dispose();
    keep.forEach(m => m.dispose()); S.dispose(); B.dispose();
    const gu = glow.material.uniforms; gu.a.value.copy(col(night ? .42 : .74, .17, p.h1)); gu.b.value.copy(col(night ? .4 : .76, .16, p.h2)); gu.c.value.copy(col(night ? .66 : .94, .07, p.h1));
    bead.color = col(night ? .8 : .96, .07, p.h1); glass.attenuationColor = col(night ? .85 : .9, .09, p.h1);
    const c = new T.Color(), a = col(night ? .78 : .6, .19, p.h1), b = col(night ? .8 : .66, .18, p.h2);
    for (let i = 0; i < PINS; i++) crown.setColorAt(i, c.lerpColors(a, b, .5 + .5 * Math.cos(i / PINS * 6.283)));
    crown.instanceColor.needsUpdate = true;
    for (let i = 0; i < SHARDS; i++) shards.setColorAt(i, c.lerpColors(a, b, i % 5 / 4).lerp(W, i % 3 === 0 ? .7 : .25)); shards.instanceColor.needsUpdate = true;
  }

  async function cover(t, quick) {
    if (!T) { nextArt = t; return; }
    nextArt = t; const n = 640, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
    try { const i = await Look.image(t.big || t.art), s = Math.min(i.width, i.height); x.drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, n, n); }
    catch {
      const h = Look.hash(t.title) % 360, g = x.createLinearGradient(0, 0, n, n); g.addColorStop(0, `oklch(.82 .16 ${h})`); g.addColorStop(1, `oklch(.55 .19 ${h + 55})`);
      x.fillStyle = g; x.fillRect(0, 0, n, n); x.fillStyle = '#fff'; x.font = '800 300px Alexandria, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText([...t.title.trim()][0] || '♪', n / 2, n / 2 + 16);
    }
    if (nextArt !== t) return;
    nextArt = null;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const put = () => { const o = art.map; art.map = tex; art.needsUpdate = true; o?.dispose(); };
    if (quick || calm.matches || !art.map) put(); else { flip = 0; swap = put; burst(1); }
  }
  let swap = null;

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !R) return;
    R.setPixelRatio(Math.max(.75, Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(sharp / (w * h))))); R.setSize(w, h, false); cam.aspect = w / h;
    cam.fov = 33 * (w < h ? h / w : 1); cam.fov = Math.min(cam.fov, 62); cam.updateProjectionMatrix(); setFrame();
  }
  const M = { o: null };
  function frame(now) {
    requestAnimationFrame(frame);
    const l = Sound.read(now), real = Math.min(.2, (now - prevT) / 1000 || .016), dt = Math.min(.05, real); prevT = now;
    if (document.hidden || !seen || !canvas.isConnected) return;
    if (touch && now - lastScroll < 140 && !box?.closest('.now')) return;
    if (!Sound.playing && !busy && frames % 2) { frames++; return; }
    frames++;
    const t = now / 1000, still = calm.matches ? 0 : 1;
    speed += ((Sound.playing ? .55 : 0) - speed) * .04; turn -= speed * dt * still;
    pop = Math.max(pop * .88, l.beat * .055 * still); level += (l.bass - level) * .3;
    yaw += (wantYaw + Math.sin(t * .5) * .16 * still - yaw) * .07; pitch += (wantPitch + Math.cos(t * .42) * .09 * still - pitch) * .07;
    if (intro < 1) { intro = Math.min(1, intro + real * .75); const e = 1 - Math.pow(1 - intro, 4); cam.position.z = 8.5 + (1 - e) * 9; cam.rotation.z = (1 - e) * -.7; }
    let fy = 0;
    if (flip < 1) { flip = Math.min(1, flip + real * 1.5); const e = flip < .5 ? 4 * flip ** 3 : 1 - (-2 * flip + 2) ** 3 / 2; fy = e * Math.PI * 2; if (flip > .25 && swap) { swap(); swap = null; } }
    if (tvOn) world.rotation.set(0, 0, 0); else world.rotation.set(pitch, yaw, 0); spin.rotation.set(0, fy + (1 - intro) ** 3 * 7, shape === 'disc' ? turn : Math.sin(t * .4) * .05 * still);
    const s = 1 + pop + level * .045; spin.scale.setScalar(s);
    if (shape === 'drop' && !tvOn) melt(t * .9, l);
    M.o ||= new T.Object3D(); const o = M.o, base = shape === 'slab' ? 1.98 : 1.74;
    for (let i = 0; i < PINS; i++) {
      const a = i / PINS * 6.2832 + Math.PI / 2, k = i < PINS / 2 ? i : PINS - i, v = Sound.freq[2 + Math.round(Math.pow(k / (PINS / 2), 1.5) * 190)] / 255;
      const L = tvOn && lay[i]; if (L) { o.position.set(L[0], L[1], -.05); o.rotation.set(0, 0, L[2] - Math.PI / 2); } else { o.position.set(Math.cos(a) * base * s, Math.sin(a) * base * s, -.05); o.rotation.set(0, 0, a - Math.PI / 2); } o.scale.set(1, .035 + v * v * (L ? .4 : .52), 1); o.updateMatrix(); crown.setMatrixAt(i, o.matrix);
    }
    glow.material.uniforms.t.value = t * still; glow.material.uniforms.l.value = level;
    crown.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < SHARDS; i++) {
      const b = bits[i]; b.off = (b.off || 0) + b.v * real; b.v += -b.off * 5 * real; b.v *= Math.pow(.12, real); b.d *= Math.pow(.2, real);
      b.a += (b.w * (Sound.playing ? 1.5 : .6) + b.v * .25) * real * still; b.q += (.5 + b.d) * real; const r = b.r + b.off + level * .1, g = tvOn ? 1.32 : 1, f = Math.max(0, Math.min(1, (3.3 - r) * 1.4));
      o.position.set(Math.cos(b.a) * r * g, Math.sin(b.a) * r, b.z); o.rotation.set(b.q, b.q * .7, b.a); o.scale.set(b.s * f * .6, b.s * f * (1.5 + level), b.s * f * .5); o.updateMatrix(); shards.setMatrixAt(i, o.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
    drops.forEach((d, i) => { const u = d.userData, a = u.a + t * .16 * still, r = u.r + level * .12; d.position.set(Math.cos(a) * r, Math.sin(a) * r, Math.sin(t * .8 + i * 2) * .5); d.scale.setScalar(u.s * (1 + level * .5)); });
    R.render(scene, cam);
    /* a weak device gets a lighter picture instead of a slow one */
    if (Sound.playing) { slow += real > .03 && real < .15 ? 1 : slow > 0 ? -.5 : 0; if (slow > 45) { slow = 0; if (sharp > 3e5) { sharp *= .6; size(); } else if (glass.dispersion) { glass.dispersion = 0; glass.iridescence = 0; glass.needsUpdate = true; } } }
  }

  /* turn it by hand: a push to the side winds the song, a tap switches it */
  function hands() {
    let down = null;
    if (!touch) addEventListener('pointermove', e => { if (down) return; const b = canvas.getBoundingClientRect(); wantYaw = Math.max(-.5, Math.min(.5, (e.clientX - b.x - b.width / 2) / innerWidth * 1.1)); wantPitch = Math.max(-.4, Math.min(.4, (e.clientY - b.y - b.height / 2) / innerHeight * .8)); }, { passive: true });
    canvas.addEventListener('pointerdown', e => { if (e.button) return; down = { x: e.clientX, y: e.clientY, t: turn, moved: false }; canvas.setPointerCapture(e.pointerId); busy = true; });
    canvas.addEventListener('pointermove', e => {
      if (!down) return; const dx = e.clientX - down.x;
      if (!down.moved && Math.abs(dx) < 7) return; down.moved = true;
      turn = down.t - dx * .008; wantYaw = Math.max(-.7, Math.min(.7, dx * .003)); cbs.scrub(dx / canvas.clientWidth);
    });
    const up = e => { if (!down) return; const d = down; down = null; busy = false; wantYaw = 0; if (d.moved) cbs.drop(e.type === 'pointerup'); else if (e.type === 'pointerup') { pop = .09; cbs.tap(); } };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  }
  function move(host) { box = host; host.prepend(canvas); seen = true; if (R) size(); }

  return {
    start, move, cover, tv, slot, burst: p => burst(p),
    on: (n, f) => { cbs[n] = f; },
    shape(s) { shape = s; if (T && bodies[s]) { for (const k in bodies) bodies[k].visible = !tvOn && k === s; burst(1); pop = .12; } },
    get host() { return box; }, get gl() { return { R, scene, cam, glass, bead, glow, crown, bodies }; },
  };
})();

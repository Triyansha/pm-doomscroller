/* =========================================================
   2. CLAUDE SHORTS: a small engine for story shorts
   A kit of characters and props, a colour script, and camera moves; each story builds its set from the kit
   and tags every sentence with a shot (camera set-up) and an act (what happens on screen).
   ========================================================= */
const STORIES = __STORIES__;
const ORDER = ['walmart', 'notion', 'comma', 'kalshi'];
const VOICES = [
  ['af_heart', 'Heart', 'US · warm, female'], ['am_michael', 'Michael', 'US · steady, male'], ['bf_emma', 'Emma', 'UK · bright, female'],
  ['am_fenrir', 'Fenrir', 'US · deep, male'], ['af_nicole', 'Nicole', 'US · soft, close-mic'], ['bm_george', 'George', 'UK · narrator, male'],
];
const VOICE_IDS = VOICES.map((v) => v[0]);
const VNAME = Object.fromEntries(VOICES.map((v) => [v[0], `${v[1]} (${v[2].slice(0, 2)})`]));
const audio = $('#shAudio'), beatsEl = $('#beats'), picksEl = $('#picks');
function fmt(s) { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const Short = { key: 'walmart', voice: 'af_heart', plays: 0, line: -1, playing: false, lineT0: 0, R: null, set: null,
  pause() { audio.pause(); this.playing = false; $('#shPlay').hidden = false; } };

/* ---------------- renderer, lights, colour script ---------------- */
const MOODS = {
  day: { sky: 0xbfe0ea, hs: 0xffffff, hg: 0x9a8f7a, sun: 0xfff4e0, si: 0.85, hi: 0.85 },
  cool: { sky: 0x93a8bd, hs: 0xd0dcec, hg: 0x55606c, sun: 0xc8dcff, si: 0.55, hi: 0.8 },
  warm: { sky: 0xf6d6a0, hs: 0xfff0d2, hg: 0xa08060, sun: 0xffd49a, si: 1.0, hi: 0.85 },
  night: { sky: 0x1b2242, hs: 0x7480c0, hg: 0x1c1c2c, sun: 0xa0b0ff, si: 0.3, hi: 0.6 },
  golden: { sky: 0xffc282, hs: 0xffe2b8, hg: 0x9a6a48, sun: 0xffa850, si: 1.05, hi: 0.8 },
  sim: { sky: 0x0c1626, hs: 0x6fd6ff, hg: 0x0c1c26, sun: 0x8fe6ff, si: 0.45, hi: 0.75 },
};
function makeRenderer() {
  const canvas = $('#sh');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(MOODS.day.sky);
  scene.fog = new THREE.Fog(MOODS.day.sky, 20, 46);
  const camera = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 120);
  const hemi = new THREE.HemisphereLight(MOODS.day.hs, MOODS.day.hg, 0.85); scene.add(hemi);
  const sun = new THREE.DirectionalLight(MOODS.day.sun, 0.85); sun.position.set(6, 12, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); scene.add(sun);
  return { renderer, scene, camera, hemi, sun, cam: { pos: new THREE.Vector3(0, 3, 10), look: new THREE.Vector3(), fov: 42 }, mood: 'day' };
}
const _c = hasThree ? new THREE.Color() : null;
function applyMood(R, dt) {
  const m = MOODS[R.mood] || MOODS.day, k = Math.min(1, dt * 2.5);
  R.scene.background.lerp(_c.set(m.sky), k); R.scene.fog.color.copy(R.scene.background);
  R.hemi.color.lerp(_c.set(m.hs), k); R.hemi.groundColor.lerp(_c.set(m.hg), k); R.hemi.intensity += (m.hi - R.hemi.intensity) * k;
  R.sun.color.lerp(_c.set(m.sun), k); R.sun.intensity += (m.si - R.sun.intensity) * k;
}

/* ---------------- kit ---------------- */
function kit(W) {
  const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, ...o });
  const add = (m, p) => { if (p) m.position.set(...p); m.castShadow = m.receiveShadow = true; W.add(m); return m; };
  const box = (w, h, d, c, p) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c)), p);
  const ball = (r, c, p) => add(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), toon(c)), p);
  const cyl = (r, h, c, p) => add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), toon(c)), p);
  function text(str, o = {}) {
    const w = o.w || 2, h = o.h || 0.6, px = 256;
    const cv = document.createElement('canvas'); cv.width = Math.round(px * w); cv.height = Math.round(px * h);
    const ctx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
    mesh.set = (s, fg = o.fg || '#14161a', bg = o.bg === undefined ? '#fffdf7' : o.bg) => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (bg) { ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(4, 4, cv.width - 8, cv.height - 8, 26); ctx.fill(); }
      ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lines = String(s).split('\n'); let size = o.size || Math.round(cv.height / (lines.length * 1.35));
      ctx.font = `700 ${size}px "Familjen Grotesk", Arial, sans-serif`;
      while (lines.some((l) => ctx.measureText(l).width > cv.width * 0.9) && size > 10) { size -= 2; ctx.font = `700 ${size}px "Familjen Grotesk", Arial, sans-serif`; }
      lines.forEach((l, i) => ctx.fillText(l, cv.width / 2, cv.height / 2 + (i - (lines.length - 1) / 2) * size * 1.15));
      tex.needsUpdate = true;
    };
    mesh.set(str);
    if (o.p) mesh.position.set(...o.p);
    if (o.face) mesh.userData.face = true;
    W.add(mesh); return mesh;
  }
  function building({ x = 0, z = 0, w = 4.2, h = 3, d = 3, body = 0xf3efe3, roof = 0x7c7f88, door = 0x3a3f49, sign, signBg, signFg }) {
    const g = new THREE.Group(); g.position.set(x, 0, z); W.add(g);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(body)); b.position.y = h / 2; b.castShadow = b.receiveShadow = true; g.add(b);
    const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.35, d + 0.4), toon(roof)); r.position.y = h + 0.15; r.castShadow = true; g.add(r);
    const dr = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.4, w * 0.35), 2, 0.12), toon(door)); dr.position.set(0, 1, d / 2 + 0.02); g.add(dr);
    let s = null;
    if (sign) { s = text(sign, { w: Math.min(w * 0.8, 3.2), h: 0.62, bg: signBg || '#fffdf7', fg: signFg || '#14161a' }); W.remove(s); s.position.set(0, h - 0.45, d / 2 + 0.03); g.add(s); }
    return { g, body: b, door: dr, sign: s };
  }
  function robot(p = [0, 0, 0], accent = 0xe2622b) {
    const g = new THREE.Group(); g.position.set(...p); W.add(g);
    const part = (geo, c, pos) => { const m = new THREE.Mesh(geo, c.isMaterial ? c : toon(c)); m.position.set(...pos); m.castShadow = true; g.add(m); return m; };
    const body = part(new THREE.BoxGeometry(0.7, 0.6, 0.6), 0xe9e4d6, [0, 0.45, 0]);
    const head = new THREE.Group(); head.position.y = 0.98; g.add(head);
    const hm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.5), toon(0xe9e4d6)); hm.castShadow = true; head.add(hm);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.05), toon(0x182028)); visor.position.set(0, 0.02, 0.26); head.add(visor);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffc440 });
    const eyes = [-0.11, 0.11].map((x) => { const e = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.02), eyeMat); e.position.set(x, 0.02, 0.29); head.add(e); return e; });
    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), toon(0x3c4048)); stick.position.y = 0.32; head.add(stick);
    const ant = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: accent })); ant.position.y = 0.45; head.add(ant);
    [-0.38, 0.38].forEach((x) => part(new THREE.BoxGeometry(0.16, 0.24, 0.24), 0x2a2b30, [x, 0.13, 0]));
    const r = { g, body, head, eyes, eyeMat, ant, target: null, mood: 'idle', talk: 0, speed: 2.2, nextBlink: 0, stopT: -9, moving: false, home: [...p] };
    r.update = (dt, now) => {
      if (r.target) {
        const dx = r.target[0] - g.position.x, dz = r.target[1] - g.position.z, d = Math.hypot(dx, dz);
        if (d > 0.06) { g.rotation.y += (Math.atan2(dx, dz) - g.rotation.y) * Math.min(1, dt * 8); g.position.x += dx * Math.min(1, dt * r.speed); g.position.z += dz * Math.min(1, dt * r.speed); r.moving = true; }
        else { if (r.moving) r.stopT = now; r.moving = false; g.rotation.y += ((r.face ?? 0) - g.rotation.y) * Math.min(1, dt * 4); }
      }
      // squash and stretch on stopping, bob while rolling, hop when happy, slump when sad
      const st = (now - r.stopT) / 1000, squash = st < 0.45 && !reduce ? Math.sin(st * 14) * 0.12 * (1 - st / 0.45) : 0;
      g.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      const hop = r.mood === 'happy' && !reduce ? Math.abs(Math.sin(now / 170)) * 0.28 : 0;
      g.position.y = hop + (r.moving && !reduce ? Math.abs(Math.sin(now / 120)) * 0.05 : 0);
      head.rotation.x += ((r.mood === 'sad' ? 0.45 : r.mood === 'think' ? -0.15 : 0) - head.rotation.x) * Math.min(1, dt * 5);
      head.rotation.z = r.mood === 'think' && !reduce ? Math.sin(now / 500) * 0.12 : 0;
      // eyes: talk flickers their height, blinks every few seconds, mood tints
      if (now > r.nextBlink) r.nextBlink = now + 2200 + Math.random() * 2600;
      const blink = now > r.nextBlink - 120;
      const eh = blink ? 0.15 : r.mood === 'sad' ? 0.45 : r.mood === 'happy' ? 1.3 : 1;
      eyes.forEach((e) => (e.scale.y = eh * (1 + r.talk * 0.9)));
      eyeMat.color.set(r.mood === 'sad' ? 0x7fa8ff : r.mood === 'happy' ? 0xffe066 : 0xffc440);
      ant.scale.setScalar(1 + r.talk * 0.8);
    };
    return r;
  }
  const POSE_CACHE = {};
  function drawPerson(pose, c) {
    const key = pose + JSON.stringify(c); if (POSE_CACHE[key]) return POSE_CACHE[key];
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 340; const x = cv.getContext('2d');
    x.lineWidth = 7; x.strokeStyle = '#1b1b1f'; x.lineJoin = x.lineCap = 'round';
    const tilt = pose === 'sad' ? 0.12 : pose === 'think' ? -0.1 : 0;
    // arms by pose: [shoulderX, shoulderY, elbowX, elbowY, handX, handY] left and right
    const A = {
      idle: [[70, 175, 50, 230, 58, 275], [170, 175, 190, 230, 182, 275]],
      happy: [[70, 170, 35, 120, 30, 70], [170, 170, 205, 120, 210, 70]],
      shock: [[70, 170, 30, 140, 50, 95], [170, 170, 210, 140, 190, 95]],
      sad: [[70, 180, 62, 240, 72, 285], [170, 180, 178, 240, 168, 285]],
      shrug: [[70, 175, 30, 200, 20, 160], [170, 175, 210, 200, 220, 160]],
      think: [[70, 175, 50, 230, 58, 275], [170, 175, 175, 200, 140, 150]],
      cheer: [[70, 170, 45, 110, 60, 60], [170, 175, 190, 230, 182, 275]],
    }[pose] || [[70, 175, 50, 230, 58, 275], [170, 175, 190, 230, 182, 275]];
    for (const a of A) { x.strokeStyle = '#1b1b1f'; x.lineWidth = 24; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(a[2], a[3]); x.lineTo(a[4], a[5]); x.stroke(); x.strokeStyle = c.shirt; x.lineWidth = 12; x.stroke(); x.fillStyle = c.skin; x.lineWidth = 6; x.strokeStyle = '#1b1b1f'; x.beginPath(); x.arc(a[4], a[5], 12, 0, 7); x.fill(); x.stroke(); }
    x.lineWidth = 7; x.strokeStyle = '#1b1b1f';
    x.fillStyle = c.pants || '#3b3e46'; x.beginPath(); x.roundRect(72, 262, 44, 70, 14); x.fill(); x.stroke(); x.beginPath(); x.roundRect(124, 262, 44, 70, 14); x.fill(); x.stroke();
    x.fillStyle = c.shirt; x.beginPath(); x.roundRect(62, 160, 116, 118, 30); x.fill(); x.stroke();
    if (c.number) { x.fillStyle = '#fff'; x.font = '700 44px Arial'; x.textAlign = 'center'; x.fillText(c.number, 120, 240); }
    x.save(); x.translate(120, 100); x.rotate(tilt);
    x.fillStyle = c.skin; x.beginPath(); x.arc(0, 0, 58, 0, 7); x.fill(); x.stroke();
    x.fillStyle = c.hair; x.beginPath(); x.arc(0, -22, 56, Math.PI * 1.05, Math.PI * 1.95); x.fill();
    x.fillStyle = '#1b1b1f';
    const eyeY = 4, big = pose === 'shock' ? 10 : 7;
    x.beginPath(); x.arc(-20, eyeY, big, 0, 7); x.arc(22, eyeY, big, 0, 7); x.fill();
    x.lineWidth = 6; x.beginPath();
    if (pose === 'happy' || pose === 'cheer') { x.arc(1, 22, 20, 0.15, Math.PI - 0.15); x.fillStyle = '#7a1f1f'; x.fill(); x.stroke(); }
    else if (pose === 'shock') { x.ellipse(1, 32, 10, 14, 0, 0, 7); x.fillStyle = '#7a1f1f'; x.fill(); x.stroke(); }
    else if (pose === 'sad') { x.arc(1, 44, 15, Math.PI + 0.3, -0.3); x.stroke(); }
    else if (pose === 'shrug' || pose === 'think') { x.moveTo(-12, 30); x.lineTo(16, 26); x.stroke(); }
    else { x.arc(1, 18, 14, 0.25, Math.PI - 0.25); x.stroke(); }
    if (pose === 'shock' || pose === 'sad') { x.beginPath(); x.moveTo(-32, -14 + (pose === 'sad' ? 4 : -6)); x.lineTo(-10, -18); x.moveTo(32, -14 + (pose === 'sad' ? 4 : -6)); x.lineTo(10, -18); x.stroke(); }
    x.restore();
    if (c.prop === 'phone') { x.fillStyle = '#23262d'; x.beginPath(); x.roundRect(A[1][4] - 16, A[1][5] - 34, 34, 56, 7); x.fill(); x.stroke(); x.fillStyle = '#ffd23f'; x.fillRect(A[1][4] - 10, A[1][5] - 26, 22, 26); }
    return (POSE_CACHE[key] = cv);
  }
  function person(c, p, scale = 1) {
    const tex = new THREE.CanvasTexture(drawPerson('idle', c));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15 * scale, 1.63 * scale), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05 }));
    m.position.set(p[0], 0.82 * scale + (p[1] || 0), p[2]); m.userData.face = true; W.add(m);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.4 * scale, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(p[0], 0.02 + (p[1] || 0), p[2]); W.add(sh);
    const o = { m, pose: 'idle', popT: -9, base: m.position.y };
    o.set = (pose, now = performance.now()) => { if (pose === o.pose) return; o.pose = pose; tex.image = drawPerson(pose, c); tex.needsUpdate = true; o.popT = now; };
    o.update = (now) => { const t = (now - o.popT) / 1000; const s = t < 0.3 && !reduce ? 1 + Math.sin(t / 0.3 * Math.PI) * 0.12 : 1; m.scale.set(s, s, 1); m.position.y = o.base + (o.pose === 'happy' || o.pose === 'cheer' ? (reduce ? 0 : Math.abs(Math.sin(now / 180)) * 0.12) : 0); };
    return o;
  }
  // bars that rise out of the ground, each with its value floating above
  function bars(defs, p, maxH = 3) {
    const g = new THREE.Group(); g.position.set(...p); W.add(g);
    const items = defs.map((d, i) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1, 0.9), toon(d.color)); b.castShadow = true; b.position.x = (i - (defs.length - 1) / 2) * 1.3; b.scale.y = 0.001; g.add(b);
      const v = text(d.value, { w: 1.3, h: 0.5, bg: null, fg: '#14161a' }); W.remove(v); g.add(v); v.visible = false;
      const l = text(d.label, { w: 1.3, h: 0.36, bg: '#fffdf7' }); W.remove(l); g.add(l); l.position.set(b.position.x, 0.25, 0.5);
      return { b, v, l, h: (d.frac || 0.5) * maxH, shown: 0 };
    });
    const o = { g, items, show: [] };
    o.update = (dt) => items.forEach((it, i) => { const on = o.show[i] ? 1 : 0; it.shown += (on - it.shown) * Math.min(1, dt * 3); it.b.scale.y = Math.max(0.001, it.shown * it.h); it.b.position.y = it.b.scale.y / 2; it.v.visible = it.shown > 0.2; it.v.position.set(it.b.position.x, it.b.scale.y + 0.35, 0); });
    return o;
  }
  function calendar(month, day, p) {
    const g = new THREE.Group(); g.position.set(...p); W.add(g);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.08), toon(0xfffdf7)); back.castShadow = true; g.add(back);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.36, 0.1), toon(0xc23b2a)); head.position.y = 0.5; g.add(head);
    const m = text(month, { w: 1.1, h: 0.3, bg: null, fg: '#ffffff' }); W.remove(m); m.position.set(0, 0.5, 0.06); g.add(m);
    const d = text(day, { w: 1.1, h: 0.8, bg: null }); W.remove(d); d.position.set(0, -0.12, 0.05); g.add(d);
    g.scale.setScalar(0.001);
    const o = { g, on: false, setText: (mm, dd) => { m.set(mm, '#ffffff', null); d.set(dd, '#14161a', null); } };
    o.update = (dt) => { const s = g.scale.x + ((o.on ? 1 : 0.001) - g.scale.x) * Math.min(1, dt * 6); g.scale.setScalar(s); };
    return o;
  }
  function trafficLight(p) {
    const pole = cyl(0.07, 3, 0x3b3e46, [p[0], 1.5, p[2]]);
    const headBox = box(0.4, 1.1, 0.35, 0x23262d, [p[0], 3.1, p[2]]);
    const lamp = (y, on) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshBasicMaterial({ color: 0x333333 })); m.position.set(p[0], y, p[2] + 0.19); W.add(m); return m; };
    const red = lamp(3.45), amber = lamp(3.1), green = lamp(2.75);
    const o = { state: 'green', set(s) { o.state = s; red.material.color.set(s === 'red' ? 0xff3b30 : 0x331414); amber.material.color.set(0x332a14); green.material.color.set(s === 'green' ? 0x34d058 : 0x143318); } };
    o.set('green'); return o;
  }
  function car(color, p) {
    const g = new THREE.Group(); g.position.set(...p); W.add(g);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 2.6), toon(color)); b.position.y = 0.45; b.castShadow = true; g.add(b);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 1.3), toon(0xdfe6ee)); cab.position.set(0, 0.92, -0.1); cab.castShadow = true; g.add(cab);
    for (const [x, z] of [[-0.68, 0.85], [0.68, 0.85], [-0.68, -0.85], [0.68, -0.85]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 16), toon(0x222428)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.26, z); g.add(w); }
    const bl = [-0.5, 0.5].map((x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.05), new THREE.MeshBasicMaterial({ color: 0x551111 })); m.position.set(x, 0.55, -1.32); g.add(m); return m; });
    return { g, brake(on) { bl.forEach((m) => m.material.color.set(on ? 0xff2a1a : 0x551111)); }, z: p[2], v: 0 };
  }
  function ground(color = 0x9fd07a) { box(60, 0.2, 60, color, [0, -0.1, 0]); }
  function tree(x, z) { box(0.3, 1, 0.3, 0x7a5a3a, [x, 0.5, z]); const c = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), toon(0x5aa85a)), [x, 1.6, z]); return c; }
  return { toon, box, ball, cyl, text, building, robot, person, bars, calendar, trafficLight, car, ground, tree, add };
}

/* ---------------- the four sets ---------------- */
const P = { you: { shirt: '#2f5fd0', skin: '#f1c7a2', hair: '#3a2a22', prop: 'phone' }, owner: { shirt: '#c23b2a', skin: '#c98d62', hair: '#1d1712' },
  worker: { shirt: '#1f8a7a', skin: '#e8b98f', hair: '#6b4423' }, founder: { shirt: '#23262d', skin: '#f0caa6', hair: '#2a2420' },
  player: { shirt: '#f58426', skin: '#8d5a3b', hair: '#1a1410', number: '7', pants: '#1d428a' }, driver: { shirt: '#6b4bb5', skin: '#f2cfae', hair: '#b5651d' } };

const SETS = {
  walmart(K, R) {
    K.ground(); K.box(3, 0.05, 16, 0xd9d2c0, [0, 0.02, -1]); K.box(14, 0.05, 3, 0xd9d2c0, [0, 0.03, -2.4]);
    const amazon = K.building({ x: -3.4, z: -5.6, body: 0xd4d0c8, roof: 0x7c7f88, sign: 'Amazon', signBg: '#23262d', signFg: '#ff9900' });
    const walmart = K.building({ x: 3.4, z: -5.6, body: 0xf3efe3, roof: 0x2f5fd0, sign: 'Walmart', signBg: '#2f5fd0', signFg: '#ffd23f' });
    const ad = K.text('ADS', { w: 1.8, h: 0.8, p: [-3.4, 4.3, -5.2], bg: '#ff9900' });
    const bars1 = [K.box(1.9, 0.22, 0.2, 0xc23b2a, [-3.4, 5, -3.85]), K.box(1.9, 0.22, 0.2, 0xc23b2a, [-3.4, 5, -3.85])];
    bars1[0].rotation.z = 0.5; bars1[1].rotation.z = -0.5; bars1.forEach((b) => (b.visible = false));
    const gate = new THREE.Group(); gate.position.set(3.4, 0, -2.7); R.world.add(gate);
    const gp = (x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.6, 0.25), K.toon(0x3b3e46)); m.position.set(x, 1.3, 0); m.castShadow = true; gate.add(m); };
    gp(-1.1); gp(1.1); const lint = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.3, 0.35), K.toon(0x3b3e46)); lint.position.y = 2.65; gate.add(lint);
    const locks = [-0.75, 0, 0.75].map((x) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), K.toon(0xe6e2d6)); l.position.set(x, 2.65, 0.25); gate.add(l); return l; });
    const lockLbl = ['sale', 'data', 'seller'].map((s, i) => { const t = K.text(s, { w: 0.8, h: 0.3 }); R.world.remove(t); t.position.set(-0.75 + i * 0.75, 3.05, 0.3); t.visible = false; gate.add(t); return t; });
    K.box(2.6, 0.5, 1, 0xe2622b, [-0.6, 0.45, 5.6]); K.box(2.6, 0.9, 0.3, 0xd0541f, [-0.6, 0.95, 5.2]); K.box(1.6, 1, 0.12, 0x23262d, [-0.6, 1.4, 2.9]);
    const you = K.person(P.you, [-1, 0.25, 5.6]);
    const bot = K.robot([0.9, 0, 5.2]); bot.face = Math.PI;
    const queue = [0x2f5fd0, 0x1f8a7a, 0x8f8a7c, 0xe2622b].map((c, i) => { const q = K.ball(0.28, c, [4.8 + i * 0.7, 0.3, -1.2 - i * 0.12]); q.visible = false; return q; });
    const survey = K.bars([{ label: 'where', value: '48%', color: 0xe2622b, frac: 0.48 }, { label: 'what', value: '40%', color: 0x8f8a7c, frac: 0.40 }], [0, 0, 1.6], 5);
    const sep = K.calendar('SEPTEMBER', 'Muse\nblocked', [-1.2, 2.2, -4]); const oct = K.calendar('OCTOBER', 'gate\nwidens', [5.9, 2.2, -4]);
    // the 95% map: a disc with the store at the centre and vans fanning out
    const map = new THREE.Group(); map.position.set(12, 0, 3); R.world.add(map);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 0.12, 48), K.toon(0xe8e1cc)); disc.position.y = 0.06; disc.receiveShadow = true; map.add(disc);
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), K.toon(0x2f5fd0)); hub.position.y = 0.4; map.add(hub);
    const houses = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 1.4 + (i % 5) * 0.5; const hh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), K.toon(i === 25 ? 0x8f8a7c : 0xfffdf7)); hh.position.set(Math.cos(a) * r, 0.28, Math.sin(a) * r); hh.castShadow = true; map.add(hh); houses.push(hh); }
    const vans = []; for (let i = 0; i < 8; i++) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.36), K.toon(0xffd23f)); v.position.y = 0.25; map.add(v); vans.push({ v, a: (i / 8) * Math.PI * 2 }); }
    const clock = K.text('3 hours', { w: 1.6, h: 0.5, p: [12, 2.6, 3] }); clock.userData.face = true; const pct = K.text('95% of homes', { w: 2.2, h: 0.55, p: [12, 3.3, 3] }); pct.userData.face = true; clock.visible = pct.visible = false;
    const parcel = K.box(0.6, 0.45, 0.6, 0xc8a26a, [0, -2, 0]);
    [[-7, -2], [7.5, 1], [-6, 3], [6.5, -8], [-7.5, -8], [16.5, 6]].forEach(([x, z]) => K.tree(x, z));
    const h = { amazon, walmart, ad, bars1, locks, lockLbl, you, bot, queue, survey, sep, oct, map, vans, clock, pct, parcel, lit: 0, slamAt: -1 };
    h.robots = [bot]; h.people = [you]; h.anims = [survey, sep, oct];
    return h;
  },
  notion(K, R) {
    K.ground(0xb9c7a0);
    // a cut-away office: floor, back wall, desks with chairs
    K.box(9, 0.15, 7, 0xe9e4d6, [0, 0.07, 0]); K.box(9, 3.4, 0.25, 0xf6f3ea, [0, 1.7, -3.5]); K.box(0.25, 3.4, 7, 0xf6f3ea, [-4.5, 1.7, 0]);
    const sign = K.text('NOTION HQ', { w: 3.2, h: 0.6, p: [0, 3.0, -3.35], bg: '#14161a', fg: '#ffffff' });
    const desks = [], people = [], tags = [], bots = [];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const x = -2.6 + c * 2.6, z = -1.6 + r * 2.4;
      K.box(1.6, 0.1, 0.8, 0xc9a77a, [x, 0.8, z]); K.box(0.1, 0.75, 0.6, 0x8a6a4a, [x - 0.7, 0.42, z]); K.box(0.1, 0.75, 0.6, 0x8a6a4a, [x + 0.7, 0.42, z]);
      const scr = K.box(0.8, 0.5, 0.06, 0x23262d, [x, 1.15, z - 0.3]); desks.push(scr);
      K.box(0.6, 0.12, 0.6, 0x3b3e46, [x, 0.5, z + 0.7]);
      const pp = K.person(P.worker, [x, 0, z + 0.75], 0.9); people.push(pp);
      const tg = K.text('$20', { w: 0.8, h: 0.4, p: [x, 2.35, z + 0.75], bg: '#ffd23f' }); tg.userData.face = true; tg.visible = false; tags.push(tg);
      const b = K.robot([x, 0, z + 0.75]); b.g.visible = false; b.face = Math.PI; bots.push(b);
    }
    const founder = K.person(P.founder, [3.6, 0, 2.6]);
    const quote = K.text('selling seats  →  selling work', { w: 3.4, h: 0.55, p: [2.6, 3.4, 2.4] }); quote.userData.face = true; quote.visible = false;
    // the credit meter on the wall
    const meterBox = K.box(2.6, 1.5, 0.3, 0x23262d, [-2.2, 2.4, -3.3]);
    const meter = K.text('0', { w: 2.3, h: 0.8, p: [-2.2, 2.25, -3.14], bg: '#0f1115', fg: '#5ef08a' });
    const meterLbl = K.text('CREDITS USED', { w: 2.3, h: 0.3, p: [-2.2, 2.95, -3.14], bg: null, fg: '#ffffff' });
    const price = K.text('$10 = 1,000 credits', { w: 2.8, h: 0.5, p: [-2.2, 1.3, -3.3], bg: '#ffd23f' }); price.visible = false;
    // the street: model makers next door
    K.box(30, 0.05, 3, 0xd9d2c0, [0, 0.03, 6]);
    const anth = K.building({ x: -5, z: 10, w: 4, h: 4, body: 0xe8d8c4, roof: 0xb4613a, sign: 'Anthropic', signBg: '#f2e8dc' });
    const oai = K.building({ x: 5, z: 10, w: 4, h: 4, body: 0xe4e4e4, roof: 0x111111, sign: 'OpenAI', signBg: '#111111', signFg: '#ffffff' });
    anth.g.rotation.y = oai.g.rotation.y = Math.PI;
    const pipes = [[-5, 8.3], [5, 8.3]].map(([x, z]) => { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0.4, z), new THREE.Vector3(x * 0.6, 1.4, 5.5), new THREE.Vector3(x * 0.2, 0.6, 3.6)]); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.09, 8), K.toon(0x2f5fd0)); m.visible = false; R.world.add(m); return { m, c }; });
    const pulses = Array.from({ length: 6 }, (_, i) => { const b = K.ball(0.13, 0xffd23f, [0, -5, 0]); b.userData.o = i / 6; return b; });
    const gap = K.bars([{ label: 'Notion', value: '1x', color: 0x23262d, frac: 1 }, { label: 'Claude + tools', value: '~1/10', color: 0xb4613a, frac: 0.1 }], [0, 0, 6.6], 3.4);
    const badge = K.text('sees only\nwhat you see', { w: 1.6, h: 0.7, p: [0, 2.3, 3.4], bg: '#2f5fd0', fg: '#ffffff' }); badge.userData.face = true; badge.visible = false;
    const swarm = []; for (let i = 0; i < 40; i++) { const s = K.ball(0.14, [0xe9e4d6, 0xe2622b, 0xffc440][i % 3], [0, -5, 0]); swarm.push(s); }
    const walker = K.robot([0, 0, 4.2]); walker.g.visible = false;
    const h = { desks, people, tags, bots, founder, quote, meter, price, pipes, pulses, gap, badge, swarm, walker, credits: 0, creditTarget: 0 };
    h.robots = [...bots, walker]; h.people = [...people, founder]; h.anims = [gap];
    return h;
  },
  comma(K, R) {
    K.ground(0x8fbf6e);
    K.box(4.4, 0.06, 80, 0x4a4d55, [0, 0.03, -20]);
    for (let z = 18; z > -60; z -= 3) K.box(0.12, 0.07, 1.4, 0xf3efe3, [0, 0.05, z]);
    const light = K.trafficLight([2.7, 0, -8]);
    const lead = K.car(0xc23b2a, [0.9, 0, -4]);
    const me = K.car(0xf3efe3, [0.9, 0, 2]);
    const dev = K.box(0.3, 0.18, 0.08, 0x111111, [0.9, 1.08, 1.45]); me.g.attach(dev);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x2f9bff, transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
    cone.rotation.x = Math.PI / 2; cone.position.set(0, 0.6, -3.2); me.g.add(cone);
    const curve = K.text('↶ curve', { w: 1.3, h: 0.5, p: [-2.8, 1.6, -14], bg: '#ffd23f' });
    const cues = ['brake lights', 'traffic light', 'road shape'].map((s, i) => { const t = K.text(s, { w: 1.7, h: 0.42, bg: '#2f9bff', fg: '#fff' }); t.userData.face = true; t.visible = false; return t; });
    cues[0].position.set(0.9, 1.9, -5.4); cues[1].position.set(2.7, 4.2, -8); cues[2].position.set(-2.6, 2.3, -14);
    // pretend world: glowing grid dome and ghost cars
    const grid = new THREE.GridHelper(40, 40, 0x6fd6ff, 0x2a6f8f); grid.position.y = 0.08; grid.visible = false; R.world.add(grid);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(14, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fd6ff, wireframe: true, transparent: true, opacity: 0.25 })); dome.visible = false; R.world.add(dome);
    const ghosts = [0, 1, 2].map((i) => { const c = K.car(0x6fd6ff, [-1 + i * 1.0, 0, -6 - i * 4]); c.g.traverse((m) => { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.35; } }); c.g.visible = false; return c; });
    const clips = K.text('10,000,000 driving clips', { w: 3.4, h: 0.55, p: [0, 4.2, -6] }); clips.userData.face = true; clips.visible = false;
    const quiz = K.text('QUIZ  A+', { w: 1.8, h: 0.9, p: [-2.6, 1.8, -1], bg: '#fffdf7', fg: '#1f8a7a' }); quiz.userData.face = true; quiz.visible = false;
    // the safety chip, on a plinth by the road
    const chip = new THREE.Group(); chip.position.set(-6, 0, 0); R.world.add(chip);
    const pl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1, 2), K.toon(0xd9d2c0)); pl.position.y = 0.5; chip.add(pl);
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 1.6), K.toon(0x1f6b3a)); board.position.y = 1.07; chip.add(board);
    const ab = ['A', 'B'].map((s, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.6), K.toon(0x23262d)); m.position.set(-0.55 + i * 1.1, 1.28, 0); chip.add(m); const t = K.text(s, { w: 0.5, h: 0.5, bg: null, fg: '#fff' }); R.world.remove(t); t.rotation.x = -Math.PI / 2; t.position.set(-0.55 + i * 1.1, 1.44, 0); chip.add(t); return m; });
    const okLbl = K.text('agree ✓', { w: 1.5, h: 0.45, p: [-6, 2.3, 0], bg: '#34d058', fg: '#fff' }); okLbl.userData.face = true; okLbl.visible = false;
    const cal = K.calendar('DECEMBER 16', '1.0', [3.6, 2, 3]);
    const yrs = K.text('10 years', { w: 1.6, h: 0.45, p: [3.6, 3.1, 3], bg: '#ffd23f' }); yrs.userData.face = true; yrs.visible = false;
    const driver = K.person(P.driver, [3.2, 0, 4.6]);
    [[-6, -10], [6, -18], [-7, -26], [6.5, -4], [-6.5, 8], [7, 9]].forEach(([x, z]) => K.tree(x, z));
    const h = { light, lead, me, cone, cues, grid, dome, ghosts, clips, quiz, chip, ab, okLbl, cal, yrs, driver, curve };
    h.robots = []; h.people = [driver]; h.anims = [cal];
    return h;
  },
  kalshi(K, R) {
    K.ground(0x9fc08a);
    // a sports bar: floor, back wall with TV, counter, the owner
    K.box(8, 0.15, 6, 0x8a6a4a, [0, 0.07, 0]); K.box(8, 3.4, 0.25, 0x3b2e26, [0, 1.7, -3]); K.box(0.25, 3.4, 6, 0x3b2e26, [-4, 1.7, 0]);
    K.text('THE CORNER BAR', { w: 3, h: 0.5, p: [0, 3.05, -2.86], bg: '#c23b2a', fg: '#fff' });
    const tv = K.text('DODGERS  2 – 7', { w: 2.6, h: 1.2, p: [-1.4, 1.9, -2.86], bg: '#0e1c3d', fg: '#ffffff' });
    K.box(4, 1, 0.8, 0x6b4a33, [1, 0.5, -0.6]);
    const owner = K.person(P.owner, [1.6, 0, -1.3]);
    const ticket = K.text('Kalshi trade\n$60,000', { w: 1.7, h: 0.9, p: [0.2, 2.6, -0.4], bg: '#1f8a7a', fg: '#fff' }); ticket.userData.face = true; ticket.visible = false;
    const oneoff = K.text('one-off bet', { w: 1.5, h: 0.4, p: [0.2, 1.95, -0.4], bg: '#fffdf7' }); oneoff.userData.face = true; oneoff.visible = false;
    // the 30-team board in the square outside
    K.box(30, 0.05, 3, 0xd9d2c0, [0, 0.03, 5.5]);
    const board = new THREE.Group(); board.position.set(0, 0, 10); board.rotation.y = Math.PI; R.world.add(board);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4, 0.3), K.toon(0x14161a)); frame.position.y = 2.6; frame.castShadow = true; board.add(frame);
    const legs = [-2.6, 2.6].map((x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.2, 0.25), K.toon(0x3b3e46)); m.position.set(x, 0.6, 0); board.add(m); });
    const tiles = []; const cols = ['#c8102e', '#007a33', '#1d428a', '#f58426', '#552583', '#ce1141', '#00538c', '#860038', '#fdb927', '#0c2340'];
    for (let i = 0; i < 30; i++) { const t = K.text(String(i + 1), { w: 0.85, h: 0.55, bg: cols[i % 10], fg: '#fff' }); R.world.remove(t); t.position.set(-2.55 + (i % 6) * 1.02, 4.0 - Math.floor(i / 6) * 0.66, -0.17); t.rotation.y = Math.PI; t.scale.setScalar(0.001); board.add(t); tiles.push(t); }
    const lockT = K.text('🔒 not tradable yet', { w: 3.4, h: 0.6, bg: '#c23b2a', fg: '#fff' }); R.world.remove(lockT); lockT.position.set(0, 2.6, -0.4); lockT.rotation.y = Math.PI; lockT.visible = false; board.add(lockT);
    // the index chart: a canvas line on a panel
    const chartCv = document.createElement('canvas'); chartCv.width = 640; chartCv.height = 400; const cx = chartCv.getContext('2d'); const chartTex = new THREE.CanvasTexture(chartCv);
    const chart = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.6), new THREE.MeshBasicMaterial({ map: chartTex, side: THREE.DoubleSide })); chart.position.set(-7, 2.2, 6); chart.rotation.y = Math.PI / 2.4; chart.visible = false; R.world.add(chart);
    const player = K.person(P.player, [-5.6, 0, 7.4]);
    const cme = K.building({ x: 7.5, z: 11, w: 4, h: 4.2, body: 0xdfe3ea, roof: 0x0c2340, sign: 'CME', signBg: '#0c2340', signFg: '#fff' }); cme.g.rotation.y = Math.PI;
    const tick = K.text('NHL futures  VOL 0', { w: 3.4, h: 0.5, p: [7.5, 4.9, 8.7], bg: '#0f1115', fg: '#ff5a4a' }); tick.rotation.y = Math.PI; tick.visible = false;
    const stats = K.text('+ points + rebounds + wins', { w: 3.4, h: 0.5, p: [7.5, 3.0, 8.75], bg: '#fffdf7' }); stats.rotation.y = Math.PI; stats.visible = false;
    [[-9, 2], [9, 3], [-10, 12], [11, 14]].forEach(([x, z]) => K.tree(x, z));
    const h = { tv, owner, ticket, oneoff, tiles, lockT, chartCv, cx, chartTex, chart, player, tick, stats, chartMode: 'none' };
    h.robots = []; h.people = [owner, player]; h.anims = [];
    return h;
  },
};

/* shots: cam [position, look], loc (a change = dip or fly), mood, move: push | crash | track | fly | shake */
const SHOTS = {
  walmart: {
    wide: { cam: [[4, 5.2, 10.5], [0, 0.8, -1.5]], loc: 'street', mood: 'day' },
    couch: { cam: [[0.2, 2.1, 9.2], [0, 1.1, 5]], loc: 'home', mood: 'warm' },
    bars: { cam: [[0, 2.4, 7.6], [0, 1.8, 1.6]], loc: 'street', mood: 'day', move: 'push' },
    amazon: { cam: [[-6.8, 4.2, 6.8], [-3.4, 1.6, -4.5]], loc: 'amazon', mood: 'cool' },
    amazonTrack: { cam: [[-5.5, 1.3, 1.8], [-3.4, 2.6, -5]], loc: 'amazon', mood: 'cool', move: 'track', dir: [3, 0, 0] },
    slam: { cam: [[-5.2, 2.6, 3.4], [-3.4, 1.4, -4]], loc: 'amazon', mood: 'cool', move: 'shake' },
    gateFly: { cam: [[6.8, 4.2, 6.8], [3.4, 1.4, -3.5]], loc: 'walmart', mood: 'warm', move: 'fly' },
    gate: { cam: [[6.8, 4.2, 6.8], [3.4, 1.4, -3.5]], loc: 'walmart', mood: 'warm' },
    queue: { cam: [[8.2, 1.4, 2.2], [5, 0.7, -1.6]], loc: 'walmart', mood: 'warm', move: 'track', dir: [-2, 0, 0] },
    locks: { cam: [[3.4, 1.0, 2.4], [3.4, 2.5, -2.7]], loc: 'walmart', mood: 'warm' },
    map: { cam: [[12, 7.5, 9.5], [12, 0, 3]], loc: 'map', mood: 'day', move: 'fly' },
    parcel: { cam: [[-1.4, 3.2, 10], [0, 0.8, 3.4]], loc: 'home', mood: 'warm' },
    duo: { cam: [[0, 3.2, 7], [0, 1.6, -4.5]], loc: 'street', mood: 'day', move: 'crash' },
    endWide: { cam: [[0.5, 7, 15], [0.5, 1, -3]], loc: 'street', mood: 'golden', move: 'fly' },
  },
  notion: {
    office: { cam: [[5.5, 4.2, 8.5], [0, 1.2, -0.5]], loc: 'office', mood: 'day' },
    seats: { cam: [[0.2, 2.5, 5.6], [0, 1.4, -0.8]], loc: 'office', mood: 'day', move: 'track', dir: [2, 0, 0] },
    officeNight: { cam: [[5.5, 4.2, 8.5], [0, 1.2, -0.5]], loc: 'office', mood: 'night' },
    botsDesk: { cam: [[-0.2, 1.6, 4.4], [0, 1, -0.6]], loc: 'office', mood: 'night', move: 'track', dir: [-2, 0, 0] },
    meter: { cam: [[-0.6, 2.4, 2.6], [-2.2, 2.1, -3.3]], loc: 'office', mood: 'night' },
    meterClose: { cam: [[-2.2, 2.3, 0.2], [-2.2, 2.3, -3.3]], loc: 'office', mood: 'night', move: 'crash' },
    swarm: { cam: [[6, 6.5, 9], [0, 1, 0]], loc: 'office', mood: 'night', move: 'push' },
    street: { cam: [[0, 4.5, 0.5], [0, 1.6, 9]], loc: 'street', mood: 'day', move: 'fly' },
    streetTrack: { cam: [[-6, 2.2, 5], [0, 1.8, 10]], loc: 'street', mood: 'cool', move: 'track', dir: [8, 0, 0] },
    gap: { cam: [[0, 2.3, 1.2], [0, 1.6, 6.6]], loc: 'street', mood: 'cool', move: 'push' },
    badge: { cam: [[1.8, 2.2, 7], [0, 1.4, 3.6]], loc: 'street', mood: 'warm' },
    endWide: { cam: [[7, 8, 14], [0, 1, 3]], loc: 'street', mood: 'golden', move: 'fly' },
  },
  comma: {
    road: { cam: [[4.5, 3.2, 8], [0.9, 0.8, -1]], loc: 'road', mood: 'day' },
    radar: { cam: [[3.4, 5.5, 3.5], [0.9, 0.5, -2]], loc: 'road', mood: 'day', move: 'push' },
    light: { cam: [[-2.2, 1.6, 4.8], [1.4, 1.8, -6]], loc: 'road', mood: 'day' },
    driver: { cam: [[3.2, 1.6, 7.6], [3.2, 1.3, 4.6]], loc: 'side', mood: 'warm', move: 'crash' },
    roadTrack: { cam: [[-3.2, 2.2, 4], [0.8, 1.5, -7]], loc: 'road', mood: 'day', move: 'track', dir: [3, 0, 0] },
    sim: { cam: [[9, 9, 12], [0, 0.6, -4]], loc: 'sim', mood: 'sim', move: 'fly' },
    simTrack: { cam: [[-5, 3, 3], [0.8, 0.8, -6]], loc: 'sim', mood: 'sim', move: 'track', dir: [5, 0, 0] },
    quiz: { cam: [[-0.4, 2.2, 3.4], [-2.6, 1.6, -1]], loc: 'sim', mood: 'sim', move: 'crash' },
    chip: { cam: [[-3.6, 3.2, 3.6], [-6, 1.2, 0]], loc: 'chip', mood: 'day', move: 'fly' },
    chipClose: { cam: [[-6, 3.2, 1.7], [-6, 1.3, 0]], loc: 'chip', mood: 'day', move: 'push' },
    garage: { cam: [[5.8, 2.6, 7.4], [3.6, 1.8, 3]], loc: 'side', mood: 'warm' },
    roadFly: { cam: [[3.5, 2.4, 6], [0.9, 0.9, -6]], loc: 'road', mood: 'day', move: 'fly' },
    endWide: { cam: [[7, 9, 13], [0, 1, -6]], loc: 'road', mood: 'golden', move: 'fly' },
  },
  kalshi: {
    bar: { cam: [[3.8, 3, 5.6], [0, 1.4, -1.5]], loc: 'bar', mood: 'warm' },
    barClose: { cam: [[1.9, 1.6, 1.6], [1.6, 1.3, -1.3]], loc: 'bar', mood: 'warm', move: 'push' },
    board: { cam: [[0, 2.8, 3.2], [0, 2.6, 10]], loc: 'square', mood: 'day', move: 'fly' },
    boardWide: { cam: [[4, 4, 1], [0, 2.4, 10]], loc: 'square', mood: 'golden' },
    chart: { cam: [[-3.1, 2.4, 4.9], [-7, 2.2, 6]], loc: 'chart', mood: 'day', move: 'fly' },
    chartTrack: { cam: [[-3.4, 2.1, 3.4], [-7, 2.2, 6]], loc: 'chart', mood: 'day', move: 'track', dir: [0, 0, 2.4] },
    cme: { cam: [[2.6, 2.4, 3.6], [7.5, 2.8, 10]], loc: 'cme', mood: 'cool', move: 'fly' },
    cmeClose: { cam: [[7.3, 4.6, 5.6], [7.5, 4.6, 8.7]], loc: 'cme', mood: 'cool', move: 'crash' },
    street: { cam: [[0, 6, -1], [0, 1.5, 9]], loc: 'square', mood: 'cool', move: 'crash' },
    endWide: { cam: [[0, 7, -6], [0, 1.6, 6]], loc: 'square', mood: 'golden', move: 'fly' },
  },
};

/* acts: called every frame while their line plays; u = 0..1 through the line, bt = seconds since it started */
function drawChart(h, mode, u) {
  const c = h.cx, W = 640, H = 400; c.fillStyle = '#fffdf7'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#14161a'; c.font = '700 30px "Familjen Grotesk", Arial'; c.fillText('Team index vs expectations', 24, 44);
  c.strokeStyle = '#8f8a7c'; c.setLineDash([12, 10]); c.lineWidth = 3; c.beginPath(); c.moveTo(24, 220); c.lineTo(W - 24, 220); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#62646b'; c.font = '22px "IBM Plex Mono", monospace'; c.fillText('expected', W - 150, 208);
  if (mode === 'show') { h.chartTex.needsUpdate = true; return; }
  const n = Math.floor(10 + 50 * clamp01(u)); c.lineWidth = 6; c.strokeStyle = '#e2622b'; c.beginPath();
  for (let i = 0; i <= n; i++) {
    const x = 24 + (i / 60) * (W - 48);
    let y = 220 + Math.sin(i * 0.9) * 4;
    if (mode === 'spikes') { if (i > 18 && i < 30) y += Math.min(110, (i - 18) * 14); if (i >= 30) y += 110 - Math.min(190, (i - 30) * 16); }
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.stroke();
  if (mode === 'spikes' && n > 22) { c.fillStyle = '#c23b2a'; c.font = '700 24px Arial'; c.fillText('injury', 190, 360); }
  if (mode === 'spikes' && n > 40) { c.fillStyle = '#1f8a7a'; c.fillText('hot streak', 400, 90); }
  if (mode === 'flat') { c.fillStyle = '#1f8a7a'; c.font = '700 24px Arial'; c.fillText('wins as expected: flat', 150, 300); }
  h.chartTex.needsUpdate = true;
}
const ACTS = {
  walmart: {
    enter: (h) => { h.bot.target = [0.9, 5.2]; h.you.set('idle'); },
    botTalk: (h, u) => { h.bot.target = [0.9, 5.2]; h.bot.mood = 'idle'; h.you.set('idle'); },
    shopperThink: (h) => { h.you.set('think'); h.bot.mood = 'think'; },
    bar48: (h) => { h.survey.show[0] = true; h.you.set('idle'); h.bot.target = [-1.4, 2.4]; h.bot.face = 0; h.bot.mood = 'idle'; },
    bar40: (h) => { h.survey.show[1] = true; },
    botHop: (h) => { h.bot.mood = 'happy'; h.bot.target = [0, 0.6]; },
    toAmazon: (h) => { h.bot.mood = 'idle'; h.bot.target = [-3.4, -1.6]; h.bot.face = Math.PI; h.survey.show = []; },
    adsSkip: (h, u, bt) => { h.ad.visible = !(bt > 1 && Math.floor(bt * 6) % 2); h.bot.target = [-1.4, -1.4]; },
    slam: (h, u, bt) => { h.ad.visible = true; h.bot.target = [-3.4, -2.6]; h.bars1.forEach((b) => { b.visible = true; b.position.y = 1.2 + Math.max(0, 1 - bt * 3) * 3; }); if (bt > 0.35) h.bot.mood = 'sad'; h.sep.on = true; if (bt > 0.32 && h.slamAt < 0) h.slamAt = 1; },
    toGate: (h) => { h.sep.on = false; h.bot.mood = 'idle'; h.bot.target = [2.6, -1]; h.bot.face = Math.PI; },
    october: (h, u) => { h.oct.on = true; h.queue.forEach((q, i) => (q.visible = u > i * 0.18)); },
    locksShow: (h) => { h.oct.on = false; h.bot.target = [3.4, -1.6]; h.lockLbl.forEach((t) => (t.visible = false)); },
    locksSeq: (h, u) => { const n = Math.min(3, Math.floor(u * 3.3) + 1); h.locks.forEach((l, i) => l.material.color.set(i < n ? 0xe2622b : 0xe6e2d6)); h.lockLbl.forEach((t, i) => (t.visible = i < n)); },
    vans: (h, u, bt) => { h.clock.visible = h.pct.visible = true; h.vans.forEach((v, i) => { const r = Math.min(3.6, ((bt * 0.9 + i * 0.37) % 1) * 3.8); v.v.position.set(Math.cos(v.a) * r, 0.25, Math.sin(v.a) * r); v.v.rotation.y = -v.a + Math.PI / 2; }); },
    parcel: (h, u, bt) => { h.clock.visible = h.pct.visible = false; const k = Math.min(1, bt / 1.6); h.parcel.position.set(lerp(3.4, 0.4, k), 0.4 + Math.sin(k * Math.PI) * 3.2, lerp(-3.6, 4.6, k)); h.parcel.rotation.y = k * 6; h.you.set(k >= 1 ? 'happy' : 'shock'); h.bot.target = [0.9, 5.2]; h.bot.mood = 'happy'; },
    amazonSad: (h) => { h.you.set('idle'); h.bot.mood = 'idle'; },
    gateGlow: (h) => { h.locks.forEach((l) => l.material.color.set(0xffd23f)); },
    crash: (h) => { h.locks.forEach((l) => l.material.color.set(0xe2622b)); },
    end: (h) => { h.bot.mood = 'think'; h.you.set('shrug'); },
  },
  notion: {
    enter: (h) => { h.people.forEach((p) => p.set('idle')); },
    seatTags: (h, u) => { h.tags.forEach((t, i) => (t.visible = u > i * 0.12)); },
    botsIn: (h, u) => { h.tags.forEach((t) => (t.visible = false)); h.people.slice(0, 6).forEach((p) => (p.m.visible = false)); h.bots.forEach((b, i) => { b.g.visible = u > i * 0.1; }); h.desks.forEach((d) => d.material.color.set(0x5ef08a)); },
    botsWork: (h, u, bt) => { h.bots.forEach((b, i) => { b.mood = 'idle'; b.talk = Math.abs(Math.sin(bt * 6 + i)) * 0.5; }); h.desks.forEach((d, i) => d.material.color.set(Math.floor(bt * 4 + i) % 2 ? 0x5ef08a : 0x2fbf68)); },
    meterShow: (h) => { h.creditTarget = 0; h.price.visible = false; },
    meter10: (h) => { h.price.visible = true; h.creditTarget = 1000; },
    meterTick: (h, u) => { h.creditTarget = 1000 + Math.floor(u * 9000); },
    founder: (h) => { h.quote.visible = true; h.founder.set('happy'); },
    swarm: (h, u, bt) => { h.quote.visible = false; h.swarm.forEach((s, i) => { const k = clamp01(bt * 0.6 - i * 0.02); const a = i * 2.4; s.position.set(Math.cos(a) * (1 + (i % 7) * 0.6) * k, 0.3 + Math.abs(Math.sin(bt * 4 + i)) * 0.5 * k, Math.sin(a) * (1 + (i % 7) * 0.6) * k + 1); }); },
    neighbor: (h) => { h.swarm.forEach((s) => s.position.set(0, -5, 0)); },
    pipes: (h, u, bt) => { h.pipes.forEach((p) => (p.m.visible = true)); h.pulses.forEach((b, i) => { const pp = h.pipes[i % 2]; b.position.copy(pp.c.getPointAt(((b.userData.o + bt * 0.35) % 1 + 1) % 1)); }); },
    rivalLights: (h, u, bt) => ACTS.notion.pipes(h, u, bt),
    gapBars: (h, u) => { h.pulses.forEach((b) => b.position.set(0, -5, 0)); h.gap.show[0] = true; h.gap.show[1] = u > 0.55; },
    badge: (h) => { h.gap.show = []; h.badge.visible = true; h.walker.g.visible = true; h.walker.target = [0, 3.6]; h.walker.face = 0; h.walker.mood = 'happy'; },
    crash: (h) => { h.badge.visible = false; h.creditTarget = 99999; },
    walk: (h) => { h.walker.g.visible = true; h.walker.mood = 'think'; h.walker.target = [-4.5, 7.6]; h.walker.speed = 0.5; },
    end: (h) => { h.walker.mood = 'idle'; },
  },
  comma: {
    follow: (h, u, bt) => { h.lead.z = -4; h.me.v = 0; h.light.set('green'); h.cone.material.opacity = 0; },
    radar: (h, u, bt) => { h.cone.material.opacity = 0.18 + Math.sin(bt * 5) * 0.06; },
    redBrake: (h, u, bt) => { h.light.set('red'); h.lead.brake(true); h.me.brake(bt > 0.6); },
    greenStuck: (h, u, bt) => { h.light.set('green'); h.lead.brake(false); h.lead.z = -4 - Math.min(6, bt * 3); h.me.brake(true); },
    driverSigh: (h) => { h.driver.set('sad'); },
    cues: (h, u) => { h.driver.set('idle'); h.lead.z = -4; h.me.brake(false); h.cone.material.opacity = 0; h.cues.forEach((c, i) => (c.visible = u > i * 0.28)); },
    crashNo: (h, u, bt) => { h.cues.forEach((c) => (c.visible = false)); h.lead.brake(bt % 0.6 < 0.3); },
    simOn: (h, u) => { h.grid.visible = h.dome.visible = true; h.clips.visible = true; h.ghosts.forEach((g, i) => (g.g.visible = u > i * 0.25)); },
    simLoop: (h, u, bt) => { h.clips.visible = false; h.quiz.visible = false; h.grid.visible = h.dome.visible = true; h.ghosts.forEach((g, i) => { g.g.visible = true; g.g.position.z = -6 - i * 4 + ((bt * 2 + i * 3) % 8); g.g.position.x = -1 + i * 1.0 + Math.sin(bt * 2 + i) * 0.4; }); },
    quiz: (h, u, bt) => { h.quiz.visible = true; h.me.g.rotation.y = Math.sin(bt * 5) * 0.25; },
    chip: (h, u, bt) => { h.me.g.rotation.y = 0; h.grid.visible = h.dome.visible = false; h.ghosts.forEach((g) => (g.g.visible = false)); h.ab.forEach((m, i) => m.material.color.set(Math.floor(bt * 3) % 2 === i ? 0x2f9bff : 0x23262d)); },
    chipAgree: (h, u) => { h.ab.forEach((m) => m.material.color.set(u > 0.6 ? 0x34d058 : 0x2f9bff)); h.okLbl.visible = u > 0.6; },
    calendar: (h) => { h.okLbl.visible = false; h.cal.on = true; h.yrs.visible = true; h.driver.set('cheer'); },
    auto: (h, u, bt) => { h.cal.on = false; h.yrs.visible = false; h.driver.set('happy'); const ph = bt % 6; h.light.set(ph < 3 ? 'red' : 'green'); h.lead.brake(ph < 3); h.me.brake(ph < 3 && ph > 0.5); h.lead.z = ph < 3 ? -4 : -4 - (ph - 3) * 2; },
    end: (h) => { h.driver.set('happy'); h.light.set('green'); h.lead.brake(false); },
  },
  kalshi: {
    enter: (h) => { h.owner.set('idle'); h.tv.set('DODGERS  2 – 7', '#ffffff', '#0e1c3d'); },
    trade60: (h, u) => { h.ticket.visible = u > 0.45; h.owner.set(u > 0.45 ? 'think' : 'shock'); h.tv.set('WORLD SERIES:\nNOT THIS YEAR', '#ffffff', '#0e1c3d'); },
    ownerHappy: (h) => { h.owner.set('happy'); },
    shrug: (h) => { h.owner.set('shrug'); h.oneoff.visible = true; },
    board30: (h, u) => { h.ticket.visible = h.oneoff.visible = false; h.tiles.forEach((t, i) => t.scale.setScalar(u > i / 34 ? 1 : 0.001)); },
    chartShow: (h) => { h.chart.visible = true; drawChart(h, 'show', 0); h.player.set('idle'); },
    baseline: (h) => drawChart(h, 'show', 0),
    flat: (h, u) => { drawChart(h, 'flat', u); h.player.set('happy'); },
    spikes: (h, u) => { drawChart(h, 'spikes', u); h.player.set(u < 0.5 ? 'sad' : 'cheer'); },
    cme: (h, u) => { h.stats.visible = true; },
    crash: (h) => { h.stats.visible = false; },
    locked: (h) => { h.tiles.forEach((t) => t.scale.setScalar(1)); h.lockT.visible = true; },
    zero: (h, u, bt) => { h.tick.visible = Math.floor(bt * 3) % 2 === 0 || bt > 1.5; },
    boardWide: (h) => { h.tick.visible = false; },
    ownerThink: (h) => { h.lockT.visible = false; h.owner.set('think'); },
    end: (h) => { h.owner.set('shrug'); },
  },
};

/* ---------------- loading a story ---------------- */
function buildSet(key) {
  const R = Short.R; if (!R) return;
  if (R.world) { R.scene.remove(R.world); R.world.traverse((o) => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose?.(); m.dispose?.(); }); }); }
  R.world = new THREE.Group(); R.scene.add(R.world);
  Short.set = SETS[key](kit(R.world), R);
  Short.set.faces = []; R.world.traverse((o) => o.userData.face && Short.set.faces.push(o));
}
function track() { return STORIES[Short.key].tracks[Short.voice]; }
function loadStory(key, voice) {
  const idx = ORDER.indexOf(key);
  Short.key = key; Short.line = -1;
  Short.voice = voice || VOICE_IDS[(idx + Short.plays) % VOICE_IDS.length];
  const st = { ...STORIES[key], ...track() };
  audio.src = st.src; audio.currentTime = 0;
  for (const b of picksEl.children) b.setAttribute('aria-checked', String(b.dataset.k === key));
  for (const b of $('#vchips').children) b.setAttribute('aria-checked', String(b.dataset.v === Short.voice));
  $('#vnow').textContent = `Voice: ${VNAME[Short.voice]} · ${fmt(st.duration)} · next play: ${VNAME[VOICE_IDS[(VOICE_IDS.indexOf(Short.voice) + 1) % 6]]}`;
  $('#shSrc').textContent = `From the story "${st.article}" · ${st.source} · ${st.formula}`;
  beatsEl.innerHTML = st.lines.map((l) => `<li><span class="t">${fmt(l.start)}</span><span>${l.text}</span></li>`).join('');
  [...beatsEl.children].forEach((li, i) => li.addEventListener('click', () => { audio.currentTime = st.lines[i].start + 0.01; if (!Short.playing) play(); }));
  $('#shCap').textContent = ''; $('#shSticker').textContent = st.sticker; $('#shSticker').style.opacity = 0; $('#shBar').style.width = '0%';
  Short.playing = false; $('#shPlay').hidden = false; $('#shPlay').querySelector('span').textContent = '▶ Play (sound on)';
  buildSet(key);
  enterLine(0, performance.now(), true);
}
ORDER.forEach((key) => {
  const st = STORIES[key];
  const b = document.createElement('button');
  b.className = 'pick'; b.dataset.k = key; b.setAttribute('role', 'radio');
  b.innerHTML = `<b>${st.title}</b><span>${st.article}</span>`;
  b.addEventListener('click', () => { audio.pause(); loadStory(key); });
  picksEl.appendChild(b);
});
for (const id of VOICE_IDS) {
  const b = document.createElement('button'); b.className = 'vchip'; b.dataset.v = id; b.setAttribute('role', 'radio'); b.textContent = VNAME[id].split(' ')[0];
  b.addEventListener('click', () => { const was = Short.playing; audio.pause(); loadStory(Short.key, id); if (was) play(); });
  $('#vchips').appendChild(b);
}

/* ---------------- voice level for the acting ---------------- */
let actx = null, analyser = null, abuf = null;
function audioGraph() {
  if (actx || location.protocol === 'file:') return;
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); const src = actx.createMediaElementSource(audio); analyser = actx.createAnalyser(); analyser.fftSize = 512; src.connect(analyser); analyser.connect(actx.destination); abuf = new Uint8Array(analyser.fftSize); } catch (e) { analyser = null; }
}
function voiceLevel(t) {
  let lv = 0;
  if (analyser && Short.playing) { analyser.getByteTimeDomainData(abuf); let s = 0; for (const v of abuf) { const d = (v - 128) / 128; s += d * d; } lv = Math.min(1, Math.sqrt(s / abuf.length) * 5); }
  else if (Short.playing) { const l = track().lines[Math.max(0, Short.line)]; if (l && t < l.end) lv = 0.35 + Math.abs(Math.sin(t * 17)) * 0.5; }
  return lv;
}
function play() {
  audioGraph(); actx?.resume?.();
  Short.playing = true; $('#shPlay').hidden = true;
  if (audio.ended) audio.currentTime = 0;
  audio.play().catch(() => { Short.playing = false; $('#shPlay').hidden = false; });
}
$('#shPlay').addEventListener('click', play);
$('#shRestart').addEventListener('click', () => { audio.pause(); const v = Short.voice; loadStory(Short.key, v); play(); });
audio.addEventListener('ended', () => {
  Short.plays++; const next = VOICE_IDS[(VOICE_IDS.indexOf(Short.voice) + 1) % VOICE_IDS.length];
  loadStory(Short.key, next); $('#shPlay').querySelector('span').textContent = `↺ Again, in ${VNAME[next].split(' ')[0]}'s voice`;
});
const samp = $('#sampAudio');
for (const [id, name, desc] of VOICES) {
  const b = document.createElement('button');
  b.className = 'vbtn'; b.innerHTML = `<b>▶ ${name}</b><span>${desc}</span>`;
  b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') === 'true';
    for (const x of $('#vgrid').children) x.setAttribute('aria-pressed', 'false');
    if (on) { samp.pause(); return; }
    Short.pause(); samp.src = `audio/sample-${id}.mp3`; samp.play().catch(() => {}); b.setAttribute('aria-pressed', 'true');
  });
  $('#vgrid').appendChild(b);
}
samp.addEventListener('ended', () => { for (const x of $('#vgrid').children) x.setAttribute('aria-pressed', 'false'); });

/* ---------------- captions ---------------- */
function lineWords(l) {
  const ws = l.text.split(/\s+/); const weight = ws.map((w) => w.replace(/[^\w%']/g, '').length + 2); const total = weight.reduce((a, b) => a + b, 0);
  let t = l.start; return ws.map((w, i) => { const s = t; t += ((l.end - l.start) * weight[i]) / total; return { w, s }; });
}
function caption(l, t) {
  const words = l.words || (l.words = lineWords(l));
  let k = 0; while (k + 1 < words.length && words[k + 1].s <= t) k++;
  const start = Math.floor(k / 3) * 3;
  $('#shCap').innerHTML = words.slice(start, start + 3).map((x, j) => `<span class="${start + j === k ? 'hot' : ''}">${x.w.replace(/</g, '')}</span>`).join(' ');
}

/* ---------------- shots and camera ---------------- */
const V3 = (a) => new THREE.Vector3(...a);
function enterLine(i, now, silent) {
  const R = Short.R; if (!R) return;
  const lines = track().lines, l = lines[i], shots = SHOTS[Short.key], sh = shots[l.shot] || Object.values(shots)[0];
  const prev = Short.line >= 0 ? shots[lines[Short.line].shot] : null;
  Short.line = i; Short.lineT0 = now; Short.shot = sh;
  [...beatsEl.children].forEach((li, j) => li.classList.toggle('now', j === i && !silent));
  R.mood = sh.mood || 'day';
  const P0 = V3(sh.cam[0]), L0 = V3(sh.cam[1]);
  if (sh.move === 'fly' && prev && !reduce) { R.cam.fly = { p: R.cam.pos.clone(), l: R.cam.look.clone(), t0: now }; }
  else {
    R.cam.fly = null;
    if (sh.move === 'crash') R.cam.pos.copy(P0);
    else R.cam.pos.copy(P0.clone().sub(L0).multiplyScalar(1.16).add(L0));
    R.cam.look.copy(L0);
    if (prev && prev.loc !== sh.loc && !reduce) { const d = $('#shDip'); d.classList.remove('on'); void d.offsetWidth; d.classList.add('on'); }
  }
  if (sh.move === 'shake') R.cam.shakeAt = now + 350;
  $('#shSticker').style.opacity = l.act === 'end' ? 1 : 0;
  const act = ACTS[Short.key][l.act]; if (act && Short.set) act(Short.set, 0, 0, l);
}
function updateCamera(R, sh, u, bt, dt, now) {
  const P0 = V3(sh.cam[0]), L0 = V3(sh.cam[1]), cam = R.cam;
  let fovT = 42;
  if (cam.fly) {
    const k = ease((now - cam.fly.t0) / 1100);
    const mid = cam.fly.p.clone().lerp(P0, 0.5); mid.y += 5;
    const a = cam.fly.p.clone().lerp(mid, k), b = mid.clone().lerp(P0, k);
    cam.pos.copy(a.lerp(b, k)); cam.look.copy(cam.fly.l.clone().lerp(L0, k));
    if (k >= 1) cam.fly = null;
  } else if (sh.move === 'track') {
    const d = V3(sh.dir || [2, 0, 0]).multiplyScalar(u - 0.5);
    cam.pos.copy(P0.clone().add(d)); cam.look.copy(L0.clone().add(d.multiplyScalar(0.6)));
  } else if (sh.move === 'crash') {
    cam.pos.copy(P0); cam.look.copy(L0); fovT = 42 - 16 * ease(bt / 0.22);
  } else {
    cam.pos.lerp(P0, Math.min(1, dt * (reduce ? 20 : 1.4))); cam.look.lerp(L0, Math.min(1, dt * 4));
  }
  cam.fov += (fovT - cam.fov) * (sh.move === 'crash' ? 1 : Math.min(1, dt * 3));
  R.camera.fov = cam.fov; R.camera.updateProjectionMatrix();
  R.camera.position.copy(cam.pos);
  const sk = cam.shakeAt ? (now - cam.shakeAt) / 1000 : 9;
  if (sk > 0 && sk < 0.6 && !reduce) { const a = 0.14 * (1 - sk / 0.6); R.camera.position.x += Math.sin(now / 13) * a; R.camera.position.y += Math.cos(now / 17) * a; }
  R.camera.lookAt(cam.look);
}

if (hasThree) { Short.R = makeRenderer(); }
function frameShort(dt, now) {
  const R = Short.R; if (!R || active !== 'short' || !Short.set) return;
  const { renderer, camera } = R, cv = renderer.domElement, w = cv.clientWidth, hgt = cv.clientHeight;
  if (cv.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, hgt, false); camera.aspect = w / hgt; camera.updateProjectionMatrix(); }
  const tr = track(), t = audio.currentTime || 0;
  let i = tr.lines.findIndex((l, j) => t < (tr.lines[j + 1] ? tr.lines[j + 1].start : Infinity)); if (i < 0) i = tr.lines.length - 1;
  if ((Short.playing || t > 0) && i !== Short.line) enterLine(i, now);
  const l = tr.lines[Math.max(0, Short.line)], sh = Short.shot || SHOTS[Short.key][l.shot];
  const u = clamp01((t - l.start) / Math.max(0.4, l.end - l.start)), bt = (now - Short.lineT0) / 1000;
  if (Short.playing || t > 0) caption(l, t);
  const h = Short.set, act = ACTS[Short.key][l.act];
  if (act && (Short.playing || t > 0)) act(h, u, bt, l);
  // continuous: robots act, people pop, props ease, the meter counts, cars roll
  const lv = voiceLevel(t);
  h.robots.forEach((r, j) => { if (j === 0 || r === h.walker) r.talk = Math.max(r.talk * 0.8, lv); r.update(dt, now); });
  h.people.forEach((p) => p.update(now));
  h.anims.forEach((a) => a.update(dt));
  if (h.creditTarget !== undefined) { h.credits += (h.creditTarget - h.credits) * Math.min(1, dt * 3); h.meter.set(Math.round(h.credits).toLocaleString('en-US'), '#5ef08a', '#0f1115'); }
  if (h.lead) { h.lead.g.position.z += (h.lead.z - h.lead.g.position.z) * Math.min(1, dt * 2); }
  for (const f of h.faces) { f.lookAt(camera.position.x, f.position.y, camera.position.z); }
  updateCamera(R, sh, u, bt, dt, now);
  applyMood(R, dt);
  renderer.render(R.scene, camera);
  $('#shBar').style.width = Math.min(100, (t / tr.duration) * 100) + '%';
}
if (hasThree) loadStory('walmart');

/* ---------------- templates: worlds × casts × beats ----------------
   A templated story is only a script: each sentence names a beat (hero, wide, left, right, big, bars, list, date,
   meter, chart, twin, swarm, end) with a few parameters. The world (set dressing, light) and the cast (hero and
   sidekick) are swapped in from the story's template, so the same script can play in any world. */
Object.assign(MOODS, {
  space: { sky: 0x05060c, hs: 0xcfd6ff, hg: 0x303038, sun: 0xffffff, si: 1.0, hi: 0.6 },
  spaceWarm: { sky: 0x120a10, hs: 0xffd8b0, hg: 0x302020, sun: 0xffc080, si: 1.0, hi: 0.6 },
  snow: { sky: 0xd6e6f4, hs: 0xffffff, hg: 0x9fb2c8, sun: 0xfff6ea, si: 0.8, hi: 0.9 },
  snowCool: { sky: 0xa8bdd2, hs: 0xe0ecff, hg: 0x7088a0, sun: 0xd0e0ff, si: 0.6, hi: 0.85 },
  neon: { sky: 0x140c2a, hs: 0x8a6cff, hg: 0x1a1030, sun: 0xff6fd8, si: 0.45, hi: 0.75 },
  neonCool: { sky: 0x0a1426, hs: 0x5ad0ff, hg: 0x0a1020, sun: 0x5ad0ff, si: 0.4, hi: 0.7 },
  dusk: { sky: 0xf0a878, hs: 0xffe0c0, hg: 0x8a5a40, sun: 0xffb070, si: 0.9, hi: 0.8 },
  paper: { sky: 0xf4efe4, hs: 0xffffff, hg: 0xb8a888, sun: 0xfff2da, si: 0.75, hi: 0.95 },
});
const LM_X = 3.4, LM_Z = -5.6, HOME = [-4.4, 2.6], SIDEKICK = [-5.7, 2.2];
const TPL_SHOTS = {
  wide: { cam: [[0.5, 6.2, 14], [0, 1.2, -2]], loc: 'wide' },
  hero: { cam: [[-2.3, 1.9, 8.1], [-4.6, 1.1, 2.7]], loc: 'hero' },
  center: { cam: [[0, 2.7, 7.6], [0, 1.9, 0.6]], loc: 'center' },
  left: { cam: [[-6.8, 4.2, 5.2], [-LM_X, 1.6, -4.6]], loc: 'left' },
  right: { cam: [[6.8, 4.2, 5.2], [LM_X, 1.6, -4.6]], loc: 'right' },
};
const BEAT_SHOT = { hero: 'hero', wide: 'wide', swarm: 'wide', end: 'wide', left: 'left', right: 'right', big: 'center', bars: 'center', list: 'center', date: 'center', meter: 'center', chart: 'center', twin: 'center' };

/* ----- worlds: ground, decor, two landmarks, light ----- */
function lmBuilding(K, side, name, o) {
  const x = side === 'left' ? -LM_X : LM_X;
  const b = K.building({ x, z: LM_Z, ...o, sign: name });
  return b;
}
const WORLDS = {
  toytown: { label: 'Toy town', base: 'day', left: 'cool', right: 'warm', end: 'golden',
    build(K, R, sides) {
      K.ground(0x9fd07a); K.box(3, 0.05, 18, 0xd9d2c0, [0, 0.02, -1]); K.box(14, 0.05, 3, 0xd9d2c0, [0, 0.03, -2.6]);
      [[-7, -2], [7.5, 1], [-6.5, 6], [6.5, -8], [-7.5, -8], [7, 6]].forEach(([x, z]) => K.tree(x, z));
      return { L: lmBuilding(K, 'left', sides.left, { body: 0xd4d0c8, roof: 0x7c7f88, signBg: '#23262d', signFg: '#ffffff' }),
        R: lmBuilding(K, 'right', sides.right, { body: 0xf3efe3, roof: 0x2f5fd0, signBg: '#2f5fd0', signFg: '#ffd23f' }) };
    } },
  neon: { label: 'Neon city', base: 'neon', left: 'neonCool', right: 'neon', end: 'dusk',
    build(K, R, sides) {
      K.ground(0x1c1a2a); K.box(3.2, 0.05, 22, 0x2a2838, [0, 0.03, -1]);
      for (let z = 9; z > -12; z -= 2.2) { const m = K.box(0.12, 0.06, 1.1, 0xff4fd8, [0, 0.06, z]); m.material = new THREE.MeshBasicMaterial({ color: 0xff4fd8 }); }
      const tower = (x, z, h, c) => { const t = K.box(2.2, h, 2.2, 0x24203a, [x, h / 2, z]); for (let y = 1; y < h; y += 1.1) { const s = K.box(2.25, 0.08, 2.25, c, [x, y, z]); s.material = new THREE.MeshBasicMaterial({ color: c }); } return t; };
      [[-8, -10, 9, 0x5ad0ff], [-11, -4, 6, 0xff4fd8], [9, -11, 10, 0xff4fd8], [11.5, -3, 7, 0x5ad0ff], [-6, -16, 12, 0xffd23f], [6, -17, 11, 0x5ad0ff]].forEach((a) => tower(...a));
      const lamp = (x, z) => { K.cyl(0.06, 2.6, 0x3b3e46, [x, 1.3, z]); const b = K.ball(0.18, 0xffffff, [x, 2.7, z]); b.material = new THREE.MeshBasicMaterial({ color: 0xffe9a8 }); };
      [[-2, 6], [2, 6], [-2, 1], [2, 1]].forEach(([x, z]) => lamp(x, z));
      const L = lmBuilding(K, 'left', sides.left, { h: 4.2, body: 0x2b3150, roof: 0x5ad0ff, door: 0x0b0614, signBg: '#0b0614', signFg: '#5ad0ff' });
      const Rr = lmBuilding(K, 'right', sides.right, { h: 4.2, body: 0x3a2346, roof: 0xff4fd8, door: 0x0b0614, signBg: '#0b0614', signFg: '#ff7ae0' });
      [L, Rr].forEach((b) => b.g.children.forEach((m) => { if (m.geometry?.parameters?.height === 0.35) m.material = new THREE.MeshBasicMaterial({ color: m.material.color }); }));
      return { L, R: Rr };
    } },
  desert: { label: 'Desert town', base: 'warm', left: 'dusk', right: 'warm', end: 'golden',
    build(K, R, sides) {
      K.ground(0xe2c28a); K.box(3, 0.05, 18, 0xcfa66a, [0, 0.02, -1]);
      const mesa = (x, z, w, h) => { K.box(w, h, w * 0.7, 0xc8743a, [x, h / 2, z]); K.box(w * 1.05, 0.3, w * 0.75, 0xa85a2a, [x, h, z]); };
      [[-12, -14, 6, 4], [11, -16, 7, 5], [-15, -4, 4, 3], [15, -6, 5, 3.5]].forEach((a) => mesa(...a));
      const cactus = (x, z) => { K.cyl(0.22, 1.8, 0x4f8a3c, [x, 0.9, z]); K.cyl(0.14, 0.7, 0x4f8a3c, [x + 0.35, 1.1, z]); K.cyl(0.14, 0.6, 0x4f8a3c, [x - 0.33, 1.3, z]); };
      [[-6.5, 5], [6.5, 3], [-7.5, -1], [7.2, -8], [5.5, 7]].forEach(([x, z]) => cactus(x, z));
      return { L: lmBuilding(K, 'left', sides.left, { body: 0xd9a86c, roof: 0x8a5a30, signBg: '#8a5a30', signFg: '#fff3d6' }),
        R: lmBuilding(K, 'right', sides.right, { body: 0xe8c08a, roof: 0x2f8a7a, signBg: '#2f8a7a', signFg: '#fff3d6' }) };
    } },
  moon: { label: 'Moon base', base: 'space', left: 'space', right: 'spaceWarm', end: 'spaceWarm',
    build(K, R, sides) {
      K.ground(0x8d8d96);
      [[-6, 4, 1.2], [5, 6, 0.9], [-8, -6, 1.6], [7, -3, 1.1], [2, 9, 0.7]].forEach(([x, z, r]) => { const c = K.cyl(r, 0.08, 0x6d6d76, [x, 0.02, z]); });
      const pts = []; for (let i = 0; i < 600; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 + 0.05, r = 60; pts.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      R.world.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false })));
      const earth = new THREE.Mesh(new THREE.SphereGeometry(3, 32, 20), new THREE.MeshBasicMaterial({ color: 0x3a7bd5, fog: false })); earth.position.set(-14, 16, -40); R.world.add(earth);
      const dome = (side, name, col) => {
        const x = side === 'left' ? -LM_X : LM_X, g2 = new THREE.Group(); g2.position.set(x, 0, LM_Z); R.world.add(g2);
        const d = new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), K.toon(0xeeeeee)); d.castShadow = d.receiveShadow = true; g2.add(d);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.12, 8, 40), K.toon(col)); ring.rotation.x = Math.PI / 2; g2.add(ring);
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 0.6), K.toon(0x3a3f49)); door.position.set(0, 0.8, 2.05); g2.add(door);
        const sign = K.text(name, { w: 2.6, h: 0.55, bg: '#111', fg: '#fff' }); R.world.remove(sign); sign.position.set(0, 2.9, 0.6); g2.add(sign);
        return { g: g2, door, sign };
      };
      R.world.userData.earth = earth;
      return { L: dome('left', sides.left, 0x5ad0ff), R: dome('right', sides.right, 0xffa04a) };
    },
    update(R, dt) { const e = R.world.userData.earth; if (e) e.rotation.y += dt * 0.1; } },
  snow: { label: 'Snow village', base: 'snow', left: 'snowCool', right: 'warm', end: 'golden',
    build(K, R, sides) {
      K.ground(0xf4f8fc); K.box(3, 0.05, 18, 0xdfe7ef, [0, 0.02, -1]);
      const pine = (x, z, s = 1) => { K.cyl(0.18 * s, 0.6 * s, 0x6b4a33, [x, 0.3 * s, z]); [[1.1, 1.2, 0.9], [0.85, 1.1, 1.6], [0.55, 0.9, 2.2]].forEach(([r, h, y]) => { const c = K.add(new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 8), K.toon(0x2f6b4a)), [x, y * s, z]); }); K.add(new THREE.Mesh(new THREE.ConeGeometry(0.32 * s, 0.4 * s, 8), K.toon(0xffffff)), [x, 2.55 * s, z]); };
      [[-7, -2, 1.2], [7.5, 1], [-6.5, 6], [6.5, -8, 1.4], [-7.5, -8, 1.3], [7, 6], [-9.5, 2, 1.5], [10, -4, 1.3]].forEach((a) => pine(...a));
      const flakes = []; for (let i = 0; i < 260; i++) flakes.push((Math.random() - 0.5) * 30, Math.random() * 12, (Math.random() - 0.5) * 30);
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(flakes, 3));
      const pts = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12 })); R.world.add(pts); R.world.userData.flakes = pts;
      return { L: lmBuilding(K, 'left', sides.left, { body: 0x8a5a3a, roof: 0xffffff, signBg: '#ffffff', signFg: '#2a3a4a' }),
        R: lmBuilding(K, 'right', sides.right, { body: 0xb04a3a, roof: 0xffffff, signBg: '#ffffff', signFg: '#b04a3a' }) };
    },
    update(R, dt) { const p = R.world.userData.flakes; if (!p || reduce) return; const a = p.geometry.attributes.position; for (let i = 1; i < a.array.length; i += 3) { a.array[i] -= dt * 1.2; if (a.array[i] < 0) a.array[i] = 12; } a.needsUpdate = true; } },
  paper: { label: 'Paper desk', base: 'paper', left: 'paper', right: 'warm', end: 'golden',
    build(K, R, sides) {
      K.ground(0xc89a64);
      const sheets = [[-1, 2, 0.1], [3, 5, -0.3], [-5, -1, 0.4], [5.5, -2, -0.15], [0, -6, 0.05], [-6, 6, 0.3]];
      sheets.forEach(([x, z, r]) => { const s = K.box(4.2, 0.03, 5.6, 0xfbfaf5, [x, 0.02, z]); s.rotation.y = r; });
      for (let i = 0; i < 9; i++) { const l = K.box(3.6, 0.035, 0.03, 0x9db8e0, [-1, 0.03, 0.2 + i * 0.5]); l.rotation.y = 0.1; }
      const pencil = (x, z, r) => { const g2 = new THREE.Group(); g2.position.set(x, 0.18, z); g2.rotation.y = r; R.world.add(g2); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 5, 6), K.toon(0xffc83a)); b.rotation.z = Math.PI / 2; b.castShadow = true; g2.add(b); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 6), K.toon(0xe8c79a)); tip.rotation.z = -Math.PI / 2; tip.position.x = 2.8; g2.add(tip); const er = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.4, 6), K.toon(0xe88a9a)); er.rotation.z = Math.PI / 2; er.position.x = -2.7; g2.add(er); };
      pencil(-7, -3, 0.6); pencil(7, 4, -0.4);
      const paperHouse = (side, name, col) => {
        const b = lmBuilding(K, side, name, { body: 0xfbfaf5, roof: col, signBg: '#fbfaf5', signFg: '#14161a' });
        b.g.children.forEach((m) => { if (m.geometry && m.isMesh && m !== b.sign) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x14161a })); e.position.copy(m.position); b.g.add(e); } });
        return b;
      };
      return { L: paperHouse('left', sides.left, 0x9db8e0), R: paperHouse('right', sides.right, 0xe88a9a) };
    } },
};

/* ----- casts: a 3D hero and a flat cut-out sidekick ----- */
function heroMotion(r, dt, now) {
  if (r.target) {
    const dx = r.target[0] - r.g.position.x, dz = r.target[1] - r.g.position.z, d = Math.hypot(dx, dz);
    if (d > 0.06) { r.g.rotation.y += (Math.atan2(dx, dz) - r.g.rotation.y) * Math.min(1, dt * 8); r.g.position.x += dx * Math.min(1, dt * 2.2); r.g.position.z += dz * Math.min(1, dt * 2.2); r.moving = true; }
    else { if (r.moving) r.stopT = now; r.moving = false; r.g.rotation.y += ((r.face ?? 0) - r.g.rotation.y) * Math.min(1, dt * 4); }
  }
  const st = (now - r.stopT) / 1000, sq = st < 0.45 && !reduce ? Math.sin(st * 14) * 0.12 * (1 - st / 0.45) : 0;
  const talk = 1 + r.talk * 0.06;
  r.g.scale.set((1 + sq * 0.5) * talk, (1 - sq) / talk, (1 + sq * 0.5) * talk);
  r.g.position.y = (r.mood === 'happy' && !reduce ? Math.abs(Math.sin(now / 170)) * 0.28 : 0) + (r.moving && !reduce ? Math.abs(Math.sin(now / 120)) * 0.06 : 0);
  if (now > r.nextBlink) r.nextBlink = now + 2200 + Math.random() * 2600;
  return now > r.nextBlink - 120;
}
function blob(K, R, p, color = 0x7a5cff) {
  const g = new THREE.Group(); g.position.set(...p); R.world.add(g);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 20), K.toon(color)); body.scale.set(1, 0.92, 0.9); body.position.y = 0.6; body.castShadow = true; g.add(body);
  const eyes = [-0.2, 0.2].map((x) => { const w = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); w.position.set(x, 0.78, 0.48); g.add(w); const pu = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: 0x111111 })); pu.position.set(x, 0.78, 0.61); g.add(pu); return { w, pu }; });
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 20, Math.PI), new THREE.MeshBasicMaterial({ color: 0x1b1b1f })); mouth.position.set(0, 0.5, 0.55); mouth.rotation.z = Math.PI; g.add(mouth);
  const r = { g, mood: 'idle', talk: 0, nextBlink: 0, stopT: -9, target: null, face: 0 };
  r.update = (dt, now) => {
    const blink = heroMotion(r, dt, now);
    const eh = blink ? 0.12 : r.mood === 'shock' ? 1.5 : r.mood === 'sad' ? 0.6 : 1;
    eyes.forEach((e) => { e.w.scale.y = eh; e.pu.scale.y = eh; e.pu.position.y = 0.78 + (r.mood === 'sad' ? -0.05 : r.mood === 'think' ? 0.06 : 0); });
    mouth.rotation.z = r.mood === 'sad' ? 0 : Math.PI; mouth.scale.set(1, r.mood === 'shock' ? 2 : 1 + r.talk * 1.5, 1);
    body.position.y = 0.6 + (r.mood === 'sad' ? -0.08 : 0);
  };
  return r;
}
function penguin(K, R, p) {
  const g = new THREE.Group(); g.position.set(...p); R.world.add(g);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), K.toon(0x1d2130)); body.scale.set(1, 1.35, 0.95); body.position.y = 0.68; body.castShadow = true; g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), K.toon(0xf6f3ea)); belly.scale.set(0.9, 1.2, 0.6); belly.position.set(0, 0.62, 0.22); g.add(belly);
  const head = new THREE.Group(); head.position.y = 1.25; g.add(head);
  const hm = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), K.toon(0x1d2130)); hm.castShadow = true; head.add(hm);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), K.toon(0xf6f3ea)); face.scale.set(1, 0.8, 0.5); face.position.set(0, -0.02, 0.2); head.add(face);
  const eyes = [-0.11, 0.11].map((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(x, 0.06, 0.33); head.add(e); return e; });
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 10), K.toon(0xffa030)); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.06, 0.4); head.add(beak);
  const flips = [-1, 1].map((s) => { const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.3), K.toon(0x1d2130)); f.position.set(s * 0.5, 0.75, 0); f.geometry.translate(0, -0.25, 0); f.position.y = 1.0; g.add(f); return f; });
  [-0.18, 0.18].forEach((x) => { const ft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.3), K.toon(0xffa030)); ft.position.set(x, 0.03, 0.12); g.add(ft); });
  const r = { g, mood: 'idle', talk: 0, nextBlink: 0, stopT: -9, target: null, face: 0 };
  r.update = (dt, now) => {
    const blink = heroMotion(r, dt, now);
    eyes.forEach((e) => (e.scale.y = blink ? 0.15 : r.mood === 'shock' ? 1.6 : 1));
    head.rotation.x += ((r.mood === 'sad' ? 0.4 : r.mood === 'think' ? -0.2 : 0) - head.rotation.x) * Math.min(1, dt * 5);
    const up = r.mood === 'happy' || r.mood === 'shock' ? 2.2 : 0.15;
    flips.forEach((f, i) => (f.rotation.z = (i ? 1 : -1) * (up + (reduce ? 0 : r.talk * 0.6 * Math.sin(now / 60)))));
    beak.scale.set(1, 1, 1 + r.talk * 0.5);
  };
  return r;
}
function drawAnimal(kind, pose) {
  const cv = document.createElement('canvas'); cv.width = 240; cv.height = 340; const x = cv.getContext('2d');
  x.lineWidth = 7; x.strokeStyle = '#1b1b1f'; x.lineJoin = x.lineCap = 'round';
  const tilt = pose === 'sad' ? 0.14 : pose === 'think' ? -0.12 : 0;
  const armsUp = pose === 'happy' || pose === 'cheer' || pose === 'shock';
  if (kind === 'fox') {
    x.fillStyle = '#e8742c'; x.beginPath(); x.ellipse(185, 270, 40, 22, -0.6, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(212, 248, 14, 10, -0.6, 0, 7); x.fill();
    x.fillStyle = '#e8742c'; x.beginPath(); x.roundRect(70, 170, 100, 120, 40); x.fill(); x.stroke();
    x.fillStyle = '#fbefe2'; x.beginPath(); x.ellipse(120, 240, 32, 40, 0, 0, 7); x.fill();
    for (const s of [-1, 1]) { x.strokeStyle = '#1b1b1f'; x.lineWidth = 20; x.beginPath(); x.moveTo(120 + s * 45, 190); x.lineTo(120 + s * (armsUp ? 75 : pose === 'shrug' ? 85 : 55), armsUp ? 120 : pose === 'shrug' ? 175 : 260); x.stroke(); x.strokeStyle = '#e8742c'; x.lineWidth = 10; x.stroke(); }
    x.lineWidth = 7; x.strokeStyle = '#1b1b1f'; x.fillStyle = '#2b1d14'; x.beginPath(); x.roundRect(85, 285, 28, 40, 10); x.fill(); x.stroke(); x.beginPath(); x.roundRect(127, 285, 28, 40, 10); x.fill(); x.stroke();
    x.save(); x.translate(120, 110); x.rotate(tilt);
    x.fillStyle = '#e8742c'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 30, -40); x.lineTo(s * 55, -95); x.lineTo(s * 62, -25); x.closePath(); x.fill(); x.stroke(); }
    x.beginPath(); x.moveTo(-68, -10); x.quadraticCurveTo(-60, -62, 0, -62); x.quadraticCurveTo(60, -62, 68, -10); x.quadraticCurveTo(40, 52, 0, 60); x.quadraticCurveTo(-40, 52, -68, -10); x.fill(); x.stroke();
    x.fillStyle = '#fbefe2'; x.beginPath(); x.moveTo(-40, 10); x.quadraticCurveTo(0, 70, 40, 10); x.quadraticCurveTo(0, 28, -40, 10); x.fill();
    x.fillStyle = '#1b1b1f'; x.beginPath(); x.arc(0, 40, 8, 0, 7); x.fill();
  } else {
    x.fillStyle = '#8a6440'; x.beginPath(); x.ellipse(120, 215, 70, 95, 0, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#e9d6b4'; x.beginPath(); x.ellipse(120, 240, 44, 60, 0, 0, 7); x.fill();
    for (const s of [-1, 1]) { x.fillStyle = '#6e4e30'; x.save(); x.translate(120 + s * 62, 200); x.rotate(s * (armsUp ? -1.9 : pose === 'shrug' ? -1.1 : -0.15)); x.beginPath(); x.ellipse(0, 40, 20, 52, 0, 0, 7); x.fill(); x.stroke(); x.restore(); }
    x.fillStyle = '#ffa030'; x.beginPath(); x.roundRect(90, 300, 24, 22, 8); x.fill(); x.stroke(); x.beginPath(); x.roundRect(126, 300, 24, 22, 8); x.fill(); x.stroke();
    x.save(); x.translate(120, 112); x.rotate(tilt);
    x.fillStyle = '#8a6440'; x.beginPath(); x.ellipse(0, 0, 72, 60, 0, 0, 7); x.fill(); x.stroke();
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 40, -50); x.lineTo(s * 62, -82); x.lineTo(s * 66, -38); x.closePath(); x.fill(); x.stroke(); }
    x.fillStyle = '#fff'; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 30, -2, 27, 0, 7); x.fill(); x.stroke(); }
  }
  // face: eyes and mouth by pose (shared)
  const fox = kind === 'fox', ey = fox ? -12 : -2, ex = fox ? 24 : 30, er = pose === 'shock' ? 11 : fox ? 7 : 12;
  x.fillStyle = '#1b1b1f';
  if (pose === 'happy' || pose === 'cheer') { x.lineWidth = 6; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * ex, ey + 4, 9, Math.PI + 0.3, -0.3); x.stroke(); } }
  else for (const s of [-1, 1]) { x.beginPath(); x.arc(s * ex, ey, er * (pose === 'sad' ? 0.7 : 1), 0, 7); x.fill(); }
  x.lineWidth = 6;
  if (pose === 'sad') for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * (ex + 14), ey - 18); x.lineTo(s * (ex - 10), ey - 24); x.stroke(); }
  if (!fox) { x.fillStyle = '#ffa030'; x.beginPath(); x.moveTo(-9, 18); x.lineTo(9, 18); x.lineTo(0, pose === 'shock' ? 40 : 32); x.closePath(); x.fill(); x.stroke(); }
  else if (pose === 'shock') { x.fillStyle = '#7a1f1f'; x.beginPath(); x.ellipse(0, 50, 8, 10, 0, 0, 7); x.fill(); x.stroke(); }
  else if (pose === 'happy' || pose === 'cheer') { x.beginPath(); x.arc(0, 44, 12, 0.2, Math.PI - 0.2); x.stroke(); }
  x.restore();
  return cv;
}
function cutout(K, R, kind, p) {
  const draw = (pose) => (kind === 'person' ? K.__drawPerson(pose) : drawAnimal(kind, pose));
  const tex = new THREE.CanvasTexture(draw('idle'));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.63), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05 }));
  m.position.set(p[0], 0.82, p[1]); m.userData.face = true; R.world.add(m);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 })); sh.rotation.x = -Math.PI / 2; sh.position.set(p[0], 0.03, p[1]); R.world.add(sh);
  const cache = {};
  const o = { m, pose: 'idle', popT: -9 };
  o.set = (pose, now = performance.now()) => { if (pose === o.pose) return; o.pose = pose; tex.image = cache[pose] || (cache[pose] = draw(pose)); tex.needsUpdate = true; o.popT = now; };
  o.update = (now) => { const t = (now - o.popT) / 1000; const s = t < 0.3 && !reduce ? 1 + Math.sin((t / 0.3) * Math.PI) * 0.12 : 1; m.scale.set(s, s, 1); m.position.y = 0.82 + (o.pose === 'happy' || o.pose === 'cheer' ? (reduce ? 0 : Math.abs(Math.sin(now / 180)) * 0.12) : 0); };
  return o;
}
const CASTS = {
  robot: { label: 'Robot and shopper', hero: (K, R) => { const r = K.robot([HOME[0], 0, HOME[1]]); r.face = 0; r.update0 = r.update; return r; }, side: 'person', mini: 0xe9e4d6 },
  blob: { label: 'Blob and fox', hero: (K, R) => blob(K, R, [HOME[0], 0, HOME[1]]), side: 'fox', mini: 0x7a5cff },
  penguin: { label: 'Penguin and owl', hero: (K, R) => penguin(K, R, [HOME[0], 0, HOME[1]]), side: 'owl', mini: 0x1d2130 },
};
const MOOD_OF = { idle: 'idle', happy: 'happy', sad: 'sad', think: 'think', shock: 'shock' };

function buildTemplate(key, R) {
  const st = STORIES[key], tpl = st.tpl, world = WORLDS[tpl.world], cast = CASTS[tpl.cast];
  const K = kit(R.world);
  K.__drawPerson = (pose) => K.__pp(pose);
  const lm = world.build(K, R, tpl.sides);
  // barriers for "block", a glow ring for "open"
  for (const side of ['L', 'R']) {
    const b = lm[side]; const x = side === 'L' ? -LM_X : LM_X;
    b.bars = [0.5, -0.5].map((r) => { const m = K.box(2, 0.24, 0.22, 0xc23b2a, [x, 6, LM_Z + 1.9]); m.rotation.z = r; m.visible = false; return m; });
    b.glow = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd23f })); b.glow.position.set(x, 0.06, LM_Z + 2.4); b.glow.rotation.x = -Math.PI / 2; b.glow.visible = false; R.world.add(b.glow);
  }
  const hero = cast.hero(K, R);
  const side = cutout(K, R, cast.side, SIDEKICK);
  const minis = Array.from({ length: 36 }, (_, i) => { const m = K.ball(0.2, cast.mini, [0, -5, 0]); const e = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0xffc440 })); e.position.set(0, 0.04, 0.19); m.add(e); return m; });
  const center = new THREE.Group(); center.position.set(0, 0, 0.6); R.world.add(center);
  const h = { tpl, world, lm, hero, side, minis, center, prop: null, robots: [hero], people: [side], anims: [], faces: [] };
  return h;
}
const SIDE_POSE = { idle: 'idle', happy: 'happy', sad: 'sad', think: 'think', shock: 'shock' };
function clearCenter(h) {
  h.center.traverse((o) => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose?.(); m.dispose?.(); }); });
  h.center.clear(); h.prop = null;
}
function tplEnter(h, beat, p, line) {
  const hero = h.hero, side = h.side;
  const shot = BEAT_SHOT[beat] || 'hero';
  if (shot === 'center') {
    clearCenter(h);
    const K = kit(h.center), pr = { beat, p };
    if (beat === 'big') {
      const frame = K.box(4.2, 2.2, 0.3, 0x14161a, [0, 2.1, -0.2]);
      pr.v = K.text(p.value, { w: 3.9, h: 1.3, p: [0, 2.35, 0], bg: null, fg: '#ffd23f' });
      if (p.label) pr.l = K.text(p.label, { w: 3.9, h: 0.42, p: [0, 1.35, 0], bg: null, fg: '#ffffff' });
      K.box(0.2, 1.1, 0.2, 0x3b3e46, [0, 0.55, -0.2]);
      pr.g = [frame, pr.v, pr.l].filter(Boolean);
    } else if (beat === 'bars') {
      pr.b = K.bars(p.items.map(([label, value, frac], i) => ({ label, value, frac, color: [0xe2622b, 0x8f8a7c, 0x2f5fd0][i % 3] })), [0, 0, 0], 3.2);
    } else if (beat === 'list') {
      pr.items = p.items.map((s, i) => { const t = K.text(s, { w: 3.6, h: 0.52, p: [0, 3.2 - i * 0.66, 0], bg: '#fffdf7' }); t.scale.setScalar(0.001); return t; });
      K.box(0.12, 3.4, 0.12, 0x3b3e46, [-1.9, 1.7, -0.1]); K.box(0.12, 3.4, 0.12, 0x3b3e46, [1.9, 1.7, -0.1]);
    } else if (beat === 'date') {
      pr.c = K.calendar(p.top, p.body, [0, 2.1, 0]); pr.c.g.scale.setScalar(1.6); pr.c.on = true;
      K.box(0.15, 1.2, 0.15, 0x3b3e46, [0, 0.6, -0.1]);
    } else if (beat === 'meter') {
      K.box(3.9, 1.9, 0.3, 0x23262d, [0, 2.2, -0.2]);
      pr.m = K.text('0', { w: 3.6, h: 1.0, p: [0, 2.05, 0], bg: '#0f1115', fg: '#5ef08a' });
      pr.l = K.text(p.label || '', { w: 3.6, h: 0.36, p: [0, 2.85, 0], bg: null, fg: '#ffffff' });
      K.box(0.2, 1.2, 0.2, 0x3b3e46, [0, 0.6, -0.2]);
    } else if (beat === 'chart') {
      const cv = document.createElement('canvas'); cv.width = 640; cv.height = 400; pr.cv = cv; pr.tex = new THREE.CanvasTexture(cv);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.5), new THREE.MeshBasicMaterial({ map: pr.tex })); m.position.set(0, 2.2, 0); h.center.add(m);
      K.box(4.2, 2.7, 0.2, 0x14161a, [0, 2.2, -0.12]); K.box(0.2, 1, 0.2, 0x3b3e46, [0, 0.5, -0.2]);
    } else if (beat === 'twin') {
      pr.t = [[-1.2, p.a, 0x2f5fd0], [1.2, p.b, 0xe2622b]].map(([x, s, c]) => { K.box(1.6, 0.8, 1.2, c, [x, 0.4, 0]); const t = K.text(s, { w: 1.9, h: 0.9, p: [x, 1.6, 0.1], bg: '#fffdf7' }); t.scale.setScalar(0.001); return t; });
    }
    h.prop = pr;
  }
  // characters: where they stand and how they feel
  hero.target = beat === 'left' ? [-LM_X + 1.2, -2.6] : beat === 'right' ? [LM_X - 1.2, -2.6] : HOME;
  hero.face = 0;
  const pose = p.pose || (beat === 'end' ? 'think' : p.block ? 'sad' : p.open ? 'happy' : 'idle');
  hero.mood = MOOD_OF[pose] || 'idle';
  side.set(beat === 'end' ? 'shrug' : p.block ? 'shock' : p.open ? 'cheer' : SIDE_POSE[pose] || 'idle');
  // sides
  const L = h.lm[beat === 'left' ? 'L' : 'R'];
  if ((beat === 'left' || beat === 'right') && p.block) { L.blockAt = performance.now(); L.bars.forEach((b) => (b.visible = true)); L.glow.visible = false; }
  if ((beat === 'left' || beat === 'right') && p.open) { L.bars.forEach((b) => (b.visible = false)); L.blockAt = 0; L.glow.visible = true; }
  h.minis.forEach((m) => (m.position.y = -5));
}
function drawTplChart(pr, u) {
  const c = pr.cv.getContext('2d'), W = 640, H = 400; c.fillStyle = '#fffdf7'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#14161a'; c.font = '700 30px "Familjen Grotesk", Arial'; c.fillText(pr.p.label || '', 24, 46);
  c.strokeStyle = '#d9d2c0'; c.lineWidth = 2; for (let y = 120; y < H; y += 70) { c.beginPath(); c.moveTo(24, y); c.lineTo(W - 24, y); c.stroke(); }
  const n = Math.floor(4 + 56 * clamp01(u)); c.lineWidth = 7; c.strokeStyle = '#e2622b'; c.beginPath();
  for (let i = 0; i <= n; i++) {
    const x = 24 + (i / 60) * (W - 48), k = i / 60; let y;
    if (pr.p.shape === 'up') y = 350 - Math.pow(k, 1.8) * 230 + Math.sin(i) * 4;
    else if (pr.p.shape === 'down') y = 130 + k * 210 + Math.sin(i) * 4;
    else if (pr.p.shape === 'spike') y = 260 - (k > 0.45 && k < 0.6 ? 150 * Math.sin((k - 0.45) / 0.15 * Math.PI) : 0);
    else y = 255 + Math.sin(i * 0.8) * 5;
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.stroke(); pr.tex.needsUpdate = true;
}
function tplTick(h, beat, p, u, bt, dt, now) {
  const pr = h.prop;
  if (pr) {
    if (pr.beat === 'big' && pr.v) { const s = bt < 0.35 && !reduce ? 0.6 + ease(bt / 0.35) * 0.4 : 1; pr.v.scale.setScalar(s); }
    if (pr.beat === 'bars') { pr.b.items.forEach((_, i) => (pr.b.show[i] = u > i / Math.max(1, pr.b.items.length) * 0.8)); pr.b.update(dt); }
    if (pr.beat === 'list') pr.items.forEach((t, i) => { const on = u > (i / pr.items.length) * 0.85; t.scale.setScalar(t.scale.x + ((on ? 1 : 0.001) - t.scale.x) * Math.min(1, dt * 10)); });
    if (pr.beat === 'date') pr.c.update(dt);
    if (pr.beat === 'meter') { const v = Math.round((p.to || 0) * ease(u * 1.15)); pr.m.set((p.prefix || '') + v.toLocaleString('en-US'), '#5ef08a', '#0f1115'); }
    if (pr.beat === 'chart') drawTplChart(pr, u);
    if (pr.beat === 'twin') pr.t.forEach((t, i) => { const on = u > i * 0.45; t.scale.setScalar(t.scale.x + ((on ? 1 : 0.001) - t.scale.x) * Math.min(1, dt * 10)); });
  }
  if (beat === 'swarm') h.minis.forEach((m, i) => { const k = clamp01(bt * 0.7 - i * 0.015); const a = i * 2.39, r = 1.5 + (i % 6) * 0.9; m.position.set(Math.cos(a) * r * k, 0.2 + (reduce ? 0 : Math.abs(Math.sin(now / 200 + i)) * 0.5 * k), Math.sin(a) * r * k + 0.5); });
  for (const side of ['L', 'R']) { const b = h.lm[side]; if (b.blockAt) { const s = (now - b.blockAt) / 1000; b.bars.forEach((m) => (m.position.y = 1.2 + Math.max(0, 1 - s * 3) * 3)); } if (b.glow.visible) b.glow.scale.setScalar(1 + (reduce ? 0 : Math.sin(now / 250) * 0.06)); }
  h.world.update?.(Short.R, dt);
}

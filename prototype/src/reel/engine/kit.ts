// The reel kit (owner, 2026-12-20): flat-shaded props and characters the worlds and beats are built from.
// Ported from the prototype in research/shorts-voice/. Everything is added to one parent group, so
// disposing the group frees the whole set.
import * as THREE from 'three';

export type V3 = [number, number, number];
export type Pose = 'idle' | 'happy' | 'sad' | 'think' | 'shock' | 'shrug' | 'cheer';

/** A label drawn on a canvas, on a plane. `set` redraws it. */
export type TextMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> & { set: (s: string, fg?: string, bg?: string | null) => void };

export interface Hero {
  g: THREE.Group;
  mood: 'idle' | 'happy' | 'sad' | 'think' | 'shock';
  talk: number;
  target: [number, number] | null;
  face: number;
  update: (dt: number, now: number) => void;
}

export interface Cutout {
  m: THREE.Mesh;
  pose: Pose;
  set: (p: Pose, now?: number) => void;
  update: (now: number) => void;
}

const FONT = '"Familjen Grotesk", system-ui, Arial, sans-serif';

export function makeKit(W: THREE.Object3D, reduce: boolean) {
  const toon = (c: number | string) => new THREE.MeshToonMaterial({ color: c });
  const add = <T extends THREE.Object3D>(m: T, p?: V3): T => {
    if (p) m.position.set(...p);
    m.castShadow = m.receiveShadow = true;
    W.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, c: number | string, p?: V3) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c)), p);
  const ball = (r: number, c: number | string, p?: V3) => add(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), toon(c)), p);
  const cyl = (r: number, h: number, c: number | string, p?: V3) => add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), toon(c)), p);

  function text(str: string, o: { w?: number; h?: number; bg?: string | null; fg?: string; size?: number; p?: V3; face?: boolean; parent?: THREE.Object3D } = {}): TextMesh {
    const w = o.w ?? 2, h = o.h ?? 0.6, px = 256;
    const cv = document.createElement('canvas');
    cv.width = Math.round(px * w);
    cv.height = Math.round(px * h);
    const ctx = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })) as unknown as TextMesh;
    mesh.set = (s, fg = o.fg ?? '#14161a', bg = o.bg === undefined ? '#fffdf7' : o.bg) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (bg) {
        ctx.fillStyle = bg;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(4, 4, cv.width - 8, cv.height - 8, 26);
        else ctx.rect(4, 4, cv.width - 8, cv.height - 8);
        ctx.fill();
      }
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = String(s).split('\n');
      let size = o.size ?? Math.round(cv.height / (lines.length * 1.35));
      ctx.font = `700 ${size}px ${FONT}`;
      while (lines.some((l) => ctx.measureText(l).width > cv.width * 0.9) && size > 10) {
        size -= 2;
        ctx.font = `700 ${size}px ${FONT}`;
      }
      lines.forEach((l, i) => ctx.fillText(l, cv.width / 2, cv.height / 2 + (i - (lines.length - 1) / 2) * size * 1.15));
      tex.needsUpdate = true;
    };
    mesh.set(str);
    if (o.p) mesh.position.set(...o.p);
    if (o.face) mesh.userData.face = true;
    (o.parent ?? W).add(mesh);
    return mesh;
  }

  function building(o: { x?: number; z?: number; w?: number; h?: number; d?: number; body?: number; roof?: number | string; door?: number; sign?: string; signBg?: string; signFg?: string }) {
    const { x = 0, z = 0, w = 4.2, h = 3, d = 3, body = 0xf3efe3, roof = 0x7c7f88, door = 0x3a3f49 } = o;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    W.add(g);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(body));
    b.position.y = h / 2;
    b.castShadow = b.receiveShadow = true;
    g.add(b);
    const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.35, d + 0.4), toon(roof));
    r.position.y = h + 0.15;
    r.castShadow = true;
    g.add(r);
    const dr = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.4, w * 0.35), 2, 0.12), toon(door));
    dr.position.set(0, 1, d / 2 + 0.02);
    g.add(dr);
    let sign: TextMesh | null = null;
    if (o.sign) {
      sign = text(o.sign, { w: Math.min(w * 0.8, 3.2), h: 0.62, bg: o.signBg ?? '#fffdf7', fg: o.signFg ?? '#14161a', parent: g });
      sign.position.set(0, h - 0.45, d / 2 + 0.03);
    }
    return { g, body: b, roof: r, door: dr, sign };
  }

  function robot(p: V3, accent = 0xe2622b): Hero {
    const g = new THREE.Group();
    g.position.set(...p);
    W.add(g);
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3, parent: THREE.Object3D = g) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    part(new THREE.BoxGeometry(0.7, 0.6, 0.6), toon(0xe9e4d6), [0, 0.45, 0]);
    const head = new THREE.Group();
    head.position.y = 0.98;
    g.add(head);
    part(new THREE.BoxGeometry(0.6, 0.45, 0.5), toon(0xe9e4d6), [0, 0, 0], head);
    part(new THREE.BoxGeometry(0.46, 0.2, 0.05), toon(0x182028), [0, 0.02, 0.26], head);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffc440 });
    const eyes = [-0.11, 0.11].map((x) => part(new THREE.BoxGeometry(0.08, 0.07, 0.02), eyeMat, [x, 0.02, 0.29], head));
    part(new THREE.BoxGeometry(0.04, 0.22, 0.04), toon(0x3c4048), [0, 0.32, 0], head);
    const ant = part(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: accent }), [0, 0.45, 0], head);
    [-0.38, 0.38].forEach((x) => part(new THREE.BoxGeometry(0.16, 0.24, 0.24), toon(0x2a2b30), [x, 0.13, 0]));
    const r: Hero & { stopT: number; moving: boolean; nextBlink: number } = {
      g, mood: 'idle', talk: 0, target: null, face: 0, stopT: -9, moving: false, nextBlink: 0,
      update: (dt, now) => {
        const blink = motion(r, dt, now, reduce);
        head.rotation.x += ((r.mood === 'sad' ? 0.45 : r.mood === 'think' ? -0.15 : 0) - head.rotation.x) * Math.min(1, dt * 5);
        head.rotation.z = r.mood === 'think' && !reduce ? Math.sin(now / 500) * 0.12 : 0;
        const eh = blink ? 0.15 : r.mood === 'sad' ? 0.45 : r.mood === 'happy' ? 1.3 : r.mood === 'shock' ? 1.7 : 1;
        eyes.forEach((e) => (e.scale.y = eh * (1 + r.talk * 0.9)));
        eyeMat.color.set(r.mood === 'sad' ? 0x7fa8ff : r.mood === 'happy' ? 0xffe066 : 0xffc440);
        ant.scale.setScalar(1 + r.talk * 0.8);
      },
    };
    return r;
  }

  function bars(defs: { label: string; value: string; color: number | string; frac: number }[], p: V3, maxH = 3) {
    const g = new THREE.Group();
    g.position.set(...p);
    W.add(g);
    const items = defs.map((d, i) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1, 0.9), toon(d.color));
      b.castShadow = true;
      b.position.x = (i - (defs.length - 1) / 2) * 1.3;
      b.scale.y = 0.001;
      g.add(b);
      const v = text(d.value, { w: 1.3, h: 0.5, bg: null, fg: '#14161a', parent: g });
      v.visible = false;
      const l = text(d.label, { w: 1.3, h: 0.36, bg: '#fffdf7', parent: g });
      // the label rides above the value, clear of the captions at the bottom of the frame (2026-12-21 preview)
      l.visible = false;
      return { b, v, l, h: Math.max(0.05, d.frac) * maxH, shown: 0 };
    });
    const show: boolean[] = [];
    return {
      g, items, show,
      update(dt: number) {
        items.forEach((it, i) => {
          it.shown += ((show[i] ? 1 : 0) - it.shown) * Math.min(1, dt * 3);
          it.b.scale.y = Math.max(0.001, it.shown * it.h);
          it.b.position.y = it.b.scale.y / 2;
          it.v.visible = it.shown > 0.2;
          it.v.position.set(it.b.position.x, it.b.scale.y + 0.35, 0);
          it.l.visible = it.v.visible;
          it.l.position.set(it.b.position.x, it.b.scale.y + 0.82, 0);
        });
      },
    };
  }

  function calendar(month: string, day: string, p: V3) {
    const g = new THREE.Group();
    g.position.set(...p);
    W.add(g);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.08), toon(0xfffdf7));
    back.castShadow = true;
    g.add(back);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.36, 0.1), toon(0xc23b2a));
    head.position.y = 0.5;
    g.add(head);
    const m = text(month, { w: 1.1, h: 0.3, bg: null, fg: '#ffffff', parent: g });
    m.position.set(0, 0.5, 0.06);
    const d = text(day, { w: 1.1, h: 0.8, bg: null, parent: g });
    d.position.set(0, -0.12, 0.05);
    g.scale.setScalar(0.001);
    const o = { g, on: false, update: (dt: number) => g.scale.setScalar(g.scale.x + ((o.on ? 1 : 0.001) - g.scale.x) * Math.min(1, dt * 6)) };
    return o;
  }

  const ground = (color = 0x9fd07a) => box(60, 0.2, 60, color, [0, -0.1, 0]);
  const tree = (x: number, z: number) => {
    box(0.3, 1, 0.3, 0x7a5a3a, [x, 0.5, z]);
    add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), toon(0x5aa85a)), [x, 1.6, z]);
  };

  return { W, reduce, toon, add, box, ball, cyl, text, building, robot, bars, calendar, ground, tree };
}
export type Kit = ReturnType<typeof makeKit>;

/** Shared walking, squash on stopping, hop when happy, blink timing. Returns true mid-blink. */
export function motion(r: Hero & { stopT: number; moving: boolean; nextBlink: number }, dt: number, now: number, reduce: boolean): boolean {
  const g = r.g;
  if (r.target) {
    const dx = r.target[0] - g.position.x, dz = r.target[1] - g.position.z;
    if (Math.hypot(dx, dz) > 0.06) {
      g.rotation.y += (Math.atan2(dx, dz) - g.rotation.y) * Math.min(1, dt * 8);
      g.position.x += dx * Math.min(1, dt * 2.2);
      g.position.z += dz * Math.min(1, dt * 2.2);
      r.moving = true;
    } else {
      if (r.moving) r.stopT = now;
      r.moving = false;
      g.rotation.y += (r.face - g.rotation.y) * Math.min(1, dt * 4);
    }
  }
  const st = (now - r.stopT) / 1000;
  const sq = st < 0.45 && !reduce ? Math.sin(st * 14) * 0.12 * (1 - st / 0.45) : 0;
  g.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
  g.position.y = (r.mood === 'happy' && !reduce ? Math.abs(Math.sin(now / 170)) * 0.28 : 0) + (r.moving && !reduce ? Math.abs(Math.sin(now / 120)) * 0.05 : 0);
  if (now > r.nextBlink) r.nextBlink = now + 2200 + Math.random() * 2600;
  return now > r.nextBlink - 120;
}

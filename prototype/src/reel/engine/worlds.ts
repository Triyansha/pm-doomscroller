// Worlds (owner, 2026-12-20): set dressing and light, matched to the story's topic by the server
// (server/reel-template.ts). Every world has the same layout: the left and right landmarks (the story's
// two sides) at x = ∓LM_X, a centre spot for the props, and the characters' corner front left.
// Brand colours, when the reel has them, paint each landmark's roof and sign.
import * as THREE from 'three';
import type { World } from '../../../../shared/reel';
import type { Kit, TextMesh } from './kit';

export const LM_X = 3.4;
export const LM_Z = -5.6;

export type MoodName = keyof typeof MOODS;
export const MOODS = {
  day: { sky: 0xbfe0ea, hs: 0xffffff, hg: 0x9a8f7a, sun: 0xfff4e0, si: 0.85, hi: 0.85 },
  cool: { sky: 0x93a8bd, hs: 0xd0dcec, hg: 0x55606c, sun: 0xc8dcff, si: 0.55, hi: 0.8 },
  warm: { sky: 0xf6d6a0, hs: 0xfff0d2, hg: 0xa08060, sun: 0xffd49a, si: 1.0, hi: 0.85 },
  golden: { sky: 0xffc282, hs: 0xffe2b8, hg: 0x9a6a48, sun: 0xffa850, si: 1.05, hi: 0.8 },
  space: { sky: 0x05060c, hs: 0xcfd6ff, hg: 0x303038, sun: 0xffffff, si: 1.0, hi: 0.6 },
  spaceWarm: { sky: 0x120a10, hs: 0xffd8b0, hg: 0x302020, sun: 0xffc080, si: 1.0, hi: 0.6 },
  snow: { sky: 0xd6e6f4, hs: 0xffffff, hg: 0x9fb2c8, sun: 0xfff6ea, si: 0.8, hi: 0.9 },
  snowCool: { sky: 0xa8bdd2, hs: 0xe0ecff, hg: 0x7088a0, sun: 0xd0e0ff, si: 0.6, hi: 0.85 },
  neon: { sky: 0x140c2a, hs: 0x8a6cff, hg: 0x1a1030, sun: 0xff6fd8, si: 0.45, hi: 0.75 },
  neonCool: { sky: 0x0a1426, hs: 0x5ad0ff, hg: 0x0a1020, sun: 0x5ad0ff, si: 0.4, hi: 0.7 },
  dusk: { sky: 0xf0a878, hs: 0xffe0c0, hg: 0x8a5a40, sun: 0xffb070, si: 0.9, hi: 0.8 },
  paper: { sky: 0xf4efe4, hs: 0xffffff, hg: 0xb8a888, sun: 0xfff2da, si: 0.75, hi: 0.95 },
  sea: { sky: 0xa9d4e8, hs: 0xffffff, hg: 0x5a7a8a, sun: 0xfff0dc, si: 0.85, hi: 0.85 },
  floodlight: { sky: 0x101a30, hs: 0xd8e4ff, hg: 0x1a3020, sun: 0xffffff, si: 0.95, hi: 0.7 },
};

export interface Landmark {
  g: THREE.Group;
  door: THREE.Mesh;
  sign: TextMesh | null;
}
export interface Brand { left?: string; right?: string }
export interface WorldDef {
  label: string;
  base: MoodName;
  left: MoodName;
  right: MoodName;
  end: MoodName;
  build: (K: Kit, sides: { left: string; right: string }, brand: Brand) => { L: Landmark; R: Landmark; update?: (dt: number, now: number) => void };
}

const readable = (hex: string) => {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#14161a' : '#ffffff';
};
/** A building landmark: brand colour (if any) on the roof and sign; else the world's own colours. */
function lm(K: Kit, side: 'left' | 'right', name: string, brand: string | undefined, o: Parameters<Kit['building']>[0]): Landmark {
  const x = side === 'left' ? -LM_X : LM_X;
  return K.building({ x, z: LM_Z, ...o, ...(brand ? { roof: brand, signBg: brand, signFg: readable(brand) } : {}), sign: name });
}
const basic = (m: THREE.Mesh, c: number) => (m.material = new THREE.MeshBasicMaterial({ color: c }));

export const WORLD_DEFS: Record<World, WorldDef> = {
  toytown: {
    label: 'Toy town', base: 'day', left: 'cool', right: 'warm', end: 'golden',
    build(K, sides, brand) {
      K.ground(0x9fd07a);
      K.box(3, 0.05, 18, 0xd9d2c0, [0, 0.02, -1]);
      K.box(14, 0.05, 3, 0xd9d2c0, [0, 0.03, -2.6]);
      ([[-7, -2], [7.5, 1], [-6.5, 6], [6.5, -8], [-7.5, -8], [7, 6]] as const).forEach(([x, z]) => K.tree(x, z));
      return {
        L: lm(K, 'left', sides.left, brand.left, { body: 0xd4d0c8, roof: 0x7c7f88, signBg: '#23262d', signFg: '#ffffff' }),
        R: lm(K, 'right', sides.right, brand.right, { body: 0xf3efe3, roof: 0x2f5fd0, signBg: '#2f5fd0', signFg: '#ffd23f' }),
      };
    },
  },
  neon: {
    label: 'Neon city', base: 'neon', left: 'neonCool', right: 'neon', end: 'dusk',
    build(K, sides, brand) {
      K.ground(0x1c1a2a);
      K.box(3.2, 0.05, 22, 0x2a2838, [0, 0.03, -1]);
      for (let z = 9; z > -12; z -= 2.2) basic(K.box(0.12, 0.06, 1.1, 0xff4fd8, [0, 0.06, z]), 0xff4fd8);
      const tower = (x: number, z: number, h: number, c: number) => {
        K.box(2.2, h, 2.2, 0x24203a, [x, h / 2, z]);
        for (let y = 1; y < h; y += 1.1) basic(K.box(2.25, 0.08, 2.25, c, [x, y, z]), c);
      };
      ([[-8, -10, 9, 0x5ad0ff], [-11, -4, 6, 0xff4fd8], [9, -11, 10, 0xff4fd8], [11.5, -3, 7, 0x5ad0ff], [-6, -16, 12, 0xffd23f], [6, -17, 11, 0x5ad0ff]] as const).forEach(([x, z, h, c]) => tower(x, z, h, c));
      for (const [x, z] of [[-2, 6], [2, 6], [-2, 1], [2, 1]] as const) {
        K.cyl(0.06, 2.6, 0x3b3e46, [x, 1.3, z]);
        basic(K.ball(0.18, 0xffffff, [x, 2.7, z]), 0xffe9a8);
      }
      return {
        L: lm(K, 'left', sides.left, brand.left, { h: 4.2, body: 0x2b3150, roof: 0x5ad0ff, door: 0x0b0614, signBg: '#0b0614', signFg: '#5ad0ff' }),
        R: lm(K, 'right', sides.right, brand.right, { h: 4.2, body: 0x3a2346, roof: 0xff4fd8, door: 0x0b0614, signBg: '#0b0614', signFg: '#ff7ae0' }),
      };
    },
  },
  desert: {
    label: 'Desert town', base: 'warm', left: 'dusk', right: 'warm', end: 'golden',
    build(K, sides, brand) {
      K.ground(0xe2c28a);
      K.box(3, 0.05, 18, 0xcfa66a, [0, 0.02, -1]);
      const mesa = (x: number, z: number, w: number, h: number) => {
        K.box(w, h, w * 0.7, 0xc8743a, [x, h / 2, z]);
        K.box(w * 1.05, 0.3, w * 0.75, 0xa85a2a, [x, h, z]);
      };
      ([[-12, -14, 6, 4], [11, -16, 7, 5], [-15, -4, 4, 3], [15, -6, 5, 3.5]] as const).forEach(([x, z, w, h]) => mesa(x, z, w, h));
      for (const [x, z] of [[-6.5, 5], [6.5, 3], [-7.5, -1], [7.2, -8], [5.5, 7]] as const) {
        K.cyl(0.22, 1.8, 0x4f8a3c, [x, 0.9, z]);
        K.cyl(0.14, 0.7, 0x4f8a3c, [x + 0.35, 1.1, z]);
        K.cyl(0.14, 0.6, 0x4f8a3c, [x - 0.33, 1.3, z]);
      }
      return {
        L: lm(K, 'left', sides.left, brand.left, { body: 0xd9a86c, roof: 0x8a5a30, signBg: '#8a5a30', signFg: '#fff3d6' }),
        R: lm(K, 'right', sides.right, brand.right, { body: 0xe8c08a, roof: 0x2f8a7a, signBg: '#2f8a7a', signFg: '#fff3d6' }),
      };
    },
  },
  moon: {
    label: 'Moon base', base: 'space', left: 'space', right: 'spaceWarm', end: 'spaceWarm',
    build(K, sides, brand) {
      K.ground(0x8d8d96);
      for (const [x, z, r] of [[-6, 4, 1.2], [5, 6, 0.9], [-8, -6, 1.6], [7, -3, 1.1], [2, 9, 0.7]] as const) K.cyl(r, 0.08, 0x6d6d76, [x, 0.02, z]);
      const pts: number[] = [];
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 600; i++) {
        const a = rnd() * Math.PI * 2, e = rnd() * 1.2 + 0.05, r = 60;
        pts.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      K.W.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false })));
      const earth = new THREE.Mesh(new THREE.SphereGeometry(3, 32, 20), new THREE.MeshBasicMaterial({ color: 0x3a7bd5, fog: false }));
      earth.position.set(-14, 16, -40);
      K.W.add(earth);
      const dome = (side: 'left' | 'right', name: string, col: number, b?: string): Landmark => {
        const g = new THREE.Group();
        g.position.set(side === 'left' ? -LM_X : LM_X, 0, LM_Z);
        K.W.add(g);
        const d = new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), K.toon(0xeeeeee));
        d.castShadow = d.receiveShadow = true;
        g.add(d);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.12, 8, 40), K.toon(b ?? col));
        ring.rotation.x = Math.PI / 2;
        g.add(ring);
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 0.6), K.toon(0x3a3f49));
        door.position.set(0, 0.8, 2.05);
        g.add(door);
        const sign = K.text(name, { w: 2.6, h: 0.55, bg: b ?? '#111111', fg: b ? readable(b) : '#ffffff', parent: g });
        sign.position.set(0, 2.9, 0.6);
        return { g, door, sign };
      };
      return {
        L: dome('left', sides.left, 0x5ad0ff, brand.left),
        R: dome('right', sides.right, 0xffa04a, brand.right),
        update: (dt) => void (earth.rotation.y += dt * 0.1),
      };
    },
  },
  snow: {
    label: 'Snow village', base: 'snow', left: 'snowCool', right: 'warm', end: 'golden',
    build(K, sides, brand) {
      K.ground(0xf4f8fc);
      K.box(3, 0.05, 18, 0xdfe7ef, [0, 0.02, -1]);
      const pine = (x: number, z: number, s = 1) => {
        K.cyl(0.18 * s, 0.6 * s, 0x6b4a33, [x, 0.3 * s, z]);
        for (const [r, h, y] of [[1.1, 1.2, 0.9], [0.85, 1.1, 1.6], [0.55, 0.9, 2.2]] as const) K.add(new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 8), K.toon(0x2f6b4a)), [x, y * s, z]);
        K.add(new THREE.Mesh(new THREE.ConeGeometry(0.32 * s, 0.4 * s, 8), K.toon(0xffffff)), [x, 2.55 * s, z]);
      };
      ([[-7, -2, 1.2], [7.5, 1], [-6.5, 6], [6.5, -8, 1.4], [-7.5, -8, 1.3], [7, 6], [-9.5, 2, 1.5], [10, -4, 1.3]] as const).forEach((a) => pine(a[0], a[1], a[2] ?? 1));
      const flakes: number[] = [];
      for (let i = 0; i < 260; i++) flakes.push(((i * 7919) % 300) / 10 - 15, ((i * 104729) % 120) / 10, ((i * 1299709) % 300) / 10 - 15);
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(flakes, 3));
      const pts = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12 }));
      K.W.add(pts);
      return {
        L: lm(K, 'left', sides.left, brand.left, { body: 0x8a5a3a, roof: 0xffffff, signBg: '#ffffff', signFg: '#2a3a4a' }),
        R: lm(K, 'right', sides.right, brand.right, { body: 0xb04a3a, roof: 0xffffff, signBg: '#ffffff', signFg: '#b04a3a' }),
        update: (dt) => {
          if (K.reduce) return;
          const a = fg.attributes.position as THREE.BufferAttribute;
          for (let i = 1; i < a.array.length; i += 3) {
            (a.array as Float32Array)[i]! -= dt * 1.2;
            if ((a.array as Float32Array)[i]! < 0) (a.array as Float32Array)[i] = 12;
          }
          a.needsUpdate = true;
        },
      };
    },
  },
  paper: {
    label: 'Paper desk', base: 'paper', left: 'paper', right: 'warm', end: 'golden',
    build(K, sides, brand) {
      K.ground(0xc89a64);
      for (const [x, z, r] of [[-1, 2, 0.1], [3, 5, -0.3], [-5, -1, 0.4], [5.5, -2, -0.15], [0, -6, 0.05], [-6, 6, 0.3]] as const) K.box(4.2, 0.03, 5.6, 0xfbfaf5, [x, 0.02, z]).rotation.y = r;
      for (let i = 0; i < 9; i++) K.box(3.6, 0.035, 0.03, 0x9db8e0, [-1, 0.03, 0.2 + i * 0.5]).rotation.y = 0.1;
      const pencil = (x: number, z: number, r: number) => {
        const g = new THREE.Group();
        g.position.set(x, 0.18, z);
        g.rotation.y = r;
        K.W.add(g);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 5, 6), K.toon(0xffc83a));
        b.rotation.z = Math.PI / 2;
        b.castShadow = true;
        g.add(b);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 6), K.toon(0xe8c79a));
        tip.rotation.z = -Math.PI / 2;
        tip.position.x = 2.8;
        g.add(tip);
      };
      pencil(-7, -3, 0.6);
      pencil(7, 4, -0.4);
      const paperHouse = (side: 'left' | 'right', name: string, col: number, b?: string) => {
        const l = lm(K, side, name, b, { body: 0xfbfaf5, roof: col, signBg: '#fbfaf5', signFg: '#14161a' }) as Landmark & { body?: THREE.Mesh };
        for (const m of [...l.g.children]) {
          if (m instanceof THREE.Mesh && m !== l.sign) {
            const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x14161a }));
            e.position.copy(m.position);
            l.g.add(e);
          }
        }
        return l;
      };
      return { L: paperHouse('left', sides.left, 0x9db8e0, brand.left), R: paperHouse('right', sides.right, 0xe88a9a, brand.right) };
    },
  },
  harbor: {
    label: 'Harbour', base: 'sea', left: 'cool', right: 'warm', end: 'golden',
    build(K, sides, brand) {
      K.ground(0x8f9aa3); // the quay
      const water = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.MeshToonMaterial({ color: 0x3f86b8 }));
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, 0.02, -26);
      K.W.add(water);
      K.box(30, 0.25, 0.4, 0x6b6f76, [0, 0.12, -9.5]); // quay edge
      const colors = [0xc23b2a, 0x2f5fd0, 0x1f8a7a, 0xe2a12b, 0x6b4bb5];
      let k = 0;
      const stack = (x: number, z: number, n: number) => {
        for (let i = 0; i < n; i++) K.box(2.4, 0.9, 1.0, colors[k++ % colors.length]!, [x, 0.45 + i * 0.92, z]);
      };
      stack(-8.5, -1, 3); stack(-8.5, 0.2, 2); stack(8.5, -1.5, 3); stack(8.6, 1, 1); stack(-9, 5, 2); stack(9, 5.5, 2);
      const crane = (x: number) => {
        K.box(0.3, 6, 0.3, 0xe2622b, [x - 0.8, 3, -8.6]);
        K.box(0.3, 6, 0.3, 0xe2622b, [x + 0.8, 3, -8.6]);
        K.box(0.35, 0.35, 7, 0xe2622b, [x, 6.1, -10.5]);
        K.cyl(0.03, 2.4, 0x3b3e46, [x, 4.8, -12.6]);
        K.box(1.4, 0.6, 0.9, colors[x > 0 ? 1 : 0]!, [x, 3.4, -12.6]);
      };
      crane(-1.4);
      crane(5.6);
      const ship = K.box(10, 1.2, 3, 0x23262d, [-6, 0.6, -15]);
      ship.castShadow = false;
      K.box(2, 1.6, 2.2, 0xfffdf7, [-9.5, 2, -15]);
      return {
        L: lm(K, 'left', sides.left, brand.left, { w: 4.4, h: 3.2, body: 0xb7bcc2, roof: 0x5d6670, signBg: '#23262d', signFg: '#ffffff' }),
        R: lm(K, 'right', sides.right, brand.right, { w: 4.4, h: 3.2, body: 0xd8d2c4, roof: 0x2f5fd0, signBg: '#2f5fd0', signFg: '#ffffff' }),
        update: (_dt, now) => void (water.position.y = 0.02 + (K.reduce ? 0 : Math.sin(now / 900) * 0.03)),
      };
    },
  },
  stadium: {
    label: 'Stadium', base: 'floodlight', left: 'floodlight', right: 'floodlight', end: 'golden',
    build(K, sides, brand) {
      K.ground(0x3f8f4a);
      for (let x = -12; x <= 12; x += 2) K.box(1, 0.02, 30, x % 4 === 0 ? 0x4a9a55 : 0x3f8f4a, [x, 0.01, 0]);
      K.box(0.12, 0.03, 26, 0xf6f3ea, [0, 0.03, -1]); // half-way line
      const circle = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.06, 6, 48), new THREE.MeshBasicMaterial({ color: 0xf6f3ea }));
      circle.rotation.x = Math.PI / 2;
      circle.position.set(0, 0.03, 0.6);
      K.W.add(circle);
      // stands on three sides, crowd as dots
      const stand = (x: number, z: number, w: number, ry: number) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.rotation.y = ry;
        K.W.add(g);
        for (let i = 0; i < 4; i++) {
          const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, 1.1), K.toon(0x5d6670));
          s.position.set(0, 0.3 + i * 0.6, -i * 1.1);
          s.receiveShadow = true;
          g.add(s);
          for (let j = 0; j < w / 0.7; j++) {
            const c = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), K.toon([0xc23b2a, 0x2f5fd0, 0xffd23f, 0xf6f3ea][(i + j) % 4]!));
            c.position.set(-w / 2 + 0.35 + j * 0.7, 0.75 + i * 0.6, -i * 1.1);
            g.add(c);
          }
        }
      };
      stand(0, -10, 22, 0);
      stand(-12.5, 0, 18, Math.PI / 2);
      stand(12.5, 0, 18, -Math.PI / 2);
      const board = K.text('HOME 0 – 0 AWAY', { w: 5, h: 1.1, bg: '#0f1115', fg: '#ffd23f', p: [0, 7.4, -13] });
      K.box(5.4, 1.5, 0.3, 0x14161a, [0, 7.4, -13.2]);
      for (const [x, z] of [[-11, -11], [11, -11]] as const) {
        K.cyl(0.12, 9, 0x3b3e46, [x, 4.5, z]);
        basic(K.box(1.6, 0.8, 0.3, 0xffffff, [x, 9, z]), 0xfffbe8);
      }
      // the two sides' gates: an arch in each team's colour
      const gate = (side: 'left' | 'right', name: string, col: number, b?: string): Landmark => {
        const g = new THREE.Group();
        g.position.set(side === 'left' ? -LM_X : LM_X, 0, LM_Z);
        K.W.add(g);
        const c = b ?? `#${col.toString(16).padStart(6, '0')}`;
        for (const x of [-1.5, 1.5]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.4, 0.6), K.toon(c));
          p.position.set(x, 1.7, 0);
          p.castShadow = true;
          g.add(p);
        }
        const top = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.8, 0.7), K.toon(c));
        top.position.y = 3.6;
        top.castShadow = true;
        g.add(top);
        const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 0.12), K.toon(0x23262d));
        door.position.set(0, 1.3, 0);
        g.add(door);
        const sign = K.text(name, { w: 3.4, h: 0.6, bg: c, fg: readable(c), parent: g });
        sign.position.set(0, 3.6, 0.37);
        return { g, door, sign };
      };
      void board;
      return { L: gate('left', sides.left, 0x1d428a, brand.left), R: gate('right', sides.right, 0xc23b2a, brand.right) };
    },
  },
};

// ReelEngine (owner, 2026-12-20): plays one story's reel on a canvas. The reel's world and cast build the
// set; each sentence's beat (shared/reel.ts) sets the stage and one fixed camera. The camera never moves:
// a hard cut per sentence, and the view tells its host to dip to black when the place changes.
// Loaded lazily by ReelView, so Read mode never downloads three.js.
import * as THREE from 'three';
import type { Beat, Reel } from '../../../../shared/reel';
import { makeKit, type Cutout, type Hero, type Kit, type Pose, type TextMesh, type V3 } from './kit';
import { CAST_INFO, cutout } from './casts';
import { LM_X, LM_Z, MOODS, WORLD_DEFS, type Landmark, type MoodName } from './worlds';

const HOME: [number, number] = [-4.4, 2.6];
const SIDEKICK: [number, number] = [-5.7, 2.2];
type ShotName = 'wide' | 'hero' | 'center' | 'left' | 'right';
const SHOTS: Record<ShotName, [V3, V3]> = {
  wide: [[0.5, 6.2, 14], [0, 1.2, -2]],
  hero: [[-3.4, 1.8, 8.3], [-5.0, 1.0, 2.4]],
  center: [[0, 3.2, 11.2], [0, 1.9, 0.6]],
  left: [[-7.6, 4.8, 7.4], [-LM_X, 1.6, -4.6]],
  right: [[7.6, 4.8, 7.4], [LM_X, 1.6, -4.6]],
};
/** Light intensity scale: tuned by eye in Chrome so r170 matches the prototype's flat toon look (pi overexposes). */
export const LIGHT = { scale: 1.6 };
const BEAT_SHOT: Record<Beat['beat'], ShotName> = { hero: 'hero', wide: 'wide', swarm: 'wide', end: 'wide', left: 'left', right: 'right', big: 'center', bars: 'center', list: 'center', date: 'center', meter: 'center', chart: 'center', twin: 'center' };
export const shotOf = (b: Beat): ShotName => BEAT_SHOT[b.beat];

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

type Side = Landmark & { bars: THREE.Mesh[]; glow: THREE.Mesh; blockAt: number };
type Prop =
  | { beat: 'big'; v: TextMesh }
  | { beat: 'bars'; b: ReturnType<Kit['bars']> }
  | { beat: 'list'; items: TextMesh[] }
  | { beat: 'date'; c: ReturnType<Kit['calendar']> }
  | { beat: 'meter'; m: TextMesh; to: number; prefix: string }
  | { beat: 'chart'; cv: HTMLCanvasElement; tex: THREE.CanvasTexture; shape: string; label: string }
  | { beat: 'twin'; t: TextMesh[] };

export interface ReelEngineOpts {
  reduce?: boolean;
  /** called on every cut; `place` is true when the camera changes place (the host dips to black) */
  onCut?: (line: number, place: boolean) => void;
}

export class ReelEngine {
  readonly reel: Reel;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 120);
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private world = new THREE.Group();
  private center = new THREE.Group();
  private K: Kit;
  private hero: Hero;
  private side: Cutout;
  private minis: THREE.Mesh[];
  private L: Side;
  private R: Side;
  private updateWorld?: (dt: number, now: number) => void;
  private faces: THREE.Object3D[] = [];
  private prop: Prop | null = null;
  private line = -1;
  private lineAt = 0;
  private mood: MoodName;
  private reduce: boolean;
  private opts: ReelEngineOpts;
  private c = new THREE.Color();

  constructor(canvas: HTMLCanvasElement, reel: Reel, opts: ReelEngineOpts = {}) {
    this.reel = reel;
    this.opts = opts;
    this.reduce = !!opts.reduce;
    // three r170 is physically based and colour-managed; the prototype's flat toon look was made on the
    // legacy pipeline, so colours stay raw (no colour management) and lights use LIGHT.scale
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    const wd = WORLD_DEFS[reel.world];
    this.mood = wd.base;
    const m = MOODS[this.mood];
    this.scene.background = new THREE.Color(m.sky);
    this.scene.fog = new THREE.Fog(m.sky, 20, 46);
    this.hemi = new THREE.HemisphereLight(m.hs, m.hg, m.hi * LIGHT.scale);
    this.sun = new THREE.DirectionalLight(m.sun, m.si * LIGHT.scale);
    this.sun.position.set(6, 12, 7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
    this.scene.add(this.hemi, this.sun, this.world);
    this.K = makeKit(this.world, this.reduce);
    const built = wd.build(this.K, reel.sides, reel.brand ?? {});
    this.updateWorld = built.update;
    const sideOf = (l: Landmark, x: number, brand?: string): Side => {
      const bars = [0.5, -0.5].map((r) => {
        const b = this.K.box(2, 0.24, 0.22, 0xc23b2a, [x, 6, LM_Z + 1.9]);
        b.rotation.z = r;
        b.visible = false;
        return b;
      });
      const glow = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: brand ?? 0xffd23f }));
      glow.position.set(x, 0.06, LM_Z + 2.4);
      glow.rotation.x = -Math.PI / 2;
      glow.visible = false;
      this.world.add(glow);
      return { ...l, bars, glow, blockAt: 0 };
    };
    this.L = sideOf(built.L, -LM_X, reel.brand?.left);
    this.R = sideOf(built.R, LM_X, reel.brand?.right);
    const cast = CAST_INFO[reel.cast];
    this.hero = cast.make(this.K, [HOME[0], 0, HOME[1]]);
    this.side = cutout(this.K, cast.side, SIDEKICK);
    this.minis = Array.from({ length: 36 }, () => {
      const b = this.K.ball(0.2, cast.mini, [0, -5, 0]);
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0xffc440 }));
      e.position.set(0, 0.04, 0.19);
      b.add(e);
      return b;
    });
    this.center.position.set(0, 0, 0.6);
    this.world.add(this.center);
    this.world.traverse((o) => o.userData.face && this.faces.push(o));
    this.cut(0, true);
  }

  /** Puts the stage where it is at time t (after a seek): earlier beats replayed, this one entered. */
  play(t: number) {
    const i = this.lineAt_(t);
    this.reset();
    for (let j = 0; j < i; j++) this.enter(j, false);
    this.cut(i, false);
  }

  /** Jumps to sentence i (a cut). */
  setLine(i: number) {
    if (i === this.line) return;
    if (i === this.line + 1) this.cut(i, false);
    else {
      this.reset();
      for (let j = 0; j < i; j++) this.enter(j, false);
      this.cut(i, false);
    }
  }

  /** One frame: t = audio time in seconds, voice = 0..1 loudness of the narration right now. */
  frame(dt: number, now: number, t: number, voice: number) {
    const i = this.lineAt_(t);
    if (i !== this.line) this.setLine(i);
    const a = this.reel.audio?.lines[this.line];
    const u = a ? clamp01((t - a.start) / Math.max(0.4, a.end - a.start)) : 0;
    const bt = (now - this.lineAt) / 1000;
    this.tick(this.reel.lines[this.line]!.show, u, bt, dt, now);
    this.hero.talk = Math.max(this.hero.talk * 0.8, voice);
    this.hero.update(dt, now);
    this.side.update(now);
    this.updateWorld?.(dt, now);
    for (const f of this.faces) f.lookAt(this.camera.position.x, f.position.y, this.camera.position.z);
    this.applyMood(dt);
    this.resize();
    this.renderer.render(this.scene, this.camera);
  }

  /** Frees every geometry, material, texture and the WebGL context. */
  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mats = m.material ? ([] as THREE.Material[]).concat(m.material as THREE.Material) : [];
      for (const x of mats) {
        (x as THREE.MeshBasicMaterial).map?.dispose();
        x.dispose();
      }
    });
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private lineAt_(t: number): number {
    const ls = this.reel.audio?.lines;
    if (!ls?.length) return Math.max(0, this.line);
    let i = 0;
    while (i + 1 < ls.length && ls[i + 1]!.start <= t) i++;
    return Math.min(i, this.reel.lines.length - 1);
  }

  private reset() {
    this.clearCenter();
    for (const s of [this.L, this.R]) {
      s.bars.forEach((b) => (b.visible = false));
      s.blockAt = 0;
      s.glow.visible = false;
    }
    this.hero.g.position.set(HOME[0], 0, HOME[1]);
    this.line = -1;
  }

  private cut(i: number, first: boolean) {
    const prev = this.line >= 0 ? shotOf(this.reel.lines[this.line]!.show) : null;
    this.enter(i, true);
    const show = this.reel.lines[i]!.show, shot = shotOf(show);
    const [p, l] = SHOTS[shot];
    this.camera.position.set(...p);
    this.camera.lookAt(...l);
    this.line = i;
    this.lineAt = performance.now();
    const wd = WORLD_DEFS[this.reel.world];
    this.mood = show.beat === 'left' ? wd.left : show.beat === 'right' ? wd.right : show.beat === 'end' ? wd.end : wd.base;
    if (first) this.applyMood(1);
    this.opts.onCut?.(i, !first && prev !== null && prev !== shot);
  }

  private clearCenter() {
    this.center.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      if (m.material) for (const x of ([] as THREE.Material[]).concat(m.material as THREE.Material)) {
        (x as THREE.MeshBasicMaterial).map?.dispose();
        x.dispose();
      }
    });
    this.center.clear();
    this.prop = null;
  }

  /** What a sentence sets up: the centre prop, where the characters stand and how they feel, the sides. */
  private enter(i: number, live: boolean) {
    const show = this.reel.lines[i]!.show;
    const shot = shotOf(show);
    if (shot !== 'center' && shot !== 'hero') this.clearCenter();
    const brandL = this.reel.brand?.left, brandR = this.reel.brand?.right;
    if (shot === 'center' && (live || i === this.reel.lines.length - 1)) {
      this.clearCenter();
      const K = makeKit(this.center, this.reduce);
      switch (show.beat) {
        case 'big': {
          K.box(4.2, 2.2, 0.3, 0x14161a, [0, 2.1, -0.2]);
          const v = K.text(show.value, { w: 3.9, h: 1.3, p: [0, 2.35, 0], bg: null, fg: '#ffd23f' });
          if (show.label) K.text(show.label, { w: 3.9, h: 0.42, p: [0, 1.35, 0], bg: null, fg: '#ffffff' });
          K.box(0.2, 1.1, 0.2, 0x3b3e46, [0, 0.55, -0.2]);
          this.prop = { beat: 'big', v };
          break;
        }
        case 'bars': {
          const cols = [brandL ?? 0xe2622b, brandR ?? 0x8f8a7c, 0x2f5fd0];
          this.prop = { beat: 'bars', b: K.bars(show.items.map(([label, value, frac], j) => ({ label, value, frac, color: cols[j % 3]! })), [0, 0, 0], 3.2) };
          break;
        }
        case 'list': {
          const items = show.items.map((s, j) => {
            const t = K.text(s, { w: 3.6, h: 0.52, p: [0, 3.2 - j * 0.66, 0], bg: '#fffdf7' });
            t.scale.setScalar(0.001);
            return t;
          });
          K.box(0.12, 3.4, 0.12, 0x3b3e46, [-1.9, 1.7, -0.1]);
          K.box(0.12, 3.4, 0.12, 0x3b3e46, [1.9, 1.7, -0.1]);
          this.prop = { beat: 'list', items };
          break;
        }
        case 'date': {
          const c = K.calendar(show.top, show.body, [0, 2.1, 0]);
          c.on = true;
          K.box(0.15, 1.2, 0.15, 0x3b3e46, [0, 0.6, -0.1]);
          this.prop = { beat: 'date', c };
          break;
        }
        case 'meter': {
          K.box(3.9, 1.9, 0.3, 0x23262d, [0, 2.2, -0.2]);
          const m = K.text('0', { w: 3.6, h: 1.0, p: [0, 2.05, 0], bg: '#0f1115', fg: '#5ef08a' });
          K.text(show.label ?? '', { w: 3.6, h: 0.36, p: [0, 2.85, 0], bg: null, fg: '#ffffff' });
          K.box(0.2, 1.2, 0.2, 0x3b3e46, [0, 0.6, -0.2]);
          this.prop = { beat: 'meter', m, to: show.to, prefix: show.prefix ?? '' };
          break;
        }
        case 'chart': {
          const cv = document.createElement('canvas');
          cv.width = 640;
          cv.height = 400;
          const tex = new THREE.CanvasTexture(cv);
          const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.5), new THREE.MeshBasicMaterial({ map: tex }));
          m.position.set(0, 2.2, 0);
          this.center.add(m);
          K.box(4.2, 2.7, 0.2, 0x14161a, [0, 2.2, -0.12]);
          K.box(0.2, 1, 0.2, 0x3b3e46, [0, 0.5, -0.2]);
          this.prop = { beat: 'chart', cv, tex, shape: show.shape, label: show.label ?? '' };
          break;
        }
        case 'twin': {
          const t = ([[-1.2, show.a, brandL ?? 0x2f5fd0], [1.2, show.b, brandR ?? 0xe2622b]] as const).map(([x, s, c]) => {
            K.box(1.6, 0.8, 1.2, c, [x, 0.4, 0]);
            const m = K.text(s, { w: 1.9, h: 0.9, p: [x, 1.6, 0.1], bg: '#fffdf7' });
            m.scale.setScalar(0.001);
            return m;
          });
          this.prop = { beat: 'twin', t };
          break;
        }
      }
    }
    // characters: where they stand and how they feel
    const open = (show.beat === 'left' || show.beat === 'right') && !!show.open;
    const block = (show.beat === 'left' || show.beat === 'right') && !!show.block;
    const pose: Hero['mood'] = show.beat === 'hero' && show.pose ? show.pose : show.beat === 'end' ? 'think' : block ? 'sad' : open ? 'happy' : 'idle';
    this.hero.target = show.beat === 'left' ? [-LM_X + 1.2, -2.6] : show.beat === 'right' ? [LM_X - 1.2, -2.6] : HOME;
    this.hero.face = 0;
    this.hero.mood = pose;
    if (!live) this.hero.g.position.set(this.hero.target[0], 0, this.hero.target[1]);
    this.side.set((show.beat === 'end' ? 'shrug' : block ? 'shock' : open ? 'cheer' : pose) as Pose);
    if (show.beat === 'left' || show.beat === 'right') {
      const s = show.beat === 'left' ? this.L : this.R;
      if (block) {
        s.blockAt = live ? performance.now() : 1;
        s.bars.forEach((b) => (b.visible = true));
        s.glow.visible = false;
      }
      if (open) {
        s.bars.forEach((b) => (b.visible = false));
        s.blockAt = 0;
        s.glow.visible = true;
      }
    }
    this.minis.forEach((m) => (m.position.y = -5));
  }

  private tick(show: Beat, u: number, bt: number, dt: number, now: number) {
    const pr = this.prop;
    if (pr) {
      switch (pr.beat) {
        case 'big':
          pr.v.scale.setScalar(bt < 0.35 && !this.reduce ? 0.6 + ease(bt / 0.35) * 0.4 : 1);
          break;
        case 'bars':
          pr.b.items.forEach((_, j) => (pr.b.show[j] = u > (j / Math.max(1, pr.b.items.length)) * 0.8));
          pr.b.update(this.reduce ? 1 : dt);
          break;
        case 'list':
          pr.items.forEach((t, j) => {
            const on = u > (j / pr.items.length) * 0.85;
            t.scale.setScalar(this.reduce ? (on ? 1 : 0.001) : t.scale.x + ((on ? 1 : 0.001) - t.scale.x) * Math.min(1, dt * 10));
          });
          break;
        case 'date':
          pr.c.update(this.reduce ? 1 : dt);
          break;
        case 'meter': {
          const v = Math.round(pr.to * ease(u * 1.15));
          pr.m.set(pr.prefix + v.toLocaleString('en-US'), '#5ef08a', '#0f1115');
          break;
        }
        case 'chart':
          drawChart(pr, u);
          break;
        case 'twin':
          pr.t.forEach((t, j) => {
            const on = u > j * 0.45;
            t.scale.setScalar(this.reduce ? (on ? 1 : 0.001) : t.scale.x + ((on ? 1 : 0.001) - t.scale.x) * Math.min(1, dt * 10));
          });
          break;
      }
    }
    if (show.beat === 'swarm') {
      this.minis.forEach((m, j) => {
        const k = this.reduce ? 1 : clamp01(bt * 0.7 - j * 0.015);
        const a = j * 2.39, r = 1.5 + (j % 6) * 0.9;
        m.position.set(Math.cos(a) * r * k, 0.2 + (this.reduce ? 0 : Math.abs(Math.sin(now / 200 + j)) * 0.5 * k), Math.sin(a) * r * k + 0.5);
      });
    }
    for (const s of [this.L, this.R]) {
      if (s.blockAt) {
        const sec = s.blockAt === 1 || this.reduce ? 9 : (now - s.blockAt) / 1000;
        s.bars.forEach((b) => (b.position.y = 1.2 + Math.max(0, 1 - sec * 3) * 3));
      }
      if (s.glow.visible) s.glow.scale.setScalar(1 + (this.reduce ? 0 : Math.sin(now / 250) * 0.06));
    }
  }

  private applyMood(dt: number) {
    const m = MOODS[this.mood], k = Math.min(1, dt * 2.5);
    const bg = this.scene.background as THREE.Color;
    bg.lerp(this.c.set(m.sky), k);
    (this.scene.fog as THREE.Fog).color.copy(bg);
    this.hemi.color.lerp(this.c.set(m.hs), k);
    this.hemi.groundColor.lerp(this.c.set(m.hg), k);
    this.hemi.intensity += (m.hi * LIGHT.scale - this.hemi.intensity) * k;
    this.sun.color.lerp(this.c.set(m.sun), k);
    this.sun.intensity += (m.si * LIGHT.scale - this.sun.intensity) * k;
  }

  private resize() {
    const cv = this.renderer.domElement, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const pr = this.renderer.getPixelRatio();
    if (cv.width !== Math.floor(w * pr) || cv.height !== Math.floor(h * pr)) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }
}

function drawChart(pr: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; shape: string; label: string }, u: number) {
  const c = pr.cv.getContext('2d');
  if (!c) return;
  const W = 640, H = 400;
  c.fillStyle = '#fffdf7';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#14161a';
  c.font = '700 30px "Familjen Grotesk", system-ui, Arial';
  c.fillText(pr.label, 24, 46);
  c.strokeStyle = '#d9d2c0';
  c.lineWidth = 2;
  for (let y = 120; y < H; y += 70) {
    c.beginPath();
    c.moveTo(24, y);
    c.lineTo(W - 24, y);
    c.stroke();
  }
  const n = Math.floor(4 + 56 * clamp01(u));
  c.lineWidth = 7;
  c.strokeStyle = '#e2622b';
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const x = 24 + (i / 60) * (W - 48), k = i / 60;
    let y: number;
    if (pr.shape === 'up') y = 350 - Math.pow(k, 1.8) * 230 + Math.sin(i) * 4;
    else if (pr.shape === 'down') y = 130 + k * 210 + Math.sin(i) * 4;
    else if (pr.shape === 'spike') y = 260 - (k > 0.45 && k < 0.6 ? 150 * Math.sin(((k - 0.45) / 0.15) * Math.PI) : 0);
    else y = 255 + Math.sin(i * 0.8) * 5;
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.stroke();
  pr.tex.needsUpdate = true;
}

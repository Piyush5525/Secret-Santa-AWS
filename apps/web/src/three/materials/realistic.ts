import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from '../../utils/math';

/**
 * Photographic and baked textures (public/textures) and the realistic materials built from them.
 * Brick and wood photos come from the three.js examples (MIT); the rest are generated offline.
 * Everything is cached, so each texture is uploaded to the GPU once.
 */
const loader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();

/**
 * Renderers that want textures uploaded the moment they finish downloading, instead of on the
 * first frame they appear (an upload is a short freeze, which shows up as a scroll hitch).
 */
const uploaders = new Set<(t: THREE.Texture) => void>();
export function preUploadTextures(gl: THREE.WebGLRenderer) {
  const up = (t: THREE.Texture) => gl.initTexture(t);
  texCache.forEach((t) => t.image && up(t));
  uploaders.add(up);
  return () => {
    uploaders.delete(up);
  };
}
const base = `${import.meta.env.BASE_URL}textures/`;

export function tex(name: string, repeat: [number, number] = [1, 1], color = true) {
  const key = `${name}|${repeat.join('x')}|${color}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const t = loader.load(base + name, (loaded) => uploaders.forEach((up) => up(loaded)));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

const matCache = new Map<string, THREE.Material>();
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  const hit = matCache.get(key);
  if (hit) return hit as T;
  const m = make();
  matCache.set(key, m);
  return m;
}

const q = (n: number) => Math.max(0.5, Math.round(n * 2) / 2);

/** Red brick. `size` is the wall's width and height in world units (bricks keep a real size). */
export const brickMat = (size: [number, number], density = 0.9) => {
  const r: [number, number] = [q(size[0] * density), q(size[1] * density)];
  return cached(`brick${r}`, () => new THREE.MeshStandardMaterial({ map: tex('brick.webp', r), normalMap: tex('brick_normal.webp', r, false), normalScale: new THREE.Vector2(0.99, 0.99), roughnessMap: tex('brick_rough.webp', r, false), roughness: 1 }));
};

/** Stained or painted timber planks. */
export const woodMat = (tint = '#ffffff', size: [number, number] = [1, 1], roughness = 0.75) => {
  const r: [number, number] = [q(size[0] * 0.7), q(size[1] * 1.2)];
  return cached(`wood${tint}${r}${roughness}`, () => new THREE.MeshStandardMaterial({ color: tint, map: tex('wood.webp', r), normalMap: tex('wood_normal.webp', r, false), normalScale: new THREE.Vector2(0.63, 0.63), roughness }));
};

/** Lime plaster / render in a soft colour. */
export const plasterMat = (tint = '#ffffff', size: [number, number] = [1, 1]) => {
  const r: [number, number] = [q(size[0] * 0.5), q(size[1] * 0.5)];
  return cached(`plaster${tint}${r}`, () => new THREE.MeshStandardMaterial({ color: tint, map: tex('plaster.webp', r), normalMap: tex('plaster_normal.webp', r, false), normalScale: new THREE.Vector2(0.54, 0.54), roughness: 0.95 }));
};

/** Dark slate roof tiles. */
export const slateMat = (size: [number, number] = [1, 1]) => {
  const r: [number, number] = [q(size[0] * 0.8), q(size[1] * 1.2)];
  return cached(`slate${r}`, () => new THREE.MeshStandardMaterial({ map: tex('slate.webp', r), normalMap: tex('slate_normal.webp', r, false), normalScale: new THREE.Vector2(1.35, 1.35), roughness: 0.75, metalness: 0.05 }));
};

/** Fresh snow: bright, slightly blue in shadow, with a soft grain. */
export const snowMat = (repeat = 1) =>
  cached(`snow${repeat}`, () =>
    new THREE.MeshStandardMaterial({
      color: '#f2f6fb',
      normalMap: tex('snow_normal.webp', [repeat, repeat], false), normalScale: new THREE.Vector2(0.72, 0.72),
      roughness: 0.8,
    }),
  );

/** Weathered stone for steps and foundations. */
export const stoneMat = () =>
  cached('stone', () => new THREE.MeshStandardMaterial({ color: '#7b7670', map: tex('plaster.webp', [2, 1]), normalMap: tex('plaster_normal.webp', [2, 1], false), normalScale: new THREE.Vector2(1.35, 1.35), roughness: 0.95 }));

/** Painted window and door trim. */
export const trimMat = (tint = '#efe8da') => cached(`trim${tint}`, () => new THREE.MeshStandardMaterial({ color: tint, roughness: 0.55 }));

export const metalMat = (tint = '#2a2a2a', roughness = 0.45) => cached(`metal${tint}${roughness}`, () => new THREE.MeshStandardMaterial({ color: tint, metalness: 0.85, roughness }));

export const brassMat = () => cached('brass', () => new THREE.MeshStandardMaterial({ color: '#c99a4a', metalness: 1, roughness: 0.3 }));

/**
 * A lived-in room seen through glass. Each house gets its own material so its lights can come on
 * independently (emissiveIntensity 0 = dark window).
 */
export function windowMat(lit = 1) {
  const room = tex('window_room.webp');
  return new THREE.MeshPhysicalMaterial({
    color: '#1a1410',
    emissive: '#ffffff',
    emissiveMap: room,
    emissiveIntensity: lit * 1.6,
    roughness: 0.08,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
}

/* ------------------------------------------------------------------ Trees -- */

/**
 * A snowy spruce: drooping, jagged branch skirts, natural colour variation and snow resting on
 * the upper surfaces (all baked into vertex colours, so one draw call per forest).
 */
export function spruceGeometry(seed = 1, layers = 9, segments = 28, rows = 3) {
  const rand = seeded(seed);
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.045, 0.08, 0.5, 8).translate(0, 0.25, 0);
  paint(trunk, () => [0.24, 0.16, 0.1]);
  parts.push(trunk);
  const H = 2.2;
  for (let i = 0; i < layers; i++) {
    const f = i / layers;
    const y0 = 0.22 + f * (H - 0.45);
    const r = 0.78 * Math.pow(1 - f, 1.1) + 0.06;
    const h = 0.5 - f * 0.18;
    const g = new THREE.ConeGeometry(r, h, segments, rows, true);
    g.translate(0, h / 2, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    const phase = rand() * 10;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k);
      const z = p.getZ(k);
      const y = p.getY(k);
      const frac = y / h;
      const a = Math.atan2(z, x);
      const lower = Math.pow(1 - frac, 2);
      // Branch tips stick out and droop; the gaps between them tuck in.
      const tip = Math.pow(Math.abs(Math.sin(a * 5.5 + phase)), 3);
      const jag = 1 + lower * (0.22 * tip - 0.06 + (rand() - 0.5) * 0.08);
      p.setX(k, x * jag);
      p.setZ(k, z * jag);
      p.setY(k, y - lower * 0.16 * tip);
    }
    g.translate(0, y0, 0);
    g.computeVertexNormals();
    paint(g, (_nx, ny) => {
      const v = 0.85 + rand() * 0.3;
      const snow = THREE.MathUtils.smoothstep(ny, 0.72, 0.97) * (0.45 + rand() * 0.35);
      const green: [number, number, number] = [0.035 * v, 0.085 * v, 0.055 * v];
      return [green[0] + (0.93 - green[0]) * snow, green[1] + (0.95 - green[1]) * snow, green[2] + (0.97 - green[2]) * snow];
    });
    parts.push(g.toNonIndexed());
  }
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  merged.computeBoundingSphere();
  return merged;
}

function paint(g: THREE.BufferGeometry, color: (nx: number, ny: number, nz: number) => [number, number, number]) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  const c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) c.set(color(n.getX(i), n.getY(i), n.getZ(i)), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

export const spruceMat = () => cached('spruce', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, normalMap: tex('fabric_normal.webp', [6, 6], false), normalScale: new THREE.Vector2(0.27, 0.27) }));

/* ---------------------------------------------------------- characters -- */

/** Crushed velvet: deep colour with a soft sheen at grazing angles (Santa's suit, the stocking). */
export const velvetMat = (tint: string, sheenTint = '#ff8a8a') =>
  cached(`velvet${tint}`, () =>
    new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.82, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(sheenTint), normalMap: tex('fabric_normal.webp', [3, 3], false), normalScale: new THREE.Vector2(0.25, 0.25) }),
  );

/** White fur / plush trim and beard. */
export const furMat = (tint = '#f4f0e8') =>
  cached(`fur${tint}`, () =>
    new THREE.MeshPhysicalMaterial({ color: tint, roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ffffff'), normalMap: tex('fur_normal.webp', [2, 2], false), normalScale: new THREE.Vector2(1.6, 1.6) }),
  );

/** Polished leather (belt, boots, gloves, harness). */
export const leatherMat = (tint = '#16110e') =>
  cached(`leather${tint}`, () => new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.35, normalMap: tex('plaster_normal.webp', [3, 3], false), normalScale: new THREE.Vector2(0.27, 0.27) }));

export const skinMat = () => cached('skin', () => new THREE.MeshPhysicalMaterial({ color: '#e2ae92', roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color('#ffb59a') }));

/** Short animal hair (reindeer). */
export const hideMat = (tint: string) =>
  cached(`hide${tint}`, () => new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color('#e8c9a6'), normalMap: tex('fur_normal.webp', [3, 3], false), normalScale: new THREE.Vector2(0.9, 0.9) }));

/* ------------------------------------------------------- soft lighting -- */
let radial: THREE.Texture | null = null;
/** White-to-transparent radial falloff, used for contact shadows and pools of window light. */
export function radialTex() {
  if (radial) return radial;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  radial = new THREE.CanvasTexture(c);
  return radial;
}

/** Soft dark patch grounding a building or tree in the snow. */
export const contactShadowMat = () =>
  cached('contactShadow', () => new THREE.MeshBasicMaterial({ color: '#0a1712', alphaMap: radialTex(), transparent: true, opacity: 0.55, depthWrite: false }));

/**
 * Snow lying on a roof slab: a soft, uneven blanket with a rounded lip hanging over the eave.
 * `w` across the roof, `l` down the slope; +z is down-slope.
 */
export function roofSnowGeometry(w: number, l: number, seed = 1) {
  const rand = seeded(seed);
  const g = new THREE.PlaneGeometry(w, l, 28, 14);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const ph = rand() * 10;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const ex = 1 - Math.pow(Math.abs(x) / (w / 2), 6); // thins out at the gable ends
    const ez = 1 - Math.pow(Math.abs(z) / (l / 2), 8);
    const lump = 0.55 + 0.3 * Math.sin(x * 9 + ph) * Math.cos(z * 6 + ph * 0.7) + 0.25 * Math.sin(x * 23 + z * 17 + ph) + (rand() - 0.5) * 0.12;
    // edges droop over the roof so no dark slab edge shows
    const droop = Math.max(0, 1 - ex) * 0.05;
    p.setY(i, (0.03 + 0.06 * lump) * Math.max(0.15, Math.min(ex, ez + 0.4)) - droop);
  }
  g.computeVertexNormals();
  // the overhanging lip along the eave
  const lip = new THREE.CylinderGeometry(0.06, 0.06, w * 0.97, 12, 1, false, 0, Math.PI * 2);
  lip.rotateZ(Math.PI / 2);
  lip.rotateX(Math.PI / 2);
  lip.scale(1, 0.9, 1.1);
  lip.translate(0, -0.005, l / 2 - 0.02);
  const merged = mergeGeometries([g.toNonIndexed(), lip.toNonIndexed()].map((x) => {
    for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k);
    return x;
  }))!;
  return merged;
}

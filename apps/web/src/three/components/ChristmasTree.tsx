import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded } from '../../utils/math';
import { colors } from '../../styles/tokens';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { Ornament, starGeometry, ornamentMaterials } from './Ornament';
import { glowSprite } from '../materials/glow';
import type { OrnamentKind, ProgressRef } from '../types';
import { PoolLight } from './LightPool';

export interface OrnamentSpec {
  id: string;
  kind: OrnamentKind;
  /** 0 (bottom) .. 1 (top) along the tree. */
  height: number;
  /** Radians around the trunk. 0 faces the camera (+z). */
  angle: number;
  tone?: 'red' | 'gold';
  glow?: boolean;
  appearAt?: number;
  onClick?: () => void;
}

interface ChristmasTreeProps {
  height?: number;
  radius?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  seed?: number;
  ornaments?: OrnamentSpec[];
  /** Generate a default set of decorations when `ornaments` is not given. */
  decorate?: boolean;
  swingRef?: ProgressRef;
  appearRef?: ProgressRef;
  lightsIntensity?: number;
  /** Enlarges ornaments when the tree is the hero of a scene. */
  ornamentScale?: number;
}

const TIERS = 7;

interface Tier {
  bottom: number;
  top: number;
  r: number;
}

function buildTiers(H: number, R: number): Tier[] {
  return Array.from({ length: TIERS }, (_, i) => {
    const f = (i / TIERS) * 0.86;
    const bottom = f * H;
    const top = Math.min(H, bottom + H * 0.34);
    const r = R * Math.pow(1 - f, 1.05) * (1 - i * 0.012);
    return { bottom, top, r };
  });
}

/** Outer envelope radius of the tiered tree at height y. */
export function treeRadiusAt(tiers: Tier[], y: number) {
  let best = 0;
  for (const t of tiers) {
    if (y < t.bottom || y > t.top) continue;
    best = Math.max(best, t.r * (1 - (y - t.bottom) / (t.top - t.bottom)));
  }
  return best;
}

function defaultOrnaments(seed: number): OrnamentSpec[] {
  const rand = seeded(seed);
  const kinds: OrnamentKind[] = ['bauble', 'bauble', 'bauble', 'bauble', 'star', 'candy', 'tag', 'envelope'];
  return Array.from({ length: 30 }, (_, i) => ({
    id: `o${i}`,
    kind: kinds[Math.floor(rand() * kinds.length)],
    height: 0.1 + rand() * 0.72,
    angle: rand() * Math.PI * 2,
    tone: rand() > 0.5 ? 'gold' : 'red',
    glow: rand() > 0.85,
  }));
}

/**
 * Procedural fir tree: seven jagged tiers, hundreds of instanced needle
 * clusters, a spiralling garland of twinkling fairy lights, hanging ornaments
 * and a glowing star.
 */
export function ChristmasTree({
  height = 5,
  radius = 1.9,
  position,
  rotation,
  seed = 3,
  ornaments,
  decorate = true,
  swingRef,
  appearRef,
  lightsIntensity = 1,
  ornamentScale = 1,
}: ChristmasTreeProps) {
  const tier = useDeviceTier();
  const needleCount = tier === 'high' ? 1400 : tier === 'mid' ? 600 : 320;
  const lightCount = tier === 'high' ? 170 : tier === 'mid' ? 120 : 80;

  const tiers = useMemo(() => buildTiers(height, radius), [height, radius]);

  const tierGeometries = useMemo(() => {
    return tiers.map((t, i) => {
      const h = t.top - t.bottom;
      const g = new THREE.ConeGeometry(t.r, h, 72, 8, true);
      g.translate(0, h / 2, 0);
      const p = g.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k);
        const frac = v.y / h; // 0 bottom .. 1 tip
        const ang = Math.atan2(v.z, v.x);
        const lower = Math.pow(1 - frac, 2);
        const jag = 1 + lower * (0.09 * Math.sin(ang * 13 + i * 1.7) + 0.05 * Math.sin(ang * 29 + i));
        v.x *= jag;
        v.z *= jag;
        v.y -= lower * lower * 0.12 * Math.pow(Math.sin(ang * 13 + i * 1.7), 2);
        p.setXYZ(k, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      return g;
    });
  }, [tiers]);

  const foliage = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#163b29', roughness: 0.92, side: THREE.DoubleSide }),
    [],
  );

  /* Needle clusters */
  const needles = useRef<THREE.InstancedMesh>(null);
  const needleGeo = useMemo(() => new THREE.ConeGeometry(0.07, 0.46, 5), []);
  const needleMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), []);

  useLayoutEffect(() => {
    const mesh = needles.current;
    if (!mesh) return;
    const rand = seeded(seed * 97);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    const dark = new THREE.Color('#0f2e1f');
    const light = new THREE.Color('#3a7a50');
    const frost = new THREE.Color('#c9dccd');
    for (let i = 0; i < needleCount; i++) {
      const t = tiers[Math.min(TIERS - 1, Math.floor(Math.pow(rand(), 1.3) * TIERS))];
      const frac = Math.pow(rand(), 0.8) * 0.92;
      const y = t.bottom + frac * (t.top - t.bottom);
      const r = t.r * (1 - frac) * (0.92 + rand() * 0.12);
      const a = rand() * Math.PI * 2;
      o.position.set(Math.cos(a) * r, y - 0.02, Math.sin(a) * r);
      const out = new THREE.Vector3(Math.cos(a) * (r + 1), y - 0.55, Math.sin(a) * (r + 1));
      o.lookAt(out);
      o.rotateX(Math.PI / 2);
      o.scale.setScalar(0.7 + rand() * 0.7);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      c.copy(dark).lerp(light, rand() * 0.8);
      if (y > height * 0.15 && rand() > 0.9) c.lerp(frost, 0.55);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [tiers, needleCount, seed, height]);

  /* Fairy lights */
  const lights = useRef<THREE.InstancedMesh>(null);
  const lightGeo = useMemo(() => new THREE.SphereGeometry(0.035, 10, 8), []);
  const lightMat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  const lightPhase = useMemo(() => {
    const rand = seeded(seed * 13);
    return Array.from({ length: lightCount }, () => rand() * Math.PI * 2);
  }, [lightCount, seed]);

  useLayoutEffect(() => {
    const mesh = lights.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    const turns = 6.5;
    for (let k = 0; k < lightCount; k++) {
      const f = k / lightCount;
      const y = height * (0.05 + f * 0.86);
      const a = f * turns * Math.PI * 2;
      const r = treeRadiusAt(tiers, y) * 0.97 + 0.02;
      const sag = Math.sin(f * turns * Math.PI * 2 * 4) * 0.05;
      o.position.set(Math.cos(a) * r, y - Math.abs(sag), Math.sin(a) * r);
      o.updateMatrix();
      mesh.setMatrixAt(k, o.matrix);
      mesh.setColorAt(k, new THREE.Color('#ffc977'));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [tiers, lightCount, height]);

  const tmpColor = useMemo(() => new THREE.Color(), []);
  const warm = useMemo(() => new THREE.Color('#ffbf66'), []);
  const time = useRef(0);
  useFrame((_, dt) => {
    const mesh = lights.current;
    if (!mesh) return;
    time.current += Math.min(dt, 0.05);
    for (let k = 0; k < lightCount; k++) {
      const tw = 0.55 + 0.45 * Math.sin(time.current * 2.2 + lightPhase[k]);
      tmpColor.copy(warm).multiplyScalar((1.2 + tw * 2.6) * lightsIntensity);
      mesh.setColorAt(k, tmpColor);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  const specs = useMemo(() => ornaments ?? (decorate ? defaultOrnaments(seed) : []), [ornaments, decorate, seed]);

  const m = ornamentMaterials();

  return (
    <group position={position} rotation={rotation}>
      {/* Trunk */}
      <mesh position={[0, -0.25, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.24, 0.6, 14]} />
        <meshStandardMaterial color="#3b2617" roughness={0.95} />
      </mesh>

      {tierGeometries.map((g, i) => (
        <mesh key={i} geometry={g} material={foliage} position={[0, tiers[i].bottom, 0]} castShadow receiveShadow />
      ))}

      <instancedMesh ref={needles} args={[needleGeo, needleMat, needleCount]} castShadow />
      <instancedMesh ref={lights} args={[lightGeo, lightMat, lightCount]} />

      {specs.map((o) => {
        const y = height * (0.04 + o.height * 0.88);
        const r = treeRadiusAt(tiers, y) * 0.9 + 0.03;
        return (
          <Ornament
            key={o.id}
            kind={o.kind}
            tone={o.tone}
            glow={o.glow}
            position={[Math.sin(o.angle) * r, y, Math.cos(o.angle) * r]}
            phase={o.angle * 3 + o.height * 7}
            swingRef={swingRef}
            appearRef={o.appearAt !== undefined ? appearRef : undefined}
            appearAt={o.appearAt}
            scale={(o.kind === 'envelope' || o.kind === 'tag' ? 1.15 : 1) * ornamentScale}
            drop={0.12 * ornamentScale}
            onClick={o.onClick}
          />
        );
      })}

      {/* Star topper */}
      <group position={[0, height + 0.12, 0]}>
        <mesh geometry={starGeometry} material={m.goldGlow} scale={0.34} />
        <sprite scale={[2.4, 2.4, 1]}>
          <spriteMaterial map={glowSprite()} color={colors.warmLight} transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
        <PoolLight color="#ffc56b" intensity={6 * lightsIntensity} distance={6} decay={1.8} />
      </group>

      {/* Warm bounce from the lights onto the foliage */}
      <PoolLight position={[0, height * 0.4, radius * 0.9]} color="#ffb35c" intensity={4 * lightsIntensity} distance={5} decay={1.6} />
    </group>
  );
}

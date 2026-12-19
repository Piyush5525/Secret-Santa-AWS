import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { colors } from '../../styles/tokens';
import { wrappingPaper } from '../materials/textures';
import { range, easeInOutCubic, damp } from '../../utils/math';
import type { ProgressRef } from '../types';
import { PoolLight, type PoolLightHandle } from './LightPool';

interface GiftBoxProps {
  /** 0 = sealed, 1 = ribbon untied and lid lifted. Read every frame, never stored in React state. */
  openRef?: ProgressRef;
  wrap?: string;
  ribbon?: string;
  size?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  /** Warm glow escaping from inside when opened. */
  innerGlow?: boolean;
}

const W = 1.6;
const H = 1.25;
const LID_H = 0.32;
const LID_W = W + 0.1;
const R_W = 0.24; // ribbon width
const R_T = 0.025; // ribbon thickness

/**
 * A flat satin ribbon swept along a curve: the strip is `width` wide (across z), pinched where it
 * gathers into the knot, with a soft twist. Much closer to a real bow than a torus.
 */
function ribbonStrip(points: [number, number][], width: number, pinch = true, twist = 0.35) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
  const N = 64;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    curve.getPointAt(u, p);
    const w = width * (pinch ? 0.35 + 0.65 * Math.sin(Math.PI * u) : 1);
    const a = Math.sin(u * Math.PI) * twist;
    const dy = Math.sin(a) * w * 0.5;
    const dz = Math.cos(a) * w * 0.5;
    pos.push(p.x, p.y - dy, p.z - dz, p.x, p.y + dy, p.z + dz);
    uv.push(u, 0, u, 1);
    if (i < N) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const LOOP: [number, number][] = [
  [0, 0],
  [0.16, 0.14],
  [0.4, 0.27],
  [0.6, 0.2],
  [0.62, 0.05],
  [0.42, -0.05],
  [0.16, -0.03],
  [0.01, 0.01],
];
const TAIL: [number, number][] = [
  [0, 0],
  [0.12, -0.06],
  [0.26, -0.2],
  [0.38, -0.36],
];
let bowGeos: { loop: THREE.BufferGeometry; tail: THREE.BufferGeometry } | null = null;
const getBowGeos = () => (bowGeos ??= { loop: ribbonStrip(LOOP, R_W * 0.95), tail: ribbonStrip(TAIL, R_W * 0.85, false, 0.5) });

/**
 * Procedural gift box: lacquered wrapping paper, satin ribbon, a two-loop bow
 * and an animated unwrap driven by `openRef`.
 */
export function GiftBox({
  openRef,
  wrap = colors.red,
  ribbon = colors.gold,
  position,
  rotation,
  scale = 1,
  innerGlow = true,
}: GiftBoxProps) {
  const lid = useRef<THREE.Group>(null);
  const bow = useRef<THREE.Group>(null);
  const glow = useRef<PoolLightHandle>(null);
  const glowPlane = useRef<THREE.MeshBasicMaterial>(null);
  const smooth = useRef(0);

  const wrapMat = useMemo(() => {
    const map = wrappingPaper(wrap);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.42,
      clearcoat: 0.55,
      clearcoatRoughness: 0.35,
      sheen: 0.3,
      sheenColor: new THREE.Color('#ffb0a0'),
    });
  }, [wrap]);

  const ribbonMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: ribbon === colors.gold ? colors.goldBright : ribbon,
        metalness: ribbon === colors.gold ? 0.55 : 0.05,
        roughness: 0.38,
        sheen: 1,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color('#fff1cc'),
        anisotropy: 0.7,
        clearcoat: 0.25,
        clearcoatRoughness: 0.3,
        envMapIntensity: 1.3,
        side: THREE.DoubleSide,
      }),
    [ribbon],
  );

  const bowGeo = getBowGeos();

  useFrame((_, dt) => {
    const target = openRef?.current ?? 0;
    smooth.current = damp(smooth.current, target, 7, dt);
    const p = smooth.current;
    const untie = easeInOutCubic(range(p, 0.0, 0.38));
    const lift = easeInOutCubic(range(p, 0.3, 0.78));
    const burst = range(p, 0.5, 1);

    if (bow.current) {
      const s = Math.max(0.0001, 1 - untie);
      bow.current.scale.setScalar(s);
      bow.current.rotation.y = untie * Math.PI * 1.5;
      bow.current.position.y = H / 2 + LID_H + 0.05 + untie * 0.5;
    }
    if (lid.current) {
      lid.current.position.set(-lift * 0.9, H / 2 + LID_H / 2 - 0.02 + lift * 1.7, -lift * 0.6);
      lid.current.rotation.set(-lift * 0.5, lift * 0.4, lift * 0.55);
    }
    if (glow.current) glow.current.intensity = burst * 14;
    if (glowPlane.current) glowPlane.current.opacity = Math.min(1, lift * 1.4);
  });

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Body */}
      <RoundedBox args={[W, H, W]} radius={0.04} smoothness={4} material={wrapMat} castShadow receiveShadow />

      {/* Body ribbons */}
      <group position={[0, -H / 2, 0]}>
        <mesh position={[0, H / 2, 0]} material={ribbonMat} castShadow>
          <boxGeometry args={[W + R_T * 2, H, R_W]} />
        </mesh>
        <mesh position={[0, H / 2, 0]} material={ribbonMat} castShadow>
          <boxGeometry args={[R_W, H, W + R_T * 2]} />
        </mesh>
      </group>

      {/* Inner glow revealed when the lid lifts */}
      {innerGlow && (
        <>
          <mesh position={[0, H / 2 + 0.001, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[W - 0.08, W - 0.08]} />
            <meshBasicMaterial ref={glowPlane} color={'#ffd98f'} transparent opacity={0} toneMapped={false} />
          </mesh>
          <PoolLight ref={glow} position={[0, H / 2 + 0.4, 0]} color="#ffc56b" intensity={0} distance={6} decay={1.6} />
        </>
      )}

      {/* Lid */}
      <group ref={lid} position={[0, H / 2 + LID_H / 2 - 0.02, 0]}>
        <RoundedBox args={[LID_W, LID_H, LID_W]} radius={0.04} smoothness={4} material={wrapMat} castShadow />
        <group>
          <mesh material={ribbonMat}>
            <boxGeometry args={[LID_W + R_T * 2, LID_H + R_T * 2, R_W]} />
          </mesh>
          <mesh material={ribbonMat}>
            <boxGeometry args={[R_W, LID_H + R_T * 2, LID_W + R_T * 2]} />
          </mesh>
        </group>
      </group>

      {/* Bow */}
      <group ref={bow} position={[0, H / 2 + LID_H + 0.05, 0]}>
        {/* two loops, a third tucked behind, a knot and two tails */}
        <mesh geometry={bowGeo.loop} material={ribbonMat} rotation={[0.25, 0.35, 0.18]} castShadow />
        <mesh geometry={bowGeo.loop} material={ribbonMat} rotation={[0.25, Math.PI - 0.35, 0.18]} castShadow />
        <mesh geometry={bowGeo.loop} material={ribbonMat} rotation={[0.2, Math.PI / 2 + 0.2, 0.3]} scale={0.78} />
        <mesh material={ribbonMat} position={[0, 0.02, 0]} scale={[1, 0.7, 1.1]}>
          <sphereGeometry args={[0.1, 24, 16]} />
        </mesh>
        <mesh geometry={bowGeo.tail} material={ribbonMat} position={[0, 0, 0.02]} rotation={[-0.6, -0.9, 0]} />
        <mesh geometry={bowGeo.tail} material={ribbonMat} position={[0, 0, 0.02]} rotation={[-0.6, -Math.PI + 0.9, 0]} />
      </group>
    </group>
  );
}

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { colors } from '../../styles/tokens';
import { wrappingPaper } from '../materials/textures';
import { range, easeInOutCubic, damp } from '../../utils/math';
import type { ProgressRef } from '../types';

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
  const glow = useRef<THREE.PointLight>(null);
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
        metalness: ribbon === colors.gold ? 0.7 : 0.2,
        roughness: 0.32,
        emissive: ribbon === colors.gold ? '#6b4a14' : '#000000',
        emissiveIntensity: 0.35,
        sheen: 0.6,
        sheenColor: new THREE.Color('#fff1cc'),
        clearcoat: 0.6,
        clearcoatRoughness: 0.2,
        envMapIntensity: 1.6,
      }),
    [ribbon],
  );

  const loopGeo = useMemo(() => new THREE.TorusGeometry(0.3, 0.075, 18, 48), []);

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
          <pointLight ref={glow} position={[0, H / 2 + 0.4, 0]} color="#ffc56b" intensity={0} distance={6} decay={1.6} />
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
        <mesh geometry={loopGeo} material={ribbonMat} position={[-0.27, 0.12, 0]} rotation={[0.2, 0.25, 0.55]} scale={[1, 0.62, 1.4]} castShadow />
        <mesh geometry={loopGeo} material={ribbonMat} position={[0.27, 0.12, 0]} rotation={[0.2, -0.25, -0.55]} scale={[1, 0.62, 1.4]} castShadow />
        <mesh geometry={loopGeo} material={ribbonMat} position={[0, 0.1, -0.22]} rotation={[1.0, Math.PI / 2, 0]} scale={[0.85, 0.55, 1.2]} />
        <mesh material={ribbonMat} position={[0, 0.06, 0]}>
          <sphereGeometry args={[0.12, 24, 16]} />
        </mesh>
        {/* Tails */}
        <mesh material={ribbonMat} position={[-0.2, -0.02, 0.28]} rotation={[0.25, 0.5, -0.25]}>
          <boxGeometry args={[0.18, 0.02, 0.55]} />
        </mesh>
        <mesh material={ribbonMat} position={[0.2, -0.02, 0.28]} rotation={[0.25, -0.5, 0.25]}>
          <boxGeometry args={[0.18, 0.02, 0.55]} />
        </mesh>
      </group>
    </group>
  );
}

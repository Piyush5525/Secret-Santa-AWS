import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { colors } from '../../styles/tokens';
import { candyStripe } from '../materials/textures';
import type { OrnamentKind, ProgressRef } from '../types';

/* Shared geometries & materials: created once for every ornament on every tree. */
const geo = {
  bauble: new THREE.SphereGeometry(0.16, 32, 24),
  cap: new THREE.CylinderGeometry(0.035, 0.045, 0.05, 16),
  string: new THREE.CylinderGeometry(0.004, 0.004, 1, 6),
  envelope: new THREE.BoxGeometry(0.34, 0.23, 0.02),
  seal: new THREE.CylinderGeometry(0.04, 0.04, 0.015, 20),
};

const starShape = (() => {
  const s = new THREE.Shape();
  const spikes = 5;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 1 : 0.45;
    const a = (i / (spikes * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
})();

export const starGeometry = new THREE.ExtrudeGeometry(starShape, {
  depth: 0.18,
  bevelEnabled: true,
  bevelThickness: 0.08,
  bevelSize: 0.06,
  bevelSegments: 3,
});
starGeometry.center();

const tagShape = (() => {
  const s = new THREE.Shape();
  const w = 0.13;
  const h = 0.2;
  s.moveTo(-w, -h);
  s.lineTo(w, -h);
  s.lineTo(w, h * 0.55);
  s.lineTo(0, h);
  s.lineTo(-w, h * 0.55);
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, h * 0.62, 0.025, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
})();
const tagGeometry = new THREE.ExtrudeGeometry(tagShape, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 });

const caneCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, -0.3, 0),
  new THREE.Vector3(0, 0.05, 0),
  new THREE.Vector3(0.02, 0.14, 0),
  new THREE.Vector3(0.09, 0.19, 0),
  new THREE.Vector3(0.16, 0.14, 0),
  new THREE.Vector3(0.17, 0.08, 0),
]);
const caneGeometry = new THREE.TubeGeometry(caneCurve, 48, 0.028, 12, false);

let mats: ReturnType<typeof createMats> | null = null;
function createMats() {
  return {
    red: new THREE.MeshPhysicalMaterial({ color: colors.red, metalness: 0.55, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }),
    gold: new THREE.MeshPhysicalMaterial({ color: colors.gold, metalness: 0.95, roughness: 0.22, clearcoat: 0.6 }),
    goldGlow: new THREE.MeshStandardMaterial({ color: colors.goldBright, metalness: 0.9, roughness: 0.25, emissive: '#ffb347', emissiveIntensity: 0.6 }),
    cream: new THREE.MeshStandardMaterial({ color: colors.cream, roughness: 0.75 }),
    string: new THREE.MeshBasicMaterial({ color: '#d8bf8a' }),
    candy: new THREE.MeshPhysicalMaterial({ map: candyStripe(), roughness: 0.25, clearcoat: 1 }),
    redSeal: new THREE.MeshStandardMaterial({ color: colors.redDeep, roughness: 0.4, metalness: 0.2 }),
  };
}
export function ornamentMaterials() {
  if (!mats) mats = createMats();
  return mats;
}

interface OrnamentProps {
  kind: OrnamentKind;
  position: [number, number, number];
  /** Variant colour for baubles. */
  tone?: 'red' | 'gold';
  /** String length the ornament hangs from. */
  drop?: number;
  phase?: number;
  /** Scroll velocity (or any energy) that makes ornaments swing harder. */
  swingRef?: ProgressRef;
  /** 0..1 scale for appearing ornaments. */
  appearRef?: ProgressRef;
  appearAt?: number;
  glow?: boolean;
  scale?: number;
  onClick?: () => void;
  children?: ReactNode;
}

/**
 * A hanging ornament that swings like a pendulum from its hook. The five kinds
 * map directly to the Secret Tree message types used later in the chat.
 */
export function Ornament({
  kind,
  position,
  tone = 'red',
  drop = 0.12,
  phase = 0,
  swingRef,
  appearRef,
  appearAt = 0,
  glow = false,
  scale = 1,
  onClick,
}: OrnamentProps) {
  const pivot = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const m = ornamentMaterials();
  const t = useRef(phase * 10);
  const shown = useRef(appearRef ? 0 : 1);

  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.05);
    const energy = Math.min(1, Math.abs(swingRef?.current ?? 0));
    const amp = 0.05 + energy * 0.35;
    if (pivot.current) {
      pivot.current.rotation.z = Math.sin(t.current * 1.6 + phase) * amp;
      pivot.current.rotation.x = Math.cos(t.current * 1.2 + phase * 2) * amp * 0.4;
    }
    if (appearRef && body.current) {
      const target = appearRef.current >= appearAt ? 1 : 0;
      shown.current += (target - shown.current) * Math.min(1, dt * 5);
      const s = Math.max(0.0001, shown.current);
      body.current.scale.setScalar(s * scale);
      body.current.visible = s > 0.01;
    }
  });

  const content = useMemo(() => {
    switch (kind) {
      case 'bauble':
        return (
          <>
            <mesh geometry={geo.cap} material={m.gold} position={[0, -0.01, 0]} />
            <mesh geometry={geo.bauble} material={tone === 'gold' ? m.gold : m.red} position={[0, -0.18, 0]} castShadow />
          </>
        );
      case 'star':
        return <mesh geometry={starGeometry} material={glow ? m.goldGlow : m.gold} scale={0.15} position={[0, -0.16, 0]} />;
      case 'tag':
        return <mesh geometry={tagGeometry} material={m.cream} position={[0, -0.24, 0]} rotation-z={Math.PI} />;
      case 'candy':
        return <mesh geometry={caneGeometry} material={m.candy} position={[-0.09, -0.2, 0]} rotation-z={Math.PI} />;
      case 'envelope':
        return (
          <group position={[0, -0.14, 0]}>
            <mesh geometry={geo.envelope} material={m.cream} />
            <mesh position={[0, 0.03, 0.012]} rotation-z={Math.PI / 4} material={m.cream}>
              <boxGeometry args={[0.165, 0.165, 0.004]} />
            </mesh>
            <mesh geometry={geo.seal} material={m.redSeal} rotation-x={Math.PI / 2} position={[0, -0.02, 0.018]} />
          </group>
        );
    }
  }, [kind, tone, glow, m]);

  return (
    <group position={position}>
      <group ref={pivot}>
        <mesh geometry={geo.string} material={m.string} position={[0, -drop / 2, 0]} scale={[1, drop, 1]} />
        <group
          ref={body}
          position={[0, -drop, 0]}
          scale={scale}
          onClick={onClick}
          onPointerOver={onClick ? () => (document.body.style.cursor = 'pointer') : undefined}
          onPointerOut={onClick ? () => (document.body.style.cursor = '') : undefined}
        >
          {content}
        </group>
      </group>
    </group>
  );
}

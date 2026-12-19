import { forwardRef, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { colors } from '../../styles/tokens';
import type { ProgressRef } from '../types';

/** Felt sock silhouette (origin at the bottom of the heel, opening at the top). */
function stockingShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.24, 1.0);
  s.lineTo(-0.24, 0.32);
  s.quadraticCurveTo(-0.26, 0.02, -0.02, 0.0);
  s.lineTo(0.38, 0.0);
  s.quadraticCurveTo(0.58, 0.0, 0.58, 0.17);
  s.quadraticCurveTo(0.58, 0.34, 0.4, 0.34);
  s.lineTo(0.3, 0.34);
  s.quadraticCurveTo(0.24, 0.36, 0.24, 0.44);
  s.lineTo(0.24, 1.0);
  s.closePath();
  return s;
}

const felt = new THREE.MeshPhysicalMaterial({ color: '#b3262e', roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#ff9b8f'), sheenRoughness: 0.8 });
const fluff = new THREE.MeshPhysicalMaterial({ color: '#fbf7ef', roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
const ribbon = new THREE.MeshPhysicalMaterial({ color: colors.goldBright, metalness: 0.7, roughness: 0.32, emissive: '#6b4a14', emissiveIntensity: 0.35, clearcoat: 0.6 });
const mouth = new THREE.MeshBasicMaterial({ color: '#2a0d0f' });
const heelMat = new THREE.MeshPhysicalMaterial({ color: '#f3eadb', roughness: 1, sheen: 1 });

interface StockingProps {
  /** 0..1 — the gold ribbon ties itself around the cuff. */
  ribbonRef?: ProgressRef;
}

/** Santa's red stocking with a fluffy cuff and a self-tying gold ribbon. */
export const Stocking = forwardRef<THREE.Group, StockingProps>(function Stocking({ ribbonRef }, ref) {
  const geometry = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(stockingShape(), { depth: 0.26, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: 5, curveSegments: 24 });
    g.translate(0, 0, -0.13);
    return g;
  }, []);
  const band = useRef<THREE.Mesh>(null);
  const bow = useRef<THREE.Group>(null);
  const loop = useMemo(() => new THREE.TorusGeometry(0.1, 0.028, 12, 32), []);

  useFrame(() => {
    const r = ribbonRef?.current ?? 1;
    const wrap = Math.min(1, r * 1.6);
    const tie = Math.max(0, (r - 0.55) / 0.45);
    if (band.current) {
      // The ribbon swoops in wide, spinning, and cinches tight around the cuff.
      const k = 1 + (1 - wrap) * 0.9;
      band.current.visible = wrap > 0.01;
      band.current.scale.set(1.08 * k, 1 * k, 0.82 * k);
      band.current.rotation.z = (1 - wrap) * Math.PI * 2;
      band.current.position.y = 0.88 + (1 - wrap) * 0.5;
    }
    if (bow.current) {
      bow.current.scale.setScalar(Math.max(0.0001, tie < 1 ? 1.15 * tie - 0.15 * Math.sin(tie * Math.PI) : 1));
      bow.current.rotation.z = (1 - tie) * 1.4;
    }
  });

  return (
    <group ref={ref}>
      <mesh geometry={geometry} material={felt} castShadow />
      {/* Cream heel and toe patches */}
      <mesh material={heelMat} position={[-0.17, 0.1, 0]} scale={[0.12, 0.12, 0.23]}>
        <sphereGeometry args={[1, 16, 12]} />
      </mesh>
      <mesh material={heelMat} position={[0.5, 0.16, 0]} scale={[0.12, 0.15, 0.23]}>
        <sphereGeometry args={[1, 16, 12]} />
      </mesh>
      {/* Cuff and opening */}
      <RoundedBox args={[0.68, 0.3, 0.52]} radius={0.12} smoothness={4} position={[0, 1.06, 0]} material={fluff} />
      <mesh material={mouth} position={[0, 1.212, 0]} rotation-x={-Math.PI / 2} scale={[1, 0.62, 1]}>
        <circleGeometry args={[0.26, 32]} />
      </mesh>
      {/* Hanging loop */}
      <mesh material={fluff} position={[-0.28, 1.2, 0]} rotation-y={Math.PI / 2}>
        <torusGeometry args={[0.08, 0.02, 8, 20]} />
      </mesh>
      {/* Gold ribbon band + bow */}
      <mesh ref={band} material={ribbon} position={[0, 0.88, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.29, 0.035, 12, 48]} />
      </mesh>
      <group ref={bow} position={[0, 0.88, 0.26]}>
        <mesh geometry={loop} material={ribbon} position={[-0.09, 0.03, 0]} rotation={[0, 0.3, 0.5]} scale={[1, 0.6, 1]} />
        <mesh geometry={loop} material={ribbon} position={[0.09, 0.03, 0]} rotation={[0, -0.3, -0.5]} scale={[1, 0.6, 1]} />
        <mesh material={ribbon}>
          <sphereGeometry args={[0.045, 12, 10]} />
        </mesh>
        <mesh material={ribbon} position={[-0.05, -0.1, 0.01]} rotation-z={0.35}>
          <boxGeometry args={[0.05, 0.18, 0.01]} />
        </mesh>
        <mesh material={ribbon} position={[0.05, -0.1, 0.01]} rotation-z={-0.35}>
          <boxGeometry args={[0.05, 0.18, 0.01]} />
        </mesh>
      </group>
    </group>
  );
});

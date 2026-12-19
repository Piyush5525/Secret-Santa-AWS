import * as THREE from 'three';
import { colors } from '../../styles/tokens';

/**
 * Posable Santa for the delivery film. The film's director animates the
 * exposed groups directly each frame (walk cycle, reaching, bending, waving),
 * so no React state changes while it plays.
 */
export interface SantaParts {
  root: THREE.Group | null;
  body: THREE.Group | null;
  legL: THREE.Group | null;
  legR: THREE.Group | null;
  armL: THREE.Group | null;
  armR: THREE.Group | null;
}

export const createSantaParts = (): SantaParts => ({ root: null, body: null, legL: null, legR: null, armL: null, armR: null });

const m = {
  suit: new THREE.MeshPhysicalMaterial({ color: '#a3242b', roughness: 0.75, sheen: 1, sheenColor: new THREE.Color('#ff8a8a'), sheenRoughness: 0.6 }),
  fur: new THREE.MeshStandardMaterial({ color: '#f5f1ea', roughness: 1 }),
  skin: new THREE.MeshStandardMaterial({ color: '#e7b49a', roughness: 0.7 }),
  belt: new THREE.MeshStandardMaterial({ color: '#1a1412', roughness: 0.4, metalness: 0.2 }),
  buckle: new THREE.MeshStandardMaterial({ color: colors.gold, metalness: 1, roughness: 0.25 }),
  boot: new THREE.MeshStandardMaterial({ color: '#141010', roughness: 0.5 }),
  glove: new THREE.MeshStandardMaterial({ color: '#1f1a17', roughness: 0.6 }),
  cheek: new THREE.MeshStandardMaterial({ color: '#e59a8a', roughness: 0.7 }),
  eye: new THREE.MeshStandardMaterial({ color: '#1a1412', roughness: 0.3 }),
};

function Arm({ side, partRef }: { side: 1 | -1; partRef: (g: THREE.Group | null) => void }) {
  return (
    <group ref={partRef} position={[side * 0.34, 0.8, 0]}>
      <mesh material={m.suit} position={[0, -0.17, 0]} castShadow>
        <capsuleGeometry args={[0.08, 0.26, 6, 12]} />
      </mesh>
      <mesh material={m.fur} position={[0, -0.34, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.075, 0.03, 8, 16]} />
      </mesh>
      <mesh material={m.glove} position={[0, -0.4, 0]}>
        <sphereGeometry args={[0.07, 12, 10]} />
      </mesh>
    </group>
  );
}

function Leg({ side, partRef }: { side: 1 | -1; partRef: (g: THREE.Group | null) => void }) {
  return (
    <group ref={partRef} position={[side * 0.13, 0.32, 0.02]}>
      <mesh material={m.suit} position={[0, -0.12, 0]}>
        <capsuleGeometry args={[0.085, 0.16, 6, 12]} />
      </mesh>
      <mesh material={m.boot} position={[0, -0.27, 0.05]} scale={[1, 0.7, 1.45]}>
        <sphereGeometry args={[0.095, 14, 10]} />
      </mesh>
    </group>
  );
}

export function SantaRig({ parts, scale = 1.25 }: { parts: SantaParts; scale?: number }) {
  return (
    <group ref={(g) => (parts.root = g)} scale={scale}>
      <Leg side={-1} partRef={(g) => (parts.legL = g)} />
      <Leg side={1} partRef={(g) => (parts.legR = g)} />
      {/* Body pivots at the hips so Santa can bend to set the gift down */}
      <group ref={(g) => (parts.body = g)} position={[0, 0.3, 0]}>
        <group position={[0, -0.3, 0]}>
          <mesh material={m.suit} position={[0, 0.6, 0]} scale={[0.37, 0.4, 0.33]} castShadow>
            <sphereGeometry args={[1, 32, 24]} />
          </mesh>
          <mesh material={m.fur} position={[0, 0.6, 0.31]} scale={[0.06, 0.38, 0.04]}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh material={m.belt} position={[0, 0.52, 0]} rotation-x={Math.PI / 2} scale={[1, 0.9, 1]}>
            <torusGeometry args={[0.355, 0.045, 10, 40]} />
          </mesh>
          <mesh material={m.buckle} position={[0, 0.52, 0.34]}>
            <boxGeometry args={[0.12, 0.09, 0.03]} />
          </mesh>
          <mesh material={m.fur} position={[0, 0.27, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.28, 0.065, 10, 32]} />
          </mesh>
          {/* Head */}
          <mesh material={m.skin} position={[0, 1.1, 0]}>
            <sphereGeometry args={[0.17, 28, 20]} />
          </mesh>
          <mesh material={m.skin} position={[0, 1.09, 0.17]}>
            <sphereGeometry args={[0.036, 12, 10]} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh material={m.eye} position={[s * 0.058, 1.15, 0.148]}>
                <sphereGeometry args={[0.017, 10, 8]} />
              </mesh>
              <mesh material={m.cheek} position={[s * 0.09, 1.08, 0.13]}>
                <sphereGeometry args={[0.03, 10, 8]} />
              </mesh>
              <mesh material={m.fur} position={[s * 0.065, 1.2, 0.14]} rotation-z={s * 0.2} scale={[0.04, 0.012, 0.015]}>
                <sphereGeometry args={[1, 10, 8]} />
              </mesh>
              <mesh material={m.fur} position={[s * 0.06, 1.05, 0.165]} rotation-z={s * -0.5} scale={[0.07, 0.03, 0.03]}>
                <sphereGeometry args={[1, 12, 8]} />
              </mesh>
            </group>
          ))}
          {/* Beard */}
          <mesh material={m.fur} position={[0, 0.96, 0.08]} scale={[0.2, 0.24, 0.15]}>
            <sphereGeometry args={[1, 24, 18]} />
          </mesh>
          {/* Hat */}
          <mesh material={m.fur} position={[0, 1.21, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.165, 0.048, 10, 32]} />
          </mesh>
          <mesh material={m.suit} position={[0.04, 1.37, -0.03]} rotation={[-0.25, 0, -0.35]}>
            <coneGeometry args={[0.165, 0.38, 24]} />
          </mesh>
          <mesh material={m.fur} position={[0.13, 1.51, -0.1]}>
            <sphereGeometry args={[0.056, 14, 10]} />
          </mesh>
          <Arm side={-1} partRef={(g) => (parts.armL = g)} />
          <Arm side={1} partRef={(g) => (parts.armR = g)} />
        </group>
      </group>
    </group>
  );
}

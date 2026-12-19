import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded, damp } from '../../utils/math';
import { glowSprite } from '../materials/glow';
import type { ProgressRef } from '../types';

/* ---------- shared resources ---------- */
const snowMat = new THREE.MeshStandardMaterial({ color: '#eef1f3', roughness: 0.95 });
const chimneyMat = new THREE.MeshStandardMaterial({ color: '#5a3a2e', roughness: 0.9 });
const doorMat = new THREE.MeshStandardMaterial({ color: '#4a1a1c', roughness: 0.6 });
const trimMat = new THREE.MeshStandardMaterial({ color: '#e9dfcc', roughness: 0.7 });
const pineMat = new THREE.MeshStandardMaterial({ color: '#173d2a', roughness: 0.9, flatShading: true });

const roofGeometry = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0);
  s.lineTo(0.5, 0);
  s.lineTo(0, 0.5);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
})();

const WALL_COLORS = ['#7b2d2f', '#2e4a3a', '#d9cdb5', '#6b4a33', '#8d3a32', '#3b5547'];

interface HouseProps {
  position: [number, number, number];
  rotation?: number;
  size?: [number, number, number];
  wall?: string;
  /** Progress ref that turns this house's windows on once it passes `litAt`. */
  lightRef?: ProgressRef;
  litAt?: number;
  /** Always lit when no lightRef is supplied. */
  lit?: boolean;
}

/** A snow-roofed cottage whose windows warm up when its turn comes. */
export function House({ position, rotation = 0, size = [1.4, 1, 1.2], wall = WALL_COLORS[0], lightRef, litAt = 0, lit = true }: HouseProps) {
  const [w, h, d] = size;
  const windowMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#2a1d10', emissive: '#ffb04a', emissiveIntensity: lightRef ? 0 : lit ? 2.6 : 0, roughness: 0.4 }),
    [lightRef, lit],
  );
  const glowMat = useMemo(
    () => new THREE.SpriteMaterial({ map: glowSprite(), color: '#ffae4a', transparent: true, opacity: lightRef ? 0 : lit ? 0.5 : 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    [lightRef, lit],
  );
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: wall, roughness: 0.85 }), [wall]);
  const level = useRef(0);

  useFrame((_, dt) => {
    if (!lightRef) return;
    const on = lightRef.current >= litAt ? 1 : 0;
    level.current = damp(level.current, on, 3, dt);
    windowMat.emissiveIntensity = level.current * 2.6;
    glowMat.opacity = level.current * 0.5;
  });

  const windows: [number, number, number][] = [
    [-w * 0.27, h * 0.55, d / 2 + 0.005],
    [w * 0.27, h * 0.55, d / 2 + 0.005],
  ];

  return (
    <group position={position} rotation-y={rotation}>
      <mesh position={[0, h / 2, 0]} material={wallMat} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* Roof + snow cap */}
      <mesh geometry={roofGeometry} position={[0, h, 0]} scale={[w * 1.18, h * 1.1, d * 1.12]} material={chimneyMat} castShadow />
      <mesh geometry={roofGeometry} position={[0, h + 0.05, 0]} scale={[w * 1.2, h * 1.08, d * 1.14]} material={snowMat} />
      {/* Chimney */}
      <mesh position={[w * 0.28, h + h * 0.42, -d * 0.15]} material={chimneyMat}>
        <boxGeometry args={[0.16, 0.42, 0.16]} />
      </mesh>
      <mesh position={[w * 0.28, h + h * 0.65, -d * 0.15]} material={snowMat}>
        <boxGeometry args={[0.2, 0.05, 0.2]} />
      </mesh>
      {/* Door */}
      <mesh position={[0, h * 0.24, d / 2 + 0.01]} material={doorMat}>
        <boxGeometry args={[w * 0.2, h * 0.48, 0.02]} />
      </mesh>
      {/* Windows with frames and halos */}
      {windows.map((p, i) => (
        <group key={i} position={p}>
          <mesh material={trimMat}>
            <boxGeometry args={[w * 0.22, h * 0.26, 0.02]} />
          </mesh>
          <mesh position={[0, 0, 0.012]} material={windowMat}>
            <planeGeometry args={[w * 0.18, h * 0.21]} />
          </mesh>
          <sprite position={[0, 0, 0.1]} scale={[w * 0.9, w * 0.9, 1]} material={glowMat} />
        </group>
      ))}
      {/* Snow drift at the base */}
      <mesh position={[0, 0.02, d / 2 + 0.12]} scale={[w * 0.6, 0.08, 0.22]} material={snowMat}>
        <sphereGeometry args={[1, 16, 8]} />
      </mesh>
    </group>
  );
}

/** Low-poly snowy pine for the village edges. */
export function Pine({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.05, 0.07, 0.3, 6]} />
        <meshStandardMaterial color="#3b2617" />
      </mesh>
      {[0, 1, 2].map((i) => (
        <group key={i} position={[0, 0.45 + i * 0.38, 0]}>
          <mesh material={pineMat} castShadow>
            <coneGeometry args={[0.55 - i * 0.14, 0.7, 7]} />
          </mesh>
          <mesh material={snowMat} position={[0, 0.12, 0]}>
            <coneGeometry args={[0.36 - i * 0.1, 0.42, 7]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Gently undulating snowfield. */
export function SnowGround({ size = 60, y = 0 }: { size?: number; y?: number }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(size, size, 80, 80);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const dist = Math.sqrt(x * x + z * z);
      const hills = Math.max(0, dist - 8) * 0.06;
      p.setY(i, Math.sin(x * 0.35) * 0.12 + Math.cos(z * 0.4 + x * 0.1) * 0.1 + hills * hills * 0.6);
    }
    g.computeVertexNormals();
    return g;
  }, [size]);
  return (
    <mesh geometry={geometry} position={[0, y, 0]} receiveShadow>
      <meshStandardMaterial color="#dfe6ea" roughness={0.97} />
    </mesh>
  );
}

/** Victorian lamp post with a warm halo. */
export function LampPost({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.025, 0.035, 1.2, 8]} />
        <meshStandardMaterial color="#1b1b1b" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.25, 0]}>
        <sphereGeometry args={[0.07, 12, 10]} />
        <meshBasicMaterial color={[3, 2.1, 1.1]} toneMapped={false} />
      </mesh>
      <sprite position={[0, 1.25, 0]} scale={[1.1, 1.1, 1]}>
        <spriteMaterial map={glowSprite()} color="#ffb85c" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight position={[0, 1.2, 0]} color="#ffb85c" intensity={1.6} distance={3} decay={2} />
    </group>
  );
}

interface VillageProps {
  lightRef?: ProgressRef;
  count?: number;
  radius?: number;
  seed?: number;
  lamps?: boolean;
}

/** A ring of cottages around a central square, with pines on the outskirts. */
export function Village({ lightRef, count = 9, radius = 4.2, seed = 5, lamps = true }: VillageProps) {
  const layout = useMemo(() => {
    const rand = seeded(seed);
    const houses = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + rand() * 0.25;
      const r = radius + (rand() - 0.5) * 1.2;
      return {
        position: [Math.sin(a) * r, 0, Math.cos(a) * r] as [number, number, number],
        rotation: a + Math.PI,
        size: [1.1 + rand() * 0.6, 0.8 + rand() * 0.5, 1 + rand() * 0.4] as [number, number, number],
        wall: WALL_COLORS[i % WALL_COLORS.length],
        litAt: (i + 1) / (count + 1),
      };
    });
    const pines = Array.from({ length: 26 }, () => {
      const a = rand() * Math.PI * 2;
      const r = radius + 2.2 + rand() * 5;
      return { position: [Math.sin(a) * r, 0, Math.cos(a) * r] as [number, number, number], scale: 0.8 + rand() * 1.1 };
    });
    return { houses, pines };
  }, [count, radius, seed]);

  return (
    <group>
      {layout.houses.map((h, i) => (
        <House key={i} {...h} lightRef={lightRef} />
      ))}
      {layout.pines.map((p, i) => (
        <Pine key={i} {...p} />
      ))}
      {lamps &&
        [0.6, 2.2, 3.8, 5.3].map((a, i) => (
          <LampPost key={i} position={[Math.sin(a) * (radius - 1.6), 0, Math.cos(a) * (radius - 1.6)]} />
        ))}
    </group>
  );
}

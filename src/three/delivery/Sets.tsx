import { forwardRef, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GiftBox } from '../components/GiftBox';
import { ChristmasTree } from '../components/ChristmasTree';
import { Village, Pine, SnowGround, LampPost } from '../components/Village';
import { glowSprite } from '../materials/glow';
import { colors } from '../../styles/tokens';
import { seeded } from '../../utils/math';

/* ---------------------------------------------------------- textures ---- */
let floorTex: THREE.Texture | null = null;
function woodFloor() {
  if (floorTex) return floorTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  const tones = ['#5a3824', '#62402a', '#523220', '#6a4630'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = tones[i % tones.length];
    g.fillRect(0, i * 64, 512, 62);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, i * 64 + 62, 512, 2);
    for (let k = 0; k < 40; k++) {
      g.strokeStyle = `rgba(30,15,5,${0.06 + Math.random() * 0.08})`;
      g.beginPath();
      const y = i * 64 + Math.random() * 62;
      g.moveTo(0, y);
      g.bezierCurveTo(170, y + 4, 340, y - 4, 512, y + 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(((i * 197) % 512) | 0, i * 64, 2, 62);
  }
  floorTex = new THREE.CanvasTexture(c);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(3, 3);
  return floorTex;
}

const wood = new THREE.MeshStandardMaterial({ color: '#6b4228', roughness: 0.75 });
const darkWood = new THREE.MeshStandardMaterial({ color: '#3e2416', roughness: 0.8 });
const wall = new THREE.MeshStandardMaterial({ color: '#7a3b30', roughness: 0.9 });
const wainscot = new THREE.MeshStandardMaterial({ color: '#3f2419', roughness: 0.85 });
const brass = new THREE.MeshStandardMaterial({ color: colors.gold, metalness: 1, roughness: 0.3 });

/* --------------------------------------------------------- workshop ---- */
export interface WorkshopRefs {
  doorL: THREE.Group | null;
  doorR: THREE.Group | null;
  coldLight: THREE.SpotLight | null;
}

/** Santa's cosy workshop: plank floor, workbench, shelves of gifts, a little tree and a double door to the snow. */
export function Workshop({ refs }: { refs: WorkshopRefs }) {
  const fire = useRef<THREE.PointLight>(null);
  const garland = useRef<THREE.InstancedMesh>(null);
  const N = 46;
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1);
      const x = -4.6 + f * 9.2;
      const sag = Math.abs(Math.sin(f * Math.PI * 4)) * 0.35;
      o.position.set(x, 3.45 - sag, -4.38);
      o.updateMatrix();
      garland.current!.setMatrixAt(i, o.matrix);
      garland.current!.setColorAt(i, new THREE.Color(i % 3 === 0 ? '#ff6b5b' : '#ffc977').multiplyScalar(3));
    }
    garland.current!.instanceMatrix.needsUpdate = true;
  }, []);
  useFrame(({ clock }) => {
    if (fire.current) fire.current.intensity = 6 + Math.sin(clock.elapsedTime * 7) * 0.8 + Math.sin(clock.elapsedTime * 13) * 0.5;
  });

  return (
    <group>
      {/* Floor and walls */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[11, 11]} />
        <meshStandardMaterial map={woodFloor()} roughness={0.7} />
      </mesh>
      <mesh position={[0, 2.2, -4.5]} material={wall}>
        <planeGeometry args={[11, 4.4]} />
      </mesh>
      <mesh position={[-5, 2.2, 0]} rotation-y={Math.PI / 2} material={wall}>
        <planeGeometry args={[11, 4.4]} />
      </mesh>
      <mesh position={[5, 2.2, 0]} rotation-y={-Math.PI / 2} material={wall}>
        <planeGeometry args={[11, 4.4]} />
      </mesh>
      <mesh position={[0, 0.5, -4.48]} material={wainscot}>
        <planeGeometry args={[11, 1]} />
      </mesh>

      {/* Double door; the opening shows the snowy night beyond */}
      <mesh position={[0, 1.45, -4.6]}>
        <planeGeometry args={[2.3, 2.9]} />
        <meshBasicMaterial color="#1b3550" />
      </mesh>
      <sprite position={[0, 1.4, -4.7]} scale={[3.4, 3.4, 1]}>
        <spriteMaterial map={glowSprite()} color="#8fb8ff" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh position={[0, 2.97, -4.45]} material={darkWood}>
        <boxGeometry args={[2.6, 0.16, 0.16]} />
      </mesh>
      {([-1, 1] as const).map((s) => (
        <group key={s} ref={(g) => (s < 0 ? (refs.doorL = g) : (refs.doorR = g))} position={[s * 1.15, 0, -4.45]}>
          <mesh position={[-s * 0.575, 1.45, 0]} material={wood}>
            <boxGeometry args={[1.15, 2.9, 0.08]} />
          </mesh>
          {[0.75, 2.0].map((y) => (
            <mesh key={y} position={[-s * 0.575, y, 0.05]} material={darkWood}>
              <boxGeometry args={[0.85, 0.9, 0.03]} />
            </mesh>
          ))}
          <mesh position={[-s * 1.0, 1.4, 0.08]} material={brass}>
            <sphereGeometry args={[0.05, 12, 10]} />
          </mesh>
        </group>
      ))}
      <spotLight ref={(l) => (refs.coldLight = l)} position={[0, 2.4, -6]} angle={0.6} penumbra={0.8} intensity={0} distance={14} color="#9cc0ff" target-position={[0, 0, 0]} />

      {/* Window with moonlit snow */}
      <group position={[-4.97, 2.1, -1.2]} rotation-y={Math.PI / 2}>
        <mesh>
          <planeGeometry args={[1.6, 1.3]} />
          <meshBasicMaterial color="#26476a" />
        </mesh>
        <mesh position={[0, 0, 0.02]} material={darkWood}>
          <boxGeometry args={[0.06, 1.3, 0.04]} />
        </mesh>
        <mesh position={[0, 0, 0.02]} material={darkWood}>
          <boxGeometry args={[1.6, 0.06, 0.04]} />
        </mesh>
        <mesh position={[0, -0.7, 0.06]} material={darkWood}>
          <boxGeometry args={[1.8, 0.1, 0.18]} />
        </mesh>
      </group>
      <pointLight position={[-4.3, 2.2, -1.2]} color="#8fb4ff" intensity={2.5} distance={5} />

      {/* Garland of fairy lights on the back wall */}
      <instancedMesh ref={garland} args={[undefined, undefined, N]}>
        <sphereGeometry args={[0.045, 10, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* Workbench */}
      <group>
        <mesh position={[0, 0.95, 0]} material={wood} castShadow receiveShadow>
          <boxGeometry args={[2.8, 0.1, 1.4]} />
        </mesh>
        {[
          [-1.25, -0.6],
          [1.25, -0.6],
          [-1.25, 0.6],
          [1.25, 0.6],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 0.45, z]} material={darkWood}>
            <boxGeometry args={[0.12, 0.9, 0.12]} />
          </mesh>
        ))}
        {/* Spools of ribbon and a pair of scissors for set dressing */}
        <mesh position={[-1.05, 1.06, -0.4]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.12, 0.12, 0.1, 24]} />
          <meshStandardMaterial color={colors.red} roughness={0.5} />
        </mesh>
        <mesh position={[-0.8, 1.06, -0.48]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.1, 0.1, 0.09, 24]} />
          <meshStandardMaterial color={colors.goldBright} metalness={0.7} roughness={0.3} />
        </mesh>
      </group>

      {/* Hanging lamp over the bench */}
      <group position={[0, 3.1, 0.1]}>
        <mesh position={[0, 0.6, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 1.2, 6]} />
          <meshStandardMaterial color="#222" />
        </mesh>
        <mesh>
          <coneGeometry args={[0.45, 0.35, 32, 1, true]} />
          <meshStandardMaterial color="#1d3a2e" side={THREE.DoubleSide} roughness={0.5} metalness={0.4} />
        </mesh>
        <mesh position={[0, -0.12, 0]}>
          <sphereGeometry args={[0.1, 16, 12]} />
          <meshBasicMaterial color={new THREE.Color(3, 2.2, 1.2)} toneMapped={false} />
        </mesh>
        <pointLight position={[0, -0.3, 0]} color="#ffcf8a" intensity={14} distance={9} decay={1.6} castShadow />
      </group>

      {/* Shelves of wrapped gifts on the right wall */}
      <group position={[4.75, 0, -1.6]} rotation-y={-Math.PI / 2}>
        {[1.3, 2.3].map((y) => (
          <mesh key={y} position={[0, y, 0.18]} material={darkWood}>
            <boxGeometry args={[2.6, 0.06, 0.42]} />
          </mesh>
        ))}
        <GiftBox position={[-0.8, 1.49, 0.2]} scale={0.22} wrap={colors.green} innerGlow={false} />
        <GiftBox position={[-0.25, 1.47, 0.2]} scale={0.2} wrap={colors.cream} ribbon={colors.red} innerGlow={false} />
        <GiftBox position={[0.6, 2.5, 0.2]} scale={0.24} innerGlow={false} />
        <GiftBox position={[0.05, 2.47, 0.2]} scale={0.18} wrap="#C29A5B" ribbon={colors.red} innerGlow={false} />
      </group>

      {/* Fireplace glow from the side */}
      <pointLight ref={fire} position={[4.2, 0.6, 2.2]} color="#ff8a3d" intensity={6} distance={7} />

      <ChristmasTree height={2.6} radius={0.95} position={[-3.6, 0.1, -3.2]} seed={14} />
    </group>
  );
}

/* --------------------------------------------------------- the house ---- */
export interface HouseRefs {
  bell: THREE.MeshStandardMaterial | null;
  doorGlow: THREE.MeshStandardMaterial | null;
  porchLight: THREE.PointLight | null;
}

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

/** The recipient's cottage: porch, wreath on the door, a brass doorbell and warm windows. */
export const RecipientHouse = forwardRef<THREE.Group, { refs: HouseRefs }>(function RecipientHouse({ refs }, ref) {
  const walls = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e6d6ba', roughness: 0.9 }), []);
  const trim = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f6efe2', roughness: 0.8 }), []);
  const roof = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7e1d23', roughness: 0.8 }), []);
  const snow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f1f4f6', roughness: 0.95 }), []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a1d10', emissive: '#ffb04a', emissiveIntensity: 2.4 }), []);
  const garlandRef = useRef<THREE.InstancedMesh>(null);
  const G = 30;
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const rand = seeded(5);
    for (let i = 0; i < G; i++) {
      const f = i / (G - 1);
      o.position.set(-2.1 + f * 4.2, 3.0 - Math.abs(Math.sin(f * Math.PI * 3)) * 0.18, 2.12);
      o.updateMatrix();
      garlandRef.current!.setMatrixAt(i, o.matrix);
      garlandRef.current!.setColorAt(i, new THREE.Color(rand() > 0.7 ? '#ff6b5b' : '#ffc977').multiplyScalar(3));
    }
    garlandRef.current!.instanceMatrix.needsUpdate = true;
  }, []);

  const windows: [number, number][] = [
    [-1.35, 1.55],
    [1.35, 1.55],
  ];

  return (
    <group ref={ref}>
      <mesh position={[0, 1.55, 0]} material={walls} castShadow receiveShadow>
        <boxGeometry args={[4.2, 3.1, 4]} />
      </mesh>
      <mesh geometry={roofGeometry} position={[0, 3.1, 0]} scale={[5, 2.2, 4.6]} material={roof} castShadow />
      <mesh geometry={roofGeometry} position={[0, 3.2, 0]} scale={[5.05, 2.15, 4.65]} material={snow} />
      <mesh position={[1.2, 4.3, -0.6]} material={roof}>
        <boxGeometry args={[0.45, 1.2, 0.45]} />
      </mesh>
      <mesh position={[1.2, 4.93, -0.6]} material={snow}>
        <boxGeometry args={[0.55, 0.1, 0.55]} />
      </mesh>
      {/* Windows */}
      {windows.map(([x, y]) => (
        <group key={x} position={[x, y, 2.01]}>
          <mesh material={trim}>
            <boxGeometry args={[0.9, 1.0, 0.06]} />
          </mesh>
          <mesh position={[0, 0, 0.035]} material={glass}>
            <planeGeometry args={[0.72, 0.82]} />
          </mesh>
          <mesh position={[0, 0, 0.05]} material={trim}>
            <boxGeometry args={[0.05, 0.82, 0.02]} />
          </mesh>
          <mesh position={[0, 0, 0.05]} material={trim}>
            <boxGeometry args={[0.72, 0.05, 0.02]} />
          </mesh>
          <mesh position={[0, -0.56, 0.12]} material={snow}>
            <boxGeometry args={[1.0, 0.08, 0.22]} />
          </mesh>
          <sprite position={[0, 0, 0.3]} scale={[2, 2, 1]}>
            <spriteMaterial map={glowSprite()} color="#ffae4a" transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
      {/* Porch and steps */}
      <mesh position={[0, 0.15, 2.55]} material={trim} receiveShadow>
        <boxGeometry args={[2.4, 0.3, 1.1]} />
      </mesh>
      <mesh position={[0, 0.07, 3.25]} material={trim}>
        <boxGeometry args={[1.6, 0.14, 0.4]} />
      </mesh>
      <mesh position={[0, 0.32, 2.75]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.1, 0.6]} />
        <meshStandardMaterial color="#5e1a1e" roughness={1} />
      </mesh>
      {/* Door */}
      <group position={[0, 0.3, 2.02]}>
        <mesh position={[0, 1.05, 0]} material={trim}>
          <boxGeometry args={[1.2, 2.25, 0.06]} />
        </mesh>
        <mesh position={[0, 1.02, 0.04]}>
          <boxGeometry args={[0.98, 2.05, 0.05]} />
          <meshStandardMaterial color="#1d3a2e" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.7, 0.07]}>
          <planeGeometry args={[0.5, 0.3]} />
          <meshStandardMaterial ref={(mt) => (refs.doorGlow = mt)} color="#2a1d10" emissive="#ffb04a" emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0.36, 1.0, 0.09]} material={brass}>
          <sphereGeometry args={[0.04, 12, 10]} />
        </mesh>
        {/* Wreath */}
        <mesh position={[0, 1.25, 0.1]}>
          <torusGeometry args={[0.24, 0.07, 12, 32]} />
          <meshStandardMaterial color="#1f5a36" roughness={0.9} />
        </mesh>
        <mesh position={[0, 1.02, 0.14]}>
          <sphereGeometry args={[0.06, 12, 10]} />
          <meshStandardMaterial color={colors.red} roughness={0.5} />
        </mesh>
      </group>
      {/* Doorbell (left of the door) */}
      <group position={[-0.78, 1.35, 2.03]}>
        <mesh material={brass}>
          <cylinderGeometry args={[0.07, 0.07, 0.03, 20]} />
        </mesh>
        <mesh position={[0, 0, 0.03]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.035, 0.035, 0.03, 20]} />
          <meshStandardMaterial ref={(mt) => (refs.bell = mt)} color="#fff1d0" emissive="#ffc56b" emissiveIntensity={0.4} />
        </mesh>
      </group>
      {/* Porch lantern */}
      <group position={[0.9, 2.45, 2.15]}>
        <mesh>
          <boxGeometry args={[0.16, 0.24, 0.16]} />
          <meshBasicMaterial color={new THREE.Color(1.5, 1.1, 0.6)} toneMapped={false} />
        </mesh>
        <sprite scale={[0.9, 0.9, 1]}>
          <spriteMaterial map={glowSprite()} color="#ffb85c" transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <pointLight ref={(l) => (refs.porchLight = l)} color="#ffb85c" intensity={2.2} distance={4.5} decay={1.8} />
      </group>
      <instancedMesh ref={garlandRef} args={[undefined, undefined, G]}>
        <sphereGeometry args={[0.04, 10, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* Snowy shrubs */}
      {[-1.7, 1.7].map((x) => (
        <mesh key={x} position={[x, 0.3, 2.4]} scale={[0.6, 0.4, 0.45]} material={snow}>
          <sphereGeometry args={[1, 16, 12]} />
        </mesh>
      ))}
    </group>
  );
});

/** Exterior: snowy lane, a ring of neighbouring cottages, pines, lamp posts, moon and stars. */
export function Street() {
  const stars = useMemo(() => {
    const rand = seeded(9);
    const n = 700;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = rand() * Math.PI * 2;
      const ph = rand() * Math.PI * 0.42;
      pos.set([Math.cos(th) * Math.sin(ph) * 90, Math.cos(ph) * 80 + 5, Math.sin(th) * Math.sin(ph) * 90], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  const pines = useMemo(() => {
    const rand = seeded(44);
    return Array.from({ length: 34 }, () => {
      const a = rand() * Math.PI * 2;
      const r = 24 + rand() * 14;
      return { position: [Math.sin(a) * r, 0, Math.cos(a) * r] as [number, number, number], scale: 1.4 + rand() * 1.6 };
    });
  }, []);
  return (
    <group>
      <SnowGround size={140} />
      <group position={[0, 0, -2]}>
        <Village count={10} radius={17} seed={7} lamps={false} />
      </group>
      {pines.map((p, i) => (
        <Pine key={i} {...p} />
      ))}
      <LampPost position={[-2.2, 0, 5.2]} />
      <LampPost position={[2.6, 0, 6.8]} />
      <group position={[-14, 26, -60]}>
        <mesh>
          <circleGeometry args={[5, 64]} />
          <meshBasicMaterial color={new THREE.Color(0.98, 0.93, 0.8)} toneMapped={false} fog={false} />
        </mesh>
        <sprite scale={[30, 30, 1]} position={[0, 0, -0.5]}>
          <spriteMaterial map={glowSprite()} color="#f4e6c4" transparent opacity={0.25} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
        </sprite>
      </group>
      <points geometry={stars}>
        <pointsMaterial color="#fff6e0" size={0.3} sizeAttenuation transparent opacity={0.8} depthWrite={false} fog={false} />
      </points>
      <directionalLight position={[-14, 26, -60]} intensity={0.9} color="#cfe0ff" />
    </group>
  );
}

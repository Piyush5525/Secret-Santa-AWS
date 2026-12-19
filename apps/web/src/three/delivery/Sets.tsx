import { forwardRef, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GiftBox } from '../components/GiftBox';
import { ChristmasTree } from '../components/ChristmasTree';
import { Village, SnowGround, LampPost } from '../components/Village';
import { PoolLight, type PoolLightHandle } from '../components/LightPool';
import { TreeCards } from '../components/TreeCards';
import { brickMat, woodMat, plasterMat, slateMat, snowMat, stoneMat, trimMat, windowMat, tex, contactShadowMat } from '../materials/realistic';
import { RoundedBox } from '@react-three/drei';
import { glowSprite } from '../materials/glow';
import { colors } from '../../styles/tokens';
import { seeded } from '../../utils/math';

const wood = woodMat('#b98a62', [2, 1], 0.6);
const darkWood = woodMat('#6a4630', [1, 1], 0.7);
const wall = brickMat([11, 4.4], 0.32);
const sideWall = brickMat([11, 4.4], 0.32);
const wainscot = woodMat('#7b5236', [11, 1], 0.7);
const brass = new THREE.MeshStandardMaterial({ color: colors.gold, metalness: 1, roughness: 0.3 });

/* --------------------------------------------------------- workshop ---- */
export interface WorkshopRefs {
  doorL: THREE.Group | null;
  doorR: THREE.Group | null;
  coldLight: THREE.SpotLight | null;
}

/** Santa's cosy workshop: plank floor, workbench, shelves of gifts, a little tree and a double door to the snow. */
export function Workshop({ refs }: { refs: WorkshopRefs }) {
  const fire = useRef<PoolLightHandle>(null);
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
        <primitive object={woodMat('#a07850', [11, 11], 0.55)} attach="material" />
      </mesh>
      {/* Back wall, built around a real doorway so Santa walks in through the doors */}
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * 3.325, 2.2, -4.5]} material={wall}>
          <planeGeometry args={[4.35, 4.4]} />
        </mesh>
      ))}
      <mesh position={[0, 3.65, -4.5]} material={wall}>
        <planeGeometry args={[2.3, 1.5]} />
      </mesh>
      <mesh position={[-5, 2.2, 0]} rotation-y={Math.PI / 2} material={sideWall}>
        <planeGeometry args={[11, 4.4]} />
      </mesh>
      <mesh position={[5, 2.2, 0]} rotation-y={-Math.PI / 2} material={sideWall}>
        <planeGeometry args={[11, 4.4]} />
      </mesh>
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * 3.325, 0.5, -4.48]} material={wainscot}>
          <planeGeometry args={[4.35, 1]} />
        </mesh>
      ))}

      {/* Outside the doors: a snowy yard under a night sky (Santa comes in from here) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, -10]} material={snowMat(4)}>
        <planeGeometry args={[14, 11]} />
      </mesh>
      <mesh position={[0, 4, -15]}>
        <planeGeometry args={[30, 10]} />
        <meshBasicMaterial color="#13263d" fog={false} />
      </mesh>
      <TreeCards items={[{ position: [-3.2, 0, -11], scale: 1.5 }, { position: [2.8, 0, -12.5], scale: 1.8 }, { position: [5.5, 0, -10], scale: 1.3 }, { position: [-6, 0, -13], scale: 2 }]} tint="#8aa0c0" />
      {/* door frame */}
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * 1.22, 1.45, -4.47]} material={darkWood}>
          <boxGeometry args={[0.14, 2.95, 0.16]} />
        </mesh>
      ))}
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
      <PoolLight position={[-4.3, 2.2, -1.2]} color="#8fb4ff" intensity={2.5} distance={5} />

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
        <PoolLight position={[0, -0.3, 0]} color="#ffcf8a" intensity={14} distance={9} decay={1.6} />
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
      <PoolLight ref={fire} position={[4.2, 0.6, 2.2]} color="#ff8a3d" intensity={6} distance={7} />

      <ChristmasTree height={2.6} radius={0.95} position={[-3.6, 0.1, -3.2]} seed={14} />
    </group>
  );
}

/* --------------------------------------------------------- the house ---- */
export interface HouseRefs {
  bell: THREE.MeshStandardMaterial | null;
  doorGlow: THREE.MeshStandardMaterial | null;
  porchLight: PoolLightHandle | null;
}

/** Front/back gable infill (ridge runs front to back). */
const gable = (() => {
  const s = new THREE.Shape();
  s.moveTo(-2.1, 0);
  s.lineTo(2.1, 0);
  s.lineTo(0, 1.15);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false });
  g.translate(0, 0, -2);
  return g;
})();
const ROOF_A = Math.atan2(1.15, 2.1);
const ROOF_LEN = (2.1 + 0.35) / Math.cos(ROOF_A);

/** The recipient's cottage: porch, wreath on the door, a brass doorbell and warm windows. */
export const RecipientHouse = forwardRef<THREE.Group, { refs: HouseRefs }>(function RecipientHouse({ refs }, ref) {
  const walls = plasterMat('#e9dfcc', [4.2, 3.1]);
  const trim = trimMat('#f3ecdf');
  const roof = slateMat([ROOF_LEN, 4.6]);
  const snow = snowMat(1);
  const glass = useMemo(() => windowMat(0.9), []);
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
      <mesh position={[0, 0.12, 0]} material={stoneMat()}>
        <boxGeometry args={[4.3, 0.24, 4.1]} />
      </mesh>
      <mesh position={[0, 1.67, 0]} material={walls}>
        <boxGeometry args={[4.2, 2.86, 4]} />
      </mesh>
      <mesh geometry={gable} position={[0, 3.1, 0]} material={walls} />
      {[1, -1].map((s) => (
        <group key={s} position={[s * Math.cos(ROOF_A) * (ROOF_LEN / 2), 3.1 + 1.15 - Math.sin(ROOF_A) * (ROOF_LEN / 2), 0]} rotation-z={-s * ROOF_A}>
          <mesh material={roof} position={[0, 0.05, 0]}>
            <boxGeometry args={[ROOF_LEN, 0.1, 4.7]} />
          </mesh>
          <RoundedBox args={[ROOF_LEN + 0.04, 0.14, 4.76]} radius={0.06} smoothness={3} position={[0, 0.16, 0]} material={snowMat(3)} />
        </group>
      ))}
      <mesh position={[1.2, 4.25, -0.6]} material={brickMat([0.5, 1.2], 0.6)}>
        <boxGeometry args={[0.45, 1.3, 0.45]} />
      </mesh>
      <mesh position={[1.2, 4.93, -0.6]} material={stoneMat()}>
        <boxGeometry args={[0.55, 0.08, 0.55]} />
      </mesh>
      <RoundedBox args={[0.52, 0.1, 0.52]} radius={0.04} smoothness={2} position={[1.2, 5.01, -0.6]} material={snow} />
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
          <mesh position={[0, -0.54, 0.1]} material={stoneMat()}>
            <boxGeometry args={[1.0, 0.07, 0.2]} />
          </mesh>
          <RoundedBox args={[0.96, 0.06, 0.18]} radius={0.025} smoothness={2} position={[0, -0.48, 0.11]} material={snow} />
          <sprite position={[0, 0, 0.3]} scale={[2, 2, 1]}>
            <spriteMaterial map={glowSprite()} color="#ffae4a" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
      {/* Porch and steps */}
      <mesh position={[0, 0.15, 2.55]} material={stoneMat()}>
        <boxGeometry args={[2.4, 0.3, 1.1]} />
      </mesh>
      <mesh position={[0, 0.07, 3.25]} material={stoneMat()}>
        <boxGeometry args={[1.6, 0.14, 0.4]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 1.2]} scale={[8.5, 8, 1]} material={contactShadowMat()}>
        <planeGeometry args={[1, 1]} />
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
        <mesh position={[0, 1.02, 0.04]} material={woodMat('#2a4a3a', [0.7, 1.4], 0.45)}>
          <boxGeometry args={[0.98, 2.05, 0.05]} />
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
        <PoolLight
          ref={(l) => {
            refs.porchLight = l;
          }}
          color="#ffb85c"
          intensity={2.2}
          distance={4.5}
          decay={1.8}
        />
      </group>
      <instancedMesh ref={garlandRef} args={[undefined, undefined, G]}>
        <sphereGeometry args={[0.04, 10, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* Snow-dusted spruces either side of the porch (kept clear of Santa's path) */}
      <TreeCards items={[{ position: [-2.55, 0, 2.5], scale: 0.62 }, { position: [2.6, 0, 2.3], scale: 0.55 }]} />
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
        <Village count={10} radius={17} seed={7} lamps={false} exclude={(x, z) => z > 4 && Math.abs(x) < 16} />
      </group>
      <TreeCards items={pines} />
      <LampPost position={[-2.2, 0, 5.2]} />
      <group position={[-14, 26, -60]}>
        {/* Always faces the camera, so the moon never turns into a dark sliver from the sleigh's angle */}
        <sprite scale={[10.4, 10.4, 1]}>
          <spriteMaterial map={tex('moon.webp')} color={new THREE.Color(1.15, 1.1, 1)} transparent depthWrite={false} toneMapped={false} fog={false} />
        </sprite>
        <sprite scale={[30, 30, 1]} position={[0, 0, -0.5]}>
          <spriteMaterial map={glowSprite()} color="#f4e6c4" transparent opacity={0.25} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
        </sprite>
      </group>
      <points geometry={stars}>
        <pointsMaterial color="#fff6e0" size={0.3} sizeAttenuation transparent opacity={0.8} depthWrite={false} fog={false} />
      </points>
      <directionalLight name="moonlight" position={[-14, 26, -60]} intensity={0.9} color="#cfe0ff" />
    </group>
  );
}

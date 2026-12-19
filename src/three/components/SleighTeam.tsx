import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { colors } from '../../styles/tokens';

/* ---------- materials ---------- */
const m = {
  suit: new THREE.MeshPhysicalMaterial({ color: '#a3242b', roughness: 0.75, sheen: 1, sheenColor: new THREE.Color('#ff8a8a'), sheenRoughness: 0.6 }),
  fur: new THREE.MeshStandardMaterial({ color: '#f5f1ea', roughness: 1 }),
  skin: new THREE.MeshStandardMaterial({ color: '#e7b49a', roughness: 0.7 }),
  belt: new THREE.MeshStandardMaterial({ color: '#1a1412', roughness: 0.4, metalness: 0.2 }),
  buckle: new THREE.MeshStandardMaterial({ color: colors.gold, metalness: 1, roughness: 0.25 }),
  boot: new THREE.MeshStandardMaterial({ color: '#141010', roughness: 0.5 }),
  hide: new THREE.MeshStandardMaterial({ color: '#6e4a30', roughness: 0.85 }),
  hideLight: new THREE.MeshStandardMaterial({ color: '#b89272', roughness: 0.9 }),
  antler: new THREE.MeshStandardMaterial({ color: '#d9c7a6', roughness: 0.8 }),
  hoof: new THREE.MeshStandardMaterial({ color: '#241a14', roughness: 0.6 }),
  nose: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.5, 0.4), toneMapped: false }),
  noseDark: new THREE.MeshStandardMaterial({ color: '#1a1210' }),
  sleigh: new THREE.MeshPhysicalMaterial({ color: '#8f1d24', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }),
  gold: new THREE.MeshPhysicalMaterial({ color: colors.gold, metalness: 1, roughness: 0.22 }),
  seat: new THREE.MeshStandardMaterial({ color: '#1d3a2e', roughness: 0.8 }),
  harness: new THREE.MeshStandardMaterial({ color: '#3a1d14', roughness: 0.6 }),
  sack: new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 1 }),
};

/** Stylised-realistic Santa built from primitives — reads well at the distances he appears. */
export function Santa({ wave = false }: { wave?: boolean }) {
  const arm = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (wave && arm.current) arm.current.rotation.z = 2.4 + Math.sin(clock.elapsedTime * 7) * 0.35;
  });
  return (
    <group>
      {/* Body */}
      <mesh material={m.suit} position={[0, 0.55, 0]} scale={[0.36, 0.42, 0.32]} castShadow>
        <sphereGeometry args={[1, 32, 24]} />
      </mesh>
      <mesh material={m.fur} position={[0, 0.55, 0.3]} scale={[0.06, 0.4, 0.04]}>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>
      <mesh material={m.belt} position={[0, 0.48, 0]} rotation-x={Math.PI / 2} scale={[1, 0.9, 1]}>
        <torusGeometry args={[0.345, 0.045, 10, 40]} />
      </mesh>
      <mesh material={m.buckle} position={[0, 0.48, 0.33]}>
        <boxGeometry args={[0.12, 0.09, 0.03]} />
      </mesh>
      {/* Hem */}
      <mesh material={m.fur} position={[0, 0.22, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.27, 0.06, 10, 32]} />
      </mesh>
      {/* Head */}
      <mesh material={m.skin} position={[0, 1.07, 0]}>
        <sphereGeometry args={[0.17, 28, 20]} />
      </mesh>
      <mesh material={m.skin} position={[0, 1.06, 0.17]}>
        <sphereGeometry args={[0.035, 12, 10]} />
      </mesh>
      {/* Beard & moustache */}
      <mesh material={m.fur} position={[0, 0.93, 0.08]} scale={[0.19, 0.22, 0.15]}>
        <sphereGeometry args={[1, 24, 18]} />
      </mesh>
      <mesh material={m.fur} position={[-0.06, 1.02, 0.16]} rotation-z={0.5} scale={[0.07, 0.03, 0.03]}>
        <sphereGeometry args={[1, 12, 8]} />
      </mesh>
      <mesh material={m.fur} position={[0.06, 1.02, 0.16]} rotation-z={-0.5} scale={[0.07, 0.03, 0.03]}>
        <sphereGeometry args={[1, 12, 8]} />
      </mesh>
      {/* Hat */}
      <mesh material={m.fur} position={[0, 1.18, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.16, 0.045, 10, 32]} />
      </mesh>
      <mesh material={m.suit} position={[0.04, 1.34, -0.03]} rotation={[-0.25, 0, -0.35]}>
        <coneGeometry args={[0.16, 0.38, 24]} />
      </mesh>
      <mesh material={m.fur} position={[0.13, 1.48, -0.1]}>
        <sphereGeometry args={[0.055, 14, 10]} />
      </mesh>
      {/* Arms */}
      <group position={[-0.33, 0.78, 0]} rotation-z={-0.5}>
        <mesh material={m.suit} position={[0, -0.18, 0]}>
          <capsuleGeometry args={[0.075, 0.28, 6, 12]} />
        </mesh>
        <mesh material={m.fur} position={[0, -0.36, 0]}>
          <sphereGeometry args={[0.08, 12, 10]} />
        </mesh>
      </group>
      <group ref={arm} position={[0.33, 0.78, 0]} rotation-z={wave ? 2.4 : 0.5}>
        <mesh material={m.suit} position={[0, -0.18, 0]}>
          <capsuleGeometry args={[0.075, 0.28, 6, 12]} />
        </mesh>
        <mesh material={m.fur} position={[0, -0.36, 0]}>
          <sphereGeometry args={[0.08, 12, 10]} />
        </mesh>
      </group>
      {/* Legs & boots */}
      {[-0.13, 0.13].map((x) => (
        <group key={x} position={[x, 0.1, 0.05]}>
          <mesh material={m.suit}>
            <capsuleGeometry args={[0.08, 0.15, 6, 12]} />
          </mesh>
          <mesh material={m.boot} position={[0, -0.12, 0.05]} scale={[1, 0.7, 1.4]}>
            <sphereGeometry args={[0.09, 12, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Reindeer with a galloping leg cycle. */
export function Reindeer({ phase = 0, leader = false, gallop = 1 }: { phase?: number; leader?: boolean; gallop?: number }) {
  const legs = useRef<THREE.Group[]>([]);
  const head = useRef<THREE.Group>(null);
  const antler = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.05, 0.15, -0.05),
      new THREE.Vector3(0.12, 0.3, -0.12),
      new THREE.Vector3(0.1, 0.42, -0.2),
    ]);
    const tine = new THREE.CatmullRomCurve3([new THREE.Vector3(0.06, 0.18, -0.06), new THREE.Vector3(0.02, 0.3, 0.02)]);
    return { main: new THREE.TubeGeometry(curve, 16, 0.018, 6), tine: new THREE.TubeGeometry(tine, 6, 0.013, 6) };
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 7 * gallop + phase;
    legs.current.forEach((l, i) => {
      if (!l) return;
      const off = i < 2 ? 0 : Math.PI;
      l.rotation.x = Math.sin(t + off + (i % 2) * 0.5) * 0.75 * gallop;
    });
    if (head.current) head.current.rotation.x = Math.sin(t) * 0.08;
  });

  const legPos: [number, number, number][] = [
    [-0.12, 0, 0.32],
    [0.12, 0, 0.32],
    [-0.12, 0, -0.3],
    [0.12, 0, -0.3],
  ];

  return (
    <group>
      <mesh material={m.hide} position={[0, 0.62, 0]} rotation-x={Math.PI / 2} castShadow>
        <capsuleGeometry args={[0.2, 0.62, 8, 16]} />
      </mesh>
      <mesh material={m.hideLight} position={[0, 0.5, 0.05]} rotation-x={Math.PI / 2} scale={[0.85, 1, 0.7]}>
        <capsuleGeometry args={[0.16, 0.5, 6, 12]} />
      </mesh>
      {/* Tail */}
      <mesh material={m.hideLight} position={[0, 0.72, -0.5]}>
        <sphereGeometry args={[0.06, 10, 8]} />
      </mesh>
      {/* Neck + head */}
      <group ref={head} position={[0, 0.78, 0.42]}>
        <mesh material={m.hide} rotation-x={-0.6} position={[0, 0.12, 0.05]}>
          <capsuleGeometry args={[0.1, 0.25, 6, 12]} />
        </mesh>
        <mesh material={m.hide} position={[0, 0.3, 0.16]} rotation-x={0.35} scale={[1, 0.9, 1.5]}>
          <sphereGeometry args={[0.11, 18, 14]} />
        </mesh>
        <mesh material={leader ? m.nose : m.noseDark} position={[0, 0.27, 0.33]}>
          <sphereGeometry args={[leader ? 0.045 : 0.03, 14, 10]} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh material={m.hide} position={[s * 0.1, 0.38, 0.1]} rotation-z={s * -0.9} scale={[0.5, 1, 0.3]}>
              <sphereGeometry args={[0.07, 10, 8]} />
            </mesh>
            <group position={[s * 0.05, 0.4, 0.1]} scale={[s, 1, 1]}>
              <mesh geometry={antler.main} material={m.antler} />
              <mesh geometry={antler.tine} material={m.antler} />
            </group>
          </group>
        ))}
      </group>
      {/* Legs */}
      {legPos.map((p, i) => (
        <group
          key={i}
          position={[p[0], 0.5, p[2]]}
          ref={(el) => {
            if (el) legs.current[i] = el;
          }}
        >
          <mesh material={m.hide} position={[0, -0.22, 0]}>
            <cylinderGeometry args={[0.04, 0.03, 0.44, 8]} />
          </mesh>
          <mesh material={m.hoof} position={[0, -0.45, 0]}>
            <cylinderGeometry args={[0.035, 0.04, 0.05, 8]} />
          </mesh>
        </group>
      ))}
      {/* Harness */}
      <mesh material={m.harness} position={[0, 0.62, 0.1]} rotation-y={Math.PI / 2}>
        <torusGeometry args={[0.21, 0.025, 8, 24]} />
      </mesh>
      <mesh material={m.buckle} position={[0, 0.84, 0.1]}>
        <sphereGeometry args={[0.035, 10, 8]} />
      </mesh>
    </group>
  );
}

/** Curled-runner sleigh with a gift sack. */
export function Sleigh({ withSanta = true, withSack = true }: { withSanta?: boolean; withSack?: boolean }) {
  const body = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.9, 0.15);
    s.lineTo(0.55, 0.15);
    s.quadraticCurveTo(0.85, 0.2, 0.9, 0.55);
    s.quadraticCurveTo(0.92, 0.75, 0.75, 0.72);
    s.lineTo(0.55, 0.6);
    s.lineTo(-0.5, 0.6);
    s.quadraticCurveTo(-0.7, 1.05, -1.0, 1.0);
    s.quadraticCurveTo(-1.15, 0.85, -0.9, 0.15);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3 });
    g.translate(0, 0, -0.45);
    g.rotateY(-Math.PI / 2); // shape +x (low front curl) → world +z, toward the reindeer
    return g;
  }, []);
  const runner = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.2, -1.0),
      new THREE.Vector3(0, 0, -0.8),
      new THREE.Vector3(0, 0, 0.7),
      new THREE.Vector3(0, 0.12, 1.15),
      new THREE.Vector3(0, 0.38, 1.2),
      new THREE.Vector3(0, 0.42, 1.0),
      new THREE.Vector3(0, 0.3, 0.95),
    ]);
    return new THREE.TubeGeometry(curve, 64, 0.03, 8);
  }, []);
  return (
    <group>
      <mesh geometry={body} material={m.sleigh} position={[0, 0.08, 0]} castShadow />
      {/* Gold trim along the top edge */}
      <mesh material={m.gold} position={[0.47, 0.7, -0.05]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.03, 0.03, 1.3, 10]} />
      </mesh>
      <mesh material={m.gold} position={[-0.47, 0.7, -0.05]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.03, 0.03, 1.3, 10]} />
      </mesh>
      {[-0.42, 0.42].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh geometry={runner} material={m.gold} />
          {[-0.5, 0.4].map((z) => (
            <mesh key={z} material={m.gold} position={[0, 0.12, z]}>
              <cylinderGeometry args={[0.02, 0.02, 0.24, 8]} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh material={m.seat} position={[0, 0.66, -0.35]}>
        <boxGeometry args={[0.8, 0.12, 0.6]} />
      </mesh>
      {withSanta && (
        <group position={[0, 0.5, -0.25]} scale={0.95}>
          <Santa />
        </group>
      )}
      {withSack && (
        <mesh material={m.sack} position={[0, 0.95, -0.85]} scale={[0.4, 0.45, 0.35]}>
          <sphereGeometry args={[1, 20, 16]} />
        </mesh>
      )}
    </group>
  );
}

/** Sleigh pulled by two pairs of reindeer, led by a glowing nose. */
export function SleighTeam({ gallop = 1 }: { gallop?: number }) {
  return (
    <group>
      <Sleigh />
      {[0, 1].map((row) =>
        [-0.32, 0.32].map((x, i) => (
          <group key={`${row}-${i}`} position={[x, 0.15 + row * 0.12, 1.9 + row * 1.25]} scale={0.85}>
            <Reindeer phase={row * 1.2 + i * 0.6} leader={row === 1 && i === 0} gallop={gallop} />
          </group>
        )),
      )}
      {/* Reins */}
      {[-0.32, 0.32].map((x) => (
        <mesh key={x} material={m.harness} position={[x * 0.7, 0.75, 1.6]} rotation-x={Math.PI / 2 - 0.1}>
          <cylinderGeometry args={[0.008, 0.008, 2.6, 4]} />
        </mesh>
      ))}
    </group>
  );
}

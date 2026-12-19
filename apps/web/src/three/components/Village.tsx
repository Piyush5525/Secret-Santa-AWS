import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { seeded, damp } from '../../utils/math';
import { glowSprite } from '../materials/glow';
import { brickMat, plasterMat, woodMat, slateMat, snowMat, stoneMat, trimMat, metalMat, brassMat, windowMat, spruceGeometry, spruceMat } from '../materials/realistic';
import { PoolLight, type PoolLightHandle } from './LightPool';
import { StaticMerge } from './StaticMerge';
import type { ProgressRef } from '../types';

/* ---------------------------------------------------------------- styles -- */
type WallStyle = 'brick' | 'plaster' | 'timber';

interface HouseStyle {
  wall: WallStyle;
  tint: string;
  door: string;
}

const STYLES: HouseStyle[] = [
  { wall: 'brick', tint: '#ffffff', door: '#5b1c20' },
  { wall: 'plaster', tint: '#efe6d2', door: '#22392c' },
  { wall: 'timber', tint: '#8a5236', door: '#1f2c3a' },
  { wall: 'plaster', tint: '#dcd6c4', door: '#6a2224' },
  { wall: 'brick', tint: '#e8d2c4', door: '#26392d' },
  { wall: 'timber', tint: '#4b5a48', door: '#efe6d2' },
];

function wallMaterial(style: HouseStyle, size: [number, number]) {
  if (style.wall === 'brick') return brickMat(size);
  if (style.wall === 'timber') return woodMat(style.tint, size, 0.8);
  return plasterMat(style.tint, size);
}

const icicleGeo = new THREE.ConeGeometry(0.012, 1, 5).rotateX(Math.PI).translate(0, -0.5, 0);
const icicleMat = new THREE.MeshPhysicalMaterial({ color: '#e8f3ff', roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.75 });
const wreathGeo = new THREE.TorusGeometry(0.07, 0.026, 8, 24);
const wreathMat = new THREE.MeshStandardMaterial({ color: '#1d3b27', roughness: 0.9 });
const bowMat = new THREE.MeshStandardMaterial({ color: '#a3242b', roughness: 0.5 });

function gableGeometry(span: number, rise: number, length: number) {
  const s = new THREE.Shape();
  s.moveTo(-span / 2, 0);
  s.lineTo(span / 2, 0);
  s.lineTo(0, rise);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false });
  g.translate(0, 0, -length / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

/* ---------------------------------------------------------------- window -- */
function Window({ w, h, glass, glow }: { w: number; h: number; glass: THREE.Material; glow: THREE.SpriteMaterial }) {
  const t = 0.028;
  const trim = trimMat();
  return (
    <group>
      {/* frame */}
      <mesh material={trim} position={[0, h / 2 + t / 2, 0.02]}>
        <boxGeometry args={[w + t * 2, t, 0.04]} />
      </mesh>
      <mesh material={trim} position={[-w / 2 - t / 2, 0, 0.02]}>
        <boxGeometry args={[t, h, 0.04]} />
      </mesh>
      <mesh material={trim} position={[w / 2 + t / 2, 0, 0.02]}>
        <boxGeometry args={[t, h, 0.04]} />
      </mesh>
      {/* glass, set back into the wall */}
      <mesh material={glass} position={[0, 0, 0.004]}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {/* glazing bars */}
      <mesh material={trim} position={[0, 0, 0.012]}>
        <boxGeometry args={[0.014, h, 0.012]} />
      </mesh>
      <mesh material={trim} position={[0, h * 0.08, 0.012]}>
        <boxGeometry args={[w, 0.014, 0.012]} />
      </mesh>
      {/* sill with a line of snow */}
      <mesh material={stoneMat()} position={[0, -h / 2 - 0.018, 0.045]}>
        <boxGeometry args={[w + 0.1, 0.035, 0.09]} />
      </mesh>
      <RoundedBox args={[w + 0.08, 0.03, 0.08]} radius={0.012} smoothness={2} position={[0, -h / 2 + 0.012, 0.05]} material={snowMat(1)} />
      <sprite position={[0, 0, 0.14]} scale={[w * 3.2, w * 3.2, 1]} material={glow} />
    </group>
  );
}

/* ----------------------------------------------------------------- house -- */
interface HouseProps {
  position: [number, number, number];
  rotation?: number;
  size?: [number, number, number];
  style?: number;
  /** Progress ref that turns this house's lights on once it passes `litAt`. */
  lightRef?: ProgressRef;
  litAt?: number;
  /** Always lit when no lightRef is supplied. */
  lit?: boolean;
  seed?: number;
}

/** A snowy cottage: brick, render or timber walls, slate roof under snow, lit windows, a wreath on the door. */
export function House({ position, rotation = 0, size = [1.4, 1, 1.2], style = 0, lightRef, litAt = 0, lit = true, seed = 1 }: HouseProps) {
  const [w, h, d] = size;
  const st = STYLES[style % STYLES.length];
  const start = lightRef ? 0 : lit ? 1 : 0;
  const glass = useMemo(() => windowMat(start), [start]);
  const glow = useMemo(
    () => new THREE.SpriteMaterial({ map: glowSprite(), color: '#ffae4a', transparent: true, opacity: start * 0.28, depthWrite: false, blending: THREE.AdditiveBlending }),
    [start],
  );
  const porch = useRef<PoolLightHandle>(null);
  const level = useRef(start);

  useFrame((_, dt) => {
    if (!lightRef) return;
    const on = lightRef.current >= litAt ? 1 : 0;
    level.current = damp(level.current, on, 3, dt);
    glass.emissiveIntensity = level.current * 1.6;
    glow.opacity = level.current * 0.28;
    if (porch.current) porch.current.intensity = level.current * 1.4;
  });

  const geo = useMemo(() => {
    const rise = d * 0.42;
    const a = Math.atan2(rise, d / 2);
    const slab = (d / 2 + 0.16) / Math.cos(a);
    return { rise, a, slab, gable: gableGeometry(d, rise, w) };
  }, [w, d]);

  const icicles = useRef<THREE.InstancedMesh>(null);
  const icicleCount = 9;
  useLayoutEffect(() => {
    const rand = seeded(seed * 13 + 7);
    const o = new THREE.Object3D();
    for (let i = 0; i < icicleCount; i++) {
      o.position.set(-w / 2 - 0.08 + ((i + 0.5) / icicleCount) * (w + 0.16), 0, 0);
      o.scale.set(1, 0.05 + rand() * 0.16, 1);
      o.updateMatrix();
      icicles.current?.setMatrixAt(i, o.matrix);
    }
    if (icicles.current) icicles.current.instanceMatrix.needsUpdate = true;
  }, [w, seed]);

  const wall = wallMaterial(st, [w, h]);
  const roof = slateMat([w + 0.3, geo.slab]);
  const doorW = Math.min(0.26, w * 0.2);
  const doorH = h * 0.64;
  const winW = Math.min(0.3, w * 0.2);
  const winH = winW * 1.25;
  const eaveY = h - Math.sin(geo.a) * 0.16;
  const eaveZ = d / 2 + 0.16 * Math.cos(geo.a);

  return (
    <group position={position} rotation-y={rotation}>
      <StaticMerge>
      {/* foundation */}
      <mesh position={[0, 0.05, 0]} material={stoneMat()}>
        <boxGeometry args={[w + 0.06, 0.1, d + 0.06]} />
      </mesh>
      {/* walls: front/back and sides get correctly scaled textures */}
      <mesh position={[0, h / 2 + 0.05, 0]} material={wall}>
        <boxGeometry args={[w, h - 0.1 + 0.001, d]} />
      </mesh>
      <mesh geometry={geo.gable} position={[0, h, 0]} material={wall} />

      {/* roof: two slate slabs, each under a soft layer of snow */}
      {[1, -1].map((s) => {
        const dir = new THREE.Vector3(0, -Math.sin(geo.a), s * Math.cos(geo.a));
        const c = new THREE.Vector3(0, h + geo.rise, 0).addScaledVector(dir, geo.slab / 2);
        return (
          <group key={s} position={c} rotation-x={s * geo.a}>
            <mesh material={roof} position={[0, 0.035, 0]}>
              <boxGeometry args={[w + 0.3, 0.07, geo.slab]} />
            </mesh>
            <RoundedBox args={[w + 0.26, 0.055, geo.slab - 0.1]} radius={0.025} smoothness={3} position={[0, 0.085, -s * 0.05]} material={snowMat(2)} />
          </group>
        );
      })}

      {/* chimney */}
      <group position={[w * 0.28, h + geo.rise * 0.55, -d * 0.18]}>
        <mesh material={brickMat([0.3, 0.8])}>
          <boxGeometry args={[0.2, geo.rise * 1.3, 0.2]} />
        </mesh>
        <mesh material={stoneMat()} position={[0, geo.rise * 0.65 + 0.02, 0]}>
          <boxGeometry args={[0.25, 0.05, 0.25]} />
        </mesh>
        <RoundedBox args={[0.24, 0.05, 0.24]} radius={0.02} smoothness={2} position={[0, geo.rise * 0.65 + 0.065, 0]} material={snowMat(1)} />
        <mesh material={metalMat('#1a1a1a', 0.7)} position={[0.04, geo.rise * 0.65 + 0.12, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.12, 10]} />
        </mesh>
      </group>

      {/* icicles along the front eave */}
      <instancedMesh ref={icicles} args={[icicleGeo, icicleMat, icicleCount]} position={[0, eaveY, eaveZ]} />

      {/* front: door between two windows */}
      <group position={[0, 0, d / 2]}>
        {/* step */}
        <mesh material={stoneMat()} position={[0, 0.06, 0.14]}>
          <boxGeometry args={[doorW + 0.24, 0.12, 0.24]} />
        </mesh>
        <RoundedBox args={[doorW + 0.22, 0.03, 0.22]} radius={0.012} smoothness={2} position={[0, 0.13, 0.14]} material={snowMat(1)} />
        {/* door, frame, knob, wreath */}
        <mesh material={woodMat(st.door, [0.6, 1], 0.5)} position={[0, 0.1 + doorH / 2, 0.012]}>
          <boxGeometry args={[doorW, doorH, 0.025]} />
        </mesh>
        <mesh material={trimMat()} position={[0, 0.1 + doorH + 0.02, 0.02]}>
          <boxGeometry args={[doorW + 0.07, 0.04, 0.04]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} material={trimMat()} position={[s * (doorW / 2 + 0.018), 0.1 + doorH / 2, 0.02]}>
            <boxGeometry args={[0.035, doorH, 0.04]} />
          </mesh>
        ))}
        <mesh material={brassMat()} position={[doorW * 0.32, 0.1 + doorH * 0.48, 0.032]}>
          <sphereGeometry args={[0.014, 12, 8]} />
        </mesh>
        <group position={[0, 0.1 + doorH * 0.72, 0.04]}>
          <mesh geometry={wreathGeo} material={wreathMat} />
          <mesh material={bowMat} position={[0, -0.075, 0.015]} scale={[1.6, 0.8, 0.6]}>
            <sphereGeometry args={[0.02, 10, 8]} />
          </mesh>
        </group>
        {/* porch lamp */}
        <group position={[doorW / 2 + 0.12, 0.1 + doorH + 0.02, 0.05]}>
          <mesh material={metalMat()}>
            <boxGeometry args={[0.05, 0.08, 0.05]} />
          </mesh>
          <mesh position={[0, -0.005, 0.001]}>
            <boxGeometry args={[0.035, 0.055, 0.052]} />
            <meshBasicMaterial color={[2.2, 1.5, 0.75]} toneMapped={false} />
          </mesh>
          <PoolLight ref={porch} position={[0, 0, 0.2]} color="#ffb35c" intensity={start * 1.4} distance={3.2} decay={2} />
        </group>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (doorW / 2 + 0.1 + winW / 2 + Math.max(0, w * 0.06)), h * 0.58, 0]}>
            <Window w={winW} h={winH} glass={glass} glow={glow} />
          </group>
        ))}
      </group>

      {/* one window on each side */}
      {[1, -1].map((s) => (
        <group key={s} position={[s * (w / 2), h * 0.58, 0]} rotation-y={(s * Math.PI) / 2}>
          <Window w={winW} h={winH} glass={glass} glow={glow} />
        </group>
      ))}

      {/* snow drifted against the walls */}
      <mesh material={snowMat(2)} position={[w * 0.25, -0.02, d / 2 + 0.02]} scale={[w * 0.32, 0.09, 0.12]}>
        <sphereGeometry args={[1, 20, 10]} />
      </mesh>
      <mesh material={snowMat(2)} position={[-w * 0.1, -0.02, -d / 2 - 0.02]} scale={[w * 0.5, 0.1, 0.14]}>
        <sphereGeometry args={[1, 20, 10]} />
      </mesh>
      </StaticMerge>
    </group>
  );
}

/* ------------------------------------------------------------------ pines -- */
const SPRUCES = [1, 2, 3].map((s) => spruceGeometry(s * 17));

/** A snowy spruce. Prefer <Pines> for many trees. */
export function Pine({ position, scale = 1, seed = 0 }: { position: [number, number, number]; scale?: number; seed?: number }) {
  return <mesh geometry={SPRUCES[seed % SPRUCES.length]} material={spruceMat()} position={position} scale={scale} rotation-y={seed * 1.7} />;
}

/** Many spruces in three instanced draw calls. */
export function Pines({ items }: { items: { position: [number, number, number]; scale: number }[] }) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const groups = useMemo(() => SPRUCES.map((_, v) => items.filter((_, i) => i % SPRUCES.length === v)), [items]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    groups.forEach((list, v) => {
      const m = refs.current[v];
      if (!m) return;
      list.forEach((p, i) => {
        o.position.set(...p.position);
        o.rotation.y = i * 2.3 + v;
        o.scale.setScalar(p.scale);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.count = list.length;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    });
  }, [groups]);
  return (
    <>
      {SPRUCES.map((g, v) => (
        <instancedMesh key={v} ref={(m) => (refs.current[v] = m)} args={[g, spruceMat(), Math.max(1, groups[v].length)]} />
      ))}
    </>
  );
}

/* ----------------------------------------------------------------- ground -- */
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
  return <mesh geometry={geometry} position={[0, y, 0]} material={snowMat(size / 4)} />;
}

/* ------------------------------------------------------------------- lamp -- */
/** Cast-iron street lamp with a warm lantern. */
export function LampPost({ position }: { position: [number, number, number] }) {
  const iron = metalMat('#161616', 0.55);
  return (
    <group position={position}>
      <mesh position={[0, 0.08, 0]} material={iron}>
        <cylinderGeometry args={[0.06, 0.08, 0.16, 12]} />
      </mesh>
      <mesh position={[0, 0.65, 0]} material={iron}>
        <cylinderGeometry args={[0.022, 0.03, 1.1, 10]} />
      </mesh>
      {/* lantern */}
      <mesh position={[0, 1.33, 0]} material={iron}>
        <coneGeometry args={[0.11, 0.08, 4]} />
      </mesh>
      <mesh position={[0, 1.24, 0]} rotation-y={Math.PI / 4}>
        <cylinderGeometry args={[0.065, 0.05, 0.13, 4]} />
        <meshBasicMaterial color={[2.6, 1.8, 0.9]} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.165, 0]} material={iron}>
        <cylinderGeometry args={[0.05, 0.03, 0.03, 12]} />
      </mesh>
      <RoundedBox args={[0.12, 0.03, 0.12]} radius={0.012} smoothness={2} position={[0, 1.38, 0]} material={snowMat(1)} />
      <sprite position={[0, 1.24, 0]} scale={[0.9, 0.9, 1]}>
        <spriteMaterial map={glowSprite()} color="#ffb85c" transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <PoolLight position={[0, 1.2, 0]} color="#ffb85c" intensity={1.6} distance={3.2} decay={2} />
    </group>
  );
}

/* ---------------------------------------------------------------- village -- */
interface VillageProps {
  lightRef?: ProgressRef;
  count?: number;
  radius?: number;
  seed?: number;
  lamps?: boolean;
}

/** A ring of cottages around a central square, with spruces on the outskirts. */
export function Village({ lightRef, count = 9, radius = 4.2, seed = 5, lamps = true }: VillageProps) {
  const layout = useMemo(() => {
    const rand = seeded(seed);
    const houses = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + rand() * 0.25;
      const r = radius + (rand() - 0.5) * 1.2;
      return {
        position: [Math.sin(a) * r, 0, Math.cos(a) * r] as [number, number, number],
        rotation: a + Math.PI,
        size: [1.15 + rand() * 0.55, 0.85 + rand() * 0.4, 1 + rand() * 0.4] as [number, number, number],
        style: Math.floor(rand() * STYLES.length),
        litAt: (i + 1) / (count + 1),
        seed: i + seed,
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
      <Pines items={layout.pines} />
      {lamps &&
        [0.6, 2.2, 3.8, 5.3].map((a, i) => (
          <LampPost key={i} position={[Math.sin(a) * (radius - 1.6), 0, Math.cos(a) * (radius - 1.6)]} />
        ))}
    </group>
  );
}

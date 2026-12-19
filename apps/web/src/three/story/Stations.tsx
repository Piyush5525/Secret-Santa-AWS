import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';
import { GiftBox } from '../components/GiftBox';
import { GoldBurst } from '../components/GoldBurst';
import { ChristmasTree, type OrnamentSpec } from '../components/ChristmasTree';
import { Village } from '../components/Village';
import { SleighTeam } from '../components/SleighTeam';
import { PoolLight } from '../components/LightPool';
import { TreeCards } from '../components/TreeCards';
import { tex } from '../materials/realistic';
import { glowSprite } from '../materials/glow';
import { tagFace } from '../materials/textures';
import { colors } from '../../styles/tokens';
import { damp, range, easeInOutCubic } from '../../utils/math';
import { chapterProgress, storyState } from './storyState';
import { STATIONS } from './cameraPath';

const useCompact = () => useThree((s) => s.size.width < 820);

/* ---------------------------------------------------------------- Gift ---- */
/** Hero + chapter one: the same gift that floats in the hero opens in chapter one. */
export function GiftStation() {
  const openRef = useRef(0);
  const burstRef = useRef(0);
  const float = useRef<THREE.Group>(null);
  useFrame((state) => {
    const p = chapterProgress('story').current;
    openRef.current = range(p, 0.22, 0.72);
    burstRef.current = range(p, 0.45, 0.95);
    if (float.current) {
      const t = state.clock.elapsedTime;
      float.current.position.y = Math.sin(t * 1.1) * 0.08 * (1 - openRef.current);
      float.current.rotation.y = 0.55 + Math.sin(t * 0.3) * 0.25 * (1 - openRef.current) + openRef.current * 0.2;
    }
  });
  const G = STATIONS.gift;
  return (
    <group>
      <group position={[G.x, G.y, G.z]}>
        <group ref={float}>
          <GiftBox openRef={openRef} scale={1.0} />
        </group>
        <GoldBurst progressRef={burstRef} position={[0, 0.65, 0]} height={3.6} />
        <PoolLight position={[0, 2.5, 2.5]} color="#ffd39a" intensity={10} distance={9} decay={1.8} />
      </group>
      <GiftBox position={[2.3, 0.27, 2.1]} scale={0.4} rotation={[0, 0.6, 0]} wrap={colors.green} innerGlow={false} />
      <GiftBox position={[4.4, 0.24, 1.6]} scale={0.34} rotation={[0, -0.4, 0]} wrap={colors.cream} ribbon={colors.red} innerGlow={false} />
      <ChristmasTree height={6.2} radius={2.3} position={[6.4, 0.1, -4.4]} seed={4} />
      <TreeCards items={[{ position: [10, 0.05, -12], scale: 2.1 }, { position: [-7, 0.05, -9], scale: 1.8 }, { position: [13.5, 0.05, -7], scale: 1.5 }]} />
    </group>
  );
}

/* ------------------------------------------------------------- Village ---- */
export function VillageStation() {
  const lightRef = useRef(0);
  const ring = useRef<THREE.Mesh>(null);
  const ringMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.8), transparent: true, opacity: 0, toneMapped: false }),
    [],
  );
  useFrame((_, dt) => {
    const p = chapterProgress('circle').current;
    lightRef.current = range(p, 0.05, 0.8);
    const r = range(p, 0.7, 0.95);
    if (ring.current) {
      ring.current.scale.setScalar(0.2 + r * 0.8);
      ring.current.rotation.z += dt * 0.15;
    }
    ringMat.opacity = r;
  });
  const V = STATIONS.village;
  return (
    <group position={[V.x, V.y, V.z]}>
      <Village lightRef={lightRef} />
      <ChristmasTree height={2.4} radius={0.9} position={[0, 0.25, 0]} seed={21} decorate={false} lightsIntensity={0.9} />
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.06, 0]} material={ringMat}>
        <ringGeometry args={[2.05, 2.15, 96]} />
      </mesh>
    </group>
  );
}

/* ----------------------------------------------------------------- Tag ---- */
const TAG_W = 1.5;
const TAG_H = 2.3;

function tagShape() {
  const s = new THREE.Shape();
  const w = TAG_W / 2;
  const h = TAG_H / 2;
  const r = 0.12;
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h * 0.55);
  s.lineTo(w * 0.35, h);
  s.lineTo(-w * 0.35, h);
  s.lineTo(-w, h * 0.55);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  const hole = new THREE.Path();
  hole.absarc(0, h * 0.72, 0.11, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

/** Chapter three: the engraved golden tag hangs on a silk cord, flips to "?" and slides aside. */
export function TagStation() {
  const compact = useCompact();
  const tag = useRef<THREE.Group>(null);
  const smooth = useRef(0);
  const { geometry, gold, front, back, cord } = useMemo(() => {
    const geometry = new THREE.ExtrudeGeometry(tagShape(), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 4 });
    geometry.translate(0, 0, -0.03);
    const gold = new THREE.MeshPhysicalMaterial({ color: colors.goldBright, metalness: 0.88, roughness: 0.3, clearcoat: 0.5, envMapIntensity: 2 });
    const mk = (kind: 'front' | 'back') =>
      new THREE.MeshPhysicalMaterial({ map: tagFace(kind), transparent: true, metalness: 0.5, roughness: 0.4, envMapIntensity: 1.5, polygonOffset: true, polygonOffsetFactor: -2 });
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, TAG_H * 0.36, 0),
      new THREE.Vector3(0.05, TAG_H * 0.6, 0.02),
      new THREE.Vector3(-0.05, TAG_H * 0.95, 0),
      new THREE.Vector3(0, TAG_H * 2.2, 0),
    ]);
    return { geometry, gold, front: mk('front'), back: mk('back'), cord: new THREE.TubeGeometry(curve, 40, 0.018, 8) };
  }, []);

  useFrame((state, dt) => {
    smooth.current = damp(smooth.current, chapterProgress('secret').current, 5, dt);
    const p = smooth.current;
    const flip = easeInOutCubic(range(p, 0.18, 0.55));
    const move = easeInOutCubic(range(p, 0.55, 0.85));
    const t = state.clock.elapsedTime;
    if (!tag.current) return;
    tag.current.rotation.y = flip * Math.PI + Math.sin(t * 0.8) * 0.06;
    tag.current.rotation.z = Math.sin(t * 0.6) * 0.04;
    tag.current.position.x = compact ? 0 : THREE.MathUtils.lerp(0, -1.25, move);
    tag.current.position.y = compact ? THREE.MathUtils.lerp(0.75, 0.95, move) : THREE.MathUtils.lerp(0.55, 0.15, move);
    tag.current.scale.setScalar(compact ? 0.6 : THREE.MathUtils.lerp(0.78, 0.95, move));
  });

  const T = STATIONS.tag;
  return (
    <group position={[T.x, T.y, T.z]}>
      <group ref={tag}>
        <mesh geometry={geometry} material={gold} />
        <mesh position={[0, 0, 0.061]} material={front}>
          <planeGeometry args={[TAG_W * 0.98, TAG_H * 0.98]} />
        </mesh>
        <mesh position={[0, 0, -0.061]} rotation-y={Math.PI} material={back}>
          <planeGeometry args={[TAG_W * 0.98, TAG_H * 0.98]} />
        </mesh>
        <mesh geometry={cord}>
          <meshPhysicalMaterial color={colors.red} roughness={0.4} sheen={1} sheenColor={'#ff9a9a'} />
        </mesh>
      </group>
      <PoolLight position={[-2.5, 0.8, 4]} intensity={3} color="#ffd9a0" distance={9} />
      <PoolLight position={[2.5, 2, 3]} intensity={2} color="#ffe6c0" distance={9} />
    </group>
  );
}

/* ------------------------------------------------------------ Wishlist ---- */
const FLOATERS: { pos: [number, number, number]; wrap: string; ribbon: string; s: number; r: number }[] = [
  // All kept on the right and at the back, so none drift over the chapter's text on the left.
  { pos: [1.4, 2.4, -3.5], wrap: colors.green, ribbon: colors.gold, s: 0.5, r: 0.4 },
  { pos: [3.6, 1.6, -2], wrap: colors.red, ribbon: colors.gold, s: 0.7, r: -0.5 },
  { pos: [5.4, -1.1, -3.2], wrap: colors.cream, ribbon: colors.red, s: 0.5, r: 0.9 },
  { pos: [3.2, -1.5, -0.6], wrap: '#C29A5B', ribbon: colors.red, s: 0.45, r: -0.2 },
  { pos: [0.9, -2.3, -4.5], wrap: colors.red, ribbon: colors.gold, s: 0.4, r: 0.2 },
  { pos: [6.6, 2.7, -6], wrap: colors.green, ribbon: colors.gold, s: 0.5, r: 1.2 },
];

export function WishStation() {
  const W = STATIONS.wish;
  return (
    <group position={[W.x, W.y, W.z]}>
      {FLOATERS.map((g, i) => (
        <Float key={i} speed={1 + i * 0.25} rotationIntensity={0.8} floatIntensity={1.2}>
          <GiftBox position={g.pos} wrap={g.wrap} ribbon={g.ribbon} scale={g.s} rotation={[0.3, g.r, 0.15]} innerGlow={false} />
        </Float>
      ))}
      <PoolLight position={[0, 2, 4]} intensity={6} color="#ffd39a" distance={12} />
    </group>
  );
}

/* ---------------------------------------------------------- Secret tree ---- */
export function TreeStation() {
  const swing = useRef(0);
  const ornaments = useMemo<OrnamentSpec[]>(
    () => [
      { id: 'b1', kind: 'bauble', height: 0.12, angle: 0.4, tone: 'red' },
      { id: 'b2', kind: 'bauble', height: 0.3, angle: -0.7, tone: 'gold' },
      { id: 'b3', kind: 'bauble', height: 0.5, angle: 0.9, tone: 'red' },
      { id: 'b4', kind: 'bauble', height: 0.66, angle: -0.3, tone: 'gold' },
      { id: 'b5', kind: 'bauble', height: 0.2, angle: -1.4, tone: 'gold' },
      { id: 'b6', kind: 'bauble', height: 0.42, angle: 1.6, tone: 'red' },
      { id: 'c1', kind: 'candy', height: 0.36, angle: 0.05 },
      { id: 'c2', kind: 'candy', height: 0.6, angle: 1.3 },
      { id: 's1', kind: 'star', height: 0.78, angle: 0.6, glow: true },
      { id: 'm1', kind: 'envelope', height: 0.18, angle: -0.2, appearAt: 0.12 },
      { id: 'm2', kind: 'tag', height: 0.46, angle: -1.0, appearAt: 0.28 },
      { id: 'm3', kind: 'star', height: 0.56, angle: 0.35, glow: true, appearAt: 0.44 },
      { id: 'm4', kind: 'bauble', height: 0.27, angle: 0.75, tone: 'red', glow: true, appearAt: 0.58 },
      { id: 'm5', kind: 'candy', height: 0.7, angle: -0.8, appearAt: 0.72 },
      { id: 'm6', kind: 'envelope', height: 0.04, angle: 1.05, appearAt: 0.85 },
    ],
    [],
  );
  useFrame((_, dt) => {
    swing.current = damp(swing.current, Math.min(1, Math.abs(storyState.velocity.current) / 1800), 3, dt);
  });
  const R = STATIONS.tree;
  return (
    <group position={[R.x, R.y + 0.25, R.z]}>
      <ChristmasTree height={5.2} radius={2.1} ornaments={ornaments} swingRef={swing} appearRef={chapterProgress('tree')} seed={8} ornamentScale={1.75} />
      <GiftBox position={[1.6, 0.0, 1.6]} scale={0.38} rotation={[0, -0.5, 0]} innerGlow={false} />
      <GiftBox position={[-1.4, -0.02, 1.5]} scale={0.32} rotation={[0, 0.4, 0]} wrap={colors.green} innerGlow={false} />
    </group>
  );
}

/* ------------------------------------------------------------- Journey ---- */
const TRAIL = 90;

export function JourneyStation() {
  const compact = useCompact();
  const team = useRef<THREE.Group>(null);
  const sky = useRef<THREE.Group>(null);
  const smooth = useRef(0);
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-16, 4.5, -10),
        new THREE.Vector3(-7, 7.5, -14),
        new THREE.Vector3(1, 9.2, -16),
        new THREE.Vector3(8, 7.8, -12),
        new THREE.Vector3(13, 4.6, -6),
      ]),
    [],
  );
  const trailGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
    return g;
  }, []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const ahead = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, dt) => {
    // Moon and sleigh only appear once the journey chapter begins (not behind the Secret Tree).
    if (sky.current) sky.current.visible = storyState.chapter > 6.74;
    // Sleigh flies through chapter six and keeps going into the final chapter.
    const target = Math.min(1, chapterProgress('journey').current * 0.8 + chapterProgress('final').current * 0.2);
    smooth.current = damp(smooth.current, target, 3, dt);
    const t = 0.04 + smooth.current * 0.92;
    curve.getPointAt(t, tmp);
    curve.getPointAt(Math.min(1, t + 0.01), ahead);
    if (team.current) {
      team.current.position.copy(tmp);
      team.current.position.y += Math.sin(state.clock.elapsedTime * 2) * 0.08;
      team.current.lookAt(ahead.x + STATIONS.journey.x, ahead.y, ahead.z + STATIONS.journey.z);
    }
    const pos = trailGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < TRAIL; i++) {
      const tt = Math.max(0, t - 0.006 - (i / TRAIL) * 0.16);
      curve.getPointAt(tt, tmp);
      const j = Math.sin(i * 12.9898 + state.clock.elapsedTime * 3) * 0.12 * (i / TRAIL);
      pos.setXYZ(i, tmp.x, tmp.y - 0.1 - (i / TRAIL) * 0.6 + j, tmp.z + j);
    }
    pos.needsUpdate = true;
  });

  const O = STATIONS.journey;
  return (
    <group position={[O.x, O.y, O.z]}>
      <group ref={sky}>
      {/* Moon — kept right of the copy column */}
      <group position={compact ? [1, 12, -40] : [13, 15, -40]} scale={compact ? 0.6 : 1}>
        <mesh>
          <planeGeometry args={[12.4, 12.4]} />
          <meshBasicMaterial map={tex('moon.webp')} color={new THREE.Color(1.15, 1.1, 1.0)} transparent depthWrite={false} toneMapped={false} fog={false} />
        </mesh>
        <sprite scale={[34, 34, 1]} position={[0, 0, -0.5]}>
          <spriteMaterial map={glowSprite()} color="#f4e6c4" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
        </sprite>
      </group>
      <group ref={team} scale={1.25}>
        <SleighTeam gallop={1.2} />
      </group>
      <points geometry={trailGeo} frustumCulled={false}>
        <pointsMaterial color={new THREE.Color(3, 2.2, 1)} size={0.12} sizeAttenuation transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </points>
      </group>
      <group position={[0, 0, -4]}>
        <Village count={12} radius={6} seed={31} lamps={false} />
      </group>
    </group>
  );
}

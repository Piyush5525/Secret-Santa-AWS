import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { GiftBox } from '../components/GiftBox';
import { GoldBurst } from '../components/GoldBurst';
import { Snow } from '../components/Snow';
import { Sleigh, Reindeer, Santa } from '../components/SleighTeam';
import { SantaRig, createSantaParts, type SantaParts } from './SantaRig';
import { Stocking } from './Stocking';
import { LightPool } from '../components/LightPool';
import { preUploadTextures } from '../materials/realistic';
import { Workshop, RecipientHouse, Street, type WorkshopRefs, type HouseRefs } from './Sets';
import { FILM_LENGTH, sceneAt } from './timeline';
import { clamp, easeInOutCubic, easeOutBack, lerp } from '../../utils/math';

/* ---------------------------------------------------------------- helpers -- */
const r = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const e = (t: number, a: number, b: number) => easeInOutCubic(r(t, a, b));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

interface Key {
  t: number;
  pos: THREE.Vector3;
  look: THREE.Vector3;
}
/** Camera keyframes (the flight scene uses a chase camera instead). */
const KEYS: Key[] = [
  { t: 0, pos: V(0, 2.7, 5.6), look: V(0, 1.2, 0) },
  { t: 4, pos: V(-0.4, 1.85, 2.7), look: V(-0.4, 1.25, 0) },
  { t: 8, pos: V(0.05, 2.15, 3.2), look: V(0.1, 1.55, 0) },
  { t: 11.2, pos: V(0.3, 2.85, 4.7), look: V(0.35, 1.85, 0) },
  { t: 13, pos: V(0.6, 2.25, 3.5), look: V(0.6, 1.6, 0) },
  { t: 16.6, pos: V(0.6, 2.1, 3.4), look: V(0.6, 1.55, 0) },
  { t: 18.2, pos: V(0, 2.5, 6.2), look: V(0, 1.4, -2.2) },
  { t: 23, pos: V(-1.7, 2.05, 2.7), look: V(0.5, 1.35, -0.8) },
  { t: 25.5, pos: V(0.3, 2.4, 5.2), look: V(0, 1.4, -2.6) },
  { t: 28, pos: V(0.3, 2.4, 5.2), look: V(0, 1.4, -3) },
  { t: 40, pos: V(14, 5, 18), look: V(8, 2, 6) },
  { t: 43, pos: V(7.5, 2.7, 12.5), look: V(1.8, 1.1, 3.4) },
  { t: 47.4, pos: V(3.4, 1.7, 7.4), look: V(0.2, 0.9, 2.5) },
  { t: 50, pos: V(2.4, 1.85, 7.4), look: V(-0.3, 1.25, 2.4) },
  { t: 53, pos: V(2.1, 1.8, 8.6), look: V(0.2, 1.2, 3.0) },
  { t: 56.4, pos: V(1.6, 1.9, 9.4), look: V(0.4, 1.4, 3.6) },
  { t: 58, pos: V(1.8, 2.8, 11), look: V(0.3, 2.2, 2) },
];

function keyPose(t: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  let i = 0;
  while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const u = easeInOutCubic(r(t, a.t, b.t));
  outPos.copy(a.pos).lerp(b.pos, u);
  outLook.copy(a.look).lerp(b.look, u);
}

const sideTmp = new THREE.Vector3();
/** Pushes a carried thing out from Santa's body so it hangs beside him rather than inside him. */
function beside(p: THREE.Vector3, root: THREE.Object3D | null | undefined, k = 1) {
  if (!root) return;
  sideTmp.set(p.x - root.position.x, 0, p.z - root.position.z);
  if (sideTmp.lengthSq() < 1e-6) return;
  sideTmp.normalize().multiplyScalar(0.3 * k);
  p.add(sideTmp);
}

/** Moves Santa along a polyline at time t (walking), returns whether he is walking. */
function walkAlong(parts: SantaParts, pts: THREE.Vector3[], t: number, a: number, b: number) {
  if (!parts.root) return false;
  const u = r(t, a, b);
  const seg = Math.min(pts.length - 2, Math.floor(u * (pts.length - 1)));
  const lu = u * (pts.length - 1) - seg;
  const p0 = pts[seg];
  const p1 = pts[seg + 1];
  parts.root.position.lerpVectors(p0, p1, lu);
  const walking = t > a && t < b;
  if (walking) parts.root.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
  return walking;
}

function animateLimbs(parts: SantaParts, t: number, walking: boolean) {
  const ph = t * 7.5;
  const k = walking ? 1 : 0;
  if (parts.legL) parts.legL.rotation.x = Math.sin(ph) * 0.55 * k;
  if (parts.legR) parts.legR.rotation.x = -Math.sin(ph) * 0.55 * k;
  if (parts.armL) parts.armL.rotation.x = -Math.sin(ph) * 0.4 * k;
  if (parts.body) parts.body.position.y = 0.3 + Math.abs(Math.sin(ph)) * 0.03 * k;
}

/* ------------------------------------------------------------------ film -- */
interface DeliveryFilmProps {
  /** Seconds to start from (Replay uses 0). */
  startAt?: number;
  playing: boolean;
  onScene: (i: number) => void;
  onEnd: () => void;
  progressBar: RefObject<HTMLDivElement | null>;
  fade: RefObject<HTMLDivElement | null>;
  ring: RefObject<HTMLDivElement | null>;
}

export default function DeliveryFilm({ startAt = 0, playing, onScene, onEnd, progressBar, fade, ring }: DeliveryFilmProps) {
  const { camera, scene, gl } = useThree();
  const moon = useRef<THREE.DirectionalLight | undefined>(undefined);
  // Compile both sets up front so the cut from workshop to street doesn't stall.
  useEffect(() => {
    gl.compile(scene, camera);
    return preUploadTextures(gl);
  }, [gl, scene, camera]);
  const time = useRef(startAt);
  const sceneIdx = useRef(-1);
  const ended = useRef(false);

  const workshop = useRef<THREE.Group>(null);
  const street = useRef<THREE.Group>(null);
  const wsRefs = useMemo<WorkshopRefs>(() => ({ doorL: null, doorR: null, coldLight: null }), []);
  const houseRefs = useMemo<HouseRefs>(() => ({ bell: null, doorGlow: null, porchLight: null }), []);

  const gift = useRef<THREE.Group>(null);
  const giftClip = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1000), []);
  useEffect(() => {
    gl.localClippingEnabled = true;
    // Give the film's gift its own materials so the clip never touches the landing page's gift.
    gift.current?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = (m.material as THREE.Material).clone();
      mat.clippingPlanes = [giftClip];
      mat.clipShadows = true;
      m.material = mat;
    });
  }, [gl, giftClip]);
  const giftBurst = useRef(0);
  const stocking = useRef<THREE.Group>(null);
  const ribbon = useRef(0);
  const santaIn = useMemo(createSantaParts, []);
  const santaOut = useMemo(createSantaParts, []);
  const sleigh = useRef<THREE.Group>(null);
  const sleighSanta = useRef<THREE.Group>(null);
  const sleighStocking = useRef<THREE.Group>(null);
  const vanishBurst = useRef(0);
  const vanishAt = useRef<THREE.Group>(null);

  const camPos = useMemo(() => new THREE.Vector3(), []);
  const camLook = useMemo(() => new THREE.Vector3(), []);
  const curLook = useMemo(() => new THREE.Vector3(0, 1.2, 0), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const tmp2 = useMemo(() => new THREE.Vector3(), []);
  const handOffset = useMemo(() => V(0, -0.44, 0.02), []);

  const flight = useMemo(
    () =>
      new THREE.CatmullRomCurve3([V(-46, 14, 26), V(-24, 10, 22), V(-4, 8.5, 18), V(12, 7, 14), V(16, 4.5, 10)]),
    [],
  );
  const landing = useMemo(() => new THREE.QuadraticBezierCurve3(V(16, 4.5, 10), V(8, 1.8, 9.5), V(6.6, 0.1, 3.6)), []);
  const liftoff = useMemo(() => new THREE.QuadraticBezierCurve3(V(6.6, 0.1, 3.6), V(6.2, 3, -6), V(0, 13, -26)), []);

  const workshopWalkIn = useMemo(() => [V(0, 0, -7.5), V(0, 0, -3.6), V(0.62, 0, -1.55)], []);
  const workshopWalkOut = useMemo(() => [V(0.62, 0, -1.55), V(0.2, 0, -3.6), V(0, 0, -8)], []);
  const doorWalk = useMemo(() => [V(5.3, 0, 3.9), V(2.6, 0, 4.4), V(0.9, 0, 3.75), V(0.15, 0.3, 3.0)], []);
  const placeSpot = useMemo(() => V(0.62, 0.3, 2.42), []);



  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    if (playing && !ended.current) time.current += dt;
    const t = Math.min(time.current, FILM_LENGTH);

    const s = sceneAt(t);
    if (s !== sceneIdx.current) {
      sceneIdx.current = s;
      onScene(s);
    }
    if (t >= FILM_LENGTH && !ended.current) {
      ended.current = true;
      onEnd();
    }
    if (progressBar.current) progressBar.current.style.transform = `scaleX(${t / FILM_LENGTH})`;

    /* ---- fades: from black at the start, snow-white cut into the night, out at the end ---- */
    if (fade.current) {
      const inStart = 1 - r(t, 0, 1.2);
      const cut = 1 - Math.abs(t - 28) / 0.9;
      const out = r(t, 57.2, 58);
      fade.current.style.opacity = String(Math.max(inStart, clamp(cut), out));
      fade.current.style.background = t > 20 && t < 40 ? '#eef3f6' : '#07130e';
    }

    // Swap sets without changing the number of lights or the fog setting: either would make
    // every shader recompile at the cut and freeze the film for a moment.
    const inWorkshop = t < 28;
    if (workshop.current) showKeepingLights(workshop.current, inWorkshop);
    if (street.current) showKeepingLights(street.current, !inWorkshop);
    if (!(scene.fog instanceof THREE.Fog)) scene.fog = new THREE.Fog('#0d231b', 18, 70);
    const fog = scene.fog as THREE.Fog;
    fog.near = inWorkshop ? 400 : 18;
    fog.far = inWorkshop ? 500 : 70;
    if (!moon.current) moon.current = scene.getObjectByName('moonlight') as THREE.DirectionalLight | undefined;
    if (moon.current) moon.current.intensity = inWorkshop ? 0 : 0.9;

    /* ---------------- Scene 1–2: gift appears, then floats into the stocking ---------------- */
    if (gift.current) {
      const appear = easeOutBack(r(t, 0.6, 2.4));
      giftBurst.current = r(t, 0.4, 4.5) * (t < 6 ? 1 : 0);
      const lift = e(t, 8.6, 11.2);
      const across = e(t, 11.2, 12.4);
      const drop = e(t, 12.4, 13.8);
      const x = lerp(-0.5, 0.62, across);
      const y = 1.19 + lift * 1.25 + Math.sin(t * 2) * 0.04 * (1 - drop) - drop * 1.75;
      gift.current.position.set(x, y, 0.05);
      gift.current.rotation.y = 0.5 + lift * Math.PI * 2 + across * 0.6;
      gift.current.rotation.z = Math.sin(t * 1.6) * 0.08 * lift * (1 - drop);
      // Line the box up with the stocking and shrink it to fit the opening.
      gift.current.rotation.y = lerp(gift.current.rotation.y, -0.35 + Math.PI * 2, e(t, 11.6, 12.6));
      gift.current.rotation.z *= 1 - e(t, 12.2, 12.6);
      const shrink = 1 - e(t, 11.8, 12.6) * 0.45;
      gift.current.scale.setScalar(Math.max(0.0001, appear * 0.3 * shrink));
      gift.current.visible = t < 13.9;
      // Everything below the stocking's mouth is hidden, so the gift sinks inside instead of poking through the felt.
      const mouthY = (stocking.current?.position.y ?? 1) + 1.2;
      giftClip.constant = t > 12.3 ? -mouthY : 1000;
    }

    /* ---------------- Stocking: on the bench → in Santa's hand → in the sleigh → on the doorstep ---------------- */
    ribbon.current = r(t, 13.9, 16.2);
    if (stocking.current) {
      const st = stocking.current;
      const appear = easeOutBack(r(t, 7.2, 8.6));
      st.visible = (t >= 7.2 && t < 28) || t >= 43.4;
      if (t < 24.4) {
        const hop = Math.sin(r(t, 16.4, 17.0) * Math.PI) * 0.15;
        const wiggle = Math.sin(r(t, 12.4, 14.2) * Math.PI * 6) * 0.06;
        st.position.set(0.62, 1.0 + hop, 0);
        st.rotation.set(0, -0.35, wiggle);
        st.scale.setScalar(Math.max(0.0001, appear));
        if (t > 24 && santaIn.armR) {
          // Reaching hand closes around the cuff
          santaIn.armR.localToWorld(tmp.copy(handOffset));
          beside(tmp, santaIn.root);
          const g = e(t, 24, 24.4);
          st.position.lerp(tmp.add(V(0, -0.72, 0)), g);
          st.scale.setScalar(lerp(1, 0.7, g));
        }
      } else if (t < 28) {
        santaIn.armR?.localToWorld(tmp.copy(handOffset));
        beside(tmp, santaIn.root);
        st.position.copy(tmp).add(V(0, -0.72, 0));
        st.rotation.set(0, (santaIn.root?.rotation.y ?? 0) - 0.4, 0);
        st.scale.setScalar(0.7);
      } else if (t >= 43.4) {
        const place = e(t, 47.3, 48.7);
        santaOut.armR?.localToWorld(tmp.copy(handOffset));
        beside(tmp, santaOut.root, 1 - place);
        tmp.add(V(0, -0.72, 0));
        st.position.lerpVectors(tmp, placeSpot, place);
        st.rotation.set(0, lerp((santaOut.root?.rotation.y ?? 0) - 0.4, 0.4, place), 0);
        st.scale.setScalar(0.7);
      }
    }

    // Never let the stocking pass through the workbench top while it is carried.
    if (stocking.current && t > 23.9 && t < 28) {
      const p = stocking.current.position;
      if (Math.abs(p.x) < 1.55 && Math.abs(p.z) < 0.85) p.y = Math.max(p.y, 1.0);
    }

    /* ---------------- Scene 3: doors open, Santa walks in, takes the stocking, walks out ---------------- */
    const doors = e(t, 17.2, 19.0) * (1 - e(t, 27.6, 28));
    if (wsRefs.doorL) wsRefs.doorL.rotation.y = doors * 1.75;
    if (wsRefs.doorR) wsRefs.doorR.rotation.y = -doors * 1.75;
    if (wsRefs.coldLight) {
      wsRefs.coldLight.intensity = inWorkshop ? doors * 40 : 0;
      wsRefs.coldLight.target.position.set(0, 0, 0);
      wsRefs.coldLight.target.updateMatrixWorld();
    }
    if (santaIn.root) {
      santaIn.root.visible = t > 18.2 && t < 28;
      let walking = false;
      if (t < 24.6) walking = walkAlong(santaIn, workshopWalkIn, t, 18.4, 23.4);
      else {
        const turn = e(t, 24.6, 25.4);
        if (t < 25.5) {
          santaIn.root.position.copy(workshopWalkIn[2]);
          santaIn.root.rotation.y = turn * Math.PI;
        } else walking = walkAlong(santaIn, workshopWalkOut, t, 25.5, 28.2);
      }
      animateLimbs(santaIn, t, walking);
      if (santaIn.armR) {
        const reach = e(t, 23.4, 24.2);
        const lift = e(t, 24.2, 24.7);
        santaIn.armR.rotation.x = walking && t < 23.4 ? Math.sin(t * 7.5) * 0.4 : -1.35 * reach - 0.6 * lift * (1 - e(t, 25.6, 26.4) * 0.5);
        santaIn.armR.rotation.z = 0;
      }
      if (santaIn.body) santaIn.body.rotation.x = Math.sin(r(t, 23.4, 24.6) * Math.PI) * 0.25;
    }

    /* ---------------- Scene 4–6: sleigh flight, landing, lift-off ---------------- */
    if (sleigh.current) {
      const sl = sleigh.current;
      sl.visible = t >= 28;
      if (t < 40) {
        const u = r(t, 28, 40);
        flight.getPointAt(u, tmp);
        flight.getPointAt(Math.min(1, u + 0.01), tmp2);
        sl.position.copy(tmp);
        sl.position.y += Math.sin(t * 2.2) * 0.12;
        sl.lookAt(tmp2);
      } else if (t < 56) {
        const u = easeInOutCubic(r(t, 40, 43.2));
        landing.getPoint(u, tmp);
        landing.getPoint(Math.min(1, u + 0.02), tmp2);
        sl.position.copy(tmp);
        if (u < 0.99) sl.lookAt(tmp2.x, tmp.y + (tmp2.y - tmp.y) * 0.3, tmp2.z);
      } else {
        const u = easeInOutCubic(r(t, 56, 58));
        liftoff.getPoint(u, tmp);
        liftoff.getPoint(Math.min(1, u + 0.02), tmp2);
        sl.position.copy(tmp);
        sl.lookAt(tmp2);
      }
      if (sleighSanta.current) sleighSanta.current.visible = t < 43.4 || t > 56.6;
      if (sleighStocking.current) sleighStocking.current.visible = t < 43.4;
    }

    if (santaOut.root) {
      const ro = santaOut.root;
      ro.visible = t >= 43.4 && t < 57.6;
      let walking = false;
      if (t < 47.3) walking = walkAlong(santaOut, doorWalk, t, 43.6, 47.2);
      else if (t < 50) {
        ro.position.copy(doorWalk[3]);
        ro.rotation.y = Math.PI - 0.15;
      } else if (t < 51) {
        walking = walkAlong(santaOut, [doorWalk[3], V(-0.32, 0.3, 2.82)], t, 50, 51);
        ro.rotation.y = Math.PI;
      } else if (t < 53) {
        ro.position.set(-0.32, 0.3, 2.82);
        ro.rotation.y = Math.PI;
      } else if (t < 54.5) {
        walking = walkAlong(santaOut, [V(-0.32, 0.3, 2.82), V(0.2, 0.3, 3.3), V(0.7, 0, 4.7)], t, 53, 54.4);
        if (t > 54.2) ro.rotation.y = lerp(ro.rotation.y, 0.25, 0.2);
      } else {
        ro.position.set(0.7, 0, 4.7);
        ro.rotation.y = lerp(ro.rotation.y, 0.25, 0.15);
      }
      animateLimbs(santaOut, t, walking);
      if (santaOut.body) santaOut.body.rotation.x = Math.sin(r(t, 47.2, 48.9) * Math.PI) * 0.34;
      if (santaOut.armR) {
        const carry = t < 48.6 ? -0.9 : 0;
        const bell = Math.sin(r(t, 51, 52.8) * Math.PI);
        const wave = t > 54.5 && t < 56.6;
        santaOut.armR.rotation.x = wave ? 0 : t < 51 ? carry * (1 - e(t, 48.2, 48.8)) : -2.0 * bell;
        santaOut.armR.rotation.z = wave ? 2.5 + Math.sin(t * 9) * 0.35 : bell * 0.35;
      }
      const vanish = e(t, 56.6, 57.5);
      ro.scale.setScalar(Math.max(0.0001, 1.25 * (1 - vanish)));
      ro.position.y += vanish * 0.6;
      vanishBurst.current = r(t, 56.5, 58);
      if (vanishAt.current) vanishAt.current.position.set(0.7, 0.6, 4.7);
    }

    /* ---------------- Doorbell ---------------- */
    const ding = t >= 52 ? Math.exp(-(t - 52) * 1.6) : 0;
    if (houseRefs.bell) houseRefs.bell.emissiveIntensity = 0.4 + ding * 6;
    if (houseRefs.doorGlow) houseRefs.doorGlow.emissiveIntensity = 0.6 + e(t, 52.4, 53.4) * 2.6;
    if (houseRefs.porchLight) houseRefs.porchLight.intensity = 2.2 + e(t, 52.4, 53.4) * 2.5;
    if (ring.current) {
      const rr = r(t, 52, 53.6);
      ring.current.style.opacity = String(t >= 52 && t < 53.6 ? 1 - rr : 0);
      ring.current.style.transform = `translate(-50%, -50%) scale(${0.6 + rr * 1.4})`;
    }

    /* ---------------- Camera ---------------- */
    if (t >= 28.4 && t < 40) {
      const sl = sleigh.current!;
      camPos.copy(sl.position).add(V(-1.5, 2.4, 9));
      camLook.copy(sl.position).add(V(1.5, 0, 0));
    } else {
      keyPose(t, camPos, camLook);
    }
    const k = t < 0.05 || Math.abs(t - 28.2) < 0.25 ? 1 : 1 - Math.exp(-dt * 4);
    camera.position.lerp(camPos, k);
    curLook.lerp(camLook, k);
    camera.lookAt(curLook);

    // The film's only sound is the jingle-bell track played by the page.
  });

  return (
    <>
      <color attach="background" args={['#0d231b']} />
      <ambientLight intensity={0.22} color="#b9c9d6" />
      <hemisphereLight args={['#ffe3b8', '#0b1d16', 0.35]} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#ffd9a0" position={[4, 5, 4]} scale={[6, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#9cc3ff" position={[-6, 2, -3]} scale={[4, 6, 1]} target={[0, 0, 0]} />
      </Environment>

      <LightPool count={4} />
      <group ref={workshop}>
        <Workshop refs={wsRefs} />
        <group ref={gift}>
          <GiftBox scale={1} />
        </group>
        <GoldBurst progressRef={giftBurst} position={[-0.5, 1.05, 0.05]} height={1.6} count={260} />
        <group position={[0, 0, 0]}>
          <SantaRig parts={santaIn} />
        </group>
      </group>

      <group ref={street}>
        <Street />
        <RecipientHouse refs={houseRefs} />
        <SantaRig parts={santaOut} />
        <group ref={vanishAt}>
          <GoldBurst progressRef={vanishBurst} height={2.6} count={360} />
        </group>
        <Snow center={[0, 6, 0]} area={[60, 16, 50]} speed={0.6} />
      </group>

      {/* Stocking lives at the root so it can pass from bench to hand to doorstep */}
      <Stocking ref={stocking} ribbonRef={ribbon} />

      {/* Sleigh team (Santa + stocking ride in it during the flight) */}
      <group ref={sleigh} scale={1}>
        <Sleigh withSanta={false} withSack={false} />
        <group ref={sleighSanta} position={[0, 0.5, -0.25]} scale={0.95}>
          <Santa />
        </group>
        <group ref={sleighStocking} position={[0, 0.75, -0.8]} scale={0.6} rotation-y={0.6}>
          <Stocking />
        </group>
        {[0, 1].map((row) =>
          [-0.32, 0.32].map((x, i) => (
            <group key={`${row}-${i}`} position={[x, 0.15 + row * 0.12, 1.9 + row * 1.25]} scale={0.85}>
              <Reindeer phase={row * 1.2 + i * 0.6} leader={row === 1 && i === 0} />
            </group>
          )),
        )}
      </group>
    </>
  );
}

/** Shows or hides a set but leaves its lights in the scene (their intensity is handled separately). */
function showKeepingLights(root: THREE.Object3D, show: boolean) {
  for (const c of root.children) {
    if ((c as THREE.Light).isLight) continue;
    let hasLight = false;
    c.traverse((o) => {
      if ((o as THREE.Light).isLight) hasLight = true;
    });
    if (hasLight) {
      c.visible = true;
      showKeepingLights(c, show);
    } else c.visible = show;
  }
}

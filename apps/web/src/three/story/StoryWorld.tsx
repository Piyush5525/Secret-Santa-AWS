import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { Snow } from '../components/Snow';
import { Bokeh } from '../components/Bokeh';
import { seeded, damp } from '../../utils/math';
import { ScrollTrigger } from '../../utils/gsap';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { storyState } from './storyState';
import { STATIONS, poseAt, type Pose } from './cameraPath';
import { GiftStation, VillageStation, TagStation, WishStation, TreeStation, JourneyStation } from './Stations';

import { WORLD_BG } from './worldColors';
import { LightPool } from '../components/LightPool';
import { snowMat, spruceGeometry, spruceMat, preUploadTextures } from '../materials/realistic';

/* -------------------------------------------------------------- Sky ---- */
function Sky() {
  const group = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {},
        vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          void main(){
            float h = vDir.y;
            vec3 horizon = vec3(0.075, 0.16, 0.12);
            vec3 zenith = vec3(0.02, 0.06, 0.045);
            vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.65, h));
            col += vec3(0.25, 0.17, 0.07) * pow(1.0 - abs(h), 12.0) * 0.35;
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    [],
  );
  const stars = useMemo(() => {
    const rand = seeded(77);
    const n = 900;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = rand() * Math.PI * 2;
      const ph = rand() * Math.PI * 0.45;
      const r = 150;
      pos.set([Math.cos(th) * Math.sin(ph) * r, Math.cos(ph) * r * 0.9 + 6, Math.sin(th) * Math.sin(ph) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  useFrame(() => group.current?.position.copy(camera.position));
  return (
    <group ref={group}>
      <mesh material={material} renderOrder={-10}>
        <sphereGeometry args={[180, 32, 16]} />
      </mesh>
      <points geometry={stars}>
        <pointsMaterial color="#fff6e0" size={0.35} sizeAttenuation transparent opacity={0.75} depthWrite={false} fog={false} />
      </points>
    </group>
  );
}

/* ----------------------------------------------------------- Ground ---- */
const PATH = [STATIONS.gift, STATIONS.village, STATIONS.tag, STATIONS.wish, STATIONS.tree, STATIONS.journey];

function distToPath(x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < PATH.length - 1; i++) {
    const a = PATH[i];
    const b = PATH[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)));
    const dx = x - (a.x + abx * t);
    const dz = z - (a.z + abz * t);
    best = Math.min(best, Math.sqrt(dx * dx + dz * dz));
  }
  return best;
}

function Ground() {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(320, 320, 160, 160);
    g.rotateX(-Math.PI / 2);
    g.translate(-10, 0, -70);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const d = distToPath(x, z);
      const hills = Math.max(0, d - 14);
      p.setY(i, Math.sin(x * 0.35) * 0.08 + Math.cos(z * 0.4 + x * 0.1) * 0.07 + Math.min(3.5, hills * hills * 0.02) + Math.sin(x * 0.05 + z * 0.07) * Math.min(1, hills / 10) * 1.6);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geometry} material={snowMat(90)} />
  );
}

/* ----------------------------------------------------------- Forest ---- */
function Forest() {
  const tier = useDeviceTier();
  const count = tier === 'high' ? 520 : tier === 'mid' ? 300 : 180;
  const green = useRef<THREE.InstancedMesh>(null);
  const { greenGeo } = useMemo(() => ({ greenGeo: spruceGeometry(77, 6, 11, 2) }), []);
  useLayoutEffect(() => {
    const rand = seeded(2024);
    const o = new THREE.Object3D();
    let placed = 0;
    let guard = 0;
    const stations = [...PATH, new THREE.Vector3(-20, 0, -70)];
    while (placed < count && guard++ < count * 20) {
      const x = -90 + rand() * 160;
      const z = -190 + rand() * 230;
      if (distToPath(x, z) < 6) continue;
      if (stations.some((s) => Math.hypot(s.x - x, s.z - z) < 12)) continue;
      const d = distToPath(x, z);
      const hills = Math.max(0, d - 14);
      const y = Math.min(3.5, hills * hills * 0.02) + Math.sin(x * 0.05 + z * 0.07) * Math.min(1, hills / 10) * 1.6 - 0.05;
      o.position.set(x, y, z);
      o.rotation.y = rand() * Math.PI;
      o.scale.setScalar(1.3 + rand() * 2.2);
      o.updateMatrix();
      green.current!.setMatrixAt(placed, o.matrix);
      placed++;
    }
    green.current!.count = placed;
    green.current!.instanceMatrix.needsUpdate = true;
  }, [count]);
  return (
    <>
      <instancedMesh ref={green} args={[greenGeo, spruceMat(), count]} frustumCulled={false} />
    </>
  );
}

/* --------------------------------------------------- Camera director ---- */
/**
 * Reads the page scroll each frame, works out the continuous chapter
 * position from the sections' document offsets, and flies the camera along
 * the story path. Also shows only the stations near the current chapter.
 */
function Director({ stations }: { stations: RefObject<(THREE.Group | null)[]> }) {
  const { camera, size, invalidate } = useThree();
  const compact = size.width < 820;
  const offsets = useRef<number[]>([]);
  const travel = useRef<number[]>([]);
  const pose = useMemo<Pose>(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() }), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  const first = useRef(true);
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const measure = () => {
      const els = Array.from(document.querySelectorAll<HTMLElement>('[data-chapter]')).sort((a, b) => Number(a.dataset.chapter) - Number(b.dataset.chapter));
      const tops = els.map((el) => {
        const outer = el.parentElement?.classList.contains('pin-spacer') ? el.parentElement : el;
        return outer.getBoundingClientRect().top + window.scrollY;
      });
      const last = els.length ? els[els.length - 1] : null;
      const end = last ? tops[tops.length - 1] + last.offsetHeight : 0;
      offsets.current = [...tops, end];
      travel.current = tops.map((t, i) => Math.min(1, window.innerHeight / Math.max(1, offsets.current[i + 1] - t)));
      invalidate();
    };
    measure();
    ScrollTrigger.addEventListener('refresh', measure);
    window.addEventListener('resize', measure);
    const onScroll = () => invalidate();
    window.addEventListener('scroll', onScroll, { passive: true });
    const t = window.setTimeout(measure, 600);
    return () => {
      ScrollTrigger.removeEventListener('refresh', measure);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(t);
    };
  }, [invalidate]);

  useFrame((state, dt) => {
    const o = offsets.current;
    if (o.length < 2) return;
    const y = window.scrollY;
    let i = 0;
    while (i < o.length - 2 && y >= o[i + 1]) i++;
    const chapter = Math.min(o.length - 1.0001, i + Math.max(0, Math.min(1, (y - o[i]) / Math.max(1, o[i + 1] - o[i]))));
    storyState.chapter = chapter;
    poseAt(chapter, travel.current, compact, pose);

    pointer.current.x = damp(pointer.current.x, state.pointer.x, 2, dt);
    pointer.current.y = damp(pointer.current.y, state.pointer.y, 2, dt);
    pose.pos.x += pointer.current.x * 0.25;
    pose.pos.y += pointer.current.y * 0.12;

    if (first.current) {
      camera.position.copy(pose.pos);
      look.copy(pose.look);
      first.current = false;
    } else {
      const k = 1 - Math.exp(-dt * 8);
      camera.position.lerp(pose.pos, k);
      look.lerp(pose.look, k);
    }
    camera.lookAt(look);

    // Only render stations near the current chapter (station index per chapter).
    const stationOf = [0, 0, 1, 2, 3, 3, 4, 5, 5];
    const cur = stationOf[Math.min(8, Math.floor(chapter))];
    const next = stationOf[Math.min(8, Math.floor(chapter) + 1)];
    stations.current?.forEach((g, s) => {
      if (g) g.visible = s === cur || s === next || s === cur - 1;
    });
  });
  return null;
}

/* -------------------------------------------------------------- World ---- */
/**
 * Compiles every station's shaders once, up front. Without this each station's shaders compile
 * the first time it scrolls into view, which freezes scrolling for a moment.
 */
function Precompile({ stations }: { stations: RefObject<(THREE.Group | null)[]> }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    const groups = stations.current ?? [];
    const was = groups.map((g) => g?.visible ?? true);
    groups.forEach((g) => g && (g.visible = true));
    let cancelled = false;
    const done = () => {
      if (cancelled) return;
      groups.forEach((g, i) => g && (g.visible = was[i]));
    };
    const r = gl as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> };
    if (r.compileAsync) r.compileAsync(scene, camera).then(done, done);
    else {
      gl.compile(scene, camera);
      done();
    }
    const stopUploads = preUploadTextures(gl);
    return () => {
      cancelled = true;
      stopUploads();
    };
  }, [gl, scene, camera, stations]);
  return null;
}

export default function StoryWorld() {
  const stations = useRef<(THREE.Group | null)[]>([]);
  const snowRig = useRef<THREE.Group>(null);
  const keyLight = useRef<THREE.SpotLight>(null);
  const { camera } = useThree();
  const target = useMemo(() => new THREE.Object3D(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    camera.getWorldDirection(dir);
    if (snowRig.current) {
      snowRig.current.position.copy(camera.position);
      snowRig.current.rotation.y = Math.atan2(-dir.x, -dir.z);
    }
    if (keyLight.current) {
      // A warm key light that rides with the camera, so every chapter is lit like a film set.
      keyLight.current.position.copy(camera.position).add(new THREE.Vector3(3, 4, 1));
      target.position.copy(camera.position).addScaledVector(dir, 7);
      target.updateMatrixWorld();
    }
  });

  const set = (i: number) => (g: THREE.Group | null) => {
    stations.current[i] = g;
  };

  return (
    <>
      <color attach="background" args={[WORLD_BG]} />
      <fog attach="fog" args={[WORLD_BG, 11, 52]} />
      <ambientLight intensity={0.16} color="#9fb8a8" />
      <hemisphereLight args={['#ffe3b8', '#0b1d16', 0.4]} />
      <directionalLight position={[-20, 30, 10]} intensity={0.6} color="#bcd0ff" />
      <primitive object={target} />
      <spotLight ref={keyLight} target={target} angle={0.6} penumbra={0.9} intensity={34} distance={28} color="#ffcf8a" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#ffd9a0" position={[4, 5, 4]} scale={[6, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#9cc3ff" position={[-6, 2, -3]} scale={[4, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={1.6} color="#ffb85c" position={[0, 6, -6]} scale={3} target={[0, 0, 0]} />
      </Environment>

      <Sky />
      <Ground />
      <Forest />

      <group ref={set(0)}>
        <GiftStation />
      </group>
      <group ref={set(1)}>
        <VillageStation />
      </group>
      <group ref={set(2)}>
        <TagStation />
      </group>
      <group ref={set(3)}>
        <WishStation />
      </group>
      <group ref={set(4)}>
        <TreeStation />
      </group>
      <group ref={set(5)}>
        <JourneyStation />
      </group>

      <group ref={snowRig}>
        <Snow center={[0, 2, -6]} area={[26, 16, 22]} />
        <Bokeh z={-16} count={50} spread={[30, 14]} />
      </group>
      <LightPool count={4} />
      <Director stations={stations} />
      <Precompile stations={stations} />
    </>
  );
}

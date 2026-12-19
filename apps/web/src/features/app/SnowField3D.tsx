import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * A quiet 3D backdrop for the app screens: snow falling at different depths, a few warm
 * out-of-focus lights, and a gentle parallax that follows the pointer.
 * Everything moves on the GPU, so it costs almost nothing per frame.
 */

const FLAKES = 900;
const BOKEH = 14;
const H = 14; // height of the falling column

const flakeVert = /* glsl */ `
  uniform float uTime;
  uniform float uPx;
  attribute float aSeed;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    float speed = 0.35 + fract(aSeed * 7.13) * 0.55;
    p.y = mod(p.y - uTime * speed + ${H / 2}.0, ${H}.0) - ${H / 2}.0;
    p.x += sin(uTime * (0.4 + fract(aSeed * 3.7)) + aSeed * 6.28) * 0.35;
    p.z += cos(uTime * 0.3 + aSeed * 4.0) * 0.2;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = (0.6 + fract(aSeed * 13.1) * 1.6);
    gl_PointSize = size * uPx * (10.0 / -mv.z);
    vAlpha = clamp(1.4 - (-mv.z) / 14.0, 0.15, 0.9);
  }
`;
const flakeFrag = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(1.0, 0.99, 0.96, a * a * vAlpha);
  }
`;

function radialTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Scene() {
  const { gl, camera } = useThree();
  const mat = useRef<THREE.ShaderMaterial>(null);
  const bokeh = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });

  const flakes = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(FLAKES * 3);
    const seed = new Float32Array(FLAKES);
    for (let i = 0; i < FLAKES; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = (Math.random() - 0.5) * H;
      pos[i * 3 + 2] = -Math.random() * 12 + 2;
      seed[i] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    return g;
  }, []);

  const lights = useMemo(() => {
    const tex = radialTexture();
    const tones = ['#e9cd94', '#cba66b', '#d6474d', '#f4f0e7', '#9fd4b0'];
    return Array.from({ length: BOKEH }, (_, i) => ({
      key: i,
      pos: [(Math.random() - 0.5) * 20, (Math.random() - 0.5) * 10, -6 - Math.random() * 6] as [number, number, number],
      scale: 1.2 + Math.random() * 2.4,
      mat: new THREE.SpriteMaterial({ map: tex, color: tones[i % tones.length], transparent: true, opacity: 0.07 + Math.random() * 0.1, depthWrite: false, blending: THREE.AdditiveBlending }),
      phase: Math.random() * 6.28,
    }));
  }, []);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current.x = e.clientX / window.innerWidth - 0.5;
      pointer.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    if (mat.current) {
      mat.current.uniforms.uTime.value = t;
      mat.current.uniforms.uPx.value = gl.getPixelRatio() * 3;
    }
    // Parallax: the camera leans a little towards the pointer and drifts as you scroll.
    const k = Math.min(1, dt * 2.5);
    camera.position.x += (pointer.current.x * 0.9 - camera.position.x) * k;
    camera.position.y += (-pointer.current.y * 0.5 - window.scrollY * 0.0008 - camera.position.y) * k;
    camera.lookAt(0, -window.scrollY * 0.0008, -6);
    bokeh.current?.children.forEach((c, i) => {
      const l = lights[i];
      c.position.y = l.pos[1] + Math.sin(t * 0.15 + l.phase) * 0.6;
      c.position.x = l.pos[0] + Math.cos(t * 0.1 + l.phase) * 0.5;
    });
  });

  return (
    <>
      <points geometry={flakes} frustumCulled={false}>
        <shaderMaterial
          ref={mat}
          vertexShader={flakeVert}
          fragmentShader={flakeFrag}
          uniforms={{ uTime: { value: 0 }, uPx: { value: 3 } }}
          transparent
          depthWrite={false}
        />
      </points>
      <group ref={bokeh}>
        {lights.map((l) => (
          <sprite key={l.key} position={l.pos} scale={[l.scale, l.scale, 1]} material={l.mat} />
        ))}
      </group>
    </>
  );
}

export default function SnowField3D() {
  return (
    <Canvas
      dpr={1}
      gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }}
      camera={{ position: [0, 0, 5], fov: 55, near: 0.1, far: 40 }}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0 }}
      aria-hidden
    >
      <Scene />
    </Canvas>
  );
}

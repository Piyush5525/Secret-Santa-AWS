import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded } from '../../utils/math';

interface BokehProps {
  count?: number;
  spread?: [number, number];
  depth?: number;
  z?: number;
  size?: number;
  colors?: string[];
  seed?: number;
}

const vertex = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  attribute float aRand;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vPulse;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.25 + aRand * 20.0) * 0.15;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.6 + aRand) * uPixelRatio * (30.0 / -mv.z);
    vColor = aColor;
    vPulse = 0.55 + 0.45 * sin(uTime * (0.6 + aRand) + aRand * 40.0);
  }
`;

const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vPulse;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float disc = smoothstep(0.5, 0.42, d);
    float core = smoothstep(0.5, 0.0, d) * 0.6;
    float a = (disc * 0.35 + core) * vPulse;
    gl_FragColor = vec4(vColor, a * 0.55);
  }
`;

/** Out-of-focus warm lights for depth — the "film lens" layer behind scenes. */
export function Bokeh({
  count = 70,
  spread = [26, 12],
  depth = 6,
  z = -14,
  size = 14,
  colors = ['#FFC977', '#E9CD94', '#FF8A5B', '#FFE6B0', '#B52F35'],
  seed = 7,
}: BokehProps) {
  const dpr = useThree((s) => s.viewport.dpr);
  const mat = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const rand = seeded(seed);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const r = new Float32Array(count);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * spread[0];
      pos[i * 3 + 1] = (rand() - 0.35) * spread[1];
      pos[i * 3 + 2] = z + (rand() - 0.5) * depth;
      c.set(colors[Math.floor(rand() * colors.length)]);
      col.set([c.r, c.g, c.b], i * 3);
      r[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(r, 1));
    return g;
  }, [count, spread, depth, z, colors, seed]);

  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uSize: { value: size }, uPixelRatio: { value: dpr } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame((_, dt) => {
    if (mat.current) mat.current.uniforms.uTime.value += Math.min(dt, 0.05);
  });

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

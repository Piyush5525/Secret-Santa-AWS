import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded } from '../../utils/math';
import { useDeviceTier } from '../../hooks/useDeviceTier';

interface SnowProps {
  count?: number;
  area?: [number, number, number];
  center?: [number, number, number];
  size?: number;
  speed?: number;
  opacity?: number;
  color?: string;
}

const vertex = /* glsl */ `
  uniform float uTime;
  uniform float uHeight;
  uniform float uSpeed;
  uniform float uSize;
  uniform float uPixelRatio;
  attribute float aRand;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    float fall = uTime * uSpeed * (0.35 + aRand * 0.65);
    p.y = mod(p.y - fall, uHeight) - uHeight * 0.5;
    p.x += sin(uTime * 0.5 + aRand * 31.0) * 0.4;
    p.z += cos(uTime * 0.35 + aRand * 17.0) * 0.3;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float depth = -mv.z;
    gl_PointSize = uSize * (0.45 + aRand * 0.9) * uPixelRatio * (34.0 / depth);
    vAlpha = smoothstep(70.0, 6.0, depth) * smoothstep(0.3, 2.5, depth);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(uColor, a * vAlpha * uOpacity);
  }
`;

/**
 * GPU-animated snowfall. Positions never touch React state or the CPU after
 * creation; only one uniform changes per frame.
 */
export function Snow({
  count,
  area = [30, 18, 24],
  center = [0, 2, -4],
  size = 1,
  speed = 0.6,
  opacity = 0.85,
  color = '#F7F4EE',
}: SnowProps) {
  const tier = useDeviceTier();
  const n = count ?? (tier === 'high' ? 2200 : tier === 'mid' ? 1000 : 600);
  const dpr = useThree((s) => s.viewport.dpr);
  const mat = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const rand = seeded(42);
    const pos = new Float32Array(n * 3);
    const r = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rand() - 0.5) * area[0];
      pos[i * 3 + 1] = rand() * area[1];
      pos[i * 3 + 2] = (rand() - 0.5) * area[2];
      r[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(r, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
    return g;
  }, [n, area]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uHeight: { value: area[1] },
      uSpeed: { value: speed },
      uSize: { value: size * 3.2 },
      uPixelRatio: { value: dpr },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame((_, dt) => {
    if (mat.current) mat.current.uniforms.uTime.value += Math.min(dt, 0.05);
  });

  return (
    <points geometry={geometry} position={center} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </points>
  );
}

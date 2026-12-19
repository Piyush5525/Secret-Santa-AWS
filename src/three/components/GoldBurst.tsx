import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded, damp } from '../../utils/math';
import type { ProgressRef } from '../types';

interface GoldBurstProps {
  progressRef: ProgressRef;
  count?: number;
  position?: [number, number, number];
  /** Height the particles rise to at full progress. */
  height?: number;
}

const vertex = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform float uHeight;
  uniform float uPixelRatio;
  attribute vec3 aDir;
  attribute float aRand;
  varying float vAlpha;
  void main() {
    float t = clamp(uProgress * (0.8 + aRand * 0.6) - aRand * 0.15, 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - t, 3.0);
    float ang = aRand * 6.2831 + uTime * (0.3 + aRand * 0.5) + ease * 3.0;
    float r = aDir.x * ease * (1.0 + ease);
    vec3 p = vec3(cos(ang) * r, ease * uHeight * aDir.y, sin(ang) * r);
    p.y += sin(uTime * 1.5 + aRand * 20.0) * 0.06 * ease;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (2.0 + aRand * 5.0) * uPixelRatio * (12.0 / -mv.z);
    float twinkle = 0.6 + 0.4 * sin(uTime * 6.0 + aRand * 50.0);
    vAlpha = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.75, 1.0, t) * 0.6) * twinkle;
  }
`;

const fragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    vec3 col = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.95, 0.82), a);
    gl_FragColor = vec4(col * vec3(1.6, 1.25, 0.7), a * vAlpha);
  }
`;

/** Golden sparkles spiralling up out of an opened gift. */
export function GoldBurst({ progressRef, count = 420, position = [0, 0, 0], height = 3.2 }: GoldBurstProps) {
  const dpr = useThree((s) => s.viewport.dpr);
  const mat = useRef<THREE.ShaderMaterial>(null);
  const smooth = useRef(0);

  const geometry = useMemo(() => {
    const rand = seeded(11);
    const pos = new Float32Array(count * 3);
    const dir = new Float32Array(count * 3);
    const r = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      dir[i * 3] = 0.2 + rand() * 1.4;
      dir[i * 3 + 1] = 0.3 + rand() * 0.9;
      r[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(r, 1));
    return g;
  }, [count]);

  const uniforms = useMemo(
    () => ({ uProgress: { value: 0 }, uTime: { value: 0 }, uHeight: { value: height }, uPixelRatio: { value: dpr } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame((_, dt) => {
    if (!mat.current) return;
    smooth.current = damp(smooth.current, progressRef.current, 5, dt);
    mat.current.uniforms.uProgress.value = smooth.current;
    mat.current.uniforms.uTime.value += Math.min(dt, 0.05);
  });

  return (
    <points geometry={geometry} position={position} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
}

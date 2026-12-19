import { lazy, Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor, AdaptiveEvents } from '@react-three/drei';
import { Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { WORLD_BG } from './worldColors';
import { WebGLBoundary } from '../components/WebGLBoundary';
import { SafeEffectComposer } from '../components/SafeEffectComposer';

const StoryWorld = lazy(() => import('./StoryWorld'));

/**
 * The one fixed canvas behind the entire landing page. Chapters scroll over
 * it while the camera travels through a single continuous winter world, so
 * the background never changes.
 *
 * Smoothness: resolution starts conservative per device tier and adapts —
 * PerformanceMonitor lowers it (and drops the glow pass) if frames stall,
 * and raises it again when there is headroom.
 */
export function StoryCanvas() {
  const reduced = useReducedMotion();
  const tier = useDeviceTier();
  // Fixed resolution per tier. Changing DPR mid-scroll re-allocates every buffer and causes a
  // visible hitch, so it only ever steps down, once, if the device can't keep up.
  const deviceDpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const start = Math.min(deviceDpr, tier === 'high' ? 1.25 : tier === 'mid' ? 1 : 0.75);
  const [dpr, setDpr] = useState(start);
  const [glow, setGlow] = useState(tier === 'high');

  return (
    <div
      aria-hidden
      style={{ position: 'fixed', inset: 0, zIndex: 0, background: `radial-gradient(120% 80% at 50% 30%, #163528, ${WORLD_BG})` }}
    >
      {/* If WebGL fails, only the 3D world goes: the gradient background above stays. */}
      <WebGLBoundary>
      <Suspense fallback={null}>
        <Canvas
          dpr={dpr}
          frameloop={reduced ? 'demand' : 'always'}
          camera={{ position: [0, 2.3, 7.6], fov: 40, near: 0.1, far: 400 }}
          onCreated={({ gl }) => {
            // Skip the synchronous shader-error readback (a stall every time a shader compiles).
            gl.debug.checkShaderErrors = import.meta.env.DEV;
            if (import.meta.env.DEV || location.search.includes('glstats')) (window as unknown as { __gl?: unknown }).__gl = gl;
          }}
          gl={{ antialias: tier === 'high', powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        >
          <PerformanceMonitor
            bounds={() => [40, 55]}
            flipflops={1}
            onDecline={() => {
              setGlow(false);
              setDpr((d) => Math.max(0.65, +(d * 0.8).toFixed(2)));
            }}
          />
          <AdaptiveEvents />
          <StoryWorld />
          {glow && (
            <SafeEffectComposer multisampling={0}>
              <Bloom mipmapBlur intensity={0.8} luminanceThreshold={0.84} luminanceSmoothing={0.2} />
              <Vignette eskil={false} offset={0.22} darkness={0.7} />
            </SafeEffectComposer>
          )}
        </Canvas>
      </Suspense>
      </WebGLBoundary>
    </div>
  );
}

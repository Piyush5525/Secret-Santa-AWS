import { lazy, Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor, AdaptiveEvents } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { WORLD_BG } from './worldColors';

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
  const start = tier === 'high' ? 1.5 : tier === 'mid' ? 1.0 : 0.75;
  const [dpr, setDpr] = useState(start);
  const [glow, setGlow] = useState(tier === 'high');

  return (
    <div
      aria-hidden
      style={{ position: 'fixed', inset: 0, zIndex: 0, background: `radial-gradient(120% 80% at 50% 30%, #163528, ${WORLD_BG})` }}
    >
      <Suspense fallback={null}>
        <Canvas
          dpr={dpr}
          frameloop={reduced ? 'demand' : 'always'}
          camera={{ position: [0, 2.3, 7.6], fov: 40, near: 0.1, far: 400 }}
          gl={{ antialias: tier === 'high', powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        >
          <PerformanceMonitor
            bounds={() => [45, 58]}
            flipflops={3}
            onDecline={() => {
              setGlow(false);
              setDpr((d) => Math.max(0.6, +(d - 0.2).toFixed(2)));
            }}
            onIncline={() => setDpr((d) => Math.min(start, +(d + 0.1).toFixed(2)))}
          />
          <AdaptiveEvents />
          <StoryWorld />
          {glow && (
            <EffectComposer multisampling={0}>
              <Bloom mipmapBlur intensity={0.8} luminanceThreshold={0.84} luminanceSmoothing={0.2} />
              <Vignette eskil={false} offset={0.22} darkness={0.7} />
            </EffectComposer>
          )}
        </Canvas>
      </Suspense>
    </div>
  );
}

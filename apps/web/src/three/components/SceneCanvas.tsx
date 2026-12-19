import { Suspense, type CSSProperties, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useNearViewport } from '../../hooks/useNearViewport';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { WebGLBoundary } from './WebGLBoundary';
import { SafeEffectComposer } from './SafeEffectComposer';

interface SceneCanvasProps {
  children: ReactNode;
  camera?: { position: [number, number, number]; fov?: number };
  bloom?: number;
  vignette?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Rendered (DOM) while the canvas is not mounted or loading. */
  fallback?: ReactNode;
  /** Mount distance outside the viewport. */
  rootMargin?: string;
  label: string;
}

/**
 * Shared canvas wrapper. Lazily mounts WebGL only when its section is near the
 * viewport, scales DPR and post-processing by device tier, and renders on
 * demand when reduced motion is requested.
 */
export function SceneCanvas({
  children,
  camera = { position: [0, 0, 6], fov: 40 },
  bloom = 0.7,
  vignette = true,
  className,
  style,
  fallback,
  rootMargin,
  label,
}: SceneCanvasProps) {
  const [ref, near] = useNearViewport<HTMLDivElement>(rootMargin);
  const reduced = useReducedMotion();
  const tier = useDeviceTier();
  const dpr: [number, number] = tier === 'high' ? [1, 1.75] : tier === 'mid' ? [1, 1.4] : [0.8, 1.1];
  const usePost = tier !== 'low' && bloom > 0;

  return (
    <div
      ref={ref}
      className={className}
      style={{ position: 'absolute', inset: 0, ...style }}
      role="img"
      aria-label={label}
    >
      {!near && fallback}
      {near && (
        <WebGLBoundary fallback={fallback}>
        <Suspense fallback={fallback ?? null}>
          <Canvas
            dpr={dpr}
            frameloop={reduced ? 'demand' : 'always'}
            camera={{ position: camera.position, fov: camera.fov ?? 40, near: 0.1, far: 200 }}
            gl={{
              antialias: tier !== 'low',
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.05,
            }}
            shadows={tier === 'high'}
          >
            {children}
            {usePost && (
              <SafeEffectComposer multisampling={0}>
                <Bloom mipmapBlur intensity={bloom} luminanceThreshold={0.82} luminanceSmoothing={0.2} />
                <Vignette eskil={false} offset={0.22} darkness={vignette ? 0.72 : 0} />
              </SafeEffectComposer>
            )}
          </Canvas>
        </Suspense>
        </WebGLBoundary>
      )}
    </div>
  );
}

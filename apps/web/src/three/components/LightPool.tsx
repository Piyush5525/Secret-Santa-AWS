import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * A fixed pool of point lights shared by the whole scene.
 *
 * Three.js bakes the number of lights into every shader. If lights live inside groups that are
 * shown and hidden while you scroll, the count changes and every material recompiles at once:
 * that was the big stutter between chapters. Instead, scenes place <PoolLight> markers, and each
 * frame the pool moves its few real lights to the strongest markers nearest the camera.
 * The light count never changes, so nothing recompiles.
 */

export interface PoolLightHandle {
  /** Animate this like a PointLight's intensity. */
  intensity: number;
  color: THREE.Color;
  object: THREE.Object3D;
}

interface Marker {
  handle: PoolLightHandle;
  distance: number;
  decay: number;
}

const markers = new Set<Marker>();

interface PoolLightProps {
  position?: [number, number, number];
  color?: THREE.ColorRepresentation;
  intensity?: number;
  distance?: number;
  decay?: number;
}

export const PoolLight = forwardRef<PoolLightHandle, PoolLightProps>(function PoolLight(
  { position, color = '#ffffff', intensity = 1, distance = 8, decay = 2 },
  ref,
) {
  const obj = useRef<THREE.Object3D>(null);
  const handle = useMemo<PoolLightHandle>(() => ({ intensity, color: new THREE.Color(color), object: null as unknown as THREE.Object3D }), []); // eslint-disable-line react-hooks/exhaustive-deps
  handle.color.set(color);
  useImperativeHandle(ref, () => handle, [handle]);
  // Props only seed the intensity; animated lights drive it through the handle.
  useLayoutEffect(() => {
    handle.intensity = intensity;
  }, [handle, intensity]);
  useLayoutEffect(() => {
    handle.object = obj.current!;
    const m: Marker = { handle, distance, decay };
    markers.add(m);
    return () => {
      markers.delete(m);
    };
  }, [handle, distance, decay]);
  return <object3D ref={obj} position={position} />;
});

function shown(o: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** Mount once per canvas. `count` real point lights serve every PoolLight marker. */
export function LightPool({ count = 4 }: { count?: number }) {
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  const { camera } = useThree();
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const ranked = useMemo<{ m: Marker; score: number; pos: THREE.Vector3 }[]>(() => [], []);

  useFrame(() => {
    ranked.length = 0;
    markers.forEach((m) => {
      const o = m.handle.object;
      if (!o || m.handle.intensity <= 0.001 || !shown(o)) return;
      o.getWorldPosition(tmp);
      const d = tmp.distanceTo(camera.position);
      // Strong, near lights win. Lights beyond their own reach plus a margin barely matter.
      const score = m.handle.intensity / (1 + d * d * 0.02);
      ranked.push({ m, score, pos: tmp.clone() });
    });
    ranked.sort((a, b) => b.score - a.score);
    for (let i = 0; i < count; i++) {
      const l = lights.current[i];
      if (!l) continue;
      const r = ranked[i];
      if (!r) {
        l.intensity = 0;
        continue;
      }
      l.position.copy(r.pos);
      l.color.copy(r.m.handle.color);
      l.intensity = r.m.handle.intensity;
      l.distance = r.m.distance;
      l.decay = r.m.decay;
    }
  });

  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <pointLight key={i} ref={(l) => (lights.current[i] = l)} intensity={0} />
      ))}
    </>
  );
}

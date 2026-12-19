import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { tex } from '../materials/realistic';

/**
 * Photographic snowy spruces drawn as camera-facing cards ("billboards"). Hundreds of them cost a
 * couple of draw calls and look far more real than modelled cones. Two tree photos alternate.
 */
const VARIANTS = [
  { file: 'tree1.webp', aspect: 329 / 768 },
  { file: 'tree2.webp', aspect: 409 / 768 },
];

const cache = new Map<string, { geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial }>();

function variant(i: number, tint: string) {
  const v = VARIANTS[i];
  const key = `${i}|${tint}`;
  const hit = cache.get(key);
  if (hit) return hit;
  // 1 unit = the old spruce's height scale, so existing layouts keep their sizes.
  const h = 2.4;
  const geo = new THREE.PlaneGeometry(h * v.aspect, h).translate(0, h / 2 - 0.04, 0);
  const mat = new THREE.MeshBasicMaterial({ map: tex(v.file), color: tint, alphaTest: 0.45, side: THREE.DoubleSide });
  // Turn every instance to face the camera (around its base), keeping fog and instancing.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
       vec2 billboardScale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
       mvPosition.xy += position.xy * billboardScale;
       gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  mat.customProgramCacheKey = () => 'tree-card';
  const out = { geo, mat };
  cache.set(key, out);
  return out;
}

export interface TreeItem {
  position: [number, number, number];
  scale: number;
}

export function TreeCards({ items, tint = '#7a8b97' }: { items: TreeItem[]; tint?: string }) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const groups = useMemo(() => VARIANTS.map((_, v) => items.filter((_, i) => i % VARIANTS.length === v)), [items]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    groups.forEach((list, v) => {
      const m = refs.current[v];
      if (!m) return;
      list.forEach((p, i) => {
        o.position.set(...p.position);
        o.scale.setScalar(p.scale * (0.92 + ((i * 37) % 17) / 100));
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.count = list.length;
      m.instanceMatrix.needsUpdate = true;
    });
  }, [groups]);
  return (
    <>
      {VARIANTS.map((_, v) => {
        const { geo, mat } = variant(v, tint);
        return <instancedMesh key={v} ref={(m) => (refs.current[v] = m)} args={[geo, mat, Math.max(1, groups[v].length)]} frustumCulled={false} />;
      })}
    </>
  );
}

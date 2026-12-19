import { useLayoutEffect, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Bakes every static mesh inside it into one mesh per material, so a detailed cottage costs a
 * handful of draw calls instead of sixty. Materials are kept (not copied), so animating a
 * material (for example windows lighting up) still works. Instanced meshes, multi-material
 * meshes and anything with `userData.dynamic` are left alone.
 */
export function StaticMerge({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();
    const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const consumed: THREE.Mesh[] = [];
    const m = new THREE.Matrix4();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material) || mesh.userData.dynamic) return;
      let g = mesh.geometry.clone();
      for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
      if (!g.attributes.uv || !g.attributes.normal) return;
      if (g.index) g = g.toNonIndexed();
      g.applyMatrix4(m.multiplyMatrices(inv, mesh.matrixWorld));
      const list = buckets.get(mesh.material as THREE.Material) ?? [];
      list.push(g);
      buckets.set(mesh.material as THREE.Material, list);
      consumed.push(mesh);
    });
    const merged: THREE.Mesh[] = [];
    buckets.forEach((list, mat) => {
      const g = mergeGeometries(list);
      list.forEach((x) => x.dispose());
      if (!g) return;
      const mesh = new THREE.Mesh(g, mat);
      root.add(mesh);
      merged.push(mesh);
    });
    consumed.forEach((c) => (c.visible = false));
    return () => {
      merged.forEach((x) => {
        root.remove(x);
        x.geometry.dispose();
      });
      consumed.forEach((c) => (c.visible = true));
    };
  }, []);
  return <group ref={ref}>{children}</group>;
}

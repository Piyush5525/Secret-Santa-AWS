import * as THREE from 'three';
import { clamp, easeInOutCubic } from '../../utils/math';

/** World positions of each chapter's "station" in the one continuous world. */
export const STATIONS = {
  gift: new THREE.Vector3(2.3, 1.2, 0), // the hero gift that opens in chapter one
  village: new THREE.Vector3(-28, 0, -28),
  tag: new THREE.Vector3(-40, 3.2, -52),
  wish: new THREE.Vector3(-8, 4.2, -84),
  tree: new THREE.Vector3(12, 0, -104),
  journey: new THREE.Vector3(0, 0, -140),
};

export interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const add = (a: THREE.Vector3, x: number, y: number, z: number) => a.clone().add(v(x, y, z));

/**
 * Camera pose while holding on chapter `i` at local progress `t` (0..1).
 * `compact` = narrow screens, where copy sits at the bottom.
 */
export function holdPose(i: number, t: number, compact: boolean): Pose {
  const S = STATIONS;
  switch (i) {
    case 0: // hero — gift to the right of the headline (above it on narrow screens)
      return compact
        ? { pos: v(2.3, 1.1, 9.4), look: v(2.3, 0.15, 0) }
        : { pos: v(0, 2.3, 7.6), look: v(0.75, 1.55, 0) };
    case 1: {
      // story — centred on the gift, then dive into its light
      const dive = easeInOutCubic(clamp((t - 0.78) / 0.22));
      const z = compact ? 10 : 6.6;
      // Look high first (gift sits low, clear of the headline), then settle on it once the headline fades.
      const settle = easeInOutCubic(clamp((t - 0.06) / 0.18));
      return {
        pos: v(2.3, THREE.MathUtils.lerp(2.9, 3.9, dive), THREE.MathUtils.lerp(z, 2.6, dive)),
        look: v(2.3, THREE.MathUtils.lerp(THREE.MathUtils.lerp(3.1, 1.55, settle), 2.0, dive), 0),
      };
    }
    case 2: {
      // circle — slow orbit over the village as windows light up
      const a = -0.6 + t * 1.1;
      const r = (compact ? 13 : 11) - t * 2;
      return { pos: add(S.village, Math.sin(a) * r, 5.4 - t * 1.4, Math.cos(a) * r), look: add(S.village, 0, 0.4, 0) };
    }
    case 3: // secret — face to face with the golden tag
      return { pos: add(S.tag, 0, 0.3, compact ? 7.4 : 5.4), look: add(S.tag, 0, 0.3, 0) };
    case 4: // interlude — look up into the falling snow
      return { pos: v(-26, 6 + t, -62), look: v(-16, 10.5, -84) };
    case 5: // wishlists — drift among floating gifts
      return { pos: add(S.wish, THREE.MathUtils.lerp(-0.8, 0.8, t), 0, compact ? 10 : 8), look: S.wish.clone() };
    case 6: // Secret Tree — tree to the left of the message panel
      return compact
        ? { pos: add(S.tree, 0, 3.1, 10.8), look: add(S.tree, 0, 2.9, 0) }
        : { pos: add(S.tree, 1.4, 3.15, 9.4), look: add(S.tree, 1.4, 2.95, 0) };
    case 7: // journey — moon, sky and sleigh above a sleeping village
      return compact
        ? { pos: add(S.journey, 0, 3.4, 17), look: add(S.journey, 0, 7.6, -8) }
        : { pos: add(S.journey, 0, 3.4, 13), look: add(S.journey, 0, 5.2, -8) };
    default: // final — rise into the starry sky
      return { pos: add(S.journey, 0, 5 + t * 2, 9), look: add(S.journey, 0, 15 + t * 4, -30) };
  }
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

/**
 * Pose for a continuous chapter position. Each chapter holds for most of its
 * scroll range, then the camera flies (with a gentle arc) to the next station
 * while the next chapter's text scrolls in.
 */
export function poseAt(chapter: number, travelFrac: number[], compact: boolean, out: Pose) {
  const i = Math.max(0, Math.floor(chapter));
  const t = chapter - i;
  const tf = clamp(travelFrac[i] ?? 0.5, 0.05, 1);
  const holdEnd = 1 - tf;
  if (t <= holdEnd || i >= 8) {
    const p = holdPose(i, holdEnd > 0 ? clamp(t / holdEnd) : 1, compact);
    out.pos.copy(p.pos);
    out.look.copy(p.look);
    return out;
  }
  const u = easeInOutCubic((t - holdEnd) / tf);
  const a = holdPose(i, 1, compact);
  const b = holdPose(i + 1, 0, compact);
  out.pos.copy(tmpA.copy(a.pos).lerp(b.pos, u));
  out.look.copy(tmpB.copy(a.look).lerp(b.look, u));
  // Arc over the treetops when travelling between distant stations.
  const dist = a.pos.distanceTo(b.pos);
  out.pos.y += Math.sin(u * Math.PI) * Math.min(6, dist * 0.12);
  return out;
}

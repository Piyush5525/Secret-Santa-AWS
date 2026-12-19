import { useLayoutEffect, useRef, type RefObject } from 'react';
import { gsap, ScrollTrigger } from '../utils/gsap';
import { useReducedMotion } from './useReducedMotion';
import type { ProgressRef } from '../three/types';
import { registerChapter, storyState, type ChapterKey } from '../three/story/storyState';

interface Options {
  /** Registers this chapter's progress with the shared 3D story world. */
  chapter?: ChapterKey;
  /** Scroll distance the section stays pinned for, e.g. '+=250%'. */
  length?: string;
  pin?: boolean;
  start?: string;
  end?: string;
  /** Static progress used when reduced motion is on (no pinning, no scrub). */
  reducedValue?: number;
  /**
   * Adds DOM tweens to a timeline whose total duration is 1, so a tween at
   * position 0.4 plays at 40% scroll progress — the same clock the 3D scene reads.
   */
  build?: (tl: gsap.core.Timeline, q: (selector: string) => Element[]) => void;
  /** Applied instead of `build` under reduced motion to put DOM in its final state. */
  buildReduced?: (q: (selector: string) => Element[]) => void;
}

/**
 * Connects a section to GSAP ScrollTrigger. Writes progress and velocity into
 * refs (never React state) so the WebGL scene can read them in useFrame.
 * Animation logic lives here and in each section's `build`; components stay
 * purely presentational.
 */
export function useScrollScene(root: RefObject<HTMLElement | null>, opts: Options = {}) {
  const progress = useRef<number>(0) as ProgressRef;
  const velocity = useRef<number>(0) as ProgressRef;
  const reduced = useReducedMotion();
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useLayoutEffect(() => {
    const key = optsRef.current.chapter;
    if (!key) return;
    registerChapter(key, progress);
    if (key === 'tree') storyState.velocity = velocity;
  }, [progress, velocity]);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const { length = '+=200%', pin = true, start, end, reducedValue = 1, build, buildReduced } = optsRef.current;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(el) as (s: string) => Element[];
      if (reduced) {
        progress.current = reducedValue;
        buildReduced?.(q);
        return;
      }
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: el,
          start: start ?? (pin ? 'top top' : 'top 80%'),
          end: end ?? (pin ? length : 'bottom 20%'),
          pin,
          scrub: true,
          anticipatePin: 1,
          onUpdate: (s) => {
            progress.current = s.progress;
            velocity.current = s.getVelocity();
          },
          onLeave: () => (velocity.current = 0),
          onLeaveBack: () => (velocity.current = 0),
        },
      });
      tl.to({}, { duration: 1 }, 0);
      build?.(tl, q);
    }, el);
    return () => ctx.revert();
  }, [root, reduced, progress, velocity]);

  return { progress, velocity };
}

export { ScrollTrigger };

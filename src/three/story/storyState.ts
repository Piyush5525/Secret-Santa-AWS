import type { ProgressRef } from '../types';

/**
 * Shared, mutable story state for the one continuous landing-page world.
 * DOM chapters register their GSAP progress refs here; the single fixed
 * canvas reads them every frame. Nothing here triggers React renders.
 */
export type ChapterKey = 'hero' | 'story' | 'circle' | 'secret' | 'interlude' | 'wishlists' | 'tree' | 'journey' | 'final';

export const CHAPTERS: ChapterKey[] = ['hero', 'story', 'circle', 'secret', 'interlude', 'wishlists', 'tree', 'journey', 'final'];

const zero: ProgressRef = { current: 0 };

export const storyState = {
  /** Continuous chapter position: 2.4 = 40% through chapter 2. */
  chapter: 0,
  refs: {} as Partial<Record<ChapterKey, ProgressRef>>,
  velocity: { current: 0 } as ProgressRef,
};

export function registerChapter(key: ChapterKey, ref: ProgressRef) {
  storyState.refs[key] = ref;
}

export function chapterProgress(key: ChapterKey): ProgressRef {
  return storyState.refs[key] ?? zero;
}

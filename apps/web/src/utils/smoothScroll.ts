import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './gsap';

/**
 * One Lenis instance for the whole app, driven by GSAP's ticker so pinned
 * ScrollTrigger scenes and smooth scrolling share the same clock.
 * (Skiper UI's scroll components use Lenis too.)
 */
let lenis: Lenis | null = null;
let tick: ((time: number) => void) | null = null;

export function startSmoothScroll() {
  if (lenis) return lenis;
  // lerp (not a fixed duration) keeps the page glued to the wheel: smooth, but never trailing behind.
  lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 1, touchMultiplier: 1.2, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  tick = (time) => lenis?.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

export function stopSmoothScroll() {
  if (tick) gsap.ticker.remove(tick);
  lenis?.destroy();
  lenis = null;
  tick = null;
  gsap.ticker.lagSmoothing(500, 33);
}

/** Scroll to an element or y position, smoothly when Lenis is running. */
export function scrollToTarget(target: HTMLElement | number, immediate = false) {
  if (lenis) {
    lenis.scrollTo(target, { immediate, offset: 0, duration: 1.6 });
    return;
  }
  const top = typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top, behavior: immediate ? 'auto' : 'smooth' });
}

export function setScrollLocked(locked: boolean) {
  if (!lenis) return;
  if (locked) lenis.stop();
  else lenis.start();
}

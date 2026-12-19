import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from '../navigation/Navbar';
import { Footer } from './Footer';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { startSmoothScroll, stopSmoothScroll, scrollToTarget } from '../../utils/smoothScroll';
import { ScrollTrigger } from '../../utils/gsap';

/** Navbar + page + footer, Lenis smooth scrolling, and scroll reset between routes. */
export function PublicLayout() {
  const { pathname, hash } = useLocation();
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    startSmoothScroll();
    return () => stopSmoothScroll();
  }, [reduced]);

  useEffect(() => {
    if (!hash) {
      scrollToTarget(0, true);
      // New page heights → recompute pin positions.
      requestAnimationFrame(() => ScrollTrigger.refresh());
    }
  }, [pathname, hash]);

  return (
    <>
      <a href="#main" className="visually-hidden">
        Skip to content
      </a>
      <Navbar />
      <div id="main">
        <Outlet />
      </div>
      <Footer />
    </>
  );
}

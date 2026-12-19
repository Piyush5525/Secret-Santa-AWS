import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ScrollTrigger } from '../../utils/gsap';
import { HeroSection } from './sections/HeroSection';
import { StorySection } from './sections/StorySection';
import { CircleSection } from './sections/CircleSection';
import { SecretSection } from './sections/SecretSection';
import { WishlistSection } from './sections/WishlistSection';
import { SecretTreeSection } from './sections/SecretTreeSection';
import { JourneySection } from './sections/JourneySection';
import { FinalCtaSection } from './sections/FinalCtaSection';
import { InterludeSection } from './sections/InterludeSection';
import { scrollToTarget } from '../../utils/smoothScroll';
import { StoryCanvas } from '../../three/story/StoryCanvas';

/**
 * The public cinematic landing page — one continuous Christmas story. A single
 * fixed 3D world sits behind every chapter; scrolling moves the camera through it.
 */
export default function LandingPage() {
  const { hash } = useLocation();

  // Pins change document height once fonts settle; recalculate positions.
  useEffect(() => {
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  }, []);

  // Deep links such as /#secret-tree scroll to the right chapter.
  useEffect(() => {
    if (!hash) return;
    const id = hash.slice(1);
    const go = () => {
      const el = document.getElementById(id);
      if (!el) return;
      // Pinned chapters sit inside a pin-spacer; scroll to the spacer's start.
      const target = el.parentElement?.classList.contains('pin-spacer') ? el.parentElement : el;
      scrollToTarget(target.getBoundingClientRect().top + window.scrollY);
    };
    const t = window.setTimeout(go, 60);
    return () => window.clearTimeout(t);
  }, [hash]);

  return (
    <>
      <StoryCanvas />
      <main style={{ position: 'relative', zIndex: 1 }}>
      <HeroSection />
      <StorySection />
      <CircleSection />
      <SecretSection />
      <InterludeSection />
      <WishlistSection />
      <SecretTreeSection />
      <JourneySection />
      <FinalCtaSection />
      </main>
    </>
  );
}

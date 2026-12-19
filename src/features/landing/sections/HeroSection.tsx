import { useLayoutEffect, useRef } from 'react';
import { Gift, Users, ChevronDown } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useScrollScene } from '../../../hooks/useScrollScene';
import { useReducedMotion } from '../../../hooks/useReducedMotion';
import { gsap } from '../../../utils/gsap';
import styles from '../Landing.module.css';

const HEADLINE = ['A', 'little', 'mystery.'];
const HEADLINE_2 = ['A', 'lot', 'of', 'Christmas', 'magic.'];

export function HeroSection() {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();

  useScrollScene(root, {
    chapter: 'hero',
    pin: false,
    start: 'top top',
    end: 'bottom top',
    reducedValue: 0,
    build: (tl, q) => {
      tl.to(q('[data-anim="copy"]'), { y: -120, opacity: 0, duration: 0.7 }, 0);
      tl.to(q('[data-anim="cue"]'), { opacity: 0, duration: 0.2 }, 0);
    },
  });

  // Intro: words rise out of soft focus, one after another.
  useLayoutEffect(() => {
    if (reduced || !root.current) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ delay: 0.25 });
      tl.from('[data-anim="eyebrow"]', { opacity: 0, y: 16, duration: 0.8 })
        .from('[data-anim="word"]', { opacity: 0, yPercent: 60, filter: 'blur(10px)', duration: 1.1, stagger: 0.07, ease: 'power4.out' }, '-=0.4')
        .from('[data-anim="lead"]', { opacity: 0, y: 20, duration: 0.9 }, '-=0.6')
        .from('[data-anim="cta"] > *', { opacity: 0, y: 18, duration: 0.7, stagger: 0.1 }, '-=0.6')
        .from('[data-anim="cue"]', { opacity: 0, duration: 0.8 }, '-=0.2');
    }, root);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <section data-chapter="0" ref={root} className={`${styles.hero}`} aria-labelledby="hero-title">
      <div className={styles.heroShade} aria-hidden />

      <div className={`container ${styles.heroInner}`}>
        <div className={styles.heroCopy} data-anim="copy">
          <span className="eyebrow" data-anim="eyebrow">
            Secret Santa, reimagined
          </span>
          <h1 id="hero-title" className={styles.heroTitle}>
            <span className={styles.line}>
              {HEADLINE.map((w, i) => (
                <span key={i} className={styles.word} data-anim="word">
                  {w}&nbsp;
                </span>
              ))}
            </span>
            <span className={`${styles.line} display-italic`}>
              {HEADLINE_2.map((w, i) => (
                <span key={i} className={styles.word} data-anim="word">
                  {w}&nbsp;
                </span>
              ))}
            </span>
          </h1>
          <p className="lead" data-anim="lead">
            Bring your favourite people together, exchange thoughtful surprises and make this Christmas unforgettable.
          </p>
          <div className={styles.ctaRow} data-anim="cta">
            <Button to="/signup" size="lg" icon={<Gift />}>
              Create Your Circle
            </Button>
            <Button to="/login" size="lg" variant="ghost" icon={<Users />}>
              Join a Circle
            </Button>
          </div>
        </div>
      </div>

      <a href="#story" className={styles.scrollCue} data-anim="cue">
        <span>Scroll to begin the story</span>
        <ChevronDown size={18} />
      </a>
    </section>
  );
}

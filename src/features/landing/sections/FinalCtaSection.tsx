import { useRef } from 'react';
import { Gift, ArrowRight } from 'lucide-react';
import { useScrollScene } from '../../../hooks/useScrollScene';
import { Button } from '../../../components/ui/Button';
import { BlurWords, Rise } from '../../../components/ui/Reveal';
import styles from '../Landing.module.css';

/** Section 8 — the closing invitation (Framer Motion reveals). */
export function FinalCtaSection() {
  const root = useRef<HTMLElement>(null);
  useScrollScene(root, { chapter: 'final', pin: false, start: 'top bottom', end: 'bottom bottom', reducedValue: 1 });
  return (
    <section data-chapter="8" ref={root} className={`${styles.finalCta}`} aria-labelledby="final-title">
      <div className={styles.finalGlow} aria-hidden />
      <div className={`container ${styles.finalInner}`}>
        <Rise>
          <span className="eyebrow">The final chapter is yours</span>
        </Rise>
        <h2 id="final-title">
          <BlurWords text="Make someone’s Christmas" />{' '}
          <em className="display-italic">
            <BlurWords text="unforgettable." delay={0.35} />
          </em>
        </h2>
        <Rise delay={0.25}>
          <p className="lead">Create your circle. Share the magic. Keep the surprise alive.</p>
        </Rise>
        <Rise delay={0.4}>
          <div className={styles.ctaRow}>
            <Button to="/signup" size="lg" variant="gold" icon={<Gift />}>
              Start Your Secret Santa
            </Button>
            <Button to="/login" size="lg" variant="ghost" iconRight={<ArrowRight />}>
              Join an Event
            </Button>
          </div>
        </Rise>
      </div>
    </section>
  );
}

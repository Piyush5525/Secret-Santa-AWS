import { useRef } from 'react';
import { useScrollScene } from '../../../hooks/useScrollScene';
import { journeyStoryboard } from '../../../data/landing';
import { Play, Gift } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import styles from '../Landing.module.css';

/**
 * Section 7 — pinned. The sleigh crosses the moon while a storyboard previews
 * the six scenes of the full delivery film.
 */
export function JourneySection() {
  const root = useRef<HTMLElement>(null);
  useScrollScene(root, {
    chapter: 'journey',
    length: '+=220%',
    reducedValue: 0.5,
    build: (tl, q) => {
      tl.fromTo(q('[data-anim="bar"]'), { scaleX: 0 }, { scaleX: 1, duration: 1 }, 0);
      const n = journeyStoryboard.length;
      journeyStoryboard.forEach((s, i) => {
        tl.to(q(`[data-step="${s.id}"]`), { opacity: 1, duration: 0.04 }, (i / n) * 0.95);
        tl.to(q(`[data-step="${s.id}"] [data-dot]`), { backgroundColor: '#CBA66B', boxShadow: '0 0 16px #CBA66B', duration: 0.04 }, (i / n) * 0.95);
      });
    },
    buildReduced: (q) => {
      q('[data-step]').forEach((el) => ((el as HTMLElement).style.opacity = '1'));
      q('[data-anim="bar"]').forEach((el) => ((el as HTMLElement).style.transform = 'scaleX(1)'));
    },
  });

  return (
    <section data-chapter="7" id="journey" ref={root} className={styles.pinned} aria-labelledby="journey-title">
            <div className={styles.topShade} aria-hidden />

      <div className={`container ${styles.journeyHead}`}>
        <span className="eyebrow">Chapter six · Santa’s journey</span>
        <h2 id="journey-title">
          Your surprise deserves <em className="display-italic">a magical journey.</em>
        </h2>
        <p className="lead">
          Confirm a gift and watch a one-minute film: from the workshop bench to your recipient’s doorstep. It’s a celebration, not a courier tracker, so real delivery status is kept separately.
        </p>
        <div className={styles.ctaRow}>
          <Button to="/delivery/g-mug" variant="gold" icon={<Play />}>
            Watch the delivery film
          </Button>
          <Button to="/events/demo/gifts" variant="ghost" icon={<Gift />}>
            Choose a gift
          </Button>
        </div>
      </div>

      <div className={`container ${styles.storyboard}`}>
        <div className={styles.track}>
          <span className={styles.trackFill} data-anim="bar" />
        </div>
        <ol>
          {journeyStoryboard.map((s, i) => (
            <li key={s.id} data-step={s.id} className={styles.step}>
              <span className={styles.stepDot} data-dot />
              <span className={styles.stepNum}>Scene {i + 1}</span>
              <strong>{s.title}</strong>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

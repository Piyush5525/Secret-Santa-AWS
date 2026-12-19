import { useRef } from 'react';
import { useScrollScene } from '../../../hooks/useScrollScene';
import styles from '../Landing.module.css';

const BEATS = [
  { at: 0.2, text: 'It starts with a name drawn in secret…' },
  { at: 0.42, text: 'a ribbon loosened with care…' },
  { at: 0.62, text: 'and a lid lifted on something chosen just for them.' },
];

/** Section 2 — pinned. Scroll unties the ribbon, opens the gift and dives into its light. */
export function StorySection() {
  const root = useRef<HTMLElement>(null);
  useScrollScene(root, {
    chapter: 'story',
    length: '+=260%',
    reducedValue: 0.5,
    build: (tl, q) => {
      tl.to(q('[data-anim="headline"]'), { opacity: 0, y: -60, filter: 'blur(8px)', duration: 0.12 }, 0.1);
      BEATS.forEach((_, i) => {
        const el = q(`[data-beat="${i}"]`);
        tl.fromTo(el, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.07 }, BEATS[i].at);
        if (i < BEATS.length - 1) tl.to(el, { opacity: 0, y: -30, duration: 0.07 }, BEATS[i + 1].at - 0.04);
      });
      tl.to(q('[data-beat="2"]'), { opacity: 0, duration: 0.06 }, 0.8);
      tl.fromTo(q('[data-anim="flash"]'), { opacity: 0 }, { opacity: 1, duration: 0.14 }, 0.86);
    },
    buildReduced: (q) => {
      q('[data-beat="2"]').forEach((el) => ((el as HTMLElement).style.opacity = '1'));
    },
  });

  return (
    <section data-chapter="1" id="story" ref={root} className={styles.pinned} aria-labelledby="story-title">
      
      <div className={`container ${styles.storyOverlay}`}>
        <div data-anim="headline" className={styles.storyHeadline}>
          <span className="eyebrow">Chapter one · The magic of Secret Santa</span>
          <h2 id="story-title">
            Every great Christmas story starts with <em className="display-italic">a little surprise.</em>
          </h2>
        </div>
        {BEATS.map((b, i) => (
          <p key={i} data-beat={i} className={styles.beat}>
            {b.text}
          </p>
        ))}
      </div>
      <div data-anim="flash" className={styles.flash} aria-hidden />
    </section>
  );
}

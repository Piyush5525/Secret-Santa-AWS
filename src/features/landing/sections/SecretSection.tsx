import { useRef } from 'react';
import { Lock, EyeOff, Shuffle } from 'lucide-react';
import { useScrollScene } from '../../../hooks/useScrollScene';
import styles from '../Landing.module.css';

const POINTS = [
  { icon: Shuffle, title: 'Fair draws', text: 'Matches respect your exclusions, so no one draws their partner or themselves.' },
  { icon: EyeOff, title: 'Truly secret', text: 'Only you see your assignment. Not even the organiser can peek.' },
  { icon: Lock, title: 'Private by design', text: 'Names, emails and chats stay inside your circle.' },
];

/**
 * Section 4 — pinned. The golden tag hangs above the headline, turns over to
 * an engraved "?", then slides aside so the reveal has its own space.
 * No real identity is ever shown on the public page.
 */
export function SecretSection() {
  const root = useRef<HTMLElement>(null);
  useScrollScene(root, {
    chapter: 'secret',
    length: '+=200%',
    reducedValue: 1,
    build: (tl, q) => {
      tl.from(q('[data-anim="intro"] > *'), { opacity: 0, y: 30, duration: 0.08, stagger: 0.03 }, 0);
      tl.to(q('[data-anim="intro"]'), { opacity: 0, y: 30, filter: 'blur(8px)', duration: 0.1 }, 0.44);
      tl.fromTo(q('[data-anim="reveal"]'), { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: 0.14 }, 0.62);
      tl.fromTo(q('[data-anim="silhouette"]'), { opacity: 0, scale: 0.85, filter: 'blur(24px)' }, { opacity: 1, scale: 1, filter: 'blur(6px)', duration: 0.2 }, 0.64);
      tl.from(q('[data-anim="point"]'), { opacity: 0, y: 24, duration: 0.08, stagger: 0.05 }, 0.7);
    },
    buildReduced: (q) => {
      q('[data-anim="intro"]').forEach((el) => ((el as HTMLElement).style.display = 'none'));
    },
  });

  return (
    <section data-chapter="3" id="secret" ref={root} className={styles.pinned} aria-labelledby="secret-title">
      
      <div className={`container ${styles.secretOverlay}`}>
        <div className={styles.secretIntro} data-anim="intro">
          <span className="eyebrow">Chapter three · The secret assignment</span>
          <h2 id="secret-title">
            Shhh… <em className="display-italic">it’s a secret.</em>
          </h2>
        </div>

        <div className={styles.secretReveal} data-anim="reveal">
          <div className={styles.silhouetteWrap} aria-hidden>
            <div className={styles.silhouette} data-anim="silhouette">
              <svg viewBox="0 0 200 220">
                <defs>
                  <radialGradient id="sil" cx="50%" cy="40%" r="60%">
                    <stop offset="0" stopColor="#E9CD94" stopOpacity="0.55" />
                    <stop offset="1" stopColor="#CBA66B" stopOpacity="0.08" />
                  </radialGradient>
                </defs>
                <circle cx="100" cy="78" r="42" fill="url(#sil)" />
                <path d="M22 220c4-52 38-82 78-82s74 30 78 82Z" fill="url(#sil)" />
              </svg>
            </div>
            <span className={styles.silhouetteLabel}>Your recipient</span>
          </div>
          <div className={styles.secretPoints}>
            <h3 className={styles.secretSub}>Someone in your circle is waiting to be surprised.</h3>
            {POINTS.map((p) => (
              <div key={p.title} className={styles.point} data-anim="point">
                <span className={styles.pointIcon}>
                  <p.icon size={18} />
                </span>
                <div>
                  <strong>{p.title}</strong>
                  <p>{p.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

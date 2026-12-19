import { useRef } from 'react';
import { CalendarDays, Wallet, Users, Sparkles, Gift } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useScrollScene } from '../../../hooks/useScrollScene';
import { currency } from '../../../data/landing';
import styles from '../Landing.module.css';

const FIELDS = [
  { icon: Sparkles, label: 'Circle', value: 'The Winter Cabin Crew' },
  { icon: CalendarDays, label: 'Exchange', value: '24 December, 7 pm' },
  { icon: Wallet, label: 'Budget', value: `Up to ${currency}1,500` },
];
const JOINED_MEMBERS = 8;

/** Section 3 — pinned. Houses light up one by one as the circle fills. */
export function CircleSection() {
  const root = useRef<HTMLElement>(null);
  const count = useRef<HTMLSpanElement>(null);

  useScrollScene(root, {
    chapter: 'circle',
    length: '+=200%',
    reducedValue: 1,
    build: (tl, q) => {
      tl.from(q('[data-field]'), { opacity: 0, x: -24, duration: 0.08, stagger: 0.08 }, 0.02);
      const counter = { n: 0 };
      tl.to(counter, {
        n: JOINED_MEMBERS,
        duration: 0.6,
        ease: 'none',
        onUpdate: () => {
          if (count.current) count.current.textContent = String(Math.round(counter.n));
        },
      }, 0.1);
      tl.from(q('[data-anim="ready"]'), { opacity: 0, y: 12, duration: 0.08 }, 0.78);
    },
    buildReduced: () => {
      if (count.current) count.current.textContent = String(JOINED_MEMBERS);
    },
  });

  return (
    <section data-chapter="2" id="circle" ref={root} className={styles.pinned} aria-labelledby="circle-title">
            <div className={styles.sideShade} aria-hidden />

      <div className={`container ${styles.splitContent}`}>
        <div className={styles.copyBlock}>
          <span className="eyebrow">Chapter two · Create your circle</span>
          <h2 id="circle-title">
            Your people. Your Christmas. <em className="display-italic">Your little tradition.</em>
          </h2>
          <p className="lead">
            Set a date, a budget and a few house rules. Share one link and watch the windows light up as everyone joins.
          </p>

          <div className={styles.eventCard}>
            {FIELDS.map((f) => (
              <div key={f.label} className={styles.eventRow} data-field>
                <f.icon size={18} />
                <span className={styles.eventLabel}>{f.label}</span>
                <span className={styles.eventValue}>{f.value}</span>
              </div>
            ))}
            <div className={styles.eventRow} data-field>
              <Users size={18} />
              <span className={styles.eventLabel}>Joined</span>
              <span className={styles.eventValue}>
                <span ref={count}>0</span> of {JOINED_MEMBERS}
              </span>
            </div>
            <div className={styles.eventReady} data-anim="ready">
              <span className={styles.pulseDot} /> Everyone’s in. Ready to draw names.
            </div>
          </div>

          <Button to="/signup" size="lg" icon={<Gift />}>
            Create Your Circle
          </Button>
        </div>
      </div>
    </section>
  );
}

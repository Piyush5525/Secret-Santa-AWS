import { useRef } from 'react';
import { CalendarDays, Wallet, Users, Sparkles, Gift } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useScrollScene } from '../../../hooks/useScrollScene';
import { circleMembers, currency } from '../../../data/landing';
import styles from '../Landing.module.css';

const FIELDS = [
  { icon: Sparkles, label: 'Circle', value: 'The Winter Cabin Crew' },
  { icon: CalendarDays, label: 'Exchange', value: '24 December, 7 pm' },
  { icon: Wallet, label: 'Budget', value: `Up to ${currency}1,500` },
];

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
      tl.from(q('[data-avatar]'), { opacity: 0, scale: 0.4, duration: 0.06, stagger: 0.075, ease: 'back.out(2)' }, 0.1);
      const counter = { n: 0 };
      tl.to(counter, {
        n: circleMembers.length,
        duration: 0.6,
        ease: 'none',
        onUpdate: () => {
          if (count.current) count.current.textContent = String(Math.round(counter.n));
        },
      }, 0.1);
      tl.from(q('[data-anim="ready"]'), { opacity: 0, y: 12, duration: 0.08 }, 0.78);
    },
    buildReduced: () => {
      if (count.current) count.current.textContent = String(circleMembers.length);
    },
  });

  return (
    <section data-chapter="2" id="circle" ref={root} className={styles.pinned} aria-labelledby="circle-title">
            <div className={styles.sideShade} aria-hidden />

      <div className={styles.avatarRing} aria-hidden>
        {circleMembers.map((m, i) => {
          const a = (i / circleMembers.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <span
              key={m.initials}
              data-avatar
              className={styles.avatar}
              style={{ left: `${50 + Math.cos(a) * 40}%`, top: `${50 + Math.sin(a) * 34}%`, background: m.hue }}
            >
              {m.initials}
            </span>
          );
        })}
      </div>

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
                <span ref={count}>0</span> of {circleMembers.length}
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

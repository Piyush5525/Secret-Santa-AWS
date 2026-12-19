import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { useExperienceStore } from '../../stores/experienceStore';
import styles from './Footer.module.css';

const columns = [
  {
    title: 'Experience',
    links: [
      { label: 'Create a circle', to: '/signup' },
      { label: 'Join a circle', to: '/login' },
      { label: 'The Secret Tree', to: '/#secret-tree' },
      { label: "Santa's journey", to: '/#journey' },
    ],
  },
  {
    title: 'Your account',
    links: [
      { label: 'Log in', to: '/login' },
      { label: 'Sign up', to: '/signup' },
      { label: 'Dashboard', to: '/dashboard' },
      { label: 'Settings', to: '/settings' },
    ],
  },
];

export function Footer() {
  const reduced = useExperienceStore((s) => s.reducedMotion);
  const setReduced = useExperienceStore((s) => s.setReducedMotion);

  return (
    <footer className={styles.footer}>
      <div className={styles.garland} aria-hidden>
        {Array.from({ length: 28 }, (_, i) => (
          <span key={i} style={{ animationDelay: `${(i % 7) * 0.35}s` }} />
        ))}
      </div>
      <div className={`container ${styles.grid}`}>
        <div className={styles.brand}>
          <Logo />
          <p>A little mystery, a lot of Christmas magic. Made for families, friends and teams who love a good surprise.</p>
          <label className={styles.toggle}>
            <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} />
            <span className={styles.track} aria-hidden>
              <span />
            </span>
            Reduce motion
          </label>
        </div>
        {columns.map((c) => (
          <div key={c.title} className={styles.col}>
            <h4>{c.title}</h4>
            <ul>
              {c.links.map((l) => (
                <li key={l.label}>
                  <Link to={l.to}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className={styles.col}>
          <h4>Promise</h4>
          <p className={styles.promise}>
            <Sparkles size={16} /> Assignments stay secret. Not even the organiser can see who drew whom.
          </p>
        </div>
      </div>
      <div className={`container ${styles.bottom}`}>
        <span>© {new Date().getFullYear()} Secret Santa, Sorted</span>
        <span>
          Motion components adapted from{' '}
          <a href="https://skiper-ui.com" target="_blank" rel="noreferrer" className={styles.credit}>
            Skiper UI
          </a>
        </span>
      </div>
    </footer>
  );
}

import { motion } from 'framer-motion';

/** Full-screen loader shown while a route chunk downloads. */
export function PageLoader() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--c-forest)' }} role="status">
      <motion.div
        animate={{ rotate: [0, 8, -8, 0], scale: [1, 1.06, 1] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        style={{ display: 'grid', justifyItems: 'center', gap: '1rem' }}
      >
        <svg width="52" height="52" viewBox="0 0 34 34" aria-hidden>
          <rect x="5" y="12" width="24" height="18" rx="2.5" fill="#B52F35" />
          <rect x="3.5" y="8.5" width="27" height="6" rx="2" fill="#C93A40" />
          <rect x="15" y="8.5" width="4" height="21.5" fill="#CBA66B" />
          <path d="M17 8.5c-2.5-5-8-5.5-8-2.2 0 2.6 4.6 2.6 8 2.2Zm0 0c2.5-5 8-5.5 8-2.2 0 2.6-4.6 2.6-8 2.2Z" fill="none" stroke="#CBA66B" strokeWidth="1.8" />
        </svg>
      </motion.div>
      <span className="visually-hidden">Loading</span>
    </div>
  );
}

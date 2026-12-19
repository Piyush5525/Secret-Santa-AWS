import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { Menu, X, Gift } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { Button } from '../ui/Button';
import { TextRoll } from '../skiper/TextRoll';
import { ScrollProgress } from './ScrollProgress';
import { landingNav } from '../../data/navigation';
import { setScrollLocked } from '../../utils/smoothScroll';
import styles from './Navbar.module.css';

const ease = [0.22, 1, 0.36, 1] as const;

export function Navbar() {
  const { scrollY } = useScroll();
  const [solid, setSolid] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useMotionValueEvent(scrollY, 'change', (y) => {
    const prev = scrollY.getPrevious() ?? 0;
    setSolid(y > 40);
    setHidden(y > 600 && y > prev + 2 && !open);
    if (y < prev - 2) setHidden(false);
  });

  useEffect(() => setOpen(false), [location.pathname, location.hash]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    setScrollLocked(open);
    return () => {
      document.body.style.overflow = '';
      setScrollLocked(false);
    };
  }, [open]);

  return (
    <>
      <motion.header
        className={`${styles.nav} ${solid ? styles.solid : ''}`}
        initial={{ y: -90, opacity: 0 }}
        animate={{ y: hidden ? -100 : 0, opacity: 1 }}
        transition={{ duration: 0.6, ease }}
      >
        <div className={`container ${styles.inner}`}>
          <Logo />
          <nav aria-label="Primary" className={styles.links}>
            {landingNav.map((l) => (
              <Link key={l.id} to={`/#${l.id}`} className={styles.link}>
                <TextRoll center>{l.label}</TextRoll>
              </Link>
            ))}
          </nav>
          <div className={styles.actions}>
            <Link to="/login" className={styles.login}>
              <TextRoll>Log in</TextRoll>
            </Link>
            <Button to="/app/new" variant="gold" size="sm" icon={<Gift />}>
              Create Your Circle
            </Button>
            <button className={styles.menuBtn} onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
              <Menu />
            </button>
          </div>
        </div>
        {solid && <ScrollProgress />}
      </motion.header>

      <AnimatePresence>
        {open && (
          <motion.div
            className={styles.drawer}
            initial={{ clipPath: 'circle(0% at calc(100% - 44px) 38px)' }}
            animate={{ clipPath: 'circle(150% at calc(100% - 44px) 38px)' }}
            exit={{ clipPath: 'circle(0% at calc(100% - 44px) 38px)' }}
            transition={{ duration: 0.7, ease }}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
          >
            <div className={styles.drawerTop}>
              <Logo />
              <button className={styles.closeBtn} onClick={() => setOpen(false)} aria-label="Close menu">
                <X />
              </button>
            </div>
            <nav className={styles.drawerLinks}>
              {landingNav.map((l, i) => (
                <motion.div
                  key={l.id}
                  initial={{ opacity: 0, y: 40, rotate: 2 }}
                  animate={{ opacity: 1, y: 0, rotate: 0 }}
                  transition={{ delay: 0.15 + i * 0.06, duration: 0.7, ease }}
                >
                  <Link to={`/#${l.id}`} className={styles.drawerLink}>
                    <TextRoll>{l.label}</TextRoll>
                  </Link>
                </motion.div>
              ))}
            </nav>
            <motion.div
              className={styles.drawerActions}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.6, ease }}
            >
              <Button to="/app/new" variant="gold" size="lg">
                Create Your Circle
              </Button>
              <Button to="/login" variant="ghost" size="lg">
                Log in
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

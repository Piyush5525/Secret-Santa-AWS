import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { AnimatePresence, animate, motion, useInView, useIsPresent, useReducedMotion, type Variants } from 'framer-motion';
import { useOutlet } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import s from './motion.module.css';

export const ease = [0.22, 1, 0.36, 1] as const;

/* ------------------------------------------------------------ stagger -- */
/** Parent variants: children with `item` variants rise in one after another. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
};
export const item: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.985 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease } },
};

/* --------------------------------------------------------- route outlet -- */
/**
 * Keeps the old screen on stage while it animates out. Only freezes once the screen is leaving:
 * freezing earlier also freezes the router context inside it, so a nested outlet (an event's tabs)
 * would keep showing the first tab after the URL changes.
 */
function Frozen() {
  const outlet = useOutlet();
  const present = useIsPresent();
  // Live while on stage (so redirects inside one tab still show), frozen only while leaving.
  const last = useRef(outlet);
  if (present) last.current = outlet;
  return last.current;
}

/**
 * Animated <Outlet>. `direction` > 0 slides the new screen in from the right, < 0 from the left,
 * 0 cross-fades with a small lift.
 */
export function AnimatedOutlet({ routeKey, direction = 0 }: { routeKey: string; direction?: number }) {
  const reduced = useReducedMotion();
  const variants: Variants = {
    enter: (d: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: d * 48, y: d === 0 ? 14 : 0 }),
    center: { opacity: 1, x: 0, y: 0, transition: { duration: 0.42, ease } },
    exit: (d: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: d * -36, y: d === 0 ? -8 : 0, transition: { duration: 0.22, ease: 'easeIn' } }),
  };
  return (
    <AnimatePresence mode="wait" custom={direction} initial={false}>
      <motion.div key={routeKey} custom={direction} variants={variants} initial="enter" animate="center" exit="exit">
        <Frozen />
      </motion.div>
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------- toasts -- */
type Tone = 'ok' | 'error' | 'info';
interface Toast {
  id: number;
  text: string;
  tone: Tone;
}
const useToasts = create<{ list: Toast[]; push: (text: string, tone?: Tone) => void; drop: (id: number) => void }>((set) => ({
  list: [],
  push: (text, tone = 'ok') => {
    const id = Date.now() + Math.random();
    // A result replaces any "working on it" note, and at most two toasts show at once.
    set((st) => ({ list: [...st.list.filter((x) => tone === 'info' || x.tone !== 'info').slice(-1), { id, text, tone }] }));
    window.setTimeout(() => set((st) => ({ list: st.list.filter((t) => t.id !== id) })), 3200);
  },
  drop: (id) => set((st) => ({ list: st.list.filter((t) => t.id !== id) })),
}));

/** Show a small confirmation at the bottom of the screen. */
export const toast = (text: string, tone: Tone = 'ok') => useToasts.getState().push(text, tone);

export function Toaster() {
  const list = useToasts((st) => st.list);
  const drop = useToasts((st) => st.drop);
  const Icon = { ok: CheckCircle2, error: AlertTriangle, info: Info };
  return (
    <div className={s.toaster} role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {list.map((t) => {
          const I = Icon[t.tone];
          return (
            <motion.button
              key={t.id}
              layout
              className={`${s.toast} ${s[`toast_${t.tone}`]}`}
              initial={{ opacity: 0, y: -24, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 26 } }}
              exit={{ opacity: 0, y: -12, scale: 0.95, transition: { duration: 0.18 } }}
              onClick={() => drop(t.id)}
            >
              <I size={17} />
              <span>{t.text}</span>
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/* ----------------------------------------------------------- confetti -- */
const COLORS = ['#cba66b', '#e9cd94', '#b52f35', '#f4f0e7', '#2f6b4c', '#ffffff'];

/**
 * A burst of paper confetti and tiny stars. Change `fire` (e.g. a counter) to launch a burst.
 * `origin` is where it starts, as a fraction of the viewport.
 */
export function Confetti({ fire, origin = [0.5, 0.45], count = 60 }: { fire: number; origin?: [number, number]; count?: number }) {
  const reduced = useReducedMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = Math.random() * Math.PI * 2;
        const v = 140 + Math.random() * 260;
        return {
          i,
          dx: Math.cos(a) * v,
          dy: Math.sin(a) * v - 160,
          rot: (Math.random() - 0.5) * 720,
          w: 5 + Math.random() * 7,
          h: Math.random() > 0.5 ? 4 + Math.random() * 5 : 10 + Math.random() * 8,
          round: Math.random() > 0.7,
          color: COLORS[i % COLORS.length],
          delay: Math.random() * 0.08,
          dur: 1.1 + Math.random() * 0.8,
        };
      }),
    [fire, count], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!fire || reduced) return null;
  // Portalled to <body> so transformed parents can't trap the fixed position.
  return createPortal(
    <div className={s.confetti} aria-hidden key={fire} style={{ left: `${origin[0] * 100}%`, top: `${origin[1] * 100}%` }}>
      {pieces.map((p) => (
        <motion.span
          key={p.i}
          style={{ width: p.w, height: p.h, background: p.color, borderRadius: p.round ? '50%' : 2 }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.6 }}
          animate={{ x: p.dx, y: [0, p.dy, p.dy + 420], rotate: p.rot, opacity: [1, 1, 0], scale: 1 }}
          transition={{ duration: p.dur, delay: p.delay, ease: [0.15, 0.6, 0.4, 1], times: [0, 0.35, 1] }}
        />
      ))}
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------ count up -- */
/** Animates a number from its previous value whenever it changes (and when it first scrolls into view). */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || !ref.current) return;
    const el = ref.current;
    const controls = animate(prev.current, value, {
      duration: 0.9,
      ease,
      onUpdate: (v) => (el.textContent = String(Math.round(v))),
    });
    prev.current = value;
    return () => controls.stop();
  }, [value, inView]);
  return (
    <span ref={ref} className={className}>
      0
    </span>
  );
}

/* -------------------------------------------------------------- pop in -- */
/** Wraps content that should spring in when it appears (badges, ticks, results). */
export function Pop({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <motion.span style={{ display: 'inline-flex' }} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18, delay }}>
      {children}
    </motion.span>
  );
}

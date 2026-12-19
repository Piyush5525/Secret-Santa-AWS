import { motion, type Variants } from 'framer-motion';
import type { ReactNode } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Word-by-word blur reveal (place inside a heading) for headings in non-pinned sections (Framer Motion).
 * Pinned chapters animate with GSAP instead, so no element gets both.
 */
export function BlurWords({ text, delay = 0 }: { text: string; delay?: number }) {
  const reduced = useReducedMotion();
  const words = text.split(' ');
  const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: delay } } };
  const word: Variants = {
    hidden: { opacity: 0, y: '0.45em', filter: 'blur(10px)' },
    show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.9, ease } },
  };
  if (reduced) return <span>{text}</span>;
  return (
    <motion.span variants={container} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.6 }} aria-label={text}>
      {words.map((w, i) => (
        <motion.span key={i} variants={word} style={{ display: 'inline-block', whiteSpace: 'pre' }} aria-hidden>
          {w + (i < words.length - 1 ? ' ' : '')}
        </motion.span>
      ))}
    </motion.span>
  );
}

/** Fade-and-rise for any block, triggered once when it enters the viewport. */
export function Rise({ children, delay = 0, y = 28, className }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={{ duration: 0.9, ease, delay }}
    >
      {children}
    </motion.div>
  );
}

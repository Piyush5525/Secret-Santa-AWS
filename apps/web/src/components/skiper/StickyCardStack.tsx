/**
 * Sticky card stack — adapted from Skiper UI "Card stack scroll" (skiper16).
 * https://skiper-ui.com/v1/skiper16 · Free tier, attribution required.
 * Author: @gurvinder-singh02 (gxuri.me).
 *
 * Each card sticks near the top and shrinks a little as later cards slide over
 * it, leaving a neat stack of edges.
 */
import { motion, useTransform, type MotionValue } from 'framer-motion';
import type { ReactNode } from 'react';

interface StickyCardProps {
  i: number;
  total: number;
  progress: MotionValue<number>;
  children: ReactNode;
  /** Distance from the top of the viewport where cards stick. */
  topOffset?: number;
  /** Extra vertical step between stacked card edges. */
  step?: number;
}

export function StickyCard({ i, total, progress, children, topOffset = 140, step = 22 }: StickyCardProps) {
  const targetScale = Math.max(0.5, 1 - (total - i - 1) * 0.05);
  const range: [number, number] = [i / total, 1];
  const scale = useTransform(progress, range, [1, targetScale]);
  const dim = useTransform(progress, range, [0, (total - i - 1) * 0.12]);

  return (
    <div style={{ position: 'sticky', top: 0, height: '86vh', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
      <motion.div
        style={{
          scale,
          position: 'relative',
          top: topOffset + i * step,
          transformOrigin: 'top center',
          width: '100%',
        }}
      >
        {children}
        <motion.div
          aria-hidden
          style={{ position: 'absolute', inset: 0, borderRadius: 'inherit', background: '#07130E', opacity: dim, pointerEvents: 'none' }}
        />
      </motion.div>
    </div>
  );
}

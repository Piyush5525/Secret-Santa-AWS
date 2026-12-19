/**
 * TextRoll — adapted from Skiper UI "Text roll navigation" (skiper58).
 * https://skiper-ui.com/v1/skiper58 · Free tier, attribution required.
 * Author: @gurvinder-singh02 (gxuri.me). Tailwind classes replaced with inline
 * styles; letters roll up one by one on hover.
 */
import { motion } from 'framer-motion';
import type { CSSProperties } from 'react';

const STAGGER = 0.035;

interface TextRollProps {
  children: string;
  className?: string;
  style?: CSSProperties;
  /** Animate outward from the middle letter instead of left to right. */
  center?: boolean;
}

export function TextRoll({ children, className, style, center = false }: TextRollProps) {
  const letters = children.split('');
  const delayOf = (i: number) => (center ? STAGGER * Math.abs(i - (letters.length - 1) / 2) : STAGGER * i);
  const letter = (l: string) => (l === ' ' ? '\u00A0' : l);

  return (
    <motion.span
      initial="initial"
      whileHover="hovered"
      className={className}
      style={{ position: 'relative', display: 'block', overflow: 'hidden', lineHeight: 1.05, ...style }}
      aria-label={children}
    >
      <span aria-hidden style={{ display: 'block' }}>
        {letters.map((l, i) => (
          <motion.span
            key={i}
            style={{ display: 'inline-block' }}
            variants={{ initial: { y: 0 }, hovered: { y: '-100%' } }}
            transition={{ ease: 'easeInOut', delay: delayOf(i) }}
          >
            {letter(l)}
          </motion.span>
        ))}
      </span>
      <span aria-hidden style={{ position: 'absolute', inset: 0 }}>
        {letters.map((l, i) => (
          <motion.span
            key={i}
            style={{ display: 'inline-block' }}
            variants={{ initial: { y: '100%' }, hovered: { y: 0 } }}
            transition={{ ease: 'easeInOut', delay: delayOf(i) }}
          >
            {letter(l)}
          </motion.span>
        ))}
      </span>
    </motion.span>
  );
}

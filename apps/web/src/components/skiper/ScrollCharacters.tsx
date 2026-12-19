/**
 * Scroll characters — adapted from Skiper UI "Text Scroll animation"
 * (skiper31). https://skiper-ui.com/v1/skiper31 · Free tier, attribution
 * required. Author: @gurvinder-singh02 (gxuri.me).
 *
 * Letters (V1) and icons (V3) start scattered and tilted, then converge to a
 * neat line during the first half of the container's scroll.
 */
import { motion, useTransform, type MotionValue } from 'framer-motion';
import type { ReactNode } from 'react';

interface CharacterProps {
  index: number;
  centerIndex: number;
  progress: MotionValue<number>;
}

export function CharacterV1({ char, index, centerIndex, progress }: CharacterProps & { char: string }) {
  const d = index - centerIndex;
  const x = useTransform(progress, [0, 0.5], [d * 50, 0]);
  const rotateX = useTransform(progress, [0, 0.5], [d * 50, 0]);
  return (
    <motion.span style={{ display: 'inline-block', x, rotateX, width: char === ' ' ? '0.35em' : undefined }}>
      {char === ' ' ? '\u00A0' : char}
    </motion.span>
  );
}

export function CharacterV3({ children, index, centerIndex, progress }: CharacterProps & { children: ReactNode }) {
  const d = index - centerIndex;
  const x = useTransform(progress, [0, 0.5], [d * 90, 0]);
  const rotate = useTransform(progress, [0, 0.5], [d * 50, 0]);
  const y = useTransform(progress, [0, 0.5], [-Math.abs(d) * 20, 0]);
  const scale = useTransform(progress, [0, 0.5], [0.75, 1]);
  return <motion.span style={{ display: 'inline-flex', x, rotate, y, scale, transformOrigin: 'center' }}>{children}</motion.span>;
}

/** Skiper's curly bracket ornament. */
export function Bracket({ flip = false, height = 48 }: { flip?: boolean; height?: number }) {
  return (
    <svg viewBox="0 0 27 78" height={height} fill="none" aria-hidden style={{ transform: flip ? 'scaleX(-1)' : undefined }}>
      <path
        fill="currentColor"
        d="M26.52 77.21h-5.75c-6.83 0-12.38-5.56-12.38-12.38V48.38C8.39 43.76 4.63 40 .01 40v-4c4.62 0 8.38-3.76 8.38-8.38V12.4C8.38 5.56 13.94 0 20.77 0h5.75v4h-5.75c-4.62 0-8.38 3.76-8.38 8.38V27.6c0 4.34-2.25 8.17-5.64 10.38 3.39 2.21 5.64 6.04 5.64 10.38v16.45c0 4.62 3.76 8.38 8.38 8.38h5.75v4.02Z"
      />
    </svg>
  );
}

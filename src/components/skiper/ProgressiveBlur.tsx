/**
 * ProgressiveBlur — adapted from Skiper UI "Progressive Blur" (skiper41),
 * itself inspired by devouringdetails.com. https://skiper-ui.com/v1/skiper41
 * Free tier, attribution required. CSS-only: a masked backdrop blur that
 * softens content as it slides under the navbar or off the bottom edge.
 */
import type { CSSProperties } from 'react';

interface ProgressiveBlurProps {
  position?: 'top' | 'bottom';
  backgroundColor?: string;
  height?: string;
  /** Keep 4–8px: larger values cost frames on phones. */
  blurAmount?: string;
  fixed?: boolean;
  style?: CSSProperties;
}

export function ProgressiveBlur({
  position = 'top',
  backgroundColor = 'rgba(16, 39, 31, 0.85)',
  height = '150px',
  blurAmount = '6px',
  fixed = false,
  style,
}: ProgressiveBlurProps) {
  const top = position === 'top';
  return (
    <div
      aria-hidden
      style={{
        position: fixed ? 'fixed' : 'absolute',
        left: 0,
        right: 0,
        [top ? 'top' : 'bottom']: 0,
        height,
        pointerEvents: 'none',
        userSelect: 'none',
        zIndex: 2,
        background: `linear-gradient(${top ? 'to top' : 'to bottom'}, transparent, ${backgroundColor})`,
        maskImage: `linear-gradient(${top ? 'to bottom' : 'to top'}, black 50%, transparent)`,
        WebkitMaskImage: `linear-gradient(${top ? 'to bottom' : 'to top'}, black 50%, transparent)`,
        backdropFilter: `blur(${blurAmount})`,
        WebkitBackdropFilter: `blur(${blurAmount})`,
        ...style,
      }}
    />
  );
}

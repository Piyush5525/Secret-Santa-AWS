/**
 * Centralized design tokens. CSS custom properties in tokens.css mirror these
 * values; 3D materials import from here so the WebGL world and the DOM share
 * one palette.
 */
export const colors = {
  forest: '#10271F',
  green: '#1D3A2E',
  greenSoft: '#2A4C3C',
  red: '#B52F35',
  redDeep: '#7E1D23',
  gold: '#CBA66B',
  goldBright: '#E9CD94',
  cream: '#F4F0E7',
  white: '#FFFFFF',
  ink: '#18231D',
  warmLight: '#FFC977',
  snow: '#F7F4EE',
  night: '#07130E',
} as const;

export type ColorToken = keyof typeof colors;

export const easing = {
  cinematic: [0.22, 1, 0.36, 1] as const,
  soft: [0.4, 0, 0.2, 1] as const,
};

export const durations = {
  fast: 0.2,
  base: 0.45,
  slow: 0.9,
};

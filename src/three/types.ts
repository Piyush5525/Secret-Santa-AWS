/**
 * A mutable progress value written by GSAP ScrollTrigger (or a timeline) and
 * read inside useFrame. Using a ref instead of React state keeps scroll-linked
 * animation off the React render path entirely.
 */
export type ProgressRef = { current: number };

export type OrnamentKind = 'bauble' | 'star' | 'tag' | 'candy' | 'envelope';

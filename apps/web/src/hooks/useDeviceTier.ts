import { useMemo } from 'react';

export type DeviceTier = 'low' | 'mid' | 'high';

/**
 * Rough capability estimate used to scale particle counts, DPR and
 * post-processing. Intentionally conservative so 8GB laptops and
 * mid-range phones stay smooth.
 */
export function useDeviceTier(): DeviceTier {
  return useMemo(() => {
    if (typeof window === 'undefined') return 'mid';
    const nav = navigator as Navigator & { deviceMemory?: number };
    const mobile = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
    const cores = nav.hardwareConcurrency ?? 4;
    const memory = nav.deviceMemory ?? 8;
    if (mobile) return cores <= 4 || memory <= 4 ? 'low' : 'mid';
    if (cores <= 4 || memory <= 4) return 'mid';
    return 'high';
  }, []);
}

export const tierValue = <T,>(tier: DeviceTier, values: Record<DeviceTier, T>) => values[tier];

import { useSyncExternalStore } from 'react';
import { useExperienceStore } from '../stores/experienceStore';

const query = '(prefers-reduced-motion: reduce)';

const subscribe = (cb: () => void) => {
  const mql = window.matchMedia(query);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};

const getSnapshot = () => window.matchMedia(query).matches;

/** True when the OS asks for reduced motion or the user toggled it in-app. */
export function useReducedMotion() {
  const system = useSyncExternalStore(subscribe, getSnapshot, () => false);
  const override = useExperienceStore((s) => s.reducedMotion);
  return system || override;
}

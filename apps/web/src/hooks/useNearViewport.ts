import { useEffect, useRef, useState } from 'react';

/**
 * Reports whether an element is within (or near) the viewport. Used to mount
 * WebGL canvases only while their section is on screen, so at most two or
 * three GL contexts exist at any moment.
 */
export function useNearViewport<T extends Element>(rootMargin = '40% 0px') {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);

  return [ref, near] as const;
}

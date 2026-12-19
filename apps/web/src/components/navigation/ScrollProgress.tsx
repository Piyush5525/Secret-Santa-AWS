import { motion, useScroll, useSpring } from 'framer-motion';

/** A thin gold thread across the top of the page that fills as you read. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });
  return (
    <motion.div
      aria-hidden
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: -1,
        height: 2,
        scaleX,
        transformOrigin: 'left',
        background: 'linear-gradient(90deg, #8E6A35, #E9CD94 60%, #fff3d6)',
        boxShadow: '0 0 12px rgba(233, 205, 148, 0.7)',
      }}
    />
  );
}

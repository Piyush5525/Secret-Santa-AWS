import { forwardRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, type HTMLMotionProps } from 'framer-motion';
import styles from './Button.module.css';

type Variant = 'primary' | 'gold' | 'ghost' | 'link';
type Size = 'md' | 'lg' | 'sm';

interface BaseProps {
  /** Shows a spinner and blocks clicks while an action runs. */
  loading?: boolean;
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  iconRight?: ReactNode;
  children: ReactNode;
  className?: string;
}

type ButtonProps = BaseProps & Omit<HTMLMotionProps<'button'>, 'children'> & { to?: undefined };
type LinkButtonProps = BaseProps & { to: string; onClick?: () => void; 'aria-label'?: string };

const MotionLink = motion.create(Link);

const tap = { scale: 0.96 };
const hover = { y: -2, transition: { type: 'spring' as const, stiffness: 400, damping: 18 } };

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

/** Soft ripple from where the button was pressed. */
function useRipples() {
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const add = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2.2;
    const id = performance.now();
    setRipples((list) => [...list.slice(-2), { id, x: e.clientX - r.left - size / 2, y: e.clientY - r.top - size / 2, size }]);
    window.setTimeout(() => setRipples((list) => list.filter((x) => x.id !== id)), 650);
  };
  const layer = ripples.map((r) => (
    <motion.span
      key={r.id}
      className={styles.ripple}
      style={{ left: r.x, top: r.y, width: r.size, height: r.size }}
      initial={{ scale: 0, opacity: 0.35 }}
      animate={{ scale: 1, opacity: 0 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      aria-hidden
    />
  ));
  return { add, layer };
}

function cls(variant: Variant, size: Size, extra?: string) {
  return [styles.button, styles[variant], styles[size], extra].filter(Boolean).join(' ');
}

/** Primary action button. Renders a router Link when `to` is supplied. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps | LinkButtonProps>(function Button(props, ref) {
  const { variant = 'primary', size = 'md', icon, iconRight, children, className, loading = false } = props;
  const ripple = useRipples();
  const inner = (
    <>
      <span className={styles.shine} aria-hidden />
      {ripple.layer}
      <span className={`${styles.content} ${loading ? styles.hidden : ''}`}>
        {icon && <span className={styles.icon}>{icon}</span>}
        <span>{children}</span>
        {iconRight && <span className={styles.icon}>{iconRight}</span>}
      </span>
      {loading && <span className={styles.spinner} aria-hidden />}
    </>
  );

  if ('to' in props && props.to) {
    return (
      <MotionLink
        to={props.to}
        onClick={props.onClick}
        aria-label={props['aria-label']}
        onPointerDown={ripple.add}
        className={cls(variant, size, className)}
        whileHover={hover}
        whileTap={tap}
      >
        {inner}
      </MotionLink>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { variant: _v, size: _s, icon: _i, iconRight: _ir, children: _c, className: _cn, to: _to, loading: _l, onPointerDown, disabled, ...rest } = props as ButtonProps;
  const off = disabled || loading;
  return (
    <motion.button
      ref={ref}
      className={cls(variant, size, className)}
      whileHover={off ? undefined : hover}
      whileTap={off ? undefined : tap}
      disabled={off}
      aria-busy={loading || undefined}
      onPointerDown={(e) => {
        if (!off) ripple.add(e);
        onPointerDown?.(e);
      }}
      {...rest}
    >
      {inner}
    </motion.button>
  );
});

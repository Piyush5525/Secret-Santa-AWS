import { forwardRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, type HTMLMotionProps } from 'framer-motion';
import styles from './Button.module.css';

type Variant = 'primary' | 'gold' | 'ghost' | 'link';
type Size = 'md' | 'lg' | 'sm';

interface BaseProps {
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

const tap = { scale: 0.97 };
const hover = { y: -2 };

function cls(variant: Variant, size: Size, extra?: string) {
  return [styles.button, styles[variant], styles[size], extra].filter(Boolean).join(' ');
}

/** Primary action button. Renders a router Link when `to` is supplied. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps | LinkButtonProps>(function Button(props, ref) {
  const { variant = 'primary', size = 'md', icon, iconRight, children, className } = props;
  const inner = (
    <>
      <span className={styles.shine} aria-hidden />
      {icon && <span className={styles.icon}>{icon}</span>}
      <span>{children}</span>
      {iconRight && <span className={styles.icon}>{iconRight}</span>}
    </>
  );

  if ('to' in props && props.to) {
    return (
      <MotionLink
        to={props.to}
        onClick={props.onClick}
        aria-label={props['aria-label']}
        className={cls(variant, size, className)}
        whileHover={hover}
        whileTap={tap}
      >
        {inner}
      </MotionLink>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { variant: _v, size: _s, icon: _i, iconRight: _ir, children: _c, className: _cn, to: _to, ...rest } = props as ButtonProps;
  return (
    <motion.button ref={ref} className={cls(variant, size, className)} whileHover={hover} whileTap={tap} {...rest}>
      {inner}
    </motion.button>
  );
});

import type React from 'react';
import { useEffect, useId, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Inbox, RefreshCw, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { CountUp, item, stagger } from './motion';
import { ApiError } from '../../services/api';
import { daysUntil, formatDay } from '../../utils/dates';
import s from './ui.module.css';

const ease = [0.22, 1, 0.36, 1] as const;

/* ---------------------------------------------------------------- layout -- */
export function Page({ title, eyebrow, lead, actions, children, wide = false, columns = false }: { title?: ReactNode; eyebrow?: string; lead?: ReactNode; actions?: ReactNode; children: ReactNode; wide?: boolean; /** Two columns of cards on large screens. */ columns?: boolean }) {
  return (
    <motion.div className={`${s.page} ${wide ? s.wide : ''} ${columns ? s.columns : ''}`} variants={stagger} initial="hidden" animate="show">
      {(title || eyebrow) && (
        <motion.header className={s.pageHead} variants={item}>
          {eyebrow && <span className={s.eyebrow}>{eyebrow}</span>}
          {title && <h1 className={s.title}>{title}</h1>}
          {lead && <p className={s.lead}>{lead}</p>}
          {actions && <div className={s.actions}>{actions}</div>}
        </motion.header>
      )}
      {children}
    </motion.div>
  );
}

/** Moves the soft light under the pointer (CSS variables, so no re-render). */
function spotlight(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
}

export function Card({ children, tone = 'dark', className, as = 'section' }: { children: ReactNode; tone?: 'dark' | 'cream' | 'gold'; className?: string; as?: 'section' | 'div' | 'article' }) {
  const M = motion[as];
  return (
    <M className={`${s.card} ${s[`card_${tone}`]} ${className ?? ''}`} variants={item} onPointerMove={spotlight}>
      {tone === 'gold' && <span className={s.cardGlow} aria-hidden />}
      <span className={s.cardSpot} aria-hidden />
      {children}
    </M>
  );
}

export function CardTitle({ icon, children, aside }: { icon?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className={s.cardTitle}>
      {icon && <span className={s.cardIcon}>{icon}</span>}
      <h2>{children}</h2>
      {aside && <span className={s.cardAside}>{aside}</span>}
    </div>
  );
}

export function Badge({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'muted' | 'ok' | 'warn' }) {
  return <span className={`${s.badge} ${s[`badge_${tone}`]}`}>{children}</span>;
}

/* ---------------------------------------------------------------- states -- */
export function Loading({ label = 'Loading…', rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div className={s.loading} role="status" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={s.skeleton} style={{ width: `${92 - i * 14}%` }} />
      ))}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      <motion.span className={s.emptyIcon} animate={{ y: [0, -5, 0] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}>
        {icon ?? <Inbox size={22} />}
      </motion.span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <motion.div className={s.error} role="alert" initial={{ x: 0 }} animate={{ x: [0, -8, 8, -5, 5, 0] }} transition={{ duration: 0.45 }}>
      <AlertTriangle size={18} />
      <p>{message}</p>
      {onRetry && (
        <button className={s.linkBtn} onClick={onRetry}>
          <RefreshCw size={14} /> Try again
        </button>
      )}
    </motion.div>
  );
}

/** Inline error under a form or action. */
export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof ApiError ? error.message : error instanceof Error ? error.message : String(error);
  return (
    <motion.p key={msg} className={s.inlineError} role="alert" initial={{ opacity: 0, x: 0 }} animate={{ opacity: 1, x: [0, -7, 7, -4, 4, 0] }} transition={{ duration: 0.45 }}>
      <AlertTriangle size={14} /> {msg}
    </motion.p>
  );
}

/* ---------------------------------------------------------------- fields -- */
interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: (id: string) => ReactNode;
}
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  return (
    <div className={`${s.field} ${error ? s.fieldError : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {error ? <span className={s.fieldMsg}>{error}</span> : hint ? <span className={s.fieldHint}>{hint}</span> : null}
    </div>
  );
}
export const TextInput = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${s.input} ${p.className ?? ''}`} />;
export const TextArea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`${s.input} ${s.textarea} ${p.className ?? ''}`} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${s.input} ${s.select} ${p.className ?? ''}`} />;

/**
 * Tap-to-pick chips. `max` limits how many; `disabled` greys out options that clash.
 * With `swap`, a full picker stays tappable: a new pick replaces the oldest one.
 */
export function ChipPicker({ options, value, onChange, max, disabled = [], label, format = (o) => o, readOnly = false, swap = false }: { options: readonly string[]; value: string[]; onChange: (v: string[]) => void; max?: number; disabled?: string[]; label: string; format?: (o: string) => string; readOnly?: boolean; swap?: boolean }) {
  const full = max !== undefined && value.length >= max;
  const pick = (o: string) => {
    if (value.includes(o)) return onChange(value.filter((x) => x !== o));
    const kept = full && swap && max !== undefined ? value.slice(value.length - max + 1) : value;
    onChange([...kept, o]);
  };
  return (
    <div className={s.chips} role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o);
        const off = readOnly || (!on && (disabled.includes(o) || (full && !swap)));
        return (
          <motion.button
            type="button"
            key={o}
            layout
            className={`${s.chip} ${on ? s.chipOn : ''} ${readOnly ? s.chipRO : ''}`}
            aria-pressed={on}
            disabled={off}
            whileTap={{ scale: 0.92 }}
            animate={{ scale: on ? [1, 1.1, 1] : 1 }}
            transition={{ duration: 0.3 }}
            onClick={() => pick(o)}
          >
            <AnimatePresence initial={false}>
              {on && (
                <motion.span initial={{ width: 0, opacity: 0 }} animate={{ width: 'auto', opacity: 1 }} exit={{ width: 0, opacity: 0 }} style={{ display: 'inline-flex', overflow: 'hidden' }}>
                  <Check size={13} />
                </motion.span>
              )}
            </AnimatePresence>
            {format(o)}
          </motion.button>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------- order steps -- */
const STEPS = ['PLACED', 'PACKED', 'SHIPPED', 'DELIVERED'] as const;
const STEP_LABEL: Record<string, string> = { PLACED: 'Placed', PACKED: 'Packed', SHIPPED: 'Shipped', DELIVERED: 'Delivered' };

export function OrderSteps({ status }: { status: string }) {
  const at = STEPS.indexOf(status as (typeof STEPS)[number]);
  return (
    <ol className={s.steps} aria-label={`Order status: ${STEP_LABEL[status] ?? status}`}>
      {STEPS.map((st, i) => (
        <li key={st} className={`${s.step} ${i <= at ? s.stepDone : ''} ${i === at ? s.stepNow : ''}`}>
          <motion.span className={s.stepDot} animate={i === at ? { scale: [1, 1.18, 1] } : { scale: 1 }} transition={i === at ? { duration: 1.6, repeat: Infinity } : undefined}>
            {i <= at ? <Check size={12} /> : null}
          </motion.span>
          <span>{STEP_LABEL[st]}</span>
          {i < STEPS.length - 1 && (
            <span className={s.stepBar}>
              <motion.span initial={false} animate={{ scaleX: i < at ? 1 : 0 }} transition={{ duration: 0.6, ease }} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/* -------------------------------------------------------------- countdown -- */
export function DayCountdown({ day, label }: { day: string; label: string }) {
  const n = daysUntil(day);
  return (
    <div className={s.countdown}>
      <CountUp className={s.countNum} value={Math.max(0, n)} />
      <span className={s.countText}>
        <strong>{n <= 0 ? (n === 0 ? 'Today' : 'Passed') : n === 1 ? 'day left' : 'days left'}</strong>
        <span>
          {label} · {formatDay(day)}
        </span>
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ modal -- */
export function Modal({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: string; children: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div data-lenis-prevent className={s.backdrop} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={s.dialog}
            initial={{ y: 40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.4, ease }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className={s.dialogClose} onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
            <h2>{title}</h2>
            <div className={s.dialogBody}>{children}</div>
            {actions && <div className={s.dialogActions}>{actions}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export { Button };

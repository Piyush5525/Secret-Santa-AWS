import { lazy, Suspense, useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowRight, Mail, RotateCw, ShieldCheck } from 'lucide-react';
import { api, call, ApiError } from '../../services/api';
import { useSession, useSignedIn } from '../../stores/session';
import { Button } from '../../components/app/ui';
import { Confetti, ease } from '../../components/app/motion';
import s from './Login.module.css';

const Gift3D = lazy(() => import('./Gift3D'));
/** Only use the 3D gift where WebGL works; everywhere else the drawn gift stays. */
const webgl = (() => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
})();

const COOLDOWN = 30;
const LEN = 6;
type Mood = 'idle' | 'sending' | 'sent' | 'error' | 'success';

/* ----------------------------------------------------------- emblem -- */
/**
 * The gift at the top of the card reacts to what's happening: it floats while you type, sends a
 * letter off when the code is emailed, shakes on a wrong code and bursts open when you're in.
 */
function Emblem({ mood, tick }: { mood: Mood; tick: number }) {
  const box = useAnimationControls();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    if (mood === 'error') box.start({ x: [0, -14, 14, -10, 10, -5, 5, 0], rotate: [0, -4, 4, -3, 3, 0], transition: { duration: 0.55 } });
    else if (mood === 'success') box.start({ y: [0, 6, -10, 0], scale: [1, 0.94, 1.08, 1], transition: { duration: 0.7, ease } });
    else box.start({ y: [0, -7, 0], x: 0, rotate: 0, transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' } });
  }, [mood, tick, box, reduced]);

  const open = mood === 'success';
  return (
    <div className={s.emblem} aria-hidden>
      {/* light rays behind the gift on success */}
      <AnimatePresence>
        {open && <motion.div className={s.rays} initial={{ opacity: 0, scale: 0.4, rotate: 0 }} animate={{ opacity: 1, scale: 1, rotate: 90 }} exit={{ opacity: 0 }} transition={{ duration: 1.4, ease }} />}
      </AnimatePresence>
      <motion.div className={`${s.halo} ${mood === 'error' ? s.haloError : ''}`} animate={{ scale: mood === 'error' ? [1, 1.25, 1] : [1, 1.06, 1], opacity: mood === 'error' ? [0.9, 0.4] : 0.7 }} transition={{ duration: mood === 'error' ? 0.6 : 3, repeat: mood === 'error' ? 0 : Infinity }} />

      {webgl && !reduced ? (
        <motion.div animate={box} className={s.gift3d}>
          <Suspense fallback={null}>
            <Gift3D mood={mood} />
          </Suspense>
        </motion.div>
      ) : (
      <motion.svg animate={box} viewBox="0 0 120 120" width="112" height="112" className={s.gift}>
          <defs>
            <linearGradient id="lg-box" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#d6474d" />
              <stop offset="1" stopColor="#8a1f25" />
            </linearGradient>
            <linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f3dcaa" />
              <stop offset="0.5" stopColor="#cba66b" />
              <stop offset="1" stopColor="#9c7840" />
            </linearGradient>
          </defs>
          {/* body */}
          <rect x="22" y="56" width="76" height="52" rx="5" fill="url(#lg-box)" />
          <rect x="54" y="56" width="12" height="52" fill="url(#lg-gold)" />
          <rect x="22" y="56" width="76" height="6" fill="rgba(0,0,0,0.18)" />
          {/* glow escaping when the lid lifts */}
          <motion.ellipse cx="60" cy="56" rx="34" ry="6" fill="#ffe2a0" initial={false} animate={{ opacity: open ? 1 : 0 }} transition={{ duration: 0.3 }} />
          {/* lid + bow */}
          <motion.g initial={false} animate={open ? { y: -34, rotate: -16, x: -6 } : { y: 0, rotate: 0, x: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 12 }} style={{ originX: '60px', originY: '50px' }}>
            <rect x="17" y="42" width="86" height="16" rx="4" fill="url(#lg-box)" />
            <rect x="53" y="42" width="14" height="16" fill="url(#lg-gold)" />
            <path d="M60 42c-6-14-26-16-24-5 2 9 16 7 24 5Zm0 0c6-14 26-16 24-5-2 9-16 7-24 5Z" fill="none" stroke="url(#lg-gold)" strokeWidth="5" strokeLinejoin="round" />
            <circle cx="60" cy="41" r="4.5" fill="#e9cd94" />
          </motion.g>
        </motion.svg>
      )}

      {/* the letter that flies off when the code is sent */}
      <AnimatePresence>
        {mood === 'sending' && (
          <motion.span
            key={`mail-${tick}`}
            className={s.letter}
            initial={{ x: 0, y: 10, scale: 0.4, opacity: 0, rotate: 0 }}
            animate={{ x: [0, 40, 130], y: [10, -40, -90], scale: [0.4, 1, 0.7], opacity: [0, 1, 0], rotate: [0, -8, -20] }}
            transition={{ duration: 1.1, ease: 'easeOut', repeat: Infinity, repeatDelay: 0.2 }}
          >
            <Mail size={22} />
          </motion.span>
        )}
      </AnimatePresence>

      {/* tick drawn in a circle on success */}
      <AnimatePresence>
        {open && (
          <motion.svg className={s.tick} viewBox="0 0 52 52" width="52" height="52" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 16, delay: 0.25 }}>
            <circle cx="26" cy="26" r="24" fill="#1f5a3c" stroke="#9fe0b5" strokeWidth="2" />
            <motion.path d="M15 27l7 7 15-16" fill="none" stroke="#f4f0e7" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.45 }} />
          </motion.svg>
        )}
      </AnimatePresence>
    </div>
  );
}

/* --------------------------------------------------------- otp boxes -- */
function OtpBoxes({ value, onChange, state, disabled }: { value: string; onChange: (v: string) => void; state: 'idle' | 'error' | 'success'; disabled: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (i: number) => refs.current[Math.max(0, Math.min(LEN - 1, i))]?.focus();

  useEffect(() => {
    focus(Math.min(value.length, LEN - 1));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (state === 'error') focus(0);
  }, [state]);

  const set = (i: number, digit: string) => {
    const chars = value.padEnd(LEN, ' ').split('');
    chars[i] = digit || ' ';
    onChange(chars.join('').replace(/\s+$/, '').replace(/\s/g, ''));
  };

  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (value[i]) set(i, '');
      else if (i > 0) {
        set(i - 1, '');
        focus(i - 1);
      }
    } else if (e.key === 'ArrowLeft') focus(i - 1);
    else if (e.key === 'ArrowRight') focus(i + 1);
  };

  const onPaste = (e: ClipboardEvent) => {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, LEN);
    if (!digits) return;
    e.preventDefault();
    onChange(digits);
    focus(digits.length);
  };

  return (
    <motion.div
      className={s.otp}
      role="group"
      aria-label="6-digit code"
      animate={state === 'error' ? { x: [0, -12, 12, -8, 8, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.5 }}
      onPaste={onPaste}
    >
      {Array.from({ length: LEN }, (_, i) => {
        const filled = !!value[i];
        return (
          <motion.input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className={`${s.digit} ${filled ? s.filled : ''} ${state === 'error' ? s.bad : ''} ${state === 'success' ? s.good : ''}`}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={`Digit ${i + 1}`}
            maxLength={i === 0 ? LEN : 1}
            value={value[i] ?? ''}
            disabled={disabled}
            onKeyDown={(e) => onKey(i, e)}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '');
              if (digits.length > 1) {
                // autofill or fast typing: spread across the boxes
                onChange((value.slice(0, i) + digits).slice(0, LEN));
                focus(i + digits.length);
                return;
              }
              set(i, digits);
              if (digits) focus(i + 1);
            }}
            animate={
              state === 'success'
                ? { y: [0, -10, 0], transition: { delay: i * 0.06, duration: 0.45 } }
                : filled
                  ? { scale: [1, 1.12, 1], transition: { duration: 0.22 } }
                  : { scale: 1, y: 0 }
            }
          />
        );
      })}
    </motion.div>
  );
}

/**
 * Where to go after signing in. Only a page on this site (starts with one "/"), never the login page
 * itself (that would loop) and never another website (an open-redirect risk).
 */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/app';
  if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login/')) return '/app';
  return raw;
}

/* -------------------------------------------------------------- page -- */
/** Screen 1: sign in with an email and a 6-digit code. No passwords. */
export default function LoginPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const signedIn = useSignedIn();
  const signIn = useSession((st) => st.signIn);
  const savedEmail = useSession((st) => st.email);
  const navigate = useNavigate();

  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(savedEmail ?? '');
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [mood, setMood] = useState<Mood>('idle');
  const [tick, setTick] = useState(0);
  const [burst, setBurst] = useState(0);
  const [done, setDone] = useState(false);
  const [emailBad, setEmailBad] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const start = useMutation({
    mutationFn: (e: string) => call(api.startOtp(e)),
    onMutate: () => {
      setMood('sending');
      setTick((t) => t + 1);
    },
    onSuccess: () => {
      window.setTimeout(() => {
        setMood('sent');
        setStep('code');
        setCode('');
        setWait(COOLDOWN);
      }, 650);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
        setMood('sent');
        setStep('code');
        setWait(COOLDOWN);
        return;
      }
      setMood('error');
      setTick((t) => t + 1);
    },
  });

  const verify = useMutation({
    mutationFn: (c: string) => call(api.verifyOtp(email.trim().toLowerCase(), c)),
    onSuccess: (res) => {
      setMood('success');
      setBurst((b) => b + 1);
      setDone(true);
      // Let the celebration play, then continue.
      window.setTimeout(() => {
        signIn(res.token, res.expiresAt, email.trim().toLowerCase());
        navigate(next, { replace: true });
      }, 1500);
    },
    onError: () => {
      setMood('error');
      setTick((t) => t + 1);
      window.setTimeout(() => setCode(''), 650);
    },
  });

  // Submit as soon as the sixth digit is in.
  useEffect(() => {
    if (step === 'code' && code.length === LEN && !verify.isPending && !done) verify.mutate(code);
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  if (signedIn && !done) return <Navigate to={next} replace />;

  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setEmailBad('That doesn’t look like an email address.');
      setMood('error');
      setTick((t) => t + 1);
      return;
    }
    setEmailBad(null);
    setEmail(clean);
    start.mutate(clean);
  };

  const apiEmailErr = start.error instanceof ApiError && start.error.code !== 'RATE_LIMITED' ? start.error.fields.email ?? start.error.message : null;
  const emailErr = emailBad ?? apiEmailErr;
  const codeErr =
    verify.error instanceof ApiError
      ? verify.error.code === 'RATE_LIMITED'
        ? 'Too many tries. Wait a moment, then try again.'
        : verify.error.status === 0
          ? verify.error.message
          : 'That code didn’t match. Check your email and try again.'
      : null;
  const otpState = done ? 'success' : mood === 'error' && step === 'code' ? 'error' : 'idle';

  const title = done ? 'You’re in!' : step === 'email' ? 'Welcome to the North Pole' : 'Check your inbox';
  const lead = done ? 'Opening your workshop…' : step === 'email' ? 'No passwords. We’ll email you a 6-digit code.' : (
    <>
      We sent a code to <strong>{email}</strong>. It works for 10 minutes.
    </>
  );

  return (
    <div className={s.wrap}>
      <Confetti fire={burst} origin={[0.5, 0.3]} count={80} />
      <motion.div className={s.card} initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.7, ease }}>
        <span className={s.border} aria-hidden />
        <Emblem mood={mood} tick={tick} />

        <AnimatePresence mode="wait" initial={false}>
          <motion.header key={title} className={s.head} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
            <span className={s.eyebrow}>{done ? 'Signed in' : step === 'email' ? 'Sign in' : 'Step 2 of 2'}</span>
            <h1>{title}</h1>
            <p>{lead}</p>
          </motion.header>
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false} custom={step === 'code' ? 1 : -1}>
          {step === 'email' ? (
            <motion.form key="email" className={s.form} onSubmit={submitEmail} noValidate initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60 }} transition={{ duration: 0.35, ease }}>
              <motion.label className={`${s.field} ${emailErr ? s.fieldBad : ''}`} animate={emailErr ? { x: [0, -10, 10, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.45 }} key={emailErr ?? 'ok'}>
                <Mail size={18} className={s.fieldIcon} />
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder=" "
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailBad) setEmailBad(null);
                    if (mood === 'error') setMood('idle');
                  }}
                  autoFocus
                  aria-invalid={!!emailErr}
                />
                <span className={s.floating}>Your email</span>
              </motion.label>
              <AnimatePresence>
                {emailErr && (
                  <motion.p className={s.err} role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    <AlertTriangle size={14} /> {emailErr}
                  </motion.p>
                )}
              </AnimatePresence>
              <Button type="submit" variant="gold" size="lg" iconRight={<ArrowRight size={18} />} loading={start.isPending || mood === 'sending'} disabled={!email.trim()}>
                Email me a code
              </Button>
            </motion.form>
          ) : (
            <motion.div key="code" className={s.form} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.35, ease }}>
              <OtpBoxes
                value={code}
                onChange={(v) => {
                  setCode(v);
                  if (mood === 'error') setMood('sent');
                }}
                state={otpState}
                disabled={verify.isPending || done}
              />
              <div className={s.status}>
                <AnimatePresence mode="wait">
                  {done ? (
                    <motion.p key="ok" className={s.ok} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
                      <ShieldCheck size={15} /> Code accepted. Welcome!
                    </motion.p>
                  ) : verify.isPending ? (
                    <motion.p key="wait" className={s.hint} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      <span className={s.dots}>
                        <i />
                        <i />
                        <i />
                      </span>
                      Checking your code
                    </motion.p>
                  ) : codeErr && mood === 'error' ? (
                    <motion.p key={`err-${tick}`} className={s.err} role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
                      <AlertTriangle size={14} /> {codeErr}
                    </motion.p>
                  ) : (
                    <motion.p key="hint" className={s.hint} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      {import.meta.env.DEV ? 'Running locally? The code is printed in the API terminal.' : 'Paste or type it. We’ll sign you in as soon as it’s complete.'}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
              {!done && (
                <div className={s.row}>
                  <button
                    type="button"
                    className={s.textBtn}
                    onClick={() => {
                      setStep('email');
                      setMood('idle');
                      verify.reset();
                    }}
                  >
                    <ArrowLeft size={14} /> Different email
                  </button>
                  <button type="button" className={s.textBtn} disabled={wait > 0 || start.isPending} onClick={() => start.mutate(email)}>
                    <RotateCw size={14} /> {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
                  </button>
                </div>
              )}
              {wait > 0 && !done && (
                <div className={s.timer} aria-hidden>
                  <motion.span key={tick} initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: COOLDOWN, ease: 'linear' }} />
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      <motion.p className={s.fine} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
        By signing in you agree to keep the secret. Santa is counting on you.
      </motion.p>
    </div>
  );
}

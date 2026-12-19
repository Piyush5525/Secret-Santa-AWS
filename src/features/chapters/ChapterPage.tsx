import { motion } from 'framer-motion';
import { lazy, useEffect, useState } from 'react';
import { ArrowLeft, Check, Hammer, KeyRound, Mail, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { SceneCanvas } from '../../three/components/SceneCanvas';
import { api, type ApiErrorBody } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { PENDING_INVITE_KEY } from '../lobby/JoinPage';
import { chapters } from './chapters';
import styles from './ChapterPage.module.css';

const AmbientScene = lazy(() => import('../../three/scenes/AmbientScene'));

interface MyEvent {
  eventId: string;
  name: string;
  role: 'ORGANIZER' | 'MEMBER';
  nickname: string;
  status: string;
}

export default function ChapterPage({ chapter }: { chapter: keyof typeof chapters }) {
  const c = chapters[chapter];
  const navigate = useNavigate();
  const { email, token, setAuth, clearAuth } = useAuthStore();
  const [authEmail, setAuthEmail] = useState(email ?? '');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [eventName, setEventName] = useState('Office Santa');
  const [budget, setBudget] = useState('1500');
  const [giftDay, setGiftDay] = useState('2026-12-25');
  const [events, setEvents] = useState<MyEvent[]>([]);

  useEffect(() => {
    if (chapter !== 'dashboard' || !token) {
      if (chapter === 'dashboard') setEvents([]);
      return;
    }
    void api.myEvents().then((result) => {
      if (result.ok) setEvents((result.body as { events: MyEvent[] }).events);
    });
  }, [chapter, token]);

  const errorMessage = (body: unknown) =>
    (body as ApiErrorBody).error?.message ?? 'The request could not be completed.';

  const startOtp = async () => {
    setBusy(true);
    setMessage('');
    const result = await api.startOtp(authEmail.trim());
    setBusy(false);
    if (!result.ok) {
      setMessage(errorMessage(result.body));
      return;
    }
    setOtpSent(true);
    setMessage('A one-time code was sent to your email.');
  };

  const verifyOtp = async () => {
    setBusy(true);
    setMessage('');
    const result = await api.verifyOtp(authEmail.trim(), code.trim());
    setBusy(false);
    if (!result.ok) {
      setMessage(errorMessage(result.body));
      return;
    }
    setAuth(authEmail.trim(), (result.body as { token: string }).token);
    const pending = sessionStorage.getItem(PENDING_INVITE_KEY);
    sessionStorage.removeItem(PENDING_INVITE_KEY);
    navigate(pending ? `/join/${encodeURIComponent(pending)}` : '/dashboard');
  };

  const createEvent = async () => {
    setBusy(true);
    setMessage('');
    const result = await api.createEvent({
      name: eventName.trim(),
      budgetInr: Number(budget),
      giftDay,
    });
    setBusy(false);
    if (!result.ok) {
      setMessage(errorMessage(result.body));
      return;
    }
    const body = result.body as { eventId: string };
    navigate(`/events/${body.eventId}`);
  };

  const authScreen = chapter === 'login' || chapter === 'signup';
  const createScreen = chapter === 'createEvent';
  const dashboardScreen = chapter === 'dashboard';

  return (
    <main className={`${styles.page} grain`}>
      <SceneCanvas label="Gentle snowfall" bloom={0.4} vignette={false}>
        <AmbientScene />
      </SceneCanvas>
      <motion.div
        className={`container ${styles.inner}`}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="eyebrow">{c.eyebrow}</span>
        <h1>{c.title}</h1>
        <p className="lead">{c.description}</p>

        {authScreen && (
          <div className={styles.card}>
            {token ? (
              <>
                <div className={styles.badge}><Check size={14} /> Signed in</div>
                <p className={styles.formText}>Signed in as <strong>{email}</strong>.</p>
                <div className={styles.actions}>
                  <Button to="/dashboard" variant="gold">Open dashboard</Button>
                  <Button variant="ghost" onClick={clearAuth}>Sign out</Button>
                </div>
              </>
            ) : (
              <div className={styles.form}>
                <label>
                  <Mail size={16} /> Email
                  <input type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" />
                </label>
                {otpSent && (
                  <label>
                    <KeyRound size={16} /> One-time code
                    <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="6-digit code" />
                  </label>
                )}
                <Button type="button" variant="gold" disabled={busy} onClick={otpSent ? verifyOtp : startOtp}>
                  {otpSent ? 'Verify code' : 'Start OTP'}
                </Button>
              </div>
            )}
            {message && <p className={styles.formMessage}>{message}</p>}
          </div>
        )}

        {createScreen && (
          <div className={styles.card}>
            {!token ? (
              <div className={styles.formText}>
                <p>Sign in before creating a circle.</p>
                <Button to="/login" variant="gold">Log in</Button>
              </div>
            ) : (
              <div className={styles.form}>
                <label>Circle name<input value={eventName} onChange={(event) => setEventName(event.target.value)} /></label>
                <label>Budget (INR)<input type="number" min="1" value={budget} onChange={(event) => setBudget(event.target.value)} /></label>
                <label>Gift day<input type="date" value={giftDay} onChange={(event) => setGiftDay(event.target.value)} /></label>
                <Button type="button" variant="gold" icon={<Plus />} disabled={busy} onClick={createEvent}>Create circle</Button>
              </div>
            )}
            {message && <p className={styles.formMessage}>{message}</p>}
          </div>
        )}

        {dashboardScreen && (
          <div className={styles.card}>
            {!token ? (
              <div className={styles.formText}>
                <p>Sign in to see your circles.</p>
                <Button to="/login" variant="gold">Log in</Button>
              </div>
            ) : (
              <>
                {events.length === 0 ? (
                  <p className={styles.formText}>No circles yet.</p>
                ) : (
                  <ul className={styles.eventList}>
                    {events.map((item) => (
                      <li key={item.eventId}>
                        <strong>{item.name}</strong>
                        <span>{item.status} · {item.role === 'ORGANIZER' ? 'Organizer' : item.nickname}</span>
                        <Button to={`/events/${item.eventId}`} size="sm" variant="gold">{item.role === 'ORGANIZER' ? 'Manage' : 'Open'}</Button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className={styles.actions}><Button to="/events/create" variant="gold" icon={<Plus />}>Create circle</Button></div>
              </>
            )}
          </div>
        )}

        {!authScreen && !createScreen && !dashboardScreen && (
          <div className={styles.card}>
            <div className={styles.badge}><Hammer size={14} /> Being wrapped in Milestone {c.milestone}</div>
            <ul>{c.includes.map((i) => <li key={i}><Check size={16} /> {i}</li>)}</ul>
          </div>
        )}
        <div className={styles.actions}>
          <Button to="/" variant="ghost" icon={<ArrowLeft />}>Back to the story</Button>
        </div>
      </motion.div>
    </main>
  );
}

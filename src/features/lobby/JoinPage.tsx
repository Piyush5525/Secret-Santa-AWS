import { lazy, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { SceneCanvas } from '../../three/components/SceneCanvas';
import { api, type ApiErrorBody } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import styles from '../chapters/ChapterPage.module.css';

const AmbientScene = lazy(() => import('../../three/scenes/AmbientScene'));
export const PENDING_INVITE_KEY = 'sss.pendingInvite';

const errorMessage = (body: unknown) =>
  (body as ApiErrorBody).error?.message ?? 'The request could not be completed.';

/** Where an invite link lands: shows the circle and lets a logged-in person join it. */
export default function JoinPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  const [preview, setPreview] = useState<{ eventName: string; budgetInr: number; giftDay: string } | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.invitePreview(code).then((r) => (r.ok ? setPreview(r.body) : setMessage(errorMessage(r.body))));
  }, [code]);

  const logIn = () => {
    sessionStorage.setItem(PENDING_INVITE_KEY, code);
    navigate('/login');
  };

  const join = async () => {
    setBusy(true);
    const r = await api.joinEvent(code);
    setBusy(false);
    if (r.ok) {
      navigate(`/events/${r.body.eventId}`);
    } else if ((r.body as ApiErrorBody).error?.code === 'ALREADY_MEMBER') {
      navigate('/dashboard');
    } else {
      setMessage(errorMessage(r.body));
    }
  };

  return (
    <main className={`${styles.page} grain`}>
      <SceneCanvas label="Gentle snowfall" bloom={0.4} vignette={false}>
        <AmbientScene />
      </SceneCanvas>
      <div className={`container ${styles.inner}`}>
        <span className="eyebrow">You're invited</span>
        <h1>{preview?.eventName ?? 'Secret Santa circle'}</h1>
        <div className={styles.card}>
          {preview && <p className={styles.formText}>Budget ₹{preview.budgetInr} · Gift day {preview.giftDay}</p>}
          {message && <p className={styles.formMessage}>{message}</p>}
          {preview && (
            <div className={styles.actions}>
              {token ? (
                <Button variant="gold" disabled={busy} onClick={join}>Join this circle</Button>
              ) : (
                <Button variant="gold" onClick={logIn}>Log in to join</Button>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

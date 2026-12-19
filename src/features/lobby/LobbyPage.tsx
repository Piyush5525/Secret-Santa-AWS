import { lazy, useEffect, useState } from 'react';
import { Check, Copy, Mail, MessageCircle, Send } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { SceneCanvas } from '../../three/components/SceneCanvas';
import { api, type ApiErrorBody } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import ProfileForm from './ProfileForm';
import styles from '../chapters/ChapterPage.module.css';
import lobby from './LobbyPage.module.css';

const AmbientScene = lazy(() => import('../../three/scenes/AmbientScene'));

interface EventInfo {
  name: string;
  budgetInr: number;
  giftDay: string;
  status: string;
  memberCount: number;
}
interface Member {
  memberId: string;
  realName: string | null;
  profileDone: boolean;
  status: string;
}

const errorMessage = (body: unknown) =>
  (body as ApiErrorBody).error?.message ?? 'The request could not be completed.';

export default function LobbyPage() {
  const { eventId = '' } = useParams();
  const token = useAuthStore((s) => s.token);
  const [info, setInfo] = useState<EventInfo | null>(null);
  const [invite, setInvite] = useState<{ inviteCode: string; inviteUrl: string } | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [isOrganizer, setIsOrganizer] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);
  const [emails, setEmails] = useState('');
  const [busy, setBusy] = useState(false);
  const [inviteMessage, setInviteMessage] = useState('');
  const [profileDone, setProfileDone] = useState(false);
  const [stats, setStats] = useState<{ joined: number; profilesDone: number } | null>(null);
  const [drawMessage, setDrawMessage] = useState('');
  const [drawBusy, setDrawBusy] = useState(false);

  const load = async () => {
    const event = await api.event(eventId);
    if (!event.ok) {
      setError(errorMessage(event.body));
      return;
    }
    setInfo(event.body);
    // These two only work for the organizer; a 403 simply means this person is a member.
    const [inviteResult, membersResult] = await Promise.all([
      api.organizerInvite(eventId),
      api.organizerMembers(eventId),
    ]);
    if (inviteResult.ok) {
      setIsOrganizer(true);
      setInvite(inviteResult.body);
    }
    if (membersResult.ok) setMembers(membersResult.body.members);
    const [profile, statsResult] = await Promise.all([api.profile(eventId), api.stats(eventId)]);
    if (profile.ok) setProfileDone(profile.body.profileDone);
    if (statsResult.ok) setStats(statsResult.body);
  };

  useEffect(() => {
    if (token) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, eventId]);

  const copy = async (text: string, what: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setInviteMessage('Could not copy. Please select the text and copy it by hand.');
    }
  };

  const shareText = invite
    ? `Join our Secret Santa circle "${info?.name}"! Open ${invite.inviteUrl} (room code: ${invite.inviteCode})`
    : '';

  const runDraw = async () => {
    setDrawBusy(true);
    setDrawMessage('');
    const check = await api.drawCheck(eventId);
    if (!check.ok || !check.body.ok) {
      setDrawBusy(false);
      setDrawMessage(check.ok ? (check.body.message ?? 'The draw is not possible yet.') : errorMessage(check.body));
      return;
    }
    const result = await api.draw(eventId);
    setDrawBusy(false);
    if (!result.ok) {
      setDrawMessage(errorMessage(result.body));
      return;
    }
    setDrawMessage(`Draw done for ${result.body.memberCount} people. Everyone has been told their match is ready.`);
    await load();
  };

  const send = async () => {
    const list = emails.split(/[\s,;]+/).filter(Boolean);
    if (list.length === 0) {
      setInviteMessage('Enter at least one email address.');
      return;
    }
    setBusy(true);
    setInviteMessage('');
    const result = await api.sendInvites(eventId, list);
    setBusy(false);
    if (!result.ok) {
      setInviteMessage(errorMessage(result.body));
      return;
    }
    const { sent, invalid, failed } = result.body;
    const parts = [];
    if (sent.length) parts.push(`Invitation sent to ${sent.join(', ')}.`);
    if (invalid.length) parts.push(`Not a valid email: ${invalid.join(', ')}.`);
    if (failed.length) parts.push(`Could not deliver to: ${failed.join(', ')}.`);
    setInviteMessage(parts.join(' '));
    setEmails(invalid.concat(failed).join(', '));
  };

  return (
    <main className={`${styles.page} grain`}>
      <SceneCanvas label="Gentle snowfall" bloom={0.4} vignette={false}>
        <AmbientScene />
      </SceneCanvas>
      <div className={`container ${styles.inner}`}>
        <span className="eyebrow">{isOrganizer ? 'Organizer' : 'Circle'}</span>
        <h1>{info?.name ?? 'Your circle'}</h1>

        {!token && (
          <div className={styles.card}>
            <p className={styles.formText}>Sign in to see this circle.</p>
            <Button to="/login" variant="gold">Log in</Button>
          </div>
        )}
        {error && <div className={styles.card}><p className={styles.formText}>{error}</p></div>}

        {token && info && (
          <div className={styles.card}>
            <p className={styles.formText}>
              Budget ₹{info.budgetInr} · Gift day {info.giftDay} · {info.memberCount} joined
            </p>

            {isOrganizer && invite && (
              <div className={lobby.section}>
                <h2>Invite your people</h2>
                <div className={lobby.codeRow}>
                  <div>
                    <span className={lobby.label}>Room code</span>
                    <strong className={lobby.code}>{invite.inviteCode}</strong>
                  </div>
                  <Button size="sm" variant="ghost" icon={copied === 'code' ? <Check /> : <Copy />} onClick={() => copy(invite.inviteCode, 'code')}>
                    {copied === 'code' ? 'Copied' : 'Copy code'}
                  </Button>
                </div>
                <div className={lobby.linkRow}>
                  <input readOnly value={invite.inviteUrl} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
                  <Button size="sm" variant="gold" icon={copied === 'link' ? <Check /> : <Copy />} onClick={() => copy(invite.inviteUrl, 'link')}>
                    {copied === 'link' ? 'Copied' : 'Copy link'}
                  </Button>
                </div>
                <div className={styles.actions}>
                  <a className={lobby.share} href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer">
                    <MessageCircle size={16} /> WhatsApp
                  </a>
                  <a className={lobby.share} href={`mailto:?subject=${encodeURIComponent(`Join "${info.name}" on Secret Santa`)}&body=${encodeURIComponent(shareText)}`}>
                    <Mail size={16} /> Email app
                  </a>
                </div>

                <h2>Invite by email</h2>
                <div className={styles.form}>
                  <label>
                    Teammates' email addresses
                    <input value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="ana@work.com, ben@work.com" />
                  </label>
                  <Button type="button" variant="gold" icon={<Send />} disabled={busy} onClick={send}>
                    Send invitations
                  </Button>
                </div>
                {inviteMessage && <p className={styles.formMessage}>{inviteMessage}</p>}

                <h2>The draw</h2>
                {info.status === 'OPEN' ? (
                  <>
                    <p className={lobby.stats}>
                      {stats ? `${stats.profilesDone} of ${stats.joined} profiles finished.` : ''}{' '}
                      Everyone, including you, must finish their profile first.
                    </p>
                    <Button type="button" variant="gold" disabled={drawBusy || !stats || stats.profilesDone < stats.joined || stats.joined < 3} onClick={runDraw}>
                      Draw names
                    </Button>
                  </>
                ) : (
                  <p className={lobby.ok}>The draw is done. Everyone can see their match.</p>
                )}
                {drawMessage && <p className={styles.formMessage}>{drawMessage}</p>}

                <h2>Who has joined</h2>
                <ul className={lobby.members}>
                  {members.map((m) => (
                    <li key={m.memberId}>
                      <span>{m.realName ?? 'Joined, profile not filled yet'}</span>
                      <em>{m.status === 'LEFT' ? 'Left' : m.profileDone ? 'Ready' : 'Pending'}</em>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {info.status === 'OPEN' ? (
              <>
                {!isOrganizer && <p className={styles.formText}>You're in! The organizer will run the draw when everyone has joined.</p>}
                <ProfileForm eventId={eventId} onSaved={() => void load()} />
                {profileDone && <p className={lobby.ok}>Your profile is done.</p>}
              </>
            ) : (
              <div className={lobby.section}>
                <h2>Your match is ready</h2>
                <p className={lobby.hint}>Find out who you are gifting, see their wishlist and pick a gift.</p>
                <Button to={`/events/${eventId}/gifts`} variant="gold">See my match and pick a gift</Button>
              </div>
            )}
          </div>
        )}
        <div className={styles.actions}>
          <Button to="/dashboard" variant="ghost">Back to dashboard</Button>
        </div>
      </div>
    </main>
  );
}

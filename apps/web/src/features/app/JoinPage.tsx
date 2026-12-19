import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, Gift, LogIn, Wallet } from 'lucide-react';
import { api, call, ApiError, keys, queryClient } from '../../services/api';
import { useSignedIn } from '../../stores/session';
import { Button, Card, Empty, ErrorState, InlineError, Loading, Page } from '../../components/app/ui';
import { formatDay, inr, relativeDay } from '../../utils/dates';
import s from './screens.module.css';
import { Confetti } from '../../components/app/motion';

/** Screen 3: open an invite, join, and meet your secret nickname. */
export default function JoinPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const signedIn = useSignedIn();
  const preview = useQuery({ queryKey: ['invite', code], queryFn: () => call(api.invite(code)), enabled: !!code });

  const join = useMutation({
    mutationFn: () => call(api.join(code)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.myEvents }),
    onError: async (err) => {
      // Already in: take them to that event.
      if (err instanceof ApiError && err.code === 'ALREADY_MEMBER') {
        const mine = await call(api.myEvents()).catch(() => null);
        const ev = mine?.events.find((e) => e.name === preview.data?.eventName);
        navigate(ev ? `/app/e/${ev.eventId}` : '/app', { replace: true });
      }
    },
  });

  if (preview.isLoading) return <Page><Loading rows={4} /></Page>;
  if (preview.error) {
    const invalid = preview.error instanceof ApiError && (preview.error.status === 404 || preview.error.code === 'INVALID_INVITE');
    return (
      <Page eyebrow="Invite">
        <Card>
          {invalid ? (
            <Empty icon={<Gift size={22} />} title="This invite doesn’t work" action={<Button to={signedIn ? '/app' : '/'} variant="ghost">Go back</Button>}>
              The code “{code}” isn’t right. Ask the organiser to send the link again.
            </Empty>
          ) : (
            <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
          )}
        </Card>
      </Page>
    );
  }

  const inv = preview.data!;

  if (join.data) {
    return (
      <Page>
        <Confetti fire={1} origin={[0.5, 0.38]} count={70} />
        <div className={s.reveal}>
          <motion.p className={s.revealEyebrow} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
            You’re in “{inv.eventName}”. In this group you are
          </motion.p>
          <motion.div className={s.nameCard} initial={{ rotateY: 180, opacity: 0, scale: 0.8 }} animate={{ rotateY: 0, opacity: 1, scale: 1 }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.35 }}>
            <span className={s.nameCardTop}>🎄 Secret name</span>
            <strong>{join.data.nickname}</strong>
            <span className={s.nameCardFoot}>Everyone sees this, never your real name.</span>
          </motion.div>
          <motion.div className={s.revealCta} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3 }}>
            <p className={s.muted}>Next, tell your Santa what you love. It takes a minute.</p>
            <Button to={`/app/e/${join.data.eventId}/profile`} variant="gold" size="lg" iconRight={<ArrowRight size={18} />}>
              Fill in my profile
            </Button>
          </motion.div>
        </div>
      </Page>
    );
  }

  const drawn = join.error instanceof ApiError && join.error.code === 'ALREADY_DRAWN';

  return (
    <Page eyebrow="You’re invited" title={inv.eventName} lead="A Secret Santa. Everyone gets a secret nickname, one person to gift, and one mystery Santa.">
      <Card tone="gold">
        <ul className={s.facts}>
          <li>
            <Wallet size={18} /> <span>Budget</span> <strong>{inr(inv.budgetInr)}</strong>
          </li>
          <li>
            <CalendarDays size={18} /> <span>Gift day</span>
            <strong>
              {formatDay(inv.giftDay)} · {relativeDay(inv.giftDay)}
            </strong>
          </li>
        </ul>
        {drawn ? (
          <p className={s.muted}>Names have already been drawn for this group, so it can’t take new people.</p>
        ) : signedIn ? (
          <>
            {join.error && !(join.error instanceof ApiError && join.error.code === 'ALREADY_MEMBER') && <InlineError error={join.error} />}
            <Button variant="gold" size="lg" icon={<Gift size={18} />} onClick={() => join.mutate()} loading={join.isPending} disabled={join.isPending}>
              {join.isPending ? 'Joining…' : 'Join and get my nickname'}
            </Button>
          </>
        ) : (
          <Button to={`/login?next=${encodeURIComponent(`/join/${code}`)}`} variant="gold" size="lg" icon={<LogIn size={18} />}>
            Sign in to join
          </Button>
        )}
      </Card>
    </Page>
  );
}

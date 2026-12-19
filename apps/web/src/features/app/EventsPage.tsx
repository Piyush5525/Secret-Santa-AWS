import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Crown, Gift, Plus, Ticket } from 'lucide-react';
import { api, call, keys } from '../../services/api';
import { Badge, Button, Card, CardTitle, Empty, ErrorState, Loading, Page, TextInput } from '../../components/app/ui';
import s from './screens.module.css';

const STATUS: Record<string, { label: string; tone: 'gold' | 'ok' | 'muted' }> = {
  OPEN: { label: 'Gathering elves', tone: 'gold' },
  DRAWN: { label: 'Names drawn', tone: 'ok' },
  DONE: { label: 'Wrapped up', tone: 'muted' },
};

/** Pulls a code out of a pasted invite link or returns the code itself. */
export function parseInvite(text: string): string {
  const t = text.trim();
  const m = t.match(/[?&]invite=([A-Za-z0-9]+)/) ?? t.match(/\/join\/([A-Za-z0-9]+)/);
  return (m ? m[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Home after sign-in: my events, plus create and join. */
export default function EventsPage() {
  const navigate = useNavigate();
  const [invite, setInvite] = useState('');
  const { data, isLoading, error, refetch } = useQuery({ queryKey: keys.myEvents, queryFn: () => call(api.myEvents()) });
  const events = data?.events ?? [];

  const join = (e: FormEvent) => {
    e.preventDefault();
    const code = parseInvite(invite);
    if (code) navigate(`/join/${code}`);
  };

  return (
    <Page eyebrow="Your workshop" title="My Secret Santas" lead="Every group you organise or belong to.">
      <div className={s.twoUp}>
        <Card tone="gold">
          <CardTitle icon={<Plus size={18} />}>Start a new group</CardTitle>
          <p className={s.muted}>Pick a budget and a gift day. You’ll get a link to share.</p>
          <Button to="/app/new" variant="gold">Create event</Button>
        </Card>
        <Card>
          <CardTitle icon={<Ticket size={18} />}>Got an invite?</CardTitle>
          <form className={s.inline} onSubmit={join}>
            <TextInput aria-label="Invite code or link" placeholder="Code or link" value={invite} onChange={(e) => setInvite(e.target.value)} />
            <Button type="submit" variant="ghost" disabled={!parseInvite(invite)}>Join</Button>
          </form>
        </Card>
      </div>

      <h2 className={s.sectionTitle}>Your events</h2>
      {isLoading ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : events.length === 0 ? (
        <Card>
          <Empty icon={<Gift size={22} />} title="No events yet">
            Create one for your friends, or open the invite link someone sent you.
          </Empty>
        </Card>
      ) : (
        <ul className={s.list}>
          {events.map((ev, i) => (
            <motion.li key={ev.eventId} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Link to={`/app/e/${ev.eventId}`} className={s.eventRow}>
                <span className={s.eventIcon}>{ev.role === 'ORGANIZER' ? <Crown size={18} /> : <Gift size={18} />}</span>
                <span className={s.eventText}>
                  <strong>{ev.name}</strong>
                  <span>
                    {ev.role === 'ORGANIZER' ? 'You organise' : <>You are <em>{ev.nickname}</em></>}
                  </span>
                  <span className={s.eventBadge}>
                    <Badge tone={STATUS[ev.status]?.tone}>{STATUS[ev.status]?.label ?? ev.status}</Badge>
                  </span>
                </span>
                <ChevronRight size={18} className={s.chev} />
              </Link>
            </motion.li>
          ))}
        </ul>
      )}
    </Page>
  );
}

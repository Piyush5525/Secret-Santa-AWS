import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, PartyPopper, Sparkles } from 'lucide-react';
import { api, call, ApiError, keys, queryClient } from '../../services/api';
import { useSession } from '../../stores/session';
import { Button, Card, Field, InlineError, Page, TextInput } from '../../components/app/ui';
import { formatDay, inr, todayIST } from '../../utils/dates';
import { SharePanel } from './SharePanel';
import { Confetti } from '../../components/app/motion';
import s from './screens.module.css';

const PRESETS = [500, 1000, 1500, 2000];

function defaultGiftDay() {
  const today = todayIST();
  const year = Number(today.slice(0, 4));
  const xmas = `${year}-12-25`;
  return xmas > today ? xmas : `${year + 1}-12-25`;
}

/** Screen 2: create an event, then share the invite link. */
export default function CreateEventPage() {
  const remember = useSession((st) => st.rememberInvite);
  const [name, setName] = useState('');
  const [budget, setBudget] = useState(1000);
  const [giftDay, setGiftDay] = useState(defaultGiftDay);

  const create = useMutation({
    mutationFn: () => call(api.createEvent({ name: name.trim(), budgetInr: budget, giftDay })),
    onSuccess: (res) => {
      remember(res.eventId, res.inviteCode);
      queryClient.invalidateQueries({ queryKey: keys.myEvents });
    },
  });

  const fields = create.error instanceof ApiError ? create.error.fields : {};
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  if (create.data) {
    return (
      <>
      <Confetti fire={1} origin={[0.5, 0.35]} />
      <Page eyebrow="Event created" title={<>Ho ho ho! <PartyPopper className={s.titleIcon} size={30} /></>} lead={<>“{name.trim()}” is ready. Share the link with everyone who’s playing. Gift day is {formatDay(giftDay, true)}.</>}>
        <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 20 }}>
          <Card tone="gold">
            <SharePanel code={create.data.inviteCode} eventName={name.trim()} budgetInr={budget} giftDay={giftDay} />
          </Card>
        </motion.div>
        <Card>
          <p className={s.muted}>
            You’re the organiser: you’ll see who joined and when everyone’s ready, but never who drew whom. When at least 3 people have filled in their profiles, you can draw names.
          </p>
          <Button to={`/app/e/${create.data.eventId}`} variant="gold" iconRight={<ArrowRight size={16} />}>
            Go to the event
          </Button>
        </Card>
      </Page>
      </>
    );
  }

  return (
    <Page eyebrow="New event" title="Start a Secret Santa" lead="Three details and you’re done.">
      <Card>
        <form className={s.form} onSubmit={submit}>
          <Field label="Event name" error={fields.name}>
            {(id) => <TextInput id={id} placeholder="Office Christmas 2026" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required autoFocus />}
          </Field>

          <Field label="Budget per gift" error={fields.budgetInr} hint="Between ₹300 and ₹10,000. Delivery is included.">
            {(id) => (
              <div className={s.budget}>
                <div className={s.presets} role="group" aria-label="Budget presets">
                  {PRESETS.map((p) => (
                    <button type="button" key={p} className={`${s.preset} ${budget === p ? s.presetOn : ''}`} onClick={() => setBudget(p)} aria-pressed={budget === p}>
                      {inr(p)}
                    </button>
                  ))}
                </div>
                <TextInput id={id} type="number" inputMode="numeric" min={300} max={10000} step={50} value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
              </div>
            )}
          </Field>

          <Field label="Gift day" error={fields.giftDay} hint={giftDay ? `Gifts arrive by ${formatDay(giftDay, true)}.` : undefined}>
            {(id) => <TextInput id={id} type="date" min={todayIST()} value={giftDay} onChange={(e) => setGiftDay(e.target.value)} required />}
          </Field>

          {!Object.keys(fields).length && <InlineError error={create.error} />}
          <Button type="submit" variant="gold" size="lg" icon={<Sparkles size={18} />} loading={create.isPending} disabled={create.isPending || !name.trim() || !giftDay}>
            {create.isPending ? 'Creating…' : 'Create event'}
          </Button>
        </form>
      </Card>
    </Page>
  );
}

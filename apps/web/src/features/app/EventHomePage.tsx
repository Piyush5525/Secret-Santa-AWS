import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Crown, DoorOpen, Gift, Hourglass, MessagesSquare, PackageOpen, Truck, UserRound } from 'lucide-react';
import { THANK_YOU_STICKER_ID } from '@sss/shared';
import { stickerArt } from './stickers';
import { api, call, ApiError, productPhoto, keys, POLL_MS, queryClient } from '../../services/api';
import { useSession } from '../../stores/session';
import { Badge, Button, Card, CardTitle, DayCountdown, ErrorState, InlineError, Loading, Modal, Page } from '../../components/app/ui';
import { formatDay, inr } from '../../utils/dates';
import { useEventCtx } from './EventLayout';
import { SharePanel } from './SharePanel';
import { ReviewForm, ReviewView } from './OrderExtras';
import s from './screens.module.css';
import { Confetti, toast } from '../../components/app/motion';

/** Screen 9: what's coming to me. No sender, and no product until it is delivered. */
function IncomingCard({ eventId }: { eventId: string }) {
  const incoming = useQuery({ queryKey: keys.incoming(eventId), queryFn: () => call(api.incoming(eventId)), refetchInterval: POLL_MS });
  const thread = useQuery({ queryKey: keys.messages(eventId, 'to-my-santa'), queryFn: () => call(api.messages(eventId, 'to-my-santa')), enabled: incoming.data?.status === 'DELIVERED' });
  const thanked = thread.data?.messages.some((m) => m.fromRole === 'RECEIVER' && m.stickerId === THANK_YOU_STICKER_ID);
  const thank = useMutation({
    mutationFn: () => call(api.postMessage(eventId, 'to-my-santa', { stickerId: THANK_YOU_STICKER_ID })),
    onSuccess: () => {
      setBurst((b) => b + 1);
      toast('Your Santa got your thank-you');
      queryClient.invalidateQueries({ queryKey: keys.messages(eventId, 'to-my-santa') });
    },
  });
  const [burst, setBurst] = useState(0);

  if (incoming.isLoading) return <Card><Loading rows={2} /></Card>;
  if (incoming.error) {
    // Someone who left, or the draw was undone: nothing to show.
    if (incoming.error instanceof ApiError && incoming.error.status < 500 && incoming.error.status > 0) return null;
    return <Card><ErrorState error={incoming.error} onRetry={() => incoming.refetch()} /></Card>;
  }
  const inc = incoming.data!;

  if (inc.status === 'DELIVERED' && inc.product) {
    return (
      <Card tone="gold">
        <Confetti fire={burst} origin={[0.5, 0.6]} />
        <CardTitle icon={<PackageOpen size={18} />} aside={inc.date ? formatDay(inc.date) : undefined}>Your gift arrived!</CardTitle>
        <motion.div className={s.delivered} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }}>
          <img src={productPhoto(inc.product)} alt="" />
          <div>
            <strong>{inc.product.title}</strong>
            <span className={s.muted}>{inc.product.category}</span>
          </div>
        </motion.div>
        {inc.myReview ? (
          <ReviewView review={inc.myReview} />
        ) : (
          <ReviewForm eventId={eventId} />
        )}
        {thanked ? (
          <p className={s.thanked}>
            <span aria-hidden>{stickerArt(THANK_YOU_STICKER_ID)}</span> You thanked your Santa.
          </p>
        ) : (
          <>
            <InlineError error={thank.error} />
            <Button variant="gold" icon={<span aria-hidden>{stickerArt(THANK_YOU_STICKER_ID)}</span>} onClick={() => thank.mutate()} loading={thank.isPending} disabled={thank.isPending}>
              {thank.isPending ? 'Sending…' : 'Send “Thank you, Santa!”'}
            </Button>
          </>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <CardTitle icon={inc.status === 'ON_ITS_WAY' ? <Truck size={18} /> : <Hourglass size={18} />} aside={inc.date ? formatDay(inc.date) : undefined}>
        {inc.status === 'ON_ITS_WAY' ? 'Your gift is on its way' : 'Your gift'}
      </CardTitle>
      <p className={s.muted}>
        {inc.status === 'ON_ITS_WAY'
          ? 'Your Santa’s parcel is with the elves. You’ll see what it is when it arrives.'
          : 'Nothing on the way yet. Your Santa is choosing; you can answer their questions in Chats.'}
      </p>
    </Card>
  );
}

export default function EventHomePage() {
  const { event, isOrganizer } = useEventCtx();
  const navigate = useNavigate();
  const code = useSession((st) => st.inviteCodes[event.eventId]);
  const [leaving, setLeaving] = useState(false);
  const profile = useQuery({ queryKey: keys.profile(event.eventId), queryFn: () => call(api.getProfile(event.eventId)) });
  const leave = useMutation({
    mutationFn: () => call(api.leave(event.eventId)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.myEvents });
      navigate('/app', { replace: true });
    },
  });

  const open = event.status === 'OPEN';
  const profileDone = profile.data?.profileDone;

  return (
    <Page columns eyebrow={open ? 'Waiting for the draw' : event.status === 'DRAWN' ? 'Names are drawn' : 'All wrapped up'} title={open ? 'Get ready, Santa' : 'Your Secret Santa'}>
      <Card>
        <DayCountdown day={event.giftDay} label="Gift day" />
        <div className={s.chipsRow}>
          <Badge>{inr(event.budgetInr)} budget</Badge>
          <Badge tone="muted">{event.memberCount} people</Badge>
          {event.orderBy && <Badge tone="warn">Order by {formatDay(event.orderBy)}</Badge>}
        </div>
      </Card>

      {profile.isLoading ? (
        <Card><Loading rows={2} /></Card>
      ) : profile.error ? (
        <ErrorState error={profile.error} onRetry={() => profile.refetch()} />
      ) : !profileDone ? (
        <Card tone="gold">
          <CardTitle icon={<UserRound size={18} />}>Fill in your profile</CardTitle>
          <p className={s.muted}>Your Santa needs your likes and an address. Names can’t be drawn until everyone has done this.</p>
          <Button to="profile" variant="gold" iconRight={<ArrowRight size={16} />}>Start</Button>
        </Card>
      ) : open ? (
        <Card>
          <CardTitle icon={<CheckCircle2 size={18} />}>Profile done</CardTitle>
          <p className={s.muted}>You’re all set. We’ll notify you when {isOrganizer ? 'you draw' : 'the organiser draws'} names.</p>
        </Card>
      ) : null}

      {!open && (
        <Card tone="gold">
          <CardTitle icon={<Gift size={18} />}>You’re someone’s Santa</CardTitle>
          <p className={s.muted}>See who you’re gifting, what they like, and pick a gift{event.orderBy ? ` by ${formatDay(event.orderBy)}` : ''}.</p>
          <Button to="match" variant="gold" iconRight={<ArrowRight size={16} />}>See my match</Button>
        </Card>
      )}

      {!open && <IncomingCard eventId={event.eventId} />}

      {!open && (
        <Card>
          <CardTitle icon={<MessagesSquare size={18} />}>Chats</CardTitle>
          <p className={s.muted}>Ask your receiver questions, answer your Santa, and cheer with the group. Taps only, so no one gives themselves away.</p>
          <Button to="chat" variant="ghost">Open chats</Button>
        </Card>
      )}

      {isOrganizer && open && (
        <Card>
          <CardTitle icon={<Crown size={18} />}>Invite people</CardTitle>
          {code ? <SharePanel code={code} eventName={event.name} budgetInr={event.budgetInr} giftDay={event.giftDay} /> : <p className={s.muted}>Share the invite link you got when you created this event.</p>}
          <Button to="organizer" variant="ghost" iconRight={<ArrowRight size={16} />}>Organiser tools</Button>
        </Card>
      )}

      {!isOrganizer && event.status !== 'DONE' && (
        <button className={`${s.leaveBtn} span-all`} onClick={() => setLeaving(true)}>
          <DoorOpen size={15} /> Leave this event
        </button>
      )}

      <Modal
        open={leaving}
        onClose={() => setLeaving(false)}
        title="Leave this event?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setLeaving(false)}>Stay</Button>
            <Button variant="primary" onClick={() => leave.mutate()} loading={leave.isPending} disabled={leave.isPending}>
              {leave.isPending ? 'Leaving…' : 'Leave'}
            </Button>
          </>
        }
      >
        <p>{open ? 'You’ll be removed from the group.' : 'The circle will be repaired so everyone still gives and gets a gift. You can’t undo this.'}</p>
        <InlineError error={leave.error} />
      </Modal>
    </Page>
  );
}

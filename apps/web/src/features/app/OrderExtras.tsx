import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, ExternalLink, Pencil, Star } from 'lucide-react';
import type { OrderStatus, ReviewDto, TrackerStepDto } from '@sss/shared';
import { api, call, keys, queryClient } from '../../services/api';
import { Button, InlineError } from '../../components/app/ui';
import { formatDay } from '../../utils/dates';
import s from './screens.module.css';

const STEPS: OrderStatus[] = ['PLACED', 'PACKED', 'SHIPPED', 'DELIVERED'];
const LABEL: Record<string, string> = { PLACED: 'Ordered', PACKED: 'Packed', SHIPPED: 'Shipped', DELIVERED: 'Delivered' };

/** The order tracker: four steps, each with the day it was reached (India time). */
export function OrderTracker({ steps }: { steps: TrackerStepDto[] }) {
  const reached = new Map(steps.map((t) => [t.status, t.date]));
  const last = Math.max(...steps.map((t) => STEPS.indexOf(t.status)), 0);
  return (
    <ol className={s.tracker} aria-label="Order tracker">
      {STEPS.map((st, i) => (
        <li key={st} className={`${s.trackStep} ${i <= last ? s.trackDone : ''} ${i === last ? s.trackNow : ''}`}>
          <span className={s.trackDot}>{i <= last ? <Check size={11} /> : null}</span>
          <span className={s.trackText}>
            <strong>{LABEL[st]}</strong>
            <small>{reached.has(st) ? formatDay(reached.get(st)!) : '—'}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Stars({ value, onChange, size = 22 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <span className={s.stars} role={onChange ? 'radiogroup' : 'img'} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button key={n} type="button" className={s.starBtn} onClick={() => onChange(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-checked={value === n} role="radio">
            <Star size={size} className={n <= value ? s.starOn : s.starOff} />
          </button>
        ) : (
          <Star key={n} size={size} className={n <= value ? s.starOn : s.starOff} />
        ),
      )}
    </span>
  );
}

export function ReviewView({ review }: { review: ReviewDto }) {
  return (
    <div className={s.review}>
      <Stars value={review.rating} size={16} />
      {review.text && <p>“{review.text}”</p>}
    </div>
  );
}

/** Receiver: rate the gift once it has arrived. One review per gift. */
export function ReviewForm({ eventId }: { eventId: string }) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const send = useMutation({
    mutationFn: () => call(api.review(eventId, rating, text.trim() || undefined)),
    onSuccess: (inc) => queryClient.setQueryData(keys.incoming(eventId), inc),
  });
  return (
    <div className={s.reviewForm}>
      <strong>How was your gift?</strong>
      <Stars value={rating} onChange={setRating} size={28} />
      <textarea className={s.reviewText} value={text} onChange={(e) => setText(e.target.value.slice(0, 200))} rows={2} placeholder="Say a few words (optional)" aria-label="Review" />
      <small className={s.fine}>{text.length}/200 · Your Santa sees stars and words, never your name.</small>
      <InlineError error={send.error} />
      <Button variant="gold" onClick={() => send.mutate()} disabled={rating === 0 || send.isPending} loading={send.isPending}>
        Post review
      </Button>
    </div>
  );
}

/** Santa: the optional Amazon link for the gift, with a one-tap edit. */
export function AmazonLink({ eventId, url }: { eventId: string; url?: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(url ?? '');
  const save = useMutation({
    mutationFn: (v: string | null) => call(api.setOrderLink(eventId, v)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.match(eventId) });
      setEditing(false);
    },
  });
  if (!editing) {
    return (
      <div className={s.linkRow}>
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={s.amazonLink}>
            <ExternalLink size={14} /> View on Amazon
          </a>
        ) : (
          <span className={s.muted}>No Amazon link added</span>
        )}
        <button className={s.textBtn} onClick={() => setEditing(true)}>
          <Pencil size={13} /> {url ? 'Change' : 'Add link'}
        </button>
      </div>
    );
  }
  return (
    <div className={s.linkEdit}>
      <input className={s.linkInput} type="url" inputMode="url" placeholder="https://www.amazon.in/dp/…" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Amazon product link" />
      <InlineError error={save.error} />
      <div className={s.linkActions}>
        <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
        {url && (
          <Button variant="ghost" size="sm" onClick={() => save.mutate(null)} disabled={save.isPending}>Remove</Button>
        )}
        <Button variant="gold" size="sm" onClick={() => save.mutate(value.trim())} loading={save.isPending} disabled={save.isPending || !value.trim()}>Save</Button>
      </div>
    </div>
  );
}

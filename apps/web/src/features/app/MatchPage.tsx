import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Clapperboard, ExternalLink, Gift, Heart, ShoppingBag, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import { api, call, ApiError, keys, POLL_MS } from '../../services/api';
import { Badge, Button, Card, CardTitle, DayCountdown, Empty, ErrorState, Loading, Page } from '../../components/app/ui';
import { inr } from '../../utils/dates';
import { useEventCtx } from './EventLayout';
import { OrderTracker, ReviewView } from './OrderExtras';
import { ProductCard } from './ProductCard';
import s from './screens.module.css';

const ease = [0.22, 1, 0.36, 1] as const;

function Ideas({ eventId }: { eventId: string }) {
  const ideas = useQuery({ queryKey: keys.suggestions(eventId), queryFn: () => call(api.suggestions(eventId)), staleTime: 5 * 60_000 });
  return (
    <Card className="span-all">
      <CardTitle icon={<Sparkles size={18} />} aside={<Badge>AI picks</Badge>}>Gift ideas for them</CardTitle>
      {ideas.isLoading ? (
        <Loading rows={3} label="Thinking of ideas…" />
      ) : ideas.error ? (
        <ErrorState error={ideas.error} onRetry={() => ideas.refetch()} />
      ) : !ideas.data?.ideas.length ? (
        <Empty title="No ideas right now">Have a look around the shop instead.</Empty>
      ) : (
        <div className={s.productGrid}>
          {ideas.data.ideas.map((idea) => (
            <ProductCard key={idea.product.productId} product={idea.product} note={idea.why} footer={<Button to={`../shop?pick=${idea.product.productId}`} variant="ghost" size="sm">Choose this</Button>} />
          ))}
        </div>
      )}
    </Card>
  );
}

/** Screen 7: who I'm gifting (nickname only), their tastes, ideas and my order. */
export default function MatchPage() {
  const { event } = useEventCtx();
  const id = event.eventId;
  const match = useQuery({ queryKey: keys.match(id), queryFn: () => call(api.match(id)), refetchInterval: POLL_MS });

  if (match.isLoading) return <Page><Loading rows={6} /></Page>;
  if (match.error) {
    if (match.error instanceof ApiError && match.error.code === 'NOT_DRAWN') {
      return (
        <Page>
          <Card>
            <Empty icon={<Gift size={22} />} title="Names aren’t drawn yet">We’ll let you know the moment you get your match.</Empty>
          </Card>
        </Page>
      );
    }
    return <Page><ErrorState error={match.error} onRetry={() => match.refetch()} /></Page>;
  }

  const m = match.data!;
  const r = m.receiver;
  const order = m.myOrder;

  return (
    <Page columns eyebrow="Your match" title="You’re Secret Santa for…">
      <motion.div className={`${s.matchCard} span-all`} initial={{ rotateX: 70, opacity: 0, y: 20 }} animate={{ rotateX: 0, opacity: 1, y: 0 }} transition={{ duration: 1, ease }}>
        <span className={s.matchRibbon} aria-hidden />
        <span className={s.nameCardTop}>🎁 Your receiver</span>
        <strong>{r.nickname}</strong>
        <span className={s.nameCardFoot}>Budget {inr(m.budgetInr)} · delivery included</span>
      </motion.div>

      {order ? (
        <Card tone="gold">
          <CardTitle icon={<Gift size={18} />} aside={order.status === 'CANCELLED' ? <Badge tone="warn">Cancelled</Badge> : undefined}>Your gift</CardTitle>
          <ProductCard product={order.product} compact />
          <p className={s.price}>Price {inr(order.product.priceInr)} · delivery included</p>
          {order.status !== 'CANCELLED' && <OrderTracker steps={order.tracker} />}
          {order.amazonUrl && (
            <a href={order.amazonUrl} target="_blank" rel="noopener noreferrer nofollow" className={s.amazonLink}>
              <ExternalLink size={14} /> View on Amazon
            </a>
          )}
          {order.review && (
            <>
              <strong className={s.reviewHead}>Their review</strong>
              <ReviewView review={order.review} />
            </>
          )}
          <p className={s.fine}>Your receiver only sees “on its way” once it’s packed, and never who sent it.</p>
          <Button to="../delivery" variant="ghost" icon={<Clapperboard size={16} />}>Watch Santa’s delivery</Button>
        </Card>
      ) : (
        m.orderBy && (
          <Card>
            <DayCountdown day={m.orderBy} label="Order by" />
            <Button to="../shop" variant="gold" icon={<ShoppingBag size={18} />}>Choose a gift</Button>
          </Card>
        )
      )}

      <Card>
        <CardTitle icon={<ThumbsUp size={18} />}>They love</CardTitle>
        <div className={s.tasteChips}>{r.likes.map((x) => <span key={x} className={s.like}>{x}</span>)}</div>
        <CardTitle icon={<ThumbsDown size={18} />}>Please avoid</CardTitle>
        <div className={s.tasteChips}>{r.dislikes.map((x) => <span key={x} className={s.dislike}>{x}</span>)}</div>
        {r.interestTags.length > 0 && (
          <>
            <CardTitle icon={<Heart size={18} />}>Interests</CardTitle>
            <div className={s.tasteChips}>{r.interestTags.map((x) => <span key={x}>#{x}</span>)}</div>
          </>
        )}
      </Card>

      <Card>
        <CardTitle icon={<Heart size={18} />}>Their wishlist</CardTitle>
        {r.wishlist.length === 0 ? (
          <Empty title="No wishlist">They left it up to you. The ideas below can help.</Empty>
        ) : (
          <div className={s.productGrid}>
            {r.wishlist.map((p) => {
              const over = p.priceInr > m.budgetInr;
              return (
                <ProductCard
                  key={p.productId}
                  product={p}
                  note={over ? 'Over your budget' : undefined}
                  footer={!order && !over ? <Button to={`../shop?pick=${p.productId}`} variant="ghost" size="sm">Choose this</Button> : undefined}
                />
              );
            })}
          </div>
        )}
      </Card>

      {!order && <Ideas eventId={id} />}

      <p className={`${s.fine} span-all`}>In Chats you can send {r.nickname} quick chats and teasers. They’ll never know it’s you.</p>
    </Page>
  );
}

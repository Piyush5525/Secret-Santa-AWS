import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowUpDown, Gift, Link2, Send, ShoppingBag } from 'lucide-react';
import { api, call, ApiError, productPhoto, keys, queryClient, useConstants } from '../../services/api';
import { Button, Card, Empty, ErrorState, InlineError, Loading, Modal, Page } from '../../components/app/ui';
import { inr } from '../../utils/dates';
import { useEventCtx } from './EventLayout';
import { CategoryTabs, ProductCard } from './ProductCard';
import s from './screens.module.css';

/** Screen 8: the gift shop (only products in budget), confirm, send. */
export default function ShopPage() {
  const { event } = useEventCtx();
  const id = event.eventId;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const constants = useConstants();
  const match = useQuery({ queryKey: keys.match(id), queryFn: () => call(api.match(id)) });
  const shop = useQuery({ queryKey: keys.myCatalog(id), queryFn: () => call(api.myCatalog(id)) });
  const [cat, setCat] = useState('All');
  const [desc, setDesc] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [link, setLink] = useState('');

  const products = useMemo(() => shop.data?.products ?? [], [shop.data]);
  useEffect(() => {
    const want = params.get('pick');
    if (want && products.some((p) => p.productId === want)) setPick(want);
  }, [params, products]);

  const order = useMutation({
    mutationFn: (productId: string) => call(api.placeOrder(id, productId, link.trim() || undefined)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.match(id) });
      navigate(`/app/e/${id}/delivery`);
    },
  });

  const shown = useMemo(() => {
    const list = cat === 'All' ? products : products.filter((p) => p.category === cat);
    return [...list].sort((a, b) => (desc ? b.priceInr - a.priceInr : a.priceInr - b.priceInr));
  }, [products, cat, desc]);

  const groups = useMemo(() => {
    const by = new Map<string, typeof shown>();
    for (const p of shown) by.set(p.category, [...(by.get(p.category) ?? []), p]);
    return [...by.entries()];
  }, [shown]);

  if (match.data?.myOrder) return <Navigate to="../match" replace />;
  if (match.isLoading || shop.isLoading) return <Page><Loading rows={6} /></Page>;
  if (match.error || shop.error) return <Page><ErrorState error={match.error ?? shop.error} onRetry={() => { match.refetch(); shop.refetch(); }} /></Page>;

  const m = match.data!;
  const chosen = products.find((p) => p.productId === pick);
  const wish = new Set(m.receiver.wishlist.map((p) => p.productId));
  const cats = constants.data?.categories.filter((c) => products.some((p) => p.category === c)) ?? [];
  const taken = order.error instanceof ApiError && order.error.code === 'ALREADY_ORDERED';

  return (
    <Page eyebrow="Gift shop" title={`A gift for ${m.receiver.nickname}`} lead={`Everything here fits your ${inr(m.budgetInr)} budget and ships free. Wrapped by our elves.`}>
      <div className={s.shopBar}>
        <CategoryTabs categories={cats} value={cat} onChange={setCat} />
        <button className={s.textBtn} onClick={() => setDesc((d) => !d)}>
          <ArrowUpDown size={14} /> Price {desc ? 'high to low' : 'low to high'}
        </button>
      </div>

      {shown.length === 0 ? (
        <Card>
          <Empty icon={<ShoppingBag size={22} />} title="Nothing here">Try another category.</Empty>
        </Card>
      ) : (
        <div className={s.catSection}>
          {groups.map(([category, items]) => (
            <section key={category} aria-label={category}>
              {cat === 'All' && (
                <h3 className={s.catHead}>
                  {category} <small>{items.length} gifts</small>
                </h3>
              )}
              <div className={s.productGridCompact}>
                {items.map((p) => (
                  <ProductCard
                    key={p.productId}
                    product={p}
                    selected={pick === p.productId}
                    onSelect={() => setPick(p.productId)}
                    note={wish.has(p.productId) ? '♥ Wishlist' : m.receiver.likes.includes(p.category) ? 'They love this' : undefined}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal
        open={!!chosen}
        onClose={() => {
          setPick(null);
          order.reset();
        }}
        title="Send this gift?"
        actions={
          taken ? (
            <Button to="../match" variant="gold">See my order</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setPick(null)}>Keep looking</Button>
              <Button variant="gold" icon={<Send size={16} />} onClick={() => chosen && order.mutate(chosen.productId)} loading={order.isPending} disabled={order.isPending}>
                {order.isPending ? 'Sending…' : 'Send gift'}
              </Button>
            </>
          )
        }
      >
        {chosen && (
          <div className={s.confirm}>
            <img src={productPhoto(chosen)} alt="" />
            <div>
              <strong>{chosen.title}</strong>
              <span>
                {chosen.category} · {inr(chosen.priceInr)}
              </span>
              <span>
                <Gift size={13} /> To {m.receiver.nickname}, wrapped and delivered by {new Date(`${event.giftDay}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' })}
              </span>
            </div>
          </div>
        )}
        <label className={s.linkLabel}>
          <span><Link2 size={13} /> Amazon link (optional)</span>
          <input className={s.linkInput} type="url" inputMode="url" placeholder="https://www.amazon.in/dp/…" value={link} onChange={(e) => setLink(e.target.value)} />
          <small className={s.fine}>Paste the product page so you can find it again. You can change it later.</small>
        </label>
        <p>You can only send one gift, and it can’t be changed afterwards. We ship it to their address; you never see it.</p>
        <InlineError error={order.error} />
      </Modal>
    </Page>
  );
}

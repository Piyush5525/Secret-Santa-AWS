import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Link2, PackagePlus, Send } from 'lucide-react';
import { normalizeAmazonUrl, type ProductDto } from '@sss/shared';
import { api, call, keys, queryClient } from '../../services/api';
import { Button, Card, CardTitle, InlineError, Modal } from '../../components/app/ui';
import { inr } from '../../utils/dates';
import { ProductCard } from './ProductCard';
import s from './screens.module.css';

/**
 * A gift that is not in the catalogue: paste an Amazon share link, name it, set the price and the
 * closest category, and see it as a product card before sending. The same budget and "please avoid"
 * rules apply as for catalogue gifts.
 */
export function CustomGift({ eventId, receiverName, budget, dislikes, categories, giftDay }: { eventId: string; receiverName: string; budget: number; dislikes: string[]; categories: string[]; giftDay: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const options = categories.filter((c) => !dislikes.includes(c));
  const [category, setCategory] = useState('');

  const priceN = Number(price);
  const linkOk = normalizeAmazonUrl(link.trim()) !== null;
  const priceOk = Number.isInteger(priceN) && priceN >= 1;
  const over = priceOk && priceN > budget;
  const ready = linkOk && title.trim().length >= 3 && priceOk && !over && !!(category || options[0]);
  const cat = category || options[0] || '';

  const send = useMutation({
    mutationFn: () => call(api.placeCustomOrder(eventId, { amazonUrl: link.trim(), title: title.trim(), priceInr: priceN, category: cat })),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.match(eventId) });
      navigate(`/app/e/${eventId}/delivery`);
    },
  });

  const preview = {
    productId: 'custom-preview',
    title: title.trim() || 'Your gift',
    category: (cat || 'Handmade') as ProductDto['category'],
    priceInr: priceOk ? priceN : 0,
    imageUrl: '',
    tags: [],
  };

  return (
    <>
      <Card>
        <CardTitle icon={<PackagePlus size={18} />}>Not in the list?</CardTitle>
        <p className={s.muted}>Found something on Amazon? Paste its share link and send it as your gift.</p>
        <Button variant="ghost" onClick={() => setOpen(true)} icon={<Link2 size={16} />}>Add a gift from Amazon</Button>
      </Card>

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          send.reset();
        }}
        title="Gift from Amazon"
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="gold" icon={<Send size={16} />} onClick={() => send.mutate()} loading={send.isPending} disabled={!ready || send.isPending}>
              {send.isPending ? 'Sending…' : 'Send gift'}
            </Button>
          </>
        }
      >
        <div className={s.customForm}>
          <label>
            <span>Amazon share link</span>
            <input className={s.linkInput} type="url" inputMode="url" placeholder="https://www.amazon.in/dp/…" value={link} onChange={(e) => setLink(e.target.value)} />
            {link && !linkOk && <small className={s.fieldErr}>That doesn’t look like an Amazon link.</small>}
          </label>
          <label>
            <span>Gift name</span>
            <input className={s.linkInput} maxLength={80} placeholder="e.g. Desk lamp" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className={s.customRow}>
            <label>
              <span>Price (₹)</span>
              <input className={s.linkInput} inputMode="numeric" placeholder="799" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            </label>
            <label>
              <span>Closest category</span>
              <select className={s.linkInput} value={cat} onChange={(e) => setCategory(e.target.value)}>
                {options.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>
          {over && <small className={s.fieldErr}>That’s over the {inr(budget)} budget.</small>}
          {(title || priceOk) && (
            <div className={s.customPreview}>
              <ProductCard product={preview as ProductDto} compact note={linkOk ? 'From Amazon' : undefined} />
            </div>
          )}
          <small className={s.fine}>For {receiverName}, delivered by {new Date(`${giftDay}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' })}. One gift only, and it can’t be changed afterwards.</small>
          <InlineError error={send.error} />
        </div>
      </Modal>
    </>
  );
}

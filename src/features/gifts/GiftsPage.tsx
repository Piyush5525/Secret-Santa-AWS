import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Coffee, BookOpen, Headphones, Flower2, Camera, Shirt, Flame, Puzzle, Check, Heart, Sparkles, AlertTriangle, Gift } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { BlurWords } from '../../components/ui/Reveal';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { currency } from '../../data/landing';
import styles from './GiftsPage.module.css';

const ICONS = { coffee: Coffee, book: BookOpen, headphones: Headphones, flower: Flower2, camera: Camera, shirt: Shirt, candle: Flame, puzzle: Puzzle, gift: Gift };
interface LiveProduct {
  productId: string;
  title: string;
  priceInr: number;
  imageUrl: string;
}
interface LiveGift {
  id: string;
  name: string;
  price: number;
  tone: 'red' | 'green' | 'gold' | 'cream';
  icon: keyof typeof ICONS;
  fromWishlist: boolean;
  why: string;
  imageUrl: string;
}
const FILTERS = ['All gifts', 'From their wishlist', 'Within budget'] as const;
const ease = [0.22, 1, 0.36, 1] as const;
const money = (n: number) => `${currency}${n.toLocaleString('en-IN')}`;

/** Gift discovery: pick a gift for your recipient, confirm it, and Santa's delivery film begins. */
export default function GiftsPage() {
  const { eventId = 'demo' } = useParams();
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All gifts');
  const [selected, setSelected] = useState<LiveGift | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recipientAlias, setRecipientAlias] = useState('Mystery Reindeer');
  const [giftBudget, setGiftBudget] = useState(1500);
  const [giftOptions, setGiftOptions] = useState<LiveGift[]>([]);

  useEffect(() => {
    if (!token || eventId === 'demo') {
      setLoading(false);
      setError(token ? 'Choose a real event before ordering gifts.' : 'Sign in to load this event’s gifts.');
      return;
    }
    void Promise.all([api.match(eventId), api.suggestions(eventId)]).then(([match, suggestions]) => {
      setLoading(false);
      if (!match.ok) {
        setError((match.body as { error?: { message?: string } }).error?.message ?? 'Could not load the recipient.');
        return;
      }
      const matchBody = match.body as {
        receiver: { nickname: string; wishlist: Array<{ productId: string }> };
        budgetInr: number;
      };
      const wishlistIds = new Set(matchBody.receiver.wishlist.map((product) => product.productId));
      setRecipientAlias(matchBody.receiver.nickname);
      setGiftBudget(matchBody.budgetInr);
      const ideas = (suggestions.body as { ideas?: Array<{ product: LiveProduct; why: string }> }).ideas ?? [];
      setGiftOptions(
        ideas.map(({ product, why }) => ({
          id: product.productId,
          name: product.title,
          price: product.priceInr,
          tone: 'gold',
          icon: 'gift',
          fromWishlist: wishlistIds.has(product.productId),
          why,
          imageUrl: product.imageUrl,
        })),
      );
      if (ideas.length === 0) setError('No gift suggestions are available yet.');
    });
  }, [eventId, token]);

  const list = useMemo(
    () =>
      giftOptions.filter((g) =>
        filter === 'From their wishlist' ? g.fromWishlist : filter === 'Within budget' ? g.price <= giftBudget : true,
      ),
    [filter],
  );

  const confirm = async () => {
    if (!selected) return;
    if (eventId !== 'demo') {
      setConfirming(false);
      setError('');
      const result = await api.placeOrder(eventId, selected.id);
      if (!result.ok) {
        setError((result.body as { error?: { message?: string } }).error?.message ?? 'Could not place the order.');
        return;
      }
    }
    setConfirming(false);
    navigate(`/delivery/${selected.id}?event=${eventId}`);
  };

  return (
    <main className={styles.page}>
      <div className="container">
        <header className={styles.head}>
          <span className="eyebrow">Gift discovery · The Winter Cabin Crew</span>
          <h1>
            <BlurWords text={`Find the perfect gift for ${recipientAlias}`} />
          </h1>
          <div className={styles.meta}>
            <span className={styles.chip}>Budget {money(giftBudget)}</span>
            <span className={styles.chip}>Live event catalog</span>
          </div>
          <div className={styles.filters} role="tablist" aria-label="Filter gifts">
            {FILTERS.map((f) => (
              <button key={f} role="tab" aria-selected={filter === f} className={styles.filter} onClick={() => setFilter(f)}>
                {filter === f && <motion.span layoutId="filter-pill" className={styles.pill} transition={{ duration: 0.45, ease }} />}
                <span>{f}</span>
              </button>
            ))}
          </div>
        </header>

        {loading && (
          <p className={styles.mock}>Loading live gift suggestions…</p>
        )}
        {!loading && error && (
          <p className={styles.warn}>{error}</p>
        )}

        <motion.ul layout className={styles.grid}>
          <AnimatePresence mode="popLayout">
            {list.map((g, i) => {
              const Icon = ICONS[g.icon];
              const over = g.price > giftBudget;
              const isSel = selected?.id === g.id;
              return (
                <motion.li
                  layout
                  key={g.id}
                  initial={{ opacity: 0, y: 30, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.55, ease, delay: i * 0.04 }}
                >
                  <button className={`${styles.card} ${isSel ? styles.selected : ''}`} onClick={() => setSelected(g)} aria-pressed={isSel}>
                    <div className={`${styles.tile} ${styles[`tone_${g.tone}`]}`}>
                      <Icon strokeWidth={1.1} />
                      {g.fromWishlist && (
                        <span className={styles.badge}>
                          <Heart size={12} /> Wishlist
                        </span>
                      )}
                      <AnimatePresence>
                        {isSel && (
                          <motion.span className={styles.check} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
                            <Check size={18} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <div className={styles.body}>
                      <h3>{g.name}</h3>
                      <p className={styles.why}>
                        {over ? <AlertTriangle size={14} /> : <Sparkles size={14} />} {g.why}
                      </p>
                      <strong className={over ? styles.over : undefined}>{money(g.price)}</strong>
                    </div>
                  </button>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ul>
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div className={styles.tray} initial={{ y: 120 }} animate={{ y: 0 }} exit={{ y: 120 }} transition={{ duration: 0.5, ease }}>
            <div className={`container ${styles.trayInner}`}>
              <div>
                <span className={styles.trayLabel}>Your choice</span>
                <strong>{selected.name}</strong> · {money(selected.price)}
              </div>
              <Button variant="gold" icon={<Gift />} onClick={() => setConfirming(true)}>
                Confirm Gift
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirming && selected && (
          <motion.div className={styles.backdrop} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirming(false)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              className={styles.dialog}
              initial={{ y: 40, scale: 0.96, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ duration: 0.45, ease }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="confirm-title">Send this gift with Santa?</h2>
              <p>
                <strong>{selected.name}</strong> for {recipientAlias}, {money(selected.price)}.
              </p>
              {selected.price > giftBudget && (
                <p className={styles.warn}>
                  <AlertTriangle size={16} /> This is {money(selected.price - giftBudget)} over the circle’s budget.
                </p>
              )}
              <p className={styles.small}>Once confirmed, Santa takes it from here. You’ll watch its journey to the doorstep.</p>
              <div className={styles.dialogActions}>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  Keep looking
                </Button>
                <Button variant="gold" icon={<Gift />} onClick={confirm} autoFocus>
                  Confirm and send
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

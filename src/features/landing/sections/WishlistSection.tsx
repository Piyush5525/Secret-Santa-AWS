import { useRef } from 'react';
import { useScroll } from 'framer-motion';
import { Coffee, BookOpen, Headphones, Flower2, Camera, Shirt, Heart, Star, Sparkles } from 'lucide-react';
import { StickyCard } from '../../../components/skiper/StickyCardStack';
import { LinePath } from '../../../components/skiper/LinePath';
import { BlurWords, Rise } from '../../../components/ui/Reveal';
import { wishlistPreviews, currency, type WishlistPreview } from '../../../data/landing';
import styles from '../Landing.module.css';

const ICONS = { coffee: Coffee, book: BookOpen, headphones: Headphones, flower: Flower2, camera: Camera, shirt: Shirt };

function WishCard({ item }: { item: WishlistPreview }) {
  const Icon = ICONS[item.icon];
  return (
    <article className={styles.wishCard}>
      <div className={`${styles.wishImage} ${styles[`tone_${item.tone}`]}`}>
        <Icon strokeWidth={1.1} />
        <span className={styles.priority}>
          {item.priority === 'Dream gift' ? <Star size={12} /> : <Heart size={12} />}
          {item.priority}
        </span>
      </div>
      <div className={styles.wishBody}>
        <span className={styles.wishOwner}>On {item.owner}’s list</span>
        <h3>{item.name}</h3>
        <p className={styles.wishNote}>
          <Sparkles size={14} /> {item.note}
        </p>
        <strong className={styles.wishPrice}>
          {currency}
          {item.price.toLocaleString('en-IN')}
        </strong>
      </div>
    </article>
  );
}

/**
 * Section 5 — wishlists. A sticky heading on the left; on the right the cards
 * stack and recede as you scroll (Skiper UI card stack) while a gold ribbon
 * draws itself behind them (Skiper UI SVG follow scroll).
 */
export function WishlistSection() {
  const stack = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  const { scrollYProgress: stackProgress } = useScroll({ target: stack, offset: ['start start', 'end end'] });
  const { scrollYProgress: ribbonProgress } = useScroll({ target: section, offset: ['start end', 'end end'] });

  return (
    <section data-chapter="5" id="wishlists" ref={section} className={styles.wishSection} aria-labelledby="wish-title">
      <LinePath progress={ribbonProgress} style={{ position: 'absolute', inset: '8% -10% 0 -10%', width: '120%', height: '92%', opacity: 0.45 }} />

      <div className={`container ${styles.wishLayout}`}>
        <header className={styles.wishHead}>
          <Rise>
            <span className="eyebrow">Chapter four · Wishlists</span>
          </Rise>
          <h2 id="wish-title">
            <BlurWords text="Because the best surprises are" />{' '}
            <em className="display-italic">
              <BlurWords text="thoughtful ones." delay={0.3} />
            </em>
          </h2>
          <Rise delay={0.2}>
            <p className="lead">
              Everyone shares what they love, what they’d rather not get, and a few dream gifts. Your Santa sees just enough to get it right.
            </p>
          </Rise>
          <Rise delay={0.3}>
            <p className={styles.mockNote}>Example wishlists, shown for illustration.</p>
          </Rise>
        </header>

        <div ref={stack} className={styles.wishStack}>
          {wishlistPreviews.map((w, i) => (
            <StickyCard key={w.id} i={i} total={wishlistPreviews.length} progress={stackProgress} topOffset={120} step={18}>
              <WishCard item={w} />
            </StickyCard>
          ))}
        </div>
      </div>
    </section>
  );
}

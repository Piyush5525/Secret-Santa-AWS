import { useRef } from 'react';
import { useScroll } from 'framer-motion';
import { Snowflake, Gift, TreePine, Star, Bell, Candy, Mail, Sparkles, Heart } from 'lucide-react';
import { CharacterV1, CharacterV3, Bracket } from '../../../components/skiper/ScrollCharacters';
import styles from '../Landing.module.css';

const LINE = 'Draw · Wish · Surprise';
const ICONS = [Snowflake, Gift, TreePine, Star, Bell, Candy, Mail, Sparkles, Heart];

/**
 * Interlude between chapters — Skiper UI "Text Scroll animation": scattered,
 * tilted letters and ornaments fall into line as the section reaches centre.
 */
export function InterludeSection() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref });
  const chars = LINE.split('');
  const center = Math.floor(chars.length / 2);
  const iconCenter = Math.floor(ICONS.length / 2);

  return (
    <section data-chapter="4" id="interlude" ref={ref} className={styles.interlude} aria-label="Draw, wish, surprise">
      <div className={styles.interludeInner}>
        <p className={styles.interludeCaption}>
          <Bracket height={44} />
          <span>three little rituals, one unforgettable surprise</span>
          <Bracket height={44} flip />
        </p>
        <div className={styles.interludeLine} style={{ perspective: '500px' }} aria-hidden>
          {chars.map((c, i) => (
            <CharacterV1 key={i} char={c} index={i} centerIndex={center} progress={scrollYProgress} />
          ))}
        </div>
        <div className={styles.interludeIcons} aria-hidden>
          {ICONS.map((Icon, i) => (
            <CharacterV3 key={i} index={i} centerIndex={iconCenter} progress={scrollYProgress}>
              <span className={styles.ornamentIcon}>
                <Icon size={26} strokeWidth={1.4} />
              </span>
            </CharacterV3>
          ))}
        </div>
      </div>
    </section>
  );
}

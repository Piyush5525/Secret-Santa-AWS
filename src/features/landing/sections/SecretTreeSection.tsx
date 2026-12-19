import { useRef } from 'react';
import { Mail, Star, Tag, Candy, Circle, TreePine } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useScrollScene } from '../../../hooks/useScrollScene';
import { treeMessages } from '../../../data/landing';
import type { OrnamentKind } from '../../../three/types';
import styles from '../Landing.module.css';

const KIND_ICON: Record<OrnamentKind, typeof Mail> = { envelope: Mail, star: Star, tag: Tag, candy: Candy, bauble: Circle };

/**
 * Section 6 — pinned. Each anonymous message lands as a new ornament on the
 * tree and as a sticker beside it, in step with scroll.
 */
export function SecretTreeSection() {
  const root = useRef<HTMLElement>(null);
  useScrollScene(root, {
    chapter: 'tree',
    length: '+=240%',
    reducedValue: 1,
    build: (tl, q) => {
      treeMessages.forEach((m) => {
        tl.from(q(`[data-msg="${m.id}"]`), { opacity: 0, x: 40, rotate: 4, scale: 0.94, filter: 'blur(6px)', duration: 0.06, ease: 'back.out(1.6)' }, m.appearAt);
      });
      tl.from(q('[data-anim="tree-cta"]'), { opacity: 0, y: 20, duration: 0.06 }, 0.9);
    },
  });

  return (
    <section data-chapter="6" id="secret-tree" ref={root} className={styles.pinned} aria-labelledby="tree-title">
            <div className={styles.sideShadeRight} aria-hidden />

      <div className={`container ${styles.treeContent}`}>
        <div className={styles.treePanel}>
          <span className="eyebrow">Chapter five · The Secret Tree</span>
          <h2 id="tree-title">
            Some secrets are better shared <em className="display-italic">anonymously.</em>
          </h2>
          <ul className={styles.messages} aria-label="Example anonymous messages">
            {treeMessages.map((m) => {
              const Icon = KIND_ICON[m.kind];
              return (
                <li key={m.id} data-msg={m.id} className={`${styles.message} ${styles[`msg_${m.kind}`]}`}>
                  <span className={styles.msgIcon}>
                    <Icon size={14} />
                  </span>
                  <div>
                    <div className={styles.msgMeta}>
                      <strong>{m.sender}</strong>
                      <span>{m.label}</span>
                    </div>
                    <p>{m.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <div data-anim="tree-cta">
            <Button to="/signup" variant="gold" icon={<TreePine />}>
              Discover the Secret Tree
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import type { ProductDto } from '@sss/shared';
import { productPhoto } from '../../services/api';
import { useWheelScrollX } from '../../hooks/useWheelScrollX';
import { inr } from '../../utils/dates';
import s from './screens.module.css';

export function ProductCard({ product, selected, onSelect, disabled, footer, note, compact }: { product: ProductDto; selected?: boolean; onSelect?: () => void; disabled?: boolean; footer?: ReactNode; note?: ReactNode; compact?: boolean }) {
  const body = (
    <>
      <span className={s.productImg}>
        <img src={productPhoto(product)} alt="" loading="lazy" />
        {selected && (
          <motion.span className={s.productTick} initial={{ scale: 0 }} animate={{ scale: 1 }}>
            <Check size={14} />
          </motion.span>
        )}
      </span>
      <span className={s.productBody}>
        <strong>{product.title}</strong>
        <span className={s.productMeta}>
          {product.category} · {inr(product.priceInr)}
        </span>
        {note && <span className={s.productNote}>{note}</span>}
      </span>
    </>
  );
  return (
    <div className={`${s.product} ${selected ? s.productOn : ''} ${compact ? s.productCompact : ''}`}>
      {onSelect ? (
        <button type="button" className={s.productBtn} onClick={onSelect} disabled={disabled} aria-pressed={selected}>
          {body}
        </button>
      ) : (
        <div className={s.productBtn}>{body}</div>
      )}
      {footer && <div className={s.productFoot}>{footer}</div>}
    </div>
  );
}

/** Category filter pills for product grids. */
export function CategoryTabs({ categories, value, onChange, all = true }: { categories: string[]; value: string; onChange: (c: string) => void; all?: boolean }) {
  const strip = useWheelScrollX<HTMLDivElement>();
  return (
    <div ref={strip} data-lenis-prevent className={s.catTabs} role="tablist" aria-label="Categories">
      {(all ? ['All', ...categories] : categories).map((c) => (
        <button key={c} type="button" role="tab" aria-selected={value === c} className={`${s.catTab} ${value === c ? s.catTabOn : ''}`} onClick={() => onChange(c)}>
          {c}
        </button>
      ))}
    </div>
  );
}

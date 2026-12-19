import { Link } from 'react-router-dom';

/** Wordmark with a small gift-tag mark. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" aria-label="Secret Santa, Sorted — home" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.7rem' }}>
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden>
        <defs>
          <linearGradient id="logo-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#E9CD94" />
            <stop offset="1" stopColor="#A9834B" />
          </linearGradient>
        </defs>
        <rect x="5" y="12" width="24" height="18" rx="2.5" fill="#B52F35" />
        <rect x="3.5" y="8.5" width="27" height="6" rx="2" fill="#C93A40" />
        <rect x="15" y="8.5" width="4" height="21.5" fill="url(#logo-gold)" />
        <path d="M17 8.5c-2.5-5-8-5.5-8-2.2 0 2.6 4.6 2.6 8 2.2Zm0 0c2.5-5 8-5.5 8-2.2 0 2.6-4.6 2.6-8 2.2Z" fill="none" stroke="url(#logo-gold)" strokeWidth="1.8" />
      </svg>
      {!compact && (
        <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', fontWeight: 600, color: 'var(--c-cream)', letterSpacing: '0.005em', lineHeight: 1 }}>
          Secret Santa, <em style={{ color: 'var(--c-gold-bright)', fontWeight: 500 }}>Sorted</em>
        </span>
      )}
    </Link>
  );
}

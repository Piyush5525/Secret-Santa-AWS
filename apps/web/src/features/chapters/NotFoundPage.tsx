import { Home } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export default function NotFoundPage() {
  return (
    <main style={{ minHeight: '80vh', display: 'grid', placeItems: 'center', padding: 'calc(var(--nav-height) + 2rem) var(--gutter) 4rem', textAlign: 'center' }}>
      <div style={{ display: 'grid', gap: '1.25rem', justifyItems: 'center', maxWidth: '36rem' }}>
        <span className="eyebrow">404</span>
        <h1>This page wandered off into the snow.</h1>
        <p className="lead">Even the reindeer couldn’t find it. Let’s get you back to the warm part of the story.</p>
        <Button to="/" variant="gold" icon={<Home />}>
          Back home
        </Button>
      </div>
    </main>
  );
}

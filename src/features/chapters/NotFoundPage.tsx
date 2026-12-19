import { Home } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import styles from './ChapterPage.module.css';

export default function NotFoundPage() {
  return (
    <main className={`${styles.page} grain`}>
      <div className={`container ${styles.inner}`}>
        <span className="eyebrow">404</span>
        <h1>This page wandered off into the snow.</h1>
        <p className="lead">Even the reindeer couldn’t find it. Let’s get you back to the warm part of the story.</p>
        <div className={styles.actions}>
          <Button to="/" variant="gold" icon={<Home />}>
            Back home
          </Button>
        </div>
      </div>
    </main>
  );
}

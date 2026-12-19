import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bloom, Vignette } from '@react-three/postprocessing';
import { WebGLBoundary } from '../../three/components/WebGLBoundary';
import { SafeEffectComposer } from '../../three/components/SafeEffectComposer';
import { AnimatePresence, motion } from 'framer-motion';
import * as THREE from 'three';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Volume2, VolumeX, SkipForward, RotateCcw, ArrowLeft, Pause, Play, Bell, Gift } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useExperienceStore } from '../../stores/experienceStore';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { SCENES, FILM_LENGTH } from '../../three/delivery/timeline';
import { useQuery } from '@tanstack/react-query';
import { api, call, keys } from '../../services/api';
import { useSession } from '../../stores/session';
import { unlockAudio } from '../../utils/sound';
import styles from './DeliveryPage.module.css';

const DeliveryFilm = lazy(() => import('../../three/delivery/DeliveryFilm'));
const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Santa's delivery — a full-screen, ~1 minute celebration that plays after a
 * gift is confirmed. This is a simulated film, not courier tracking: real
 * delivery status lives separately in the event.
 */
export default function DeliveryPage() {
  const { eventId = '' } = useParams();
  const [search] = useSearchParams();
  // ?t=NN starts the film at NN seconds and ?pause=1 holds it there (QA / sharing a scene).
  const seek = Math.min(FILM_LENGTH, Math.max(0, Number(search.get('t')) || 0));
  // The film celebrates the Santa's own order: their gift and their receiver's nickname.
  const match = useQuery({ queryKey: keys.match(eventId), queryFn: () => call(api.match(eventId)), enabled: !!eventId && useSession.getState().token !== null });
  const recipientAlias = match.data?.receiver.nickname ?? 'your receiver';
  const back = eventId ? `/app/e/${eventId}/match` : '/';
  const reduced = useReducedMotion();
  const tier = useDeviceTier();
  const muted = useExperienceStore((s) => s.muted);
  const toggleMuted = useExperienceStore((s) => s.toggleMuted);

  const [run, setRun] = useState(0); // remounts the film for Replay
  const [startAt, setStartAt] = useState(seek);
  const [scene, setScene] = useState(0);
  const [ended, setEnded] = useState(false);
  const [playing, setPlaying] = useState(search.get('pause') !== '1');
  const [forcePlay, setForcePlay] = useState(false);

  const bar = useRef<HTMLDivElement>(null);
  // Background music: the jingle-bell track at 40% volume, looped for the whole film.
  const music = useRef<HTMLAudioElement | null>(null);
  if (!music.current && typeof Audio !== 'undefined') {
    music.current = new Audio(`${import.meta.env.BASE_URL}audio/jingle-bell.mp3`);
    music.current.loop = true;
    music.current.volume = 0.4;
    music.current.preload = 'auto';
  }
  const fade = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  const showFilm = !reduced || forcePlay;

  const replay = useCallback(() => {
    setEnded(false);
    setScene(0);
    setStartAt(0);
    setPlaying(true);
    setRun((r) => r + 1);
  }, []);

  const skip = useCallback(() => {
    setStartAt(FILM_LENGTH);
    setRun((r) => r + 1);
  }, []);

  const onSound = () => {
    unlockAudio();
    // Start straight from the click so the browser allows it.
    if (muted && playing && !ended) music.current?.play().catch(() => {});
    toggleMuted();
  };

  const showing = !reduced || forcePlay;
  // Play the track only while the film runs with sound on.
  useEffect(() => {
    const a = music.current;
    if (!a) return;
    if (showing && playing && !ended && !muted) a.play().catch(() => {});
    else a.pause();
  }, [showing, playing, ended, muted]);
  // Replay and Skip start the track again from the top.
  useEffect(() => {
    if (music.current) music.current.currentTime = 0;
  }, [run]);
  useEffect(() => () => music.current?.pause(), []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') skip();
      if (ev.key === ' ' && !ended) {
        ev.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [skip, ended]);

  const giftName = match.data?.myOrder?.product.title ?? 'Your gift';
  const current = SCENES[scene];

  return (
    <main className={styles.page}>
      {showFilm ? (
        <>
          <div className={styles.canvas} aria-label={`Animated film: ${current.title}. ${current.caption}`} role="img">
            <WebGLBoundary
              key={run}
              fallback={
                <div className={styles.loading}>
                  The animated film can’t play on this device right now. Skip ahead to see your gift.
                </div>
              }
            >
            <Suspense fallback={<div className={styles.loading}>Warming up the workshop…</div>}>
              <Canvas
                key={run}
                dpr={tier === 'high' ? [1, 1.5] : [1, 1.25]}
                camera={{ position: [0, 2.7, 5.6], fov: 42, near: 0.1, far: 300 }}
                gl={{ antialias: tier !== 'low', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
                onCreated={({ gl }) => {
                  gl.debug.checkShaderErrors = import.meta.env.DEV;
                }}
              >
                <DeliveryFilm startAt={startAt} playing={playing} onScene={setScene} onEnd={() => setEnded(true)} progressBar={bar} fade={fade} ring={ring} />
                {tier !== 'low' && (
                  <SafeEffectComposer multisampling={0}>
                    <Bloom mipmapBlur intensity={0.8} luminanceThreshold={0.85} luminanceSmoothing={0.2} />
                    <Vignette eskil={false} offset={0.25} darkness={0.75} />
                  </SafeEffectComposer>
                )}
              </Canvas>
            </Suspense>
            </WebGLBoundary>
          </div>
          <div ref={fade} className={styles.fade} aria-hidden />
          <div className={styles.letterbox} aria-hidden />
          <div ref={ring} className={styles.ring} aria-hidden>
            <Bell size={22} />
            <span>Ding-dong!</span>
          </div>

          {/* Top bar */}
          <header className={styles.top}>
            <Link to={back} className={styles.brand}>
              <Gift size={18} /> Santa’s delivery
            </Link>
            <p className={styles.giftLine}>
              {giftName} <span>for {recipientAlias}</span>
            </p>
            <div className={styles.controls}>
              {!ended && (
                <button className={styles.iconBtn} onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>
                  {playing ? <Pause size={18} /> : <Play size={18} />}
                </button>
              )}
              <button className={styles.iconBtn} onClick={onSound} aria-label={muted ? 'Turn sound on' : 'Mute'} aria-pressed={!muted}>
                {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                <span className={styles.btnLabel}>{muted ? 'Sound off' : 'Sound on'}</span>
              </button>
              {!ended && (
                <button className={styles.textBtn} onClick={skip}>
                  Skip <SkipForward size={16} />
                </button>
              )}
            </div>
          </header>

          {/* Caption + progress */}
          {!ended && (
            <footer className={styles.bottom}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={scene}
                  className={styles.caption}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.7, ease }}
                >
                  <span className={styles.sceneNum}>
                    Scene {scene + 1} of {SCENES.length} · {current.title}
                  </span>
                  <p>{current.caption}</p>
                </motion.div>
              </AnimatePresence>
              <div className={styles.progress}>
                <div ref={bar} className={styles.progressFill} />
                {SCENES.map((s) => (
                  <span key={s.id} className={styles.tick} style={{ left: `${(s.start / FILM_LENGTH) * 100}%` }} />
                ))}
              </div>
            </footer>
          )}
        </>
      ) : (
        <ReducedStory giftName={giftName} onPlay={() => setForcePlay(true)} />
      )}

      <AnimatePresence>
        {ended && (
          <motion.section
            className={styles.end}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9 }}
            aria-labelledby="end-title"
          >
            <motion.div className={styles.endCard} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2, duration: 0.9, ease }}>
              <span className="eyebrow">Delivered with love</span>
              <h1 id="end-title">
                A little magic <em className="display-italic">has arrived.</em>
              </h1>
              <p className="lead">Your gift journey is complete! {giftName} is waiting on {recipientAlias}’s doorstep.</p>
              <div className={styles.endActions}>
                <Button to={back} variant="gold" icon={<ArrowLeft />}>
                  {eventId ? 'Back to my match' : 'Back home'}
                </Button>
                <Button variant="ghost" icon={<RotateCcw />} onClick={replay}>
                  Replay Animation
                </Button>
              </div>
              <p className={styles.note}>This film is a celebration. Your real order status (placed, packed, shipped, delivered) is on your match page.</p>
            </motion.div>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}

/** Reduced-motion version: the six scenes as a still storyboard. */
function ReducedStory({ giftName, onPlay }: { giftName: string; onPlay: () => void }) {
  return (
    <section className={styles.reduced} aria-labelledby="reduced-title">
      <span className="eyebrow">Santa’s delivery</span>
      <h1 id="reduced-title">{giftName} is on its way</h1>
      <ol className={styles.board}>
        {SCENES.map((s, i) => (
          <li key={s.id}>
            <span className={styles.sceneNum}>Scene {i + 1}</span>
            <strong>{s.title}</strong>
            <p>{s.caption}</p>
          </li>
        ))}
      </ol>
      <Button variant="ghost" icon={<Play />} onClick={onPlay}>
        Play the animated film anyway
      </Button>
    </section>
  );
}

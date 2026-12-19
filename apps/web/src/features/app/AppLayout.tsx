import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatedOutlet, Toaster, toast } from '../../components/app/motion';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bell, LogOut, CalendarHeart, BellOff } from 'lucide-react';
import { Logo } from '../../components/ui/Logo';
import { api, call, keys, POLL_MS, queryClient } from '../../services/api';
import { useSession, useSignedIn } from '../../stores/session';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { startSmoothScroll, stopSmoothScroll, scrollToTarget } from '../../utils/smoothScroll';
import { formatDay } from '../../utils/dates';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import s from './AppLayout.module.css';

const SnowField3D = lazy(() => import('./SnowField3D'));
const hasWebGL = (() => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
})();

/** Sends signed-out people to the sign-in page, then back here. */
export function RequireAuth() {
  const signedIn = useSignedIn();
  const location = useLocation();
  // While a page-change animation plays, this guard can still be on screen after the address has
  // already become /login. Redirecting from there would nest "/login?next=/login?next=..." forever.
  if (location.pathname === '/login') return null;
  if (!signedIn) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { data } = useQuery({
    queryKey: keys.notifications,
    queryFn: () => call(api.notifications()),
    refetchInterval: POLL_MS,
  });
  const markRead = useMutation({
    mutationFn: () => call(api.readNotifications()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.notifications }),
  });
  const list = data?.notifications ?? [];
  const unread = list.filter((n) => !n.read).length;

  // A little pop-up when something new arrives (not for what was already there on load).
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    if (seen.current === null) {
      seen.current = new Set(list.map((n) => n.notifId));
      return;
    }
    for (const n of list) {
      if (!seen.current.has(n.notifId)) {
        seen.current.add(n.notifId);
        if (!n.read) toast(n.text);
      }
    }
  }, [data, list]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const toggle = () => {
    setOpen((o) => !o);
    if (!open && unread > 0) markRead.mutate();
  };

  return (
    <div className={s.bellWrap} ref={panel}>
      <button className={s.iconBtn} onClick={toggle} aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} aria-expanded={open}>
        <Bell size={20} />
        <AnimatePresence>
          {unread > 0 && (
            <motion.span className={s.dot} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
              {unread > 9 ? '9+' : unread}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div data-lenis-prevent className={s.panel} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <h2>Notifications</h2>
            {list.length === 0 ? (
              <p className={s.panelEmpty}>
                <BellOff size={16} /> Nothing yet. Santa’s elves will let you know.
              </p>
            ) : (
              <ul>
                {list.slice(0, 30).map((n) => (
                  <li key={n.notifId}>
                    <button
                      onClick={() => {
                        setOpen(false);
                        navigate(`/app/e/${n.eventId}`);
                      }}
                      className={!n.read ? s.unread : undefined}
                    >
                      <span>{n.text}</span>
                      <time>{formatDay(n.date)}</time>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AccountMenu() {
  const email = useSession((st) => st.email);
  const signOut = useSession((st) => st.signOut);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <div className={s.bellWrap}>
      <button className={s.avatar} onClick={() => setOpen((o) => !o)} aria-label="Account" aria-expanded={open}>
        {(email ?? '?').slice(0, 1).toUpperCase()}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className={`${s.panel} ${s.menu}`} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
            <p className={s.menuEmail}>{email}</p>
            <Link to="/app" onClick={() => setOpen(false)}>
              <CalendarHeart size={16} /> My events
            </Link>
            <button
              onClick={() => {
                signOut();
                queryClient.clear();
                navigate('/');
              }}
            >
              <LogOut size={16} /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Shell for every signed-in screen: compact top bar, bell, account, calm snowy backdrop. */
export function AppLayout() {
  const { pathname } = useLocation();
  const signedIn = useSignedIn();
  const reduced = useReducedMotion();
  const tier = useDeviceTier();
  const snow3d = hasWebGL && !reduced && tier !== 'low';
  // Same buttery wheel scrolling as the landing page.
  useEffect(() => {
    if (reduced) return;
    startSmoothScroll();
    return () => stopSmoothScroll();
  }, [reduced]);
  useEffect(() => {
    scrollToTarget(0, true);
  }, [pathname]);
  return (
    <div className={s.shell}>
      {snow3d ? (
        <Suspense fallback={<div className={s.snow} aria-hidden />}>
          <SnowField3D />
        </Suspense>
      ) : (
        <div className={s.snow} aria-hidden />
      )}
      <header className={s.bar}>
        <Logo />
        <div className={s.barActions}>
          {signedIn ? (
            <>
              <NotificationBell />
              <AccountMenu />
            </>
          ) : pathname === '/login' ? null : (
            <Link to="/login" className={s.signIn}>
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main className={s.main}>
        {/* One key per screen; the tabs inside an event animate on their own. */}
        <AnimatedOutlet routeKey={pathname.startsWith('/app/e/') ? pathname.split('/').slice(0, 4).join('/') : pathname} />
      </main>
      <Toaster />
    </div>
  );
}

import { createContext, useContext, useRef } from 'react';
import { NavLink, useLocation, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AnimatedOutlet } from '../../components/app/motion';
import { useQuery } from '@tanstack/react-query';
import type { EventDto, MyEventDto } from '@sss/shared';
import { Crown, Gift, Home, MessagesSquare, UserRound } from 'lucide-react';
import { api, call, keys, POLL_MS } from '../../services/api';
import { Button, Card, Empty, ErrorState, Loading, Page } from '../../components/app/ui';
import s from './EventLayout.module.css';

export interface EventCtx {
  event: EventDto;
  me: MyEventDto;
  isOrganizer: boolean;
}

const Ctx = createContext<EventCtx | null>(null);
const OutletProvider = Ctx.Provider;
export const useEventCtx = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useEventCtx outside an event');
  return ctx;
};

/** Loads the event and my role in it, then shows the tab bar for that event. */
export function EventLayout() {
  const { eventId = '' } = useParams();
  const { pathname } = useLocation();
  const lastIndex = useRef(0);
  const event = useQuery({ queryKey: keys.event(eventId), queryFn: () => call(api.getEvent(eventId)), refetchInterval: POLL_MS });
  const mine = useQuery({ queryKey: keys.myEvents, queryFn: () => call(api.myEvents()) });
  const me = mine.data?.events.find((e) => e.eventId === eventId);

  if (event.isLoading || mine.isLoading) return <Page><Loading rows={5} /></Page>;
  if (event.error || mine.error) {
    const err = event.error ?? mine.error;
    return (
      <Page>
        <ErrorState error={err} onRetry={() => { event.refetch(); mine.refetch(); }} />
        <Button to="/app" variant="ghost">Back to my events</Button>
      </Page>
    );
  }
  if (!event.data || !me) {
    return (
      <Page>
        <Card>
          <Empty title="You’re not in this event" action={<Button to="/app" variant="ghost">My events</Button>}>
            Maybe you left it, or the link is for someone else.
          </Empty>
        </Card>
      </Page>
    );
  }

  const isOrganizer = me.role === 'ORGANIZER';
  const drawn = event.data.status !== 'OPEN';
  const tabs = [
    { to: '', label: 'Home', icon: Home, end: true },
    ...(drawn ? [{ to: 'match', label: 'My match', icon: Gift, end: false }] : []),
    ...(drawn ? [{ to: 'chat', label: 'Chats', icon: MessagesSquare, end: false }] : []),
    { to: 'profile', label: 'Profile', icon: UserRound, end: false },
    ...(isOrganizer ? [{ to: 'organizer', label: 'Organise', icon: Crown, end: false }] : []),
  ];

  // Tabs slide left or right depending on where you're going.
  const section = pathname.split('/')[4] ?? '';
  const order = ['', 'match', 'shop', 'delivery', 'chat', 'profile', 'organizer'];
  const index = Math.max(0, order.indexOf(section));
  const direction = Math.sign(index - lastIndex.current);
  lastIndex.current = index;

  return (
    <>
      <div className={s.head}>
        <div className={`${s.headInner} ${section === '' || section === 'match' ? s.headWide : ''}`}>
          <span className={s.name}>{event.data.name}</span>
          <span className={s.nick}>
            You are <strong>{me.nickname}</strong>
          </span>
        </div>
      </div>
      <OutletProvider value={{ event: event.data, me, isOrganizer }}>
        <AnimatedOutlet routeKey={section} direction={direction} />
      </OutletProvider>
      <nav className={s.tabs} aria-label="Event sections">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={label} to={to} end={end} className={({ isActive }) => `${s.tab} ${isActive ? s.active : ''}`}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="tab-pill" className={s.pill} transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <motion.span className={s.tabIcon} animate={isActive ? { y: [0, -4, 0], scale: [1, 1.15, 1] } : { y: 0, scale: 1 }} transition={{ duration: 0.45 }}>
                  <Icon size={20} />
                </motion.span>
                <span className={s.tabLabel}>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

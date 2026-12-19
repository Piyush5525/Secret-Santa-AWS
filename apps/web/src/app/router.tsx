import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, createHashRouter, Navigate, useSearchParams, type RouteObject } from 'react-router-dom';
import { PublicLayout } from '../components/layout/PublicLayout';
import { PageLoader } from '../components/ui/PageLoader';
import { AppLayout, RequireAuth } from '../features/app/AppLayout';
import { EventLayout } from '../features/app/EventLayout';

const LandingPage = lazy(() => import('../features/landing/LandingPage'));
const NotFoundPage = lazy(() => import('../features/chapters/NotFoundPage'));
const DeliveryPage = lazy(() => import('../features/delivery/DeliveryPage'));
const LoginPage = lazy(() => import('../features/app/LoginPage'));
const JoinPage = lazy(() => import('../features/app/JoinPage'));
const EventsPage = lazy(() => import('../features/app/EventsPage'));
const CreateEventPage = lazy(() => import('../features/app/CreateEventPage'));
const EventHomePage = lazy(() => import('../features/app/EventHomePage'));
const ProfilePage = lazy(() => import('../features/app/ProfilePage'));
const OrganizerPage = lazy(() => import('../features/app/OrganizerPage'));
const MatchPage = lazy(() => import('../features/app/MatchPage'));
const ShopPage = lazy(() => import('../features/app/ShopPage'));
const ChatPage = lazy(() => import('../features/app/ChatPage'));

const page = (node: ReactNode) => <Suspense fallback={<PageLoader />}>{node}</Suspense>;

/** Invite links are `/?invite=CODE` (the API builds them that way): send them to the join screen. */
function Home() {
  const [params] = useSearchParams();
  const invite = params.get('invite');
  if (invite) return <Navigate to={`/join/${encodeURIComponent(invite)}`} replace />;
  return page(<LandingPage />);
}

export const routes: RouteObject[] = [
  // Full-screen film: no navbar or footer. /film is the public demo from the landing page.
  { path: '/film', element: page(<DeliveryPage />) },
  {
    element: <RequireAuth />,
    children: [{ path: '/app/e/:eventId/delivery', element: page(<DeliveryPage />) }],
  },
  {
    element: <AppLayout />,
    children: [
      { path: '/login', element: page(<LoginPage />) },
      { path: '/join/:code', element: page(<JoinPage />) },
      {
        element: <RequireAuth />,
        children: [
          { path: '/app', element: page(<EventsPage />) },
          { path: '/app/new', element: page(<CreateEventPage />) },
          {
            path: '/app/e/:eventId',
            element: <EventLayout />,
            children: [
              { index: true, element: page(<EventHomePage />) },
              { path: 'profile', element: page(<ProfilePage />) },
              { path: 'organizer', element: page(<OrganizerPage />) },
              { path: 'match', element: page(<MatchPage />) },
              { path: 'shop', element: page(<ShopPage />) },
              { path: 'chat', element: page(<ChatPage />) },
              { path: '*', element: <Navigate to=".." relative="path" replace /> },
            ],
          },
        ],
      },
    ],
  },
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '*', element: page(<NotFoundPage />) },
    ],
  },
];

/**
 * Clean URLs by default. Static previews without server rewrites can build
 * with VITE_ROUTER=hash.
 */
export const router = import.meta.env.VITE_ROUTER === 'hash' ? createHashRouter(routes) : createBrowserRouter(routes);

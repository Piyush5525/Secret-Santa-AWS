import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, createHashRouter, type RouteObject } from 'react-router-dom';
import { PublicLayout } from '../components/layout/PublicLayout';
import { PageLoader } from '../components/ui/PageLoader';
import type { chapters } from '../features/chapters/chapters';

const LandingPage = lazy(() => import('../features/landing/LandingPage'));
const ChapterPage = lazy(() => import('../features/chapters/ChapterPage'));
const NotFoundPage = lazy(() => import('../features/chapters/NotFoundPage'));
const GiftsPage = lazy(() => import('../features/gifts/GiftsPage'));
const LobbyPage = lazy(() => import('../features/lobby/LobbyPage'));
const JoinPage = lazy(() => import('../features/lobby/JoinPage'));
const InviteRedirect = lazy(() => import('../features/lobby/InviteRedirect'));
const DeliveryPage = lazy(() => import('../features/delivery/DeliveryPage'));

const page = (node: ReactNode) => <Suspense fallback={<PageLoader />}>{node}</Suspense>;
const chapter = (key: keyof typeof chapters) => page(<ChapterPage key={key} chapter={key} />);

export const routes: RouteObject[] = [
  // Full-screen film: no navbar or footer.
  { path: '/delivery/:giftId', element: page(<DeliveryPage />) },
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: page(<InviteRedirect><LandingPage /></InviteRedirect>) },
      { path: '/join/:code', element: page(<JoinPage />) },
      { path: '/login', element: chapter('login') },
      { path: '/signup', element: chapter('signup') },
      { path: '/dashboard', element: chapter('dashboard') },
      { path: '/events/create', element: chapter('createEvent') },
      { path: '/events/:eventId', element: page(<LobbyPage />) },
      { path: '/events/:eventId/preferences', element: chapter('preferences') },
      { path: '/events/:eventId/wishlist', element: chapter('wishlist') },
      { path: '/events/:eventId/assignment', element: chapter('assignment') },
      { path: '/events/:eventId/chat', element: chapter('chat') },
      { path: '/events/:eventId/gifts', element: page(<GiftsPage />) },
      { path: '/settings', element: chapter('settings') },
      { path: '*', element: page(<NotFoundPage />) },
    ],
  },
];

/**
 * Clean URLs by default. Static previews without server rewrites can build
 * with VITE_ROUTER=hash.
 */
export const router = import.meta.env.VITE_ROUTER === 'hash' ? createHashRouter(routes) : createBrowserRouter(routes);

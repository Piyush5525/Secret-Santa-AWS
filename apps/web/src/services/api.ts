import { QueryClient, useQuery } from '@tanstack/react-query';
import type { ChatEmoji, City, QuickChatGroup, Sticker } from '@sss/shared';
import { createApi, type ApiResult } from './apiClient';
import { useSession } from '../stores/session';

/**
 * One API instance for the app. Locally VITE_API_URL is "/api" (Vite proxies it to the API);
 * on AWS it is the API Gateway URL.
 */
export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';

export const api = createApi({ baseUrl: API_BASE, getToken: () => useSession.getState().token });

/** Product images are served by the API: `/images/x.svg` → `<API_BASE>/images/x.svg`. */
export const imageSrc = (path: string) => (/^https?:/.test(path) ? path : API_BASE + path);

/**
 * Studio photo for a catalog product, bundled with the web app (public/products/<id>.webp).
 * Falls back to the API's own picture for any product we don't have a photo for.
 */
const PHOTOS = new Set(
  ['books', 'tech', 'fashion', 'beauty', 'decor', 'stationery', 'food', 'fitness', 'music', 'games', 'plants', 'handmade'].flatMap((c) =>
    [1, 2, 3, 4, 5].map((n) => `${c}-0${n}`),
  ),
);
export const productPhoto = (p: { productId: string; imageUrl: string }) =>
  p.productId.startsWith('custom-')
    ? `${import.meta.env.BASE_URL}products/custom-gift.svg`
    : PHOTOS.has(p.productId) ? `${import.meta.env.BASE_URL}products/${p.productId}.webp` : imageSrc(p.imageUrl);

export interface FieldErrors {
  [field: string]: string;
}

/** An API error, thrown so React Query can handle it. `message` is safe to show to people. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
  /** Per-field messages from VALIDATION_ERROR. */
  get fields(): FieldErrors {
    const f = (this.details as { fields?: FieldErrors } | undefined)?.fields;
    return f ?? {};
  }
}

type ErrorShape = { error?: { code?: string; message?: string; details?: unknown } };

/** Turns `{ status, ok, body }` into the body, or throws an ApiError. Signs out on 401. */
export async function call<T>(p: Promise<ApiResult<T>>): Promise<T> {
  const res = await p;
  if (res.ok) return res.body;
  const err = (res.body as ErrorShape)?.error;
  if (res.status === 401 && useSession.getState().token) {
    useSession.getState().signOut();
    queryClient.clear();
  }
  throw new ApiError(
    res.status,
    err?.code ?? 'UNKNOWN',
    err?.message ?? (res.status === 0 ? 'Could not reach Santa’s servers. Check your connection.' : 'Something went wrong.'),
    err?.details,
  );
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) => {
        // Retry network blips, never permission or "not yet" answers.
        if (error instanceof ApiError && error.status > 0 && error.status < 500) return false;
        return count < 2;
      },
      refetchOnWindowFocus: true,
      staleTime: 5_000,
    },
  },
});

/** Chats and statuses refresh every 10 seconds (per the plan; no websockets needed). */
export const POLL_MS = 10_000;

/* ------------------------------------------------------------ constants -- */
export interface Constants {
  categories: string[];
  interestTags: string[];
  cities: City[];
  otherCity: string;
  states: string[];
  quickChatGroups: QuickChatGroup[];
  emojis: ChatEmoji[];
  stickers: Sticker[];
  eventCheers: Sticker[];
}

/** The fixed lists (categories, tags, cities, chat questions, answers and stickers) from GET /constants. */
export function useConstants() {
  return useQuery({
    queryKey: ['constants'],
    queryFn: () => call(api.constants()) as unknown as Promise<Constants>,
    staleTime: Infinity,
  });
}

/* --------------------------------------------------------------- keys ---- */
export const keys = {
  myEvents: ['me', 'events'] as const,
  event: (id: string) => ['event', id] as const,
  profile: (id: string) => ['event', id, 'profile'] as const,
  match: (id: string) => ['event', id, 'match'] as const,
  incoming: (id: string) => ['event', id, 'incoming'] as const,
  myCatalog: (id: string) => ['event', id, 'my-catalog'] as const,
  suggestions: (id: string) => ['event', id, 'suggestions'] as const,
  members: (id: string) => ['event', id, 'members'] as const,
  stats: (id: string) => ['event', id, 'stats'] as const,
  orgMatches: (id: string) => ['event', id, 'org-matches'] as const,
  rules: (id: string) => ['event', id, 'rules'] as const,
  messages: (id: string, thread: string) => ['event', id, 'thread', thread] as const,
  notifications: ['me', 'notifications'] as const,
  catalog: ['catalog'] as const,
};

/**
 * COPIED UNCHANGED from apps/test-ui/src/api.ts (the typed client for every endpoint).
 * Keep the two in sync: if an endpoint changes there, copy it here again.
 */
/**
 * The API client. It adds the login token and talks to the backend. It has no UI code and no
 * browser-only code except `fetch`, so the real frontend can copy or import this file as it is.
 *
 *   const api = createApi({ baseUrl: 'http://localhost:4000', getToken: () => localStorage.token });
 *   const res = await api.draw(eventId);
 *   if (res.ok) ... else console.log(res.body.error.code);
 *
 * Every call returns `{ status, ok, body }` and never throws: a network failure comes back as
 * status 0 with `body.error.code === 'NETWORK_ERROR'`. Errors from the API look like
 * `{ error: { code, message, details? } }` (ErrorBody in @sss/shared; its codes are the ones in
 * ERROR_CODES, plus the client's own NETWORK_ERROR and BAD_RESPONSE).
 */
import type {
  DrawCheckDto,
  EventDto,
  GiftIdeaDto,
  IncomingDto,
  MatchDto,
  MessageDto,
  MyEventDto,
  NotificationDto,
  OpsOrderDto,
  OrganizerMatchesDto,
  OrganizerMemberDto,
  OrganizerStatsDto,
  ProductDto,
  ProfileDto,
  RuleDto,
} from '@sss/shared';

export interface ApiResult<T = unknown> {
  /** HTTP status, or 0 if the API could not be reached. */
  status: number;
  ok: boolean;
  /** The parsed JSON: the success payload, or an ErrorBody. */
  body: T;
}

export interface ApiOptions {
  baseUrl: string;
  /** Called on every request; return null/undefined when nobody is logged in. */
  getToken: () => string | null | undefined;
  /** For tests. Defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

export type ThreadName = 'to-my-receiver' | 'to-my-santa' | 'event';

export interface ChatMessageInput {
  stickerId?: string;
  emojiId?: string;
  replyTo?: string;
  quickId?: string;
  text?: string;
}

export interface ProfileInput {
  realName: string;
  city: string;
  /** Only needed when the city is "Other". */
  state?: string;
  address: string;
  pincode: string;
  phone: string;
  likes: string[];
  dislikes: string[];
  interestTags: string[];
}

/** Errors made by the client itself (not by the API) use these two codes. */
const clientError = (code: 'NETWORK_ERROR' | 'BAD_RESPONSE', message: string) => ({
  error: { code, message },
});

export function createApi({ baseUrl, getToken, fetchImpl }: ApiOptions) {
  const doFetch = fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function request<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<ApiResult<T>> {
    const headers: Record<string, string> = {};
    const token = getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';

    let res: Response;
    try {
      res = await doFetch(baseUrl + path, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      return {
        status: 0,
        ok: false,
        body: clientError(
          'NETWORK_ERROR',
          `Could not reach the API at ${baseUrl}. Is it running?`,
        ) as T,
      };
    }
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = clientError('BAD_RESPONSE', 'The API sent something that is not JSON.');
    }
    return { status: res.status, ok: res.ok, body: parsed as T };
  }

  const events = (id: string) => `/events/${encodeURIComponent(id)}`;

  return {
    request,
    /** Product pictures are served by the API: put this in an <img src>. */
    imageUrl: (imagePath: string) => baseUrl + imagePath,

    /* auth */
    startOtp: (email: string) => request<{ ok: true }>('POST', '/auth/start', { email }),
    verifyOtp: (email: string, code: string) =>
      request<{ token: string; expiresAt: string }>('POST', '/auth/verify', { email, code }),

    /* public and catalog */
    constants: () => request<Record<string, unknown>>('GET', '/constants'),
    catalog: () => request<{ products: ProductDto[] }>('GET', '/catalog'),

    /* events and invites */
    createEvent: (input: { name: string; budgetInr: number; giftDay: string }) =>
      request<{ eventId: string; inviteCode: string; inviteUrl: string }>('POST', '/events', input),
    invite: (code: string) =>
      request<{ eventName: string; budgetInr: number; giftDay: string }>(
        'GET',
        `/invites/${encodeURIComponent(code)}`,
      ),
    join: (code: string) =>
      request<{ eventId: string; memberId: string; nickname: string }>(
        'POST',
        `/invites/${encodeURIComponent(code)}/join`,
      ),
    myEvents: () => request<{ events: MyEventDto[] }>('GET', '/me/events'),
    getEvent: (id: string) => request<EventDto>('GET', events(id)),

    /* profile and wishlist */
    putProfile: (id: string, profile: ProfileInput | Partial<ProfileInput>) =>
      request<ProfileDto>('PUT', `${events(id)}/me/profile`, profile),
    getProfile: (id: string) => request<ProfileDto>('GET', `${events(id)}/me/profile`),
    putWishlist: (id: string, productIds: string[]) =>
      request<{ products: ProductDto[] }>('PUT', `${events(id)}/me/wishlist`, { productIds }),

    /* organizer */
    organizerMembers: (id: string) =>
      request<{ members: OrganizerMemberDto[] }>('GET', `${events(id)}/organizer/members`),
    organizerMatches: (id: string) =>
      request<OrganizerMatchesDto>('GET', `${events(id)}/organizer/matches`),
    organizerStats: (id: string) =>
      request<OrganizerStatsDto>('GET', `${events(id)}/organizer/stats`),
    listRules: (id: string) => request<{ rules: RuleDto[] }>('GET', `${events(id)}/rules`),
    addRule: (id: string, rule: { fromMemberId: string; toMemberId: string; twoWay?: boolean }) =>
      request<RuleDto>('POST', `${events(id)}/rules`, rule),
    deleteRule: (id: string, ruleId: string) =>
      request<{ ok: true }>('DELETE', `${events(id)}/rules/${encodeURIComponent(ruleId)}`),
    drawCheck: (id: string) => request<DrawCheckDto>('POST', `${events(id)}/draw/check`),
    draw: (id: string) =>
      request<{ status: 'DRAWN'; memberCount: number; orderBy: string; tight: boolean }>(
        'POST',
        `${events(id)}/draw`,
      ),
    /** Local development only. */
    drawReset: (id: string) => request<{ status: 'OPEN' }>('POST', `${events(id)}/draw/reset`),

    /* my match and gifts */
    match: (id: string) => request<MatchDto>('GET', `${events(id)}/me/match`),
    myCatalog: (id: string) =>
      request<{ products: ProductDto[] }>('GET', `${events(id)}/me/catalog`),
    suggestions: (id: string) =>
      request<{ ideas: GiftIdeaDto[] }>('GET', `${events(id)}/me/suggestions`),
    placeOrder: (id: string, productId: string, amazonUrl?: string) =>
      request<{ orderId: string; status: string }>('POST', `${events(id)}/me/order`, amazonUrl ? { productId, amazonUrl } : { productId }),
    placeCustomOrder: (id: string, custom: { amazonUrl: string; title: string; priceInr: number; category: string }) =>
      request<{ orderId: string; status: string }>('POST', `${events(id)}/me/order`, { custom }),
    setOrderLink: (id: string, amazonUrl: string | null) =>
      request<{ amazonUrl: string | null }>('PUT', `${events(id)}/me/order/link`, { amazonUrl }),
    review: (id: string, rating: number, text?: string) =>
      request<IncomingDto>('POST', `${events(id)}/me/incoming/review`, text ? { rating, text } : { rating }),
    incoming: (id: string) => request<IncomingDto>('GET', `${events(id)}/me/incoming`),
    leave: (id: string) => request<{ status: 'LEFT' }>('POST', `${events(id)}/me/leave`),

    /* chat: only questions, answers and stickers from the fixed lists */
    messages: (id: string, thread: ThreadName) =>
      request<{ messages: MessageDto[] }>('GET', `${events(id)}/threads/${thread}/messages`),
    postMessage: (id: string, thread: ThreadName, message: ChatMessageInput) =>
      request<MessageDto>('POST', `${events(id)}/threads/${thread}/messages`, message),

    /* notifications */
    notifications: () => request<{ notifications: NotificationDto[] }>('GET', '/me/notifications'),
    readNotifications: () => request<{ ok: true }>('POST', '/me/notifications/read'),

    /* ops (fulfilment team) */
    opsOrders: () => request<{ orders: OpsOrderDto[] }>('GET', '/ops/orders'),
    opsAdvance: (orderId: string, status?: string) =>
      request<{ orderId: string; status: string }>(
        'POST',
        `/ops/orders/${encodeURIComponent(orderId)}/status`,
        status ? { status } : {},
      ),

    /* local development only: demo helpers (ops token needed) */
    devRunReminders: (force: boolean) =>
      request<{ job: 'reminders'; force: boolean; sent: number }>(
        'POST',
        `/dev/jobs/reminders/run${force ? '?force=true' : ''}`,
      ),
    devRunFulfilment: () =>
      request<{ job: 'fulfilment'; advanced: number }>('POST', '/dev/jobs/fulfilment/run'),
  };
}

export type Api = ReturnType<typeof createApi>;

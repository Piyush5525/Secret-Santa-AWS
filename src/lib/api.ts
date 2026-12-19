export interface ApiResult<T = unknown> {
  status: number;
  ok: boolean;
  body: T;
}

export interface ProfileData {
  profileDone: boolean;
  realName?: string;
  city?: string;
  state?: string;
  address?: string;
  pincode?: string;
  phone?: string;
  likes?: string[];
  dislikes?: string[];
  interestTags?: string[];
  wishlist: string[];
}

export interface ApiErrorBody {
  error?: {
    code: string;
    message: string;
  };
}

/**
 * Where the API lives. If the site is opened by this PC's address (like http://192.168.1.5:5173)
 * while the setting says "localhost", call the API on that same address instead.
 */
function resolveApiUrl(): string {
  const configured = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';
  try {
    const url = new URL(configured);
    const local = ['localhost', '127.0.0.1'];
    if (local.includes(url.hostname) && !local.includes(window.location.hostname)) {
      url.hostname = window.location.hostname;
      return url.origin;
    }
  } catch {
    /* fall through to the configured value */
  }
  return configured;
}

const API_URL = resolveApiUrl();

function getToken() {
  return localStorage.getItem('sss.token');
}

export async function apiRequest<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';

  try {
    const response = await fetch(API_URL + path, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { error: { code: 'BAD_RESPONSE', message: 'The API sent an invalid response.' } };
    }
    return { status: response.status, ok: response.ok, body: parsed as T };
  } catch {
    return {
      status: 0,
      ok: false,
      body: {
        error: { code: 'NETWORK_ERROR', message: `Could not reach the API at ${API_URL}.` },
      } as T,
    };
  }
}

export const api = {
  startOtp: (email: string) =>
    apiRequest<{ ok: true }>('POST', '/auth/start', { email }),
  verifyOtp: (email: string, code: string) =>
    apiRequest<{ token: string; expiresAt: string }>('POST', '/auth/verify', { email, code }),
  constants: () => apiRequest<Record<string, unknown>>('GET', '/constants'),
  catalog: () =>
    apiRequest<{ products: Array<{ productId: string; title: string; category: string; priceInr: number; imageUrl: string }> }>(
      'GET',
      '/catalog',
    ),
  createEvent: (input: { name: string; budgetInr: number; giftDay: string }) =>
    apiRequest<{ eventId: string; inviteCode: string; inviteUrl: string }>('POST', '/events', input),
  myEvents: () =>
    apiRequest<{ events: Array<{ eventId: string; name: string; role: 'ORGANIZER' | 'MEMBER'; nickname: string; status: string }> }>(
      'GET',
      '/me/events',
    ),
  event: (eventId: string) =>
    apiRequest<{ eventId: string; name: string; budgetInr: number; giftDay: string; status: string; memberCount: number }>(
      'GET',
      `/events/${encodeURIComponent(eventId)}`,
    ),
  organizerInvite: (eventId: string) =>
    apiRequest<{ inviteCode: string; inviteUrl: string }>('GET', `/events/${encodeURIComponent(eventId)}/organizer/invite`),
  sendInvites: (eventId: string, emails: string[]) =>
    apiRequest<{ sent: string[]; invalid: string[]; failed: string[] }>(
      'POST',
      `/events/${encodeURIComponent(eventId)}/organizer/invites`,
      { emails },
    ),
  organizerMembers: (eventId: string) =>
    apiRequest<{ members: Array<{ memberId: string; realName: string | null; profileDone: boolean; status: string }> }>(
      'GET',
      `/events/${encodeURIComponent(eventId)}/organizer/members`,
    ),
  profile: (eventId: string) =>
    apiRequest<ProfileData>('GET', `/events/${encodeURIComponent(eventId)}/me/profile`),
  saveProfile: (eventId: string, input: Omit<ProfileData, 'profileDone' | 'wishlist' | 'state'>) =>
    apiRequest<ProfileData>('PUT', `/events/${encodeURIComponent(eventId)}/me/profile`, input),
  stats: (eventId: string) =>
    apiRequest<{ joined: number; profilesDone: number }>('GET', `/events/${encodeURIComponent(eventId)}/organizer/stats`),
  drawCheck: (eventId: string) =>
    apiRequest<{ ok: boolean; message?: string }>('POST', `/events/${encodeURIComponent(eventId)}/draw/check`, {}),
  draw: (eventId: string) =>
    apiRequest<{ status: string; memberCount: number; orderBy: string; tight: boolean }>(
      'POST',
      `/events/${encodeURIComponent(eventId)}/draw`,
      {},
    ),
  invitePreview: (code: string) =>
    apiRequest<{ eventName: string; budgetInr: number; giftDay: string }>('GET', `/invites/${encodeURIComponent(code)}`),
  joinEvent: (code: string) =>
    apiRequest<{ eventId: string; nickname: string }>('POST', `/invites/${encodeURIComponent(code)}/join`),
  match: (eventId: string) =>
    apiRequest<{
      receiver: { nickname: string; likes: string[]; dislikes: string[]; interestTags: string[]; wishlist: Array<{ productId: string; title: string; priceInr: number; imageUrl: string }> };
      budgetInr: number;
      orderBy: string | null;
    }>('GET', `/events/${encodeURIComponent(eventId)}/me/match`),
  suggestions: (eventId: string) =>
    apiRequest<{ ideas: Array<{ product: { productId: string; title: string; category: string; priceInr: number; imageUrl: string }; why: string }> }>(
      'GET',
      `/events/${encodeURIComponent(eventId)}/me/suggestions`,
    ),
  placeOrder: (eventId: string, productId: string) =>
    apiRequest<{ orderId: string; status: string }>(
      'POST',
      `/events/${encodeURIComponent(eventId)}/me/order`,
      { productId },
    ),
};

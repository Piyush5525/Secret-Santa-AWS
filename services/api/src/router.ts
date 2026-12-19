import { AppError } from '@sss/shared';
import type { Context } from './context';
import { addRule } from './handlers/addRule';
import { authStart } from './handlers/authStart';
import { authVerify } from './handlers/authVerify';
import { createEvent } from './handlers/createEvent';
import { deleteRule } from './handlers/deleteRule';
import { devRunFulfilment } from './handlers/devRunFulfilment';
import { devRunReminders } from './handlers/devRunReminders';
import { draw } from './handlers/draw';
import { drawCheck } from './handlers/drawCheck';
import { drawReset } from './handlers/drawReset';
import { getCatalog } from './handlers/getCatalog';
import { getConstants } from './handlers/getConstants';
import { getEvent } from './handlers/getEvent';
import { getIncoming } from './handlers/getIncoming';
import { getInvite } from './handlers/getInvite';
import { getMatch } from './handlers/getMatch';
import { getMyCatalog } from './handlers/getMyCatalog';
import { getMyEvents } from './handlers/getMyEvents';
import { getProfile } from './handlers/getProfile';
import { getSuggestions } from './handlers/getSuggestions';
import { joinEvent } from './handlers/joinEvent';
import { leaveEvent } from './handlers/leaveEvent';
import { listMessages } from './handlers/listMessages';
import { listNotifications } from './handlers/listNotifications';
import { listRules } from './handlers/listRules';
import { opsAdvanceOrder } from './handlers/opsAdvanceOrder';
import { opsListOrders } from './handlers/opsListOrders';
import { organizerMatches } from './handlers/organizerMatches';
import { organizerMembers } from './handlers/organizerMembers';
import { organizerStats } from './handlers/organizerStats';
import { placeOrder } from './handlers/placeOrder';
import { postMessage } from './handlers/postMessage';
import { postReaction } from './handlers/postReaction';
import { postReview } from './handlers/postReview';
import { putOrderLink } from './handlers/putOrderLink';
import { putProfile } from './handlers/putProfile';
import { putWishlist } from './handlers/putWishlist';
import { readNotifications } from './handlers/readNotifications';
import { errorResult, type ApiEvent, type ApiResult } from './http';
import type { Handler } from './route';

interface Route {
  method: string;
  pattern: string;
  handler: Handler;
}

/** Every endpoint from Section 8, one line each. */
function routes(ctx: Context): Route[] {
  const table: Route[] = [
    { method: 'POST', pattern: '/auth/start', handler: authStart },
    { method: 'POST', pattern: '/auth/verify', handler: authVerify },
    { method: 'GET', pattern: '/constants', handler: getConstants },
    { method: 'GET', pattern: '/catalog', handler: getCatalog },
    { method: 'POST', pattern: '/events', handler: createEvent },
    { method: 'GET', pattern: '/invites/:code', handler: getInvite },
    { method: 'POST', pattern: '/invites/:code/join', handler: joinEvent },
    { method: 'GET', pattern: '/me/events', handler: getMyEvents },
    { method: 'GET', pattern: '/events/:id', handler: getEvent },
    { method: 'PUT', pattern: '/events/:id/me/profile', handler: putProfile },
    { method: 'GET', pattern: '/events/:id/me/profile', handler: getProfile },
    { method: 'PUT', pattern: '/events/:id/me/wishlist', handler: putWishlist },
    { method: 'GET', pattern: '/events/:id/organizer/members', handler: organizerMembers },
    { method: 'GET', pattern: '/events/:id/organizer/stats', handler: organizerStats },
    { method: 'GET', pattern: '/events/:id/organizer/matches', handler: organizerMatches },
    { method: 'GET', pattern: '/events/:id/rules', handler: listRules },
    { method: 'POST', pattern: '/events/:id/rules', handler: addRule },
    { method: 'DELETE', pattern: '/events/:id/rules/:ruleId', handler: deleteRule },
    { method: 'POST', pattern: '/events/:id/draw/check', handler: drawCheck },
    { method: 'POST', pattern: '/events/:id/draw', handler: draw },
    { method: 'GET', pattern: '/events/:id/me/match', handler: getMatch },
    { method: 'GET', pattern: '/events/:id/me/catalog', handler: getMyCatalog },
    { method: 'GET', pattern: '/events/:id/me/suggestions', handler: getSuggestions },
    { method: 'POST', pattern: '/events/:id/me/order', handler: placeOrder },
    { method: 'GET', pattern: '/events/:id/me/incoming', handler: getIncoming },
    { method: 'POST', pattern: '/events/:id/me/incoming/reaction', handler: postReaction },
    { method: 'PUT', pattern: '/events/:id/me/order/link', handler: putOrderLink },
    { method: 'POST', pattern: '/events/:id/me/incoming/review', handler: postReview },
    { method: 'POST', pattern: '/events/:id/me/leave', handler: leaveEvent },
    { method: 'GET', pattern: '/events/:id/threads/:thread/messages', handler: listMessages },
    { method: 'POST', pattern: '/events/:id/threads/:thread/messages', handler: postMessage },
    { method: 'GET', pattern: '/me/notifications', handler: listNotifications },
    { method: 'POST', pattern: '/me/notifications/read', handler: readNotifications },
    { method: 'GET', pattern: '/ops/orders', handler: opsListOrders },
    { method: 'POST', pattern: '/ops/orders/:orderId/status', handler: opsAdvanceOrder },
  ];
  // Dev-only safety net. When APP_ENV is not local the route does not exist at all.
  if (ctx.config.appEnv === 'local') {
    table.push({ method: 'POST', pattern: '/events/:id/draw/reset', handler: drawReset });
    table.push({ method: 'POST', pattern: '/dev/jobs/reminders/run', handler: devRunReminders });
    table.push({ method: 'POST', pattern: '/dev/jobs/fulfilment/run', handler: devRunFulfilment });
  }
  return table;
}

function match(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/');
  const have = path.split('/');
  if (want.length !== have.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const w = want[i]!;
    const h = have[i]!;
    if (w.startsWith(':')) {
      if (!h) return null;
      try {
        params[w.slice(1)] = decodeURIComponent(h);
      } catch {
        return null;
      }
    } else if (w !== h) {
      return null;
    }
  }
  return params;
}

/** Every route this server answers, as "METHOD /pattern". Used to check the docs cover them all. */
export function listRoutes(ctx: Context): string[] {
  return routes(ctx).map((r) => `${r.method} ${r.pattern}`);
}

export interface Router {
  /** The route pattern an event would hit (like "/events/:id/draw"), or null. Safe to log. */
  patternOf(event: ApiEvent): string | null;
  handle(event: ApiEvent): Promise<ApiResult>;
}

export function createRouter(ctx: Context): Router {
  const table = routes(ctx);

  const resolve = (event: ApiEvent) => {
    const method = event.requestContext.http.method.toUpperCase();
    const path = event.rawPath.length > 1 ? event.rawPath.replace(/\/+$/, '') : event.rawPath;
    for (const route of table) {
      if (route.method !== method) continue;
      const params = match(route.pattern, path);
      if (params) return { route, params };
    }
    return null;
  };

  return {
    patternOf: (event) => resolve(event)?.route.pattern ?? null,
    async handle(event) {
      const hit = resolve(event);
      if (!hit) return errorResult(new AppError('NOT_FOUND', 'Not found.'));
      return hit.route.handler({ ...event, pathParameters: hit.params }, ctx);
    },
  };
}

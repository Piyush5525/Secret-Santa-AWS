import { AppError } from '@sss/shared';
import type { Context } from './context';
import { errorResult, header, parseBody, type ApiEvent, type ApiResult } from './http';
import type { TokenClaims } from './ports/auth';

/** A Lambda-shaped handler: (event) -> { statusCode, headers, body }, plus the shared context. */
export type Handler = (event: ApiEvent, ctx: Context) => Promise<ApiResult>;

export interface Req<U> {
  ctx: Context;
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  user: U;
}

type Authenticate<U> = (event: ApiEvent, ctx: Context) => Promise<U>;

async function bearer(event: ApiEvent, ctx: Context): Promise<TokenClaims> {
  const value = header(event, 'authorization');
  const match = value ? /^Bearer\s+(\S+)$/i.exec(value) : null;
  if (!match) throw new AppError('UNAUTHORIZED', 'Please log in first.');
  return ctx.auth.verifyToken(match[1]!);
}

async function opsOnly(event: ApiEvent, ctx: Context): Promise<TokenClaims> {
  const user = await bearer(event, ctx);
  if (!user.groups.includes('ops'))
    throw new AppError('FORBIDDEN', 'This is for the fulfilment team.');
  return user;
}

const cleanRecord = (r: Record<string, string | undefined> | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(r ?? {}).filter(([, v]) => v !== undefined)) as Record<
    string,
    string
  >;

/**
 * Every handler runs the same steps: check the token, read the input, do the work, return JSON.
 * Errors become `{ error: { code, message } }`; anything unexpected becomes INTERNAL_ERROR and is
 * logged by route name and error type only, so no personal data reaches the logs.
 */
function build<U>(
  name: string,
  authenticate: Authenticate<U>,
  fn: (req: Req<U>) => Promise<ApiResult>,
): Handler {
  return async (event, ctx) => {
    try {
      const user = await authenticate(event, ctx);
      const hasBody = event.requestContext.http.method !== 'GET';
      return await fn({
        ctx,
        user,
        params: cleanRecord(event.pathParameters),
        query: cleanRecord(event.queryStringParameters),
        body: hasBody ? parseBody(event) : {},
      });
    } catch (err) {
      if (err instanceof AppError) return errorResult(err);
      ctx.log(`[error] ${name} ${err instanceof Error ? err.name : 'unknown'}`);
      return errorResult(new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again.'));
    }
  };
}

/** No login needed. */
export const publicRoute = (name: string, fn: (req: Req<null>) => Promise<ApiResult>) =>
  build<null>(name, async () => null, fn);

/** A logged-in user. */
export const userRoute = (name: string, fn: (req: Req<TokenClaims>) => Promise<ApiResult>) =>
  build<TokenClaims>(name, bearer, fn);

/** A logged-in user in the "ops" group. */
export const opsRoute = (name: string, fn: (req: Req<TokenClaims>) => Promise<ApiResult>) =>
  build<TokenClaims>(name, opsOnly, fn);

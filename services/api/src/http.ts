import { AppError, type ErrorBody } from '@sss/shared';

/**
 * The slice of an API Gateway HTTP API (v2) event that the app uses. The local server builds the
 * same shape, so the handlers run unchanged behind Lambda later.
 */
export interface ApiEvent {
  rawPath: string;
  headers: Record<string, string | undefined>;
  body?: string | null;
  queryStringParameters?: Record<string, string | undefined>;
  pathParameters?: Record<string, string | undefined>;
  requestContext: { http: { method: string } };
}

export interface ApiResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

export function json(
  statusCode: number,
  data: unknown,
  headers: Record<string, string> = {},
): ApiResult {
  return { statusCode, headers: { ...BASE_HEADERS, ...headers }, body: JSON.stringify(data) };
}

export const ok = (data: unknown) => json(200, data);
export const created = (data: unknown) => json(201, data);

export function errorResult(err: AppError): ApiResult {
  const body: ErrorBody = {
    error: {
      code: err.code,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    },
  };
  const retry = (err.details as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds;
  return json(err.status, body, retry ? { 'retry-after': String(retry) } : {});
}

export function header(event: ApiEvent, name: string): string | undefined {
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(event.headers ?? {})) {
    if (key.toLowerCase() === wanted) return value;
  }
  return undefined;
}

/** The body as an object, for handlers that read a few named fields from it. */
export function bodyObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new AppError('VALIDATION_ERROR', 'Send a JSON object.');
  }
  return body as Record<string, unknown>;
}

/** Parses the JSON body. An empty body is `{}`; anything that is not JSON is a VALIDATION_ERROR. */
export function parseBody(event: ApiEvent): unknown {
  const raw = event.body;
  if (raw === undefined || raw === null || raw.trim() === '') return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError('VALIDATION_ERROR', 'The request body is not valid JSON.');
  }
}

import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Context } from './context';
import type { ApiEvent } from './http';
import { createRouter } from './router';

/** Product pictures live in seed/images. Only files in this folder are ever served. */
const IMAGES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../seed/images');
const MAX_BODY_BYTES = 64 * 1024;

/** Local dev only: the site may also be opened by this PC's network address (like http://192.168.1.5:5173). */
const LOCAL_NETWORK_ORIGIN =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

function corsHeaders(ctx: Context, origin?: string): Record<string, string> {
  const trusted =
    !!origin &&
    (ctx.config.webOrigins.includes(origin) ||
      (ctx.config.appEnv === 'local' && LOCAL_NETWORK_ORIGIN.test(origin)));
  const allowedOrigin = trusted ? origin : ctx.config.webOrigin;
  return {
    'access-control-allow-origin': allowedOrigin,
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'access-control-allow-headers': 'Authorization, Content-Type',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

function readBody(req: IncomingMessage): Promise<string | null> {
  return new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolveBody(chunks.length ? Buffer.concat(chunks).toString('utf8') : null));
    req.on('error', reject);
  });
}

/** Serves seed/images/<name>.svg. The name is checked strictly, so ".." can never escape the folder. */
async function serveImage(rawName: string, res: ServerResponse, extra: Record<string, string>) {
  let name = '';
  try {
    name = decodeURIComponent(rawName);
  } catch {
    /* falls through to the 404 below */
  }
  const safe = /^[A-Za-z0-9][A-Za-z0-9_-]*\.svg$/.test(name);
  const file = safe ? resolve(join(IMAGES_DIR, name)) : '';
  if (safe && file.startsWith(IMAGES_DIR + sep)) {
    try {
      const data = await readFile(file);
      res.writeHead(200, {
        'content-type': 'image/svg+xml',
        'cache-control': 'public, max-age=3600',
        ...extra,
      });
      res.end(data);
      return 200;
    } catch {
      /* not found: falls through */
    }
  }
  res.writeHead(404, { 'content-type': 'application/json', ...extra });
  res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  return 404;
}

/**
 * The local HTTP server: Node's built-in `http` wrapping the same Lambda-shaped handlers, plus
 * CORS for the test page and the product images. Each request is logged as
 * "METHOD /route/pattern status time", so ids, codes and personal data never reach the log.
 */
export function createHttpServer(ctx: Context): Server {
  const router = createRouter(ctx);

  return createServer(async (req, res) => {
    const started = Date.now();
    const method = (req.method ?? 'GET').toUpperCase();
    const url = new URL(req.url ?? '/', 'http://localhost');
    const cors = corsHeaders(ctx, req.headers.origin);
    let status = 500;
    let label = 'unmatched';

    try {
      if (method === 'OPTIONS') {
        res.writeHead(204, cors);
        res.end();
        status = 204;
        label = 'preflight';
      } else if (method === 'GET' && url.pathname === '/health') {
        res.writeHead(200, { 'content-type': 'application/json', ...cors });
        res.end(JSON.stringify({ ok: true }));
        status = 200;
        label = '/health';
      } else if (method === 'GET' && url.pathname.startsWith('/images/')) {
        label = '/images/:file';
        status = await serveImage(url.pathname.slice('/images/'.length), res, cors);
      } else {
        const body = await readBody(req);
        const event: ApiEvent = {
          rawPath: url.pathname,
          headers: Object.fromEntries(
            Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : v]),
          ),
          queryStringParameters: Object.fromEntries(url.searchParams),
          body,
          requestContext: { http: { method } },
        };
        label = router.patternOf(event) ?? 'unmatched';
        const result = await router.handle(event);
        status = result.statusCode;
        res.writeHead(status, { ...result.headers, ...cors });
        res.end(result.body);
      }
    } catch (err) {
      const tooLarge = err instanceof Error && err.message === 'BODY_TOO_LARGE';
      status = tooLarge ? 413 : 500;
      if (!res.headersSent) {
        res.writeHead(status, { 'content-type': 'application/json', ...cors });
        res.end(
          JSON.stringify({
            error: {
              code: tooLarge ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR',
              message: tooLarge ? 'The request is too large.' : 'Something went wrong.',
            },
          }),
        );
      }
    }
    ctx.log(`${method} ${label} ${status} ${Date.now() - started}ms`);
  });
}

// `npm run dev` starts this: the API on localhost (default port 4000) and the background jobs.
import { loadConfig } from './config';
import { createContext } from './context';
import { registerJobs } from './jobs';
import { createHttpServer } from './server';

const config = loadConfig();
const ctx = createContext(config);

// Friendly hint if the database is not up yet; the server still starts.
ctx.repo.listEvents().catch(() => {
  console.warn('[api] Cannot reach DynamoDB yet. Run `npm run dynamodb` and `npm run seed`.');
});

const server = createHttpServer(ctx);
server.listen(config.port, () => {
  console.log(`[api] listening on http://localhost:${config.port} (APP_ENV=${config.appEnv})`);
  registerJobs(ctx);
  ctx.scheduler.start();
  console.log(`[api] background jobs started (FULFILMENT_SPEED=${config.fulfilmentSpeed})`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    ctx.scheduler.stop();
    server.close(() => process.exit(0));
  });
}

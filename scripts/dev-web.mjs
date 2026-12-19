// `npm run dev:web`: starts DynamoDB Local (Java jar), the API server and the real web app (apps/web) together.
// Plain Node, no dependencies. Press Ctrl+C to stop everything.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startDynamoLocal } from './dynamodb-local.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

if (!existsSync(`${root}/.env`)) {
  console.warn('[dev] No .env found. Copy .env.example to .env first (cp .env.example .env).');
}

// 1. DynamoDB Local (downloaded into .dynamodb/ on first run)
let stopDynamo = () => {};
try {
  stopDynamo = await startDynamoLocal();
} catch (err) {
  console.warn(`[dev] Could not start DynamoDB Local: ${err.message}`);
  console.warn('[dev] Continuing without it; anything that needs the database will fail.');
}

// 2. API and test page, with prefixed output
const children = [];

function run(label, args) {
  const child = spawn('npm', args, { cwd: root, shell: true, env: process.env });
  const prefix = (stream, out) =>
    stream.on('data', (chunk) => {
      for (const line of String(chunk).split(/\r?\n/)) if (line) out.write(`[${label}] ${line}\n`);
    });
  prefix(child.stdout, process.stdout);
  prefix(child.stderr, process.stderr);
  child.on('exit', (code) => console.log(`[dev] ${label} exited with code ${code}`));
  children.push(child);
}

run('api', ['run', 'dev', '-w', '@sss/api']);
run('web', ['run', 'dev', '-w', '@sss/web']);

function shutdown() {
  for (const c of children) {
    if (process.platform === 'win32' && c.pid) {
      spawnSync('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      c.kill('SIGTERM');
    }
  }
  stopDynamo();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// `npm run dev`: starts DynamoDB Local (Java jar), the API server and the test page together.
// Plain Node, no dependencies. Press Ctrl+C to stop everything.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';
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

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
  });
}

for (const port of [4000, 5173, 5174]) {
  if (await isPortOpen(port)) {
    console.error(`[dev] Port ${port} is already in use. Stop the existing process, then run npm run dev again.`);
    stopDynamo();
    process.exit(1);
  }
}

function run(label, args) {
  const child =
    process.platform === 'win32'
      ? spawn(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', 'npm.cmd', ...args], {
          cwd: root,
          shell: false,
          env: process.env,
        })
      : spawn('npm', args, { cwd: root, shell: false, env: process.env });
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
run('web', ['run', 'dev', '-w', '@sss/web', '--', '--host', '0.0.0.0', '--port', '5173', '--strictPort']);
run('test-ui', ['run', 'dev', '-w', '@sss/test-ui', '--', '--port', '5174', '--strictPort']);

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

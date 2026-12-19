// Downloads (once) and starts DynamoDB Local from the official jar, no Docker needed.
//   npm run dynamodb           start it on its own
//   import { startDynamoLocal } from './dynamodb-local.mjs'   used by `npm run dev`
// Plain Node, no dependencies. Needs Java 17 or newer.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIR = join(ROOT, '.dynamodb');
const ZIP_URL = 'https://d1ni2b6xgvw0s0.cloudfront.net/v2.x/dynamodb_local_latest.zip';
const PORT = Number(new URL(process.env.DYNAMO_ENDPOINT ?? 'http://localhost:8000').port || 8000);

/** Returns the major Java version of an executable, or 0 if it can't run. */
function javaMajor(exe) {
  const r = spawnSync(exe, ['-version'], { encoding: 'utf8' });
  const text = `${r.stderr ?? ''}${r.stdout ?? ''}`;
  const m = text.match(/version "(\d+)(?:\.(\d+))?/);
  if (!m) return 0;
  return m[1] === '1' ? Number(m[2]) : Number(m[1]); // "1.8.0" means Java 8
}

/** Finds a Java 17+ executable: JAVA_HOME, then common JDK folders, then PATH. */
export function findJava() {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(join(process.env.JAVA_HOME, 'bin', exe));
  if (process.platform === 'win32') {
    for (const base of [
      'C:\\Program Files\\Eclipse Adoptium',
      'C:\\Program Files\\Java',
      'C:\\Program Files\\Microsoft',
      'C:\\Program Files\\Amazon Corretto',
      'C:\\Program Files\\Zulu',
    ]) {
      if (!existsSync(base)) continue;
      for (const d of readdirSync(base)) candidates.push(join(base, d, 'bin', exe));
    }
  }
  candidates.push('java'); // whatever is on PATH
  for (const c of candidates) {
    if (c !== 'java' && !existsSync(c)) continue;
    if (javaMajor(c) >= 17) return c;
  }
  return null;
}

function isPortOpen(port) {
  return new Promise((resolve) => {
    const s = createConnection({ port, host: '127.0.0.1' });
    s.once('connect', () => (s.destroy(), resolve(true)));
    s.once('error', () => resolve(false));
  });
}

async function ensureDownloaded() {
  if (existsSync(join(DIR, 'DynamoDBLocal.jar'))) return;
  mkdirSync(DIR, { recursive: true });
  const zipPath = join(DIR, 'dynamodb_local_latest.zip');
  console.log(`[dynamodb] Downloading DynamoDB Local (one time) from ${ZIP_URL}`);
  const res = await fetch(ZIP_URL);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));
  console.log('[dynamodb] Unzipping...');
  // Windows: PowerShell's Expand-Archive (GNU tar from Git Bash can't read zips).
  // macOS/Linux: `unzip`, falling back to bsdtar.
  const t =
    process.platform === 'win32'
      ? spawnSync(
          'powershell',
          [
            '-NoProfile',
            '-Command',
            `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${DIR}' -Force`,
          ],
          { stdio: 'inherit' },
        )
      : spawnSync('unzip', ['-o', '-q', zipPath, '-d', DIR], { stdio: 'inherit' });
  if (t.status !== 0) throw new Error('Could not unzip the DynamoDB Local download.');
  rmSync(zipPath, { force: true });
  if (!existsSync(join(DIR, 'DynamoDBLocal.jar')))
    throw new Error('DynamoDBLocal.jar missing after unzip');
}

/**
 * Makes sure DynamoDB Local is running. Returns a stop() function.
 * If something already listens on the port, it is reused and stop() does nothing.
 */
export async function startDynamoLocal() {
  if (await isPortOpen(PORT)) {
    console.log(`[dynamodb] Already running on port ${PORT}, reusing it.`);
    return () => {};
  }
  const java = findJava();
  if (!java) {
    throw new Error(
      'Java 17 or newer not found. Install a JDK (e.g. winget install EclipseAdoptium.Temurin.21.JDK).',
    );
  }
  await ensureDownloaded();

  // Data is kept in .dynamodb/ (shared-local-instance.db) so it survives restarts.
  const child = spawn(
    java,
    [
      '-Djava.library.path=./DynamoDBLocal_lib',
      '-jar',
      'DynamoDBLocal.jar',
      '-sharedDb',
      '-port',
      String(PORT),
    ],
    { cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const log = (chunk) => {
    for (const line of String(chunk).split(/\r?\n/))
      if (line.trim()) console.log(`[dynamodb] ${line}`);
  };
  child.stdout.on('data', log);
  child.stderr.on('data', log);
  child.on('exit', (code) => console.log(`[dynamodb] exited with code ${code}`));

  for (let i = 0; i < 60; i++) {
    if (await isPortOpen(PORT)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!(await isPortOpen(PORT))) throw new Error('DynamoDB Local did not start within 15 seconds');

  return () => {
    if (process.platform === 'win32' && child.pid) {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  };
}

// Run directly: `node scripts/dynamodb-local.mjs`
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const stop = await startDynamoLocal();
    const bye = () => (stop(), process.exit(0));
    process.on('SIGINT', bye);
    process.on('SIGTERM', bye);
  } catch (err) {
    console.error(`[dynamodb] ${err.message}`);
    process.exit(1);
  }
}

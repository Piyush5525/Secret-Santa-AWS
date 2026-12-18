/**
 * `npm run ui:check`: opens the real test page in a headless browser (Edge or Chrome, whichever is
 * installed) and clicks through the whole app like a person would: log in as several users, create
 * an event, join, fill profiles, draw, see matches, chat, order, watch gifts arrive, say thanks.
 * It fails on any console error, uncaught exception or unexpected HTTP status.
 *
 * It starts everything itself on spare ports (own table, own API on :4100, own page on :5174) and
 * cleans up afterwards, so it never touches your dev data. No extra libraries: the browser is
 * driven over the Chrome DevTools protocol with Node's built-in WebSocket.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createServer as createVite } from 'vite';
import { startStack } from './lib/localStack';

const API_PORT = 4100;
const PAGE_PORT = 5174;
const DEBUG_PORT = 9333;
const PAGE_URL = `http://localhost:${PAGE_PORT}`;

/* --------------------------- a tiny DevTools client --------------------------- */

class Cdp {
  private nextId = 1;
  private readonly pending = new Map<
    number,
    (r: { result?: any; error?: { message: string } }) => void
  >();
  readonly listeners: Array<(method: string, params: any) => void> = [];

  constructor(private readonly ws: WebSocket) {
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id) this.pending.get(msg.id)?.(msg);
      else for (const l of this.listeners) l(msg.method, msg.params);
    });
  }

  static async connect(url: string): Promise<Cdp> {
    const ws = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', () => reject(new Error('Could not connect to the browser.')));
    });
    return new Cdp(ws);
  }

  send(method: string, params: object = {}): Promise<any> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, (msg) =>
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result),
      );
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.ws.close();
  }
}

/* ------------------------------- small helpers ------------------------------- */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const step = (text: string) => console.log(`  - ${text}`);

async function waitFor<T>(
  what: string,
  fn: () => Promise<T | null | undefined | false>,
  timeoutMs = 15_000,
): Promise<T> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await fn().catch(() => null);
    if (value) return value;
    if (Date.now() > until) throw new Error(`Timed out waiting for ${what}`);
    await sleep(100);
  }
}

function findBrowser(): string {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('No Edge or Chrome found. Install one to run the UI check.');
  return found;
}

/* ----------------------------------- main ----------------------------------- */

async function main() {
  const problems: string[] = [];
  const cleanup: Array<() => Promise<void> | void> = [];
  const finish = async () => {
    for (const fn of cleanup.reverse()) await Promise.resolve(fn()).catch(() => undefined);
  };

  try {
    /* backend: own table, own API */
    console.log('Starting DynamoDB Local, the API and the page...');
    const stack = await startStack({ apiPort: API_PORT, webOrigin: PAGE_URL, name: 'UI' });
    cleanup.push(() => stack.stop());
    const mails = stack.mails;

    process.env.VITE_API_URL = `http://localhost:${API_PORT}`;
    const vite = await createVite({
      root: 'apps/test-ui',
      configFile: 'apps/test-ui/vite.config.ts',
      server: { port: PAGE_PORT, strictPort: true },
      logLevel: 'error',
    });
    await vite.listen();
    cleanup.push(() => vite.close());

    /* the browser */
    const profileDir = mkdtempSync(join(tmpdir(), 'sss-ui-check-'));
    const browser: ChildProcess = spawn(
      findBrowser(),
      [
        '--headless=new',
        `--remote-debugging-port=${DEBUG_PORT}`,
        `--user-data-dir=${profileDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--window-size=1200,2400',
        'about:blank',
      ],
      { stdio: 'ignore' },
    );
    cleanup.push(() => {
      if (browser.pid)
        spawnSync('taskkill', ['/pid', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
      browser.kill();
      return sleep(500).then(() => rmSync(profileDir, { recursive: true, force: true }));
    });

    const target = await waitFor('the browser to start', async () => {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const pages = (await res.json()) as Array<{ type: string; webSocketDebuggerUrl: string }>;
      return pages.find((p) => p.type === 'page');
    });
    const cdp = await Cdp.connect(target.webSocketDebuggerUrl);
    cleanup.push(() => cdp.close());

    cdp.listeners.push((method, p) => {
      if (
        method === 'Runtime.consoleAPICalled' &&
        ['error', 'warning', 'assert'].includes(p.type)
      ) {
        problems.push(
          `console.${p.type}: ${(p.args ?? []).map((a: any) => a.value ?? a.description).join(' ')}`,
        );
      }
      if (method === 'Runtime.exceptionThrown')
        problems.push(
          `uncaught exception: ${p.exceptionDetails?.text} ${p.exceptionDetails?.exception?.description ?? ''}`,
        );
      if (method === 'Log.entryAdded' && ['error', 'warning'].includes(p.entry.level)) {
        problems.push(`browser log (${p.entry.level}): ${p.entry.text} ${p.entry.url ?? ''}`);
      }
    });
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Page.enable');

    // Self-test: prove the check really sees console errors and exceptions before trusting "none".
    await cdp.send('Runtime.evaluate', { expression: "console.error('self-test error')" });
    await cdp.send('Runtime.evaluate', {
      expression: "setTimeout(() => { throw new Error('self-test exception') })",
    });
    await waitFor(
      'the self-test to be seen',
      async () =>
        problems.some((p) => p.includes('self-test error')) &&
        problems.some((p) => p.includes('self-test exception')),
    );
    problems.length = 0;
    step('self-test: a console error and an exception are detected');

    /* page helpers */
    const evaluate = async <T>(expression: string): Promise<T> => {
      const r = await cdp.send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails)
        throw new Error(
          `page script failed: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`,
        );
      return r.result.value as T;
    };
    const setValue = (id: string, value: string) =>
      evaluate(
        `(() => { const e = document.getElementById('f-${id}'); if (!e) throw new Error('no field ${id}'); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`,
      );
    const getValue = (id: string) => evaluate<string>(`document.getElementById('f-${id}').value`);
    const setMultiple = (id: string, values: string[]) =>
      evaluate(
        `(() => { const e = document.getElementById('f-${id}'); for (const o of e.options) o.selected = ${JSON.stringify(values)}.includes(o.value); })()`,
      );
    const optionValues = (id: string) =>
      evaluate<string[]>(`[...document.getElementById('f-${id}').options].map(o => o.value)`);

    /** Clicks a button and waits for its output. Returns the HTTP status and parsed JSON. */
    const click = async (name: string, expectedStatus: number | null = 200) => {
      await evaluate(`document.getElementById('btn-${name}').click()`);
      const text = await waitFor(`the answer to ${name}`, async () => {
        const t = await evaluate<string>(`document.getElementById('out-${name}').textContent`);
        return t && t !== '...' ? t : null;
      });
      const newline = text.indexOf('\n');
      const status = Number(text.slice(0, newline < 0 ? undefined : newline));
      let body: any = null;
      try {
        body = newline < 0 ? null : JSON.parse(text.slice(newline + 1));
      } catch {
        body = text;
      }
      if (expectedStatus !== null && status !== expectedStatus) {
        problems.push(`${name}: expected HTTP ${expectedStatus} but got ${text.slice(0, 300)}`);
      }
      return { status, body, text };
    };

    const login = async (email: string) => {
      await setValue('email', email);
      await click('start-otp');
      const mail = [...mails].reverse().find((m) => m.to === email)!;
      await setValue('code', mail.text);
      await click('verify');
    };
    const switchTo = async (email: string) => {
      await setValue('user', email);
      const shown = await waitFor('the user switch', async () => {
        const t = await evaluate<string>(`document.getElementById('current-user').textContent`);
        return t.includes(email) ? t : null;
      });
      return shown;
    };

    /* ----------------------------- the walkthrough ----------------------------- */
    console.log('Opening the page...');
    await cdp.send('Page.navigate', { url: PAGE_URL });
    await waitFor('the page to build', () =>
      evaluate<boolean>(
        `!!document.getElementById('btn-start-otp') && !!document.getElementById('btn-draw')`,
      ),
    );
    step('page loaded with all sections');
    const apiError = await evaluate<boolean>(`!!document.getElementById('api-error')`);
    if (apiError) problems.push('the page says it cannot reach the API');

    const people = ['a@ui.check', 'b@ui.check', 'c@ui.check'];
    const extra = 'd@ui.check';
    for (const email of [...people, extra, 'ops@local.test']) await login(email);
    step('logged in 5 users (switcher keeps them all)');
    const savedUsers = await optionValues('user');
    if (savedUsers.length !== 5)
      problems.push(`switcher lists ${savedUsers.length} users, expected 5`);

    // the organizer creates the event; the gift day is 5 days away so the countdown applies
    const giftDay = new Date(Date.now() + 5 * 86_400_000 + 5.5 * 3_600_000)
      .toISOString()
      .slice(0, 10);
    await switchTo(people[0]!);
    await setValue('giftDay', giftDay);
    const created = await click('create-event', 201);
    const eventId = await getValue('eventId');
    const inviteCode = await getValue('inviteCode');
    if (!eventId || inviteCode !== created.body?.inviteCode)
      problems.push('create event did not fill in the ids');
    step('created an event');

    for (const email of [people[1]!, people[2]!, extra]) {
      await switchTo(email);
      await click('get-invite');
      await click('join');
    }
    await switchTo(extra);
    await click('leave'); // one friend leaves before the draw
    step('3 friends joined with the invite code; a 4th joined and left');

    // profiles and a wishlist
    for (const [i, email] of people.entries()) {
      await switchTo(email);
      await setValue('sampleNo', String(i + 1));
      await evaluate(`document.getElementById('btn-fill-sample').click()`);
      await click('save-profile');
      const mine = await click('get-profile');
      if (!mine.body?.profileDone) problems.push(`profile of ${email} not saved`);
    }
    await switchTo(people[1]!);
    await click('load-catalog');
    await setMultiple('wish', ['books-01', 'music-02']);
    await click('save-wishlist');
    step('profiles saved with the sample button; wishlist saved');

    // organizer: members, stats, rules, check, draw
    await switchTo(people[0]!);
    await click('org-members');
    const memberIds = (await optionValues('ruleFrom')).filter(Boolean);
    if (memberIds.length < 3) problems.push('rule dropdowns were not filled from the members list');
    await click('org-stats');
    await setValue('ruleFrom', memberIds[0]!);
    await setValue('ruleTo', memberIds[1]!);
    await click('add-rule', 201);
    await click('list-rules');
    await click('delete-rule'); // the rule id was filled in by "Add rule"
    const checked = await click('draw-check');
    if (checked.body?.ok !== true) problems.push('draw check should be ok');
    const noFix = await click('apply-fix', null);
    if (!noFix.text.startsWith('ERROR:'))
      problems.push('apply-fix without a check should explain itself on the page');
    const drawn = await click('draw');
    if (drawn.body?.status !== 'DRAWN') problems.push('draw did not return DRAWN');
    step('organizer saw members/stats, added and deleted a rule, checked and drew');

    // everyone: match, catalog, suggestions, order
    for (const email of people) {
      await switchTo(email);
      const match = await click('match');
      if (!match.body?.receiver?.nickname) problems.push(`no match for ${email}`);
      await click('my-catalog');
      await click('suggestions');
      const options = await optionValues('productId');
      if (options.filter(Boolean).length < 3)
        problems.push('suggestions did not fill the product dropdown');
      await click('place-order', 201);
      const incoming = await click('incoming');
      if (incoming.body?.status !== 'NONE' && incoming.body?.status !== 'ON_ITS_WAY')
        problems.push('unexpected incoming status');
    }
    step('everyone saw their match, catalog and ideas, and placed an order');

    // chat: dropdowns only
    const textBoxesInChat = await evaluate<number>(
      `[...document.querySelectorAll('section')].find(s => s.querySelector('h2')?.textContent.startsWith('Chats')).querySelectorAll('textarea, input:not([type=checkbox])').length`,
    );
    if (textBoxesInChat !== 0)
      problems.push(`the chat section has ${textBoxesInChat} free-text inputs`);
    for (const email of people) {
      await switchTo(email);
      await setValue('thread', 'to-my-receiver');
      await click('send-question', 201);
    }
    for (const email of people) {
      await switchTo(email);
      await setValue('thread', 'to-my-santa');
      const seen = await click('list-messages');
      if (!seen.body?.messages?.some((m: any) => m.questionId))
        problems.push(`${email} did not receive the question`);
      await click('send-answer', 201);
    }
    await setValue('thread', 'event');
    const stickers = await optionValues('sticker');
    if (!stickers.includes('cheer-cant-wait'))
      problems.push('event thread should offer the cheers');
    await setValue('sticker', 'cheer-cant-wait');
    await click('send-sticker', 201);
    step('questions, answers and an event cheer sent through dropdowns');

    // the gifts arrive (the simulator needs 30 seconds per step; the check fast-forwards the clock)
    await switchTo('ops@local.test');
    const shipped = await click('ops-orders');
    if (shipped.body?.orders?.length !== 3)
      problems.push(`ops should see 3 orders, saw ${shipped.body?.orders?.length}`);
    for (let i = 0; i < 3; i++) {
      stack.advanceClock(31_000);
      await click('run-fulfilment');
    }
    step('ops list shows 3 parcels; the simulator moved them to DELIVERED');

    for (const email of people) {
      await switchTo(email);
      const incoming = await click('incoming');
      if (incoming.body?.status !== 'DELIVERED' || !incoming.body?.product?.title)
        problems.push(`${email}: gift not delivered`);
      await setValue('thread', 'to-my-santa');
      await setValue('sticker', 'thank-you-santa');
      await click('send-sticker', 201);
      await setValue('reaction', 'loved-it');
      const reacted = await click('react');
      if (reacted.body?.myReaction?.id !== 'loved-it')
        problems.push(`${email}: unboxing reaction not saved`);
      await click('react', 409); // a second reaction is refused, as expected
      const game = await click('reveal');
      if (game.body?.canGuess !== true)
        problems.push(`${email}: should be able to guess the Santa`);
      await setValue('guessName', 'Santa Claus');
      const guessed = await click('guess');
      if (guessed.body?.guessed !== true) problems.push(`${email}: guess not saved`);
      await click('guess', 409); // one guess only, as expected
      const notes = await click('notifications');
      if (!notes.body?.notifications?.some((n: any) => n.type === 'GIFT_ARRIVED'))
        problems.push(`${email}: no "arrived" notification`);
      await click('read-notifications');
    }
    step(
      'receivers saw the delivered gift, said thanks with a sticker, sent an unboxing reaction, guessed their Santa, read notifications',
    );

    // reveal day: the organizer reveals; nobody typed the right name, so nobody is a detective
    await switchTo(people[0]!);
    const shown = await click('reveal-now');
    const board = shown.body?.leaderboard;
    if (shown.body?.revealed !== true || board?.guesses !== 3 || board?.correct !== 0)
      problems.push(`reveal: unexpected result ${JSON.stringify(shown.body)}`);
    if (!shown.body?.mySecretSanta?.nickname) problems.push('reveal: the organizer sees no Santa');
    await click('reveal-now', 409); // revealing twice is refused, as expected
    step('the organizer revealed the Santas: 3 guesses, 0 right, each Santa shown by nickname');

    // demo helpers
    await switchTo('ops@local.test');
    await click('run-reminders');
    const quiet = await click('run-reminders');
    if (quiet.body?.sent !== 0) problems.push('a second normal reminder run should send nothing');
    const forced = await click('run-reminders-force');
    if (!(forced.body?.sent >= 3))
      problems.push(`forced reminders should send some, sent ${forced.body?.sent}`);
    await click('ops-advance', 409); // already delivered: refused, as expected
    step('dev helpers: reminders (normal and forced) and fulfilment');

    // a regular user is refused ops and dev buttons (expected 403 responses)
    await switchTo(people[0]!);
    await click('run-reminders-force', 403);
    await click('ops-orders', 403);

    await sleep(300); // let any late browser log arrive
    if (process.env.UI_CHECK_SCREENSHOT) {
      // The page is very tall (every button keeps its output), so capture the top of it only.
      await evaluate(`window.scrollTo(0, 0)`);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      mkdirSync(dirname(process.env.UI_CHECK_SCREENSHOT), { recursive: true });
      writeFileSync(process.env.UI_CHECK_SCREENSHOT, Buffer.from(shot.data, 'base64'));
    }
    // Every output sits in an open <details>, and one button clears them all.
    const layout = await evaluate<{ pres: number; open: number; filled: number }>(
      `({ pres: document.querySelectorAll('pre[id^="out-"]').length,
         open: document.querySelectorAll('details[open] > pre[id^="out-"]').length,
         filled: [...document.querySelectorAll('pre[id^="out-"]')].filter(p => p.textContent).length })`,
    );
    if (layout.pres === 0 || layout.open !== layout.pres) {
      problems.push(
        `every output should be inside <details open> (${layout.open} of ${layout.pres})`,
      );
    }
    if (layout.filled === 0) problems.push('expected some outputs to be filled before clearing');
    await evaluate(`document.getElementById('btn-clear-all').click()`);
    const afterClear = await evaluate<number>(
      `[...document.querySelectorAll('pre[id^="out-"]')].filter(p => p.textContent).length`,
    );
    if (afterClear !== 0) problems.push(`"Clear all outputs" left ${afterClear} outputs filled`);
    step(`${layout.pres} outputs in <details open>; "Clear all outputs" emptied ${layout.filled}`);

    // Expected refusals (403/409) show up as browser "Failed to load resource" lines; ignore exactly those.
    const expectedRefusals = problems.filter((p) => /status of (403|409)/.test(p));
    const real = problems.filter((p) => !expectedRefusals.includes(p));

    console.log('');
    if (real.length > 0) {
      console.log(`UI CHECK FAILED (${real.length}):`);
      for (const p of real) console.log(`  x ${p}`);
      process.exitCode = 1;
    } else {
      console.log(
        `UI CHECK PASSED: ${expectedRefusals.length} expected 403/409 refusals, no console errors, no exceptions.`,
      );
    }
  } catch (err) {
    console.error(`UI CHECK CRASHED: ${err instanceof Error ? err.message : String(err)}`);
    for (const p of problems) console.error(`  x ${p}`);
    process.exitCode = 1;
  } finally {
    await finish();
    process.exit(process.exitCode ?? 0);
  }
}

void main();

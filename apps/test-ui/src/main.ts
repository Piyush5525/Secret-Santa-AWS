/**
 * The bare test page: plain DOM, no styling, no UI library. One section per API group, every
 * button prints the raw response in a <pre> under it. All network calls go through ./api.ts.
 *
 * Handy ids for scripts: buttons are "btn-<name>", their output is "out-<name>", inputs are "f-<name>".
 */
import { createApi, type ApiResult, type ChatMessageInput, type ThreadName } from './api';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/* ------------------------------------------------------------------ */
/* Saved users (up to 8, in sessionStorage)                            */
/* ------------------------------------------------------------------ */

interface Session {
  email: string;
  token: string;
  expiresAt?: string;
}

const SESSIONS_KEY = 'sss.sessions';
const CURRENT_KEY = 'sss.current';
const CONTEXT_KEY = 'sss.context';
const MAX_SESSIONS = 8;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch {
    /* sessionStorage can be unavailable; the page still works for this visit */
  }
}

let sessions: Session[] = readJson<Session[]>(SESSIONS_KEY, []);
let currentEmail: string | null = (() => {
  try {
    return sessionStorage.getItem(CURRENT_KEY);
  } catch {
    return null;
  }
})();

const currentSession = (): Session | null => sessions.find((s) => s.email === currentEmail) ?? null;

const api = createApi({ baseUrl: API_URL, getToken: () => currentSession()?.token ?? null });

/* ------------------------------------------------------------------ */
/* Tiny DOM helpers                                                    */
/* ------------------------------------------------------------------ */

type Anything = ApiResult<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const app = document.getElementById('app')!;
app.textContent = '';

function section(title: string): HTMLElement {
  const s = h('section', {}, h('h2', {}, title));
  app.append(s);
  return s;
}

const fields = new Map<string, HTMLInputElement | HTMLSelectElement>();

function input(parent: HTMLElement, id: string, label: string, value = '', type = 'text') {
  const el = h('input', { id: `f-${id}`, type, value });
  fields.set(id, el);
  parent.append(h('label', {}, `${label} `, el), ' ');
  return el;
}

function checkbox(parent: HTMLElement, id: string, label: string) {
  const el = h('input', { id: `f-${id}`, type: 'checkbox' });
  fields.set(id, el);
  parent.append(h('label', {}, el, ` ${label}`), ' ');
  return el;
}

function select(
  parent: HTMLElement,
  id: string,
  label: string,
  options: Array<[value: string, text: string]>,
  multiple = false,
) {
  const el = h('select', { id: `f-${id}`, ...(multiple ? { multiple: '', size: '6' } : {}) });
  fields.set(id, el);
  fillSelect(el, options);
  parent.append(h('label', {}, `${label} `, el), ' ');
  return el;
}

function fillSelect(el: HTMLSelectElement, options: Array<[string, string]>): void {
  el.textContent = '';
  for (const [value, text] of options) el.append(h('option', { value }, text));
}

const get = (id: string): string => fields.get(id)?.value.trim() ?? '';
const set = (id: string, value: string): void => {
  const el = fields.get(id);
  if (el) el.value = value;
};
const selectedValues = (id: string): string[] => {
  const el = fields.get(id) as HTMLSelectElement | undefined;
  return el ? [...el.selectedOptions].map((o) => o.value) : [];
};
const setSelected = (id: string, values: string[]): void => {
  const el = fields.get(id) as HTMLSelectElement | undefined;
  if (el) for (const o of el.options) o.selected = values.includes(o.value);
};
const checked = (id: string): boolean =>
  (fields.get(id) as HTMLInputElement | undefined)?.checked === true;

/** The page's only styling: long lines (tokens, ids) wrap instead of forcing a sideways scroll. */
const WRAP = 'white-space: pre-wrap; word-break: break-all';

/** A button with its own output area underneath. `after` runs with the response when it arrives. */
function action(
  parent: HTMLElement,
  id: string,
  label: string,
  run: () => Promise<Anything>,
  after?: (res: Anything) => void,
): void {
  const out = h('pre', { id: `out-${id}`, style: WRAP });
  const button = h('button', { id: `btn-${id}`, type: 'button' }, label);
  button.addEventListener('click', async () => {
    out.textContent = '...';
    try {
      const res = await run();
      out.textContent = `${res.status}\n${JSON.stringify(res.body, null, 2)}`;
      after?.(res);
    } catch (err) {
      out.textContent = `ERROR: ${err instanceof Error ? err.message : String(err)}`;
    }
  });
  // The output sits in a <details open>, so a long response can be folded away with one click.
  parent.append(
    h('div', {}, button, h('details', { open: '' }, h('summary', {}, 'Response'), out)),
  );
}

/** The event id every "my event" button uses. */
function eventId(): string {
  const id = get('eventId');
  if (!id)
    throw new Error('Fill in the event id first (create an event, or join with an invite code).');
  return id;
}

/* ------------------------------------------------------------------ */
/* The page                                                            */
/* ------------------------------------------------------------------ */

interface Named {
  id: string;
  label: string;
}
interface Constants {
  categories: string[];
  interestTags: string[];
  cities: Array<{ name: string; state: string }>;
  otherCity: string;
  states: string[];
  chatQuestions: Array<Named & { answers: Named[] }>;
  stickers: Named[];
  eventCheers: Named[];
  reactions: Array<{ id: string; label: string; emoji: string }>;
}

async function main(): Promise<void> {
  const loaded = await api.constants();
  if (!loaded.ok) {
    app.append(
      h(
        'p',
        { id: 'api-error' },
        `Cannot reach the API at ${API_URL}. Start it with "npm run dev", then reload.`,
      ),
    );
    return;
  }
  const c = loaded.body as unknown as Constants;
  const pairs = (xs: string[]): Array<[string, string]> => xs.map((x) => [x, x]);

  app.append(
    h(
      'p',
      { id: 'api-url' },
      `API: ${API_URL}. Login codes are printed in the API terminal ([DEV OTP]).`,
    ),
  );

  const clearAll = h('button', { id: 'btn-clear-all', type: 'button' }, 'Clear all outputs');
  clearAll.addEventListener('click', () => {
    for (const pre of document.querySelectorAll('pre[id^="out-"]')) pre.textContent = '';
  });
  app.append(clearAll);

  buildUserBox();
  buildContextBox();
  buildEvents();
  buildProfile(c, pairs);
  buildOrganizer();
  buildMatch(c);
  buildGuess();
  buildChats(c);
  buildNotifications();
  buildLeave();
  buildOps();
  renderUsers();
}

/* ---- current user ---- */

let renderUsers: () => void = () => {};

function buildUserBox(): void {
  const box = section('Current user');
  input(box, 'email', 'Email', 'friend1@example.com');
  action(box, 'start-otp', 'Start OTP', () => api.startOtp(get('email')));
  input(box, 'code', 'Code (from the API terminal)');
  action(
    box,
    'verify',
    'Verify',
    () => api.verifyOtp(get('email'), get('code')),
    (res) => {
      if (!res.ok) return;
      const session: Session = {
        email: get('email').toLowerCase(),
        token: res.body.token,
        expiresAt: res.body.expiresAt,
      };
      sessions = sessions.filter((s) => s.email !== session.email);
      sessions.push(session);
      while (sessions.length > MAX_SESSIONS) {
        const oldest = sessions.findIndex((s) => s.email !== session.email);
        sessions.splice(oldest, 1);
      }
      currentEmail = session.email;
      writeStore(SESSIONS_KEY, sessions);
      writeStore(CURRENT_KEY, currentEmail);
      renderUsers();
    },
  );

  const switcher = select(box, 'user', 'Saved users (switch)', []);
  const status = h('p', { id: 'current-user' });
  const token = h('code', { id: 'current-token', style: WRAP });
  switcher.addEventListener('change', () => {
    currentEmail = switcher.value || null;
    writeStore(CURRENT_KEY, currentEmail ?? '');
    renderUsers();
  });
  const remove = h('button', { id: 'btn-remove-user', type: 'button' }, 'Remove this user');
  remove.addEventListener('click', () => {
    sessions = sessions.filter((s) => s.email !== currentEmail);
    currentEmail = sessions[0]?.email ?? null;
    writeStore(SESSIONS_KEY, sessions);
    writeStore(CURRENT_KEY, currentEmail ?? '');
    renderUsers();
  });
  box.append(remove, status, h('div', {}, 'Token: ', token));

  renderUsers = () => {
    fillSelect(
      switcher,
      sessions.map((s) => [s.email, s.email]),
    );
    if (currentEmail) switcher.value = currentEmail;
    const s = currentSession();
    status.textContent = s
      ? `Acting as: ${s.email} (${sessions.length} of ${MAX_SESSIONS} saved users)`
      : 'Nobody is logged in.';
    token.textContent = s?.token ?? '';
  };
}

/* ---- ids that several sections share ---- */

function buildContextBox(): void {
  const box = section('Current ids (filled in for you, editable)');
  for (const [id, label] of [
    ['eventId', 'Event id'],
    ['inviteCode', 'Invite code'],
    ['orderId', 'Order id'],
    ['ruleId', 'Rule id'],
  ] as const) {
    const el = input(box, id, label, readJson<Record<string, string>>(CONTEXT_KEY, {})[id] ?? '');
    el.addEventListener('input', saveContext);
  }
}

function saveContext(): void {
  writeStore(CONTEXT_KEY, {
    eventId: get('eventId'),
    inviteCode: get('inviteCode'),
    orderId: get('orderId'),
    ruleId: get('ruleId'),
  });
}

function setContext(id: string, value: string): void {
  set(id, value);
  saveContext();
}

/* ---- events and invites ---- */

function buildEvents(): void {
  const box = section('Events and invites');
  input(box, 'eventName', 'Event name', 'Office Santa');
  input(box, 'budget', 'Budget (INR)', '1000', 'number');
  input(box, 'giftDay', 'Gift day', '2026-12-25');
  action(
    box,
    'create-event',
    'Create event',
    () =>
      api.createEvent({
        name: get('eventName'),
        budgetInr: Number(get('budget')),
        giftDay: get('giftDay'),
      }),
    (res) => {
      if (!res.ok) return;
      setContext('eventId', res.body.eventId);
      setContext('inviteCode', res.body.inviteCode);
    },
  );
  action(box, 'get-invite', 'Look up invite code', () => api.invite(get('inviteCode')));
  action(
    box,
    'join',
    'Join with invite code',
    () => api.join(get('inviteCode')),
    (res) => {
      if (res.ok) setContext('eventId', res.body.eventId);
    },
  );
  action(
    box,
    'my-events',
    'My events',
    () => api.myEvents(),
    (res) => {
      // Convenience: if the current event id is empty or not one of mine, use my first event.
      const mine: Array<{ eventId: string }> = res.ok ? res.body.events : [];
      if (mine.length > 0 && !mine.some((e) => e.eventId === get('eventId'))) {
        setContext('eventId', mine[0]!.eventId);
      }
    },
  );
  action(box, 'get-event', 'Get event', () => api.getEvent(eventId()));
}

/* ---- profile and wishlist ---- */

const CITY_POOL = ['Pune', 'Delhi', 'Chennai', 'Kolkata', 'Jaipur', 'Hyderabad', 'Kochi', 'Patna'];

function buildProfile(c: Constants, pairs: (xs: string[]) => Array<[string, string]>): void {
  const box = section('Profile and wishlist');
  input(box, 'realName', 'Real name');
  select(box, 'city', 'City', [
    ...c.cities.map((x): [string, string] => [x.name, `${x.name}, ${x.state}`]),
    [c.otherCity, c.otherCity],
  ]);
  select(box, 'state', 'State (only for "Other")', pairs(c.states));
  input(box, 'address', 'Address');
  input(box, 'pincode', 'Pincode', '411001');
  input(box, 'phone', 'Phone');
  box.append(h('br'));
  for (let i = 1; i <= 3; i++) select(box, `like${i}`, `Like ${i}`, pairs(c.categories));
  box.append(h('br'));
  for (let i = 1; i <= 3; i++) select(box, `dislike${i}`, `Dislike ${i}`, pairs(c.categories));
  box.append(h('br'));
  select(box, 'tags', 'Interest tags (ctrl+click for several)', pairs(c.interestTags), true);

  input(box, 'sampleNo', 'Sample number', '1', 'number');
  const sample = h('button', { id: 'btn-fill-sample', type: 'button' }, 'Fill a sample profile');
  sample.addEventListener('click', () => {
    const n = Number(get('sampleNo')) || 1;
    set('realName', `Friend ${n}`);
    set('city', CITY_POOL[n % CITY_POOL.length]!);
    set('address', `${10 + n} Test Street, Sample Nagar`);
    set('pincode', '411001');
    set('phone', `98765432${String(10 + n).padStart(2, '0')}`);
    for (let k = 0; k < 3; k++) {
      set(`like${k + 1}`, c.categories[(n * 3 + k) % 12]!);
      set(`dislike${k + 1}`, c.categories[(n * 3 + 3 + k) % 12]!);
    }
    setSelected('tags', ['reading', 'coffee']);
  });
  box.append(sample);

  action(box, 'save-profile', 'Save profile', () =>
    api.putProfile(eventId(), {
      realName: get('realName'),
      city: get('city'),
      ...(get('city') === c.otherCity ? { state: get('state') } : {}),
      address: get('address'),
      pincode: get('pincode'),
      phone: get('phone'),
      likes: [get('like1'), get('like2'), get('like3')],
      dislikes: [get('dislike1'), get('dislike2'), get('dislike3')],
      interestTags: selectedValues('tags'),
    }),
  );
  action(box, 'get-profile', 'Get my profile', () => api.getProfile(eventId()));

  select(box, 'wish', 'Wishlist (up to 10)', [['', '(load the catalog first)']], true);
  action(
    box,
    'load-catalog',
    'Load full catalog',
    () => api.catalog(),
    (res) => {
      if (!res.ok) return;
      const options = res.body.products.map(
        (p: {
          productId: string;
          title: string;
          category: string;
          priceInr: number;
        }): [string, string] => [p.productId, `${p.title} (${p.category}, ₹${p.priceInr})`],
      );
      fillSelect(fields.get('wish') as HTMLSelectElement, options);
      fillSelect(fields.get('productId') as HTMLSelectElement, options);
    },
  );
  action(box, 'save-wishlist', 'Save wishlist', () =>
    api.putWishlist(eventId(), selectedValues('wish')),
  );
}

/* ---- organizer ---- */

function buildOrganizer(): void {
  const box = section('Organizer');
  action(
    box,
    'org-members',
    'Members (real names)',
    () => api.organizerMembers(eventId()),
    (res) => {
      if (!res.ok) return;
      const options = res.body.members.map(
        (m: { memberId: string; realName: string | null }): [string, string] => [
          m.memberId,
          m.realName ?? `(no profile yet) ${m.memberId.slice(0, 6)}`,
        ],
      );
      fillSelect(fields.get('ruleFrom') as HTMLSelectElement, options);
      fillSelect(fields.get('ruleTo') as HTMLSelectElement, options);
    },
  );
  action(box, 'org-stats', 'Stats', () => api.organizerStats(eventId()));
  action(box, 'list-rules', 'List rules', () => api.listRules(eventId()));

  select(box, 'ruleFrom', 'From', [['', '(load members first)']]);
  select(box, 'ruleTo', 'To', [['', '(load members first)']]);
  checkbox(box, 'twoWay', 'both ways');
  action(
    box,
    'add-rule',
    'Add rule',
    () =>
      api.addRule(eventId(), {
        fromMemberId: get('ruleFrom'),
        toMemberId: get('ruleTo'),
        twoWay: checked('twoWay'),
      }),
    (res) => {
      if (res.ok) setContext('ruleId', res.body.ruleId);
    },
  );
  action(box, 'delete-rule', 'Delete rule (by rule id)', () =>
    api.deleteRule(eventId(), get('ruleId')),
  );

  let lastFixes: Array<{ ruleId: string }> = [];
  action(
    box,
    'draw-check',
    'Check draw',
    () => api.drawCheck(eventId()),
    (res) => {
      lastFixes = res.ok && res.body.ok === false ? res.body.fixes : [];
    },
  );
  action(box, 'apply-fix', 'Apply the first suggested fix (removes that rule)', async () => {
    const first = lastFixes[0];
    if (!first) throw new Error('Run "Check draw" first; there is no suggested fix to apply.');
    return api.deleteRule(eventId(), first.ruleId);
  });
  action(box, 'draw', 'Draw!', () => api.draw(eventId()));
  action(box, 'draw-reset', 'Reset the draw (local dev only)', () => api.drawReset(eventId()));
}

/* ---- my match, catalog, suggestions, order, incoming ---- */

function buildMatch(c: Constants): void {
  const box = section('My match, gifts and orders');
  action(box, 'match', 'My match', () => api.match(eventId()));

  select(box, 'productId', 'Product to order', [['', '(load a catalog first)']]);
  const fillProducts = (products: Array<{ productId: string; title: string; priceInr: number }>) =>
    fillSelect(
      fields.get('productId') as HTMLSelectElement,
      products.map((p): [string, string] => [p.productId, `${p.title} (₹${p.priceInr})`]),
    );
  action(
    box,
    'my-catalog',
    'Catalog for my receiver',
    () => api.myCatalog(eventId()),
    (res) => {
      if (res.ok) fillProducts(res.body.products);
    },
  );
  action(
    box,
    'suggestions',
    'Gift suggestions',
    () => api.suggestions(eventId()),
    (res) => {
      if (res.ok)
        fillProducts(
          res.body.ideas.map(
            (i: { product: { productId: string; title: string; priceInr: number } }) => i.product,
          ),
        );
    },
  );
  action(
    box,
    'place-order',
    'Place order',
    () => api.placeOrder(eventId(), get('productId')),
    (res) => {
      if (res.ok) setContext('orderId', res.body.orderId);
    },
  );

  const incoming = section('Incoming gift (as the receiver)');
  action(incoming, 'incoming', 'My incoming gift', () => api.incoming(eventId()));
  select(
    incoming,
    'reaction',
    'Unboxing reaction',
    c.reactions.map((r): [string, string] => [r.id, `${r.emoji} ${r.label}`]),
  );
  action(incoming, 'react', 'Send my reaction (after delivery)', () =>
    api.react(eventId(), get('reaction')),
  );
}

/* ---- guess your Santa ---- */

function buildGuess(): void {
  const box = section('Guess your Santa');
  action(box, 'reveal', 'Game status / reveal results', () => api.reveal(eventId()));
  input(box, 'guessName', 'Who is my Santa? (their real name)');
  action(box, 'guess', 'Send my guess (after delivery, once)', () =>
    api.guess(eventId(), get('guessName')),
  );
  action(box, 'reveal-now', 'Reveal the Santas (organizer)', () => api.revealNow(eventId()));
}

/* ---- chats: dropdowns only, never a text box ---- */

function buildChats(c: Constants): void {
  const box = section('Chats (fixed questions, answers and stickers only)');
  select(box, 'thread', 'Thread', [
    ['to-my-receiver', 'to-my-receiver (I am the Santa)'],
    ['to-my-santa', 'to-my-santa (I am the receiver)'],
    ['event', 'event (everyone)'],
  ]);
  select(
    box,
    'question',
    'Question',
    c.chatQuestions.map((q): [string, string] => [q.id, q.label]),
  );
  const answerSelect = select(box, 'answer', 'Answer', []);
  const stickerSelect = select(box, 'sticker', 'Sticker', []);

  const refreshAnswers = () => {
    const q = c.chatQuestions.find((x) => x.id === get('question'));
    fillSelect(
      answerSelect,
      (q?.answers ?? []).map((a): [string, string] => [a.id, a.label]),
    );
  };
  const refreshStickers = () => {
    const all = get('thread') === 'event' ? [...c.stickers, ...c.eventCheers] : c.stickers;
    fillSelect(
      stickerSelect,
      all.map((s): [string, string] => [s.id, s.label]),
    );
  };
  fields.get('question')!.addEventListener('change', refreshAnswers);
  fields.get('thread')!.addEventListener('change', refreshStickers);
  refreshAnswers();
  refreshStickers();

  const thread = () => get('thread') as ThreadName;
  const send = (message: ChatMessageInput) => api.postMessage(eventId(), thread(), message);
  action(box, 'list-messages', 'List messages in this thread', () =>
    api.messages(eventId(), thread()),
  );
  action(box, 'send-question', 'Send the question', () => send({ questionId: get('question') }));
  action(box, 'send-answer', 'Send the answer', () =>
    send({ questionId: get('question'), answerId: get('answer') }),
  );
  action(box, 'send-sticker', 'Send the sticker', () => send({ stickerId: get('sticker') }));
}

/* ---- notifications, leave ---- */

function buildNotifications(): void {
  const box = section('Notifications');
  action(box, 'notifications', 'My notifications', () => api.notifications());
  action(box, 'read-notifications', 'Mark all as read', () => api.readNotifications());
}

function buildLeave(): void {
  const box = section('Leave the event');
  action(box, 'leave', 'Leave this event', () => api.leave(eventId()));
}

/* ---- ops and demo helpers ---- */

function buildOps(): void {
  const box = section('Ops (log in as ops@local.test)');
  action(box, 'ops-orders', 'All orders to ship', () => api.opsOrders());
  action(box, 'ops-advance', 'Move the order (id above) one step forward', () =>
    api.opsAdvance(get('orderId')),
  );

  const dev = section('Dev helpers for demos (local only, need the ops user)');
  action(dev, 'run-fulfilment', 'Run the fulfilment simulator now', () => api.devRunFulfilment());
  action(dev, 'run-reminders', 'Run reminders now', () => api.devRunReminders(false));
  action(dev, 'run-reminders-force', 'Run reminders now (force: ignore once-a-day)', () =>
    api.devRunReminders(true),
  );
}

void main();

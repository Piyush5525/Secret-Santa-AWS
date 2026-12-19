# MASTER PROMPT: Secret Santa, Sorted

You are a senior backend engineer building the complete, production-quality backend of a web app called **Secret Santa, Sorted** for the AWS Winter Hacks hackathon (submission closes Sunday 20 December 2026, midnight IST).

**Scope of this build: backend first, on localhost only.**
- Build the complete backend and make it run on my laptop (localhost).
- The frontend is NOT being designed now. Build only a bare, unstyled test page (Section 9) so we can click through the flow. My teammate will design the real frontend later.
- Do NOT deploy to AWS and do NOT write AWS-specific code now. Design the code so AWS can be plugged in later without rewriting business logic (Section 3 and Section 12).

Read this whole prompt before writing any code. Then work **one stage at a time**. At the end of every stage:
1. Run every test and check listed under "Done when".
2. Print a short report: files created or changed, commands to run, test results, anything not finished.
3. **Stop and wait for me to say "next stage".** Never start the next stage on your own.

If something in this prompt is unclear or impossible, say so and propose the smallest fix. Never silently change a rule in Section 2.

---

## SECTION 1. What we are building

A fully anonymous Secret Santa gift exchange for friends who live in different Indian cities.

- An organizer creates an event and shares one invite link.
- Friends join with email + OTP (no password). Each gets a random festive nickname, like "Snowy Reindeer".
- Everyone fills a profile: real name, city, delivery address, top 3 liked categories, 3 disliked categories, interest tags, and a wishlist picked from our own catalog.
- The organizer adds rules ("Riya and Kabir must not be matched") and presses Draw.
- The draw puts everyone in **one big secret loop** (A gives to B, B to C, ... back to A). If the rules make that impossible, the app explains exactly why and offers one-tap fixes.
- Each Santa sees only the receiver's **nickname and tastes**, never the name, city or address.
- The Santa picks a gift from **our in-app catalog**, which is filtered to the receiver's liked categories and the budget. Disliked categories are blocked by the backend.
- **The platform places the order** and ships it to the receiver's hidden address. The parcel says "From: Secret Santa, Sorted".
- The receiver only sees "A gift is on its way", then "Your gift has arrived", and can send an anonymous "Thank you, Santa!" sticker.
- All chat is **predefined only**: fixed questions, tap-to-answer replies and stickers. No free typing anywhere.
- If someone leaves after the draw, the loop is repaired so that usually only one giver gets a new person.
- **Nobody ever learns who sent what.** There is no reveal day.

Users and roles:
- **Organizer**: creates the event, sees members' real names and profile status, adds rules, runs the draw, sees gift counts. Never sees who gives to whom, cities, addresses or the nickname-to-name mapping. The organizer is also a normal participant.
- **Member (Santa and receiver)**: every member is a Santa for one person and a receiver from one person.
- **Fulfilment (ops)**: a system role that moves orders through Placed, Packed, Shipped, Delivered. In the hackathon this is a simulator plus a small ops screen.

---

## SECTION 2. Non-negotiable privacy rules

These rules beat every other instruction. Write automated tests for each one (Stage 9).

1. No API response to a member ever contains another member's `realName`, `city`, `address`, `phone`, `userId` or `email`.
2. The organizer receives real names and profile status only. Never nicknames next to real names, never cities, addresses, assignments or orders per person.
3. A Santa receives only: receiver nickname, likes, dislikes, interest tags, wishlist products, event budget, the shared order-by date, and their own order.
4. A receiver never receives anything that identifies their Santa: no giver id, nickname, name or timestamp pattern tied to a person. The product name is only shown after DELIVERED.
5. The full loop (assignments), all orders and all private info are read **only inside backend handlers**. The frontend never talks to the database directly.
6. Chat messages can only be a `questionId`, `answerId` or `stickerId` from the fixed lists in `packages/shared`. Any other field or value is rejected with `400 INVALID_MESSAGE`. Private-thread messages store `fromRole` (SANTA or RECEIVER), never a sender id.
7. One **order-by date per event**, the same for everyone, so dates can't hint at distance.
8. Disliked categories and over-budget items are rejected by the backend in `placeOrder`, not just hidden in the UI.
9. Every response goes through an explicit **DTO mapper** that whitelists fields. Never return raw database items.
10. Logs must never print real names, addresses, phones or emails. Use ids.

---

## SECTION 3. Tech stack and the "low dependency" rule

Keep third-party dependencies to the minimum. Build our own logic in plain TypeScript wherever it's reasonable. Only use the small libraries listed here (plus the AWS SDK for DynamoDB). Ask before adding anything else.

| Part | Choice |
| --- | --- |
| Language | TypeScript everywhere, strict mode |
| Repo | One monorepo with npm workspaces |
| Test frontend (now) | One bare page: plain HTML + vanilla TypeScript via Vite, no styling, no UI library |
| Backend | Plain TypeScript handler functions shaped like AWS Lambda handlers |
| Local API server | Node's built-in `http` module wrapping the same handlers (no Express) |
| Database | DynamoDB Local in Docker (same API as Amazon DynamoDB, so moving to AWS later needs no code change) |
| DB client | `@aws-sdk/client-dynamodb` + `@aws-sdk/lib-dynamodb` |
| Auth | Our own OTP provider: 6-digit code printed in the terminal, signed tokens with Node `crypto` |
| Gift ideas and fun messages | Our own rule-based scorer and message templates (no AI service) |
| Scheduler | Our own `setInterval` job runner |
| Tests | Vitest |
| Later (not now) | Cognito, Bedrock, EventBridge, Lambda, API Gateway, CDK, S3 + CloudFront (Section 12) |

**The key design idea: ports and adapters.** Every outside service sits behind an interface in `services/api/src/ports/`. Build only the `local` adapter now, in `src/adapters/local/`. Leave an empty `src/adapters/aws/README.md` saying what goes there later. One env variable `APP_ENV` picks the adapters (only `local` works now). Business logic and handlers never import an adapter directly; they get ports through one `createContext()` function.

Ports:
- `AuthProvider`: `startOtp(email)`, `verifyOtp(email, code) -> session`, `verifyToken(token) -> { userId, email, groups }`
- `Repository`: all reads and writes (Section 5)
- `GiftAdvisor`: `suggest(input) -> ideas[]`
- `MessageWriter`: `write(kind, context) -> text` (fun notifications)
- `Scheduler`: register recurring jobs
- `Mailer` (optional): send email; local adapter writes to the terminal

---

## SECTION 4. Repository layout

```
secret-santa-sorted/
  package.json               (npm workspaces)
  docker-compose.yml         (DynamoDB Local on port 8000)
  .env.example
  packages/
    shared/                  types, constants, DTOs, error codes
      src/types.ts
      src/constants/categories.ts
      src/constants/interestTags.ts
      src/constants/nicknames.ts
      src/constants/chat.ts        (questions, answers, stickers)
      src/constants/cities.ts      (Indian cities with state)
      src/errors.ts
    core/                    pure business logic, no I/O, 100% unit tested
      src/draw/feasibility.ts
      src/draw/blockingGroup.ts
      src/draw/buildLoop.ts
      src/draw/repairDropout.ts
      src/orderBy.ts
      src/catalogFilter.ts
      src/giftScore.ts
      src/nickname.ts
      src/validateMessage.ts
      test/*.test.ts
  services/
    api/
      src/handlers/*.ts      one file per endpoint, Lambda-shaped
      src/dto/*.ts           response mappers (privacy whitelist)
      src/ports/*.ts         interfaces
      src/adapters/local/*.ts
      src/adapters/aws/README.md   (placeholder only, built later)
      src/repo/*.ts          DynamoDB access
      src/jobs/*.ts          fulfilment simulator, reminders
      src/local-server.ts    Node http server for localhost
      test/*.test.ts
  apps/
    test-ui/                 bare unstyled test page (Section 9)
  seed/
    products.json            60 products
    images/*.svg             generated product images (no external image hosts)
    seed.ts                  creates table, loads products, optional demo event
  scripts/
    e2e-local.ts             full 6-user run against localhost
```

---

## SECTION 5. Data model (DynamoDB single table)

Table name from env `TABLE_NAME`. Keys `PK`, `SK`. One GSI `GSI1` with `GSI1PK`, `GSI1SK`.

| Item | PK | SK | Main attributes |
| --- | --- | --- | --- |
| Event | `EVENT#<eventId>` | `META` | name, budgetInr, giftDay, drawDate, orderBy, status (`OPEN`, `DRAWN`, `DONE`), inviteCode, organizerMemberId, createdAt |
| Invite lookup | `INVITE#<code>` | `META` | eventId |
| Member | `EVENT#<eventId>` | `MEMBER#<memberId>` | userId, nickname, status (`ACTIVE`, `LEFT`), profileDone, role (`ORGANIZER`, `MEMBER`) |
| User's events | `USER#<userId>` | `EVENT#<eventId>` | memberId, role |
| Private info | `MEMBER#<memberId>` | `PRIVATE` | realName, city, state, address, pincode, phone |
| Preferences | `MEMBER#<memberId>` | `PREFS` | likes[3], dislikes[3], interestTags[] |
| Wishlist item | `MEMBER#<memberId>` | `WISH#<productId>` | addedAt |
| Rule | `EVENT#<eventId>` | `RULE#<ruleId>` | fromMemberId, toMemberId, twoWay |
| Assignment | `EVENT#<eventId>` | `GIVES#<giverId>` | receiverId, threadId |
| Reverse assignment | `EVENT#<eventId>` | `GETS#<receiverId>` | giverId, threadId |
| Product | `PRODUCT#<productId>` | `META` | title, category, priceInr, imagePath, tags[]; GSI1PK=`CATALOG`, GSI1SK=`<category>#<productId>` |
| Order | `ORDER#<orderId>` | `META` | eventId, giverId, receiverId, productId, status, shipTo (snapshot copy of private info), history[] |
| Order by giver | `EVENT#<eventId>` | `ORDERFROM#<giverId>` | orderId |
| Order by receiver | `EVENT#<eventId>` | `ORDERTO#<receiverId>` | orderId |
| Message | `THREAD#<threadId>` | `MSG#<isoTime>#<msgId>` | fromRole (`SANTA`, `RECEIVER`, or nickname for event thread), questionId?, answerId?, stickerId? |
| Notification | `MEMBER#<memberId>` | `NOTIF#<isoTime>#<id>` | type, text, read |

Rules:
- `threadId` for each Santa-receiver pair is a random UUID created at draw time. The event chat thread is `EVENT-<eventId>`.
- Ids are random UUIDs. Invite codes are 8 characters from an unambiguous alphabet (no 0/O/1/I).
- All writes that must stay consistent (draw, repair, place order) use `TransactWriteItems`, in chunks of 100 if needed.

---

## SECTION 6. Shared constants (packages/shared)

- **Categories (12, fixed):** Books, Tech gadgets, Fashion, Beauty and skincare, Home decor, Stationery, Food and chocolates, Fitness, Music, Games, Plants, Handmade.
- **Interest tags (about 30):** e.g. reading, coffee, tea, travel, cricket, football, gaming, anime, cooking, baking, painting, photography, music, guitar, dance, yoga, gym, gardening, pets, movies, k-drama, coding, fashion, skincare, candles, journaling, board games, puzzles, sneakers, minimalism.
- **Nicknames:** 40 festive adjectives × 40 festive nouns ("Snowy", "Twinkly", "Jolly", ... × "Reindeer", "Snowflake", "Gingerbread", ...). Unique within an event.
- **Chat questions (about 12), each with its own fixed answer set:**
  - "Favourite colour?" → Red, Blue, Green, Pink, Black, White, Surprise me!
  - "Big or small gift?" → Big, Small, Surprise me!
  - "Sweet or savoury?" → Sweet, Savoury, Both
  - "Practical or fun?" → Practical, Fun, Both
  - "Tea or coffee?" → Tea, Coffee, Neither
  - "Indoor or outdoor person?" → Indoor, Outdoor, Both
  - "Do you like handmade things?" → Yes, No
  - "Favourite season?" → Summer, Monsoon, Winter
  - "Would you like something for your desk?" → Yes, No
  - "Any category you're loving lately?" → the 12 categories
  - Add 2 more in the same style.
- **Stickers (about 12):** ids and labels like `santa-wave`, `gift-box`, `snowman`, `xmas-tree`, `thank-you-santa`, `hot-cocoa`, `reindeer`, `star`, `bells`, `cookie`, `party`, `heart`. Draw them as small inline SVGs in the frontend; no image hosts.
- **Cities:** about 40 Indian cities with their state (Delhi, Mumbai, Pune, Bengaluru, Chennai, Hyderabad, Kolkata, Jaipur, Ahmedabad, Lucknow, Chandigarh, Indore, Bhopal, Kochi, Guwahati, Patna, ...) plus "Other" with a state picker.
- **Error codes:** `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `INVALID_INVITE`, `ALREADY_MEMBER`, `PROFILE_INCOMPLETE`, `DRAW_IMPOSSIBLE`, `ALREADY_DRAWN`, `NOT_DRAWN`, `TOO_FEW_MEMBERS` (minimum 3), `PRODUCT_NOT_ALLOWED`, `OVER_BUDGET`, `ALREADY_ORDERED`, `ORDER_LOCKED`, `INVALID_MESSAGE`, `REPAIR_REQUIRES_REDRAW`.

---

## SECTION 7. Core algorithms (packages/core, pure functions)

### 7.1 Allowed lists
For each active member `g`: allowed(g) = all active members except `g` and anyone blocked by a rule (`from=g,to=r`, or `twoWay` in either direction).

### 7.2 Feasibility and the blocking group
- Build a bipartite graph: givers on the left, receivers on the right, edges = allowed.
- Run Hopcroft-Karp (or Kuhn's algorithm; groups are under 100 people) to find a maximum matching.
- If the matching is perfect, the draw is feasible.
- If not, find the **blocking group** with König's theorem: start from an unmatched giver and do an alternating BFS. The set S of givers reached has |N(S)| < |S|. Return S and N(S).
- **Fix suggestions:** list the rules where `from` is in S and `to` is outside N(S) (removing one would let S reach someone new). Sort by how many members of S they touch. Return at most 3.
- Human message (organizer only, real names allowed): "Riya, Kabir and Meera can only give to each other. Remove one rule to fix it."

### 7.3 Building the loop
- Goal: **one single cycle** through all active members that uses only allowed edges.
- Randomized backtracking: shuffle members, start from a random one, and always try next the candidate with the fewest remaining options (ties random). Cap at 200,000 steps per attempt and 30 attempts.
- Fallback: take a random perfect matching (from 7.2 with shuffled order). It's a set of cycles. Remove 2-cycles by local swaps where allowed. Accept cycles of length 3 or more. Never accept a 2-cycle when n is 3 or more, unless no other valid result exists. In that case, return it with a `warning` field.
- The function takes an injectable random source, so tests are deterministic.

### 7.4 Order-by date (one per event)
- For each giver-receiver pair: delivery days = 2 if same city, 4 if same state, 6 if different state, plus 1 packing day.
- Event orderBy = giftDay minus the **maximum** over all pairs. If that is in the past, use tomorrow and flag `tight: true`.
- Store only the event-level date. Never return per-pair days.

### 7.5 Dropout repair
X leaves after the draw. Let A = giver to X, B = receiver from X.
1. If fewer than 3 active members remain, return `REPAIR_REQUIRES_REDRAW`.
2. If A→B is allowed: set A→B, new threadId for the A-B pair. Done. Notify A only.
3. Else find another giver C (C ≠ A, C's order not SHIPPED or DELIVERED) with current receiver D such that A→D and C→B are both allowed. Swap. Notify A and C only.
4. Else redraw only the members whose orders are not SHIPPED/DELIVERED, keeping shipped pairs fixed. If impossible, return `REPAIR_REQUIRES_REDRAW`.
- An order placed by A for X that is not yet SHIPPED becomes CANCELLED. An order placed **for** someone by X stays as-is if SHIPPED; otherwise CANCELLED and B is told "Your gift is being re-sent", nothing more.
- Old private threads involving X are archived (never shown again).

### 7.6 Catalog filter
allowed products for receiver R = products where category ∈ R.likes, category ∉ R.dislikes, priceInr ≤ budget, priceInr ≥ 40% of budget. Sort by score from 7.7.

### 7.7 Gift scorer (our own, no AI service)
score = 5 if in R's wishlist + 3 if category in likes + 1 per matching interest tag + (1 − |price − 0.8×budget| / budget).
Reason text from templates, e.g. "Matches their love of {tag} and fits your ₹{budget} budget." Return the top 5.

### 7.8 Message validation
Accept exactly one of: (`questionId`), (`questionId` + `answerId` where the answer belongs to that question), or (`stickerId`). Anything else → `INVALID_MESSAGE`. Who may send what:
- Santa in TO_MY_RECEIVER: questions and stickers.
- Receiver in TO_MY_SANTA: answers (to a question asked in that thread) and stickers.
- EVENT thread: stickers and a fixed set of event cheers ("Can't wait!", "Order placed!", "Gift arrived!").

---

## SECTION 8. API (REST, JSON)

Every request except auth carries `Authorization: Bearer <token>`. Every handler: verify token → load membership → check role → do the work → map with a DTO → return. Errors return `{ "error": { "code": "...", "message": "..." } }` with the right HTTP status.

| Method and path | Who | Does |
| --- | --- | --- |
| `POST /auth/start` | anyone | `{ email }` → sends OTP (local: prints it) |
| `POST /auth/verify` | anyone | `{ email, code }` → `{ token, expiresAt }` |
| `GET /constants` | anyone | categories, tags, cities, chat questions/answers, stickers |
| `GET /catalog` | member | all products (for the wishlist picker) |
| `POST /events` | user | create event → `{ eventId, inviteCode, inviteUrl }`; creator becomes organizer member with a nickname |
| `GET /invites/:code` | anyone | `{ eventName, budgetInr, giftDay }` only |
| `POST /invites/:code/join` | user | → `{ eventId, memberId, nickname }` |
| `GET /me/events` | user | events I'm in, with my role and nickname |
| `GET /events/:id` | member | event name, budget, giftDay, orderBy, status, member count |
| `PUT /events/:id/me/profile` | member | `{ realName, city, state, address, pincode, phone, likes[3], dislikes[3], interestTags[] }` (likes and dislikes must not overlap) |
| `GET /events/:id/me/profile` | member | my own profile |
| `PUT /events/:id/me/wishlist` | member | `{ productIds[] }` (max 10) |
| `GET /events/:id/organizer/members` | organizer | `[{ realName, profileDone, status }]`, no nicknames |
| `GET /events/:id/organizer/stats` | organizer | counts: joined, profilesDone, notOrdered, placed, shipped, delivered |
| `GET/POST/DELETE /events/:id/rules` | organizer | rules by member, shown with real names |
| `POST /events/:id/draw/check` | organizer | `{ ok }` or `{ ok:false, blockingGroup, message, fixes }` |
| `POST /events/:id/draw` | organizer | runs the draw; requires all profiles done and at least 3 members |
| `GET /events/:id/me/match` | member | `{ receiver: { nickname, likes, dislikes, interestTags, wishlist[] }, budgetInr, orderBy, myOrder? }` |
| `GET /events/:id/me/catalog` | member | filtered products for my receiver |
| `GET /events/:id/me/suggestions` | member | `{ ideas: [{ product, why }] }` |
| `POST /events/:id/me/order` | member | `{ productId }` → `{ orderId, status }` |
| `GET /events/:id/me/incoming` | member | `{ status, product? }` (product only when DELIVERED) |
| `POST /events/:id/me/leave` | member | leave; triggers repair after the draw |
| `GET /events/:id/threads/:thread/messages` | member | thread = `to-my-receiver`, `to-my-santa` or `event` |
| `POST /events/:id/threads/:thread/messages` | member | `{ questionId?, answerId?, stickerId? }` |
| `GET /me/notifications` | user | my notifications, newest first |
| `POST /me/notifications/read` | user | mark all read |
| `GET /ops/orders` | ops | orders with shipTo and product, **no giver info** |
| `POST /ops/orders/:orderId/status` | ops | advance status |

---

## SECTION 9. Test frontend only (apps/test-ui)

The real frontend will be designed later by my teammate. Build **only** a bare test page so the backend can be tried by hand. No styling, no design work, no animations, no images.

- One `index.html` + one `main.ts`, served by Vite on port 5173.
- A "current user" box: email, Start OTP, code field, Verify. Show the token and let me switch between saved users (keep up to 8 sessions in `sessionStorage`) so I can act as different members in one browser.
- One plain section per API group with simple forms and buttons: events and invites, profile and wishlist, organizer (members, rules, check draw, draw, stats), my match / catalog / suggestions / order, incoming gift, chats (dropdowns of the fixed questions, answers and stickers, no text box), notifications, leave, ops orders.
- Every button prints the raw JSON response (or error) in a `<pre>` under it.
- One shared `api.ts` that adds the token and calls `VITE_API_URL`. Keep this file clean, because the real frontend will reuse it.

## SECTION 10. Environment variables

`.env.example` must list all of these, with comments:

```
APP_ENV=local                 # only local works now; aws comes later
PORT=4000
TABLE_NAME=SecretSantaSorted
DYNAMO_ENDPOINT=http://localhost:8000
AWS_REGION=ap-south-1         # DynamoDB Local needs any region and dummy keys
AWS_ACCESS_KEY_ID=local
AWS_SECRET_ACCESS_KEY=local
TOKEN_SECRET=change-me-locally
OPS_EMAILS=ops@local.test     # emails that get the ops role
FULFILMENT_SPEED=demo         # demo = each status step after 30 s; real = after 1 day
WEB_ORIGIN=http://localhost:5173
VITE_API_URL=http://localhost:4000
```

---

## STAGES

### Stage 0. Plan check
- Restate the product in 10 lines, list the stages, list any questions.
- Done when: I reply "next stage".

### Stage 1. Monorepo scaffold
- Create the folder layout from Section 4, npm workspaces, strict `tsconfig` base, Vitest config, ESLint + Prettier (dev-only), `docker-compose.yml` with `amazon/dynamodb-local`, `.env.example`, root scripts:
  - `npm run dev` starts DynamoDB Local, the API server and the test page together
  - `npm run test`, `npm run seed`, `npm run e2e`
- Fill `packages/shared` with all types, constants (Section 6) and error codes.
- Done when: `npm install`, `npm run test` (placeholder test) and `docker compose up -d` all work; `GET /constants` is not required yet.

### Stage 2. Core logic with tests
- Implement everything in Section 7 in `packages/core`, pure and deterministic with an injectable random source.
- Tests must cover at least:
  - 3, 4, 7, 20 and 60 members with no rules → single cycle, everyone gives once and gets once, nobody gets themselves.
  - Couples rules on 10 members → valid loop.
  - An impossible case (3 members who may only give to each other inside a group of 6) → correct blocking group and at least one fix that, when applied, makes it feasible.
  - No 2-cycles when n ≥ 3.
  - Order-by date: same city, same state and different state cases; one date for the event.
  - Dropout repair: tier 1, tier 2 and redraw cases; shipped orders never touched.
  - Catalog filter never returns disliked or over-budget items.
  - Message validation accepts and rejects the right shapes.
  - Nickname generator gives unique names in an event of 100.
- Done when: all tests pass and coverage of `packages/core` is at least 90%.

### Stage 3. Data layer
- `Repository` port and a DynamoDB implementation (works against DynamoDB Local and real AWS with the same code).
- Table creation script and `seed/seed.ts`: creates the table and GSI, loads 60 products (5 per category, ₹199 to ₹1,499) from `seed/products.json`, and writes a simple SVG image per product into `seed/images/` (coloured card with an icon shape and the product title). No outside image URLs.
- Done when: `npm run seed` creates the table locally and `listProductsByCategory` returns the right items in a test.

### Stage 4. Auth
- `AuthProvider` port (`startOtp`, `verifyOtp`, `verifyToken`), designed so a Cognito adapter can replace it later.
- Local adapter: generates a 6-digit code, prints `[DEV OTP] email -> 123456` to the terminal, expires in 5 minutes, max 5 attempts, issues a signed token (HMAC with a local secret, 12-hour expiry, built with Node `crypto`, no JWT library).
- Emails listed in `OPS_EMAILS` get the `ops` group in their token.
- Done when: local start/verify works by test, a bad code fails, an expired code fails.

### Stage 5. API handlers and local server
- One handler per row of Section 8, Lambda-shaped: `(event) => { statusCode, headers, body }`.
- `local-server.ts`: Node `http` server that routes paths to the same handlers, handles CORS for `WEB_ORIGIN`, and logs method, path, status and time (no personal data).
- DTO mappers enforce Section 2. Input validation by hand-written validators in `packages/shared` (no validation library).
- Done when: every endpoint has at least one happy-path test and one permission test, and `npm run dev` serves the API on port 4000.

### Stage 6. Gift ideas and fun messages
- `GiftAdvisor` port + local adapter = scorer from 7.7. It returns 3 to 5 allowed products, each with a "why" sentence.
- `MessageWriter` port + local adapter: at least 5 fun, festive template variants for each type: `PROFILE_REMINDER`, `MATCH_READY`, `ORDER_REMINDER`, `GIFT_ON_ITS_WAY`, `GIFT_ARRIVED`, `COUNTDOWN`, `MATCH_CHANGED`. Max 25 words, never names or cities. Pick a variant at random.
- Keep both ports small and clear, because a Bedrock adapter will be added later (Section 12).
- Done when: suggestions and messages work by test, and suggestions never include a disliked or over-budget product.

### Stage 7. Orders, fulfilment simulator and reminders
- `placeOrder`: checks product allowed (7.6), within budget, no active order already, event DRAWN; writes Order + lookups in one transaction; copies shipTo from PrivateInfo; notifies the receiver "A gift is on its way".
- Fulfilment simulator job: moves PLACED → PACKED → SHIPPED → DELIVERED based on `FULFILMENT_SPEED`, notifying the giver and the receiver at each step (receiver messages never mention the product until DELIVERED).
- Reminders job (every 2 minutes in demo mode, once a day otherwise): profile reminders before the draw, order reminders after it, countdown to gift day. Don't send the same reminder twice in a day.
- `Scheduler` port + local adapter using `setInterval`, started by the local server. Each job is a plain function so it can later run on a timer in AWS.
- Done when: a test places an order and sees it reach DELIVERED with the right notifications, and the giver never sees shipTo.

### Stage 8. Bare test page
- Build only the test page in Section 9. No design.
- Done when: on localhost I can, using the user switcher, create an event, join as 3 users, fill profiles, draw, see matches, send chat chips, place orders, watch them get delivered and send a thank-you, with no console errors.

### Stage 9. Integration and privacy tests
- `scripts/e2e-local.ts`: creates 6 users in 6 cities, one organizer, 2 rules, runs the draw, places 6 orders, runs the simulator to DELIVERED, sends chats, makes one person leave before an order ships, and checks the repair.
- **Privacy test suite:** call every member-facing endpoint as every member and assert the JSON never contains any other member's realName, city, address, phone, email or userId, and that no receiver response contains anything about their giver. Assert the organizer endpoints contain no nicknames, cities or addresses.
- Done when: `npm run e2e` and the privacy suite pass.

### Stage 10. Local demo and handover
- README: problem, what makes it different (fully anonymous, platform-placed orders, draw explainer, dropout repair, predefined chat), architecture diagram (Mermaid), how to run locally, the API list, privacy rules, what's simulated (catalog, payment, fulfilment), and the plan for AWS (Section 12).
- `npm run seed:demo`: a demo event with 6 friends in 6 cities, profiles filled, ready to draw.
- `docs/API.md`: every endpoint with an example request and response, for my teammate building the real frontend.
- Done when: a person outside the team can follow the README and run everything locally.

**Stop here. Do not start AWS work until I give you a new prompt for it.**

---

## SECTION 11. Working rules for you (the AI)

- Work only on the current stage. Don't refactor earlier stages unless a test proves a bug; if you do, say so in the report.
- Small, readable files. Clear names. Comments only where the logic isn't obvious (the algorithms in Section 7 deserve comments).
- Never hardcode secrets. Never commit `.env`.
- Never log personal data.
- If a library seems necessary beyond Section 3, ask first and explain why our own code isn't enough.
- At the end of each stage, give me copy-paste commands to run and check it myself.

---

## SECTION 12. Later: moving to AWS (do NOT build now, only keep the design ready)

When I ask later, these will replace the local adapters. Nothing in `packages/core` or the handlers should need to change.

| Local now | AWS later |
| --- | --- |
| Local OTP provider | Amazon Cognito (Essentials plan, passwordless email OTP) |
| DynamoDB Local | Amazon DynamoDB (same table design) |
| Node `http` local server | Amazon API Gateway HTTP API + AWS Lambda running the same handlers |
| Local gift scorer and templates | Amazon Bedrock, with the local versions kept as fallback |
| `setInterval` scheduler | Amazon EventBridge Scheduler |
| Terminal "emails" | Cognito emails / Amazon SES |
| Vite dev server | S3 + CloudFront (or Amplify Hosting) |
| Manual setup | AWS CDK app in `infra/` |

To keep this easy later:
- Handlers stay Lambda-shaped: `(event) => { statusCode, headers, body }`.
- All config comes from env variables, nothing hardcoded.
- No business logic inside adapters.

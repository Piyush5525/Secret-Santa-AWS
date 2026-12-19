# Secret Santa, Sorted

A **fully anonymous** Secret Santa for friends who live in different Indian cities. Nobody ever finds out who sent what, and there is no reveal day. The platform even places and ships the gifts, so nobody needs anyone's address.

Built for the **AWS Winter Hacks** hackathon. This repository is the complete **backend, running on localhost**, plus a deliberately bare test page to try it by hand. The real frontend is designed separately and plugs into the same API (see [`docs/API.md`](docs/API.md)). Nothing here is deployed to AWS yet; the code is shaped so that moving to AWS is a matter of swapping adapters (see [Moving to AWS](#moving-to-aws)).

## The problem

Secret Santa among friends spread over many cities is a hassle: someone has to run the draw (and is then the one person who knows everything), everyone has to share their home address with a stranger, gifts get bought blind, and a gift that arrives late spoils the day. And once an anonymous exchange breaks down, for instance because someone drops out, the organizer has to fix it by hand and usually learns who gives to whom.

## What makes it different

- **Fully anonymous, even from the organizer.** Each person gets a random festive nickname ("Snowy Reindeer"). A Santa sees only the receiver's **nickname and tastes**, never their name, city or address. The organizer sees real names but never nicknames, cities, addresses or who gives to whom. A receiver learns nothing that identifies their Santa, not even by timing.
- **The platform places the order.** The Santa picks a gift from our own catalog, filtered to what the receiver likes and the budget; the platform ships it to the hidden address with the label _From: Secret Santa, Sorted_. The receiver only sees "on its way" and "arrived", and can send an anonymous thank-you sticker.
- **A draw that explains itself.** Everyone is put in **one big secret loop** (A gives to B, B to C, ... back to A) that respects the organizer's rules ("Riya and Kabir must not be matched"). If the rules make that impossible, the app says exactly who is stuck, in plain words, and offers one-tap fixes ("Remove the rule: Arjun must not give to Kabir").
- **Dropout repair.** If someone leaves after the draw, the loop is mended so that usually **only one giver gets a new person**, and it stays one loop. Gifts that have already shipped are never touched.
- **Predefined chat only.** Fixed questions, tap-to-answer replies and stickers. There is no free typing anywhere, so there is no way to slip in identifying details.

## How it works

1. The organizer creates an event (name, budget, gift day) and shares one invite link.
2. Friends join with **email + a one-time code** (no password) and get a nickname.
3. Everyone fills in a profile: real name, city, delivery address, 3 liked and 3 disliked categories, interest tags, and a wishlist from our catalog.
4. The organizer adds rules and presses **Draw**. One **order-by date** is set for everyone (gift day minus the slowest delivery), so dates cannot hint at distance.
5. Each Santa sees the receiver's nickname and tastes, picks a gift (the backend refuses disliked or over-budget items, not just the screen), and the platform orders it.
6. Fulfilment moves it through _Placed, Packed, Shipped, Delivered_. The receiver is told "a gift is on its way" when it is packed, and "your gift has arrived" when it is delivered.

## Architecture

```mermaid
flowchart LR
  UI["Browser<br/>test page now, real frontend later<br/>(apps/test-ui, one api.ts client)"]

  subgraph API["API on localhost:4000 (services/api)"]
    direction TB
    Server["Node http server<br/>CORS, images, request log (no personal data)"]
    Router["Router"]
    Handlers["Handlers: one per endpoint<br/>Lambda-shaped: event in, statusCode/headers/body out"]
    DTO["DTO mappers<br/>whitelist every response field"]
    Core["packages/core (pure logic, no I/O)<br/>draw, blocking group + fixes, dropout repair,<br/>order-by date, catalog filter, gift scorer, chat validation"]
    Ports["Ports (interfaces)<br/>AuthProvider, Repository, GiftAdvisor,<br/>MessageWriter, Scheduler, Mailer"]
    Server --> Router --> Handlers
    Handlers --> DTO
    Handlers --> Core
    Handlers --> Ports
  end

  subgraph Local["Local adapters (src/adapters/local)"]
    Auth["OTP printed in the terminal<br/>+ HMAC-signed tokens"]
    Mail["Terminal 'email'"]
    Advisor["Rule-based gift scorer"]
    Writer["Festive message templates"]
    Sched["setInterval jobs:<br/>fulfilment simulator, reminders"]
  end

  DB[("DynamoDB Local<br/>single table, same API as AWS")]

  UI -->|"JSON + Bearer token"| Server
  Ports --> Auth
  Ports --> Mail
  Ports --> Advisor
  Ports --> Writer
  Ports --> Sched
  Ports -->|"Repository"| DB
```

Handlers never import an adapter. They receive the ports through one `createContext()` function, which is the only place that picks `local` or (later) `aws`. Business rules live in `packages/core` and the handlers; adapters contain no business logic.

### The journey of one gift (and why nothing links Santa to receiver)

```mermaid
sequenceDiagram
  participant S as Santa
  participant API
  participant Ops as Fulfilment (simulator or ops)
  participant R as Receiver
  S->>API: POST /me/order (gift from the filtered catalog)
  Note over API: Order stored with a copy of the receiver's address.<br/>The receiver is told nothing: incoming = NONE.
  Ops->>API: pack the order (a later, separate moment)
  API-->>R: "A gift is on its way" (a date, never a time of day)
  Ops->>API: ship
  Ops->>API: deliver
  API-->>R: "Your gift has arrived" + the product (first time it is shown)
  R->>API: "Thank you, Santa!" sticker (role SANTA/RECEIVER, never an id)
  API-->>S: "Your gift was delivered. Shh, it is still a secret!"
```

## Run it on your laptop

### What you need

| Need                                                    | Why                                                                   |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| **Node.js 22.9 or newer** (built and tested on Node 24) | everything                                                            |
| **Java 17 or newer** (JDK 21 recommended)               | runs DynamoDB Local, the local copy of the database                   |
| Internet, **once**                                      | downloads DynamoDB Local (about 50 MB) into `.dynamodb/` on first run |
| Edge or Chrome _(optional)_                             | only for `npm run ui:check`                                           |

No Docker is needed. (`docker-compose.yml` is there only if you would rather run DynamoDB Local in Docker.) Windows, macOS and Linux all work.

### Steps

```bash
npm install
cp .env.example .env          # Windows (cmd): copy .env.example .env
npm run dev                   # database on :8000 + API on :4000 + React app on :5173 + test page on :5174
```

`npm run dev` downloads DynamoDB Local the first time, starts it, then starts the API and the test page. Leave it running. In a **second terminal**:

```bash
npm run seed                  # creates the table and loads the 60 products
npm run seed:demo             # optional: a ready-made event with 6 friends in 6 cities
```

Open the React app at **http://localhost:5173** or the bare API test page at **http://localhost:5174**.

### Logging in

There are no passwords. On the test page type an email and press **Start OTP**. The code appears **in the terminal running `npm run dev`**, like this:

```
[DEV OTP] riya@demo.test -> 123456
```

Type it into the page and press **Verify**. The page keeps up to 8 saved users, so you can act as several people in one browser tab (switch with the dropdown). A code lasts 5 minutes, allows 5 tries, and you can ask for a new one every 30 seconds.

### Try the demo (after `npm run seed:demo`)

1. Log in as **riya@demo.test** (the organizer). In _Events and invites_, press **My events**: the "Event id" box fills itself in.
2. In the _Organizer_ section press **Members (real names)**, add a rule if you like, then **Check draw** and **Draw!**.
3. Log in as **kabir@demo.test** (and the others) with the user switcher: **My match** shows only a nickname and tastes. Press **Gift suggestions**, then **Place order**. Everyone does the same.
4. Log in as **ops@local.test** and press **Run the fulfilment simulator now** three times, about 30 seconds apart in demo mode (**All orders to ship** shows the parcels with where they go, and no giver).
5. Switch back to a receiver: **My incoming gift** goes from nothing to "on its way" to "delivered", with the product shown last. Send a thank-you sticker in _Chats_.
6. Try **Leave this event** as a member after the draw and watch the loop being repaired. Start over any time with `npm run demo:fresh`.

The other demo friends are meera@, arjun@, sana@ and dev@`demo.test`.

### If something is busy or missing

| Problem                                       | What to do                                                                                                                                                                                                                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Java 17 or newer not found`                  | Install a JDK 17+ (for example `winget install EclipseAdoptium.Temurin.21.JDK`), then open a new terminal.                                                                                                                                                                  |
| A port is already in use (4000, 5173, 5174 or 8000) | Another copy is probably running. Stop it, or change `PORT` / `DYNAMO_ENDPOINT` / `VITE_API_URL` in `.env`. The scripts `e2e`, `ui:check` and `docs:api` use their own ports (4200, 4100/5174, 4300) and their own temporary table, so they never clash with your dev data. |
| The page says it cannot reach the API         | Start `npm run dev` and reload.                                                                                                                                                                                                                                             |
| `Cannot reach DynamoDB`                       | Run `npm run dynamodb` (or `npm run dev`), then `npm run seed`.                                                                                                                                                                                                             |
| I can't see the login code                    | It is printed by the **API**, in the terminal running `npm run dev`, not on the page.                                                                                                                                                                                       |
| The download of DynamoDB Local fails          | It needs internet once. Re-run; the file is cached in `.dynamodb/` after the first success.                                                                                                                                                                                 |

## Scripts

| Command                 | What it does                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npm run dev`           | DynamoDB Local + API (4000) + React app (5173) + bare test page (5174). Ctrl+C stops it.                           |
| `npm run dev:web`       | Starts only the React app on port 5173.                                                                            |
| `npm run build`         | Builds the React app into `dist/`.                                                                                |
| `npm run preview`       | Serves the production build locally.                                                                              |
| `npm run dynamodb`      | Just the local database.                                                                                           |
| `npm run seed`          | Creates the table and loads the 60 products and their images. Safe to repeat.                                      |
| `npm run seed:demo`     | Adds the demo event (6 friends, 6 cities, profiles done, ready to draw). Safe to repeat.                           |
| `npm run demo:fresh`    | Wipes the local database, then seeds the products and the demo event again.                                        |
| `npm run seed:reset`    | Wipes the local database and recreates it (local only; refuses to run against AWS).                                |
| `npm test`              | All automated tests (starts DynamoDB Local itself when needed).                                                    |
| `npm run test:coverage` | The same, with coverage for the core logic (it fails below 90% lines, statements and functions, and 85% branches). |
| `npm run typecheck`     | TypeScript in strict mode, no emit.                                                                                |
| `npm run e2e`           | A full run with six friends over real HTTP (see [Proof](#proof-it-works)). `E2E_SEED=42` repeats or varies it.     |
| `npm run ui:check`      | Opens the real test page in a headless browser and clicks through the whole app.                                   |
| `npm run docs:api`      | Regenerates `docs/API.md` from real requests and responses.                                                        |
| `npm run format`        | Prettier.                                                                                                          |

## Configuration

All configuration comes from environment variables (`.env`, copied from `.env.example`). Nothing is hardcoded.

| Variable                                                   | Default                        | Meaning                                                                                                            |
| ---------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `APP_ENV`                                                  | `local`                        | Selects the adapters. Only `local` works for now.                                                                  |
| `PORT`                                                     | `4000`                         | API port.                                                                                                          |
| `TABLE_NAME`                                               | `SecretSantaSorted`            | DynamoDB table.                                                                                                    |
| `DYNAMO_ENDPOINT`                                          | `http://localhost:8000`        | DynamoDB Local. Remove it to talk to real AWS later.                                                               |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | `ap-south-1`, `local`, `local` | DynamoDB Local needs any region and dummy keys.                                                                    |
| `TOKEN_SECRET`                                             | `change-me-locally`            | Signs login tokens. **Read the warning below.**                                                                    |
| `OPS_EMAILS`                                               | `ops@local.test`               | Comma-separated emails that get the ops role.                                                                      |
| `FULFILMENT_SPEED`                                         | `demo`                         | `demo`: each delivery step after 30 seconds, reminders every 2 minutes. `real`: after 1 day, reminders once a day. |
| `WEB_ORIGIN`                                               | `http://localhost:5173,http://localhost:5174` | Comma-separated browser origins allowed by CORS; the first is used in invite links. |
| `VITE_API_URL`                                             | `http://localhost:4000`        | Where the test page calls the API.                                                                                 |

> **Warning: do not change `TOKEN_SECRET` once people have used the app.** A person's user id is `HMAC(TOKEN_SECRET, email)`, so nothing needs to be stored to recognise them after a restart. The flip side is that changing the secret changes every user id, and everyone's existing events and profiles are **orphaned** (they still exist in the database but no longer belong to anyone). If you must change it, run `npm run seed:reset` (or `npm run demo:fresh`) and start over. When the app moves to Amazon Cognito, the Cognito `sub` replaces this id.

## The API

Full reference with a real request and response for every endpoint, the error codes and who sees what: **[`docs/API.md`](docs/API.md)** (generated from the running API, and a test fails if it goes out of date). A typed client for all of it is in [`apps/test-ui/src/api.ts`](apps/test-ui/src/api.ts), written to be reused by the real frontend.

| Area                   | Endpoints                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Login                  | `POST /auth/start`, `POST /auth/verify`                                                                                                          |
| Reference data         | `GET /constants`, `GET /catalog`                                                                                                                 |
| Events and invites     | `POST /events`, `GET /invites/:code`, `POST /invites/:code/join`, `GET /me/events`, `GET /events/:id`                                            |
| Profile                | `PUT/GET /events/:id/me/profile`, `PUT /events/:id/me/wishlist`                                                                                  |
| Organizer              | `GET .../organizer/members`, `GET .../organizer/stats`, `GET/POST .../rules`, `DELETE .../rules/:ruleId`, `POST .../draw/check`, `POST .../draw` |
| My match and gifts     | `GET .../me/match`, `.../me/catalog`, `.../me/suggestions`, `POST .../me/order`, `GET .../me/incoming`, `POST .../me/leave`                      |
| Chat                   | `GET/POST /events/:id/threads/:thread/messages` (`to-my-receiver`, `to-my-santa`, `event`)                                                       |
| Notifications          | `GET /me/notifications`, `POST /me/notifications/read`                                                                                           |
| Fulfilment (ops)       | `GET /ops/orders`, `POST /ops/orders/:orderId/status`                                                                                            |
| Local development only | `POST .../draw/reset`, `POST /dev/jobs/reminders/run?force=true`, `POST /dev/jobs/fulfilment/run`                                                |

The three development-only routes are registered only when `APP_ENV=local` (otherwise they do not exist), and the last two need an ops login.

## Privacy rules

These beat every other rule in the project, and each one has automated tests.

1. No response to a member contains another member's real name, city, address, phone, email, `userId` or `memberId`.
2. The organizer sees real names and profile status only. Never nicknames, cities, addresses, assignments or orders per person.
3. A Santa receives only the receiver's nickname, likes, dislikes, interest tags and wishlist, the budget, the shared order-by date and their own order.
4. A receiver receives nothing that identifies their Santa: no id, nickname, name, order time or timing pattern. The product is shown only after delivery.
5. Assignments, orders and private details are read only inside backend handlers. The frontend never touches the database.
6. A chat message is only a question, an answer or a sticker from the fixed lists. Private messages store a role (`SANTA` or `RECEIVER`), never a sender id.
7. One order-by date per event, the same for everyone.
8. Disliked categories and over-budget gifts are refused by the backend when ordering.
9. Every response goes through a DTO mapper that whitelists fields. Raw database items are never returned.
10. Logs contain ids and counts only: never names, addresses, phones or emails. (The one exception is by design: locally, the login code is printed next to the email, because that _is_ the email delivery.)

**Closing timing leaks.** Anything a person can see shows a **date only** (India time), never a time of day, and "a gift is on its way" is sent when the order is _packed_, not when the Santa clicks. The event chat has only the "Can't wait!" cheer: an "Order placed!" cheer under a nickname, matched against a notice that arrives at the same moment, would have revealed who a receiver's Santa is. The privacy suite scans responses for exactly this.

## The draw and the repair, explained

**The loop.** The draw looks for one cycle through everyone using only allowed pairs (randomised backtracking, fewest remaining options first). Allowed pairs exclude yourself and anything blocked by a rule. If one big loop cannot exist but a valid draw does, it falls back to several loops of at least 3 people and never creates two people who give to each other.

**When the rules make it impossible.** A matching algorithm finds a group of people who, between them, can reach fewer receivers than there are givers. The organizer sees them by name ("Arjun and Kabir can only give to Riya, so there are not enough people to go around"), plus up to 3 rules whose removal would help (flagged when one removal alone fixes everything).

**When someone leaves after the draw.** With the leaver X gone, the loop is a path from X's receiver B around to X's Santa A. In order:

1. **Direct:** A now gives to B. One person changes, one loop stays one loop.
2. **Three-way splice:** cut the path into three pieces and re-join them in a different order. Three people change, and it is still one loop.
3. **Two-person swap:** only if both resulting loops have 3 or more people.
4. **Redraw** only the people with no shipped order.

At most the people whose receiver changed are told. Orders that have already shipped are never cancelled or moved: if the leaver's own gift was already on its way, the receiver keeps it and the leaver's Santa is simply freed. If fewer than 3 people would remain, the exchange cannot be repaired automatically. And nobody can leave once a gift **to them** has shipped (`ORDER_LOCKED`): the parcel is already on its way to their address.

## What is simulated

| Real life                      | In this project                                                                                                                                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The product catalog            | 60 invented products (5 in each of 12 categories, ₹199 to ₹1,499) with generated SVG pictures, served by the API. No outside image hosts.                                                                            |
| Payment                        | None. Placing an order never charges anyone.                                                                                                                                                                         |
| Shipping and delivery          | A **fulfilment simulator** moves orders Placed, Packed, Shipped, Delivered (30 seconds per step in demo mode, 1 day in real mode), and there is an **ops screen** (log in as `ops@local.test`) to move them by hand. |
| Email                          | Printed in the API terminal.                                                                                                                                                                                         |
| AI gift ideas and fun messages | Our own rule-based scorer and message templates (no AI service).                                                                                                                                                     |
| Scheduled jobs                 | A `setInterval` runner.                                                                                                                                                                                              |

## Proof it works

- **Over 300 automated tests**, all passing, with coverage enforced on the core logic: 90% of lines, statements and functions and 85% of branches (`npm test`, `npm run test:coverage`).
- **Privacy suite** (`services/api/test/privacy.test.ts`): a six-person event with six cities goes through every phase; every member-facing endpoint is called as every member and every response is searched for anyone else's private details, database fields and exact times. We checked the checks too: deliberately leaking a field makes the suite fail.
- **End-to-end run** (`npm run e2e`): six friends, rules, the draw, orders, chats, one person leaving before anything ships, delivery, thank-yous, ops, and a privacy scan of every response. Seeded, so a run can be repeated exactly (`E2E_SEED`).
- **UI check** (`npm run ui:check`): clicks through the real test page in a headless browser and fails on any console error or exception.
- **Property tests** for the repair: over many seeds and random situations, everyone gives once and receives once, rules hold, no two people give to each other, and one loop stays one loop.

## Project layout

```
packages/
  shared/    types, constants (categories, tags, nicknames, cities, chat lists), error codes, validators
  core/      pure logic with no I/O: draw, repair, order-by date, catalog filter, scorer, chat validation
services/api/
  src/handlers/   one file per endpoint (Lambda-shaped)
  src/dto/        response mappers: the privacy whitelist
  src/ports/      interfaces (AuthProvider, Repository, GiftAdvisor, MessageWriter, Scheduler, Mailer)
  src/adapters/   local/ (built) and aws/ (placeholder README only)
  src/repo/       the DynamoDB implementation of Repository
  src/jobs/       fulfilment simulator and reminders
  src/server.ts, local-server.ts   Node http server for localhost
apps/test-ui/    the bare test page and the reusable api.ts client
seed/            products, generated images, the demo event
scripts/         dev, DynamoDB Local, e2e, ui:check, docs generator, shared test helpers
docs/API.md      the API reference (generated)
```

## Moving to AWS

Not built yet, and nothing in `packages/core` or the handlers needs to change. Each local piece has an AWS twin that goes behind the same port, chosen in `createContext()`:

| Today (local)                     | On AWS                                                                                                                                          |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Local OTP login and signed tokens | **Amazon Cognito** (passwordless email OTP). The Cognito `sub` replaces the HMAC user id.                                                       |
| DynamoDB Local                    | **Amazon DynamoDB**. Same table design and same code: just drop `DYNAMO_ENDPOINT`.                                                              |
| Node `http` server                | **API Gateway HTTP API + AWS Lambda** running the same handlers (they are already `(event) => { statusCode, headers, body }`).                  |
| Rule-based scorer and templates   | **Amazon Bedrock**, keeping the local versions as fallback (the handlers already re-check every suggestion and fall back if the advisor fails). |
| `setInterval` scheduler           | **Amazon EventBridge Scheduler** calling the same job functions.                                                                                |
| Terminal "emails"                 | Cognito emails / **Amazon SES**.                                                                                                                |
| Vite dev server                   | **S3 + CloudFront** (or Amplify Hosting).                                                                                                       |
| Manual setup                      | An **AWS CDK** app in `infra/`.                                                                                                                 |

The placeholder `services/api/src/adapters/aws/README.md` lists what each adapter replaces.
#   S e c r e t - S a n t a - A W S  
 
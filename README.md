<div align="center">

<img src="docs/assets/hero.svg" alt="Secret Santa, Sorted: animated banner with a spinning gift box and falling snow" width="100%">

<br>

**A fully anonymous Secret Santa for friends who live in different Indian cities.**<br>
Nobody finds out who sent what. There is no reveal day. The platform even places and ships the gifts, so nobody needs anyone's address.

<br>

[![Live demo](https://img.shields.io/badge/live%20demo-Amplify-b52f35?style=for-the-badge&logo=awsamplify&logoColor=white)](https://main.d2wyo9gjb5ph8j.amplifyapp.com)
[![Deploy](https://img.shields.io/github/actions/workflow/status/Piyush5525/Secret-Santa-AWS/deploy.yml?branch=main&style=for-the-badge&label=test%20%26%20deploy&logo=githubactions&logoColor=white)](https://github.com/Piyush5525/Secret-Santa-AWS/actions/workflows/deploy.yml)
[![AWS Winter Hacks](https://img.shields.io/badge/AWS-Winter%20Hacks%202026-cba66b?style=for-the-badge&logo=amazonaws&logoColor=white)](#)

![Node](https://img.shields.io/badge/node-%E2%89%A5%2022.9-1d3a2e?style=flat-square&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61dafb)
![Three.js](https://img.shields.io/badge/Three.js-3D-000000?style=flat-square&logo=threedotjs&logoColor=white)
![DynamoDB](https://img.shields.io/badge/DynamoDB-single%20table-4053d6?style=flat-square&logo=amazondynamodb&logoColor=white)
![Lambda](https://img.shields.io/badge/AWS-Lambda-ff9900?style=flat-square&logo=awslambda&logoColor=white)
![Tests](https://img.shields.io/badge/tests-300%2B-2ea44f?style=flat-square&logo=vitest&logoColor=white)
![Privacy](https://img.shields.io/badge/privacy-by%20design-b52f35?style=flat-square)

[Why](#the-problem) ·
[Features](#what-makes-it-different) ·
[How it works](#how-it-works) ·
[Architecture](#architecture) ·
[Quick start](#run-it-on-your-laptop) ·
[API](#the-api) ·
[Privacy](#privacy-rules) ·
[Deploy](#deployment-on-aws)

</div>

---

## Table of contents

- [The problem](#the-problem)
- [What makes it different](#what-makes-it-different)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Run it on your laptop](#run-it-on-your-laptop)
- [Scripts](#scripts)
- [Configuration](#configuration)
- [The API](#the-api)
- [Privacy rules](#privacy-rules)
- [The draw and the repair, explained](#the-draw-and-the-repair-explained)
- [What is simulated](#what-is-simulated)
- [Proof it works](#proof-it-works)
- [Project layout](#project-layout)
- [Deployment on AWS](#deployment-on-aws)

## The problem

Secret Santa among friends spread over many cities is a hassle. Someone has to run the draw, and is then the one person who knows everything. Everyone has to share their home address with a stranger. Gifts get bought blind, and a gift that arrives late spoils the day. Once an anonymous exchange breaks down, for instance because someone drops out, the organizer fixes it by hand and usually learns who gives to whom.

**Secret Santa, Sorted** removes the trusted human from the middle. The software does the draw, hides the addresses, places the orders and repairs the loop when someone leaves.

## What makes it different

<table>
<tr>
<td width="50%" valign="top">

### 🕵️ Anonymous, even from the organizer
Each person gets a random festive nickname ("Snowy Reindeer"). A Santa sees only the receiver's **nickname and tastes**. The organizer sees real names but never nicknames, cities, addresses or who gives to whom.

</td>
<td width="50%" valign="top">

### 📦 The platform places the order
The Santa picks from our catalog, filtered to what the receiver likes and the budget. The platform ships it to the hidden address, labelled _From: Secret Santa, Sorted_.

</td>
</tr>
<tr>
<td valign="top">

### 🔁 A draw that explains itself
Everyone is put in **one big secret loop** that respects the organizer's rules. If the rules make that impossible, the app names exactly who is stuck and offers one-tap fixes.

</td>
<td valign="top">

### 🩹 Dropout repair
If someone leaves after the draw, the loop is mended so that usually **only one giver gets a new person**, and it stays one loop. Gifts that have shipped are never touched.

</td>
</tr>
<tr>
<td valign="top">

### 💬 Predefined chat only
Fixed questions, tap-to-answer replies and stickers. There is no free typing anywhere, so there is no way to slip in identifying details.

</td>
<td valign="top">

### ✨ A cinematic web app
A React + Three.js front end with a 3D snow field, 3D gift boxes, scroll-driven story chapters, GSAP and Framer Motion transitions, and a WhatsApp-style chat list.

</td>
</tr>
</table>

## How it works

<div align="center">
<img src="docs/assets/loop.svg" alt="One secret loop through six friends, animated" width="760">
</div>

```mermaid
flowchart LR
  A(["1 · Organizer creates<br/>an event + invite link"]):::step --> B(["2 · Friends join with<br/>email + one-time code"]):::step
  B --> C(["3 · Everyone fills a profile<br/>city, address, likes, wishlist"]):::step
  C --> D{"4 · Organizer adds rules<br/>and presses Draw"}:::gold
  D -->|"rules allow one loop"| E(["5 · Santa sees nickname<br/>and tastes, picks a gift"]):::step
  D -->|"rules too strict"| F["App names who is stuck<br/>+ one-tap rule fixes"]:::warn
  F --> D
  E --> G(["6 · Platform orders and ships:<br/>Placed → Packed → Shipped → Delivered"]):::step
  G --> H(["7 · Receiver is told it is on its way,<br/>then that it arrived. Thank-you sticker."]):::done

  classDef step fill:#1d3a2e,stroke:#cba66b,color:#f4f0e7;
  classDef gold fill:#cba66b,stroke:#7a6234,color:#07130e;
  classDef warn fill:#b52f35,stroke:#7e1d23,color:#fff;
  classDef done fill:#e9cd94,stroke:#cba66b,color:#07130e;
```

1. The organizer creates an event (name, budget, gift day) and shares one invite link.
2. Friends join with **email + a one-time code** (no password) and get a nickname.
3. Everyone fills in a profile: real name, city, delivery address, 3 liked and 3 disliked categories, interest tags, and a wishlist from our catalog.
4. The organizer adds rules and presses **Draw**. One **order-by date** is set for everyone (gift day minus the slowest delivery), so dates cannot hint at distance.
5. Each Santa sees the receiver's nickname and tastes, picks a gift (the backend refuses disliked or over-budget items, not just the screen), and the platform orders it.
6. Fulfilment moves it through _Placed, Packed, Shipped, Delivered_. The receiver is told "a gift is on its way" when it is packed, and "your gift has arrived" when it is delivered.

### Event lifecycle

```mermaid
stateDiagram-v2
  [*] --> OPEN: organizer creates event
  OPEN --> OPEN: friends join, profiles filled, rules added
  OPEN --> DRAWN: Draw (one loop, rules respected)
  DRAWN --> DRAWN: Santas order gifts, someone leaves, loop repaired
  DRAWN --> OPEN: dev-only draw reset (APP_ENV=local)
  DRAWN --> DONE: all gifts delivered
  DONE --> [*]
```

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

### Who sees what

| Person | Sees | Never sees |
| --- | --- | --- |
| **Santa** | Receiver's nickname, likes, dislikes, tags, wishlist, budget, shared order-by date, own order | Receiver's name, city, address, email |
| **Receiver** | "On its way", "arrived", the product (after delivery), thank-you stickers | Anything that identifies their Santa, not even by timing |
| **Organizer** | Real names and profile status, rules, counts | Nicknames, cities, addresses, who gives to whom, orders per person |
| **Ops** | Parcels and where they go | Who the giver is |

## Architecture

<div align="center">
<img src="docs/assets/layers.svg" alt="Isometric layer diagram, animated" width="760">
</div>

```mermaid
flowchart LR
  UI["Browser<br/>React web app (apps/web)<br/>+ bare test page (apps/test-ui)"]

  subgraph API["API (services/api)"]
    direction TB
    Server["Node http server locally<br/>API Gateway + Lambda on AWS"]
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

  subgraph Local["Local adapters (adapters/local)"]
    Auth["OTP printed in the terminal<br/>+ HMAC-signed tokens"]
    Mail["Terminal / SMTP 'email'"]
    Advisor["Rule-based gift scorer"]
    Writer["Festive message templates"]
    Sched["setInterval jobs:<br/>fulfilment simulator, reminders"]
  end

  subgraph Cloud["AWS adapters (adapters/aws)"]
    Cognito["Amazon Cognito<br/>passwordless email OTP"]
    NoSched["Scheduler hook"]
  end

  DB[("DynamoDB<br/>single table<br/>Local jar in dev, Amazon in prod")]

  UI -->|"JSON + Bearer token"| Server
  Ports --> Auth
  Ports --> Mail
  Ports --> Advisor
  Ports --> Writer
  Ports --> Sched
  Ports -.->|"APP_ENV=aws"| Cognito
  Ports -.-> NoSched
  Ports -->|"Repository"| DB
```

Handlers never import an adapter. They receive the ports through one `createContext()` function, which is the only place that picks `local` or `aws`. Business rules live in `packages/core` and the handlers; adapters contain no business logic.

## Tech stack

| Layer | Technology |
| --- | --- |
| **Web app** | React 19, React Router 7, TanStack Query, Zustand, Vite 8 |
| **3D and motion** | Three.js, React Three Fiber, drei, postprocessing, GSAP, Framer Motion, Lenis smooth scroll |
| **API** | TypeScript (strict), Lambda-shaped handlers, Node `http` server for localhost |
| **Core logic** | Pure TypeScript with no I/O: randomized backtracking draw, bipartite matching for "who is stuck", loop repair |
| **Data** | Amazon DynamoDB, single-table design (DynamoDB Local from the jar in development, no Docker needed) |
| **Auth** | Passwordless email one-time code: HMAC tokens locally, Amazon Cognito on AWS |
| **Hosting** | AWS Lambda + API Gateway HTTP API, AWS Amplify Hosting, region `ap-south-1` |
| **CI/CD** | GitHub Actions with OIDC sign-in to AWS (no stored keys) |
| **Quality** | Vitest (300+ tests, enforced coverage), property tests, a privacy suite, end-to-end and headless-browser checks |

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
| `npm run build:web`     | Builds the React app into `apps/web/dist/`.                                                                        |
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
| `APP_ENV`                                                  | `local`                        | Selects the adapters: `local` or `aws`.                                                                            |
| `PORT`                                                     | `4000`                         | API port.                                                                                                          |
| `TABLE_NAME`                                               | `SecretSantaSorted`            | DynamoDB table.                                                                                                    |
| `DYNAMO_ENDPOINT`                                          | `http://localhost:8000`        | DynamoDB Local. Remove it to talk to real AWS later.                                                               |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | `ap-south-1`, `local`, `local` | DynamoDB Local needs any region and dummy keys.                                                                    |
| `TOKEN_SECRET`                                             | `change-me-locally`            | Signs login tokens. **Read the warning below.**                                                                    |
| `OPS_EMAILS`                                               | `ops@local.test`               | Comma-separated emails that get the ops role.                                                                      |
| `FULFILMENT_SPEED`                                         | `demo`                         | `demo`: each delivery step after 30 seconds, reminders every 2 minutes. `real`: after 1 day, reminders once a day. |
| `WEB_ORIGIN`                                               | `http://localhost:5173,http://localhost:5174` | Comma-separated browser origins allowed by CORS; the first is used in invite links. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | unset | Optional. Sends real login-code emails; without them the code is only printed in the API terminal. |
| `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID` | unset | Required only when `APP_ENV=aws` (set on the Lambda). |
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
  src/adapters/   local/ (built) and aws/ (Cognito auth, no-op scheduler)
  src/repo/       the DynamoDB implementation of Repository
  src/jobs/       fulfilment simulator and reminders
  src/server.ts, local-server.ts   Node http server for localhost
apps/web/        the React + Three.js web app
apps/test-ui/    the bare test page and the reusable api.ts client
deploy/          manual AWS redeploy script (CI does it on push)
seed/            products, generated images, the demo event
scripts/         dev, DynamoDB Local, e2e, ui:check, docs generator, shared test helpers
docs/API.md      the API reference (generated)
```

## Deployment on AWS

The app is live. Each local piece has an AWS twin behind the same port, chosen in `createContext()`, and nothing in `packages/core` had to change.

```mermaid
flowchart LR
  Dev(["git push to main"]) --> GH["GitHub Actions<br/>typecheck · tests · web build"]
  GH -->|"OIDC role, no stored keys"| AWS
  subgraph AWS["AWS · ap-south-1"]
    direction LR
    Amp["Amplify Hosting<br/>React app"]
    APIGW["API Gateway<br/>HTTP API"]
    L1["Lambda: sss-api<br/>the same handlers"]
    L2["Lambda: sss-auth-triggers<br/>Cognito email OTP"]
    Cog["Amazon Cognito"]
    Ddb[("DynamoDB")]
    Amp -->|"JSON + token"| APIGW --> L1 --> Ddb
    Cog --> L2
    Amp -->|"sign in"| Cog
    L1 -.->|"verify"| Cog
  end
```

| Today (local) | On AWS |
| --- | --- |
| Local OTP login and signed tokens | **Amazon Cognito** passwordless email OTP (`adapters/aws/cognitoAuth.ts`, `authTriggers.ts`). The Cognito `sub` replaces the HMAC user id. |
| DynamoDB Local | **Amazon DynamoDB**. Same table design and same code: just drop `DYNAMO_ENDPOINT`. |
| Node `http` server | **API Gateway HTTP API + AWS Lambda** (`services/api/src/lambda.ts`) running the same handlers. |
| `setInterval` scheduler | A no-op scheduler hook on Lambda (`adapters/aws/noopScheduler.ts`); Amazon EventBridge Scheduler is the planned replacement. |
| Rule-based scorer and templates | Still the local versions. Amazon Bedrock can slot in behind the same ports, keeping these as the fallback. |
| Vite dev server | **AWS Amplify Hosting**. |

**Continuous deployment.** [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs on every pull request (typecheck, the full test suite with DynamoDB Local, and a production web build) and, on a push to `main`, also bundles both Lambdas with esbuild and publishes the web build to Amplify. To redeploy by hand: `powershell -File deploy/deploy.ps1 -Target all|api|web`.

---

<div align="center">

Built with care for **AWS Winter Hacks 2026** · Happy gifting 🎁

</div>

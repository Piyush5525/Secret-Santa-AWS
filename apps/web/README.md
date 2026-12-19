# Secret Santa, Sorted — Web app (`apps/web`)

The real frontend for the API in `services/api`. React 19 + TypeScript + Vite, React Query for data, Zustand for the session, Framer Motion for UI motion, and the Three.js landing page and delivery film.

## Run it locally

From the repo root:

```bash
npm install
npm run dev:web      # API on :4000 + this app on :5173 (replaces test-ui on 5173)
```

Open http://localhost:5173 and sign in with a demo email (`riya@demo.test` is the organiser of SANTA234; also kabir, meera, arjun, sana, dev @demo.test). Locally the 6-digit code is printed in the API terminal.

The app calls `/api/*`, and Vite proxies that to `API_PROXY_TARGET` (default `http://localhost:4000`), so there are no CORS problems in dev. Invite links (`/?invite=CODE`) open the join screen.

## Deploy (AWS)

```bash
VITE_API_URL=https://<api-gateway-url> npm run build:web    # output: apps/web/dist
```

Upload `dist/` to S3/CloudFront with SPA rewrites (403/404 → `/index.html`), and set the API's `WEB_ORIGIN` to the site URL (CORS allows one origin, and invite links use it). Without rewrites, build with `VITE_ROUTER=hash`.

## Screens

| # | Screen | Route |
|---|---|---|
| 1 | Sign in (email → 6-digit code, 30 s resend cooldown) | `/login` |
| 2 | Create event → share (Copy link, WhatsApp, native share) | `/app/new` |
| 3 | Join from invite → nickname reveal | `/join/:code` (from `/?invite=`) |
| 4 | Profile: details, 3 likes, 3 dislikes, tags, wishlist (locks after draw) | `/app/e/:id/profile` |
| 5 | Organiser: counts, members (real names), rules, check & draw | `/app/e/:id/organizer` |
| 6 | Draw failed: blocking group + one-tap fixes | inside the organiser screen |
| 7 | My match: nickname card, tastes, wishlist, AI ideas, order-by countdown, order status | `/app/e/:id/match` |
| 8 | Gift shop → confirm → send → Santa delivery film | `/app/e/:id/shop`, `/app/e/:id/delivery` |
| 9 | Incoming gift + thank-you sticker | event home `/app/e/:id` |
| 10 | Chats: My receiver / My Santa / Everyone — taps only | `/app/e/:id/chat` |
| 11 | Notifications bell | top bar, every signed-in screen |

Also: My events (`/app`), leave event, the landing page (`/`) and a public demo of the film (`/film`).

## Rules the UI follows

- No text input in any chat. Questions, answers, stickers and the "Can't wait!" cheer come from `GET /constants`.
- Dates are shown as days only (`utils/dates.ts`); no times are shown or invented. Countdowns use India time.
- Product images are prefixed with the API address (`imageSrc`).
- Statuses, chats and notifications poll every 10 seconds (`POLL_MS`).
- Every screen has loading, empty and error states. Mobile-first at 360 px; gold is the one accent.
- Privacy: members only ever see nicknames; the organiser sees real names and counts, never nicknames or matches; the receiver sees "on its way" (from PACKED) and the product only once delivered. The UI shows exactly what the API returns.
- The organiser's invite code is not returned by `GET /events/:id`, so the app keeps it in local storage when the event is created (on that device).

## Files

- `src/services/apiClient.ts` — copy of `apps/test-ui/src/api.ts` (keep in sync).
- `src/services/api.ts` — API instance, `ApiError`, React Query client, query keys, `useConstants`.
- `src/stores/session.ts` — token, email and remembered invite codes.
- `src/features/app/*` — the signed-in screens; `src/components/app/ui.tsx` — shared UI kit.
- `src/features/landing`, `src/three/*` — the landing page and delivery film.

## Visuals and performance

- **Product photos**: `public/products/<productId>.webp`, one studio photo per catalog product (generated with Figma AI). `productPhoto()` in `services/api.ts` uses them and falls back to the API's SVG for unknown products. These are 256 px previews for now.
- **Textures**: `public/textures/` holds brick and hardwood photos from the three.js examples (MIT), plus baked slate, snow, plaster, fur, window-interior and moon textures with normal maps. The materials live in `src/three/materials/realistic.ts`.
- **Smooth scrolling**:
  - Lenis (lerp 0.12) runs on the landing page and the app.
  - Scroll scenes use `scrub: true`.
  - Shaders are compiled up front, so scrolling into a new chapter doesn't freeze.
  - Point lights come from a fixed `LightPool`. Showing or hiding a scene never changes the light count, which would recompile every shader.
  - Village houses are merged per material (`StaticMerge`).
  - DPR is capped at 1.25 and only steps down.
  - There are no backdrop-filter or animated CSS blur effects over the 3D canvas.

Motion components on the landing page are adapted from Skiper UI (credited in the footer).

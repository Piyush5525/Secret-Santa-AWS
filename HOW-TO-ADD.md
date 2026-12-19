# Adding the web app to Secret-Santa-AWS

Copy these into the repo root, keeping the paths:

- `apps/web/`: the frontend (new)
- `scripts/dev-web.mjs`: runs the API and this app together (new)
- `package.json`: adds the `dev:web` and `build:web` scripts (nothing else changed)
- `package-lock.json`: lockfile with the new workspace and @tanstack/react-query
- `tsconfig.json`: adds `"exclude": ["apps/web/**"]` (the web app has its own tsconfig)

Then run `npm install` and `npm run dev:web`. See `apps/web/README.md`.
No backend changes.

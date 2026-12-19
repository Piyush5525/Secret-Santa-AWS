# Secret Santa, Sorted — frontend files

Unzip this into the root of the Secret-Santa-AWS repo (the folder with the main package.json) and let it overwrite.

## Changed (already in the repo)
- package.json — adds the `dev:web` and `build:web` scripts
- package-lock.json — adds the web app's packages
- tsconfig.json — stops the backend type check from looking inside apps/web

## New
- apps/web/ — the whole frontend (React, three.js, Framer Motion)
- scripts/dev-web.mjs — runs the web app for development

No backend files were changed.

## After copying
    npm install
    npm run dev:web      # local development
    npm run build:web    # production build in apps/web/dist

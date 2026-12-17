# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Website, installable app and store apps (2026-12-17)

- `npm run build` builds the website: real addresses (`/bank`), pages load on demand, offline service worker (`dist/sw.js`, generated from `src/sw-template.js`). Host with `vercel.json` (SPA rewrites, caching, security headers).
- `npm run build:reviewer` shows draft units for clinical review. `npm run build:preview` makes the single-folder claude.ai preview (hash routes, base64 assets).
- Store apps (Capacitor 8, app id `app.wavementor.learn`, placeholder until the domain is chosen): `npm run app:android` / `npm run app:ios` build, sync and open Android Studio / Xcode. Icons and splash come from `assets/` via `npx capacitor-assets generate`.
- Accounts (Supabase project `wavementor`, Mumbai): `.env.production` holds the public URL and publishable key. Email one-time code sign-in; progress synced to `progress` and merged per item (`src/lib/merge.ts`); reviewer decisions to `review_decisions`; About-page reports to `feedback`. Schema in `supabase/migrations/`. Google sign-in appears when `VITE_GOOGLE_SIGNIN=1` and the Google provider is configured in Supabase.

Hosting: Vercel project `ecg-learning-platform` (team signehealthcares-projects), deploys on every push to `main`; Vercel Authentication protects all its URLs. `VITE_REVIEWER_MODE=1` is set there while all units are in clinical review.

# SquadSplit Shared (`@shared/*`)

Framework-independent TypeScript modules shared by the **web** (`web/`) and **mobile** (`mobile/`) clients.

## Current Contents

- `api.ts` — Typed `fetch` client helpers and response DTOs for calling the Express API (`previewInvite`, `Outing`, `RequestOptions`).

## Import Alias

Both clients expose this directory as `@shared/*`:

- **Web (`web/nuxt.config.ts`):** `alias['@shared']` → `../shared` (distinct from Nuxt 4's built-in `#shared` for `web/shared`).
- **Mobile (`mobile/tsconfig.json` + `mobile/metro.config.js`):** `@shared/*` → `../shared/*` with `../shared` added to Metro `watchFolders`.

```ts
import { previewInvite, type Outing } from '@shared/api';
```

## Rules for Code in `shared/`

1. **Zero framework imports:** Never import Vue, Nuxt, React, React Native, Expo, or Node-only APIs (`node:fs`, `process.env`, etc.). Stick to standard TypeScript and Web Platform globals (`fetch`, `AbortController`, `URL`, `Headers`).
2. **Pass environment/runtime values as arguments:** Callers pass `base` URL and optional `{ token }` rather than reading `NUXT_PUBLIC_*` or `EXPO_PUBLIC_*` inside `shared/`.
3. **Support dual-transport auth:**
   - Web browsers authenticate with HttpOnly cookies (`credentials: 'include'`).
   - Mobile clients authenticate with `Authorization: Bearer <token>` via `RequestOptions.token`.
4. **Keep backend DTOs in sync:** Response types in `shared/` must match the JSON shapes returned by `backend/src/views/*.view.ts`.

## Verification

- **Lint:** Covered by root `npm run lint` (`eslint --config mobile/eslint.config.js shared`).
- **Typecheck:** Included in `mobile/tsconfig.json` and checked by `web/` via `nuxt typecheck` when running root `npm run typecheck`.

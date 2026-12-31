# SquadSplit Shared (`@squadsplit/shared`)

Framework-independent npm workspace package shared across **`apps/api`**, **`apps/web`**, and **`apps/mobile`**.

## Structure

```text
packages/shared/
├── src/
│   ├── index.ts              # Barrel export (api + schemas + utils)
│   ├── api/
│   │   └── index.ts          # Typed fetch client helpers (previewInvite, Outing, RequestOptions)
│   ├── schemas/
│   │   ├── index.ts          # Barrel export of all Zod schemas & inferred types
│   │   ├── auth.ts
│   │   ├── expense.ts
│   │   ├── notification.ts
│   │   ├── outing.ts
│   │   ├── poll.ts
│   │   ├── settlement.ts
│   │   └── user.ts
│   └── utils/
│       ├── index.ts          # Barrel export of shared pure utilities
│       ├── expenseFilter.ts
│       └── outingExpiration.ts
├── tests/
│   ├── expenseFilter.spec.ts
│   ├── outingExpiration.spec.ts
│   └── schemas.spec.ts
├── package.json              # Package `@squadsplit/shared` with subpath exports
└── tsconfig.json             # Extends `../../tsconfig.base.json`
```

## Usage

Import from the package root or any subpath export:

```ts
import { createOutingSchema, isOutingPlanExpired } from '@squadsplit/shared'
import { previewInvite, type Outing } from '@squadsplit/shared/api'
```

## Rules for Code in `packages/shared/`

1. **Zero framework imports:** Never import Vue, Nuxt, React, React Native, Expo, or Node-only APIs (`node:fs`, `process.env`, etc.). Stick to standard TypeScript, `zod`, and Web Platform globals (`fetch`, `AbortController`, `URL`, `Headers`).
2. **Pass environment/runtime values as arguments:** Callers pass `base` URL and optional `{ token }` rather than reading `NUXT_PUBLIC_*` or `EXPO_PUBLIC_*` inside `packages/shared/`.
3. **Support dual-transport auth:**
   - Web browsers authenticate with HttpOnly cookies (`credentials: 'include'`).
   - Mobile clients authenticate with `Authorization: Bearer <token>` via `RequestOptions.token`.
4. **Rebuild after changes:** Run `npm run build:shared` from the repository root so `dist/` JS and `.d.ts` files are up to date for consuming workspaces.

## Verification

- **Watch (dev):** `npm run dev:shared` (also started automatically by root `npm run dev`)
- **Build:** `npm run build:shared`
- **Tests:** `npm run test -w packages/shared` (also included in root `npm test`)
- **Lint:** Covered by root `npm run lint` (`eslint --config apps/mobile/eslint.config.js packages/shared/src`)
- **Typecheck:** Included in root `npm run typecheck`

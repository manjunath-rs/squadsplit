# Contributing to SquadSplit

Thank you for contributing to SquadSplit. This repository is an **npm workspaces** monorepo containing four packages: `apps/api/`, `apps/web/`, `apps/mobile/`, and `packages/shared/`.

## Prerequisites

- **Node.js:** v20+ (Node 24 recommended) and `npm` v10+
- **PostgreSQL:** Local PostgreSQL instance for running the API and integration tests
- **Mobile (optional):** Xcode Simulator (iOS) or Android Emulator for native mobile testing

## Initial Setup

```bash
npm install
npm run build:shared
cp apps/api/.env.example apps/api/.env
# Update DATABASE_URL in apps/api/.env, then push schema to a fresh DB:
npm run db:push
```

Optional client `.env` overrides:

```bash
cp apps/web/.env.example apps/web/.env
cp apps/mobile/.env.example apps/mobile/.env
```

Never commit `.env` files or secrets — keep all credentials strictly in `apps/api/.env`.

## Repository Conventions

- **Dependencies & Workspaces:** Root `package.json` manages `packages/*` and `apps/*` with a single root `package-lock.json`.
  - For `apps/mobile/`, **always** install Expo/RN packages via `npx expo install <pkg>` inside `apps/mobile/` so dependency versions match Expo SDK 58.
  - Whenever you modify `packages/shared/`, rebuild it with `npm run build:shared` before running `api`, `web`, or `mobile` checks.
- **`apps/api/` (`@squadsplit/api` — Express 5 MVC):**
  - Import shared Zod schemas and domain helpers from `@squadsplit/shared`.
  - Keep database queries in `apps/api/src/models/`, business logic in `apps/api/src/controllers/`, and public DTO serialization in `apps/api/src/views/`.
  - Represent all monetary values as integers in smallest currency units (paise/cents).
- **`apps/web/` (`@squadsplit/web` — Nuxt 4):**
  - Keep application code under `apps/web/app/`.
  - Import shared Zod schemas, pure utils, and API helpers from `@squadsplit/shared`.
- **`apps/mobile/` (`@squadsplit/mobile` — Expo SDK 58):**
  - Keep `apps/mobile/src/app/` routes-only (`_layout.tsx` and screens). Put components, hooks, screens, and utilities in sibling folders under `apps/mobile/src/`.
  - Do not manually create or edit `apps/mobile/ios/` or `apps/mobile/android/` (CNG-managed via `apps/mobile/app.json`).
  - Import shared API client helpers from `@squadsplit/shared/api` (or `@squadsplit/shared`).
- **`packages/shared/` (`@squadsplit/shared`):**
  - Keep code strictly framework-independent (no Vue, Nuxt, React, React Native, Expo, or Node-only imports).
  - Support both cookie-based web auth (`credentials: 'include'`) and Bearer-token mobile auth (`Authorization: Bearer <token>`).

## Required Verification Before Opening a PR

Run all checks from the repository root:

```bash
npm run lint       # ESLint on apps/mobile/src and packages/shared/src
npm run typecheck  # Build shared + TypeScript checks across shared, api, web, and mobile
npm test           # Vitest unit + Express API integration suite
npm run build      # Production builds for shared, api, and web
```

If you changed `apps/mobile/` dependencies or configuration, also run inside `apps/mobile/`:

```bash
npx expo-doctor
```

## Keeping Docs in Sync

- When adding or changing API endpoints or payloads, update [docs/API.md](docs/API.md) and `packages/shared/`.
- When adding environment variables or changing folder structure, update the relevant package README (`apps/api/README.md`, `apps/web/README.md`, `apps/mobile/README.md`, or `packages/shared/README.md`).

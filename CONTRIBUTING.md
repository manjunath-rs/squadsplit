# Contributing to SquadSplit

Thank you for contributing to SquadSplit. This repository contains four coordinated areas: `backend/`, `web/`, `mobile/`, and `shared/`.

## Prerequisites

- **Node.js:** v20+ (Node 24 recommended) and `npm`
- **PostgreSQL:** Local PostgreSQL instance for running the backend and integration tests
- **Mobile (optional):** Xcode Simulator (iOS) or Android Emulator for native mobile testing

## Initial Setup

```bash
npm run setup
cp backend/.env.example backend/.env
# Update DATABASE_URL in backend/.env, then push schema to a fresh DB:
npm --prefix backend run db:push
```

Optional client `.env` overrides:

```bash
cp web/.env.example web/.env
cp mobile/.env.example mobile/.env
```

Never commit `.env` files or secrets — keep all credentials strictly in `backend/.env`.

## Repository Conventions

- **Dependencies & Lockfiles:** `backend/`, `web/`, and `mobile/` each manage their own `package.json` and `package-lock.json`.
  - For `mobile/`, **always** install packages via `npx expo install <pkg>` inside `mobile/` so dependency versions match Expo SDK 58.
  - Keep `package-lock.json` updated whenever you change dependencies so `npm run setup` (`npm ci`) succeeds cleanly.
- **`backend/` (Express 5 MVC):**
  - Validate request payloads with Zod in `backend/src/schemas/`.
  - Keep database queries in `backend/src/models/`, business logic in `backend/src/controllers/`, and public DTO serialization in `backend/src/views/`.
  - Represent all monetary values as integers in smallest currency units (paise/cents).
- **`web/` (Nuxt 4):**
  - Keep application code under `web/app/`.
  - Import shared client code via `@shared/*` (not Nuxt's `#shared` alias).
- **`mobile/` (Expo SDK 58):**
  - Keep `mobile/src/app/` routes-only (`_layout.tsx` and screens). Put components, hooks, screens, and utilities in sibling folders under `mobile/src/`.
  - Do not manually create or edit `mobile/ios/` or `mobile/android/` (CNG-managed via `mobile/app.json`).
  - Import shared client code via `@shared/*`.
- **`shared/`:**
  - Keep code strictly framework-independent (no Vue, Nuxt, React, React Native, Expo, or Node-only imports).
  - Support both cookie-based web auth (`credentials: 'include'`) and Bearer-token mobile auth (`Authorization: Bearer <token>`).

## Required Verification Before Opening a PR

Run all checks from the repository root:

```bash
npm run lint       # ESLint on mobile/src and shared/
npm run typecheck  # TypeScript check across backend, mobile, and web
npm test           # Vitest unit + Express API integration suite
npm run build      # Production builds for backend and web
```

If you changed `mobile/` dependencies or configuration, also run inside `mobile/`:

```bash
npx expo-doctor
```

## Keeping Docs in Sync

- When adding or changing API endpoints or payloads, update [docs/API.md](docs/API.md) and `shared/api.ts`.
- When adding environment variables or changing folder structure, update the relevant app README (`backend/README.md`, `web/README.md`, `mobile/README.md`, or `shared/README.md`).

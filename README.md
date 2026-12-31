# SquadSplit

Monorepo structured with **npm workspaces** (`apps/*`, `packages/*`), where a single Express 5 API (`apps/api`) serves both the Nuxt 4 web app (`apps/web`) and Expo SDK 58 mobile app (`apps/mobile`), sharing Zod schemas, domain helpers, and typed API client utilities via `@squadsplit/shared` (`packages/shared`).

| Directory | Package | Purpose |
| --- | --- | --- |
| `apps/api/` | `@squadsplit/api` | Express 5 API, Drizzle schema, and Vitest tests |
| `apps/web/` | `@squadsplit/web` | Nuxt 4 and Vue browser UI (`apps/web/app/`) |
| `apps/mobile/` | `@squadsplit/mobile` | Expo SDK 58 and React Native screens (`apps/mobile/src/app/`) |
| `packages/shared/` | `@squadsplit/shared` | Shared Zod schemas, pure utilities, and typed API client |

## Local development

Use Node 20+ (Node 24 recommended), npm 10+, and a local PostgreSQL database.

1. Run `npm install` from the repository root.
2. Build the shared package once: `npm run build:shared`.
3. Copy `apps/api/.env.example` to `apps/api/.env` if missing. Set `DATABASE_URL` to your development database and `FRONTEND_URL=http://localhost:3000`. For a new empty database run `npm run db:push`.
4. Start the development servers from the repository root:

| Command | Result |
| --- | --- |
| `npm run dev` | Builds `@squadsplit/shared`, then watches `shared`, `api`, and `web` concurrently |
| `npm run dev:shared` | Watches `packages/shared` (`tsc -w`) |
| `npm run dev:api` | Express at `http://localhost:4000/api/health` |
| `npm run dev:web` | Nuxt at `http://localhost:3000` |
| `npm run dev:mobile` | Expo development server |

The browser and iOS simulator default to `http://localhost:4000/api`. Android Emulator uses `http://10.0.2.2:4000/api`. For a physical phone on a trusted Wi-Fi network, set `HOST=0.0.0.0` in `apps/api/.env` and `EXPO_PUBLIC_API_BASE=http://YOUR_LAN_IP:4000/api` in `apps/mobile/.env`. Restart both services.

Override the web URL with `NUXT_PUBLIC_API_BASE` in `apps/web/.env`. Include the `/api` suffix. Keep credentials exclusively in `apps/api/.env`.

## Verification

Run from the repository root:

```bash
npm run lint       # ESLint on apps/mobile and packages/shared
npm run typecheck  # Build shared + TypeScript checks across shared, api, web, and mobile
npm test           # Vitest suites for packages/shared and apps/api
npm run build      # Production builds for shared, api, and web
```

Run Expo CLI commands inside `apps/mobile/`.

## CI/CD & Auto-Deployment

GitHub Actions workflows in `.github/workflows/` automate validation, release PRs, and production DB schema sync:

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| `.github/workflows/ci.yml` | Push / PR to `dev` or `main` | Runs PostgreSQL 16 schema push, lint, typecheck, tests, and production builds |
| `.github/workflows/promote-dev-to-main.yml` | Push to `dev` | Validates `dev` and auto-creates/updates the `🚀 Release: Promote dev to main` PR |
| `.github/workflows/db-migrate.yml` | DB changes on `main` (or manual) | Runs `npm run db:push:ci` against the `production` environment's `DATABASE_URL` |

For **Hostinger Business Web Hosting** (GitHub OAuth auto-deploy on `main`, root directory empty, Node.js 22):

| App | Framework | Build Script | Output Directory | Entry File |
| --- | --- | --- | --- | --- |
| **API** (`apps/api`) | `Express` | `build:api` (`npm run build:api`) | *(none)* | `apps/api/dist/index.js` |
| **Web** (`apps/web`) | `Nuxt` | `build:web` (`npm run build:web`) | `apps/web/.output` | `server/index.mjs` |

## Documentation

| Document | Contents |
| --- | --- |
| [apps/api/README.md](apps/api/README.md) | Express 5 + Drizzle ORM backend setup, scripts, and endpoints |
| [apps/web/README.md](apps/web/README.md) | Nuxt 4 + Vue 3 web client setup, env vars, and deployment notes |
| [apps/mobile/README.md](apps/mobile/README.md) | Expo SDK 58 + React Native setup, emulator/LAN URLs, and EAS notes |
| [packages/shared/README.md](packages/shared/README.md) | `@squadsplit/shared` workspace package rules and exports |

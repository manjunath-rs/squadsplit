# SquadSplit

Both clients call the same Express server through `shared/api.ts` (imported via `@shared/api`). The initial screen previews an outing using `GET /api/join/:code`. Express owns sessions, business rules and PostgreSQL access.

| Directory | Purpose |
| --- | --- |
| backend/ | Express 5 API, Drizzle schema and Vitest tests |
| web/app/ | Nuxt 4 and Vue browser UI |
| mobile/src/app/ | Expo SDK 58 and React Native screens for iOS and Android |
| shared/ | Framework-independent TypeScript API client (`@shared/*`) |

All four directories are tracked together in this repository.

## Local development

Use Node 24, npm and a local PostgreSQL database. Each application has its own lockfile.

1. Run `npm run setup` from the root.
2. Copy `backend/.env.example` to `backend/.env` if missing. Set `DATABASE_URL` to your development database and `FRONTEND_URL=http://localhost:3000`. For a new empty database run `npm --prefix backend run db:push`.
3. Run each command in a separate terminal from the root.

| Command | Result |
| --- | --- |
| `npm run backend` | Express at http://localhost:4000/api/health |
| `npm run web` | Nuxt at http://localhost:3000 |
| `npm run mobile` | Expo development server |

The browser and iOS simulator default to http://localhost:4000/api. Android Emulator uses http://10.0.2.2:4000/api. For a physical phone on a trusted Wi-Fi network, set `HOST=0.0.0.0` in backend/.env and `EXPO_PUBLIC_API_BASE=http://YOUR_LAN_IP:4000/api` in mobile/.env. Restart both services.

Override the web URL with `NUXT_PUBLIC_API_BASE` in web/.env. Include the /api suffix. Keep credentials exclusively in backend/.env.

## Verification

Run `npm run lint` for mobile and shared code, `npm run typecheck` for all three apps, `npm test` for Express, and `npm run build` for Express and Nuxt. Run Expo commands inside `mobile/`.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/TECHSTACK.md](docs/TECHSTACK.md) | Languages, frameworks, libraries, and tooling versions across all apps |
| [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) | Phased implementation roadmap and progress checklist across all apps |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System topology, MVC layout, dual-transport auth, split engine, and 12-table PostgreSQL schema |
| [docs/API.md](docs/API.md) | Complete REST API endpoint reference |
| [backend/README.md](backend/README.md) | Express 5 + Drizzle ORM backend setup, scripts, and endpoints |
| [web/README.md](web/README.md) | Nuxt 4 + Vue 3 web client setup, env vars, and deployment notes |
| [mobile/README.md](mobile/README.md) | Expo SDK 58 + React Native setup, emulator/LAN URLs, and EAS notes |
| [shared/README.md](shared/README.md) | `@shared/*` framework-independent API client rules and alias wiring |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, conventions, and pre-PR verification checklist |
| [AGENTS.md](AGENTS.md) | AI coding agent guidelines for this repository |

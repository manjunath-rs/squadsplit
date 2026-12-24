# SquadSplit Web (Nuxt 4 + Vue 3 + Pinia + Tailwind CSS v4)

Browser web application for **SquadSplit**, built with **Nuxt 4**, **Vue 3**, **Pinia**, **Tailwind CSS v4**, and **TypeScript**.

## Folder Structure

```text
web/
├── app/
│   ├── assets/
│   │   └── css/
│   │       └── main.css # Tailwind CSS v4 entry (@import "tailwindcss") + @theme tokens
│   ├── stores/
│   │   └── invite.ts    # Auto-imported Pinia stores (`useInviteStore`, etc.)
│   └── app.vue          # Root Vue entry (add pages/, components/, composables/, layouts/ here)
├── nuxt.config.ts       # Nuxt config, @pinia/nuxt, @tailwindcss/vite, runtimeConfig, and @shared alias
├── tsconfig.json        # Extends generated .nuxt/tsconfig.json
├── .env.example         # Public API base URL template
└── package.json
```

## Quick Start

From the repository root:

```bash
npm run setup
npm run web
```

Or inside `web/`:

```bash
npm ci
cp .env.example .env
npm run dev
```

The app runs at `http://localhost:3000` by default and calls the Express backend at `http://localhost:4000/api`.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `NUXT_PUBLIC_API_BASE` | `http://localhost:4000/api` | Express API base URL (must include the `/api` suffix) |

Keep all database credentials and secrets exclusively in `backend/.env`.

## Scripts

Run from `web/` (or via root orchestration scripts):

| Script | Description |
| --- | --- |
| `npm run dev` | Start Nuxt development server (`http://localhost:3000`) |
| `npm run typecheck` | Run `nuxt typecheck` (`vue-tsc`) |
| `npm run build` | Build client, server, and Nitro bundles to `.output/` |

## Shared API Client (`@shared/*`)

`web/nuxt.config.ts` aliases `@shared` to the root `../shared` directory (separate from Nuxt 4's built-in `#shared` alias). Import API helpers and DTO types via:

```ts
import { previewInvite, type Outing } from '@shared/api'
```

Browser requests use cookie-based sessions (`credentials: 'include'`), so make sure `FRONTEND_URL` in `backend/.env` includes the web origin (default `http://localhost:3000`).

## Deployment Notes

Because `@shared` resolves to `../shared`, CI/Docker/cloud builds must include both `web/` and `shared/` from the repository root (not `web/` in isolation).

# SquadSplit Web (`@squadsplit/web`)

Browser web application for **SquadSplit**, built with **Nuxt 4**, **Vue 3**, **Pinia**, **Tailwind CSS v4**, **Reka UI**, and **TypeScript**.

## Folder Structure

```text
apps/web/
├── app/
│   ├── assets/css/main.css      # Tailwind CSS v4 entry & theme tokens
│   ├── components/              # AppHeader, NotificationBell, expense/, member/, poll/, settlement/, ui/
│   ├── composables/             # useApi, useUserSession, useSplitCalculator, useToast
│   ├── layouts/default.vue      # App shell with desktop footer & mobile bottom navigation
│   ├── lib/utils.ts             # Class name helpers (`cn`)
│   ├── pages/                   # Dashboard (`/`), `/outings/new`, `/outings/[id]`, `/join/[code]`, `/friends`, `/account`, `/login`
│   ├── plugins/auth.ts          # Hydrates session from Express `/api/auth/me` on startup
│   ├── stores/                  # Pinia stores (`auth`, `outing`, `notifications`)
│   └── app.vue                  # Root Vue entry with `<NuxtLayout>`, `<NuxtPage>`, and `<Toaster>`
├── public/favicon.svg           # Brand favicon
├── components.json              # shadcn-vue / Reka UI component registry config
├── nuxt.config.ts               # Nuxt config, @nuxtjs/color-mode, @pinia/nuxt, @tailwindcss/vite, runtimeConfig
├── tsconfig.json                # Extends generated .nuxt/tsconfig.json
├── .env.example                 # Public API base URL & Google OAuth toggle template
└── package.json
```

## Quick Start

From the repository root:

```bash
npm install
npm run build:shared
npm run dev         # Starts both apps/api (4000) and apps/web (3000)
```

Or run web alone from the root:

```bash
npm run dev:web
```

The app runs at `http://localhost:3000` by default and calls the Express API at `http://localhost:4000/api`.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `NUXT_PUBLIC_API_BASE` | `http://localhost:4000/api` | Express API base URL (must include the `/api` suffix) |
| `NUXT_PUBLIC_GOOGLE_AUTH_ENABLED` | `false` | Show Google OAuth sign-in buttons pointing to `${apiBase}/auth/google` |

Keep all database credentials and secrets exclusively in `apps/api/.env`.

## Scripts

Run from `apps/web/` (or via root workspace scripts):

| Script | Description |
| --- | --- |
| `npm run dev` | Start Nuxt development server (`http://localhost:3000`) |
| `npm run typecheck` | Run `nuxt typecheck` (`vue-tsc`) |
| `npm run build` | Build client, server, and Nitro bundles to `.output/` |
| `npm start` | Start the built Nitro production server (`node .output/server/index.mjs`) |
| `npm run preview` | Preview the production build locally |

## API & Session Integration

- Shared Zod schemas and pure utilities are imported directly from the `@squadsplit/shared` workspace package.
- All API calls route through `apiFetch` in `app/composables/useApi.ts`, resolving `/api/*` paths against `runtimeConfig.public.apiBase`.
- Browser requests send `credentials: 'include'` for HttpOnly `squadsplit_session` cookies, and SSR requests forward incoming `cookie` headers via `useRequestHeaders(['cookie'])`.
- Ensure `FRONTEND_URL` in `apps/api/.env` includes the web origin (default `http://localhost:3000`).

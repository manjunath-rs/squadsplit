# SquadSplit Architecture

SquadSplit is a multi-app TypeScript repository where a single **Express 5 + PostgreSQL** API serves both a **Nuxt 4** web application and an **Expo / React Native** mobile application through a lightweight **shared** API client.

## High-Level Topology

```text
┌─────────────────────────┐      ┌──────────────────────────┐
│  web/ (Nuxt 4 + Vue 3)  │      │ mobile/ (Expo SDK 58 RN) │
│  http://localhost:3000  │      │  iOS & Android Clients   │
└────────────┬────────────┘      └─────────────┬────────────┘
             │ import @shared/*                │ import @shared/*
             └───────────────┬─────────────────┘
                             ▼
               ┌───────────────────────────┐
               │  shared/ (TS API Client)  │
               │  Cookie + Bearer support  │
               └─────────────┬─────────────┘
                             │ HTTP / JSON (/api/*)
                             ▼
               ┌───────────────────────────┐
               │ backend/ (Express 5 MVC)  │
               │  http://localhost:4000    │
               └─────────────┬─────────────┘
                             │ Drizzle ORM (pg)
                             ▼
               ┌───────────────────────────┐
               │        PostgreSQL         │
               └───────────────────────────┘
```

## Repository Layout

| Directory | Stack | Ownership |
| --- | --- | --- |
| `backend/` | Express 5, TypeScript (ESM), Drizzle ORM, PostgreSQL, Zod, Vitest | Auth sessions, business rules, debt simplification, DB migrations, REST API |
| `web/` | Nuxt 4, Vue 3, Pinia, Tailwind CSS v4, Vite, Nitro | Browser UI; authenticates with `HttpOnly` session cookies |
| `mobile/` | Expo SDK 58, Expo Router, React Native | iOS & Android UI; authenticates with `Authorization: Bearer <token>` |
| `shared/` | Pure TypeScript (`fetch`) | Framework-independent API client functions and DTO types (`@shared/*`) |

Each of `backend/`, `web/`, and `mobile/` maintains its own `package.json` and `package-lock.json` so Node/Express, Vue/Vite, and React Native/Metro dependencies never suffer hoisting conflicts. Root `package.json` orchestrates common workflows via `npm --prefix`.

## Backend MVC Architecture (`backend/src/`)

- `config/env.ts` — Environment loading, `DATABASE_URL` normalization, CORS origin list, cookie & OAuth settings.
- `db/schema.ts` & `db/index.ts` — Drizzle ORM PostgreSQL schema and connection pool.
- `middleware/` — `attachSession` (cookie + Bearer resolution), `validateBody` (Zod validation), centralized `errorHandler`.
- `routes/` — Declarative Express 5 routers mounted under `/api/*`.
- `controllers/` — Request orchestration, authorization checks, and business rules.
- `models/` — Data-access layer wrapping Drizzle queries and transactions.
- `views/` — Pure TypeScript JSON presenters that whitelist public DTO fields and strip sensitive columns (such as `passwordHash`).
- `utils/` — `splitEngine.ts` (integer Min-Cash-Flow debt simplification), `outingExpiration.ts`, `password.ts` (`@adonisjs/hash` Scrypt), `session.ts` (SHA-256 opaque tokens), `errors.ts`.

## Authentication & Sessions

SquadSplit uses **dual-transport database-backed opaque sessions** (`user_sessions` table):

1. Server generates a 32-byte cryptographically random token and stores only its `SHA-256` hex hash in `user_sessions` (90-day TTL).
2. **Web** receives and sends the token via an `HttpOnly`, `SameSite=Lax` cookie (`squadsplit_session`) using `credentials: 'include'`.
3. **Mobile / API clients** receive the token in JSON responses and pass it via `Authorization: Bearer <token>`.
4. **Guest-first onboarding:** Users can start as guests (`auth_provider = 'guest'`) and upgrade in-place to `email` or `google` (OAuth 2.0 + PKCE via `arctic`) while keeping the same `users.id` and outing history.

## Monetary Precision & Split Engine

- All monetary amounts (`estimatedBudget`, `totalAmount`, `amountPaid`, `amountOwed`, `amount`) are stored as **integers in the smallest currency unit** (e.g., paise for INR, cents for USD) to prevent floating-point drift.
- Supported split types: `equal`, `exact`, `percentage`, `shares`.
- `backend/src/utils/splitEngine.ts` computes deterministic remainders and simplifies multi-person debts using a Min-Cash-Flow algorithm.

## Database Schema Overview (`backend/src/db/schema.ts`)

12 PostgreSQL tables managed with Drizzle ORM:

| Table | Purpose |
| --- | --- |
| `users` | Guest, email, and Google OAuth user accounts |
| `user_sessions` | Hashed opaque session tokens (`SHA-256`) with expiration |
| `outings` | Trips, restaurants, parties, or events with 8-char `invite_code`, `join_policy`, and lifecycle `status` (`planning`, `active`, `settling`, `completed`) |
| `outing_members` | Links users or unclaimed manual placeholders to an outing with role, join status, RSVP, and UPI ID |
| `polls` | Group decision polls (`rsvp`, `venue`, `date`, `custom`) |
| `poll_options` | Choices belonging to a poll |
| `poll_votes` | Unique `(option_id, member_id)` vote records |
| `expenses` | Expense header with category, integer total amount, and split type |
| `expense_payers` | Single- or multi-payer contribution amounts |
| `expense_splits` | Per-member owed amounts and split values |
| `settlements` | Recorded debt payments (`upi`, `cash`, `bank`, `other`) and confirmation status |
| `starred_friends` | Per-user frequently split/starred friend keys |

## Deployment Considerations

- **Backend:** Build with `npm --prefix backend run build` and run `node dist/index.js` (PM2 cluster/fork config provided in `backend/ecosystem.config.cjs`). Ensure `FRONTEND_URL` includes all allowed browser origins (comma-separated).
- **Web & Mobile:** Because both import `@shared/*` from `../shared`, build pipelines (Docker, CI, EAS Build) should run from the repository root context so `shared/` is present alongside `web/` and `mobile/`.

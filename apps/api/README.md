# SquadSplit Backend (Express 5 + TypeScript)

Standalone REST API server for **SquadSplit / OutingSplit**, built with **Express 5**, **TypeScript (ESM)**, **Drizzle ORM**, **PostgreSQL (`pg`)**, and **Zod**.

## Architecture & Key Features

- **MVC Folder Layout (`src/`):**
  - `src/models/` — Domain data-access models wrapping Drizzle ORM queries & transactions (`user`, `session`, `outing`, `member`, `poll`, `expense`, `settlement`, `friend`, `notification`).
  - `src/controllers/` — HTTP request/response orchestrators & business rules (`auth`, `account`, `join`, `outing`, `member`, `poll`, `expense`, `settlement`, `friend`, `notification`, `health`).
  - `src/views/` — Pure TypeScript JSON View Presenters/Serializers (no HTML template engine; whitelists public DTO fields and keeps sensitive columns like `passwordHash` out of responses).
  - `src/routes/` — Thin declarative Express routers wiring endpoints, Zod validation middleware, and controllers.
- **Express 5 Native Async Error Handling:** Rejected promises in async route handlers and middleware automatically forward to the centralized error handler.
- **Dual-Transport Database-Backed Session Auth (`user_sessions`):**
  - Issues cryptographically random 32-byte opaque session tokens stored as `SHA-256` hashes in PostgreSQL (`user_sessions`).
  - Accepted via **both** `HttpOnly`, `SameSite=Lax` cookie (`squadsplit_session`, for web browsers) **and** `Authorization: Bearer <token>` (for mobile apps / Postman / API clients).
  - Supports **Quick Guest Join**, **in-place Guest → Email/Google upgrades** (preserving `users.id`), and instant revocation on logout.
  - Uses `@adonisjs/hash` (`Scrypt`) so password hashes are 100% compatible with the Nuxt backend against the same PostgreSQL database.
  - Supports **Google OAuth 2.0 + PKCE** via `arctic` v3.
- **Integer Monetary Precision:** All currency amounts are validated and calculated in smallest currency units (paise/cents) with deterministic Min-Cash-Flow debt simplification (`src/utils/splitEngine.ts`).
- **Shared Contracts (`@squadsplit/shared`):** Zod request schemas and domain utilities live in `packages/shared/` and are shared with `apps/web` and `apps/mobile`; Drizzle schema (`src/db/schema.ts`) and PM2 config (`ecosystem.config.cjs`) live here.

## Quick Start

From the repository root:

```bash
# 1. Install workspace dependencies & build shared package
npm install
npm run build:shared

# 2. Configure environment
cp apps/api/.env.example apps/api/.env
# Edit DATABASE_URL, FRONTEND_URL, and optional Google OAuth credentials

# 3. Push schema (if starting on a fresh database)
npm run db:push

# 4. Run in development (port 4000)
npm run dev:api
```

## Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start dev server with hot reload (`tsx watch`) |
| `npm run typecheck` | Run TypeScript strict type-checking |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Start compiled production server (`node dist/index.js`) |
| `npm test` | Run unit & API integration tests (`vitest`) |
| `npm run db:push` | Push Drizzle schema to PostgreSQL |

## API Endpoints

- **Health:** `GET /api/health`
- **Auth:** `GET /api/auth/me`, `POST /api/auth/check-email`, `POST /api/auth/guest`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/google`, `GET /api/auth/google/callback`
- **Account:** `GET /api/account/me`, `PATCH /api/account/profile`, `POST /api/account/password`
- **Invites & Joining:** `GET /api/join/:code`, `POST /api/join/:code`
- **Outings:** `GET /api/outings`, `POST /api/outings`, `GET /api/outings/:id`, `PATCH /api/outings/:id`, `DELETE /api/outings/:id`
- **Members:** `POST /api/outings/:id/members`, `PATCH /api/outings/:id/members/:memberId`
- **Polls:** `POST /api/outings/:id/polls`, `POST /api/polls/:pollId/vote`, `PATCH /api/polls/:pollId`
- **Expenses:** `GET /api/outings/:id/expenses`, `POST /api/outings/:id/expenses`, `PATCH /api/outings/:id/expenses/:expenseId`, `DELETE /api/outings/:id/expenses/:expenseId`
- **Balances & Settlements:** `GET /api/outings/:id/balances`, `POST /api/outings/:id/settlements`, `PATCH /api/outings/:id/settlements/:settlementId`
- **Friends:** `GET /api/friends` (supports `?toggleStar=<key>`)
- **Notifications:** `GET /api/notifications`, `PATCH /api/notifications/read`

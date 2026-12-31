# SquadSplit Implementation Checklist

End-to-end implementation tracker across `apps/api/`, `packages/shared/`, `apps/web/`, and `apps/mobile/`. Checked items (`[x]`) reflect work already built and verified in this repository.

---

## Phase 0 — Repository Structure, Tooling & Documentation

- [x] Organize unified npm workspaces monorepo into `apps/api/`, `apps/web/`, `apps/mobile/`, and `packages/shared/` (`tsconfig.base.json`, `.npmrc`)
- [x] Merge API into the parent Git repository (single unified Git history)
- [x] Configure root workspace scripts in `package.json` (`dev`, `dev:api`, `dev:web`, `dev:mobile`, `build:shared`, `build:api`, `build:web`, `build`, `lint`, `typecheck`, `test`, `db:*`)
- [x] Consolidate shared Zod schemas, pure utils, and API client into `@squadsplit/shared` (`packages/shared/`) consumed by `apps/api/`, `apps/web/`, and `apps/mobile/`
- [x] Clean up `apps/mobile/` Expo web & starter template leftovers (`app.json`, `scripts/`, unused demo assets)
- [x] Standardize `.gitignore` across all workspaces (`.env*`, `!.env.example`, `.nuxt/`, `.output/`, `apps/mobile/ios/`, `apps/mobile/android/`)
- [x] Create project documentation (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, per-package READMEs, `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/TECHSTACK.md`, `docs/IMPLEMENTATION.md`)

---

## Phase 1 — Backend REST API (`apps/api/`)

- [x] Express 5 + TypeScript (ESM) MVC layout (`routes/`, `controllers/`, `models/`, `views/`, `schemas/`, `middleware/`, `utils/`)
- [x] PostgreSQL + Drizzle ORM 12-table schema (`users`, `user_sessions`, `outings`, `outing_members`, `polls`, `poll_options`, `poll_votes`, `expenses`, `expense_payers`, `expense_splits`, `settlements`, `starred_friends`)
- [x] Dual-transport opaque session auth (`squadsplit_session` HttpOnly cookie + `Authorization: Bearer <token>`)
- [x] Auth endpoints: `/api/auth/me`, `/guest`, `/register`, `/login`, `/logout`, `/google`, `/google/callback` (with in-place guest upgrade)
- [x] Invite & join endpoints: `GET /api/join/:code` and `POST /api/join/:code` (including unclaimed member claim & approval policies)
- [x] Outings & members CRUD: `/api/outings`, `/api/outings/:id`, `/api/outings/:id/members`, multi-member active deletion approvals, and planning expiration checks
- [x] Polls & voting endpoints: `/api/outings/:id/polls`, `/api/polls/:pollId/vote`, `PATCH /api/polls/:pollId`
- [x] Expenses & integer split engine (`equal`, `exact`, `percentage`, `shares`, single & multi-payer)
- [x] Balances & Min-Cash-Flow simplified settlements: `/api/outings/:id/balances`, `/api/outings/:id/settlements`, confirmation workflow
- [x] Frequent / starred friends endpoint: `GET /api/friends` (`?toggleStar=`)
- [x] Vitest unit & Express/PostgreSQL API integration suite (16/16 passing)
- [ ] Add ESLint configuration and `lint` script for `backend/`
- [ ] Add rate limiting for auth and invite endpoints (production hardening)
- [ ] Verify production migration workflow (`drizzle-kit generate` + SQL migrations instead of `db:push`)

---

## Phase 2 — Shared Package (`packages/shared/` — `@squadsplit/shared`)

- [x] Create framework-independent `@squadsplit/shared` workspace package with Zod schemas (`src/schemas/`), pure utils (`src/utils/`), and `previewInvite` API helper (`src/api/`)
- [ ] Extract shared request helper (`apiFetch`) with typed error class (`ApiError` carrying HTTP status & server message)
- [ ] Define shared TypeScript DTOs matching `backend/src/views/*.view.ts`:
  - [ ] Auth & user types (`SessionUser`, `AuthResponse`)
  - [ ] Outing, invite preview, & member types (`Outing`, `OutingDetail`, `OutingMember`, `InvitePreview`)
  - [ ] Poll, option, & vote types (`Poll`, `PollOption`)
  - [ ] Expense, payer, & split types (`Expense`, `ExpensePayer`, `ExpenseSplit`)
  - [ ] Balance & settlement types (`MemberBalance`, `SimplifiedTransfer`, `Settlement`)
  - [ ] Friend types (`FriendSummary`)
- [ ] Implement typed client functions for all API groups:
  - [ ] Auth (`getMe`, `guestSignIn`, `register`, `login`, `logout`)
  - [ ] Join (`previewInvite`, `joinByInviteCode`)
  - [ ] Outings & members (`listOutings`, `createOuting`, `getOuting`, `updateOuting`, `deleteOuting`, `addManualMember`, `updateMember`)
  - [ ] Polls (`createPoll`, `castPollVote`, `updatePoll`)
  - [ ] Expenses (`listExpenses`, `createExpense`, `deleteExpense`)
  - [ ] Balances & settlements (`getBalances`, `createSettlement`, `updateSettlementStatus`)
  - [ ] Friends (`listFriends`, `toggleStarFriend`)
- [ ] Add shared pure helpers:
  - [ ] Currency formatting & parsing (smallest integer unit ↔ display string, default `INR`)
  - [ ] Date range & outing status badge helpers
  - [ ] Client-side split preview validation (equal, exact, percentage, shares)

---

## Phase 3 — Web Application (`apps/web/` — Nuxt 4 + Vue 3)

- [x] Bootstrap Nuxt 4 (`web/app/app.vue`) with Pinia (`@pinia/nuxt`, `web/app/stores/invite.ts`), Tailwind CSS v4 (`@tailwindcss/vite`, `web/app/assets/css/main.css`), and initial invite preview screen calling `@shared/api`
- [ ] Set up app structure (`web/app/pages/`, `components/`, `stores/`, `composables/`, `layouts/`, `middleware/`) and Tailwind `@theme` design tokens / responsive components
- [ ] Auth & session state:
  - [ ] `useAuthStore` Pinia store hydrating session from `GET /api/auth/me`
  - [ ] Login, register, quick guest sign-in, and Google OAuth pages/flows
  - [ ] Guest → full account upgrade banner & modal
  - [ ] Auth route middleware for protected pages
- [ ] Invite & join flow (`/join/[code]`):
  - [ ] Shareable invite landing page with outing preview & squad roster
  - [ ] Join as new member or claim an unclaimed placeholder (supports guest quick join)
  - [ ] Pending-approval state handling when `joinPolicy === 'require_approval'`
- [ ] Outings dashboard (`/`):
  - [ ] List outings grouped/filtered by status (`planning`, `active`, `settling`, `completed`)
  - [ ] Create outing flow (title, category, dates, location, budget, currency, join policy)
- [ ] Outing workspace (`/outings/[id]`):
  - [ ] Overview header, invite link copy/toggle, status progression, reschedule/edit, delete approval flow
  - [ ] Squad members tab: add manual placeholders, approve/reject join requests, update RSVP & UPI ID
  - [ ] Polls tab: create polls (`rsvp`, `venue`, `date`, `custom`), cast/toggle votes, close/reopen polls
  - [ ] Expenses tab: list expenses, add expense modal (single/multi-payer + equal/exact/percentage/shares splits), expired-plan warning & reschedule shortcut, delete expense
  - [ ] Balances & settlements tab: net balances per member, simplified transfer suggestions, record settlement (`upi`, `cash`, `bank`, `other`), confirm/reject pending settlements
- [ ] Friends page (`/friends`): view frequent split buddies and toggle starred friends
- [ ] Add `@nuxt/eslint` linting and web smoke/component tests

---

## Phase 4 — Mobile Application (`apps/mobile/` — Expo SDK 58 + React Native)

- [x] Bootstrap Expo SDK 58 + Expo Router (`mobile/src/app/`) with initial invite preview screen calling `@shared/api`
- [ ] Establish mobile design tokens & reusable UI structure (`mobile/src/theme.ts`, `components/`, `screens/`, `hooks/`, `utils/`) using `@expo/ui` native controls where available
- [ ] Auth & secure session persistence:
  - [ ] Install `expo-secure-store` (via `npx expo install`) to store opaque Bearer tokens
  - [ ] Auth context/hook calling `GET /api/auth/me` on launch and attaching `{ token }` to all `@shared/api` calls
  - [ ] Guest quick-start, email sign-in/register, guest upgrade flow, and Google OAuth via `expo-web-browser` + `expo-linking` callback
- [ ] Navigation & deep linking:
  - [ ] Configure tab layout (Outings, Join/Scan, Friends, Profile) and stack/modal routes in `mobile/src/app/`
  - [ ] Deep-link `squadsplit://join/[code]` directly to the invite join screen
- [ ] Core screens:
  - [ ] Invite preview & join/claim screen (`join/[code]`)
  - [ ] Outings list & create outing sheet/modal
  - [ ] Outing detail screen with tabs/sections for Overview, Members (add placeholder, approve, RSVP, UPI ID), Polls (create, vote, close), Expenses (add with 4 split modes + multi-payer, delete), and Balances & Settlements (simplified debts, UPI deep-link/payment recording, confirm/reject)
  - [ ] Share invite code/link via native Share sheet
  - [ ] Friends screen with star toggling
- [ ] Native polish:
  - [ ] Haptic feedback (`expo-haptics`), keyboard avoidance, pull-to-refresh, empty/error/loading states, offline/timeout recovery
  - [ ] Custom app icons, splash screen, and light/dark semantic color support
- [ ] Configure EAS (`mobile/eas.json`) with `development`, `preview`, and `production` profiles (verifying repo-root context includes `shared/`)

---

## Phase 5 — Verification, CI & Production Release

- [ ] End-to-end manual walkthrough across `backend` + `web` + `mobile` (iOS Simulator, Android Emulator, and physical LAN device)
- [ ] Verify all root checks pass cleanly: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npx expo-doctor`
- [ ] Set up GitHub Actions (or CI) pipeline running lint, typecheck, backend tests (with PostgreSQL service), and builds on every PR
- [ ] Production backend deployment (PostgreSQL, env secrets, HTTPS, CORS `FRONTEND_URL`, PM2 `ecosystem.config.cjs`)
- [ ] Production web deployment (Nuxt Nitro build with `NUXT_PUBLIC_API_BASE` pointing to production API)
- [ ] Mobile store release via EAS Build + EAS Submit (TestFlight / App Store & Google Play internal track) + EAS Update channel setup

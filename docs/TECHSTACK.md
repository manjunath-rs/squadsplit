# SquadSplit Tech Stack

This document lists the languages, frameworks, libraries, and tooling used across **SquadSplit** (`apps/api/`, `apps/web/`, `apps/mobile/`, and `packages/shared/`).

## Runtime & Tooling

| Layer | Technology | Version / Notes |
| --- | --- | --- |
| Runtime | Node.js | `>=20.0.0` (Node 24 recommended) |
| Language | TypeScript | Strict mode across all workspaces (`tsconfig.base.json`; `5.7` in shared/api/web, `6.0` in mobile) |
| Package Manager | npm workspaces | Single root `package-lock.json` managing `packages/*` and `apps/*` |
| Linting | ESLint 9 (Flat Config) | `eslint-config-expo` covering `apps/mobile/src/` and `packages/shared/src/` |
| Version Control | Git | Single unified monorepo tracking `apps/api/`, `apps/web/`, `apps/mobile/`, and `packages/shared/` |

---

## Backend API (`apps/api/`)

Standalone REST API using an MVC architecture (`models/`, `controllers/`, `views/`, `routes/`) and ES Modules (`"type": "module"`).

| Category | Package / Tool | Version | Purpose |
| --- | --- | --- | --- |
| HTTP Framework | `express` | `^5.1.0` | REST routing & Express 5 native async error forwarding |
| Database | PostgreSQL + `pg` | `^8.13.3` | Primary relational database & connection pool |
| ORM & Migrations | `drizzle-orm` / `drizzle-kit` | `^0.45.4` / `^0.31.11` | Type-safe SQL schema (`src/db/schema.ts`), queries, and schema push/migrations |
| Validation | `zod` | `^4.6.7` | Request body & schema validation (`src/schemas/`) |
| Password Hashing | `@adonisjs/hash` | `^10.1.0` | Scrypt password hashing & verification |
| OAuth 2.0 | `arctic` | `^3.7.0` | Google OAuth 2.0 + PKCE flow |
| Security & HTTP | `helmet`, `cors`, `cookie-parser` | `^8.1.0`, `^2.8.5`, `^1.4.7` | Security headers, origin allowlist CORS, `HttpOnly` session cookies |
| IDs & Env | `nanoid`, `dotenv` | `^5.0.9`, `^16.4.7` | URL-safe primary keys/invite codes & `.env` loading |
| Dev Runner | `tsx` | `^4.19.3` | TypeScript watch server (`tsx watch src/index.ts`) |
| Testing | `vitest`, `supertest` | `^3.0.7`, `^7.0.0` | Unit tests (split engine, auth, expiration, views) & HTTP/PostgreSQL integration tests |
| Process Manager | PM2 | `ecosystem.config.cjs` | Production cluster (`PORT=4000`) and QA fork (`PORT=4001`) configs |

---

## Web Application (`apps/web/`)

Browser client using Nuxt 4's `app/` directory convention, **Tailwind CSS v4** for styling, and **Pinia** for state management.

| Category | Package / Tool | Version | Purpose |
| --- | --- | --- | --- |
| Framework | `nuxt` | `^4.0.0` | SSR/SPA web framework (Vite + Nitro server engine) |
| UI Library | `vue` | `^3.5.0` | Reactive component framework (`<script setup lang="ts">`) |
| State Management | `pinia`, `@pinia/nuxt` | `^4.1.1`, `^1.0.4` | Modular SSR-friendly stores auto-imported from `web/app/stores/` |
| Styling | `tailwindcss`, `@tailwindcss/vite` | `^4.3.5` | Utility-first CSS v4 compiled via the official Vite plugin |
| Type Checking | `typescript`, `vue-tsc` | `^6.0.3`, `^3.0.0` | Static type checks via `nuxt typecheck` |
| Shared Package | `@squadsplit/shared` | npm workspace | Resolves directly to `packages/shared` (schemas, utils, API client) |
| Auth Transport | Browser Cookies | `credentials: 'include'` | Uses `HttpOnly`, `SameSite=Lax` session cookie issued by Express |

### Tailwind CSS v4 Setup (`web/`)

- **Plugin registration:** Loaded directly in `web/nuxt.config.ts` via `vite.plugins: [tailwindcss()]` and global CSS entry `css: ['~/assets/css/main.css']` (no `tailwind.config.js` or PostCSS config required).
- **Theme tokens:** Custom SquadSplit design tokens are defined in `web/app/assets/css/main.css` using CSS-first `@theme` variables (`--color-surface`, `--color-ink`, `--color-brand`, `--color-brand-strong`, `--color-border-muted`) right below `@import "tailwindcss";`.
- **Styling convention:** Style components and pages with Tailwind utility classes and `@theme` tokens rather than scoped `<style>` blocks.

### Pinia Store Setup (`web/`)

- **Nuxt integration:** Registered via `modules: ['@pinia/nuxt']` in `web/nuxt.config.ts`, providing SSR-safe state hydration and auto-imports for `defineStore`, `storeToRefs`, `usePinia`, and `acceptHMRUpdate`.
- **Store directory:** All stores live in `web/app/stores/` and are auto-imported across `web/app/` (e.g. `web/app/stores/invite.ts` → `useInviteStore`).
- **Store convention:** Use Composition API setup stores (`defineStore('name', () => { ... })`), call `@shared/api` helpers inside store actions, read reactive fields in components with `storeToRefs(store)`, and include `acceptHMRUpdate` for hot module replacement during development.

---

## Mobile Application (`apps/mobile/`)

Cross-platform iOS and Android app built on Expo SDK 58 with Continuous Native Generation (CNG — no committed `ios/` or `android/` folders).

| Category | Package / Tool | Version | Purpose |
| --- | --- | --- | --- |
| Framework | `expo` | `~58.1.1` | Managed React Native toolchain, native modules, and CNG |
| Core UI | `react`, `react-native` | `19.3.0`, `0.88.1` | Native mobile UI with React Compiler enabled |
| Navigation | `expo-router` | `~58.0.34` | File-based routing in `mobile/src/app/` with typed routes |
| Native Components | `@expo/ui` | `~58.1.0` | Native SwiftUI (iOS) and Jetpack Compose (Android) controls |
| Visuals & Media | `expo-image`, `expo-symbols`, `expo-glass-effect`, `expo-font` | `~58.0.x` | Optimized images, SF Symbols, native glass effects, custom fonts |
| Gestures & Motion | `react-native-reanimated`, `react-native-gesture-handler`, `react-native-worklets` | `4.7.1`, `~3.3.0`, `0.13.0` | UI-thread animations and native gestures |
| Layout & Screens | `react-native-screens`, `react-native-safe-area-context` | `~4.30.1`, `~5.11.1` | Native navigation containers and safe-area insets |
| System & Linking | `expo-linking`, `expo-constants`, `expo-device`, `expo-splash-screen`, `expo-status-bar`, `expo-system-ui`, `expo-web-browser` | `~58.x` | Deep links (`squadsplit://`), device metadata, splash/status bar, OAuth browser |
| Bundler | Metro | `metro.config.js` | Expo SDK 58 automatic monorepo configuration (`expo/metro-config`) |
| Linting & Types | `eslint`, `eslint-config-expo`, `typescript` | `^9.0.0`, `~58.0.4`, `~6.0.3` | Static analysis and strict type-checking |
| Cloud Builds / OTA | EAS (`eas-cli`) | `npx eas-cli@latest` | Cloud iOS/Android builds, store submission, and OTA updates |
| Auth Transport | Bearer Token | `Authorization: Bearer` | Opaque DB-backed session token sent via `@shared/api` |

---

## Shared Package (`packages/shared/` — `@squadsplit/shared`)

| Category | Technology | Notes |
| --- | --- | --- |
| Language & Validation | TypeScript + `zod` + Web `fetch` | Zero framework-specific imports; compiles to ESM `dist/` with `.d.ts` declarations |
| Package Exports | `@squadsplit/shared`, `./api`, `./schemas`, `./utils` | Consumed via npm workspaces across `apps/api`, `apps/web`, and `apps/mobile` |
| Responsibility | Shared Zod schemas, pure utilities, and typed API client | Single source of truth for validation, expiration/filtering logic, and client requests |

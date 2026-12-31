This is an **npm workspaces** TypeScript monorepo for **SquadSplit** containing:

- `apps/api/` (`@squadsplit/api`) — Standalone Express 5 + Drizzle ORM + PostgreSQL REST API (`npm run dev:api`)
- `apps/web/` (`@squadsplit/web`) — Nuxt 4 + Vue 3 web application (`npm run dev:web`)
- `apps/mobile/` (`@squadsplit/mobile`) — Expo SDK 58 + React Native mobile application for iOS and Android (`npm run dev:mobile`)
- `packages/shared/` (`@squadsplit/shared`) — Framework-independent TypeScript schemas, pure utilities, and API client

Prioritize mobile-first patterns, performance, and cross-platform compatibility in `apps/mobile/`, and keep API contracts aligned across `apps/api/`, `packages/shared/`, `apps/web/`, and `apps/mobile/`.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code in `apps/mobile/` that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `apps/mobile/package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch `https://docs.expo.dev/llms.txt` — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Run root orchestration commands from the repository root:

```bash
npm install           # install dependencies across all npm workspaces
npm run dev           # build shared, then watch shared, API, and web concurrently
npm run dev:shared    # watch and recompile @squadsplit/shared on change
npm run dev:api       # start Express API dev server (http://localhost:4000)
npm run dev:web       # start Nuxt web dev server (http://localhost:3000)
npm run dev:mobile    # start Expo dev server
npm run build:shared  # build @squadsplit/shared package
npm run lint          # lint mobile & shared code
npm run typecheck     # build shared & typecheck shared, api, web, and mobile
npm test              # run shared and API Vitest test suites
npm run build         # build shared, api, and web for production
npm run db:push       # push Drizzle schema to PostgreSQL
```

Run Expo CLI commands from inside `apps/mobile/` (use `bunx` instead of `npx` if `bun.lock` is present):

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing (Mobile)

- Use **Expo Router** for all mobile navigation. Routes live in `apps/mobile/src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `apps/mobile/src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Import shared schemas, utilities, and API helpers from `@squadsplit/shared` (or `@squadsplit/shared/api`).
- Docs: https://docs.expo.dev/router/introduction.md

## Building Mobile with EAS

Use EAS to build, sign, and submit the mobile app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI from `apps/mobile/` as `npx eas-cli@latest <command>`.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `apps/mobile/ios/` and `apps/mobile/android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `apps/mobile/app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
- Keep `packages/shared/` free of framework-specific imports (no Vue, Nuxt, React, React Native, or Node-only APIs).

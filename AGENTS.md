This is a multi-app TypeScript repository for **SquadSplit** containing:

- `backend/` — Standalone Express 5 + Drizzle ORM + PostgreSQL REST API (`npm run backend`)
- `web/` — Nuxt 4 + Vue 3 web application (`npm run web`)
- `mobile/` — Expo SDK 58 + React Native mobile application for iOS and Android (`npm run mobile`)
- `shared/` — Framework-independent TypeScript API client (`@shared/*`)

Prioritize mobile-first patterns, performance, and cross-platform compatibility in `mobile/`, and keep API contracts aligned across `backend/`, `shared/`, `web/`, and `mobile/`.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code in `mobile/` that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `mobile/package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch `https://docs.expo.dev/llms.txt` — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Run root orchestration commands from the repository root:

```bash
npm run setup      # install dependencies across backend, web, and mobile via npm ci
npm run backend    # start Express API dev server (http://localhost:4000)
npm run web        # start Nuxt web dev server (http://localhost:3000)
npm run mobile     # start Expo dev server
npm run lint       # lint mobile & shared code
npm run typecheck  # typecheck backend, mobile, and web
npm test           # run backend Vitest test suite
npm run build      # build backend and web for production
```

Run Expo CLI commands from inside `mobile/` (use `bunx` instead of `npx` if `bun.lock` is present):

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

- Use **Expo Router** for all mobile navigation. Routes live in `mobile/src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `mobile/src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Import shared API helpers via `@shared/*` (mapped to `shared/*`).
- Docs: https://docs.expo.dev/router/introduction.md

## Building Mobile with EAS

Use EAS to build, sign, and submit the mobile app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI from `mobile/` as `npx eas-cli@latest <command>`.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `mobile/ios/` and `mobile/android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `mobile/app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
- Keep `shared/` free of framework-specific imports (no Vue, Nuxt, React, React Native, or Node-only APIs).

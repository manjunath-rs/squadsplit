# SquadSplit Mobile (`@squadsplit/mobile`)

iOS and Android mobile application for **SquadSplit**, built with **Expo SDK 58**, **Expo Router**, and **React Native**.

## Folder Structure

```text
apps/mobile/
├── assets/
│   ├── expo.icon/       # iOS icon asset bundle
│   └── images/          # App icon, adaptive icons, and splash assets
├── src/
│   └── app/             # Expo Router routes ONLY (every file is a route)
│       ├── _layout.tsx  # Root Stack navigator
│       └── index.tsx    # Initial outing invite preview screen
├── app.json             # Expo app configuration & config plugins (CNG)
├── eslint.config.js     # ESLint flat config (eslint-config-expo)
├── metro.config.js      # Expo SDK 58 automatic monorepo Metro config
├── tsconfig.json        # Strict TS config with @/* paths
├── .env.example         # Public API base URL template
└── package.json
```

Keep non-route code (`components/`, `screens/`, `hooks/`, `utils/`, `constants/`) as sibling folders under `apps/mobile/src/`, outside `apps/mobile/src/app/`.

## Quick Start

From the repository root:

```bash
npm install
npm run build:shared
npm run dev:mobile
```

Or inside `apps/mobile/`:

```bash
cp .env.example .env
npx expo start
```

## API Base URL by Target

| Target | Default `EXPO_PUBLIC_API_BASE` | Notes |
| --- | --- | --- |
| iOS Simulator | `http://localhost:4000/api` | Works out of the box |
| Android Emulator | `http://10.0.2.2:4000/api` | Automatically selected on Android when env var is unset |
| Physical Device (LAN) | `http://<YOUR_LAN_IP>:4000/api` | Also set `HOST=0.0.0.0` in `apps/api/.env` and restart both services |

## Scripts & Expo Commands

Run inside `apps/mobile/`:

| Command | Description |
| --- | --- |
| `npx expo start` | Start Metro dev server |
| `npx expo start --ios` | Open in iOS Simulator |
| `npx expo start --android` | Open in Android Emulator |
| `npx expo install <pkg>` | Install SDK-compatible packages (always prefer over `npm install`) |
| `npx expo lint` | Run ESLint on `apps/mobile/src/` |
| `npx tsc --noEmit` | Run strict TypeScript type-checking |
| `npx expo-doctor` | Diagnose SDK, dependency, and config issues |

## Shared Package (`@squadsplit/shared`)

`@squadsplit/shared` is linked via root npm workspaces, and Expo SDK 58 configures Metro automatically for monorepos via `expo/metro-config`.

```ts
import { previewInvite, type Outing } from '@squadsplit/shared/api';
```

For authenticated endpoints, pass the stored opaque session token via `{ token }` so `@squadsplit/shared/api` sends `Authorization: Bearer <token>`.

## Native Folders & EAS Builds

- `apps/mobile/ios/` and `apps/mobile/android/` are gitignored and generated via Continuous Native Generation (CNG). Do not edit them by hand — configure native behavior in `apps/mobile/app.json` and config plugins.
- After adding a native library not bundled in Expo Go, use a development build (`npx expo run:ios|android` locally, or `npx eas-cli@latest build --profile development`).
- Run EAS builds from the repository root context so `packages/shared` is available during builds.

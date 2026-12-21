# Yölçi — the taxi app

Expo (SDK 58) + React Native + TypeScript + Expo Router. One app with passenger and driver modes;
the backend is the Yölçi API (`../backend`). Architecture and status: `../docs/yolci.md`.

```
npm install
npx expo start            # w = open in the browser; or scan the QR code with Expo Go
npm run typecheck
npm test
```

Settings (environment variables):

* `EXPO_PUBLIC_API_URL` — the Yölçi API. Default `http://localhost:8000`. Android emulator:
  `http://10.0.2.2:8000`; a phone: your computer's network address or the deployed API.
* `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` — Google Maps Static API key for the map on journey details.
  Put it in `mobile/.env` (git-ignored), never in code.
* `EXPO_PUBLIC_UZ_ALPHABET=1995` — show Uzbek in the current letters instead of the 2027 alphabet.

Structure: `src/app/` screens (Expo Router), `src/components/ui.tsx` the interface kit,
`src/lib/` API client, texts (Uzbek default, Russian, English), sign-in state, Uzbek alphabet,
`src/theme.ts` colours and sizes.

Android and iOS builds use EAS (`npx eas-cli@latest build`), which needs an Expo account; the store
identifiers are `uz.uzleeder.yolci` (change them in `app.json` before the first store build).

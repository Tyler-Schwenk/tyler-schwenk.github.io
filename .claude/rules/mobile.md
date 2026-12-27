---
paths:
  - "mobile/**"
---

# Mobile app (Expo)

- How it fits together: `mobile/docs/APP.md`. Expo and expo-router change every release: check the docs for the SDK version in `package.json`.
- `app/` is routes only. Screens and their logic go in `src/features/`.
- Before writing something the site already does, look for a React-free file in `website/` to import (`@/`). If the logic's stuck in a component there, split it out, with the site working the same.
- Native settings go in `app.config.ts`. `android/` and `ios/` are generated, never edited.
- Add native packages with `npx expo install`.
- Checks, from `mobile/`: `npm run check`.

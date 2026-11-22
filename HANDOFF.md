# HANDOFF

Current state of the project, for whoever (human or AI) picks it up next. Update at the end of every session.

## Status (2026-11-22)

Scaffold only. No gameplay.

Done:
- Vite + TypeScript + three.js project. `src/main.ts` renders an empty sky-blue scene that resizes with the window.
- Capacitor 8 installed with `@capacitor/android` and `@capacitor/ios`. `capacitor.config.ts` sets app id, name, and `webDir: dist`.
- CLAUDE.md with project context and working rules.
- `npm run build` passes.

Not done (on purpose):
- Native platform folders. Run `npx cap add android` on the PC when ready (needs Android Studio installed to open it). Run `npx cap add ios` when the cloud Mac build is set up.
- Location service, ship, water, islands, camera, HUD. Waiting on the gameplay pitch.
- Playwright playtest harness.
- Supabase / multiplayer.

## Open questions

- **Gameplay pitch.** Zach will provide it. Everything below depends on it.
- **App id.** `com.aerothopter.pirategame` is a placeholder. It can't change after the first store upload, so confirm it before then.
- **iOS build service.** Codemagic is the likely choice; not set up.

## Suggested next steps (after the pitch)

1. Location service with real, browser, and mock sources (see CLAUDE.md rule 1).
2. Playwright screenshot test with mocked geolocation.
3. Toon water + ship + one island, moving with the mock location.
4. `npx cap add android` and a first emulator run.

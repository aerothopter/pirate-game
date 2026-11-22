# CLAUDE.md

Guidance for Claude (and any AI assistant) working in this repo. Read HANDOFF.md first for current state.

## The game

A 3D geolocation mobile game in the spirit of Pokemon Go, with a pirate theme. The player's real-world position drives a ship on a toon ocean.

- **Platforms:** Android (Play Store) and iOS (App Store).
- **Art:** cartoony, Wind Waker-like toon shading. On screen at once: the ship, an island or two, and water. Nothing else. Keep scenes small.
- **Scope now:** offline single player. Later: async online multiplayer (likely Supabase). No backend code until then.
- **Business:** no ads, no in-app purchases. Do not add SDKs for either.
- **Gameplay pitch:** _TBD, Zach will provide it. Do not invent gameplay systems before it lands._

## Stack

- three.js for rendering, TypeScript, Vite for dev server and bundling.
- Capacitor 8 wraps the built web app (`dist/`) as native Android and iOS apps. Config is in `capacitor.config.ts`.
- No UI framework. Add one only if the HUD actually needs it.

## Commands

- `npm run dev`: dev server on the LAN (`--host`), so a phone on the same Wi-Fi can open it.
- `npm run build`: type check (`tsc`) then bundle to `dist/`.
- `npm run sync`: build and copy `dist/` into the native projects (`npx cap sync`).
- `npx cap open android`: open the Android project in Android Studio.

## Rules

1. **All location data goes through one location service.** Game code never calls `navigator.geolocation` or a Capacitor Geolocation plugin directly. The service has swappable sources: real GPS on device, browser geolocation in dev, and a mock/scripted source for tests and desk playtesting. This is what makes headless testing and emulator testing possible.
2. **Playtest with Playwright screenshots.** Verify visual changes by running the dev server, driving it with Playwright (Chromium is preinstalled in Claude cloud sessions) with mocked geolocation, and looking at screenshots. Use the mock location source, not real GPS.
3. **Keep it mobile-first.** Cap pixel ratio at 2, keep draw calls and polycount low, test at phone viewport sizes. Battery and heat matter for a game that runs while walking.
4. **Small, reviewable changes.** Zach reviews the code; keep PRs focused on one thing.
5. **Update HANDOFF.md** at the end of each working session: what changed, what's next, open questions.

## How Zach works

- Builds on a Windows PC. Android builds run locally via Android Studio.
- iOS builds need macOS: use a cloud Mac service (e.g. Codemagic). No local Xcode.
- Playtests in desktop Chrome with DevTools location override (Sensors panel), and on a real phone.
- Knows Unity; newer to web tech. Explain web-specific concepts briefly when they come up.
- Claude writes most of the code.

## Layout

```
index.html            entry page (fullscreen canvas)
src/main.ts           renderer setup, empty scene
public/               static assets copied as-is
capacitor.config.ts   native app id, name, web dir
android/, ios/        native projects, created by `npx cap add` (not yet added)
```

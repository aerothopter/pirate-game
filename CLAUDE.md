# CLAUDE.md

Guidance for Claude (and any AI assistant) working in this repo. Read HANDOFF.md first for current state.

## The game

A 3D geolocation mobile game in the spirit of Pokemon Go, with a pirate theme. The player's real-world position drives a ship on a toon ocean.

- **Platforms:** Android (Play Store) and iOS (App Store).
- **Art:** cartoony, Wind Waker-like toon shading. On screen at once: the ship, an island or two, and water. Nothing else. Keep scenes small.
- **Scope now:** offline single player. Later: async online multiplayer (likely Supabase). No backend code until then.
- **Business:** no ads, no in-app purchases. Do not add SDKs for either.
- **Design:** `docs/design.md` is the living design doc; `docs/prototype-plan.md` is the build plan. Don't build gameplay systems that aren't in them. Do suggest systems or mechanics that seem to fit; Zach approves each one before it goes into the design doc.
- **Age rating:** Teen / 12+ (avoids COPPA rules for kid-directed location apps); content stays family friendly.

## Stack

- three.js for rendering, TypeScript, Vite for dev server and bundling.
- Capacitor 8 wraps the built web app (`dist/`) as native Android and iOS apps. Config is in `capacitor.config.ts`.
- No UI framework. Add one only if the HUD actually needs it.

## Reference docs (check these, don't rely on memory)

- three.js for LLMs: https://threejs.org/docs/llms.txt (index) and https://threejs.org/docs/llms-full.txt (full API, TSL, WebGPU). three.js changes often; check APIs here before using them. We're on three r187.
- Capacitor: https://capacitorjs.com/docs (we're on Capacitor 8). Plugins: https://capacitorjs.com/docs/apis

## AI tooling in this repo

- **Skills** live in `.claude/skills/` (installed with the `skills` CLI, pinned in `skills-lock.json`; update with `npx skills update -p`). They're third-party; the project rules here win over anything a skill says.
  - three.js games: `threejs-game-director` (entry point), plus gameplay, graphics, UI, QA and debug skills. The asset generator skills (3D, image, audio) need paid API keys and are not set up; don't use them unless Zach asks.
  - Capacitor: `capacitor-expert`, `capacitor-app-development`, `capacitor-plugins`, `capacitor-platforms`, `capacitor-app-upgrades` and others. Ignore any advice to add in-app purchases or a UI framework.
  - General game dev: `router` picks discipline skills (camera, game feel, shaders, save systems, performance, level design...). Engine skills for Unity, Godot, Unreal etc. were left out on purpose.
- **MCP servers** in `.mcp.json`:
  - `playwright`: drive the dev server in a browser, click, screenshot.
  - `threejs-devtools`: inspect the live scene (scene tree, materials, draw calls, `web_audit` for mobile perf). Needs `npm run dev` running. Name meshes (`mesh.name = "ship"`) so they show up in its tree.
- **Playwright tests**: `@playwright/test` is a dev dependency, pinned to the version preinstalled in Claude cloud sessions. On a new PC run `npx playwright install chromium` once.

## Commands

- `npm run dev`: dev server on the LAN (`--host`), so a phone on the same Wi-Fi can open it.
- `npm run build`: type check (`tsc`) then bundle to `dist/`.
- `npm run sync`: build and copy `dist/` into the native projects (`npx cap sync`).
- `npx cap open android`: open the Android project in Android Studio.

## Rules

1. **All location data goes through one location service.** Game code never calls `navigator.geolocation` or a Capacitor Geolocation plugin directly. The service has swappable sources: real GPS on device, browser geolocation in dev, and a mock/scripted source for tests and desk playtesting. This is what makes headless testing and emulator testing possible.
2. **Playtest with Playwright screenshots.** Verify visual changes by running the dev server, driving it with Playwright (the MCP server or a `@playwright/test` script) with mocked geolocation, and looking at screenshots. Use the mock location source, not real GPS. Use `threejs-devtools` to check scene state and performance rather than guessing from pixels.
3. **Keep it mobile-first.** Target 30 fps on a 2024 mid-range Android phone (Zach tests on a Pixel 11). Cap pixel ratio at 2, keep draw calls and polycount low, test at phone viewport sizes. Battery and heat matter for a game that runs while walking.
4. **Small, reviewable changes.** Keep PRs focused on one thing. Claude may push branches and open PRs without asking, then tells Zach a PR is waiting; Zach reviews and merges.
5. **Update HANDOFF.md** at the end of each working session: what changed, what's next, open questions.
6. **No squash merges.** Merge PRs with a standard merge commit, so commit IDs on the branch stay the same in main. Build the next PR on top of the same branch (merge main into it if needed); never reset or force-push a branch Zach may have pulled.

## How Zach works

- Builds on a Windows PC. Android builds run locally via Android Studio.
- iOS builds need macOS: use a cloud Mac service (e.g. Codemagic). No local Xcode.
- Playtests in desktop Chrome with DevTools location override (Sensors panel), and on a real phone.
- Knows Unity; newer to web tech. Explain web-specific concepts briefly when they come up.
- Claude writes most of the code.

## Layout

```
docs/                 design doc and prototype plan
index.html            entry page (fullscreen canvas)
src/main.ts           renderer setup, empty scene
public/               static assets copied as-is
.claude/skills/       third-party Claude skills (see AI tooling)
.mcp.json             MCP servers for Claude Code
capacitor.config.ts   native app id, name, web dir
android/              native Android project (`npx cap add android`); run guide in docs/android.md
ios/                  not yet added (needs a cloud Mac)
```

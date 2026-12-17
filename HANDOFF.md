# HANDOFF

Current state of the project, for whoever (human or AI) picks it up next. Update at the end of every session.

## Map download fallback (2026-12-17)

Zach got "Couldn't chart these waters: no connection" on WiFi. Any fetch TypeError was labelled "no connection", but overpass-api.de has been rejecting or dropping requests in 2026 (406 bans, 504 overload), and those answers carry no CORS headers, so the WebView reports them as network errors. `src/map/map.ts` now tries `overpass.private.coffee` when overpass-api.de fails, and only says "no connection" when `navigator.onLine` is false. Open: if both servers stay unreliable, host our own Overpass or a small proxy that sets a User-Agent.

## Live updates (2026-12-05)

Branch `claude/project-thread-f2p22i`, on `claude/dig-rewards`. The phone app updates its web code without a reinstall: `src/live-update.ts` (Capgo updater plugin `@capgo/capacitor-updater` in manual mode, no Capgo account or stats) checks `latest.json` on GitHub Pages at launch and on resume, downloads the zip and reloads. `.github/workflows/live-update.yml` publishes on every push to `main`. Only installs bundles whose `native` matches the app's `versionName`; bump `versionCode` and `versionName` in `android/app/build.gradle` (now 2) whenever native code or plugins change. Details in docs/android.md. Open: Pages must be enabled (Settings > Pages > Source: GitHub Actions); on a private repo that needs GitHub Pro, otherwise publish bundles from a public repo instead. iOS not covered yet.

## Playtest 2 updates (2026-11-29)

Branch `claude/project-thread-eo9ful`, built on `claude/dig-rewards`. From the playtest feedback doc (Claude Doc "Playtest feedback and notes"):
- 3D compass at the bottom centre of the sea view (own mini scene and camera pass in `sea.ts`, replaces the ring on the water), north-up rose on the map view; tapping the 3D compass (`#compass-toggle`) toggles the camera following the phone's compass (`src/heading.ts`, `deviceorientationabsolute`, Android/Chromium only; iOS needs a permission prompt, not done).
- Ship drawn at 1:10 (camera, compass ring and wave pattern scaled with it) so walking looks like sailing; debug overlay "Scale" button cycles 1:1 / 1:3 / 1:10, remembered per device.
- Islands fade in at 300 m out of horizon haze (scene fog matches the water's); camera sits lower so the horizon is below the HUD.
- Dig radius 25 m, glow at exactly the dig radius (measured from the player, not the docked ship).
- Chest fanfare: lid opens, coin burst, gold count-up, three buzzes.
- Giving up under 20% progress or 5 minutes pays nothing.
- Walks ~25% shorter (1.0 m/s effective pace), landmarks by leg length (always over 200 paces, 50% from 100 to 200, none under 100; no cap, no turn rule), 8 new landmark models (20 total).
- Debug overlay has a minimize/show toggle (top of the panel), remembered per device.
- Islands redone (design 4.2): POI islands static, fill islands placed per journey along the route (`islandSpots` in directions.ts), richer models (palms, rocks, huts) in islands.ts.
- Set home / Go home (design 4.6) and background GPS (design 4.5), both approved by Zach 2026-11-29.
- Not done (not in design, need Zach's approval): background GPS, audio/TTS cues, steering the walk toward home, procedural islands as landmarks, pedometer steps, hints for gold.

## Status (2026-11-23)

Pitch landed. Design doc and prototype plan written: `docs/design.md`, `docs/prototype-plan.md`. Prototype steps 1 to 6 and 8 merged (Zach chose islands before Android). Up for review, stacked in order: step 7 (Android shell, PR #9), step 9 (journey flow), step 10 (dig, rewards, give up). Routing tuning comes after Zach's first real walk.

Done:
- Vite + TypeScript + three.js project. `src/main.ts` renders an empty sky-blue scene that resizes with the window.
- Capacitor 8 installed with `@capacitor/android` and `@capacitor/ios`. `capacitor.config.ts` sets app id, name, and `webDir: dist`.
- CLAUDE.md with project context and working rules.
- `npm run build` passes. Local toolchain: Node 26 LTS, npm 11, lockfile v3 (upgraded 2026-11-22). MCP servers and Playwright/WebGL smoke test verified on Windows.
- AI tooling: 53 third-party skills in `.claude/skills/`, Playwright + threejs-devtools MCP servers in `.mcp.json`, `@playwright/test` dev dependency. See CLAUDE.md "AI tooling". Research notes: project file `research/ai-tooling-and-libraries.md`.

- Location service (`src/location/`): `LocationService` with device (Capacitor Geolocation), browser and mock sources; `geo.ts` lat/lon to local meters helpers. Dev builds use the mock by default (WASD/arrows, speed slider bottom left, starts at 32.7678, -117.093); add `?gps` to the URL to use browser geolocation (Chrome DevTools Sensors). Playwright can drive the mock via `window.__mock.walk([...])` / `setPosition()`.
- Unit tests: `npm test` (Node's built-in `node:test`, files in `tests/unit/`).
- Debug overlay (`src/debug/overlay.ts`), lower right: FPS, coordinates, accuracy, speed, teleport buttons (mock only), and an error count that opens the error log (Copy / Clear). Ships in every build for now, including the phone build; gate it before a store release.
- Error log (`src/debug/error-log.ts`): global `error` and `unhandledrejection` handlers keep the last 50 errors in localStorage, so they survive a crash and restart.
- Map bake: `node scripts/bake-map.ts` queries Overpass once and writes `public/map/home.json` (committed, ~0.5 MB): walkable graph (largest connected piece only; roads walkable unless foot=no, separately mapped sidewalks and crossings skipped) and islands, coordinates in meters around 32.7678, -117.093. Only the mock source (dev desk play, Playwright) and `preview.html` use it now. Real GPS (phone, `?gps`) downloads the map on startup (`loadLiveMap` in `src/map/map.ts`): waits for a fix under 100 m accuracy, runs the same query and processing (`src/map/build.ts`, shared with the bake script), caches the result in localStorage (`map-v1`, reused within 1 km of its centre), shows a parchment box while loading and a reason plus Retry on failure. One map per app start. Downloads took 60 to 120 s with overpass-api.de busy (central Portland: 6 MB raw, 34k nodes, 0.7 s to process on a desktop, 0.9 MB cached). overpass-api.de sometimes resets connections from Claude's cloud sessions; retry, the other mirrors were broken on 2026-12-05.
- Routing (`src/routing/`): `graph.ts` (graph from the baked map, A* with a binary heap), `journey.ts` (`planJourney`: seeded wandering route for short/medium/long = 10/20/30 min, constants at the top). Routes never double back (no U-turns, re-walks under 100 m only after looping, `MAX_REUSE`), waypoints are intersections only, and the route stays 50 m clear of the treasure until the final approach (`TREASURE_CLEARANCE`). From home: 0 failures in 200 seeds per tier; long routes take up to ~1 s on a desktop (median 0.2 s), so the phone may need a spinner.
- Pirate directions (`src/routing/directions.ts`): route → compass legs (20 m tolerance, waypoints snapped to an intersection within 50 m, legs under 20 m merged, same-direction legs joined, seeded sea landmarks (by leg length, see design.md), 8 compass points (16 optional), 0.75 m paces rounded to 10) and leg text ("Walk 300 paces northeast." ... "and X marks the spot."). Constants at the top.
- Route preview (dev only): `npm run dev`, open `/preview.html`. Streets, islands (green = real place, tan = fill), Short/Medium/Long buttons draw a route from home with numbered legs, the directions list, and live tolerance and snap sliders and an 8/16 compass switch.
- Sea view (`src/sea.ts`): toon water shader (world-space wave lines, fades to the sky), Kenney Pirate Kit ship (CC0, `public/models/`, toon-shaded) gliding toward the player's latest fix (1.5 s time constant, snaps on jumps over 50 m) and turning at most ~45°/s toward it (holds heading within 2 m), gentle bob, placeholder compass (white ring on the water around the ship with a triangle pointing north), orbit camera (drag/touch to orbit, pinch/scroll to zoom 20 to 90 m, no pan, never below the horizon), render loop capped at 30 fps. 7 draw calls, ~1.8k triangles. Overlay shows draw calls and triangles. Dev builds expose `window.__sea` for tests and broadcast the ship's position, which `preview.html` draws as a live orange dot when both are open in the same browser.
- Islands (`src/islands.ts`, `src/landmarks.ts`): procedural low-poly island per baked island seed (sand rim, grass top, 1 to 2 trees, a hill for peaks; radius 18 to 30 m), built when within ~160 m, faded out from 120 to 150 m, freed beyond 200 m. One draw call each (merged geometry, vertex colours, toon ramp). The ship docks 5 m off the edge when the player is inside an island. Placeholder models for all 12 sea landmarks; `landmarkSpots()` in directions.ts puts each on its waypoint; the ship docks around it like an island (`landmarkRadius()` in landmarks.ts). Treasure glow: a golden column of light at the treasure spot, fading in from 50 m (`GLOW_RANGE` in sea.ts), gentle pulse; no haptic yet (PR 9). Until the journey flow lands, `preview.html` sends its current journey's landmarks and treasure spot to the game tab (dev only).
- Android (`android/`, `docs/android.md`): Capacitor Android project with fine/coarse location permissions and portrait lock. `npm run sync` then `npx cap open android`. Not built in the cloud (no Android SDK there); first build happens on Zach's PC.
- Journey flow (`src/journey-flow.ts`): HUD bar at the top (Short / Medium / Long; during a journey Map/Ship and Give up), parchment map view (route, compass legs, current leg in red, ship dot, X, directions list with the current line highlighted), toasts (uncharted, no course, waiting for GPS). Treasure glow plus one haptic buzz within 50 m. Weak-signal flag above 30 m accuracy; above 50 m the ship holds, the flag says paused and journeys can't start. The active journey and the last treasure spot are saved with `@capacitor/preferences` (localStorage on the web), so a restart resumes. `currentLeg()` and `journeyLegs()` in directions.ts. The preview no longer sends landmarks to the game tab (the game has real journeys now); the live ship dot stays.
- Dig, rewards, give up (`src/rewards.ts`, HUD in `src/journey-flow.ts`): second HUD row with gold and reputation plus a Dig button (always shown). Dig within 10 m of the X (`DIG_RADIUS`): haptic and a chest popup ("You dug up 1,090 gold from Red Nell's Loot! +1 reputation."); otherwise "Nothing here but sand, matey."; no digging with a lost signal. Give up needs a second tap within 3 s, then pays progress/2 to progress of a chest, no reputation, progress floored at 20%. Gold and reputation saved with Preferences. Amounts per design.md 5.2 (1,000 / 2,000 / 4,000 ×0.8 to ×1.2, rounded to 10).
- Playwright tests: `npm run e2e` (config in `playwright.config.ts`, specs in `tests/e2e/`, Pixel 7 viewport, starts the dev server itself).

Not done (on purpose):
- iOS project. Run `npx cap add ios` when the cloud Mac build is set up.
- Supabase / multiplayer.

## Open questions

- **Design defaults.** `docs/design.md` marks the choices Claude made with [default] (treasure amounts, reputation, give-up floor, crash logging, compass points, pace length). Zach to confirm or overrule; see its Open questions.
- **App id.** `com.aerothopter.pirategame` is a placeholder. It can't change after the first store upload, so confirm it before then.
- **Background GPS.** In for testing (2026-11-29): `DeviceSource` uses `@capacitor-community/background-geolocation` (foreground service + notification on Android, `android.useLegacyBridge` in capacitor.config.ts). Before a store release: Play Console background-location declaration, ask for POST_NOTIFICATIONS on Android 13+ so the notification shows, and iOS Info.plist keys (NSLocationAlwaysAndWhenInUseUsageDescription, UIBackgroundModes location) when ios/ is added. `@capacitor/geolocation` is still installed but unused by game code.
- **MCP servers on Windows.** `.mcp.json` uses plain `npx`. If Claude Code on the PC fails to start them, wrap as `"command": "cmd", "args": ["/c", "npx", ...]`.
- **iOS build service.** Codemagic is the likely choice; not set up.

## Next steps

Follow `docs/prototype-plan.md`: review and merge the stacked PRs in order (Android shell, journey flow, dig and rewards). Zach installs Android Studio and runs it on the emulator per `docs/android.md`. Then step 11: the first real walk.

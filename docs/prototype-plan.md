# Prototype Plan

How we build the prototype described in [design.md](design.md). One small PR per step; Zach reviews and merges each.

**The question it answers:** does the game give a reason, and a sense of fun and adventure, to take a 10 to 30 minute walk?

**Done when:** Zach picks short, medium or long, gets pirate directions, walks them around his neighbourhood, reaches the spot, digs up generated treasure, and his gold goes up.

**Order:** the riskiest part (offline directions) comes first, so Zach can walk real generated directions before any art exists.

## PR sequence

| # | PR | What it adds | How it's checked |
|---|---|---|---|
| 1 | Location service | `LocationService` with three sources: Capacitor Geolocation (device), browser geolocation (dev), mock (WASD/arrows, walking-speed slider, scripted paths for tests). Default mock position 32.7678, -117.093. Lat/lon to local meters helpers. Unit test runner. | Unit tests for distance and projection. |
| 2 | Debug overlay and error log | Dev-only overlay: FPS, coordinates, accuracy, speed, teleport buttons. Global error and unhandled-rejection handler writing to an on-device log, with a copy button. | Playwright: overlay shows mock coordinates; a thrown error appears in the log. |
| 3 | Map bake | `scripts/bake-map.ts`: one Overpass query for walkable ways and POIs within 3 km, keeps the largest connected walkable component, places islands, writes `public/map/home.json`. The baked file is committed. App loads it on start. | Unit test: every island's treasure spot is on the graph. File size noted in the PR (expect 1 to 3 MB). |
| 4 | Routing | Graph, A*, wandering route generator, treasure spot picking, journey tiers. | Unit tests on a small hand-made graph and on the baked map: routes land in the length band, are deterministic for a seed. |
| 5 | Pirate directions and route preview | Route to compass legs with the deviation tolerance, leg text. Dev-only route preview page (SVG): streets, route, legs, tolerance slider, "new journey" button. | Unit tests: a straight street gives one leg; a curve beyond tolerance splits. Zach looks at the preview for his own streets, and can walk a printed route. |
| 6 | Sea view | Toon water, CC0 ship at the player's position, heading from movement, touch orbit and limited zoom, render loop capped at 30 fps. Playwright screenshot harness with the mock source. | Screenshots at phone size; `threejs-devtools` draw-call check. |
| 7 | Android shell | `npx cap add android`, location permissions, run on the Pixel. Short guide for `chrome://inspect` and Logcat. Zach needs Android Studio installed first. | Zach runs it on his phone; ship moves with real GPS. |
| 8 | Islands | Procedural island meshes from each island's seed; visible within 150 m with a fade; ship drawn docked at the edge when inside an island. Placeholder models for the sea landmarks, placed on the waypoint, the ship steering around them like an island The treasure glow (golden column within 50 m) also lands here; PR 9 adds the haptic. Until PR 9, the route preview sends its journey's landmarks and treasure to the game tab. | Screenshots with the mock walking past an island. |
| 9 | Journey flow | Short / medium / long buttons, map view with the directions and the current leg highlighted, sea/map toggle. Treasure glow within 50 m (island or underwater) plus haptic. Weak-signal flag and pause. Active journey survives a restart. | Playwright: start a journey, script the mock along the route, glow appears. |
| 10 | Dig, rewards and give up | Dig within 10 m, chest popup with gold, reputation and pirate name. Give up with the progress-based consolation chest. Gold and reputation saved with `@capacitor/preferences`. | Unit tests for reward and progress math; Playwright full loop. |
| 11 | First real walk | Zach walks short, medium and long. We tune tolerance, dig radius, glow and island ranges from what happened. | Zach's notes; HANDOFF updated. |

After PR 5, Zach can already judge the directions on real streets (dev server on his phone over Wi-Fi, or a printout). After PR 10 the prototype is done.

New dependencies, in total: `@capacitor/geolocation`, `@capacitor/haptics`, `@capacitor/preferences` (all official Capacitor plugins). Unit tests use Node's built-in `node:test` (no new dependency); Vitest only if that fights the Vite setup.

## Routing and directions

The part Zach flagged as the biggest technical risk. Short answer: yes, we can do it ourselves, offline. Google and OSM routers are sophisticated because they cover continents, traffic and turn costs. Our walks are under 2.7 km inside a 3 km disc, so the whole street network fits in memory and a textbook shortest-path search (A*) answers in milliseconds. The only network call is a one-time download when Claude bakes the map, never in the app.

### Bake (dev time, `scripts/bake-map.ts`)

1. One Overpass API query, radius 3 km around 32.7678, -117.093:
   - Walkable ways: `highway` in footway, path, pedestrian, steps, living_street, residential, unclassified, service, tertiary, secondary, primary, track, cycleway. Excluded: motorway, trunk, `service=driveway|parking_aisle`, `foot=no`, `access=private|no`.
   - POIs (named): parks, playgrounds, gardens, nature reserves, viewpoints, artwork, attractions, historic sites, libraries, fountains, peaks, water. The list is one array in the script.
2. Project lat/lon to local meters (east, north) around the origin.
3. Keep only the largest connected component, so every route can succeed.
4. Place islands on a 250 m grid: per cell the best POI (centroid, snapped to the nearest graph node within 60 m), else a seeded random graph node as a fill island. Enforce 150 m minimum spacing.
5. Write `public/map/home.json`: origin, node coordinates (whole meters), edges as node-index pairs, islands `{id, x, y, kind, name?, seed, spotNode}`, and the OSM attribution string.

### Route (on device)

Inputs: player position, tier (10 / 20 / 30 min). Target route length L = minutes × 60 × 1.0 m/s effective playing pace (about 600 / 1,200 / 1,800 m), accepted within ±15%. Everything runs on a seeded RNG stored with the journey, so a route is reproducible in tests and after a restart.

1. Snap the player to the nearest graph node S (within 50 m, else "Uncharted waters").
2. Candidate treasure spots T: island spot nodes and plain nodes (underwater) whose straight-line distance from S is between 0.35 L and 0.7 L, leaving room to wander. Pick island or underwater 50/50 when an island qualifies; never the last spot used.
3. Pick waypoints: 1 for short, 2 for medium, 3 for long, each a random node within 0.4 L of the S-T midpoint.
4. Route = A*(S, W1) + A*(W1, W2) + ... + A*(Wk, T), A* with straight-line heuristic and a binary heap.
5. Accept if the length is in band, it never doubles back (no U-turn at any node, and any stretch of already-walked edges is under 100 m; crossing itself at an intersection is fine; `MAX_REUSE`), and it never comes within 50 m of T before the final approach (once inside 50 m it stays inside to the end; `TREASURE_CLEARANCE`). Otherwise retry with new waypoints (up to 50), then a new T. Last resort: the plain shortest path to a T whose path length is in band.

### Compass legs

The route is a polyline of node points P0 ... Pn.

1. **Split by tolerance.** From Pi, extend to the furthest Pj such that every point between them is within **tolerance (20 m to start)** of the straight line Pi to Pj. That is one leg; continue from Pj. A straight street is one leg; a curve that bulges past 20 m becomes two or more.
2. **Clean up.** Merge legs shorter than 20 m into the next leg (kills jogs at offset intersections). Merge neighbouring legs that point the same compass direction.
3. **Describe.** Direction = bearing of the leg's start to end, snapped to 8 compass points. Distance = length along the route (what the player actually walks) ÷ 0.75 m per pace, rounded to 10 paces.
4. **Snap and landmarks.** Each waypoint (leg boundary) within 50 m of an intersection on the route moves to it. A waypoint gets a seeded sea landmark by the length of the leg reaching it (always over 200 paces, half the time from 100 to 200, never under 100; no cap, no turn needed), used in the text ("..., until you see a whirlpool." / "At the whirlpool, turn west for 200 paces.").
5. **Text.** A few rotating templates ("Walk 300 paces northeast." / "Then 120 paces south." / "Bear west for 200 paces."), last leg ends "...and X marks the spot."

Tolerance, snap distance, pace length, minimum leg, compass points, landmarks and template wording are constants in one file, and the route preview page has live tolerance and snap sliders and an 8/16 compass switch so Zach can tune it on his curvy streets.

### Progress and giving up

- The current leg is the one whose segment is nearest the player; it is highlighted in the map view.
- Give-up progress uses straight-line distance to the treasure now versus at the start (design.md 5.4), so a wrong turn still counts how close you got.

## Not in the prototype

Everything in design.md section 8 ("Later"), in particular: background GPS and push notifications, hot/cold hints, crane and chest animations, home island and interest, shop, avatar, gyro camera, telescope, day/night, weather, sound, multiplayer, iOS, CI.

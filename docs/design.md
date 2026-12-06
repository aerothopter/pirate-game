# Pirate Game: Design Doc

The living design doc. Source: Zach's pitch form (2026-11-23) plus his follow-up answers; where they differ, the answers win. Update this file when a decision changes. Defaults Claude picked are marked **[default]** and are open for Zach to overrule.

The prototype build plan is in [prototype-plan.md](prototype-plan.md).

## 1. Pitch

**Working title:** "Pirate Game" (placeholder).

**Elevator pitch:** You are a pirate who sails the seas searching for treasure by travelling around the real world.

You open the app, pick a short, medium or long walk, and get a treasure map: pirate-style directions like "walk 300 paces north, then 200 paces west". On screen your real position is a little ship sailing a toon ocean, and real places near you show up as islands. Follow the directions, and when you get close the treasure glows. Tap dig and haul up a chest of gold. Later, gold buys cosmetics and upgrades, stashed gold earns interest on your home island, and other players' stashes and islands share the same sea.

**Audience:** family friendly and casual; the point is more walks and exploration. **Store rating: Teen / 12+** (keeps us out of COPPA's rules for location apps aimed at kids, while the content stays family friendly).

**Like:** Pokemon Go (location, procedural content), Wind Waker (look, adventure, boat upgrades, salvage), geocaching (finding real places, leaving treasure for others), King of Thieves (defending a stash, multiplayer), Sea of Thieves (procedural missions, treasure for cosmetics). Visual references also: Oceanhorn, Phantom Hourglass, Spirit Tracks, Cat Quest 3.

**Not:** a map app (it's a location-aware game); violent (cartoony and lighthearted only).

## 2. Pillars

Every feature must serve these.

1. **Every walk is worthwhile,** even if the player never reaches the treasure.
2. **Lean into the pirate fantasy** on the high seas.
3. **Engaging but simple during a hunt,** so the player looks up from the phone and enjoys the walk.
4. **PvP is optional:** as much or as little as the player wants.
5. **No dark patterns:** no IAPs, premium currencies, FOMO or pay-to-win.

## 3. Core loop (prototype)

1. Open the app. The ship floats at the player's real position.
2. Pick a journey: **short, medium or long** (10 / 20 / 30 minutes one way, so 20 / 40 / 60 minutes round trip; the walk home is self-guided and may be shorter).
3. The game picks a treasure spot and generates a wandering route to it, then turns the route into pirate directions (compass legs in paces).
4. The player pockets the phone and walks, checking the **map view** (directions) or the **sea view** (ship) now and then.
5. Within **300 m** the treasure's island comes into view on the horizon. Within **25 m** (the dig radius) the treasure glows: a column of golden light into the sky (and a haptic buzz).
6. Within **25 m** the dig succeeds: a chest pops up with gold, reputation, and the name of the pirate who buried it ("You dug up 8,000 gold from Redbeard's Stash!").
7. **Give up** at any time: the player digs where they stand and gets a smaller chest (see 5.4).

Endless; no win state. Long-term hooks are upgrades and cosmetics (Later).

## 4. Real world to game world

### 4.1 Position and scale

- The ship sits at the player's real position, 1:1. **1 world unit = 1 real meter [default]**, in a flat local frame (east/north meters) centred on the map's origin (where the game started). At 3 km the flat-earth error is negligible.
- **The ship is drawn at 1:10** (with the camera and wave pattern scaled to match) so walking pace reads as sailing (playtest 2026-11-28: the ship looked far too slow). Islands keep their size, so they loom large; landmarks shrink by √(ship scale). A debug-overlay button cycles 1:1 / 1:3 / 1:10 for playtests.
- The ship glides toward the player's latest GPS fix (smoothing out GPS jitter) and turns gradually, about 45° a second, to face where it's sailing. Within 2 m of the fix it holds its heading.
- **Islands appear within 300 m** of the player, fading in out of the haze on the horizon. All distances in this doc are tunable constants in one file.
- After moving, the ship teleports to wherever the player is now. No location history is stored.

### 4.2 Islands

- Islands are real places: POIs from OSM (parks, playgrounds, landmarks, etc.).
- Where POIs are dense, keep at most one island per ~250 m cell, preferring the "best" POI type [default]. Where POIs are sparse (most of Zach's neighbourhood has one), add **fill islands** at random walkable spots, seeded so the same street always gets the same island, aiming for one island every 2 to 5 minutes of walking.
- Island placement runs **ahead of time**, not on the device, so it can later be shared by all players. For the prototype it runs once on Zach's area and ships in the app (see 6).
- **POI islands are static:** always on the sea at their real places. **Fill islands come with a journey, like landmarks** (Zach, 2026-11-29): between journeys the sea shows only real places; a journey adds procedural islands along its route, one about every 250 m, 50 m to a seeded side and kept clear of every street on the route and of landmarks and other islands. A treasure buried at a fill island keeps that island. (The baked fill islands still serve as treasure spots.)
- Island looks are procedural from a seed: a wobbly sand beach, an off-centre grassy top, 2 to 4 leaning palms with drooping fronds and coconuts, rocks along the shore, sometimes a thatched hut (a hill for peaks). One draw call each. Cosmetic only; nothing to do on an island.
- When the player stands inside an island's footprint, the ship is drawn "docked" at the island's edge.

### 4.3 Treasure spots

Treasure is buried either:

- **at an island** (POI or fill island): the spot is the walkable point nearest the island, or
- **under the water** (like Wind Waker's sunken treasure): a random walkable spot with no island, shown as a glow rising from the sea.

Both kinds sit on the walkable street graph, so the player can always reach the dig radius. Split: **50% island, 50% underwater** when an island fits the walk length, else underwater **[default]**. Never the same spot twice in a row.

### 4.4 Directions (the hard part)

All offline, on the device. No Google Maps or OSM API calls at runtime. Full algorithm in [prototype-plan.md](prototype-plan.md#routing-and-directions).

- The route follows real walkable streets and paths, but **wanders like a treasure map**: it passes through random waypoints and may loop around and cross itself at intersections, instead of taking the shortest path. It never turns around to walk back the way it came: no U-turns, and it may only re-walk a short stretch of street (under **100 m**) after it has looped away first. It never comes within **50 m** of the treasure before the final approach, so a player can't stumble past the treasure partway through the walk.
- The route is turned into **compass legs**: "Walk 300 paces northeast." A leg stays one straight line as long as the street never strays more than a **tunable tolerance (start at 20 m)** from it; past that, the leg splits in two. Curvy streets therefore become two or three legs.
- We trust the player not to cut through private property or climb buildings; the directions are a guide, not a fence.
- Each leg starts at a **waypoint**. A waypoint within **50 m** (tunable) of a street intersection on the route snaps to it, since intersections are where people take their bearings.
- **Sea landmarks** mark some waypoints, chosen by the length of the leg that reaches them (Zach, 2026-11-29): legs over **200 paces** always get one, legs of **100 to 200 paces** get one half the time, shorter legs never; no cap per journey and no turn needed (never at the treasure, seeded, never repeated in one journey).  20 kinds: jagged rocks, a pod of dolphins, a whirlpool, the eagle's nest in the dead tree, a shipwreck, a sea arch, a giant clam, a sea serpent, an old lighthouse, the skull rock, a message in a bottle, a giant octopus, a waterspout, and so on (playtest: landmarks were the most fun part). The directions use them: "Walk 170 paces east, until you see the eagle's nest in the dead tree." or "At the jagged rocks, turn south for 490 paces." The sea view shows a placeholder model for each **right on its waypoint, on the street**; the ship steers around it like an island (drawn at its edge while the player walks through) (Zach, 2026-11-29).
- **8-point compass** (N, NE, E...) and **1 pace = 0.75 m**, rounded to 10 paces **[default]**. A 16-point compass is a switch in the route preview, to compare.
- Riddles ("follow the ghost ship until the sun rises") and hand-drawn map fragments are Later.

### 4.5 GPS quality and edge cases

- **Bad signal:** the ship follows as best it can. Above **30 m** reported accuracy a "weak signal" flag shows; above **50 m** the game pauses and digging is disabled **[default]**.
- **Indoors:** fine if the signal is good.
- **Outside the downloaded area** (prototype only): "Uncharted waters" message; journeys can't start until the game restarts there.
- **Driving speed, spoofing, safety warnings:** not handled now.
- **Background GPS (testing, Zach 2026-11-29):** on the phone, location keeps updating with the app in the background or the screen off (`@capacitor-community/background-geolocation`; on Android a foreground service with a persistent "Pirate Game is following your walk" notification). Rendering still stops while backgrounded, so the battery cost is GPS only. The "you're close" push notification is still Later.

### 4.6 The walk home (Zach, 2026-11-29)

- Between journeys a **Set home** button saves where the player stands (lat/lon, kept across restarts).
- It then reads **Go home**: tapping it charts the plain shortest walkable route back to the street nearest home, as pirate directions with landmarks, with a treasure buried at home. The chest's tier (short / medium / long reward) follows the route's length. Starting it uses up the saved home, so the next tap marks a new one.
- Within 50 m of home: "Ye're already home." Giving up works as for any journey.

## 5. Systems

### 5.1 Currencies

- **Gold:** from treasure (later also interest). Spent on cosmetics and upgrades (Later).
- **Reputation:** from treasure. Nothing spends it; later it feeds leaderboards.

### 5.2 Treasure amounts [default]

The pitch's upgrade pacing (1st upgrade = 1 short walk; 2nd = 2 short or 1 medium; 3rd = 2 medium or 1 long; 4th = 2 long) means each tier is worth double the one before. So:

| Journey | Route length | Base gold | Reputation |
|---|---|---|---|
| Short | ~600 m (10 min) | 1,000 | 1 |
| Medium | ~1,200 m (20 min) | 2,000 | 2 |
| Long | ~1,800 m (30 min) | 4,000 | 4 |

Each chest rolls ×0.8 to ×1.2 of base gold. Later upgrade costs would go 1,000, 2,000, 4,000, 8,000, 16,000... Route length assumes an effective 1.0 m/s while playing (1.3 m/s walking, slowed by stops to check the phone; playtest 2026-11-28 walks ran long), ±15%.

### 5.3 Digging

- Dig button always shows. Dig works within **25 m** of the treasure spot (tunable; loosened from 10 m after the first walks). The glow shows at exactly the same range, so glowing means you can dig.
- Too far, or no journey: "Nothing here but sand, matey." No hot/cold hints (Later upgrade).
- Success: fanfare (the lid flies open, coins burst out, the gold counts up, three heavy buzzes), chest popup with gold, reputation and a generated pirate name (built from historical-pirate-style parts: "Redbeard's Stash", "Calico Anne's Hoard").

### 5.4 Giving up (the only failure)

You may take a wrong turn and never find the way back, so giving up must still pay (pillar 1).

- **Progress** = 1 − (straight-line distance to treasure now ÷ straight-line distance at the start), clamped to 0..1. Example: started 1 km away, now 0.3 km away, progress 70%.
- The player digs where they stand and gets a smaller chest from the sea floor worth a random **progress/2 to progress** of the full chest (35% to 70% in the example).
- Giving up **under 20% of the way or under 5 minutes** after starting pays nothing (Zach, playtest 2026-11-28). Consolation chests give **no reputation**, so reputation means "found it".

### 5.5 Save data

Persists between sessions: gold, reputation. (Later: cosmetics, upgrades, unused consumables.) An active journey also persists so a restart doesn't lose it. No location history. Local only until multiplayer.

### 5.6 Crash diagnosis [default]

No third-party SDK in the prototype. Instead: a global error and unhandled-promise handler writes errors (with stack, time and game state) to a small on-device log, viewable and copyable from the debug overlay. With the phone on USB, Chrome's `chrome://inspect` shows the live console with source maps, and Android Studio's Logcat catches native crashes. Revisit Sentry (or similar) when there are testers besides Zach.

## 6. Data and tech notes

- **Map data (Zach, 2026-12-05):** OSM streets, paths and POIs for **3 km around where the game starts**, downloaded from the Overpass API on startup and processed on the phone; the last area is cached and reused when the game starts within 1 km of it. If the download fails the game says why and offers Retry. Dev desk play with the mock location and the tests use a map baked around 32.7678, -117.093 by a dev-time script. Roads count as walkable unless tagged foot=no; separately mapped sidewalks and crossings are left out so a street is one line. OSM data is ODbL, so the app shows "© OpenStreetMap contributors" in its credits.
- **Location:** one location service with swappable sources (CLAUDE.md rule 1): Capacitor Geolocation on device, browser geolocation in dev, and a mock source for desk play and tests (WASD/arrow keys with a walking-speed slider; scripted paths for Playwright).
- **Dev build extras:** debug overlay with FPS, coordinates, GPS accuracy, speed, teleport buttons, error log. A dev-only route preview that draws the street graph, the route and its compass legs, for tuning the tolerance.
- **Tests:** unit tests for logic (distances, routing, legs, rewards) and Playwright screenshot tests with mocked location. CI on GitHub Actions is Later.
- **Performance:** 30 fps on a 2024 mid-range Android phone (render loop capped at 30 fps to save battery). Pixel ratio capped at 2. Test device: Pixel 11, Android 17. Later battery target: 30 minutes of screen-off walking uses under 5%.
- **Look:** Wind Waker-like toon shading. Prototype art: CC0 packs (Kenney, Quaternius) for the ship; islands are procedural meshes. Portrait only. No sound.
- **Haptics:** on treasure glow and dig.

## 7. HUD (prototype)

- **Compass** on both views. Sea view: a big 3D brass compass at the bottom centre, a squat drum with an elongated diamond needle floating above it, lying flat on the ocean and pointing north. Tap it to switch the camera between following the phone's compass and staying put (dimmed while free). Map view: a small north-up rose by the Dig button.
- **Sea view:** gold and reputation, map button, dig button, give-up button (during a journey).
- **Map view:** the directions list and a ship button back to the sea view.
- **Between journeys:** short / medium / long buttons, and Set home / Go home.
- Camera: third person behind the ship, turned to face where the phone faces (phone compass; Android only for now). Touch drag orbits, and the compass takes over again 3 s after letting go; limited pinch zoom.

## 8. Later (not in the prototype)

Kept so the prototype doesn't paint us into a corner.

- **Journey:** riddle directions, hand-drawn map fragments, hot/cold hints, background GPS with a push notification near the treasure, journey stats (distance, time).
- **Dig and reward feel:** crane from the ship (Wind Waker style), chest-opening animation, sails furling when standing still.
- **Home island:** placed by the player, shared with everyone; stash gold for daily interest; earnings chart (day/week/month/year).
- **Spending:** cosmetics (sails, costumes, base), ship upgrades (dig radius, dowsing rod), base upgrades (interest, better missions), consumables.
- **Pirate avatar:** chibi on deck, full model on a profile screen.
- **World:** procedural biomes, mid-journey encounters (sea monsters, ships to plunder, floating cargo), day/night tied to local time, random weather, the "exploring" icon over islands.
- **Camera:** compass/gyro rotation when standing still; telescope upgrade with first-person AR-style view.
- **Menus:** pirate, ship, base, journey stats, settings.
- **Accessibility:** colorblind modes, UI scaling.
- **Multiplayer (Supabase likely):** shared islands and stashes, other players' treasure, raids, traps and barriers, gold and reputation leaderboards, guilds, messages, seeing nearby players' ships with an "ahoy".
- **Platform:** iOS builds (cloud Mac), store accounts, privacy policy (Claude drafts), crash reporting SDK, GitHub Actions CI, server-side island placement beyond Zach's area, anti-spoofing, driving-speed handling.
- Sound and music.

## 9. Open questions

- Is 10 m dig radius workable with real phone GPS? Decide after the first real walk.
- Is the 20% progress floor on giving up right, or should a walk that went the wrong way pay nothing?
- Do 8 compass points read well on curvy streets, or do we need 16?
- Final app id before any store upload (placeholder `com.aerothopter.pirategame`).

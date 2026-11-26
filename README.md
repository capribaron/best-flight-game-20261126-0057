# Aurora Skies — Island Hopper

An original bush-plane flight game for the make.fun **“Make the best flight game”** bounty
(`best-flight-game-20261126-0057`). Fly a teal-and-orange seaplane over a procedurally built
tropical archipelago: thread golden rings, hop between island airstrips at sunset, or run a
timed courier route through a storm. Pure static files — no network, no build step, no
libraries. All art is drawn in code and all sound is synthesised with the Web Audio API.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server).

| Input | Action |
| --- | --- |
| ↑ / ↓ | Pitch nose up / down |
| ← / → | Bank and turn |
| W / S or mouse wheel | Throttle up / down |
| Mouse move | Steer toward the pointer |
| 1 / 2 / 3 | Choose mission (Ring Run / Island Hop / Storm Courier) |
| Enter | Start flying · fly again after a crash |
| R | Restart the mission |
| P | Pause · M mute |

## The three missions

1. **Ring Run** (day) — fly all 10 golden rings over the archipelago. Each ring scores
   points and tops up fuel.
2. **Island Hop** (dusk) — land on runway 27 of three islands in order. Touch down gently
   (under 95 knots, low vertical speed) and you refuel for the next leg.
3. **Storm Courier** (storm) — 8 rings in 150 seconds while gusts shove the wings.

Fuel burns with throttle, rings refuel you, and landing refuels you fully. Fly into a
hillside, ditch in the sea, land too hard, or run out of fuel and the sortie is over.

## What you see

A chase view over recognisable terrain — sea, beaches, palm islands, snowy peaks, a sun
glitter path — with the aircraft in frame, a lit instrument cluster (attitude, altimeter,
airspeed, vertical speed, throttle), and altitude, speed and heading on the HUD with a
compass strip, fuel gauge, score, and next-objective distance.

## Files

- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` via `vendor/makefun-game.ts`.
- `game/index.html`, `game/style.css` — the page.
- `game/src/main.js` — bootstrap, game loop, crashes, landings, phases.
- `game/src/plane.js` — the flight model and the aircraft drawing.
- `game/src/terrain.js` — the archipelago, sky, sea, clouds, projection.
- `game/src/rings.js` — rings, missions, scoring.
- `game/src/hud.js` — HUD, instruments, title and end screens.
- `game/src/audio.js` — synthesised engine, wind, chimes and fanfare.
- `game/src/input.js` — keyboard, mouse and touch.
- `game/src/scenes.js` — the autopilot and the staged screenshot scenes.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.
- `screenshots/` — 4 real renders of the game's own code.

## Screenshot scenes

Open the game with `?shot=cover`, `?shot=rings`, `?shot=runway` or `?shot=storm` to
start mid-action with the autopilot flying a composed scene. Add `&still=1` to
freeze the simulation after the fast-forward, for a deterministic frame.

## License

MIT — see `LICENSE` (`SPDX-License-Identifier: MIT`).

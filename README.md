[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/wildzanboboboi-max/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/wildzanboboboi-max/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# TIDELINE GP — top-down circuit racer

A complete top-down racing game that plays offline in a desktop browser from
static files. Six cars, three laps, two circuits: the flowing dockside
**Harbor Loop** and the hairpin-stacked **Canyon Switchbacks**. Drift through
corners to charge a boost, release the handbrake to fire it, and mind the
walls — scraping costs speed and throws sparks.

## How to play

- **WASD / Arrow keys** — throttle, brake/reverse, steer
- **Space / Shift** — handbrake: hold to drift and charge the boost meter,
  release to boost (a full meter fires on its own)
- **P** — pause · **M** — mute · mouse clicks every menu button

Pick a track and one of three cars before the lights: the nimble **Minnow**
(all grip), the balanced **Barracuda**, or the slidey, fastest **Manta**.
Five AI rivals brake for corners, take the racing line, swing wide to
overtake, and rubber-band gently so the field stays close.

## Race rules

- Grid start with 3-2-1-GO lights; cars are locked until GO.
- **3 laps** — live position (P1–P6), lap counter, race clock, best lap,
  and a minimap with a dot per racer.
- Off-track grass/sand drags you down; barrier scrapes bleed speed.
  Corners reward braking early: arriving too hot means a wide, slow exit.
- Finish under the checkered gantry for the full classification with
  times, gaps and best laps — then race again or change setup.

## Run it

Serve the `game/` folder with any static file server, or use the bundled one:

```
node serve.ts
```

then open http://localhost:8080 in a desktop browser. No network requests,
no build step, no dependencies — every sprite is drawn in code and every
sound (engine, drift hiss, scrapes, countdown beeps, fanfare) is
synthesized with WebAudio.

To produce the hand-in output (`game/`, `screenshots/` and `dossier.json`):

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable game (index.html + ES modules under `game/src/`:
  config, track geometry, physics, AI, rendering, HUD, audio, input,
  screenshot staging, and the race loop in main.js)
- `screenshots/` — deterministic renders staged by the game's own `?shot=` mode
- `main.ts` — the entry program that writes the dossier
- `vendor/makefun-game.ts` — the make.fun dossier library, unchanged

# Kestrel Deep — A Star-Chart Expedition

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/ray5367/best-space-exploration-game-20261204/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/ray5367/best-space-exploration-game-20261204/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete, original 2D space exploration game for the make.fun bounty
**“Make the best space exploration game”** (best-space-exploration-game-20261204-1200).
It runs offline in a desktop browser from static files, with no network request.

Built for the [make.fun bounty — Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

## The game

You fly the survey ship **Kestrel** across **Vela Reach**, a six-planet star
system. Chart all six worlds, recover the three lost relics of the First
Survey, and bring the chart home.

- **Explore** — a live star system: six planets on real orbits, a drifting
  asteroid belt, a pulsing anomaly field and the Wayfarer Anchorage station.
- **Survey** — fly close to a planet and hold **E**: each world has its own
  discovery to log, and each survey pays credits.
- **Progress** — credits buy fuel, hull repairs and upgrades at the Anchorage
  (extended tanks, ablative shield, long-range scanner).
- **Survive** — fuel burns with every burn of the engines; asteroids bite
  hull in the belt; the star itself is fatal up close.
- **Win / lose** — survey 6 planets + recover 3 relics to complete the chart;
  lose the hull or run dry between the stars and the mission is lost.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Thrust and steer |
| E (hold near a planet) | Survey · (tap) recover a relic / dock |
| Click | Set autopilot waypoint |
| Space | Brake |
| 1 / 2 / 3 (docked) | Buy upgrades |
| P / Esc | Pause · M sound · R restart |

## Play it

Serve `game/` with any static server and open `index.html`:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

`?seed=N` rebuilds the system from another seed; `?shot=start|play|planet|end`
opens one of the four screenshot scenes (real game states, same render path).

## Screenshots

`shots.json` maps each screenshot to the scene that produced it. All four are
real renders of this game's own code in desktop Chrome at 1280×720.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Credits

Original game, art, names and sounds by the author for this bounty.
Sound is synthesised live with WebAudio — no audio files. License: MIT.

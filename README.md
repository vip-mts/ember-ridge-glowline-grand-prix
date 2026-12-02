# Ember Ridge — Glowline Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/vip-mts/ember-ridge-glowline-grand-prix/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/vip-mts/ember-ridge-glowline-grand-prix/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A complete, original top-down 2D racing game. No libraries, no network, no
assets: every pixel is drawn on canvas and every sound is synthesized in
WebAudio. Open `game/index.html` in desktop Chrome and play.

## The game

**The Glowline.** A glowing racing line circles each track. Staying on it
charges your boost meter; drifting charges it faster; cyan boost gates
refill it in a burst. Spend it with SPACE and you fly — but the corners
still demand that you brake early, because the chevron boards mean it.

**Two tracks, six cars, three laps.** Ember Ridge is a ridge road of
hairpins, sweepers and a long back straight; Cinder Loop is a fast loop
with a kink, a double-apex and a late dive. The six cars — Ember Fox,
Cinder Hawk, Glow Moth, Ash Badger, Spark Lynx and Pale Comet — each have
their own silhouette, colour, top speed, acceleration, grip and boost, so
they drive differently. Five AI rivals race with you, and rubber-banding
keeps the field close for the whole race: rivals ahead ease off, rivals
behind get a nudge.

**Feel.** Countdown lights, skid marks, drift smoke, wall-scrape sparks,
boost embers, off-track warnings, a live minimap, lap counter, position,
race time, best lap and a big speed readout. Finish and the results table
shows every driver's gap — projected from remaining distance and speed for
cars still out on track, never a DNF.

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Steer, accelerate, brake / reverse |
| SPACE | Boost (when the meter has charge) |
| SHIFT | Drift |
| Enter | Start / race again |
| 1 / 2 | Switch track |
| R | Restart |
| P | Pause |
| M | Mute |

Mouse works too: click a track card, a car chip, or START on the title
screen.

## Play it

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Or open `game/index.html` from any static server. The game loads nothing
from the network: every script, image and sound is a file under `game/` or
a `data:` URI.

## Layout

- `game/index.html` — the page (canvas + module entry)
- `game/src/main.js` — boot, frame loop, screen routing, staged scenes
- `game/src/config.js` — constants, car roster, track layouts
- `game/src/circuit.js` — spline sampling, curvature, gates, brake zones
- `game/src/physics.js` — arcade car dynamics, walls, boost meter
- `game/src/rivals.js` — AI drivers and rubber-banding
- `game/src/race.js` — race states, laps, timing, positions, results
- `game/src/particles.js` — skid marks, smoke, sparks, embers
- `game/src/render.js` — world drawing (track, glowline, cars, minimap)
- `game/src/hud.js` — HUD, menus, countdown lights, results table
- `game/src/audio.js` — synthesized engine, drift, beeps (WebAudio)
- `game/src/input.js` — keyboard + mouse
- `game/src/scenes.js` — deterministic staged scenes for screenshots
- `main.ts` — the make.fun hand-in program (writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see [LICENSE](LICENSE).

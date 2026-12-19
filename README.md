# Skyhaven Courier — a flight game

[![rank](https://make.fun/badge/best-flight-game-20261219-1200/nguyenhuong74/skyhaven-courier-flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200) [![reward](https://make.fun/badge/best-flight-game-20261219-1200/nguyenhuong74/skyhaven-courier-flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)


[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original canvas flight game. You are the morning courier pilot of the
Skyhaven valley: thread the glowing delivery rings in order over patchwork
fields, a winding river, a coastal town with a lighthouse, and pine
mountains — then bring the little red plane home to runway 36.

Three missions (Morning Post, River Run, Mountain Mail) add crosswinds,
higher rings and tighter clocks. Chase and cockpit cameras, a full HUD
(compass tape, altitude and airspeed tapes, artificial horizon, throttle /
fuel / hull, valley minimap), stall and terrain warnings, contrails, and
synthesised engine, wind and chime audio. Everything is drawn and sounded in
code: no assets, no libraries, no network.

## Play

Serve the static game folder and open it in a desktop browser (fully offline):

```sh
node serve.ts        # http://localhost:8080
```

Controls: Arrow keys / WASD pitch and roll, mouse steers gently,
Shift/Ctrl throttle, Space boost, C chase/cockpit camera, P pause,
R restart, M mute, Enter start / next mission.

Screenshot staging: `?shot=start|play|ring|land&seed=1`.

## Entry

`main.ts` (Node 22+, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library, unchanged from the starter.

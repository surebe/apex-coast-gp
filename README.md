# APEX COAST GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/surebe/apex-coast-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/surebe/apex-coast-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A golden-hour grand prix around a real coastal circuit, built for the
[make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

## The game

Three laps of a closed coastal loop — start/finish gantry straight,
seaside straight with open sea, a cliff hairpin, tree-lined S-curves
and a coastal sweep home — against five rivals who brake for the same
corners you do. The field stays close: slipstream a rival or thread a
near-miss to charge the nitrous, then spend it on the straights to
overtake.

- **Complete race:** lap counter, live P1–P6 standings, speed readout,
  race clock, last/best lap times, gaps to the cars ahead and behind,
  a chequered finish line under a gantry — and a full classification
  for all six cars when the flag falls.
- **Depth:** corners reward braking early, grass drags, walls scrape,
  rivals hold their own lines and rubber-band only gently.
- **Feel:** start-lights countdown, drift smoke, scrape sparks, a
  golden NOS flame with speed streaks and an FOV kick, synthesized
  engine/skid/nitrous audio via WebAudio.
- **Look:** golden-hour palette, painted car sprites, procedural
  palms, pines, rocks, flags and grandstands; the HUD is warm bronze
  and amber and stays off the road.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and
visit http://localhost:8080). No network request, no build step.

- **↑ / W** throttle · **↓ / S** brake · **← → / A D** steer
- **Shift** NOS boost (once charged) · **R** restart · **Enter** start

## Structure

- `game/src/config.js` — tuning, the circuit definition, the field
- `game/src/track.js` — the closed-loop spline of segments, projection
- `game/src/physics.js` — car movement, laps, NOS, contacts, standings
- `game/src/render.js` — the golden-hour frame: sky, sea, road, sprites
- `game/src/hud.js` — the bronze-and-amber interface and results screen
- `game/src/audio.js` — synthesized engine, skid and nitrous audio
- `game/src/shots.js` — the four staged screenshot scenes
- `game/src/main.js` — the state machine, loop, input and playtest hooks

## License

MIT — see [LICENSE](LICENSE).

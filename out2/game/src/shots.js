// APEX COAST GP — shots.js
// The four staged screenshots, each built from the game's real state
// and rendered by the real render path — nothing here draws anything
// itself. The cover is the grid under the start lights; action is a
// drift through the forest S-curves mid-race; finish is the final lap
// down the seaside straight with the nitrous burning; results is the
// full classification after the flag.

import { CONFIG, VIEW } from './config.js';
import { standings } from './physics.js';
import { segmentAt } from './track.js';

function placeRivals(game, spots) {
  // spots: [{rival index, dz ahead of the player, x}]
  spots.forEach(([i, dz, x], k) => {
    const rival = game.rivals[i];
    if (!rival) return;
    rival.z = (game.player.z + dz) % game.track.trackLength;
    rival.x = x;
    rival.speed = 38 + k * 1.5;
    rival.progress = (rival.lap - 1) * game.track.trackLength + rival.z;
  });
}

function refresh(game) {
  game.race.standings = standings([game.player, ...game.rivals]);
  game.zoneAhead = segmentAt(game.track, game.player.z + 1200).zone;
  game.zoneNow = segmentAt(game.track, game.player.z).zone;
  game.track.playerProgress = ((game.player.lap - 1) * game.track.trackLength + game.player.z) / game.track.trackLength;
}

function smoke(game, n) {
  for (let i = 0; i < n; i += 1) {
    game.particles.push({
      kind: 'smoke',
      x: VIEW.width / 2 + (Math.random() - 0.5) * 200,
      y: VIEW.height * 0.9 + (Math.random() - 0.5) * 30,
      vx: (Math.random() - 0.5) * 20,
      vy: -(10 + Math.random() * 25),
      life: 0.6 + Math.random() * 0.4,
      size: 14 + Math.random() * 12,
    });
  }
}

export function stageShot(game, name) {
  const { player, race } = game;
  if (name === 'cover') {
    // On the grid on the final straight, the gantry and grandstands
    // ahead, the whole field in view, two red lights lit. The grid
    // sits 350 units before the line, so z stays inside the loop
    // (player.z is always in [0, trackLength)).
    const gridZ = game.track.trackLength - 350;
    race.phase = 'countdown';
    race.lightIndex = 2;
    race.lightTimer = 0.3;
    race.time = 0;
    player.z = gridZ;
    player.x = 0;
    player.speed = 0;
    player.lap = 1;
    player.lapStartTime = 0;
    game.rivals.forEach((r, i) => {
      r.z = gridZ + 30 + i * 30;
      r.x = [-0.55, 0.55, -0.3, 0.3, 0][i];
      r.speed = 0;
      r.lap = 1;
      r.progress = r.z;
    });
    player.progress = gridZ;
    refresh(game);
    return;
  }

  if (name === 'action') {
    // Lap 2, deep in the forest S-curves, drifting, P3, NOS charged
    // from a near-miss a moment ago.
    race.phase = 'racing';
    race.time = 142.6;
    player.lap = 2;
    player.z = 1560; // segment 78: forest S-curves
    player.x = -0.35;
    player.speed = 44;
    player.steer = -0.8;
    player.drifting = true;
    player.nos = 68;
    player.lastLap = 68.412;
    player.bestLap = 67.083;
    player.lapStartTime = 74.2;
    player.progress = (player.lap - 1) * game.track.trackLength + player.z;
    game.rivals.forEach((r) => { r.lap = 2; });
    placeRivals(game, [
      [0, 42, 0.25],
      [1, 96, -0.4],
      [2, -30, 0.5],
      [3, -140, -0.2],
      [4, -260, 0.4],
    ]);
    game.rivals[0].speed = 46;
    game.rivals[1].speed = 45;
    game.popups.push({ text: 'NEAR MISS  +NOS', color: '#ffb347', big: false, at: race.time - 0.4 });
    smoke(game, 10);
    refresh(game);
    return;
  }

  if (name === 'finish') {
    // Final lap, seaside straight, NOS burning, P1 by half a second.
    race.phase = 'racing';
    race.time = 198.4;
    player.lap = 3;
    player.z = 560; // segment 28: seaside straight, gantry ahead
    player.x = 0.15;
    player.speed = 82;
    player.steer = 0.1;
    player.nos = 34;
    player.nosActive = true;
    player.nosFlame = 1;
    player.lastLap = 66.904;
    player.bestLap = 66.904;
    player.lapStartTime = 131.5;
    player.progress = (player.lap - 1) * game.track.trackLength + player.z;
    game.rivals.forEach((r) => { r.lap = 3; });
    placeRivals(game, [
      [0, -18, -0.35],
      [1, -64, 0.45],
      [2, -150, -0.1],
      [3, -240, 0.3],
      [4, -330, -0.4],
    ]);
    game.rivals[0].speed = 80;
    game.rivals[0].nosActive = true;
    game.rivals[0].nosFlame = 0.8;
    refresh(game);
    return;
  }

  if (name === 'results') {
    // The flag has fallen: the full classification, all six cars.
    race.phase = 'results';
    race.time = 214.832;
    player.lap = 4;
    player.finished = true;
    player.finishTime = 214.832;
    player.bestLap = 66.904;
    player.lastLap = 67.211;
    const times = [214.832, 215.417, 216.902, 218.044, 219.311, 221.058];
    const cars = [player, ...game.rivals];
    race.results = cars.map((car, i) => {
      car.finished = true;
      car.finishTime = times[i];
      if (!car.bestLap) car.bestLap = 67 + i * 0.7;
      return { car, time: times[i] };
    }).sort((a, b) => a.time - b.time);
    // The player won: put the field in finishing order behind.
    race.results[0].car = player;
    player.z = 40;
    refresh(game);
    return;
  }

  // Unknown name: the cover.
  stageShot(game, 'cover');
}

// APEX COAST GP — physics.js
// How a car moves: throttle and brake, the road pushing the car wide
// through corners, grass slowing it down, the wall scraping it, and
// the nitrous the player earns by slipstreaming and near-misses. One
// step function drives the player and, with different inputs, the
// rivals — the same road rules for the whole field.

import { CONFIG } from './config.js';
import { segmentAt, curveAhead } from './track.js';

export function makeCar(driver, z, x) {
  return {
    driver,
    z, // world distance along the loop
    x, // lateral position, -1..1 is the asphalt
    speed: 0,
    lap: 1,
    lapStartTime: 0,
    lapTimes: [],
    lastLap: null,
    bestLap: null,
    finished: false,
    finishTime: null,
    nos: driver.isPlayer ? 40 : 0,
    nosActive: false,
    nosFlame: 0,
    drifting: false,
    scraping: false,
    offRoad: false,
    slipstreaming: false,
    steer: 0,
    progress: 0, // total distance raced: (lap-1)*trackLength + z
    sprite: null, // filled in by main.js once the image loads
    nearMissCooldown: 0,
  };
}

// The speed a corner allows: the tighter the bend ahead, the slower.
// This is what makes braking early pay and late braking cost time.
export function cornerSpeed(track, z, topSpeed) {
  const curve = Math.abs(curveAhead(track, z, 6));
  if (curve < 0.5) return topSpeed;
  return Math.max(18, topSpeed - curve * 6.2);
}

export function updatePlayer(car, input, dt, track, raceTime, events) {
  const seg = segmentAt(track, car.z);
  const speedPercent = car.speed / CONFIG.maxSpeed;
  const topSpeed = car.nosActive
    ? CONFIG.maxSpeed + CONFIG.nosTopSpeedBonus
    : CONFIG.maxSpeed;

  // Throttle / brake / coast.
  if (input.up) car.speed += CONFIG.accel * dt * (car.nosActive ? 1.4 : 1);
  else if (input.down) car.speed -= CONFIG.brakeDecel * dt;
  else car.speed -= CONFIG.maxSpeed * 0.06 * dt;

  // The corner speed limit: scrub speed when carrying too much in.
  const allowed = cornerSpeed(track, car.z, topSpeed);
  if (car.speed > allowed && !input.up) car.speed += (allowed - car.speed) * 1.6 * dt;

  // Steering, and the road pushing the car wide through the bend.
  // input.steer is analogue (-1..1): the keys give -1/0/1, the
  // autopilot gives a proportional value.
  const steerInput = typeof input.steer === 'number'
    ? input.steer
    : (input.left ? -1 : 0) + (input.right ? 1 : 0);
  car.steer += (steerInput - car.steer) * Math.min(1, dt * 10);
  const dx = dt * CONFIG.steerSpeed * (0.45 + 0.55 * speedPercent);
  car.x += dx * car.steer;
  // The road pushes the car wide: lateral load grows with speed
  // squared, so a slow hairpin is holdable and a fast bend is not.
  car.x -= dx * speedPercent * speedPercent * seg.curve * CONFIG.centrifugal;

  // Drifting: hard steering at speed slides the car and smokes.
  car.drifting = Math.abs(car.steer) > 0.8 && speedPercent > 0.55;
  if (car.drifting) car.speed -= 2.5 * dt;

  // Off the asphalt: grass drags, and the wall scrapes.
  car.offRoad = Math.abs(car.x) > 1;
  if (car.offRoad) {
    car.speed -= CONFIG.offRoadDecel * dt;
    if (car.speed > CONFIG.offRoadMaxSpeed) car.speed += (CONFIG.offRoadMaxSpeed - car.speed) * 2.2 * dt;
  }
  car.scraping = Math.abs(car.x) > CONFIG.wallLimit;
  if (car.scraping) {
    car.x = Math.sign(car.x) * CONFIG.wallLimit;
    car.speed -= 14 * dt;
    events.push({ type: 'scrape' });
  }

  // Nitrous: fire it on the straights, where it is an overtaking weapon.
  if (input.nos && car.nos >= CONFIG.nosMinToFire && !car.nosActive) {
    car.nosActive = true;
    events.push({ type: 'nos' });
  }
  if (car.nosActive) {
    car.nos -= CONFIG.nosDrain * dt;
    car.nosFlame = 1;
    if (car.nos <= 0) {
      car.nos = 0;
      car.nosActive = false;
    }
  } else {
    car.nosFlame = Math.max(0, car.nosFlame - dt * 4);
  }

  car.speed = Math.max(0, Math.min(car.speed, topSpeed + 6));
  car.z += car.speed * dt;
  car.nearMissCooldown = Math.max(0, car.nearMissCooldown - dt);

  // Lap counting: crossing the start line wraps z around the loop.
  if (car.z >= track.trackLength) {
    car.z -= track.trackLength;
    const lapTime = raceTime - car.lapStartTime;
    car.lapTimes.push(lapTime);
    car.lastLap = lapTime;
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStartTime = raceTime;
    events.push({ type: 'lap', lap: car.lap, time: lapTime });
    if (car.lap > CONFIG.laps) {
      car.finished = true;
      car.finishTime = raceTime;
      events.push({ type: 'finish', time: raceTime });
    }
  }
  car.progress = (car.lap - 1) * track.trackLength + car.z;
  return car;
}

// A rival's pace for this stretch of road, before rubber-banding.
export function rivalTargetSpeed(rival, track, playerProgress) {
  const base = CONFIG.maxSpeed * rival.driver.pace;
  const allowed = cornerSpeed(track, rival.z, base);
  let target = allowed;
  // Subtle rubber-banding only: the field stays close, nobody
  // teleports. A rival far behind gains a little, one far ahead
  // eases off a little.
  const gap = playerProgress - rival.progress;
  if (gap > 160) target *= 1.035;
  else if (gap < -160) target *= 0.97;
  return target;
}

export function updateRival(car, dt, track, raceTime, events, player) {
  const target = rivalTargetSpeed(car, track, player.progress);
  const seg = segmentAt(track, car.z);
  const accel = target > car.speed ? CONFIG.accel * 0.9 : CONFIG.brakeDecel * 0.9;
  car.speed += Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), accel * dt);

  // Rivals hold a racing line: they drift toward the inside of the
  // bend ahead, and weave gently on the straights.
  const ahead = curveAhead(track, car.z, 5);
  const line = Math.max(-0.7, Math.min(0.7, -ahead * 0.12 + Math.sin((car.z + car.driver.number * 37) / 220) * 0.35));
  car.x += (line - car.x) * Math.min(1, dt * 0.8);
  car.x -= dt * 0.4 * (car.speed / CONFIG.maxSpeed) * seg.curve * CONFIG.centrifugal * 0.4;

  // A rival may fire its own nitrous, rarely, on a straight.
  if (!car.nosActive && Math.abs(seg.curve) < 0.4 && car.speed > 40 && Math.random() < dt * 0.02) {
    car.nosActive = true;
    car.nosFlame = 1;
  }
  if (car.nosActive) {
    car.speed = Math.min(car.speed + CONFIG.nosAccelBonus * dt, CONFIG.maxSpeed + CONFIG.nosTopSpeedBonus);
    car.nosFlame = 1;
    if (Math.random() < dt * 0.5) car.nosActive = false;
  } else {
    car.nosFlame = Math.max(0, car.nosFlame - dt * 4);
  }

  car.z += car.speed * dt;
  if (car.z >= track.trackLength) {
    car.z -= track.trackLength;
    const lapTime = raceTime - car.lapStartTime;
    car.lapTimes.push(lapTime);
    car.lastLap = lapTime;
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStartTime = raceTime;
    events.push({ type: 'rival-lap', driver: car.driver.name, lap: car.lap });
    if (car.lap > CONFIG.laps) {
      car.finished = true;
      car.finishTime = raceTime;
      events.push({ type: 'rival-finish', driver: car.driver.name, time: raceTime });
    }
  }
  car.progress = (car.lap - 1) * track.trackLength + car.z;
  return car;
}

// Player against rival contact: a shove, a scrub of speed and a
// near-miss charge when the pass is close but clean.
export function resolveContacts(player, rivals, events, trackLength) {
  for (const rival of rivals) {
    const dz = rival.z - player.z;
    const wrapped = Math.abs(dz) > trackLength / 2 ? dz - Math.sign(dz) * trackLength : dz;
    const dx = rival.x - player.x;
    if (Math.abs(wrapped) < 7 && Math.abs(dx) < 0.85) {
      // Bump: push the player aside and scrub speed.
      player.x -= Math.sign(dx || 0.1) * 0.35;
      player.speed = Math.max(0, player.speed - 6);
      rival.speed = Math.max(0, rival.speed - 2);
      events.push({ type: 'bump' });
    } else if (Math.abs(wrapped) < 7 && Math.abs(dx) < 1.6 && player.nearMissCooldown <= 0 && player.speed > rival.speed + 4) {
      player.nos = Math.min(100, player.nos + CONFIG.nearMissCharge);
      player.nearMissCooldown = 2;
      events.push({ type: 'near-miss' });
    }
    // Slipstream: tucked close behind a rival, the nitrous charges.
    if (wrapped > 2 && wrapped < 26 && Math.abs(dx) < 1.1) {
      player.slipstreaming = true;
      player.nos = Math.min(100, player.nos + CONFIG.slipstreamCharge * 0.016);
    }
  }
  if (!rivals.some((r) => {
    const dz = r.z - player.z;
    return dz > 2 && dz < 26 && Math.abs(r.x - player.x) < 1.1;
  })) player.slipstreaming = false;
}

// Standings by total distance raced, with the gap in seconds to the
// car ahead and behind the player.
export function standings(cars) {
  const order = [...cars].sort((a, b) => b.progress - a.progress);
  const playerIndex = order.findIndex((c) => c.driver.isPlayer);
  const player = order[playerIndex];
  const ahead = playerIndex > 0 ? order[playerIndex - 1] : null;
  const behind = playerIndex < order.length - 1 ? order[playerIndex + 1] : null;
  const gap = (other) => (other ? Math.abs(other.progress - player.progress) / Math.max(20, player.speed) : null);
  return { order, position: playerIndex + 1, gapAhead: gap(ahead), gapBehind: gap(behind) };
}

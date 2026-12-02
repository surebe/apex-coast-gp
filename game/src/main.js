// APEX COAST GP — main.js
// The game itself: the state machine (title → lights → race →
// results), the frame loop, keyboard input, particles, the autopilot
// the screenshots and the playtest drive with, and the window hooks
// the playtest reads. The race is 3 laps of a real closed coastal
// circuit against five rivals who brake for the same corners.

import { CONFIG, DRIVERS, VIEW } from './config.js';
import { buildTrack, segmentAt, curveAhead } from './track.js';
import { makeCar, updatePlayer, updateRival, resolveContacts, standings, cornerSpeed } from './physics.js';
import { renderGame, makeScenery, makeBackdrops } from './render.js';
import { drawTopBar, drawSpeed, drawRacePanel, drawCountdown, drawPopups, drawTitle, drawResults } from './hud.js';
import { makeAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const audio = makeAudio();
const track = buildTrack();
const scenery = makeScenery();
const backdrops = makeBackdrops();

const game = {
  track,
  scenery,
  backdrops,
  player: null,
  rivals: [],
  particles: [],
  popups: [],
  zoneAhead: 'gantry',
  race: {
    phase: 'title', // title | countdown | racing | finishing | results
    time: 0,
    lightIndex: 0,
    lightTimer: 0,
    standings: { order: [], position: 6, gapAhead: null, gapBehind: null },
    results: [],
  },
  input: { up: false, down: false, left: false, right: false, nos: false },
  autopilot: false,
  timeScale: 1,
  errors: [],
};

window.addEventListener('error', (e) => game.errors.push(String(e.message)));

function resetRace() {
  game.player = makeCar(DRIVERS[0], 0, 0);
  game.rivals = [];
  // Grid: the player starts last, the five rivals staggered ahead.
  const gridX = [-0.55, 0.55, -0.3, 0.3, 0];
  DRIVERS.slice(1).forEach((d, i) => {
    const rival = makeCar(d, 30 + i * 30, gridX[i]);
    rival.speed = 0;
    rival.progress = rival.z;
    game.rivals.push(rival);
  });
  game.player.progress = 0;
  game.particles = [];
  game.popups = [];
  game.race.time = 0;
  game.race.lightIndex = 0;
  game.race.lightTimer = 0;
  game.race.results = [];
  game.race.phase = 'countdown';
  game.race.standings = standings([game.player, ...game.rivals]);
}

function loadSprites() {
  const all = [game.player, ...game.rivals];
  const cars = Promise.all(all.map((car) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { car.sprite = img; resolve(); };
    img.onerror = () => { game.errors.push(`sprite failed: ${car.driver.sprite}`); resolve(); };
    img.src = `sprites/${car.driver.sprite}`;
  })));
  // The painted world (backdrops, pine, rock, flame) loads alongside.
  return Promise.all([cars, game.scenery.ready, game.backdrops.ready]);
}

function popup(text, color, big = false) {
  game.popups.push({ text, color, big, at: game.race.time });
  if (game.popups.length > 5) game.popups.shift();
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'lap') {
      audio.lap();
      popup(`LAP ${Math.min(e.lap, CONFIG.laps)} — ${fmtLap(e.time)}`, '#ffd98a');
    } else if (e.type === 'finish') {
      audio.finish();
      popup('FINISH!', '#ffd98a', true);
      game.race.phase = 'finishing';
    } else if (e.type === 'rival-finish') {
      // Rivals keep racing until the player is home; their time counts.
    } else if (e.type === 'near-miss') {
      audio.nearMiss();
      popup('NEAR MISS  +NOS', '#ffb347');
    } else if (e.type === 'nos') {
      // The flame and the FOV kick say it; no popup needed.
    } else if (e.type === 'bump') {
      audio.bump();
    } else if (e.type === 'scrape') {
      audio.scrape();
      spawnSparks();
    }
  }
}

function fmtLap(t) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(3).padStart(6, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

function spawnSparks() {
  const side = game.player.x > 0 ? 1 : -1;
  for (let i = 0; i < 6; i += 1) {
    game.particles.push({
      kind: 'spark',
      x: VIEW.width / 2 + side * 200 + (Math.random() - 0.5) * 30,
      y: VIEW.height * 0.9 + (Math.random() - 0.5) * 20,
      vx: side * (40 + Math.random() * 80),
      vy: -(20 + Math.random() * 60),
      life: 0.5 + Math.random() * 0.3,
      size: 2,
    });
  }
}

function spawnDriftSmoke() {
  game.particles.push({
    kind: 'smoke',
    x: VIEW.width / 2 + (Math.random() - 0.5) * 160,
    y: VIEW.height * 0.92,
    vx: (Math.random() - 0.5) * 20,
    vy: -(10 + Math.random() * 25),
    life: 0.9,
    size: 14 + Math.random() * 10,
  });
}

function spawnNosFlame() {
  game.particles.push({
    kind: 'flame',
    x: VIEW.width / 2 + (Math.random() - 0.5) * 60,
    y: VIEW.height * 0.93,
    vx: (Math.random() - 0.5) * 30,
    vy: 30 + Math.random() * 50,
    life: 0.4,
    size: 8 + Math.random() * 10,
  });
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    p.size *= 1 + dt * 0.6;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.particles.length > 240) game.particles.splice(0, game.particles.length - 240);
}

// The autopilot: throttle, brake for the bend ahead, hold the inside
// line, fire NOS on a straight with a rival ahead. The screenshots
// and the playtest drive with it; a human plays with the keys.
function autopilotInput() {
  const { player } = game;
  const allowed = cornerSpeed(track, player.z, CONFIG.maxSpeed);
  const ahead = curveAhead(track, player.z, 5);
  const targetX = Math.max(-0.7, Math.min(0.7, -curveAhead(track, player.z, 8) * 0.12));
  const input = { up: true, down: false, nos: false, steer: 0 };
  if (player.speed > allowed) input.down = true;
  if (player.speed > allowed + 6) input.up = false;
  // Gentle proportional steering with damping: chase the racing
  // line without saturating the wheel and drifting through it.
  const err = targetX - player.x;
  input.steer = Math.max(-1, Math.min(1, err * 1.1 - player.steer * 0.4));
  // Fire the nitrous on a straight whenever it is charged: the
  // autopilot drives like a player spending it to overtake.
  if (Math.abs(ahead) < 0.5 && player.nos >= 40) input.nos = true;
  return input;
}

function step(dt) {
  const race = game.race;
  if (race.phase === 'countdown') {
    race.lightTimer += dt;
    if (race.lightTimer >= 0.7) {
      race.lightTimer = 0;
      race.lightIndex += 1;
      if (race.lightIndex >= 3) {
        race.phase = 'racing';
        race.time = 0;
        game.player.lapStartTime = 0;
        for (const r of game.rivals) r.lapStartTime = 0;
        audio.go();
        popup('GO!', '#ffd98a', true);
      } else {
        audio.light();
      }
    }
    return;
  }
  if (race.phase !== 'racing' && race.phase !== 'finishing') return;

  race.time += dt;
  const events = [];
  const input = game.autopilot ? autopilotInput() : game.input;
  if (!game.autopilot) {
    game.input.steer = (game.input.right ? 1 : 0) - (game.input.left ? 1 : 0);
  }
  if (race.phase === 'racing') {
    updatePlayer(game.player, input, dt, track, race.time, events);
    if (game.player.drifting && Math.random() < 0.6) spawnDriftSmoke();
    if (game.player.nosActive) spawnNosFlame();
  } else {
    // The player is home; cruise to the pits while the field finishes.
    game.player.speed = Math.max(0, game.player.speed - 20 * dt);
    game.player.z += game.player.speed * dt;
  }
  for (const rival of game.rivals) {
    if (!rival.finished) updateRival(rival, dt, track, race.time, events, game.player);
  }
  if (race.phase === 'racing') resolveContacts(game.player, game.rivals, events, track.trackLength);
  handleEvents(events);
  race.standings = standings([game.player, ...game.rivals]);
  game.zoneAhead = segmentAt(track, game.player.z + 1200).zone;
  game.zoneNow = segmentAt(track, game.player.z).zone;
  track.playerProgress = ((game.player.lap - 1) * track.trackLength + game.player.z) / track.trackLength;
  updateParticles(dt);
  audio.update(game.player.speed, CONFIG.maxSpeed + CONFIG.nosTopSpeedBonus, game.player.drifting, game.player.nosActive, race.phase === 'racing');

  if (race.phase === 'finishing') {
    const allDone = game.rivals.every((r) => r.finished);
    if (allDone || race.time - game.player.finishTime > 25) {
      // Any rival still out gets a projected finish time from its pace.
      for (const r of game.rivals) {
        if (!r.finished) {
          const remaining = (CONFIG.laps - (r.lap - 1)) * track.trackLength - r.z;
          r.finishTime = race.time + remaining / Math.max(20, r.speed);
          r.finished = true;
        }
      }
      race.results = [game.player, ...game.rivals]
        .map((car) => ({ car, time: car.finishTime }))
        .sort((a, b) => a.time - b.time);
      race.phase = 'results';
    }
  }
}

let last = performance.now();
let shotFrames = 0;
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // In shot mode the frame is frozen: the staged state is the picture.
  if (!window.__shot) {
    const dt = rawDt * game.timeScale;
    // Fixed sub-steps keep the physics stable at high time scales.
    const sub = Math.max(1, Math.ceil(dt / 0.02));
    for (let i = 0; i < sub; i += 1) step(dt / sub);
  }
  renderGame(ctx, game);
  if (game.race.phase === 'racing' || game.race.phase === 'finishing' || game.race.phase === 'countdown') {
    drawTopBar(ctx, game);
    drawSpeed(ctx, game);
    drawRacePanel(ctx, game);
    drawCountdown(ctx, game);
    drawPopups(ctx, game);
  } else if (game.race.phase === 'title') {
    drawTitle(ctx, game);
  } else if (game.race.phase === 'results') {
    drawTopBar(ctx, game);
    drawResults(ctx, game);
  }
  if (window.__shot) {
    shotFrames += 1;
    if (shotFrames >= 12) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'nos', ShiftRight: 'nos',
};
window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.code === 'Enter') {
    if (game.race.phase === 'title' || game.race.phase === 'results') resetRace();
    return;
  }
  if (e.code === 'KeyR' && game.race.phase !== 'title') { resetRace(); return; }
  const mapped = KEYMAP[e.code];
  if (mapped) {
    game.input[mapped] = true;
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => {
  const mapped = KEYMAP[e.code];
  if (mapped) game.input[mapped] = false;
});
canvas.addEventListener('click', () => {
  audio.unlock();
  if (game.race.phase === 'title' || game.race.phase === 'results') resetRace();
});

// Playtest and screenshot hooks.
window.__game = game;
window.__apex = {
  reset: resetRace,
  setAutopilot: (on) => { game.autopilot = on; },
  setTimeScale: (n) => { game.timeScale = n; },
  state: () => ({
    phase: game.race.phase,
    lap: game.player ? game.player.lap : 0,
    position: game.race.standings.position,
    speed: game.player ? Math.round(game.player.speed * 4.4) : 0,
    x: game.player ? Math.round(game.player.x * 100) / 100 : 0,
    offRoad: game.player ? game.player.offRoad : false,
    drifting: game.player ? game.player.drifting : false,
    nos: game.player ? Math.round(game.player.nos) : 0,
    nosActive: game.player ? game.player.nosActive : false,
    steer: game.player ? Math.round(game.player.steer * 100) / 100 : 0,
    curve: game.player ? Math.round((() => { const s = segmentAt(game.track, game.player.z); return s.curve; })() * 100) / 100 : 0,
    time: Math.round(game.race.time * 100) / 100,
    errors: game.errors,
    results: game.race.results.map((r) => ({ name: r.car.driver.name, time: Math.round(r.time * 1000) / 1000 })),
  }),
};

async function boot() {
  resetRace();
  game.race.phase = 'title';
  await loadSprites();
  const shot = new URLSearchParams(window.location.search).get('shot');
  if (shot) {
    window.__shot = shot;
    stageShot(game, shot);
  }
  requestAnimationFrame(frame);
}

boot();

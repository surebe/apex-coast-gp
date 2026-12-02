// APEX COAST GP — render.js
// The picture: a golden-hour sky and sun, a horizon that changes with
// the zone the player is driving toward (sea, cliff, forest,
// grandstand), and the road itself — a ribbon of segments projected
// the classic pseudo-3D way, with kerbs, a centre line, roadside
// props and the six cars as painted sprites. Scenery sprites are
// painted once into offscreen canvases at load, so the frame is all
// blits, never path drawing.

import { CONFIG, PALETTE, VIEW, ZONES } from './config.js';
import { segmentAt, curveAhead } from './track.js';

const W = VIEW.width;
const H = VIEW.height;
const CAR_WORLD_WIDTH = 100;
const FOG_COLOR = '247, 185, 92';

// ---- painted image assets (loaded once, drawn forever) ----

function loadSprite(path) {
  const img = new Image();
  img.src = path;
  return img;
}

function whenLoaded(img) {
  return new Promise((resolve) => {
    if (img.complete && img.naturalWidth) resolve();
    else { img.onload = () => resolve(); img.onerror = () => resolve(); }
  });
}

// The NOS flame: a painted sprite, flipped at build time so its wide
// bright base sits at the exhaust and the tip trails away behind.
const flameSprite = loadSprite('sprites/flame.webp');

// One painted panorama per horizon: the golden-hour world the road
// runs through, replacing the flat gradient sky and polygon horizon.
export function makeBackdrops() {
  const defs = {};
  const loads = [];
  for (const zone of ['sea', 'cliff', 'forest', 'gantry']) {
    const img = loadSprite(`tex/backdrop-${zone}.webp`);
    defs[zone] = { img };
    loads.push(whenLoaded(img));
  }
  defs.ready = Promise.all(loads);
  return defs;
}

// ---- procedural scenery sprites (painted once, blitted forever) ----

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function paintPalm() {
  const c = makeCanvas(200, 300);
  const g = c.getContext('2d');
  g.strokeStyle = '#6b4a2a';
  g.lineWidth = 16;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(100, 300);
  g.quadraticCurveTo(92, 180, 104, 92);
  g.stroke();
  g.strokeStyle = '#8a6a3f';
  g.lineWidth = 5;
  for (let i = 0; i < 5; i += 1) {
    g.beginPath();
    g.moveTo(96, 280 - i * 26);
    g.lineTo(108, 284 - i * 26);
    g.stroke();
  }
  g.fillStyle = '#3f7a2e';
  g.strokeStyle = '#2f6123';
  g.lineWidth = 4;
  for (let a = 0; a < 7; a += 1) {
    const ang = (a / 7) * Math.PI * 2 - Math.PI / 2;
    g.beginPath();
    g.moveTo(104, 92);
    g.quadraticCurveTo(104 + Math.cos(ang) * 70, 92 + Math.sin(ang) * 55 - 18, 104 + Math.cos(ang) * 95, 92 + Math.sin(ang) * 78 + 26);
    g.quadraticCurveTo(104 + Math.cos(ang) * 55, 92 + Math.sin(ang) * 40 + 6, 104, 92);
    g.fill();
    g.stroke();
  }
  g.fillStyle = '#7a5230';
  g.beginPath(); g.arc(88, 108, 9, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(120, 112, 8, 0, Math.PI * 2); g.fill();
  return c;
}

function paintFlag() {
  const c = makeCanvas(120, 300);
  const g = c.getContext('2d');
  g.strokeStyle = '#3a2a1a';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(24, 300);
  g.lineTo(24, 12);
  g.stroke();
  g.fillStyle = '#ffb347';
  g.beginPath();
  g.moveTo(24, 12);
  g.lineTo(112, 34);
  g.lineTo(24, 62);
  g.closePath();
  g.fill();
  g.fillStyle = '#c23b2e';
  g.beginPath();
  g.moveTo(24, 62);
  g.lineTo(96, 80);
  g.lineTo(24, 104);
  g.closePath();
  g.fill();
  return c;
}

function paintGrandstand() {
  const c = makeCanvas(420, 240);
  const g = c.getContext('2d');
  g.fillStyle = '#4a3220';
  g.fillRect(0, 30, 420, 210);
  g.fillStyle = '#6b4a2a';
  g.fillRect(0, 0, 420, 34);
  g.fillStyle = '#ffb347';
  g.font = 'bold 26px sans-serif';
  g.textAlign = 'center';
  g.fillText('APEX COAST', 210, 26);
  // Crowd dots.
  const colors = ['#ffd98a', '#ff8a5a', '#7fd9ff', '#e8e4da', '#3fae5a'];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i < 26; i += 1) {
      g.fillStyle = colors[Math.floor(rnd() * colors.length)];
      g.beginPath();
      g.arc(14 + i * 16, 62 + row * 42, 6, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

export function makeScenery() {
  // The pine and the rock are painted sprite cutouts now, not canvas
  // polygons; palm, flag and grandstand stay painted canvases.
  const pine = loadSprite('sprites/pine.webp');
  const rock = loadSprite('sprites/rock.webp');
  const ready = Promise.all([whenLoaded(pine), whenLoaded(rock), whenLoaded(flameSprite)]);
  return {
    palm: { img: paintPalm(), worldW: 62, worldH: 92 },
    pine: { img: pine, worldW: 58, worldH: 142 },
    rock: { img: rock, worldW: 84, worldH: 55 },
    flag: { img: paintFlag(), worldW: 30, worldH: 76 },
    grandstand: { img: paintGrandstand(), worldW: 160, worldH: 91 },
    ready,
  };
}

// ---- the frame ----

function drawSky(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H * 0.62);
  // Low golden sun with a soft glow.
  const sx = W * 0.7;
  const sy = H * 0.42;
  const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
  glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
  glow.addColorStop(0.25, 'rgba(255, 179, 71, 0.55)');
  glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 200, sy - 200, 400, 400);
  ctx.fillStyle = PALETTE.sunCore;
  ctx.beginPath();
  ctx.arc(sx, sy, 34, 0, Math.PI * 2);
  ctx.fill();
  // A few warm clouds.
  ctx.fillStyle = 'rgba(255, 220, 160, 0.28)';
  for (const [cx, cy, cw] of [[180, 90, 260], [980, 60, 300], [520, 150, 200]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw / 2, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The painted horizon: one panorama per zone, drawn into the band
// the road vanishes into, with a breath of parallax as the circuit
// bends and a warm haze at its base to seat the road into the
// painting. Falls back to the flat sky + polygon horizon until the
// painting has loaded.
function drawBackdrop(ctx, game, zone, shift) {
  const destH = H * 0.565;
  const key = zone === 'coast' ? 'sea' : zone;
  const entry = game.backdrops && game.backdrops[key];
  const img = entry && entry.img;
  if (!img || !img.naturalWidth) {
    drawSky(ctx, game);
    drawHorizon(ctx, zone);
    return;
  }
  const sw = img.naturalWidth * 0.92;
  const sx = (img.naturalWidth - sw) / 2 + shift * img.naturalWidth * 0.035;
  ctx.drawImage(img, sx, 0, sw, img.naturalHeight, 0, 0, W, destH);
  const haze = ctx.createLinearGradient(0, H * 0.38, 0, destH + 24);
  haze.addColorStop(0, 'rgba(247, 185, 92, 0)');
  haze.addColorStop(1, 'rgba(247, 185, 92, 0.32)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, H * 0.38, W, destH + 24 - H * 0.38);
}

function drawHorizon(ctx, zone) {
  const hy = H * 0.5;
  if (zone === 'sea' || zone === 'coast') {
    // Open sea: deep blue to the horizon, glitter catching the sun.
    const grad = ctx.createLinearGradient(0, hy - 46, 0, hy + 60);
    grad.addColorStop(0, PALETTE.seaDeep);
    grad.addColorStop(1, PALETTE.seaShallow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, hy - 46, W, 110);
    ctx.fillStyle = 'rgba(255, 217, 138, 0.5)';
    for (let i = 0; i < 26; i += 1) {
      const x = ((i * 137) % W) + 20;
      const y = hy - 30 + ((i * 53) % 70);
      ctx.fillRect(x, y, 26 - (i % 3) * 6, 2);
    }
  } else if (zone === 'cliff') {
    ctx.fillStyle = PALETTE.cliffRockDark;
    ctx.beginPath();
    ctx.moveTo(0, hy + 40);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, hy - 30 - Math.abs(Math.sin(x * 0.011)) * 55);
    ctx.lineTo(W, hy + 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.cliffTop;
    ctx.beginPath();
    ctx.moveTo(0, hy - 30);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, hy - 30 - Math.abs(Math.sin(x * 0.011)) * 55);
    ctx.lineTo(W, hy - 28);
    ctx.lineTo(W, hy - 18);
    ctx.lineTo(0, hy - 18);
    ctx.closePath();
    ctx.fill();
  } else if (zone === 'forest') {
    ctx.fillStyle = '#2a4418';
    ctx.beginPath();
    ctx.moveTo(0, hy + 30);
    for (let x = 0; x <= W; x += 46) {
      const h = 34 + Math.abs(Math.sin(x * 0.05)) * 42;
      ctx.lineTo(x, hy - h);
      ctx.lineTo(x + 23, hy - h + 26);
    }
    ctx.lineTo(W, hy + 30);
    ctx.closePath();
    ctx.fill();
  } else {
    // Gantry straight: grandstand silhouettes on both sides.
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(0, hy - 52, W * 0.3, 60);
    ctx.fillRect(W * 0.7, hy - 52, W * 0.3, 60);
    ctx.fillStyle = PALETTE.amber;
    for (let i = 0; i < 8; i += 1) {
      ctx.fillRect(14 + i * 44, hy - 40, 20, 8);
      ctx.fillRect(W * 0.7 + 14 + i * 44, hy - 40, 20, 8);
    }
  }
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

// A longitudinal band of the road between lateral offsets a..b
// (in units of the road half-width), interpolated across a segment.
function roadBand(ctx, p1, p2, a, b, color) {
  polygon(ctx,
    p1.screen.x + a * p1.screen.w, p1.screen.y,
    p1.screen.x + b * p1.screen.w, p1.screen.y,
    p2.screen.x + b * p2.screen.w, p2.screen.y,
    p2.screen.x + a * p2.screen.w, p2.screen.y, color);
}

function renderSegment(ctx, seg, p1, p2, laneLine) {
  const zone = ZONES[seg.zone];
  const dark = seg.index % 2 === 0;
  const ground = dark ? zone.groundDark : zone.ground;
  // Ground: the full-width band between this segment and the last.
  ctx.fillStyle = ground;
  ctx.fillRect(0, p2.screen.y, W, p1.screen.y - p2.screen.y);
  // Road.
  polygon(ctx, p1.screen.x - p1.screen.w, p1.screen.y, p1.screen.x + p1.screen.w, p1.screen.y,
    p2.screen.x + p2.screen.w, p2.screen.y, p2.screen.x - p2.screen.w, p2.screen.y, PALETTE.road);
  // Asphalt dressing: twin tire-wear bands where the field actually
  // drives, a warm sheen down the middle where the low sun catches
  // the surface, and a whisper of grain — the road reads as a
  // material under warm light, not a flat colour.
  roadBand(ctx, p1, p2, -0.68, -0.24, 'rgba(10, 10, 14, 0.20)');
  roadBand(ctx, p1, p2, 0.24, 0.68, 'rgba(10, 10, 14, 0.20)');
  roadBand(ctx, p1, p2, -0.22, 0.22, 'rgba(255, 176, 92, 0.055)');
  if (p1.screen.y - p2.screen.y > 3) {
    for (let k = 0; k < 4; k += 1) {
      const s = Math.sin(seg.index * 127.1 + k * 311.7) * 43758.5453;
      const frac = s - Math.floor(s);
      const gx = p1.screen.x + (frac * 1.8 - 0.9) * p1.screen.w;
      const gy = p2.screen.y + (p1.screen.y - p2.screen.y) * ((k + 0.5) / 4);
      ctx.fillStyle = k % 2 === 0 ? 'rgba(255, 240, 210, 0.05)' : 'rgba(0, 0, 0, 0.06)';
      ctx.fillRect(gx, gy, Math.max(1, p1.screen.w * 0.008), 2);
    }
  }
  // Kerbs: red/white blocks on both edges.
  const kerb = dark ? PALETTE.kerbRed : PALETTE.kerbWhite;
  const kw = p1.screen.w * 0.06;
  polygon(ctx, p1.screen.x - p1.screen.w - kw, p1.screen.y, p1.screen.x - p1.screen.w, p1.screen.y,
    p2.screen.x - p2.screen.w, p2.screen.y, p2.screen.x - p2.screen.w - kw, p2.screen.y, kerb);
  polygon(ctx, p1.screen.x + p1.screen.w, p1.screen.y, p1.screen.x + p1.screen.w + kw, p1.screen.y,
    p2.screen.x + p2.screen.w + kw, p2.screen.y, p2.screen.x + p2.screen.w, p2.screen.y, kerb);
  // Centre line, dashed by segment. Only for segments whose road is
  // narrower than the screen and whose near point is on screen: a
  // line from a very near, very wide segment streaks diagonally
  // across the road where the bend has shifted it.
  if (laneLine && p1.screen.y <= H + 20 && p1.screen.w < W) {
    const lw = Math.max(1, p1.screen.w * 0.012);
    polygon(ctx, p1.screen.x - lw, p1.screen.y, p1.screen.x + lw, p1.screen.y,
      p2.screen.x + lw, p2.screen.y, p2.screen.x - lw, p2.screen.y, PALETTE.lineWhite);
  }
  // Start/finish chequered line on segment 0.
  if (seg.index === 0) {
    const squares = 12;
    for (let i = 0; i < squares; i += 1) {
      const t0 = i / squares;
      const t1 = (i + 1) / squares;
      const x1 = p1.screen.x - p1.screen.w + (p1.screen.w * 2) * t0;
      const x2 = p1.screen.x - p1.screen.w + (p1.screen.w * 2) * t1;
      const yTop = p1.screen.y;
      const yBot = p1.screen.y + 10;
      ctx.fillStyle = i % 2 === 0 ? '#111111' : '#f5f0e0';
      ctx.fillRect(x1, yTop, x2 - x1 + 1, yBot - yTop);
    }
  }
  // Warm haze over the far road.
  if (seg.fog > 0.02) {
    ctx.fillStyle = `rgba(${FOG_COLOR}, ${seg.fog * 0.5})`;
    ctx.fillRect(0, p2.screen.y, W, p1.screen.y - p2.screen.y);
  }
}

function drawCar(ctx, car, scale, sx, sy) {
  const img = car.sprite;
  if (!img) return;
  const destW = scale * CAR_WORLD_WIDTH * W / 2;
  const destH = destW * (img.height / img.width);
  // Soft shadow under the car.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(sx, sy - 2, destW * 0.46, destH * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  // NOS flame: the painted flame sprite at each exhaust, drawn
  // before the car so the bumper overlaps its bright base and it
  // reads as attached to the pipes. It flickers off the car's own
  // position, so a frozen frame still catches it mid-lick.
  if (car.nosFlame > 0.05 && flameSprite.naturalWidth) {
    const flame = car.nosFlame;
    const flick = 0.88 + 0.22 * Math.sin(car.z * 2.3 + flame * 7);
    const fh = destH * 0.52 * flame * flick;
    const fw = fh * (flameSprite.width / flameSprite.height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ex of [-0.17, 0.17]) {
      ctx.drawImage(flameSprite, sx + ex * destW - fw / 2, sy - destH * 0.14, fw, fh);
    }
    ctx.restore();
  }
  ctx.drawImage(img, sx - destW / 2, sy - destH, destW, destH);
}

// The road loop runs drawDistance (150) segments over a 140-segment
// loop, so the wrapped segments get their bendX overwritten by a
// second pass a full lap later. A rival must be placed with the
// FIRST pass value — the one its stretch of road was actually drawn
// with — recomputed here with the same recurrence the road loop uses.
function firstPassBendX(track, baseSegment, basePercent, targetIndex) {
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  const n = track.segmentCount;
  for (let i = 0; i < n; i += 1) {
    const seg = track.segments[(baseSegment.index + i) % n];
    if (seg.index === targetIndex) return x;
    x += dx;
    dx += seg.curve;
  }
  return x;
}

export function renderGame(ctx, game) {
  const { track, player, rivals, particles } = game;
  const position = player.z;
  const baseSegment = segmentAt(track, position);
  const basePercent = (position % CONFIG.segmentLength) / CONFIG.segmentLength;
  const playerY = baseSegment.p1.world.y + (baseSegment.p2.world.y - baseSegment.p1.world.y) * basePercent;
  // The camera sits at the player's position: the road under the car
  // is the bottom of the frame, and the ribbon runs to the horizon.
  const cameraZ = position;
  const cameraX = player.x * CONFIG.roadHalfWidth;
  const cameraY = playerY + CONFIG.cameraHeight;

  // The zone the player is driving toward sets the horizon.
  const aheadSeg = segmentAt(track, position + 300);
  const shift = Math.max(-1, Math.min(1, curveAhead(track, position, 12) / 3));
  drawBackdrop(ctx, game, aheadSeg.zone, shift);

  // Project the road, far to near, collecting sprites as we go.
  const sprites = [];
  let maxY = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  for (let n = 0; n < CONFIG.drawDistance; n += 1) {
    const seg = track.segments[(baseSegment.index + n) % track.segmentCount];
    const looped = seg.index < baseSegment.index;
    const segCameraZ = cameraZ - (looped ? track.trackLength : 0);
    seg.fog = Math.pow(n / CONFIG.drawDistance, 2) * 0.9;
    seg.clip = maxY;
    // Project p1 and p2 with the accumulated road bend.
    const p1 = seg.p1;
    const p2 = seg.p2;
    seg.bendX = x;
    const ok1 = projectPoint(p1, cameraX - x, cameraY, segCameraZ);
    const ok2 = projectPoint(p2, cameraX - x - dx, cameraY, segCameraZ);
    x += dx;
    dx += seg.curve;
    if (!ok1 || !ok2) continue;
    if (p2.screen.y >= p1.screen.y || p2.screen.y >= maxY) continue;
    renderSegment(ctx, seg, p1, p2, seg.index % 3 === 0);
    maxY = p1.screen.y;
    // Roadside props of this segment, in screen space straight from
    // the segment's own projection (p1.screen already holds the
    // bend). First pass only: the wrapped second pass re-projects
    // these segments a full lap away and would scatter their props
    // across the frame. Sprite depth is in world units so props and
    // cars sort against each other honestly.
    if (n < track.segmentCount) {
      for (const prop of seg.props) {
        if (prop.kind === 'gantry') {
          sprites.push({
            kind: 'gantry', seg, z: n * CONFIG.segmentLength,
            p1: { x: p1.screen.x, y: p1.screen.y, w: p1.screen.w },
            p2: { x: p2.screen.x, y: p2.screen.y, w: p2.screen.w },
          });
        } else {
          const worldX = prop.side * prop.offset * CONFIG.roadHalfWidth;
          sprites.push({
            kind: 'prop', prop, seg, z: n * CONFIG.segmentLength,
            sx: p1.screen.x + p1.screen.scale * worldX * W / 2,
            sy: p1.screen.y,
            scale: p1.screen.scale,
          });
        }
      }
    }
  }

  // Rival cars, as sprites sorted far-to-near. Their screen position
  // uses the same bend offset their segment was projected with.
  for (const rival of rivals) {
    const seg = segmentAt(track, rival.z);
    let relZ = rival.z - cameraZ;
    if (relZ < -track.trackLength / 2) relZ += track.trackLength;
    if (relZ <= 0 || relZ > CONFIG.drawDistance * CONFIG.segmentLength) continue;
    const scale = CONFIG.cameraDepth / relZ;
    const sx = W / 2 + scale * (rival.x * CONFIG.roadHalfWidth - cameraX + firstPassBendX(track, baseSegment, basePercent, seg.index)) * W / 2;
    const sy = H / 2 - scale * (seg.p1.world.y - cameraY) * H / 2;
    if (sy < H * 0.42 || sy > H + 40) continue;
    sprites.push({ kind: 'car', car: rival, scale, sx, sy, z: relZ });
  }
  sprites.sort((a, b) => b.z - a.z);
  for (const s of sprites) {
    if (s.kind === 'car') {
      drawCar(ctx, s.car, s.scale, s.sx, s.sy);
    } else if (s.kind === 'gantry') {
      drawGantry(ctx, s.p1, s.p2);
    } else {
      const def = game.scenery[s.prop.kind];
      if (!def) continue;
      const destW = s.scale * def.worldW * W / 2;
      const destH = destW * (def.img.height / def.img.width);
      if (destW < 2 || s.sy < H * 0.4) continue;
      ctx.drawImage(def.img, s.sx - destW / 2, s.sy - destH, destW, destH);
    }
  }

  // The player's own car, fixed low in the frame, with a speed kick.
  const speedPercent = player.speed / (CONFIG.maxSpeed + CONFIG.nosTopSpeedBonus);
  const fovKick = player.nosActive ? 1.12 : 1 + speedPercent * 0.05;
  const playerScale = (CONFIG.cameraDepth / CONFIG.playerZ) * fovKick;
  const px = W / 2 + (player.x * 0 - 0);
  const py = H * 0.94;
  drawCar(ctx, player, playerScale, px + player.steer * 26, py);

  drawParticles(ctx, particles, speedPercent, player);
}

function projectPoint(p, camX, camY, camZ) {
  const relZ = p.world.z - camZ;
  if (relZ <= CONFIG.cameraDepth) return false;
  p.camera.x = p.world.x - camX;
  p.camera.y = p.world.y - camY;
  p.camera.z = relZ;
  p.screen.scale = CONFIG.cameraDepth / relZ;
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * CONFIG.roadHalfWidth * W / 2);
  return true;
}

function drawGantry(ctx, p1, p2) {
  const yTop = p1.y - p1.w * 0.42;
  const beamH = Math.max(8, p1.w * 0.16);
  const xL = p1.x - p1.w * 1.28;
  const xR = p1.x + p1.w * 1.28;
  // Posts.
  ctx.fillStyle = '#2b2b30';
  ctx.fillRect(xL, yTop, Math.max(4, p1.w * 0.05), p1.y - yTop);
  ctx.fillRect(xR - Math.max(4, p1.w * 0.05), yTop, Math.max(4, p1.w * 0.05), p1.y - yTop);
  // Beam.
  ctx.fillStyle = '#241a10';
  ctx.fillRect(xL, yTop, xR - xL, beamH);
  // Chequered strip under the beam.
  const squares = 16;
  for (let i = 0; i < squares; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#111111' : '#f5f0e0';
    ctx.fillRect(xL + ((xR - xL) / squares) * i, yTop + beamH, (xR - xL) / squares + 1, Math.max(4, beamH * 0.3));
  }
  // Wordmark on the beam.
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = `bold ${Math.max(10, Math.round(beamH * 0.62))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX COAST GP', (xL + xR) / 2, yTop + beamH / 2);
}

function drawParticles(ctx, particles, speedPercent, player) {
  // Speed streaks: horizontal motion blur streaming past the frame
  // edges over the road, stronger the faster the car — the world
  // rushing by, not scratches on the sky. Their pattern is seeded
  // off the player's own position, so a frozen frame is stable.
  if (speedPercent > 0.5 || player.nosActive) {
    const sp = Math.max(speedPercent, player.nosActive ? 0.85 : 0);
    const n = Math.round(6 + sp * 10);
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i += 1) {
      const s = Math.sin((Math.floor(player.z * 0.5) + i * 37) * 127.1) * 43758.5453;
      const rnd = s - Math.floor(s);
      const side = i % 2 === 0 ? -1 : 1;
      const y = H * (0.56 + rnd * 0.4);
      const len = (50 + sp * 170) * (0.6 + rnd * 0.7);
      const x0 = side < 0 ? rnd * 130 : W - rnd * 130;
      ctx.strokeStyle = `rgba(255, 226, 160, ${0.14 + sp * 0.22})`;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 - side * len, y + len * 0.16);
      ctx.stroke();
    }
  }
  for (const p of particles) {
    if (p.kind === 'smoke') {
      // Soft-edged puff: a radial gradient, not a hard disc.
      const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.size);
      grad.addColorStop(0, `rgba(215, 210, 198, ${p.life * 0.42})`);
      grad.addColorStop(1, 'rgba(215, 210, 198, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255, ${140 + Math.floor(p.life * 90)}, 40, ${p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.fillStyle = `rgba(255, ${170 + Math.floor(p.life * 60)}, 40, ${p.life * 0.9})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Drift smoke puffs trail the player's rear wheels.
  if (player.drifting) {
    ctx.fillStyle = 'rgba(225, 220, 205, 0.4)';
    ctx.beginPath();
    ctx.ellipse(W / 2 - 90, H * 0.92, 26, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(W / 2 + 90, H * 0.92, 26, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

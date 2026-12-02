// APEX COAST GP — track.js
// The circuit as a closed loop of segments. Each segment knows its
// curve, its elevation, its zone (which scenery it shows) and the
// roadside props standing beside it. Cars move by arc-length: a
// position is (segment index + progress inside the segment), so lap
// counting, gaps and standings all fall out of one number.

import { CONFIG, CIRCUIT_PIECES, ZONES } from './config.js';

const SEG = CONFIG.segmentLength;

export function buildTrack() {
  const segments = [];
  // Elevation per segment boundary, so the road slopes smoothly
  // inside each segment and the loop closes: the last boundary meets
  // the first, so no dip hides the start line behind a crest.
  const ys = [0];
  let y = 0;
  let totalCurve = 0;
  for (const piece of CIRCUIT_PIECES) {
    for (let i = 0; i < piece.segments; i += 1) {
      const t = (i + 1) / piece.segments;
      // Ease the hill in and out of each piece so the road never kinks.
      const dy = piece.hill * (Math.sin(t * Math.PI) / piece.segments);
      y += dy;
      ys.push(y);
      totalCurve += piece.curve;
      segments.push({
        index: segments.length,
        curve: piece.curve,
        zone: piece.zone,
        y,
        p1: { world: { x: 0, y: 0, z: segments.length * SEG }, camera: {}, screen: {} },
        p2: { world: { x: 0, y: 0, z: (segments.length + 1) * SEG }, camera: {}, screen: {} },
        props: [],
        clip: 0,
      });
    }
  }
  // Detrend: take the net climb out linearly so the loop closes.
  const totalY = ys[ys.length - 1];
  for (let i = 0; i < ys.length; i += 1) ys[i] -= (totalY * i) / (ys.length - 1);
  for (let i = 0; i < segments.length; i += 1) {
    segments[i].p1.world.y = ys[i];
    segments[i].p2.world.y = ys[i + 1];
    segments[i].y = ys[i];
  }
  const trackLength = segments.length * SEG;

  // Roadside props: seeded per segment so the same lap always shows
  // the same trees, rocks and flags. The gantry straight gets the
  // start gantry itself at segment 0 and grandstands behind it.
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const seg of segments) {
    const zone = ZONES[seg.zone];
    const roll = rnd();
    if (seg.index === 0) {
      seg.props.push({ kind: 'gantry', side: 0, offset: 0 });
      seg.props.push({ kind: 'grandstand', side: -1, offset: 1.6 });
      seg.props.push({ kind: 'grandstand', side: 1, offset: 1.6 });
    } else if (roll < 0.42) {
      const kind = zone.props[Math.floor(rnd() * zone.props.length)];
      const side = rnd() < 0.5 ? -1 : 1;
      const offset = 1.6 + rnd() * 2.4;
      seg.props.push({ kind, side, offset });
      if (rnd() < 0.3) {
        const kind2 = zone.props[Math.floor(rnd() * zone.props.length)];
        seg.props.push({ kind: kind2, side: -side, offset: 1.8 + rnd() * 2.2 });
      }
    } else if (roll < 0.5 && seg.zone === 'sea') {
      seg.props.push({ kind: 'rock', side: 1, offset: 2.6 + rnd() * 2 });
    }
  }
  return { segments, trackLength, segmentCount: segments.length };
}

// The segment a world-z falls in, wrapping around the loop.
export function segmentAt(track, z) {
  const n = track.segmentCount;
  const idx = Math.floor(z / SEG) % n;
  return track.segments[(idx + n) % n];
}

// The curve the road bends with over the next few segments — the
// number the physics uses to push the car wide and the rivals use to
// pick their braking point.
export function curveAhead(track, z, lookahead) {
  let curve = 0;
  let weight = 0;
  for (let i = 0; i < lookahead; i += 1) {
    const seg = segmentAt(track, z + i * SEG);
    const w = lookahead - i;
    curve += seg.curve * w;
    weight += w;
  }
  return curve / weight;
}

// Project a world point into screen space from the camera, the classic
// pseudo-3D step: translate by the camera, scale by depth, then place
// on the canvas. Returns null when the point is behind the camera.
export function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  if (p.camera.z <= CONFIG.cameraDepth) return null;
  p.screen.scale = CONFIG.cameraDepth / p.camera.z;
  p.screen.x = Math.round(width / 2 + p.screen.scale * p.camera.x * width / 2);
  p.screen.y = Math.round(height / 2 - p.screen.scale * p.camera.y * height / 2);
  p.screen.w = Math.round(p.screen.scale * CONFIG.roadHalfWidth * width / 2);
  return p.screen;
}

// The lateral offset of a point at a given world-x, used to place
// sprites and cars on the road.
export function screenXFor(worldX, scale, width) {
  return width / 2 + scale * worldX * width / 2;
}

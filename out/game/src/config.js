// APEX COAST GP — config.js
// The numbers that make the game: tuning, the circuit definition, the
// six-car field and the golden-hour palette. Kept apart from the code
// that uses it so a balance pass touches one file only.
//
// The world is a closed coastal circuit. Distances are world units; a
// car is about 4.5 units long and the road is 2 units wide in the
// normalised lateral coordinate (playerX -1..1 is on the asphalt).

export const VIEW = { width: 1280, height: 720 };

export const PALETTE = {
  skyTop: '#2e3a6e',
  skyMid: '#e8824a',
  skyLow: '#f7b95c',
  sunCore: '#fff3c4',
  sunGlow: '#ffb347',
  seaDeep: '#1d4e6b',
  seaShallow: '#3f8ea8',
  seaGlitter: '#ffd98a',
  cliffRock: '#7a4a33',
  cliffRockDark: '#5d3626',
  cliffTop: '#8a6a3f',
  grass: '#7d8f3e',
  grassDark: '#6a7d33',
  forestFloor: '#4d5e28',
  sand: '#d9b078',
  road: '#3a3a40',
  roadEdge: '#e8e0cc',
  kerbRed: '#c23b2e',
  kerbWhite: '#f2ead8',
  lineWhite: '#e8e2d0',
  bronze: 'rgba(28, 20, 12, 0.82)',
  bronzeSolid: '#241a10',
  bronzeLine: 'rgba(255, 190, 90, 0.35)',
  amber: '#ffb347',
  amberBright: '#ffd98a',
  warmWhite: '#fff3dc',
  muted: '#d8b98a',
  danger: '#ff5a4d',
  heroAmber: '#ff9a1f',
};

export const CONFIG = {
  // The road: one closed loop, 140 segments of 20 units.
  segmentLength: 20,
  roadHalfWidth: 200, // world half-width of the asphalt (10x a segment, classic ratio)
  cameraHeight: 55,
  cameraDepth: 0.84, // ~ 1 / tan(fov/2)
  drawDistance: 150,
  playerZ: 120, // camera sits this far behind the player car, in world units
  laps: 3,
  maxSpeed: 62, // world units per second at full throttle on a straight
  accel: 26,
  brakeDecel: 48,
  offRoadDecel: 30,
  offRoadMaxSpeed: 26,
  centrifugal: 0.14,
  steerSpeed: 3.0,
  nosTopSpeedBonus: 24,
  nosAccelBonus: 30,
  nosDrain: 34,
  nosMinToFire: 25,
  slipstreamCharge: 16, // per second tucked behind a rival
  nearMissCharge: 22,
  wallLimit: 2.4, // |playerX| beyond this scrapes the wall
};

// The six-car field. The player drives the amber #7; the five rivals
// each have a pace factor, a driving style and a sprite colour.
export const DRIVERS = [
  { id: 'player', name: 'YOU', number: 7, color: '#ff9a1f', sprite: 'hero.webp', pace: 1.0, aggression: 0.5, isPlayer: true },
  { id: 'azure', name: 'AZURE', number: 12, color: '#3f7fd9', sprite: 'blue.webp', pace: 0.972, aggression: 0.55 },
  { id: 'solar', name: 'SOLAR', number: 23, color: '#f2c230', sprite: 'yellow.webp', pace: 0.962, aggression: 0.7 },
  { id: 'ivory', name: 'IVORY', number: 31, color: '#e8e4da', sprite: 'white.webp', pace: 0.952, aggression: 0.4 },
  { id: 'verde', name: 'VERDE', number: 44, color: '#3fae5a', sprite: 'green.webp', pace: 0.942, aggression: 0.6 },
  { id: 'onyx', name: 'ONYX', number: 88, color: '#2b2b30', sprite: 'black.webp', pace: 0.932, aggression: 0.8 },
];

// The circuit, piece by piece: [segments, curve, zone, hill]
// curve -6..6 (positive bends right), hill is a gentle elevation in
// world units. The pieces add up to one lap of 140 segments.
export const CIRCUIT_PIECES = [
  { segments: 22, curve: 0, zone: 'gantry', hill: 0 },
  { segments: 26, curve: 0.4, zone: 'sea', hill: 6 },
  { segments: 8, curve: 2.2, zone: 'cliff', hill: 26 },
  { segments: 10, curve: 5.2, zone: 'cliff', hill: 34 },
  { segments: 8, curve: 1.4, zone: 'cliff', hill: 10 },
  { segments: 16, curve: -3.0, zone: 'forest', hill: -8 },
  { segments: 14, curve: 3.2, zone: 'forest', hill: -14 },
  { segments: 12, curve: -2.4, zone: 'coast', hill: 4 },
  { segments: 12, curve: -0.8, zone: 'gantry', hill: 0 },
  { segments: 12, curve: 0, zone: 'gantry', hill: 0 },
];

// Scenery each zone shows beside the road. A zone paints its own
// ground, its own horizon and its own roadside props.
export const ZONES = {
  gantry: {
    label: 'START / FINISH STRAIGHT',
    ground: '#7d8f3e', groundDark: '#6a7d33',
    horizon: 'grandstand',
    props: ['palm', 'flag', 'grandstand'],
  },
  sea: {
    label: 'SEASIDE STRAIGHT',
    ground: '#d9b078', groundDark: '#c49a62',
    horizon: 'sea',
    props: ['palm', 'rock'],
  },
  cliff: {
    label: 'CLIFF HAIRPIN',
    ground: '#7a4a33', groundDark: '#5d3626',
    horizon: 'cliff',
    props: ['rock', 'pine'],
  },
  forest: {
    label: 'FOREST S-CURVES',
    ground: '#4d5e28', groundDark: '#3d4c1f',
    horizon: 'forest',
    props: ['pine', 'pine', 'rock'],
  },
  coast: {
    label: 'COASTAL SWEEP',
    ground: '#7d8f3e', groundDark: '#6a7d33',
    horizon: 'sea',
    props: ['palm', 'pine', 'rock'],
  },
};

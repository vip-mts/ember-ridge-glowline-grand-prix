// Ember Ridge — Glowline Grand Prix
// config.js — every tunable number, the car roster and the two track layouts.
// Nothing here reads the network or the disk; it is pure data for the game.

export const VIEW = { width: 1280, height: 720 };

// World units are pixels. A car is about 46 x 24 px. Speeds are px/s;
// the HUD shows km/h as speed * 0.9, so a 330 px/s top speed reads ~297 km/h.
export const PHYSICS = {
  topSpeedBase: 330, // px/s at full throttle, no boost
  boostTopMultiplier: 1.32,
  boostAccel: 340, // extra px/s^2 while boosting
  accelBase: 260, // px/s^2
  brakeForce: 520,
  reverseTop: 120,
  drag: 0.22, // 1/s, quadratic-ish drag folded into a linear term
  rollingDrag: 26,
  steerRate: 2.6, // rad/s at full lock, scaled by speed
  driftSteerRate: 3.4,
  grip: 5.2, // 1/s lateral-velocity damping on tarmac
  driftGrip: 1.6, // lateral damping while drifting
  offTrackDrag: 120, // extra px/s^2 drag on grass / gravel
  offTrackGrip: 3.0,
  wallMargin: 16, // px beyond the track edge before the wall bites
  glowCharge: 0.055, // boost meter per second while on the glowline
  driftCharge: 0.16, // boost meter per second while drifting
  gateCharge: 0.34, // boost meter gained by crossing a boost gate
  boostDrain: 0.45, // boost meter per second while boosting
  cornerSpeedK: 1477, // corner speed = sqrt(K / curvature)
  driftCurve: 0.02, // AI starts drifting above this curvature
};

// The six cars. Each has its own silhouette (length/width/spoiler), colour and
// handling numbers, so the field looks and drives differently.
export const CARS = [
  {
    id: 'ember-fox', name: 'Ember Fox', color: '#ff7a1a', dark: '#b34a00',
    length: 48, width: 24, spoiler: true,
    top: 330, accel: 262, grip: 1.0, boost: 1.0, style: 'balanced',
    blurb: 'Balanced all-rounder. Forgiving on the glowline.',
  },
  {
    id: 'cinder-hawk', name: 'Cinder Hawk', color: '#e53238', dark: '#8f1216',
    length: 52, width: 22, spoiler: true,
    top: 352, accel: 224, grip: 0.92, boost: 0.95, style: 'top speed',
    blurb: 'Fastest in a straight line, lazy out of slow corners.',
  },
  {
    id: 'glow-moth', name: 'Glow Moth', color: '#22d3ee', dark: '#0a7d92',
    length: 44, width: 22, spoiler: false,
    top: 306, accel: 304, grip: 1.16, boost: 1.05, style: 'agile',
    blurb: 'Darts through chicanes. Small, light, quick to recover.',
  },
  {
    id: 'ash-badger', name: 'Ash Badger', color: '#a1887f', dark: '#5d4037',
    length: 50, width: 27, spoiler: false,
    top: 318, accel: 242, grip: 1.06, boost: 1.18, style: 'boost heavy',
    blurb: 'Heavy hauler. Its boost meter fills fast and hits hard.',
  },
  {
    id: 'spark-lynx', name: 'Spark Lynx', color: '#ffd21a', dark: '#a67c00',
    length: 47, width: 23, spoiler: true,
    top: 322, accel: 272, grip: 0.86, boost: 1.08, style: 'drift',
    blurb: 'Born sideways. Holds long drifts and charges boost doing it.',
  },
  {
    id: 'pale-comet', name: 'Pale Comet', color: '#e8f4ff', dark: '#7d94a8',
    length: 49, width: 23, spoiler: true,
    top: 340, accel: 236, grip: 0.96, boost: 1.0, style: 'smooth',
    blurb: 'Silky and fast. Rewards clean lines and early braking.',
  },
];

// Two tracks. `points` are the closed Catmull-Rom control points of the
// centreline; the start line sits on the first straight, cars facing the
// start tangent. `brakeZones` are progress fractions (0..1) where the
// curvature peaks — chevron boards warn just before each one. `gates` are
// progress fractions of the cyan boost gates. `palette` tints each track.
export const TRACKS = [
  {
    id: 'ember-ridge', name: 'Ember Ridge', laps: 3,
    tagline: 'Hairpins, sweepers and a long back straight.',
    ground: '#171310', grass: '#1d2416', edge: '#ff5a1f', line: '#ff9a3d',
    points: [
      [300, 1400], [900, 1400], [1500, 1380], [2000, 1250],
      [2260, 1000], [2200, 640], [1900, 430], [1500, 500],
      [1300, 760], [1080, 900], [780, 850], [500, 950], [250, 1120], [120, 1360],
    ],
    brakeZones: [0.40, 0.64, 0.95],
    gates: [0.12, 0.35, 0.58, 0.82],
  },
  {
    id: 'cinder-loop', name: 'Cinder Loop', laps: 3,
    tagline: 'A fast loop with a kink and a late dive.',
    ground: '#12141a', grass: '#16211a', edge: '#22d3ee', line: '#7fe7ff',
    points: [
      [400, 1200], [1000, 1200], [1600, 1150], [2050, 950],
      [2160, 600], [1850, 340], [1300, 300], [900, 450],
      [600, 700], [380, 1000], [300, 1180],
    ],
    brakeZones: [0.49, 0.65, 0.93],
    gates: [0.15, 0.42, 0.70, 0.90],
  },
];

export const RACE = {
  laps: 3,
  countdownSeconds: 3,
  gridRows: 2, // two cars per row on the start grid
  gridRowGap: 90, // px between grid rows, back along the start tangent
  gridColGap: 46, // px between the two cars of a row
  rubberBandNear: 240, // m (px) of gap before rubber-banding bites
  rubberBandFar: 520,
  rubberBandSlow: 0.94, // rivals ahead of the player lose this much pace
  rubberBandFast: 1.07, // rivals behind the player gain this much pace
};

export const HUD = {
  speedFont: '700 44px system-ui, sans-serif',
  bigFont: '700 26px system-ui, sans-serif',
  midFont: '600 16px system-ui, sans-serif',
  smallFont: '500 13px system-ui, sans-serif',
};

// rivals.js — the five AI drivers. Each one chases a point ahead on the
// centreline, brakes for the corner speed the curvature allows, drifts when
// the bend is sharp enough, and rubber-bands: rivals ahead of the player
// ease off, rivals behind get a nudge, so the field stays close for a whole
// race instead of spreading out into a procession.

import { PHYSICS, RACE } from './config.js';
import { cornerSpeed } from './circuit.js';
import { speedAhead } from './physics.js';

// Give a car its driving brain: a personality (how early it brakes, how
// much it likes the racing line) plus a little per-driver jitter.
export function makeBrain(car, seed) {
  const rnd = mulberry32(seed);
  return {
    rnd,
    brakeEarly: 0.85 + rnd() * 0.3, // <1 brakes sooner, >1 brakes later
    lineOffset: (rnd() - 0.5) * 22, // preferred offset from the centreline
    wobble: rnd() * Math.PI * 2,
    aggression: 0.9 + rnd() * 0.2,
    boostTimer: 2 + rnd() * 6,
  };
}

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Work out what a rival wants to do this step. Returns the same input shape
// physics.stepCar takes: { steer, throttle, brake, boost, drift }.
export function driveRival(car, circuit, player, dt, raceTime) {
  const brain = car.ai;
  const n = circuit.samples.length;
  const fwd = Math.max(0, car.speed);

  // Look ahead further the faster we go, and aim at a point on our line.
  const lookSamples = Math.floor(6 + fwd * 0.055);
  const aimIdx = (car.sample + lookSamples) % n;
  const aim = circuit.samples[aimIdx];
  const wobble = Math.sin(raceTime * 0.7 + brain.wobble) * 4;
  const tx = aim.x + aim.nx * (brain.lineOffset + wobble);
  const ty = aim.y + aim.ny * (brain.lineOffset + wobble);

  // Steering: turn toward the aim point.
  const dx = tx - car.x;
  const dy = ty - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.heading;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: the slowest corner in the next stretch decides the pace.
  // Brake early by looking further ahead than the aim point.
  const ahead = speedAhead(car, circuit, Math.floor(lookSamples * 1.6));
  let target = Math.min(car.def.top, ahead * brain.brakeEarly * brain.aggression);

  // Rubber-banding against the player: keep the pack together.
  if (player && !player.finished) {
    const gap = player.totalDist - car.totalDist; // >0: player ahead
    if (gap > RACE.rubberBandNear) {
      target *= RACE.rubberBandFast; // rival behind: catch up
    } else if (gap < -RACE.rubberBandNear) {
      target *= RACE.rubberBandSlow; // rival ahead: wait up
    }
    if (gap > RACE.rubberBandFar) target *= 1.04;
    if (gap < -RACE.rubberBandFar) target *= 0.96;
  }

  // The sharpest bend just ahead decides whether to drift.
  const nearCurve = circuit.samples[(car.sample + Math.floor(lookSamples * 0.6)) % n].curve;
  const drift = nearCurve > PHYSICS.driftCurve && fwd > 190 && Math.abs(diff) > 0.22;

  // Boost on the straights, never into a corner.
  brain.boostTimer -= dt;
  const straightAhead = cornerSpeed(circuit.samples[(car.sample + 30) % n]) > 420;
  const boost = brain.boostTimer <= 0 && straightAhead && car.boost > 0.55 && fwd > 150;
  if (car.boosting && car.boost < 0.08) brain.boostTimer = 3 + brain.rnd() * 5;

  const brake = fwd > target + 12;
  return {
    steer,
    throttle: brake ? 0 : 1,
    brake,
    boost,
    drift,
  };
}

// A rival that has beached itself on a wall reverses out: if it is barely
// moving while asking for full throttle, back up and turn away from the wall.
export function stuckRecovery(car, input, dt) {
  car.ai.stuckTime = (car.ai.stuckTime ?? 0) + dt;
  const moving = Math.abs(car.speed) > 25;
  if (moving) {
    car.ai.stuckTime = 0;
    return input;
  }
  if (car.ai.stuckTime > 0.9) {
    return {
      steer: car.lateral > 0 ? -1 : 1,
      throttle: 0,
      brake: true, // reverse gear
      boost: false,
      drift: false,
    };
  }
  return input;
}

// physics.js — the arcade car model shared by the player and the rivals.
// A car is a point with a heading and a velocity vector: engine force pushes
// it forward, steering rotates the heading, and lateral grip bleeds off the
// sideways slide. Drifting lowers the grip and raises the steering rate so
// the car goes sideways on purpose. Walls scrape once per contact and a
// beached car can always drive back out.

import { PHYSICS, RACE } from './config.js';
import { HALF_WIDTH, cornerSpeed, nearestSample } from './circuit.js';

// Create a fresh car state on the start grid.
export function makeCar(def, circuit, gridSlot) {
  const start = circuit.samples[0];
  const row = Math.floor(gridSlot / RACE.gridRows);
  const col = gridSlot % RACE.gridRows;
  const back = row * RACE.gridRowGap + 60;
  const side = (col === 0 ? -1 : 1) * (RACE.gridColGap / 2);
  const x = start.x - start.tx * back + start.nx * side;
  const y = start.y - start.ty * back + start.ny * side;
  return {
    def,
    x, y,
    heading: Math.atan2(start.ty, start.tx),
    vx: 0, vy: 0,
    steer: 0, // -1..1, smoothed
    throttle: 0,
    brake: false,
    boosting: false,
    drifting: false,
    boost: 0.5, // meter 0..1, starts half full
    sample: 0,
    lateral: side,
    offTrack: false,
    wallTouch: false, // true while scraping, so the penalty fires once
    scrapeTime: 0,
    speed: 0, // forward speed px/s
    lap: 1,
    lapDist: 0, // distance travelled this lap, px
    totalDist: 0, // distance travelled over the whole race, px
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStart: 0, // race-clock time the current lap began
    bestLap: null,
    lastGate: -1,
    topSpeedSeen: 0,
    ai: null, // rivals get an AI brain in rivals.js
  };
}

// One fixed step of car dynamics. `input` is { steer, throttle, brake,
// boost, drift } with steer in -1..1. `dt` is seconds. `now` is the race
// clock, used only for lap timing by the caller.
export function stepCar(car, circuit, input, dt) {
  const def = car.def;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const px = -fy; // left perpendicular
  const py = fx;

  // --- steering, smoothed so the wheel does not snap ---
  const targetSteer = input.steer;
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 10);
  const fwdSpeed = car.vx * fx + car.vy * fy;
  // Some steering authority even at a crawl (a beached car must be able to
  // turn its wheels while reversing out), tapering off at high speed so
  // full lock does not spin the car at 300 km/h.
  const speedFactor = Math.max(0.15, Math.min(1, Math.abs(fwdSpeed) / 130));
  const highSpeedTaper = 1 - 0.4 * Math.min(1, Math.abs(fwdSpeed) / 330);
  const steerRate = (input.drift ? PHYSICS.driftSteerRate : PHYSICS.steerRate) * def.grip * highSpeedTaper;
  car.heading += car.steer * steerRate * speedFactor * dt * Math.sign(fwdSpeed >= 0 ? 1 : -1);

  // --- longitudinal forces ---
  const top = def.top * (input.boost && car.boost > 0.02 ? PHYSICS.boostTopMultiplier : 1);
  let accel = 0;
  if (input.throttle > 0 && fwdSpeed < top) {
    accel = def.accel * input.throttle;
    if (input.boost && car.boost > 0.02) accel += PHYSICS.boostAccel * def.boost;
  }
  if (input.brake) {
    if (fwdSpeed > 5) {
      accel -= PHYSICS.brakeForce; // braking while moving forward
    } else {
      accel -= def.accel * 0.85; // reverse gear from a standstill
    }
    if (fwdSpeed < -PHYSICS.reverseTop && accel < 0) accel = 0; // cap reverse
  }
  // drag: rolling + speed-proportional, heavier off the tarmac
  const drag = PHYSICS.rollingDrag + PHYSICS.drag * Math.abs(fwdSpeed) + (car.offTrack ? PHYSICS.offTrackDrag : 0);
  accel -= Math.sign(fwdSpeed) * Math.min(Math.abs(fwdSpeed) / Math.max(dt, 1e-6), drag);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  car.vx += nfx * accel * dt;
  car.vy += nfy * accel * dt;

  // --- lateral grip: bleed the sideways slide, less of it while drifting ---
  const npx = -nfy;
  const npy = nfx;
  const lat = car.vx * npx + car.vy * npy;
  const gripRate = (input.drift ? PHYSICS.driftGrip : PHYSICS.grip) * def.grip * (car.offTrack ? 0.6 : 1);
  const latAfter = lat * Math.max(0, 1 - gripRate * dt);
  const fwdAfter = car.vx * nfx + car.vy * nfy;
  car.vx = nfx * fwdAfter + npx * latAfter;
  car.vy = nfy * fwdAfter + npy * latAfter;

  // --- integrate ---
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // --- track position, off-track and walls ---
  const near = nearestSample(circuit, car.x, car.y, car.sample);
  car.sample = near.index;
  car.lateral = near.lateral;
  const absLat = Math.abs(car.lateral);
  car.offTrack = absLat > HALF_WIDTH;
  const wallAt = HALF_WIDTH + PHYSICS.wallMargin;
  if (absLat > wallAt) {
    const s = circuit.samples[near.index];
    const over = absLat - wallAt;
    const sign = car.lateral > 0 ? 1 : -1;
    // Push the car back inside the wall and kill the outward velocity.
    car.x -= s.nx * sign * over;
    car.y -= s.ny * sign * over;
    const outward = car.vx * s.nx * sign + car.vy * s.ny * sign;
    if (outward > 0) {
      car.vx -= s.nx * sign * outward * 0.9;
      car.vy -= s.ny * sign * outward * 0.9;
    }
    if (!car.wallTouch) {
      // Scrape penalty: once per contact, not every step.
      car.vx *= 0.94;
      car.vy *= 0.94;
      car.scrapeTime = 0.35;
      car.wallTouch = true;
    }
  } else {
    car.wallTouch = false;
  }
  if (car.scrapeTime > 0) car.scrapeTime -= dt;

  // --- boost meter: glowline, drift and gates charge it; boosting drains it ---
  car.boosting = Boolean(input.boost && car.boost > 0.02 && fwdSpeed > 40);
  if (car.boosting) car.boost = Math.max(0, car.boost - PHYSICS.boostDrain * dt);
  if (Math.abs(car.lateral) < 20 && fwdSpeed > 60) {
    car.boost = Math.min(1, car.boost + PHYSICS.glowCharge * dt);
  }
  car.drifting = Boolean(input.drift && Math.abs(fwdSpeed) > 120 && Math.abs(latAfter) > 26);
  if (car.drifting) {
    car.boost = Math.min(1, car.boost + PHYSICS.driftCharge * dt);
  }

  // --- bookkeeping ---
  car.speed = car.vx * nfx + car.vy * nfy;
  car.topSpeedSeen = Math.max(car.topSpeedSeen, Math.abs(car.speed));
  return car;
}

// Advance a car's lap/distance bookkeeping from its sample index. Returns
// 'lap' when a lap line was crossed, 'finish' when the race distance is done.
export function trackProgress(car, circuit, prevSample, laps) {
  const n = circuit.samples.length;
  let delta = car.sample - prevSample;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  const stepDist = (delta / n) * circuit.length;
  if (stepDist > 0) {
    car.lapDist += stepDist;
    car.totalDist += stepDist;
  }
  if (car.lapDist >= circuit.length) {
    car.lapDist -= circuit.length;
    car.lap += 1;
    return car.lap > laps ? 'finish' : 'lap';
  }
  return null;
}

// Corner speed limit at a sample some distance ahead of the car.
export function speedAhead(car, circuit, lookaheadSamples) {
  const n = circuit.samples.length;
  let worst = Infinity;
  for (let i = 1; i <= lookaheadSamples; i++) {
    const s = circuit.samples[(car.sample + i) % n];
    worst = Math.min(worst, cornerSpeed(s));
  }
  return worst;
}

export function kmh(car) {
  return Math.round(Math.abs(car.speed) * 0.9);
}

// scenes.js — staged, deterministic setups for the entry's screenshots.
// Each scene puts the race in a fixed state and steps it forward a fixed
// number of fixed-size steps (dt = 1/60, seeded randomness only), then the
// frame is rendered once and frozen — so the same scene renders the same
// pixels on every run. Scenes are chosen with ?scene=cover|race|drift|finish.
//
//   cover  — the start grid, two countdown lights lit, LAP 1/3, minimap
//   race   — lap 2/3 at ~290 km/h, braking for the chevrons at Ember Ridge
//   drift  — mid-drift through the hairpin, smoke behind the car
//   finish — the results table, player P2, rivals on projected gaps

import { TRACKS } from './config.js';
import { newRace, startCountdown, finishRace, stepRace } from './race.js';

const DT = 1 / 60;

// Place a car exactly on a sample, facing the sample tangent, at a speed.
function placeOnTrack(car, circuit, sampleIndex, speed, lateral = 0) {
  const s = circuit.samples[sampleIndex];
  car.sample = sampleIndex;
  car.x = s.x + s.nx * lateral;
  car.y = s.y + s.ny * lateral;
  car.heading = Math.atan2(s.ty, s.tx);
  car.vx = s.tx * speed;
  car.vy = s.ty * speed;
  car.lateral = lateral;
  car.speed = speed;
}

// The cover: countdown, two lights lit, cars on the grid, camera pulled
// back so the track's shape reads in one screenshot.
export function stageCover() {
  const race = newRace(TRACKS[0], 0);
  startCountdown(race);
  race.countdown = 0.7; // two of three lights lit
  race.countdownShown = 1;
  race.camera.zoom = 0.55;
  const s = race.circuit.samples[0];
  race.camera.x = s.x + s.tx * 260;
  race.camera.y = s.y + s.ty * 120;
  return { race, steps: 0, input: null };
}

// Lap 2, flat out toward the first brake zone, rivals close around.
export function stageRace() {
  const race = newRace(TRACKS[0], 0);
  race.state = 'racing';
  race.clock = 52.4;
  const circuit = race.circuit;
  const lapLen = circuit.length;
  const player = race.player;
  placeOnTrack(player, circuit, 258, 322, -8);
  player.lap = 2;
  // lapDist is distance within the current lap only; totalDist is cumulative.
  player.lapDist = (258 / 720) * lapLen;
  player.totalDist = lapLen + player.lapDist;
  player.lapStart = 52.4 - 18.2;
  player.bestLap = 44.812;
  player.boost = 0.62;
  // Rivals: two just ahead, two just behind, one alongside.
  const rivalSpots = [
    { sample: 296, speed: 318, lateral: 14 },
    { sample: 278, speed: 312, lateral: -18 },
    { sample: 240, speed: 326, lateral: 6 },
    { sample: 218, speed: 330, lateral: -10 },
    { sample: 188, speed: 334, lateral: 20 },
  ];
  race.cars.slice(1).forEach((car, i) => {
    const spot = rivalSpots[i];
    placeOnTrack(car, circuit, spot.sample, spot.speed, spot.lateral);
    car.lap = 2;
    car.lapDist = (spot.sample / 720) * lapLen;
    car.totalDist = lapLen + car.lapDist;
    car.lapStart = 52.4 - 19.1 - i * 0.7;
    car.bestLap = 45.1 + i * 0.4;
    car.boost = 0.4 + i * 0.08;
  });
  race.camera.zoom = 0.9;
  race.camera.x = player.x;
  race.camera.y = player.y;
  return {
    race,
    steps: 24,
    input: { steer: 0, throttle: 1, brake: false, boost: false, drift: false },
  };
}

// Mid-drift through the hairpin: car sideways, smoke already in the air.
export function stageDrift() {
  const race = newRace(TRACKS[0], 0);
  race.state = 'racing';
  race.clock = 71.8;
  const circuit = race.circuit;
  const lapLen = circuit.length;
  const player = race.player;
  placeOnTrack(player, circuit, 445, 236, 10);
  player.heading += 0.42; // already rotated into the slide
  player.lap = 2;
  player.lapDist = (445 / 720) * lapLen;
  player.totalDist = lapLen + player.lapDist;
  player.lapStart = 71.8 - 24.6;
  player.bestLap = 44.812;
  player.boost = 0.81;
  // A rival just behind, also drifting, for depth.
  const rival = race.cars[1];
  placeOnTrack(rival, circuit, 428, 228, -16);
  rival.heading += 0.3;
  rival.lap = 2;
  rival.lapDist = (428 / 720) * lapLen;
  rival.totalDist = lapLen + rival.lapDist;
  rival.bestLap = 45.9;
  race.camera.zoom = 1.0;
  race.camera.x = player.x;
  race.camera.y = player.y;
  return {
    race,
    steps: 30,
    input: { steer: -0.85, throttle: 1, brake: false, boost: false, drift: true },
  };
}

// The finish: player P2, the winner ahead on time, the rest on projected
// gaps from the distance they still had to cover.
export function stageFinish() {
  const race = newRace(TRACKS[0], 0);
  race.state = 'racing';
  race.clock = 148.321;
  const circuit = race.circuit;
  const lapLen = circuit.length;
  const total = lapLen * 3;
  const player = race.player;
  player.finished = true;
  player.finishTime = 148.321;
  player.totalDist = total;
  player.lap = 4;
  player.bestLap = 44.812;
  player.topSpeedSeen = 372;
  // Winner: Cinder Hawk, 1.162s up the road.
  const winner = race.cars[1];
  winner.finished = true;
  winner.finishTime = 147.159;
  winner.totalDist = total;
  winner.lap = 4;
  winner.bestLap = 44.201;
  winner.topSpeedSeen = 381;
  // The rest: still out, 92–98% of the race done, carrying speed.
  const rest = [
    { dist: 0.985, speed: 296, best: 45.402, top: 368 },
    { dist: 0.972, speed: 288, best: 45.918, top: 361 },
    { dist: 0.951, speed: 281, best: 46.533, top: 355 },
    { dist: 0.933, speed: 274, best: 47.104, top: 349 },
  ];
  race.cars.slice(2).forEach((car, i) => {
    const r = rest[i];
    car.totalDist = total * r.dist;
    car.lapDist = car.totalDist - lapLen * 2;
    car.lap = 3;
    car.speed = r.speed;
    car.bestLap = r.best;
    car.topSpeedSeen = r.top / 0.9;
  });
  race.camera.zoom = 0.8;
  finishRace(race);
  return { race, steps: 0, input: null };
}

export function stageScene(name) {
  switch (name) {
    case 'cover': return stageCover();
    case 'race': return stageRace();
    case 'drift': return stageDrift();
    case 'finish': return stageFinish();
    default: return null;
  }
}

// Run a staged scene's fixed steps (the same input every step) and leave
// the race frozen on its final frame.
export function runStaged(staged) {
  const { race, steps, input } = staged;
  for (let i = 0; i < steps; i++) {
    if (race.state === 'racing') stepRace(race, input, DT);
  }
  return race;
}

export function repositionForScene(race) {
  // After fixed steps the camera follows the player; keep it there.
  race.camera.x = race.player.x;
  race.camera.y = race.player.y;
}

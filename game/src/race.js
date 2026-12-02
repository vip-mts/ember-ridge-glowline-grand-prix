// race.js — the race itself: title, countdown, racing, paused, results.
// Owns the race clock (which only runs once the lights go out — lap times
// never include the countdown), lap counting, positions, boost-gate
// crossings and the results table with projected gaps for cars still out.

import { CARS, RACE } from './config.js';
import { buildCircuit } from './circuit.js';
import { makeCar, stepCar, trackProgress } from './physics.js';
import { driveRival, makeBrain, stuckRecovery } from './rivals.js';
import { makeParticles, updateParticles, burst, addSkid } from './particles.js';

export const STATES = ['title', 'countdown', 'racing', 'paused', 'results'];

// Build a fresh race on a track definition. `playerCarIndex` picks the
// player's car from the roster; the other five become rivals.
export function newRace(trackDef, playerCarIndex = 0, seed = 20261202) {
  const circuit = buildCircuit(trackDef);
  const cars = [];
  const order = [playerCarIndex, ...CARS.map((c, i) => i).filter((i) => i !== playerCarIndex)];
  order.forEach((carIndex, slot) => {
    const car = makeCar(CARS[carIndex], circuit, slot);
    if (slot !== 0) car.ai = makeBrain(car, seed + slot * 7919);
    cars.push(car);
  });
  return {
    trackDef,
    circuit,
    cars,
    player: cars[0],
    state: 'title',
    countdown: RACE.countdownSeconds,
    countdownShown: 3,
    clock: 0, // race clock: starts at GO, never counts the countdown
    raceTime: 0,
    pausedFrom: null,
    finishOrder: [],
    results: null,
    particles: makeParticles(seed),
    camera: { x: circuit.samples[0].x, y: circuit.samples[0].y, zoom: 1 },
    events: [], // short-lived notices: "BOOST GATE +34%", "LAP 2/3" ...
    lapNotices: [],
    seed,
  };
}

export function startCountdown(race) {
  race.state = 'countdown';
  race.countdown = RACE.countdownSeconds;
  race.countdownShown = 3;
  race.clock = 0;
  race.raceTime = 0;
  for (const car of race.cars) {
    car.lapStart = 0;
    car.lapTimes = [];
    car.bestLap = null;
  }
}

export function togglePause(race) {
  if (race.state === 'racing') {
    race.pausedFrom = 'racing';
    race.state = 'paused';
  } else if (race.state === 'paused') {
    race.state = race.pausedFrom || 'racing';
  }
}

// One fixed step. `playerInput` is the keyboard/mouse input for the player.
// `dt` is seconds (fixed 1/60 in play, fixed in staged scenes too).
export function stepRace(race, playerInput, dt) {
  if (race.state === 'countdown') {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown);
    if (shown !== race.countdownShown && shown > 0) {
      race.countdownShown = shown;
      pushEvent(race, `LIGHT ${shown}`);
    }
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.clock = 0;
      pushEvent(race, 'GO!');
    }
    // Cars sit on the grid, engines revving, wheels still.
    updateParticles(race.particles, dt);
    return;
  }
  if (race.state !== 'racing') {
    updateParticles(race.particles, dt);
    return;
  }

  race.clock += dt;
  race.raceTime = race.clock;

  for (const car of race.cars) {
    if (car.finished) continue;
    const prevSample = car.sample;
    let input;
    if (car === race.player) {
      input = playerInput;
    } else {
      input = driveRival(car, race.circuit, race.player, dt, race.clock);
      input = stuckRecovery(car, input, dt);
    }
    stepCar(car, race.circuit, input, dt);
    crossGates(car, race, prevSample);
    const crossed = trackProgress(car, race.circuit, prevSample, RACE.laps);
    if (crossed === 'lap') {
      const lapTime = race.clock - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = race.clock;
      if (car === race.player) pushEvent(race, `LAP ${Math.min(car.lap, RACE.laps)}/${RACE.laps}`);
    } else if (crossed === 'finish') {
      const lapTime = race.clock - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.finished = true;
      car.finishTime = race.clock;
      race.finishOrder.push(car);
      if (car === race.player) finishRace(race);
    }
    // Skid marks + drift smoke while the tyres are sliding.
    if (car.drifting) {
      addSkid(race.particles, car);
      burst(race.particles, 'smoke', car.x, car.y, 1);
    }
    if (car.scrapeTime > 0) {
      burst(race.particles, 'spark', car.x, car.y, 2);
    }
    if (car.boosting) {
      burst(race.particles, 'ember', car.x, car.y, 1);
    }
  }

  updateParticles(race.particles, dt);
  for (const e of race.events) e.life -= dt;
  race.events = race.events.filter((e) => e.life > 0);

  // Ease the camera toward the player.
  const cam = race.camera;
  const wantZoom = race.player.speed > 260 ? 0.82 : 1.0;
  cam.zoom += (wantZoom - cam.zoom) * Math.min(1, dt * 2);
  cam.x += (race.player.x - cam.x) * Math.min(1, dt * 6);
  cam.y += (race.player.y - cam.y) * Math.min(1, dt * 6);
}

// A boost gate is crossed when the car's sample index steps over the gate's
// sample between two steps — so it fires once per lap, every lap.
function crossGates(car, race, prevSample) {
  const n = race.circuit.samples.length;
  for (let g = 0; g < race.circuit.gates.length; g++) {
    const gateSample = race.circuit.gates[g];
    const stepped = (car.sample - prevSample + n) % n;
    const crossed = stepped > 0 && stepped < n / 2
      && ((gateSample - prevSample + n) % n) <= stepped
      && ((gateSample - prevSample + n) % n) > 0;
    if (crossed) {
      const beforeBoost = car.boost;
      car.boost = Math.min(1, car.boost + 0.34);
      if (car === race.player && car.boost > beforeBoost) {
        pushEvent(race, 'BOOST GATE +34%');
      }
      burst(race.particles, 'ember', car.x, car.y, 6);
    }
  }
}

// Positions, best first, by total distance travelled.
export function standings(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
}

export function playerPosition(race) {
  return standings(race).indexOf(race.player) + 1;
}

// When the player finishes, the race is over: build the results table.
// Rivals still out get projected gaps from the distance they have left
// divided by the speed they are carrying — nobody shows as DNF.
export function finishRace(race) {
  race.state = 'results';
  // Gaps are measured against the winner (first finisher), never the player.
  const winnerTime = Math.min(
    ...race.cars.filter((c) => c.finished).map((c) => c.finishTime),
  );
  const rows = standings(race).map((car, i) => {
    let gap;
    if (i === 0) {
      gap = 0;
    } else if (car.finished) {
      gap = car.finishTime - winnerTime;
    } else {
      const left = race.circuit.length * RACE.laps - car.totalDist;
      const pace = Math.max(120, Math.abs(car.speed));
      gap = race.clock + left / pace - winnerTime;
    }
    return {
      pos: i + 1,
      name: car.def.name,
      color: car.def.color,
      isPlayer: car === race.player,
      time: car.finished ? car.finishTime : null,
      gap,
      bestLap: car.bestLap,
      topSpeed: Math.round(Math.abs(car.topSpeedSeen) * 0.9),
    };
  });
  race.results = {
    rows,
    playerPos: rows.findIndex((r) => r.isPlayer) + 1,
    playerTime: race.player.finishTime,
    totalTime: race.clock,
  };
}

function pushEvent(race, text) {
  race.events.push({ text, life: 1.6 });
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export function formatGap(seconds) {
  if (seconds === 0) return '—';
  return `+${seconds.toFixed(3)}s`;
}

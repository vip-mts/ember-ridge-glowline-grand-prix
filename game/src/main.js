// main.js — boots the game: canvas, input, audio, the race, and the frame
// loop. Screens: title → countdown → racing → paused → results. A
// ?scene=cover|race|drift|finish query stages a frozen, deterministic frame
// for screenshots instead of starting the live game.

import { TRACKS } from './config.js';
import { newRace, startCountdown, stepRace, togglePause } from './race.js';
import { driveRival, makeBrain } from './rivals.js';
import { drawWorld } from './render.js';
import { drawHud, drawTitle, drawPaused, drawResults, titleHitBoxes } from './hud.js';
import { makeInput, attachInput, drivingInput, consume, endFrame } from './input.js';
import { makeAudio, unlockAudio, updateAudio, setMuted, beepCountdown, beepGo, beepFinish } from './audio.js';
import { stageScene, runStaged } from './scenes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const sceneName = params.get('scene');
const seedParam = Number(params.get('seed') || 20261202);
// ?autopilot=1 lets the AI drive the player's car too — for play-testing
// full races without a human at the keyboard, and as an attract mode.
const autopilot = params.get('autopilot') === '1';

const input = makeInput();
attachInput(input, canvas);
const audio = makeAudio();

let selectedTrack = 0;
let selectedCar = 0;
let race = newRace(TRACKS[selectedTrack], selectedCar, seedParam);
let sceneMode = false;
let lastLight = 3;

function resize() {
  const dpr = 1; // fixed device pixel ratio: screenshots stay deterministic
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', resize);
resize();

function view() {
  return { w: canvas.width, h: canvas.height };
}

// ---- scene mode: stage, step fixed, render once, freeze ------------------
if (sceneName) {
  sceneMode = true;
  const staged = stageScene(sceneName);
  if (staged) {
    race = staged.race;
    runStaged(staged);
    // Keep the camera on the player after the fixed steps.
    race.camera.x = race.player.x;
    race.camera.y = race.player.y;
    if (sceneName === 'cover') {
      const s = race.circuit.samples[0];
      race.camera.x = s.x + s.tx * 260;
      race.camera.y = s.y + s.ty * 120;
      race.camera.zoom = 0.55;
    }
    renderFrame();
    window.__ember = { ready: true, scene: sceneName, race };
  }
}

function renderFrame() {
  const v = view();
  drawWorld(ctx, race, v);
  if (race.state === 'title') {
    drawTitle(ctx, race, v, selectedCar, selectedTrack);
  } else if (race.state === 'paused') {
    drawHud(ctx, race, v);
    drawPaused(ctx, v);
  } else if (race.state === 'results') {
    drawHud(ctx, race, v);
    drawResults(ctx, race, v);
  } else {
    drawHud(ctx, race, v);
  }
}

// ---- live game ------------------------------------------------------------
function rebuildRace() {
  race = newRace(TRACKS[selectedTrack], selectedCar, seedParam);
  lastLight = 3;
}

function handleTitleClick() {
  if (!input.mouse.clicked) return;
  const v = view();
  for (const box of titleHitBoxes(v, selectedCar, selectedTrack)) {
    if (input.mouse.x >= box.x && input.mouse.x <= box.x + box.w
      && input.mouse.y >= box.y && input.mouse.y <= box.y + box.h) {
      if (box.kind === 'track') {
        selectedTrack = box.index;
        rebuildRace();
      } else if (box.kind === 'car') {
        selectedCar = box.index;
        rebuildRace();
      } else if (box.kind === 'start') {
        unlockAudio(audio);
        startCountdown(race);
      }
      return;
    }
  }
}

function handleKeys() {
  if (consume(input, 'mute')) {
    setMuted(audio, !audio.muted);
  }
  if (race.state === 'title') {
    if (consume(input, 'enter')) {
      unlockAudio(audio);
      startCountdown(race);
      return; // starting the race wins: a track key in the same frame
    }         // must not rebuild the race back to the title screen.
    if (consume(input, 'track1')) { selectedTrack = 0; rebuildRace(); }
    if (consume(input, 'track2')) { selectedTrack = 1; rebuildRace(); }
    return;
  }
  if (race.state === 'results') {
    if (consume(input, 'enter') || consume(input, 'restart')) {
      rebuildRace();
      return; // same: no track switch in the restart frame.
    }
    if (consume(input, 'track1')) { selectedTrack = 0; rebuildRace(); }
    if (consume(input, 'track2')) { selectedTrack = 1; rebuildRace(); }
    return;
  }
  if (consume(input, 'pause')) togglePause(race);
  if (consume(input, 'restart')) rebuildRace();
}

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  if (sceneMode) return; // staged frame is already drawn and frozen
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25; // tab was in the background; don't spiral

  handleTitleClick();
  handleKeys();
  unlockAudio(audio);

  // Countdown beeps on light changes.
  if (race.state === 'countdown' && race.countdownShown !== lastLight) {
    lastLight = race.countdownShown;
    if (lastLight > 0) beepCountdown(audio, lastLight);
  }
  if (race.state === 'racing' && lastLight !== 0) {
    lastLight = 0;
    beepGo(audio);
  }

  accumulator += dt;
  while (accumulator >= STEP) {
    if (race.state === 'countdown' || race.state === 'racing') {
      const wasRacing = race.state === 'racing';
      let playerInput = drivingInput(input);
      if (autopilot) {
        if (!race.player.ai) race.player.ai = makeBrain(race.player, seedParam + 3);
        playerInput = driveRival(race.player, race.circuit, null, STEP, race.clock);
      }
      stepRace(race, playerInput, STEP);
      if (!wasRacing && race.state === 'racing') beepGo(audio);
      if (race.state === 'results') beepFinish(audio);
    }
    accumulator -= STEP;
  }
  updateAudio(audio, race.player, race.state);
  renderFrame();
  endFrame(input);
}

if (!sceneMode) {
  requestAnimationFrame(frame);
}

// Debug hook for play-testing: state, speed, lap, position, errors.
window.__ember = {
  ready: true,
  scene: sceneName,
  get race() { return race; },
  get state() { return race.state; },
  get speedKmh() { return Math.round(Math.abs(race.player.speed) * 0.9); },
  get lap() { return race.player.lap; },
  get clock() { return race.clock; },
};

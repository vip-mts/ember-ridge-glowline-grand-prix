// input.js — keyboard + mouse, in one place. Keys are tracked as a set so
// holding several at once works (steer + boost + drift). Mouse clicks are
// tested against the title screen's hit boxes. The game never reads the
// pointer anywhere else.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'boost',
  ShiftLeft: 'drift', ShiftRight: 'drift',
  Enter: 'enter',
  KeyR: 'restart',
  KeyP: 'pause',
  KeyM: 'mute',
  Digit1: 'track1',
  Digit2: 'track2',
};

export function makeInput() {
  return {
    keys: new Set(),
    pressed: new Set(), // edge-triggered keys, consumed once per frame
    mouse: { x: 0, y: 0, clicked: false },
  };
}

export function attachInput(input, element) {
  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (!name) return;
    e.preventDefault();
    if (!e.repeat) input.pressed.add(name);
    input.keys.add(name);
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (name) input.keys.delete(name);
  });
  window.addEventListener('blur', () => input.keys.clear());
  element.addEventListener('pointerdown', (e) => {
    const rect = element.getBoundingClientRect();
    input.mouse.x = e.clientX - rect.left;
    input.mouse.y = e.clientY - rect.top;
    input.mouse.clicked = true;
  });
}

// The driving input for the player car this frame.
export function drivingInput(input) {
  const steer = (input.keys.has('right') ? 1 : 0) - (input.keys.has('left') ? 1 : 0);
  return {
    steer,
    throttle: input.keys.has('up') ? 1 : 0,
    brake: input.keys.has('down'),
    boost: input.keys.has('boost'),
    drift: input.keys.has('drift'),
  };
}

// Consume one edge-triggered key if it was pressed since last frame.
export function consume(input, name) {
  if (input.pressed.has(name)) {
    input.pressed.delete(name);
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}

// input.js — Aurora Skies: keyboard, mouse and touch.
// One job: turn physical input into the steering shape the flight model
// eats ({ pitch: -1..1, roll: -1..1, throttleDelta: -1..1 }) and report
// menu keys (mission select, start, pause, mute, restart).

export function createInput() {
  return {
    keys: new Set(),
    mouseX: 0, mouseY: 0, mouseActive: false,
    touchX: 0, touchY: 0, touchActive: false,
    wheelDelta: 0,
    pressed: [], // one-shot keys consumed by the game loop
  };
}

export function bindInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) input.pressed.push(e.key);
    input.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) / r.width;
    input.mouseY = (e.clientY - r.top) / r.height;
    input.mouseActive = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) / r.width;
    input.mouseY = (e.clientY - r.top) / r.height;
    input.mouseActive = true;
    input.touchActive = true;
    input.touchX = input.mouseX;
    input.touchY = input.mouseY;
  });
  canvas.addEventListener('pointerup', () => { input.touchActive = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.wheelDelta += e.deltaY;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function readSteering(input) {
  const k = input.keys;
  let pitch = 0, roll = 0, throttleDelta = 0;
  if (k.has('ArrowUp')) pitch += 1;
  if (k.has('ArrowDown')) pitch -= 1;
  if (k.has('ArrowLeft')) roll -= 1;
  if (k.has('ArrowRight')) roll += 1;
  if (k.has('w') || k.has('W')) throttleDelta += 1;
  if (k.has('s') || k.has('S')) throttleDelta -= 1;
  // Mouse / touch steering: the plane follows the pointer, gently.
  if (input.mouseActive && !k.has('ArrowLeft') && !k.has('ArrowRight') && !k.has('ArrowUp') && !k.has('ArrowDown')) {
    const dx = input.mouseX - 0.5;
    const dy = input.mouseY - 0.5;
    if (Math.abs(dx) > 0.04) roll += Math.max(-1, Math.min(1, dx * 2.4));
    if (Math.abs(dy) > 0.04) pitch += Math.max(-1, Math.min(1, -dy * 2.4));
  }
  if (input.wheelDelta !== 0) {
    throttleDelta += input.wheelDelta > 0 ? -0.6 : 0.6;
    input.wheelDelta = 0;
  }
  return { pitch: clamp1(pitch), roll: clamp1(roll), throttleDelta: clamp1(throttleDelta) };
}

function clamp1(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

// Drain the one-shot key presses since the last frame.
export function takePressed(input) {
  const out = input.pressed;
  input.pressed = [];
  return out;
}

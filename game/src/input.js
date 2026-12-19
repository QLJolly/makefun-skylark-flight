// Keyboard + mouse steering. Mouse offset from centre banks and pitches.
export function createInput(canvas) {
  const keys = new Set();
  const input = { pitch: 0, roll: 0, throttleUp: false, throttleDown: false, mouseActive: false };
  const pressed = new Set();
  let mx = 0, my = 0, mouseSeen = 0;

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mx = ((e.clientX - r.left) / r.width) * 2 - 1;
    my = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouseSeen = performance.now();
  });
  canvas.addEventListener('pointerdown', () => pressed.add('Pointer'));

  input.update = () => {
    let pitch = 0, roll = 0;
    if (keys.has('ArrowUp')) pitch -= 1;        // push: nose down
    if (keys.has('ArrowDown')) pitch += 1;      // pull: nose up
    if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
    // W/S are throttle; gentle pitch trim on R/F for keyboard-only pilots.
    if (keys.has('KeyR')) pitch += 0.7;
    if (keys.has('KeyF')) pitch -= 0.7;
    input.mouseActive = performance.now() - mouseSeen < 4000 && Math.hypot(mx, my) > 0.08;
    if (input.mouseActive && pitch === 0 && roll === 0) {
      roll = Math.max(-1, Math.min(1, mx * 1.5));
      pitch = Math.max(-1, Math.min(1, -my * 1.3));
    }
    input.pitch = pitch;
    input.roll = roll;
    input.throttleUp = keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    input.throttleDown = keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight');
  };
  input.consume = (code) => { const had = pressed.has(code); pressed.delete(code); return had; };
  input.clearPressed = () => pressed.clear();
  return input;
}

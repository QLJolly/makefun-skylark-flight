// Skylark Run — Aurora Courier: game loop, shot states, wiring.
import { newPlane, stepFlight } from './flight-model.js';
import { newMission, stepMission } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawScene, W, H } from './render.js';
import { drawAircraft } from './aircraft.js';
import { drawHud, drawStartScreen, drawHelp, drawDebrief } from './hud.js';
import { clamp } from './world.js';

const canvas = document.getElementById('game');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  plane: newPlane(), mission: newMission(), t: 0, dayPhase: 0.18,
  started: false, paused: false, help: false, shot: !!shot, camDist: 46,
  planeScale: 1.0, stallBeep: 0,
};

function reset() {
  state.plane = newPlane();
  state.mission = newMission();
  state.dayPhase = 0.18;
  state.paused = false;
  state.help = false;
}

// Deterministic screenshot states: seeded scene, fixed pose, full HUD.
function applyShot(n) {
  const p = state.plane, m = state.mission;
  state.started = true;
  state.t = 12.4;
  if (n === 1) {           // Cover: banking over the valley toward Valley Gate.
    Object.assign(p, { x: -300, y: 272, z: -920, heading: 0.28, pitch: 0.04, roll: -0.40,
      speed: 69, throttle: 0.78, fuel: 92, gear: false });
    m.ringIndex = 0; m.score = 0; m.time = 24;
    state.dayPhase = 0.16; state.camDist = 46; state.planeScale = 1.02;
  } else if (n === 2) {    // Low pass over the town and river bend.
    Object.assign(p, { x: 210, y: 252, z: -210, heading: 0.66, pitch: 0.02, roll: 0.36,
      speed: 74, throttle: 0.84, fuel: 76, gear: false });
    m.ringIndex = 1; m.ringsHit = 1; m.score = 940; m.time = 71;
    m.message = 'Valley Gate delivered! Next: Town Overlook'; m.messageTimer = 4;
    state.dayPhase = 0.38; state.camDist = 40; state.planeScale = 1.14;
  } else if (n === 3) {    // Dusk final approach to the lit strip, gear down.
    Object.assign(p, { x: -34, y: 104, z: -780, heading: 0.04, pitch: -0.05, roll: 0.08,
      speed: 47, throttle: 0.42, fuel: 41, gear: true });
    m.phase = 'land'; m.ringIndex = 6; m.ringsHit = 6; m.score = 5840; m.time = 196;
    state.dayPhase = 0.93; state.camDist = 44; state.planeScale = 1.0;
  } else if (n === 4) {    // Debrief over the lake at golden hour.
    Object.assign(p, { x: -760, y: 340, z: 620, heading: -0.55, pitch: 0.08, roll: -0.34,
      speed: 63, throttle: 0.66, fuel: 58, damage: 8, gear: false });
    m.phase = 'done'; m.ringIndex = 6; m.ringsHit = 6; m.time = 214;
    m.debrief = { ringScore: 5840, landing: 1200, timeBonus: 1116, fuelBonus: 522, hullBonus: 644, total: 9322 };
    m.score = 9322;
    state.dayPhase = 0.80; state.camDist = 48; state.planeScale = 1.0;
  }
  p.propAngle = 0.7;
  p.vspeed = Math.sin(p.pitch) * p.speed;
}
if (shot) applyShot(Number(shot));

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (shot) { render(); return; }   // frozen, reproducible frame
  state.t += dt;

  if (!state.started) {
    // Attract mode: gentle autopilot circle behind the start panel.
    const p = state.plane;
    p.heading += dt * 0.07;
    p.roll = -0.28; p.pitch = 0.02; p.speed = 64; p.throttle = 0.7;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y += (300 - p.y) * dt * 0.4;
    p.propAngle += dt * 44;
    if (input.consume('Enter') || input.consume('Space') || input.consume('Pointer')) {
      reset(); state.started = true; audio.start();
    }
    render();
    drawStartScreen(ctx, state.t);
    return;
  }

  if (input.consume('KeyP') || input.consume('Escape')) state.paused = !state.paused;
  if (input.consume('KeyH')) state.help = !state.help;
  if (input.consume('KeyM')) audio.toggleMute();
  if (input.consume('KeyG') && !state.paused) state.plane.gear = !state.plane.gear;
  const finished = state.mission.phase === 'done';
  if (finished && (input.consume('Enter') || input.consume('Pointer'))) {
    reset(); state.started = true; audio.start();
  }
  input.clearPressed();

  if (!state.paused && !state.help) {
    input.update();
    const events = [];
    stepFlight(state.plane, input, dt, events);
    stepMission(state.mission, state.plane, dt, events);
    // Golden hour creeps in over a long flight.
    state.dayPhase = clamp(0.18 + state.mission.time / 900, 0.18, 0.94);
    if (events.includes('ring')) audio.ring();
    if (events.includes('hard-landing') || events.includes('crashed')) audio.thud();
    if (events.includes('debrief')) audio.fanfare();
    if (state.plane.stalled && state.t - state.stallBeep > 0.55) {
      state.stallBeep = state.t; audio.stall();
    }
    audio.update(state.plane);
  }
  render();
  if (state.help) drawHelp(ctx);
}

function render() {
  const cam = drawScene(ctx, state);
  const p = state.plane;
  drawAircraft(ctx, W / 2, H / 2 + 118, state.planeScale, p.roll, p.pitch, state.t, {
    gear: p.gear, throttle: p.throttle, speed: p.speed, propAngle: p.propAngle,
  });
  if (state.started) drawHud(ctx, state, cam);
  if (state.mission.phase === 'done' && state.mission.debrief) drawDebrief(ctx, state);
}

requestAnimationFrame(frame);

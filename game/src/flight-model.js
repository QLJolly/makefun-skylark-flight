// Flight model: throttle, pitch, banked turns, stall, fuel and damage.
import { clamp, terrainHeight, RUNWAY } from './world.js';

export function newPlane() {
  return {
    x: 0, y: 300, z: -1500, heading: 0, pitch: 0, roll: 0,
    speed: 64, throttle: 0.72, fuel: 100, damage: 0,
    gear: false, onGround: false, crashed: false, landed: false,
    vspeed: 0, stalled: false, propAngle: 0,
  };
}

export function altitudeAgl(p) { return p.y - terrainHeight(p.x, p.z); }

export function stepFlight(p, input, dt, events) {
  if (p.crashed || p.landed) { p.propAngle += dt * 2; return; }
  // Throttle: W/S nudge, Shift/Ctrl fine trim, direct set from shot states.
  if (input.throttleUp) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;
  p.fuel = Math.max(0, p.fuel - dt * (0.10 + p.throttle * 0.34));

  // Pitch and roll ease toward the pilot's demand (keys or mouse offset).
  const pitchDemand = clamp(input.pitch, -1, 1) * 0.46;
  const rollDemand = clamp(input.roll, -1, 1) * 1.05;
  p.pitch += (pitchDemand - p.pitch) * Math.min(1, dt * 2.6);
  p.roll += (rollDemand - p.roll) * Math.min(1, dt * 3.2);

  // Airspeed: thrust vs drag and gravity along the flight path.
  const thrust = p.throttle * 58;
  const drag = 0.0095 * p.speed * p.speed + (p.gear ? 6 : 0);
  p.speed = clamp(p.speed + (thrust - drag - Math.sin(p.pitch) * 30) * dt, 0, 120);

  // Stall: below 34 m/s the wing quits — nose drops, sink builds, horn sounds.
  p.stalled = p.speed < 34 && !p.onGround;
  if (p.stalled) p.pitch += (-0.38 - p.pitch) * Math.min(1, dt * 1.8);

  // Banked turn: heading rate grows with bank, eases with speed.
  p.heading += Math.tan(p.roll) * 9.8 / Math.max(38, p.speed) * dt * 2.1;

  const climb = Math.sin(p.pitch) * p.speed - (p.stalled ? 13 : 0);
  p.vspeed = climb;
  const ground = terrainHeight(p.x, p.z);
  const wasAirborne = !p.onGround;
  p.x += Math.sin(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.z += Math.cos(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.y += climb * dt;
  p.propAngle += dt * (6 + p.throttle * 55);

  // Ground contact: a gentle arrival on the strip is a landing, else damage.
  const onStrip = Math.abs(p.x - RUNWAY.x) < RUNWAY.halfW + 8
    && Math.abs(p.z - RUNWAY.z) < RUNWAY.halfL;
  if (p.y <= ground + 3) {
    p.y = ground + 3;
    if (wasAirborne && climb < -1.5) {
      const gentle = climb > -11 && Math.abs(p.roll) < 0.35 && p.speed < 78;
      if (onStrip && gentle && p.gear) { p.landed = true; events.push('landed'); }
      else if (climb < -17 || Math.abs(p.roll) > 0.8) {
        p.damage = 100; p.crashed = true; events.push('crashed');
      } else {
        p.damage = clamp(p.damage + Math.abs(climb) * 2.4, 0, 100);
        events.push('hard-landing');
        if (p.damage >= 100) { p.crashed = true; events.push('crashed'); }
        p.pitch = Math.abs(p.pitch) * 0.4; // bounce back into the air
        p.y = ground + 9;
      }
    }
    p.onGround = p.landed || p.speed < 30;
    if (p.onGround) p.speed = Math.max(0, p.speed - dt * 26);
  } else {
    p.onGround = false;
  }
  p.y = Math.min(p.y, 1500);
}

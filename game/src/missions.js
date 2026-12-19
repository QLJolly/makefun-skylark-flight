// Courier missions: thread each glowing ring in order, then land gently.
import { RINGS } from './world.js';

export function newMission() {
  return {
    ringIndex: 0, score: 0, time: 0, phase: 'rings', // rings -> land -> done
    lastBonus: 0, bonusTimer: 0, message: '', messageTimer: 0,
    ringsHit: 0, debrief: null,
  };
}

export function currentTarget(m) {
  if (m.phase === 'rings') return RINGS[m.ringIndex];
  if (m.phase === 'land') return { x: 0, y: 40, z: 0, r: 90, label: 'Aurora Strip' };
  return null;
}

export function stepMission(m, p, dt, events) {
  if (m.phase !== 'done') m.time += dt;
  m.bonusTimer = Math.max(0, m.bonusTimer - dt);
  m.messageTimer = Math.max(0, m.messageTimer - dt);
  const t = currentTarget(m);
  if (m.phase === 'rings' && t) {
    const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
    if (d < t.r) {
      // Centre hits and fast passes pay more.
      const centre = 1 - d / t.r;
      m.lastBonus = Math.round(400 + centre * 500 + Math.max(0, p.speed - 48) * 3);
      m.score += m.lastBonus;
      m.ringsHit++;
      m.bonusTimer = 2.6;
      m.ringIndex++;
      events.push('ring');
      if (m.ringIndex >= RINGS.length) {
        m.phase = 'land';
        m.message = 'Cargo route complete — land gently on Aurora Strip (G for gear)';
        m.messageTimer = 6;
      } else {
        m.message = RINGS[m.ringIndex - 1].label + ' delivered! Next: ' + RINGS[m.ringIndex].label;
        m.messageTimer = 4;
      }
    }
  }
  if (events.includes('landed') && m.phase !== 'done') {
    const timeBonus = Math.max(0, Math.round(2400 - m.time * 6));
    const fuelBonus = Math.round(p.fuel * 9);
    const hullBonus = Math.round((100 - p.damage) * 7);
    const ringScore = m.score;
    m.score += 1200 + timeBonus + fuelBonus + hullBonus;
    m.phase = 'done';
    m.debrief = { ringScore, landing: 1200, timeBonus, fuelBonus, hullBonus, total: m.score };
    events.push('debrief');
  }
  if (events.includes('crashed')) {
    m.phase = 'done';
    m.debrief = { ringScore: m.score, landing: 0, timeBonus: 0, fuelBonus: 0, hullBonus: 0, total: m.score, crashed: true };
  }
}

export function grade(total) {
  if (total >= 9000) return 'S — Aurora Ace';
  if (total >= 7000) return 'A — Courier Captain';
  if (total >= 5000) return 'B — Valley Regular';
  if (total >= 3000) return 'C — Fair-weather Flyer';
  return 'D — The cargo survived, mostly';
}

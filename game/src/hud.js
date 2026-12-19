// Instruments and overlays: compass, tapes, gauges, minimap, panels.
import { clamp, lerp, RINGS, RUNWAY, TOWN, LAKE, riverX } from './world.js';
import { currentTarget, grade } from './missions.js';
import { altitudeAgl } from './flight-model.js';
import { W, H, project } from './render.js';

const INK = '#f4fbfb';
const PANEL = 'rgba(8,30,40,0.62)';
const ACCENT = '#ffb340';
const TEAL = '#3fe0cf';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,230,220,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}
function text(ctx, str, x, y, size, color = INK, align = 'left', weight = '700') {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function bar(ctx, x, y, w, h, frac, color, label, value) {
  text(ctx, label, x, y - 5, 13, 'rgba(220,245,245,0.85)', 'left', '600');
  text(ctx, value, x + w, y - 5, 14, INK, 'right');
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
  ctx.fillStyle = color; ctx.fill();
}
export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function drawHud(ctx, state, cam) {
  const { plane: p, mission: m, t } = state;
  const agl = Math.max(0, Math.round(altitudeAgl(p)));
  const kmh = Math.round(p.speed * 3.6);
  const headingDeg = ((Math.round(p.heading * 180 / Math.PI) % 360) + 360) % 360;

  // --- Mission panel (top left) ---
  panel(ctx, 22, 20, 352, 118);
  text(ctx, 'SKYLARK RUN', 42, 52, 25, ACCENT);
  text(ctx, 'Aurora Courier', 218, 52, 17, TEAL, 'left', '600');
  const target = currentTarget(m);
  if (m.phase === 'rings') {
    text(ctx, `Deliver to: ${target.label}`, 42, 84, 20);
    text(ctx, `Ring ${m.ringIndex + 1} of ${RINGS.length}`, 42, 112, 16, 'rgba(220,245,245,0.85)', 'left', '600');
    // Ring progress pips.
    for (let i = 0; i < RINGS.length; i++) {
      ctx.beginPath();
      ctx.arc(196 + i * 27, 106, 9, 0, Math.PI * 2);
      ctx.fillStyle = i < m.ringIndex ? TEAL : i === m.ringIndex ? ACCENT : 'rgba(255,255,255,0.22)';
      ctx.fill();
      if (i === m.ringIndex) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(196 + i * 27, 106, 12.5, 0, Math.PI * 2); ctx.stroke();
      }
    }
  } else if (m.phase === 'land') {
    text(ctx, 'Land gently on Aurora Strip', 42, 84, 20);
    text(ctx, p.gear ? 'Gear DOWN — ease her in' : 'Press G to lower the gear', 42, 112, 16,
      p.gear ? TEAL : ACCENT, 'left', '600');
  } else {
    text(ctx, m.debrief?.crashed ? 'Flight ended early' : 'Route complete!', 42, 84, 20);
    text(ctx, `Final score ${m.score.toLocaleString()}`, 42, 112, 16, 'rgba(220,245,245,0.85)', 'left', '600');
  }

  // --- Compass strip (top centre) ---
  panel(ctx, W / 2 - 230, 20, 460, 62);
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let base = Math.floor((headingDeg - 60) / 15) * 15; base <= headingDeg + 60; base += 15) {
    const deg = ((base % 360) + 360) % 360;
    const x = W / 2 + (base - headingDeg) * 3.4;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, 62); ctx.lineTo(x, deg % 45 === 0 ? 48 : 55); ctx.stroke();
    if (deg % 45 === 0) text(ctx, names[deg / 45], x, 44, 17, deg === 0 ? ACCENT : INK, 'center');
  }
  ctx.fillStyle = ACCENT;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 9, 20); ctx.lineTo(W / 2 + 9, 20); ctx.lineTo(W / 2, 34); ctx.closePath(); ctx.fill();

  // Target bearing diamond on the compass.
  if (target) {
    const bearing = Math.atan2(target.x - p.x, target.z - p.z) * 180 / Math.PI;
    let rel = ((bearing - headingDeg + 540) % 360) - 180;
    if (Math.abs(rel) < 64) {
      const x = W / 2 + rel * 3.4;
      ctx.fillStyle = ACCENT;
      ctx.save(); ctx.translate(x, 70); ctx.rotate(Math.PI / 4);
      ctx.fillRect(-5, -5, 10, 10); ctx.restore();
    }
  }

  ctx.beginPath(); ctx.roundRect(W / 2 - 34, 60, 68, 24, 12);
  ctx.fillStyle = 'rgba(8,30,40,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(63,224,207,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  text(ctx, `${String(headingDeg).padStart(3, '0')}°`, W / 2, 78, 16, TEAL, 'center');

  // --- Score / time (top right) ---
  panel(ctx, W - 300, 20, 278, 92);
  text(ctx, 'SCORE', W - 276, 50, 14, 'rgba(220,245,245,0.8)', 'left', '600');
  text(ctx, m.score.toLocaleString(), W - 46, 58, 34, INK, 'right');
  text(ctx, 'TIME', W - 276, 92, 14, 'rgba(220,245,245,0.8)', 'left', '600');
  text(ctx, fmtTime(m.time), W - 46, 96, 24, TEAL, 'right');

  // --- Flight instruments (bottom left) ---
  panel(ctx, 22, H - 218, 356, 196);
  // Airspeed + altitude big readouts with mini tapes.
  text(ctx, 'AIRSPEED', 44, H - 182, 13, 'rgba(220,245,245,0.8)', 'left', '600');
  text(ctx, `${kmh}`, 44, H - 138, 46, p.stalled ? '#ff6a5e' : INK);
  text(ctx, 'km/h', 138, H - 138, 16, 'rgba(220,245,245,0.8)', 'left', '600');
  text(ctx, 'ALTITUDE AGL', 216, H - 182, 13, 'rgba(220,245,245,0.8)', 'left', '600');
  text(ctx, `${agl}`, 216, H - 138, 46, INK);
  text(ctx, 'm', 330, H - 138, 16, 'rgba(220,245,245,0.8)', 'left', '600');
  const vs = Math.round(p.vspeed * 60);
  text(ctx, `VS ${vs >= 0 ? '+' : ''}${vs} m/min`, 44, H - 112, 16, vs < -500 ? '#ff6a5e' : TEAL, 'left', '600');
  text(ctx, p.gear ? 'GEAR ▼ DOWN' : 'GEAR ▲ UP', 356, H - 112, 16, p.gear ? '#7dff9a' : 'rgba(220,245,245,0.65)', 'right');
  bar(ctx, 44, H - 84, 312, 13, p.throttle, ACCENT, 'THROTTLE  W / S', `${Math.round(p.throttle * 100)}%`);
  bar(ctx, 44, H - 46, 146, 12, p.fuel / 100, p.fuel < 22 ? '#ff6a5e' : TEAL, 'FUEL', `${Math.round(p.fuel)}%`);
  bar(ctx, 210, H - 46, 146, 12, 1 - p.damage / 100, p.damage > 55 ? '#ff6a5e' : '#7dff9a', 'HULL', `${Math.round(100 - p.damage)}%`);

  // --- Artificial horizon + minimap (hidden behind the debrief) ---
  if (m.phase !== 'done') {
    drawHorizon(ctx, W - 430, H - 148, 60, p);
    drawMinimap(ctx, W - 158, H - 172, 122, p, m);
  }

  // --- Centre reticle + target marker ---
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, H / 2 - 34, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 34, H / 2 - 34); ctx.lineTo(W / 2 - 22, H / 2 - 34);
  ctx.moveTo(W / 2 + 22, H / 2 - 34); ctx.lineTo(W / 2 + 34, H / 2 - 34);
  ctx.stroke();
  if (target && cam) {
    const pt = project(cam, target.x, target.y, target.z);
    const dist = Math.round(Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z));
    if (pt && pt.x > 60 && pt.x < W - 60 && pt.y > 110 && pt.y < H - 240) {
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 2.6;
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-13, -13, 26, 26); ctx.restore();
      text(ctx, `${target.label} · ${dist} m`, pt.x, pt.y - 30, 19, ACCENT, 'center');
    } else {
      // Off-screen arrow clamped to the view edge.
      const bearing = Math.atan2(target.x - p.x, target.z - p.z);
      let rel = bearing - p.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const ax = clamp(W / 2 + Math.sin(rel) * 430, 90, W - 90);
      const ay = clamp(H / 2 - 120 - Math.cos(rel) * 60, 130, H - 300);
      ctx.fillStyle = ACCENT;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(-13, 12); ctx.closePath(); ctx.fill();
      ctx.restore();
      text(ctx, `${target.label} · ${dist} m`, ax, ay + 40, 18, ACCENT, 'center');
    }
  }

  // --- Warnings, messages, bonus popups ---
  if (p.stalled && Math.floor(t * 3) % 2 === 0) {
    panel(ctx, W / 2 - 190, 150, 380, 56);
    text(ctx, '⚠ STALL — nose down, add power', W / 2, 188, 23, '#ff6a5e', 'center');
  } else if (p.fuel < 18 && p.fuel > 0) {
    text(ctx, 'LOW FUEL', W / 2, 182, 24, ACCENT, 'center');
  }
  if (m.messageTimer > 0 && m.message) {
    const wdt = Math.min(880, 60 + m.message.length * 11);
    panel(ctx, W / 2 - wdt / 2, 100, wdt, 48);
    text(ctx, m.message, W / 2, 132, 21, INK, 'center', '600');
  }
  if (m.bonusTimer > 0) {
    const rise = (2.6 - m.bonusTimer) * 26;
    text(ctx, `+${m.lastBonus}`, W / 2 + 210, 250 - rise, 40, ACCENT, 'center');
    text(ctx, 'RING THREADED!', W / 2 + 210, 282 - rise, 17, TEAL, 'center');
  }
  if (state.paused) {
    panel(ctx, W / 2 - 170, H / 2 - 120, 340, 92);
    text(ctx, 'PAUSED', W / 2, H / 2 - 66, 36, INK, 'center');
    text(ctx, 'Press P to resume', W / 2, H / 2 - 36, 17, TEAL, 'center', '600');
  }
  // Controls hint, always readable.
  panel(ctx, W / 2 - 330, H - 46, 700, 36, 18);
  text(ctx, 'Mouse / ←→ bank · ↑↓ pitch · W/S throttle · G gear · P pause · M mute · H help',
    W / 2 + 20, H - 22, 16, 'rgba(235,250,250,0.95)', 'center', '600');
}

function drawHorizon(ctx, cx, cy, r, p) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-p.roll * 0.9);
  const off = clamp(p.pitch * 90, -r, r);
  ctx.fillStyle = '#4a90d9'; ctx.fillRect(-r * 1.6, -r * 1.6 + off, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7a5c38'; ctx.fillRect(-r * 1.6, off, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, off); ctx.lineTo(r * 1.6, off); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(140,230,220,0.55)'; ctx.lineWidth = 2.4; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = ACCENT; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 12, cy); ctx.lineTo(cx - 12, cy + 9);
  ctx.moveTo(cx + 34, cy); ctx.lineTo(cx + 12, cy); ctx.lineTo(cx + 12, cy + 9);
  ctx.stroke();
  ctx.fillStyle = ACCENT;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'ATTITUDE', cx, cy + r + 20, 12, 'rgba(220,245,245,0.8)', 'center', '600');
}

function drawMinimap(ctx, cx, cy, r, p, m) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(16,52,44,0.88)';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const scale = r / 2400;
  const map = (x, z) => [cx + (x - p.x) * scale, cy - (z - p.z) * scale];
  // Lake + river.
  const [lx, ly] = map(LAKE.x, LAKE.z);
  ctx.fillStyle = '#3f8fd2';
  ctx.beginPath(); ctx.ellipse(lx, ly, LAKE.rx * scale, LAKE.rz * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3f8fd2'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let z = -2400; z <= 2400; z += 160) {
    const [rx, ry] = map(riverX(z), z);
    if (z === -2400) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
  }
  ctx.stroke();
  // Town blob.
  const [tx, ty] = map(TOWN.x, TOWN.z);
  ctx.fillStyle = 'rgba(255,205,140,0.85)';
  ctx.beginPath(); ctx.arc(tx, ty, 17, 0, Math.PI * 2); ctx.fill();
  // Runway.
  const [r1x, r1y] = map(RUNWAY.x, RUNWAY.z - RUNWAY.halfL);
  const [r2x, r2y] = map(RUNWAY.x, RUNWAY.z + RUNWAY.halfL);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(r1x, r1y); ctx.lineTo(r2x, r2y); ctx.stroke();
  // Route line + rings.
  ctx.strokeStyle = 'rgba(255,179,64,0.55)'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 6]);
  ctx.beginPath();
  RINGS.forEach((ring, i) => {
    const [x, y] = map(ring.x, ring.z);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke(); ctx.setLineDash([]);
  RINGS.forEach((ring, i) => {
    const [x, y] = map(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(x, y, i === m.ringIndex ? 10 : 7, 0, Math.PI * 2);
    ctx.fillStyle = i < m.ringIndex ? TEAL : i === m.ringIndex ? ACCENT : 'rgba(255,255,255,0.55)';
    ctx.fill();
  });
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(140,230,220,0.55)'; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, 'N', cx, cy - r + 20, 16, ACCENT, 'center');
  // Plane arrow at centre, rotated to heading.
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.heading);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(11, 13); ctx.lineTo(0, 6); ctx.lineTo(-11, 13);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawStartScreen(ctx, t) {
  ctx.fillStyle = 'rgba(6,24,38,0.38)';
  ctx.fillRect(0, 0, W, H);
  ctx.beginPath(); ctx.roundRect(W / 2 - 430, 92, 860, 500, 22);
  ctx.fillStyle = 'rgba(8,30,40,0.93)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,230,220,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, 'SKYLARK RUN', W / 2, 182, 72, ACCENT, 'center');
  text(ctx, '— AURORA COURIER —', W / 2, 226, 26, TEAL, 'center', '600');
  const lines = [
    'Thread six glowing rings over the valley, river and lake,',
    'then bring the mail home with a gentle landing on Aurora Strip.',
    '',
    'Mouse or ← →  bank        ↑ ↓  pitch (pull to climb)',
    'W / S  throttle           G  landing gear',
    'P  pause                  M  mute        H  help',
    '',
    'Watch your speed — too slow and she stalls.',
    'Centre hits and fast passes score more. Mind the fuel!',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, 282 + i * 32, 21, INK, 'center', '600'));
  if (Math.floor(t * 1.6) % 2 === 0) {
    text(ctx, 'Press ENTER or click to take off', W / 2, 566, 26, '#7dff9a', 'center');
  }
}

export function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(6,24,38,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 400, 110, 800, 470, 20);
  text(ctx, 'HOW TO FLY', W / 2, 176, 40, ACCENT, 'center');
  const rows = [
    ['Bank / turn', 'Mouse left-right, or ← → / A D'],
    ['Pitch', 'Mouse up-down, or ↑ ↓ (pull ↓ to climb), R / F trim'],
    ['Throttle', 'W faster · S slower (Shift / Ctrl also work)'],
    ['Landing gear', 'G — required for a scored landing'],
    ['Pause / mute', 'P · M'],
    ['Restart', 'Enter after landing or crashing'],
    ['', ''],
    ['Goal', 'Fly through each amber ring in order, following'],
    ['', 'the diamond marker and minimap, then land gently'],
    ['', 'on the lit strip: gear down, slow, wings level.'],
    ['Danger', 'Stalls below 122 km/h, terrain, empty fuel tank.'],
  ];
  rows.forEach(([a, b], i) => {
    text(ctx, a, W / 2 - 350, 228 + i * 31, 20, TEAL, 'left');
    text(ctx, b, W / 2 - 120, 228 + i * 31, 20, INK, 'left', '600');
  });
  text(ctx, 'Press H to close', W / 2, 560, 18, ACCENT, 'center', '600');
}

export function drawDebrief(ctx, state) {
  const { mission: m, plane: p } = state;
  const d = m.debrief;
  if (!d) return;
  panel(ctx, W - 540, 122, 480, 392, 20);
  text(ctx, d.crashed ? 'FLIGHT REPORT' : 'DELIVERY COMPLETE!', W - 330, 172, 32, d.crashed ? '#ff6a5e' : ACCENT, 'center');
  const rows = [
    ['Rings threaded', `${m.ringsHit} / ${RINGS.length}`],
    ['Ring points', d.ringScore.toLocaleString()],
    ['Landing bonus', d.landing.toLocaleString()],
    ['Time bonus', d.timeBonus.toLocaleString()],
    ['Fuel saved', d.fuelBonus.toLocaleString()],
    ['Hull intact', d.hullBonus.toLocaleString()],
    ['Flight time', fmtTime(m.time)],
  ];
  rows.forEach(([a, b], i) => {
    text(ctx, a, W - 492, 214 + i * 31, 20, 'rgba(220,245,245,0.9)', 'left', '600');
    text(ctx, b, W - 108, 214 + i * 31, 20, INK, 'right');
  });
  ctx.strokeStyle = 'rgba(140,230,220,0.4)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(W - 492, 424); ctx.lineTo(W - 108, 424); ctx.stroke();
  text(ctx, 'TOTAL', W - 492, 456, 23, TEAL);
  text(ctx, d.total.toLocaleString(), W - 108, 458, 32, ACCENT, 'right');
  // Grade stamp.
  ctx.save();
  ctx.translate(W - 128, 134); ctx.rotate(0.14);
  ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-86, -26, 172, 52, 10); ctx.stroke();
  text(ctx, grade(d.total).split(' — ')[0] + ' GRADE', 0, 9, 24, '#7dff9a', 'center');
  ctx.restore();
  text(ctx, grade(d.total), W - 300, 486, 18, TEAL, 'center', '600');
  if (!state.shot) text(ctx, 'Press ENTER to fly again', W - 300, 514, 18, INK, 'center', '600');
}

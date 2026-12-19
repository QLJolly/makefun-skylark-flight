// Painter's-algorithm 3D renderer on Canvas 2D: sky, terrain mesh,
// river/lake, town, trees, runway, rings, clouds — all projected by hand.
import {
  clamp, lerp, hash2, terrainHeight, groundColor, isWater,
  TREES, HOUSES, CLOUDS, BIRDS, RINGS, RUNWAY, TOWN,
} from './world.js';

export const W = 1280, H = 720;
const FOCAL = 880;

// Day palette keyframes: [phase, skyTop, skyMid, horizon, sun, haze]
const PALETTES = [
  [0.00, '#2e6fd8', '#7ec3f2', '#dff2fb', '#fff3c4', 'rgba(190,225,245,'],
  [0.55, '#3a7bd5', '#8fd0f5', '#eaf7fd', '#fff8d8', 'rgba(200,232,248,'],
  [0.82, '#35509e', '#e88a5a', '#ffd9a0', '#ffdf9e', 'rgba(250,205,165,'],
  [1.00, '#1d2a5e', '#7a4a7e', '#f2a56b', '#ffc27a', 'rgba(230,170,150,'],
];
function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function mixColor(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b);
  return `rgb(${ca.map((v, i) => Math.round(lerp(v, cb[i], t))).join(',')})`;
}
export function palette(phase) {
  phase = clamp(phase, 0, 1);
  let i = 0;
  while (i < PALETTES.length - 2 && phase > PALETTES[i + 1][0]) i++;
  const a = PALETTES[i], b = PALETTES[i + 1];
  const t = clamp((phase - a[0]) / (b[0] - a[0]), 0, 1);
  return {
    top: mixColor(a[1], b[1], t), mid: mixColor(a[2], b[2], t),
    horizon: mixColor(a[3], b[3], t), sun: mixColor(a[4], b[4], t),
    dusk: smooth01((phase - 0.68) / 0.32),
  };
}
function smooth01(x) { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }

// Shade a #rrggbb colour by a light factor (slope + distance haze handled apart).
function shade(hex, f) {
  const c = hexRgb(hex);
  return `rgb(${c.map((v) => clamp(Math.round(v * f), 0, 255)).join(',')})`;
}

export function makeCamera(p, dist = 46, height = 15) {
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  const cam = {
    x: p.x - fx * dist, y: p.y + height - Math.sin(p.pitch) * dist * 0.55,
    z: p.z - fz * dist,
  };
  // Look slightly above the nose so the horizon sits in the upper third.
  const look = { x: p.x + fx * 260, y: p.y + 26 + Math.sin(p.pitch) * 200, z: p.z + fz * 260 };
  let fwd = norm(look.x - cam.x, look.y - cam.y, look.z - cam.z);
  // Bank the camera a little with the plane for feel, not full roll.
  const bank = p.roll * 0.38;
  let right = norm(fwd.z, 0, -fwd.x); // horizontal right
  if (Math.hypot(right.x, right.z) < 0.01) right = { x: 1, y: 0, z: 0 };
  let up = cross(fwd, right);
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const r2 = add(scale(right, cb), scale(up, sb));
  const u2 = add(scale(up, cb), scale(right, -sb));
  return { cam, fwd, right: r2, up: u2 };
}
function norm(x, y, z) { const l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; }
function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function add(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
function scale(a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; }

export function project(c, x, y, z) {
  const dx = x - c.cam.x, dy = y - c.cam.y, dz = z - c.cam.z;
  const cz = dx * c.fwd.x + dy * c.fwd.y + dz * c.fwd.z;
  if (cz < 2) return null;
  const cx = dx * c.right.x + dy * c.right.y + dz * c.right.z;
  const cy = dx * c.up.x + dy * c.up.y + dz * c.up.z;
  return { x: W / 2 + (cx / cz) * FOCAL, y: H / 2 - (cy / cz) * FOCAL, z: cz, s: FOCAL / cz };
}

function quad(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawScene(ctx, state) {
  const { plane: p, mission: m, t, dayPhase, camDist } = state;
  const pal = palette(dayPhase);
  const c = makeCamera(p, camDist ?? 46, 15);

  // Sky gradient + sun with glow.
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.78);
  sky.addColorStop(0, pal.top); sky.addColorStop(0.55, pal.mid); sky.addColorStop(1, pal.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const sunDir = { x: -0.55 + dayPhase * 0.5, y: 0.62 - dayPhase * 0.42, z: 0.9 };
  const sunPt = project(c, c.cam.x + sunDir.x * 6000, c.cam.y + sunDir.y * 6000, c.cam.z + sunDir.z * 6000);
  if (sunPt) {
    const g = ctx.createRadialGradient(sunPt.x, sunPt.y, 0, sunPt.x, sunPt.y, 260);
    g.addColorStop(0, 'rgba(255,244,200,0.95)');
    g.addColorStop(0.18, 'rgba(255,226,160,0.55)');
    g.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sunPt.x - 260, sunPt.y - 260, 520, 520);
    ctx.beginPath(); ctx.arc(sunPt.x, sunPt.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = pal.sun; ctx.fill();
  }
  // Early stars at dusk.
  if (pal.dusk > 0.25) {
    ctx.fillStyle = `rgba(255,255,255,${(pal.dusk - 0.25) * 0.9})`;
    for (let i = 0; i < 90; i++) {
      const sx = hash2(i, 7) * W, sy = hash2(i, 13) * H * 0.42;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  drawTerrain(ctx, c, p, pal, t);
  drawRunway(ctx, c, pal, t);
  drawObjects(ctx, c, p, pal, t);
  drawRings(ctx, c, m, t, p);
  drawClouds(ctx, c, pal, t);
  drawBirds(ctx, c, t);
  // Plane ground shadow.
  const gy = terrainHeight(p.x, p.z);
  const sh = project(c, p.x + 14, gy + 1.5, p.z + 8);
  if (sh && p.y - gy < 420) {
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, Math.max(6, 30 * sh.s * 8), Math.max(2, 8 * sh.s * 8), 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(20,40,25,${clamp(0.34 - (p.y - gy) / 1400, 0.05, 0.34)})`;
    ctx.fill();
  }
  return c;
}

function drawTerrain(ctx, c, p, pal, t) {
  const STEP = 170, R = 24; // 48x48 cells around the plane
  const gx = Math.round(p.x / STEP) * STEP, gz = Math.round(p.z / STEP) * STEP;
  const cells = [];
  for (let i = -R; i < R; i++) {
    for (let j = -R; j < R; j++) {
      const x = gx + i * STEP, z = gz + j * STEP;
      const cxm = x + STEP / 2, czm = z + STEP / 2;
      const dx = cxm - c.cam.x, dz = czm - c.cam.z;
      const depth = dx * c.fwd.x + dz * c.fwd.z;
      if (depth < -STEP) continue;
      cells.push({ x, z, depth });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const cell of cells) {
    const { x, z } = cell;
    const corners = [[x, z], [x + STEP, z], [x + STEP, z + STEP], [x, z + STEP]];
    const pts = [];
    let ok = true, hSum = 0;
    for (const [vx, vz] of corners) {
      const h = terrainHeight(vx, vz);
      hSum += h;
      const pt = project(c, vx, h, vz);
      if (!pt) { ok = false; break; }
      pts.push(pt);
    }
    if (!ok) continue;
    const mx = x + STEP / 2, mz = z + STEP / 2, mh = hSum / 4;
    const slope = Math.abs(terrainHeight(x + STEP, mz) - terrainHeight(x, mz)) / STEP
      + Math.abs(terrainHeight(mx, z + STEP) - terrainHeight(mx, z)) / STEP;
    const dist = Math.hypot(mx - c.cam.x, mz - c.cam.z);
    const haze = clamp((dist - 1900) / 4200, 0, 0.42);
    let fill;
    if (isWater(mx, mz)) {
      const sparkle = 0.5 + 0.5 * Math.sin(t * 2.2 + hash2(Math.floor(mx / 90), Math.floor(mz / 90)) * 20);
      fill = pal.dusk > 0.5
        ? `rgb(${Math.round(52 + sparkle * 60)},${Math.round(80 + sparkle * 50)},${Math.round(140 + sparkle * 40)})`
        : `rgb(${Math.round(46 + sparkle * 42)},${Math.round(132 + sparkle * 52)},${Math.round(196 + sparkle * 40)})`;
    } else {
      const base = groundColor(mx, mz, mh, slope);
      const light = clamp(1.06 - slope * 0.55 - pal.dusk * 0.34, 0.42, 1.12);
      fill = shade(base, light);
    }
    quad(ctx, pts, fill);
    if (haze > 0.02) {
      quad(ctx, pts, pal.dusk > 0.5
        ? `rgba(226,168,140,${haze * 0.8})` : `rgba(196,228,246,${haze})`);
    }
    // Hedgerow lines on farmland cells near the camera.
    if (dist < 1500 && mh < 62 && hash2(Math.floor(mx / 340), Math.floor(mz / 340)) > 0.28) {
      ctx.strokeStyle = 'rgba(46,84,40,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y);
      ctx.moveTo(pts[3].x, pts[3].y); ctx.lineTo(pts[0].x, pts[0].y);
      ctx.stroke();
    }
  }
}

function drawRunway(ctx, c, pal, t) {
  const { x, z, halfW, halfL } = RUNWAY;
  const y = terrainHeight(x, z) + 1.2;
  const strip = [[x - halfW, z - halfL], [x + halfW, z - halfL], [x + halfW, z + halfL], [x - halfW, z + halfL]]
    .map(([vx, vz]) => project(c, vx, y, vz));
  if (strip.some((pt) => !pt)) return;
  quad(ctx, strip, pal.dusk > 0.4 ? '#2e333b' : '#3f454d');
  for (const side of [-1, 1]) {
    const edge = [[x + side * (halfW - 2.4), z - halfL], [x + side * halfW, z - halfL],
      [x + side * halfW, z + halfL], [x + side * (halfW - 2.4), z + halfL]]
      .map(([vx, vz]) => project(c, vx, y + 0.25, vz));
    if (edge.every(Boolean)) quad(ctx, edge, 'rgba(255,255,255,0.95)');
  }
  // Threshold piano keys + centreline dashes.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const bx = x + i * 6.4, bz = z + end * (halfL - 34);
      const pts = [[bx - 1.8, bz - 16], [bx + 1.8, bz - 16], [bx + 1.8, bz + 16], [bx - 1.8, bz + 16]]
        .map(([vx, vz]) => project(c, vx, y + 0.3, vz));
      if (pts.every(Boolean)) quad(ctx, pts, 'rgba(255,255,255,0.92)');
    }
  }
  for (let dz = -halfL + 90; dz < halfL - 60; dz += 76) {
    const pts = [[x - 1.5, z + dz], [x + 1.5, z + dz], [x + 1.5, z + dz + 38], [x - 1.5, z + dz + 38]]
      .map(([vx, vz]) => project(c, vx, y + 0.3, vz));
    if (pts.every(Boolean)) quad(ctx, pts, 'rgba(255,255,255,0.85)');
  }
  // Edge lights, brighter at dusk, plus a windsock and hangar.
  const glow = 0.35 + pal.dusk * 0.65;
  for (let dz = -halfL; dz <= halfL; dz += 86) {
    for (const side of [-1, 1]) {
      const pt = project(c, x + side * (halfW + 5), y + 2, z + dz);
      if (!pt) continue;
      const r = clamp(3.2 * pt.s * 6, 1.2, 7);
      const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r * 3);
      g.addColorStop(0, `rgba(255,214,120,${glow})`); g.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // PAPI-style approach lights at the south threshold.
  for (let i = 0; i < 4; i++) {
    const pt = project(c, x - halfW - 16 - i * 9, y + 2.5, z - halfL + 60);
    if (!pt) continue;
    ctx.fillStyle = i < 2 ? '#ff5a4e' : '#ffffff';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(2.6 * pt.s * 6, 1.4, 6), 0, Math.PI * 2); ctx.fill();
  }
  drawBox(ctx, c, x + 95, z - 120, 70, 46, 30, 0, pal.dusk > 0.4 ? '#5a4a52' : '#8a6a58', '#7a3f36', pal, 42);
  drawBox(ctx, c, x + 95, z + 40, 54, 40, 24, 0, pal.dusk > 0.4 ? '#4c5462' : '#7d8a96', '#54626e', pal, 43);
}

function drawBox(ctx, c, x, z, w, d, ht, rot, wall, roof, pal, seed = 1) {
  const base = terrainHeight(x, z);
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const corner = (lx, lz, ly) => project(c, x + lx * cos - lz * sin, base + ly, z + lx * sin + lz * cos);
  const hw = w / 2, hd = d / 2;
  const b = [corner(-hw, -hd, 0), corner(hw, -hd, 0), corner(hw, hd, 0), corner(-hw, hd, 0)];
  const tp = [corner(-hw, -hd, ht), corner(hw, -hd, ht), corner(hw, hd, ht), corner(-hw, hd, ht)];
  if ([...b, ...tp].some((pt) => !pt)) return;
  const faces = [
    { pts: [b[0], b[1], tp[1], tp[0]], f: 0.78 },
    { pts: [b[1], b[2], tp[2], tp[1]], f: 0.95 },
    { pts: [b[2], b[3], tp[3], tp[2]], f: 1.05 },
    { pts: [b[3], b[0], tp[0], tp[3]], f: 0.86 },
  ];
  faces.sort((a, b2) => Math.max(...b2.pts.map((q) => q.z)) - Math.max(...a.pts.map((q) => q.z)));
  for (const face of faces.slice(0, 3)) {
    quad(ctx, face.pts, shade(wall, face.f * (1 - pal.dusk * 0.3)));
  }
  // Pitched roof.
  const ridgeL = corner(-hw, 0, ht + ht * 0.34), ridgeR = corner(hw, 0, ht + ht * 0.34);
  if (ridgeL && ridgeR) {
    quad(ctx, [tp[0], tp[1], ridgeR, ridgeL], shade(roof, 1 - pal.dusk * 0.25));
    quad(ctx, [tp[3], tp[2], ridgeR, ridgeL], shade(roof, 0.8 - pal.dusk * 0.2));
  }
  // Lit windows on the two brightest faces.
  const lit = 0.25 + pal.dusk * 0.75;
  for (const face of faces.slice(1, 3)) {
    const [p0, p1, p2, p3] = face.pts;
    const cols = Math.max(2, Math.floor(w / 13)), rows = Math.max(1, Math.floor(ht / 15));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (hash2(seed * 31 + i * 7, j * 13 + seed) > 0.62) continue;
        const u = (i + 0.5) / cols, v = (j + 0.55) / (rows + 0.4);
        const wx = lerp(lerp(p0.x, p1.x, u), lerp(p3.x, p2.x, u), v);
        const wy = lerp(lerp(p0.y, p1.y, u), lerp(p3.y, p2.y, u), v);
        const s = clamp(3.4 * p0.s * 7, 1.2, 6);
        ctx.fillStyle = `rgba(255,${205 + Math.floor(hash2(i, j + seed) * 40)},110,${lit})`;
        ctx.fillRect(wx - s / 2, wy - s / 2, s, s * 1.25);
      }
    }
  }
}

function drawObjects(ctx, c, p, pal, t) {
  const items = [];
  for (const tr of TREES) {
    const d = Math.hypot(tr.x - p.x, tr.z - p.z);
    if (d < 2600) items.push({ kind: 'tree', o: tr, d });
  }
  for (const hs of HOUSES) {
    const d = Math.hypot(hs.x - p.x, hs.z - p.z);
    if (d < 3400) items.push({ kind: 'house', o: hs, d });
  }
  items.sort((a, b) => b.d - a.d);
  const walls = ['#e8dcc8', '#d9c6a8', '#cfe0e8', '#e6c9b8', '#f0e6d2', '#d8e2cc'];
  const roofs = ['#9c4a38', '#7a4a3a', '#5d6e7e', '#a85f3a', '#6e5546'];
  for (const { kind, o } of items) {
    if (kind === 'tree') {
      const base = project(c, o.x, o.h, o.z);
      const top = project(c, o.x, o.h + 23 * o.s, o.z);
      if (!base || !top) continue;
      const wdt = clamp(11 * o.s * base.s * 7, 1, 44);
      const green = o.tone > 0.6 ? '#2e5d33' : o.tone > 0.3 ? '#386b3a' : '#2a5230';
      ctx.fillStyle = shade(green, 1 - pal.dusk * 0.32);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x - wdt / 2, base.y);
      ctx.lineTo(base.x + wdt / 2, base.y);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(top.x, top.y + (base.y - top.y) * 0.32);
      ctx.lineTo(base.x - wdt * 0.38, base.y - (base.y - top.y) * 0.3);
      ctx.lineTo(base.x + wdt * 0.38, base.y - (base.y - top.y) * 0.3);
      ctx.closePath(); ctx.fill();
    } else if (o.tower) {
      drawBox(ctx, c, o.x, o.z, o.w, o.d, o.ht * 0.78, 0, '#e4d8c2', '#5d6e7e', pal, o.seed);
      const base = terrainHeight(o.x, o.z);
      const spireBase = project(c, o.x, base + o.ht * 0.78, o.z);
      const spireTip = project(c, o.x, base + o.ht * 1.28, o.z);
      if (spireBase && spireTip) {
        const wdt = clamp(22 * spireBase.s * 7, 2, 70);
        ctx.fillStyle = shade('#3f5a6e', 1 - pal.dusk * 0.25);
        ctx.beginPath();
        ctx.moveTo(spireTip.x, spireTip.y);
        ctx.lineTo(spireBase.x - wdt / 2, spireBase.y);
        ctx.lineTo(spireBase.x + wdt / 2, spireBase.y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath(); ctx.arc(spireTip.x, spireTip.y - 3, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      drawBox(ctx, c, o.x, o.z, o.w, o.d, o.ht, o.rot,
        walls[Math.floor(o.tone * walls.length)], roofs[Math.floor(hash2(o.seed, 5) * roofs.length)],
        pal, o.seed);
    }
  }
}

function drawRings(ctx, c, m, t, p) {
  RINGS.forEach((ring, idx) => {
    const done = idx < m.ringIndex || m.phase !== 'rings';
    const active = m.phase === 'rings' && idx === m.ringIndex;
    const next = m.phase === 'rings' && idx === m.ringIndex + 1;
    if (done && !active) return;
    if (!active && Math.hypot(p.x - ring.x, p.z - ring.z) > 1700) return;
    // Ring plane faces the route direction (toward previous point).
    const prev = idx === 0 ? { x: 0, z: -1500 } : RINGS[idx - 1];
    let nx = ring.x - prev.x, nz = ring.z - prev.z;
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const rx = nz, rz = -nx; // horizontal ring axis
    const pulse = active ? 1 + Math.sin(t * 3.4) * 0.045 : 1;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const px = ring.x + rx * Math.cos(a) * ring.r * pulse;
      const pz = ring.z + rz * Math.cos(a) * ring.r * pulse;
      const py = ring.y + Math.sin(a) * ring.r * pulse;
      pts.push(project(c, px, py, pz));
    }
    if (pts.some((pt) => !pt)) return;
    const depth = pts[0].z;
    const lw = clamp(900 / depth, 2, 15);
    if (active) {
      ctx.strokeStyle = 'rgba(255,176,64,0.30)';
      ctx.lineWidth = lw * 3.1;
      trace(ctx, pts);
      // Light pillar so the target reads from far away.
      const top = project(c, ring.x, ring.y + 320, ring.z);
      const bot = project(c, ring.x, terrainHeight(ring.x, ring.z), ring.z);
      if (top && bot) {
        const grad = ctx.createLinearGradient(0, top.y, 0, bot.y);
        grad.addColorStop(0, 'rgba(255,200,90,0)');
        grad.addColorStop(0.5, 'rgba(255,200,90,0.20)');
        grad.addColorStop(1, 'rgba(255,200,90,0.02)');
        ctx.fillStyle = grad;
        const wdt = clamp(2400 / depth, 3, 26);
        ctx.fillRect(bot.x - wdt / 2, top.y, wdt, bot.y - top.y);
      }
    }
    ctx.strokeStyle = active ? '#ffb340' : next ? 'rgba(120,230,220,0.75)' : 'rgba(150,220,215,0.4)';
    ctx.lineWidth = lw;
    trace(ctx, pts);
    ctx.strokeStyle = active ? 'rgba(255,246,220,0.95)' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1.2, lw * 0.36);
    trace(ctx, pts);
    // Orbiting sparkles on the active ring.
    if (active) {
      for (let i = 0; i < 8; i++) {
        const a = t * 1.7 + (i / 8) * Math.PI * 2;
        const pt = project(c, ring.x + rx * Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, ring.z + rz * Math.cos(a) * ring.r);
        if (!pt) continue;
        ctx.fillStyle = '#fff3cf';
        ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(520 / depth, 1.6, 5), 0, Math.PI * 2); ctx.fill();
      }
    }
  });
}
function trace(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

function drawClouds(ctx, c, pal, t) {
  const sorted = [...CLOUDS].sort((a, b) =>
    Math.hypot(b.x - c.cam.x, b.z - c.cam.z) - Math.hypot(a.x - c.cam.x, a.z - c.cam.z));
  for (const cl of sorted) {
    const drift = ((t * 6 + cl.x) % 9000) - 4500;
    const pt = project(c, drift, cl.y, cl.z);
    if (!pt || pt.z < 1300) continue;
    const wdt = clamp(cl.s * pt.s * 1.5, 8, 400);
    const hgt = wdt * 0.42;
    const alpha = clamp(1.35 - pt.z / 5200, 0.10, 0.72);
    ctx.fillStyle = pal.dusk > 0.5
      ? `rgba(255,196,168,${alpha})` : `rgba(255,255,255,${alpha})`;
    for (const [ox, oy, r] of [[-0.32, 0.08, 0.30], [0, -0.10, 0.42], [0.34, 0.06, 0.32], [0.08, 0.14, 0.36]]) {
      ctx.beginPath();
      ctx.ellipse(pt.x + ox * wdt, pt.y + oy * hgt, r * wdt, r * hgt * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.dusk > 0.5
      ? `rgba(150,110,150,${alpha * 0.45})` : `rgba(180,205,228,${alpha * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + hgt * 0.26, wdt * 0.36, hgt * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBirds(ctx, c, t) {
  ctx.strokeStyle = 'rgba(35,45,55,0.8)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const b of BIRDS) {
    const x = b.x + Math.sin(t * 0.11 + b.ph) * 260;
    const z = b.z + Math.cos(t * 0.09 + b.ph) * 260;
    const pt = project(c, x, b.y + Math.sin(t * 0.7 + b.ph) * 12, z);
    if (!pt || pt.z > 2200) continue;
    const s = clamp(1600 / pt.z, 2.5, 13);
    const flap = Math.sin(t * 9 + b.ph * 4) * 0.55;
    ctx.beginPath();
    ctx.moveTo(pt.x - s, pt.y - flap * s * 0.5);
    ctx.quadraticCurveTo(pt.x - s * 0.4, pt.y + s * 0.25, pt.x, pt.y);
    ctx.quadraticCurveTo(pt.x + s * 0.4, pt.y + s * 0.25, pt.x + s, pt.y - flap * s * 0.5);
    ctx.stroke();
  }
}

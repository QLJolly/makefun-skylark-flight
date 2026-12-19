// Skylark Run — Aurora Courier: deterministic valley world.
// Coordinates: x east, z north, y up (metres). Heading 0 flies toward +z.

export function hash2(a, b) {
  let n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export const RUNWAY = { x: 0, z: 0, halfW: 34, halfL: 430, heading: 0 };
export const TOWN = { x: 820, z: 520 };
export const LAKE = { x: -1250, z: 1050, rx: 620, rz: 430 };

export function riverX(z) { return -620 + 330 * Math.sin(z / 950) + 120 * Math.sin(z / 371); }

function flattenFactor(x, z) {
  // 1 = fully flattened (runway / town), 0 = wild terrain.
  const dx = Math.max(0, Math.abs(x - RUNWAY.x) - 130);
  const dz = Math.max(0, Math.abs(z - RUNWAY.z) - 560);
  const runway = 1 - smooth(0, 520, Math.hypot(dx, dz));
  const town = 1 - smooth(180, 620, Math.hypot(x - TOWN.x, z - TOWN.z));
  return Math.max(runway, town * 0.92);
}

export function terrainHeight(x, z) {
  let h = 34
    + 30 * Math.sin(x / 720 + 1.3) * Math.cos(z / 810)
    + 18 * Math.sin(x / 310 - z / 430)
    + 9 * Math.sin((x + z) / 170);
  // Mountain rim rising away from the valley floor.
  const r = Math.hypot(x, z - 300);
  const rim = smooth(2100, 4300, r);
  h += rim * rim * (520 + 260 * Math.sin(Math.atan2(z - 300, x) * 5 + 1.7)
    + 150 * Math.sin(x / 380) * Math.cos(z / 460));
  // River channel carves a gentle trough.
  const rd = Math.abs(x - riverX(z));
  h -= 16 * (1 - smooth(40, 260, rd));
  // Lake basin.
  const ld = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  h = lerp(-6, h, smooth(0.72, 1.25, ld));
  const flat = flattenFactor(x, z);
  return lerp(h, 2, flat);
}

export function isWater(x, z) {
  const ld = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  if (ld < 0.94) return true;
  return Math.abs(x - riverX(z)) < 58 && terrainHeight(x, z) < 42;
}

const FIELD_COLORS = ['#7fae4c', '#93bc55', '#c9b45e', '#6d9c46', '#a8c46a', '#d8c878', '#86a860'];
export function groundColor(x, z, h, slope) {
  if (isWater(x, z)) return null; // caller paints water with sparkle
  if (h > 540) return '#eef3f7';                    // snowcap
  if (h > 400) return slope > 0.5 ? '#8d9299' : '#6d8266';
  if (h > 240) return slope > 0.62 ? '#7c7f78' : '#5d7d4e';
  if (h > 110) return slope > 0.75 ? '#6f7468' : '#527a42';
  // Patchwork farmland on the valley floor, forest elsewhere.
  const fx = Math.floor((x + 4000) / 340), fz = Math.floor((z + 4000) / 340);
  const nearTown = Math.hypot(x - TOWN.x, z - TOWN.z) < 700;
  if (h < 62 && !nearTown && hash2(fx, fz) > 0.28) {
    return FIELD_COLORS[Math.floor(hash2(fx * 3 + 1, fz * 7 + 2) * FIELD_COLORS.length)];
  }
  return hash2(Math.floor(x / 160), Math.floor(z / 160)) > 0.5 ? '#4e7d3c' : '#578745';
}

// --- Static scenery, generated once from a fixed seed -----------------------
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const TREES = [];
export const HOUSES = [];
export const CLOUDS = [];
export const BIRDS = [];
{
  const rnd = seeded(20261219);
  for (let i = 0; i < 900; i++) {
    const x = (rnd() - 0.5) * 6200, z = (rnd() - 0.5) * 6200 + 300;
    const h = terrainHeight(x, z);
    if (h < 8 || h > 240 || isWater(x, z)) continue;
    if (Math.abs(x) < 190 && Math.abs(z) < 700) continue;          // runway clear
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < 330) continue;        // town clear
    TREES.push({ x, z, h, s: 0.7 + rnd() * 0.9, tone: rnd() });
  }
  for (let i = 0; i < 130; i++) {
    const a = rnd() * Math.PI * 2, d = 40 + Math.pow(rnd(), 0.7) * 300;
    const x = TOWN.x + Math.cos(a) * d, z = TOWN.z + Math.sin(a) * d * 0.8;
    HOUSES.push({
      x, z, h: terrainHeight(x, z), w: 16 + rnd() * 20, d: 15 + rnd() * 18,
      ht: 12 + rnd() * 30, rot: Math.floor(rnd() * 4) * Math.PI / 2 + (rnd() - 0.5) * 0.2,
      tone: rnd(), seed: Math.floor(rnd() * 9999),
    });
  }
  // A church tower and a water tower give the town a skyline.
  HOUSES.push({ x: TOWN.x - 30, z: TOWN.z + 40, h: terrainHeight(TOWN.x - 30, TOWN.z + 40),
    w: 26, d: 26, ht: 96, rot: 0, tone: 0.95, seed: 777, tower: true });
  for (let i = 0; i < 46; i++) {
    CLOUDS.push({ x: (rnd() - 0.5) * 9000, z: (rnd() - 0.5) * 9000,
      y: 620 + rnd() * 420, s: 180 + rnd() * 380, tone: rnd() });
  }
  for (let i = 0; i < 14; i++) {
    BIRDS.push({ x: -400 + rnd() * 900, z: -200 + rnd() * 900, y: 300 + rnd() * 160, ph: rnd() * 9 });
  }
}

// Courier route: glowing rings, then a gentle landing back at the strip.
export const RINGS = [
  { x: 0,     y: 250, z: -350, r: 62, label: 'Valley Gate' },
  { x: 620,   y: 300, z: 250,  r: 58, label: 'Town Overlook' },
  { x: 300,   y: 380, z: 1150, r: 58, label: 'High Turn' },
  { x: -900,  y: 300, z: 1250, r: 62, label: 'Lake Crossing' },
  { x: -1050, y: 260, z: 250,  r: 58, label: 'River Bend' },
  { x: -350,  y: 220, z: -650, r: 56, label: 'Homeward' },
];

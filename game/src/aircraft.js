// The Skylark: a hand-drawn low-poly courier plane in chase view.
// Drawn in screen space (centred at cx,cy, rolled by bank) so it stays
// crisp and readable at any speed; scale shrinks with camera distance.
import { clamp } from './world.js';

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawAircraft(ctx, cx, cy, scale, roll, pitch, t, opts = {}) {
  const s = scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll * 0.82);
  ctx.scale(s, s);
  const bob = Math.sin(t * 2.1) * 2.2;
  ctx.translate(0, bob + pitch * -26);

  // Soft shadow blob is drawn on the ground by the renderer; here: contrails.
  if (opts.speed > 72) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 208, 26);
      ctx.quadraticCurveTo(side * 196, 78, side * 168, 128);
      ctx.stroke();
    }
  }

  // Tailplane (behind fuselage) with aurora-teal tips.
  poly(ctx, [[-86, 34], [-16, 22], [-14, 40], [-80, 50]], '#175e63');
  poly(ctx, [[86, 34], [16, 22], [14, 40], [80, 50]], '#1b6e73');
  poly(ctx, [[-86, 34], [-66, 30], [-64, 46], [-80, 50]], '#ffb340');
  poly(ctx, [[86, 34], [66, 30], [64, 46], [80, 50]], '#ffb340');

  // Vertical fin rising toward the camera, striped livery.
  poly(ctx, [[-9, 38], [0, -34], [10, 38]], '#0f4c52');
  poly(ctx, [[-6, 8], [0, -34], [7, 8], [3, 20], [-3, 20]], '#17a398');
  poly(ctx, [[-4, -8], [0, -34], [5, -8]], '#ffb340');

  // Main wings: swept, tapered, with amber tips and aileron shading.
  poly(ctx, [[-218, 8], [-34, -16], [-26, 22], [-196, 40]], '#14707a');
  poly(ctx, [[218, 8], [34, -16], [26, 22], [196, 40]], '#18909b');
  poly(ctx, [[-218, 8], [-176, 2], [-168, 34], [-196, 40]], '#ffb340');
  poly(ctx, [[218, 8], [176, 2], [168, 34], [196, 40]], '#ffb340');
  poly(ctx, [[-170, 30], [-40, 14], [-34, 24], [-160, 38]], 'rgba(0,0,0,0.16)');
  poly(ctx, [[170, 30], [40, 14], [34, 24], [160, 38]], 'rgba(0,0,0,0.12)');
  // Wing stripes.
  poly(ctx, [[-150, -2], [-132, -4], [-128, 30], [-144, 32]], '#f4f7f5');
  poly(ctx, [[150, -2], [132, -4], [128, 30], [144, 32]], '#f4f7f5');

  // Fuselage: tapered body from tail (near) to nose (far, up-screen).
  poly(ctx, [[-30, 46], [-26, -6], [-13, -58], [0, -78], [13, -58], [26, -6], [30, 46], [12, 58], [-12, 58]], '#eef4f2');
  poly(ctx, [[-30, 46], [-26, -6], [-13, -58], [-4, -70], [-6, 52], [-12, 58]], '#cfdedd');
  poly(ctx, [[-27, 30], [27, 30], [29, 44], [-29, 44]], '#17a398');       // cheatline band
  poly(ctx, [[-28, 44], [28, 44], [30, 50], [-30, 50]], '#ffb340');
  // Cargo pod slung under the belly.
  poly(ctx, [[-17, 52], [17, 52], [12, 74], [-12, 74]], '#ffb340');
  poly(ctx, [[-17, 52], [0, 52], [0, 74], [-12, 74]], '#e0952a');
  ctx.fillStyle = '#7a4a08';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAIL', 0, 67);

  // Canopy bubble with sky reflection.
  poly(ctx, [[-15, -14], [-10, -48], [0, -58], [10, -48], [15, -14], [8, -4], [-8, -4]], '#123a52');
  poly(ctx, [[-11, -18], [-7, -44], [-1, -52], [-2, -16]], 'rgba(140,220,255,0.75)');
  poly(ctx, [[4, -50], [9, -44], [11, -20], [5, -18]], 'rgba(255,255,255,0.35)');

  // Engine cowling + spinning prop disc at the nose.
  poly(ctx, [[-13, -58], [13, -58], [9, -76], [-9, -76]], '#0f4c52');
  const blur = 0.16 + clamp((opts.throttle ?? 0.7), 0, 1) * 0.22;
  ctx.beginPath();
  ctx.ellipse(0, -80, 58, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(30,40,48,${blur})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -80, 58, 13, 0, 0, Math.PI * 2);
  ctx.stroke();
  const pa = opts.propAngle ?? t * 40;
  ctx.strokeStyle = 'rgba(20,28,34,0.75)';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(pa + off) * -54, -80 + Math.sin(pa + off) * -11);
    ctx.lineTo(Math.cos(pa + off) * 54, -80 + Math.sin(pa + off) * 11);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, -80, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#ffb340'; ctx.fill();

  // Exhaust shimmer.
  ctx.fillStyle = 'rgba(255,170,80,0.5)';
  ctx.beginPath(); ctx.ellipse(-20, 44, 5, 12 + Math.sin(t * 31) * 3, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(20, 44, 5, 12 + Math.cos(t * 29) * 3, -0.2, 0, Math.PI * 2); ctx.fill();

  // Navigation lights: red port, green starboard, white tail strobe.
  const strobe = (t % 1.1) < 0.09;
  const light = (x, y, color, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  };
  light(-214, 14, 'rgba(255,60,60,0.95)', 6);
  light(214, 14, 'rgba(60,255,140,0.95)', 6);
  if (strobe) light(0, 56, 'rgba(255,255,255,0.95)', 7);

  // Landing gear when lowered.
  if (opts.gear) {
    ctx.strokeStyle = '#2b343a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 44, 34); ctx.lineTo(side * 58, 84); ctx.stroke();
      ctx.beginPath(); ctx.arc(side * 60, 92, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#1c2226'; ctx.fill();
      ctx.beginPath(); ctx.arc(side * 60, 92, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#9fb2ba'; ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 26); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 34, 9, 0, Math.PI * 2); ctx.fillStyle = '#1c2226'; ctx.fill();
  }
  ctx.restore();
}

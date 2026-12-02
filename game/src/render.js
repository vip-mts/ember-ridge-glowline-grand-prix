// render.js — everything the world looks like, drawn on one canvas:
// the ground, the asphalt ribbon with its glowing edge, the cyan glowline,
// boost gates, chevron brake boards, the checkered start/finish line, the
// cars with their own silhouettes, skid marks and particles, and the live
// minimap. No images, no fonts from the network — every pixel is canvas.

import { HALF_WIDTH } from './circuit.js';
import { drawParticles } from './particles.js';

// Draw the whole world for one frame. `view` is { w, h } in CSS pixels.
export function drawWorld(ctx, race, view) {
  const { circuit, trackDef, player } = race;
  const cam = race.camera;
  ctx.save();
  ctx.clearRect(0, 0, view.w, view.h);
  // Ground: dark, with a faint radial vignette around the camera.
  ctx.fillStyle = trackDef.ground;
  ctx.fillRect(0, 0, view.w, view.h);
  drawGroundTexture(ctx, cam, view, trackDef);

  // Camera: translate so the player sits near the centre, scale by zoom.
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawTrack(ctx, circuit, trackDef);
  drawGates(ctx, circuit);
  drawChevrons(ctx, circuit, trackDef);
  drawStartLine(ctx, circuit);
  drawGlowline(ctx, circuit, race.clock);

  // Skid marks go under the cars, puffs over the track but under the cars.
  drawParticles(ctx, race.particles, 'skids');
  drawParticles(ctx, race.particles, 'puffs');
  for (const car of race.cars) drawCar(ctx, car, race.clock);
  ctx.restore();
}

// Speckled ground: deterministic dots from a grid hash, so the world does
// not look flat but costs nothing to draw.
function drawGroundTexture(ctx, cam, view, trackDef) {
  const z = cam.zoom;
  const left = cam.x - view.w / 2 / z - 40;
  const top = cam.y - view.h / 2 / z - 40;
  const right = cam.x + view.w / 2 / z + 40;
  const bottom = cam.y + view.h / 2 / z + 40;
  ctx.save();
  for (let gx = Math.floor(left / 90); gx * 90 < right; gx++) {
    for (let gy = Math.floor(top / 90); gy * 90 < bottom; gy++) {
      const h = hash2(gx, gy);
      if (h < 0.45) continue;
      ctx.fillStyle = h < 0.75 ? 'rgba(255,255,255,0.025)' : trackDef.grass;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(gx * 90 + 30 + h * 30, gy * 90 + 20 + (h * 47) % 50, 2 + h * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return (((h ^ (h >> 16)) >>> 0) % 1000) / 1000;
}

// The asphalt ribbon: a wide dark stroke along the centreline, a glowing
// edge stroke, then dashed centre ticks.
function drawTrack(ctx, circuit, trackDef) {
  const path = new Path2D();
  const s0 = circuit.samples[0];
  path.moveTo(s0.x, s0.y);
  for (let i = 1; i < circuit.samples.length; i++) {
    path.lineTo(circuit.samples[i].x, circuit.samples[i].y);
  }
  path.closePath();

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Outer glow edge.
  ctx.strokeStyle = trackDef.edge;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = HALF_WIDTH * 2 + 14;
  ctx.stroke(path);
  ctx.globalAlpha = 1;
  // Asphalt.
  ctx.strokeStyle = '#26211d';
  ctx.lineWidth = HALF_WIDTH * 2;
  ctx.stroke(path);
  // Inner asphalt shading.
  ctx.strokeStyle = '#2e2822';
  ctx.lineWidth = HALF_WIDTH * 2 - 16;
  ctx.stroke(path);
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  ctx.stroke(path);
  ctx.setLineDash([]);
  ctx.restore();
}

// The glowline: a pulsing cyan line down the middle of the track — the
// fast line. Staying on it charges the boost meter.
function drawGlowline(ctx, circuit, clock) {
  const pulse = 0.55 + 0.25 * Math.sin(clock * 3.2);
  const path = new Path2D();
  const s0 = circuit.samples[0];
  path.moveTo(s0.x, s0.y);
  for (let i = 1; i < circuit.samples.length; i++) {
    path.lineTo(circuit.samples[i].x, circuit.samples[i].y);
  }
  path.closePath();
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 14;
  ctx.strokeStyle = `rgba(34, 211, 238, ${pulse})`;
  ctx.lineWidth = 5;
  ctx.setLineDash([44, 30]);
  ctx.stroke(path);
  ctx.restore();
}

// Boost gates: cyan bars across the track that refill the boost meter.
function drawGates(ctx, circuit) {
  ctx.save();
  for (const g of circuit.gates) {
    const s = circuit.samples[g];
    const x1 = s.x - s.nx * HALF_WIDTH;
    const y1 = s.y - s.ny * HALF_WIDTH;
    const x2 = s.x + s.nx * HALF_WIDTH;
    const y2 = s.y + s.ny * HALF_WIDTH;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(34, 211, 238, 0.9)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOOST', s.x + s.nx * (HALF_WIDTH + 22), s.y + s.ny * (HALF_WIDTH + 22));
  }
  ctx.restore();
}

// Chevron brake boards: yellow-red chevrons on the tarmac just before each
// corner's peak, warning the driver to brake early.
function drawChevrons(ctx, circuit, trackDef) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const zone of circuit.brakeZones) {
    for (let k = 0; k < 4; k++) {
      const idx = (zone.from + k * 6 + circuit.samples.length) % circuit.samples.length;
      const s = circuit.samples[idx];
      const spread = 0.55 - k * 0.08;
      ctx.fillStyle = k % 2 === 0 ? '#ffd21a' : '#ff3b30';
      ctx.globalAlpha = 0.9;
      drawChevron(ctx, s.x, s.y, Math.atan2(s.ty, s.tx), HALF_WIDTH * spread);
    }
  }
  ctx.restore();
}

function drawChevron(ctx, x, y, angle, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-size * 0.5, -size * 0.7);
  ctx.lineTo(size * 0.5, 0);
  ctx.lineTo(-size * 0.5, size * 0.7);
  ctx.lineTo(-size * 0.5, size * 0.32);
  ctx.lineTo(size * 0.12, 0);
  ctx.lineTo(-size * 0.5, -size * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// The start/finish line: a checkered band across the track at sample 0.
function drawStartLine(ctx, circuit) {
  const s = circuit.samples[0];
  ctx.save();
  const cols = 8;
  const rows = 2;
  const band = 14;
  const step = (HALF_WIDTH * 2) / cols;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const along = -band / 2 + r * (band / rows);
      const across = -HALF_WIDTH + c * step;
      const x = s.x + s.tx * along + s.nx * across;
      const y = s.y + s.ty * along + s.ny * across;
      ctx.fillStyle = (c + r) % 2 === 0 ? '#f5f5f5' : '#111111';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillRect(0, 0, band / rows + 1, step + 1);
      ctx.restore();
    }
  }
  ctx.restore();
}

// One car: a rounded body in its colour, a darker roof, a spoiler where the
// design has one, a nose stripe, headlights, and a name tag for rivals.
// The player gets a white outline ring so they are easy to find.
function drawCar(ctx, car, clock) {
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  const L = def.length;
  const W = def.width;

  // Boost glow under the car.
  if (car.boosting) {
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 22;
  }
  // Body.
  ctx.fillStyle = def.color;
  roundRect(ctx, -L / 2, -W / 2, L, W, 8);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Nose stripe.
  ctx.fillStyle = def.dark;
  ctx.fillRect(L * 0.18, -W / 2 + 2, L * 0.2, W - 4);
  // Roof / cockpit.
  ctx.fillStyle = 'rgba(10, 10, 14, 0.85)';
  roundRect(ctx, -L * 0.12, -W * 0.32, L * 0.3, W * 0.64, 5);
  ctx.fill();
  // Spoiler.
  if (def.spoiler) {
    ctx.fillStyle = def.dark;
    ctx.fillRect(-L / 2 - 3, -W / 2 - 2, 6, W + 4);
  }
  // Headlights.
  ctx.fillStyle = '#fff6c9';
  ctx.fillRect(L / 2 - 3, -W / 2 + 2, 3, 5);
  ctx.fillRect(L / 2 - 3, W / 2 - 7, 3, 5);
  // Brake lights while braking.
  if (car.brake) {
    ctx.fillStyle = '#ff2d20';
    ctx.fillRect(-L / 2, -W / 2 + 2, 3, 5);
    ctx.fillRect(-L / 2, W / 2 - 7, 3, 5);
  }
  ctx.restore();

  // Drift smoke puffs are drawn by particles; the car itself leans visually.
  if (car.drifting) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-L / 2, 0);
    ctx.lineTo(-L / 2 - 14, (car.steer > 0 ? -1 : 1) * 10);
    ctx.stroke();
    ctx.restore();
  }

  // Name tag + player ring, drawn unrotated.
  ctx.save();
  ctx.translate(car.x, car.y);
  if (car.ai) {
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(car.def.name.toUpperCase(), 0, -W / 2 - 10);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.72, W * 0.95, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('YOU', 0, -W / 2 - 10);
  }
  ctx.restore();
  void clock;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Live minimap: the whole circuit shrunk into a corner box, cars as dots,
// the player as a white dot with a ring.
export function drawMinimap(ctx, race, x, y, w, h) {
  const { circuit } = race;
  const b = circuit.bounds;
  const scale = Math.min(w / (b.w + 160), h / (b.h + 160));
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * scale;
  const oy = y + h / 2 - ((b.minY + b.maxY) / 2) * scale;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 14, 0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  const s0 = circuit.samples[0];
  ctx.moveTo(ox + s0.x * scale, oy + s0.y * scale);
  for (let i = 1; i < circuit.samples.length; i += 2) {
    ctx.lineTo(ox + circuit.samples[i].x * scale, oy + circuit.samples[i].y * scale);
  }
  ctx.closePath();
  ctx.strokeStyle = race.trackDef.edge;
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car === race.player ? '#ffffff' : car.def.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car === race.player ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === race.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

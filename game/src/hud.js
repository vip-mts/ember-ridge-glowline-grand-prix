// hud.js — everything drawn on top of the world: the lap counter, race
// time, best lap, speed readout, boost meter, position, minimap, off-track
// warnings, countdown lights, and the title / pause / results screens.
// The interface stays off the road: panels sit at the screen edges and the
// countdown lights hang below the time panel, never over the track centre.

import { CARS, HUD, RACE, TRACKS } from './config.js';
import { kmh } from './physics.js';
import { formatTime, formatGap, playerPosition, standings } from './race.js';
import { drawMinimap } from './render.js';

// Draw the in-race HUD. `view` is { w, h }.
export function drawHud(ctx, race, view) {
  const player = race.player;
  const pos = playerPosition(race);

  // Top-left: lap + position.
  panel(ctx, 16, 14, 190, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = HUD.bigFont;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 30, 44);
  ctx.font = HUD.midFont;
  ctx.fillStyle = '#ffb347';
  ctx.fillText(`P${pos} / 6`, 30, 70);

  // Top-centre: race time + best lap.
  const timeW = 230;
  panel(ctx, view.w / 2 - timeW / 2, 14, timeW, 62);
  ctx.fillStyle = '#ffffff';
  ctx.font = HUD.bigFont;
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(race.clock), view.w / 2, 42);
  ctx.font = HUD.smallFont;
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, view.w / 2, 64);

  // Countdown lights below the time panel (never over the road).
  if (race.state === 'countdown') drawCountdownLights(ctx, race, view.w / 2, 108);

  // Top-right: speed + boost meter.
  const speedW = 210;
  panel(ctx, view.w - speedW - 16, 14, speedW, 74);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = HUD.speedFont;
  ctx.fillText(`${kmh(player)}`, view.w - 66, 56);
  ctx.font = HUD.midFont;
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText('km/h', view.w - 30, 56);
  // Boost meter bar.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(view.w - speedW - 2, 76, speedW - 28, 8);
  ctx.fillStyle = player.boosting ? '#22d3ee' : '#ff7a1a';
  ctx.fillRect(view.w - speedW - 2, 76, (speedW - 28) * player.boost, 8);
  ctx.font = HUD.smallFont;
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText(player.boosting ? 'BOOST!' : 'BOOST — SPACE', view.w - 30, 72);

  // Bottom-right: minimap.
  drawMinimap(ctx, race, view.w - 236, view.h - 156, 220, 140);

  // Bottom-left: controls hint, sized to its text (hidden on results —
  // that screen has its own footer line).
  if (race.state !== 'results') {
    const hint = 'Arrows / WASD drive · SPACE boost · SHIFT drift · P pause · M mute · R restart';
    ctx.font = HUD.smallFont;
    const hintW = ctx.measureText(hint).width + 24;
    panel(ctx, 16, view.h - 44, hintW, 28);
    ctx.fillStyle = '#c7d2de';
    ctx.textAlign = 'left';
    ctx.fillText(hint, 28, view.h - 25);
  }

  // Off-track warning, centre screen.
  if (player.offTrack && race.state === 'racing') {
    ctx.font = HUD.bigFont;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd21a';
    ctx.fillText('OFF TRACK — BACK TO THE GLOWLINE', view.w / 2, view.h - 64);
  }
  if (player.wallTouch && race.state === 'racing') {
    ctx.font = HUD.midFont;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff6b5e';
    ctx.fillText('WALL SCRAPE!', view.w / 2, view.h - 88);
  }

  // Event notices under the time panel.
  ctx.font = HUD.midFont;
  ctx.textAlign = 'center';
  race.events.forEach((e, i) => {
    ctx.globalAlpha = Math.min(1, e.life);
    ctx.fillStyle = '#7fe7ff';
    ctx.fillText(e.text, view.w / 2, 150 + i * 22);
  });
  ctx.globalAlpha = 1;
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 14, 0.68)';
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Three red lights, then green at GO. Lit lights glow; unlit ones are dim.
function drawCountdownLights(ctx, race, cx, cy) {
  const shown = race.countdownShown;
  const lit = race.state === 'racing' ? 3 : 3 - shown;
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 46;
    const on = i < lit;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, cy, 15, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ff2d20' : 'rgba(255,45,32,0.18)';
    if (on) {
      ctx.shadowColor = '#ff2d20';
      ctx.shadowBlur = 18;
    }
    ctx.fill();
    ctx.restore();
  }
  if (race.state === 'racing') {
    ctx.font = HUD.bigFont;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#39d353';
    ctx.fillText('GO!', cx, cy + 40);
  }
}

// ---- screens ------------------------------------------------------------

// Title layout, compressed when the window is short (screenshots are
// 1280x480) so START and the footer always stay on screen.
function titleLayout(view) {
  const compact = view.h < 600;
  return {
    compact,
    titleY: compact ? 58 : 92,
    subY: compact ? 88 : 132,
    tagY: compact ? 110 : 162,
    cardsY: compact ? 128 : 196,
    cardH: compact ? 78 : 92,
    pickY: compact ? 234 : 330,
    chipsY: compact ? 246 : 346,
    chipH: compact ? 76 : 86,
    startY: compact ? 344 : 462,
    footY: compact ? 428 : 556,
    foot2Y: compact ? 448 : 578,
  };
}

// Title screen: game name, the two track cards, the six car chips, START.
export function drawTitle(ctx, race, view, selectedCar, selectedTrack) {
  const L = titleLayout(view);
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 12, 0.80)';
  ctx.fillRect(0, 0, view.w, view.h);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff7a1a';
  ctx.font = '700 54px system-ui, sans-serif';
  ctx.fillText('EMBER RIDGE', view.w / 2, L.titleY);
  ctx.fillStyle = '#22d3ee';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('— GLOWLINE GRAND PRIX —', view.w / 2, L.subY);
  ctx.fillStyle = '#c7d2de';
  ctx.font = HUD.midFont;
  ctx.fillText('Stay on the glowline. Charge the boost. Own the corners.', view.w / 2, L.tagY);

  // Track cards.
  const cardW = 340;
  const cardH = L.cardH;
  const gap = 30;
  const x0 = view.w / 2 - cardW - gap / 2;
  TRACKS.forEach((t, i) => {
    const x = x0 + i * (cardW + gap);
    const y = L.cardsY;
    const sel = i === selectedTrack;
    ctx.fillStyle = sel ? 'rgba(34, 211, 238, 0.16)' : 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = sel ? '#22d3ee' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = sel ? 2.5 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = HUD.bigFont;
    ctx.fillText(t.name, x + cardW / 2, y + 38);
    ctx.fillStyle = '#9fb3c8';
    ctx.font = HUD.smallFont;
    ctx.fillText(t.tagline, x + cardW / 2, y + 60);
    if (!L.compact) ctx.fillText(`${t.laps} laps · ${t.brakeZones.length} brake zones · ${t.gates.length} boost gates`, x + cardW / 2, y + 82);
  });

  // Car chips.
  ctx.fillStyle = '#ffffff';
  ctx.font = HUD.midFont;
  ctx.fillText('PICK YOUR CAR', view.w / 2, L.pickY);
  const chipW = 108;
  const chipGap = 12;
  const chipsW = CARS.length * chipW + (CARS.length - 1) * chipGap;
  CARS.forEach((car, i) => {
    const x = view.w / 2 - chipsW / 2 + i * (chipW + chipGap);
    const y = L.chipsY;
    const sel = i === selectedCar;
    ctx.fillStyle = sel ? 'rgba(255, 122, 26, 0.18)' : 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = sel ? '#ff7a1a' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = sel ? 2.5 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, chipW, L.chipH, 10);
    ctx.fill();
    ctx.stroke();
    // Mini car silhouette.
    ctx.save();
    ctx.translate(x + chipW / 2, y + 30);
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-26, -9, 52, 18, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(10,10,14,0.85)';
    ctx.beginPath();
    ctx.roundRect(-8, -6, 16, 12, 3);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(car.name, x + chipW / 2, y + 58);
    ctx.fillStyle = '#9fb3c8';
    ctx.font = '500 11px system-ui, sans-serif';
    ctx.fillText(car.style, x + chipW / 2, y + 74);
  });

  // START button.
  const bw = 260;
  const bh = 56;
  const bx = view.w / 2 - bw / 2;
  const by = L.startY;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('START RACE', view.w / 2, by + 37);

  ctx.fillStyle = '#9fb3c8';
  ctx.font = HUD.smallFont;
  ctx.fillText('Arrows / WASD to drive · SPACE boost · SHIFT drift · 3 laps · 6 cars · no network, no downloads', view.w / 2, L.footY);
  ctx.fillText('Keys 1 / 2 switch track · Enter starts · M mutes sound', view.w / 2, L.foot2Y);
  ctx.restore();
}

// Hit boxes the input layer uses for mouse clicks on the title screen.
export function titleHitBoxes(view, selectedCar, selectedTrack) {
  void selectedCar;
  void selectedTrack;
  const L = titleLayout(view);
  const boxes = [];
  const cardW = 340;
  const gap = 30;
  const x0 = view.w / 2 - cardW - gap / 2;
  TRACKS.forEach((t, i) => {
    boxes.push({ kind: 'track', index: i, x: x0 + i * (cardW + gap), y: L.cardsY, w: cardW, h: L.cardH });
  });
  const chipW = 108;
  const chipGap = 12;
  const chipsW = CARS.length * chipW + (CARS.length - 1) * chipGap;
  CARS.forEach((car, i) => {
    boxes.push({ kind: 'car', index: i, x: view.w / 2 - chipsW / 2 + i * (chipW + chipGap), y: L.chipsY, w: chipW, h: L.chipH });
  });
  boxes.push({ kind: 'start', x: view.w / 2 - 130, y: L.startY, w: 260, h: 56 });
  return boxes;
}

// Pause overlay.
export function drawPaused(ctx, view) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 12, 0.66)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', view.w / 2, view.h / 2 - 10);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = HUD.midFont;
  ctx.fillText('P to resume · R to restart · M to mute', view.w / 2, view.h / 2 + 30);
  ctx.restore();
}

// Results: no "YOU WIN!" banner — just the table, the player's place and
// every rival's gap (projected where a rival was still out on track).
export function drawResults(ctx, race, view) {
  const res = race.results;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 8, 12, 0.78)';
  ctx.fillRect(0, 0, view.w, view.h);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE', view.w / 2, 84);
  ctx.fillStyle = res.playerPos === 1 ? '#ffd21a' : '#9fb3c8';
  ctx.font = HUD.bigFont;
  ctx.fillText(
    res.playerPos === 1
      ? `You took the win on ${race.trackDef.name} — ${formatTime(res.playerTime)}`
      : `You finished P${res.playerPos} of 6 on ${race.trackDef.name} — ${formatTime(res.playerTime)}`,
    view.w / 2, 122,
  );

  // Table.
  const tableW = 640;
  const rowH = 44;
  const x0 = view.w / 2 - tableW / 2;
  const y0 = 158;
  ctx.font = HUD.midFont;
  const cols = [
    { label: 'POS', x: x0 + 30 },
    { label: 'DRIVER', x: x0 + 90 },
    { label: 'BEST LAP', x: x0 + 330 },
    { label: 'TOP SPEED', x: x0 + 450 },
    { label: 'GAP', x: x0 + 580 },
  ];
  ctx.fillStyle = '#9fb3c8';
  ctx.font = HUD.smallFont;
  ctx.textAlign = 'left';
  for (const c of cols) ctx.fillText(c.label, c.x, y0 + 4);
  res.rows.forEach((row, i) => {
    const y = y0 + 24 + i * rowH;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255, 122, 26, 0.16)';
      ctx.fillRect(x0, y - 18, tableW, rowH - 6);
    }
    ctx.font = HUD.midFont;
    ctx.fillStyle = row.isPlayer ? '#ffb347' : '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`P${row.pos}`, cols[0].x, y + 6);
    ctx.fillStyle = row.color;
    ctx.fillRect(cols[1].x - 18, y - 8, 12, 12);
    ctx.fillStyle = row.isPlayer ? '#ffb347' : '#ffffff';
    ctx.fillText(row.name + (row.isPlayer ? '  (YOU)' : ''), cols[1].x, y + 6);
    ctx.fillStyle = '#c7d2de';
    ctx.fillText(formatTime(row.bestLap), cols[2].x, y + 6);
    ctx.fillText(`${row.topSpeed} km/h`, cols[3].x, y + 6);
    ctx.fillText(formatGap(row.gap), cols[4].x, y + 6);
  });

  ctx.fillStyle = '#9fb3c8';
  ctx.font = HUD.smallFont;
  ctx.textAlign = 'center';
  ctx.fillText('Enter / click to race again · 1 / 2 switch track · R restart', view.w / 2, y0 + 24 + 6 * rowH + 26);
  ctx.fillText('Gaps for cars still out are projected from their remaining distance and speed.', view.w / 2, y0 + 24 + 6 * rowH + 48);
  ctx.restore();
  void standings;
}

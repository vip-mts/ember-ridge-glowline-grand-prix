// particles.js — everything that flies off the cars: skid marks pressed
// into the tarmac, drift smoke, wall-scrape sparks and boost embers.
// Skids are persistent strokes (capped, oldest fade first); the rest are
// short-lived puffs with a seeded random source so staged scenes render
// the same pixels every run.

export function makeParticles(seed = 20261202) {
  return {
    skids: [], // {x1,y1,x2,y2,life} dark tyre strokes, drawn under the cars
    puffs: [], // {x,y,vx,vy,life,maxLife,size,kind}
    seed,
    rndState: seed >>> 0,
  };
}

function rnd(p) {
  // Small deterministic PRNG (mulberry32) — no Math.random anywhere here,
  // so a staged scene's smoke looks identical on every run.
  p.rndState |= 0;
  p.rndState = (p.rndState + 0x6d2b79f5) | 0;
  let t = Math.imul(p.rndState ^ (p.rndState >>> 15), 1 | p.rndState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// A skid segment under one rear wheel, from the wheel's last spot to now.
export function addSkid(particles, car) {
  const back = car.def.length * 0.42;
  const hx = Math.cos(car.heading);
  const hy = Math.sin(car.heading);
  const px = -hy;
  const py = hx;
  for (const side of [-1, 1]) {
    const wx = car.x - hx * back + px * side * car.def.width * 0.32;
    const wy = car.y - hy * back + py * side * car.def.width * 0.32;
    const prev = particles.skids[particles.skids.length - 1];
    particles.skids.push({
      x1: wx - car.vx * 0.016, y1: wy - car.vy * 0.016,
      x2: wx, y2: wy, life: 5,
    });
    void prev;
  }
  if (particles.skids.length > 900) {
    particles.skids.splice(0, particles.skids.length - 900);
  }
}

// Spawn `count` puffs of one kind at (x, y).
export function burst(particles, kind, x, y, count) {
  for (let i = 0; i < count; i++) {
    const a = rnd(particles) * Math.PI * 2;
    const sp = kind === 'smoke' ? 30 + rnd(particles) * 40
      : kind === 'spark' ? 120 + rnd(particles) * 160
      : 40 + rnd(particles) * 90;
    particles.puffs.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (kind === 'ember' ? 40 : 0),
      life: kind === 'smoke' ? 0.7 + rnd(particles) * 0.5 : 0.25 + rnd(particles) * 0.35,
      maxLife: 1,
      size: kind === 'smoke' ? 9 + rnd(particles) * 10 : 2 + rnd(particles) * 3,
      kind,
    });
  }
  if (particles.puffs.length > 500) {
    particles.puffs.splice(0, particles.puffs.length - 500);
  }
}

export function updateParticles(particles, dt) {
  for (const s of particles.skids) s.life -= dt * 0.25;
  particles.skids = particles.skids.filter((s) => s.life > 0);
  for (const p of particles.puffs) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.max(0, 1 - dt * 2);
    p.vy *= Math.max(0, 1 - dt * 2);
    if (p.kind === 'smoke') p.size += dt * 26;
  }
  particles.puffs = particles.puffs.filter((p) => p.life > 0);
}

// Draw skids (under cars) and puffs (over the track, under cars).
export function drawParticles(ctx, particles, layer) {
  if (layer === 'skids') {
    ctx.save();
    ctx.lineCap = 'round';
    for (const s of particles.skids) {
      ctx.strokeStyle = `rgba(8, 6, 5, ${Math.min(0.55, s.life * 0.14)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  for (const p of particles.puffs) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(210, 205, 195, ${0.34 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255, 190, 60, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255, 122, 26, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

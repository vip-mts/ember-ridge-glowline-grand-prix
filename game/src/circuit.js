// circuit.js — turns a track's control points into a sampled racing circuit:
// centreline samples with position, tangent, normal, curvature and arc length,
// plus the glowline, boost gates and chevron brake zones that sit on it.
//
// Curvature is computed in TWO passes: first every sample's tangent is
// written, then curvature is derived from neighbouring tangents. Reading a
// next sample's tangent inside the same loop that writes it leaves NaN
// curvature, which makes the AI never brake and never drift.

export const SAMPLES = 720;
export const HALF_WIDTH = 58;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled circuit for one track definition.
export function buildCircuit(track) {
  const pts = track.points;
  const n = pts.length;
  const raw = [];
  const perSeg = Math.floor(SAMPLES / n);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < perSeg; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / perSeg));
    }
  }
  // Resample to exactly SAMPLES points, evenly spaced by arc length, so
  // progress fractions map linearly to distance.
  const spaced = resampleEven(raw, SAMPLES);

  // Pass 1 — tangents and normals for every sample.
  const tangents = new Array(SAMPLES);
  const normals = new Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const a = spaced[(i - 1 + SAMPLES) % SAMPLES];
    const b = spaced[(i + 1) % SAMPLES];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    tangents[i] = [tx, ty];
    normals[i] = [-ty, tx];
  }

  // Pass 2 — curvature from the finished tangents only. dAngle / dArc.
  const samples = new Array(SAMPLES);
  let arc = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const prev = tangents[(i - 1 + SAMPLES) % SAMPLES];
    const next = tangents[(i + 1) % SAMPLES];
    const segLen = Math.hypot(
      spaced[(i + 1) % SAMPLES][0] - spaced[i][0],
      spaced[(i + 1) % SAMPLES][1] - spaced[i][1],
    );
    const aPrev = Math.atan2(prev[1], prev[0]);
    const aNext = Math.atan2(next[1], next[0]);
    let dA = aNext - aPrev;
    while (dA > Math.PI) dA -= 2 * Math.PI;
    while (dA < -Math.PI) dA += 2 * Math.PI;
    const curvature = Math.abs(dA) / Math.max(2 * segLen, 0.001);
    samples[i] = {
      x: spaced[i][0],
      y: spaced[i][1],
      tx: tangents[i][0],
      ty: tangents[i][1],
      nx: normals[i][0],
      ny: normals[i][1],
      curve: curvature,
      arc,
    };
    arc += segLen;
  }
  const length = arc;

  // Boost gates and brake chevrons sit at fixed progress fractions.
  const gates = track.gates.map((f) => Math.floor(f * SAMPLES) % SAMPLES);
  const brakeZones = track.brakeZones.map((f) => ({
    at: Math.floor(f * SAMPLES) % SAMPLES,
    // chevrons cover the 26 samples (~90 px) before the corner's peak
    from: Math.floor((f * SAMPLES - 26 + SAMPLES) % SAMPLES),
  }));

  // World bounds, for the minimap and camera clamping.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  return {
    track, samples, length, gates, brakeZones,
    bounds: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY },
  };
}

// Walk the raw polyline and place `count` points at equal arc-length steps.
function resampleEven(raw, count) {
  const total = polylineLength(raw);
  const step = total / count;
  const out = [];
  let seg = 0;
  let segStart = 0;
  let dist = 0;
  for (let i = 0; i < count; i++) {
    const target = i * step;
    while (dist + segmentLength(raw, seg) < target && seg < raw.length - 1) {
      dist += segmentLength(raw, seg);
      seg++;
    }
    const a = raw[seg % raw.length];
    const b = raw[(seg + 1) % raw.length];
    const segLen = segmentLength(raw, seg) || 1;
    const t = Math.min(1, Math.max(0, (target - dist) / segLen));
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    segStart = target;
  }
  void segStart;
  return out;
}

function segmentLength(raw, i) {
  const a = raw[i % raw.length];
  const b = raw[(i + 1) % raw.length];
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function polylineLength(raw) {
  let sum = 0;
  for (let i = 0; i < raw.length; i++) sum += segmentLength(raw, i);
  return sum;
}

// Find the sample nearest to (x, y), searching a window around a hint index
// so the lookup stays cheap and never jumps to the far side of the track.
// Returns { index, lateral } where lateral is the signed offset from the
// centreline in px (positive to the sample's left).
export function nearestSample(circuit, x, y, hint) {
  const { samples } = circuit;
  const n = samples.length;
  let best = hint;
  let bestD = Infinity;
  const window = 40;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % n) + n) % n;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the hint was stale (teleport, scene setup), fall back to a full scan.
  if (bestD > 120 * 120) {
    for (let i = 0; i < n; i++) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  const s = samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, dist: Math.sqrt(bestD) };
}

// The fastest safe speed through a sample, from its curvature.
export function cornerSpeed(sample) {
  if (sample.curve < 0.0004) return 480;
  return Math.sqrt(1477 / sample.curve);
}

// Progress fraction (0..1) of a sample index.
export function sampleProgress(circuit, index) {
  return index / circuit.samples.length;
}

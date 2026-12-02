// The track: a closed Catmull-Rom loop through TRACK_POINTS, sampled into a
// dense centreline. Everything else — physics, AI, laps, the minimap —
// reads the track through this module only.
import { TRACK, TRACK_POINTS } from './config.js';

// One Catmull-Rom segment between p1 and p2, with p0 and p3 as neighbours.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline: points, heading per point, cumulative
// distance per point, curvature ahead, total length.
export function buildTrack() {
  const n = TRACK_POINTS.length;
  const points = [];
  for (let i = 0; i < n; i++) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let s = 0; s < TRACK.subdivisions; s++) {
      points.push(catmullRom(p0, p1, p2, p3, s / TRACK.subdivisions));
    }
  }

  const count = points.length;
  const headings = new Array(count);
  const dist = new Array(count);
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % count];
    headings[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    dist[i] = total;
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }

  // Curvature: how sharply the heading turns over the next stretch.
  const curvature = new Array(count);
  for (let i = 0; i < count; i++) {
    let turn = 0;
    for (let k = 0; k < 12; k++) {
      const h1 = headings[(i + k) % count];
      const h2 = headings[(i + k + 1) % count];
      let d = h2 - h1;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      turn += d;
    }
    curvature[i] = turn;
  }

  return { points, headings, dist, curvature, count, length: total };
}

// Wrap an index into the centreline.
export function wrapIndex(track, i) {
  return ((i % track.count) + track.count) % track.count;
}

// The centreline point `ahead` world units past sample `index`.
export function pointAhead(track, index, ahead) {
  const target = track.dist[wrapIndex(track, index)] + ahead;
  const d = ((target % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.dist[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  return { point: track.points[lo], index: lo, heading: track.headings[lo] };
}

// Nearest centreline sample to (x, y), searching a window around `hint`.
// Cars move slowly relative to the sampling, so a window is both fast and
// exact enough; the first call (hint -1) scans the whole loop once.
export function nearestSample(track, x, y, hint) {
  const count = track.count;
  if (hint < 0) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < count; i++) {
      const dx = track.points[i][0] - x;
      const dy = track.points[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = wrapIndex(track, hint + k);
    const dx = track.points[i][0] - x;
    const dy = track.points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

// Distance from (x, y) to the centreline at sample `index`, signed by which
// side of the road the point sits on (positive = left of travel direction).
export function lateralOffset(track, index, x, y) {
  const p = track.points[index];
  const h = track.headings[index];
  const dx = x - p[0];
  const dy = y - p[1];
  return dx * -Math.sin(h) + dy * Math.cos(h);
}

// Starting grid: cars line up behind the start line, two abreast, all
// facing down the start straight (the approach road curves in, so the
// position uses its heading but the angle uses the straight's).
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const back = 70 + row * 64;
  const ahead = pointAhead(track, 0, -back);
  const lateral = side * 26;
  const h = ahead.heading;
  return {
    x: ahead.point[0] + -Math.sin(h) * lateral,
    y: ahead.point[1] + Math.cos(h) * lateral,
    angle: track.headings[0],
    index: ahead.index,
  };
}

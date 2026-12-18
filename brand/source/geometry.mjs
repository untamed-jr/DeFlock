// A small polygon toolkit for the mark: shapes are sampled to polygons, combined with
// polygon-clipping, and written back out as plain even-odd paths (no masks, no strokes).
// Points are [x, y] in a 1024 x 1024 design space, y pointing down.
import polygonClipping from 'polygon-clipping';

// Drop repeated points (including a closing repeat), which upset the clipper.
function clean(ring) {
  const out = [];
  for (const p of ring) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3) out.push(p);
  }
  while (
    out.length > 2 &&
    Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 1e-3
  ) {
    out.pop();
  }
  return out;
}

// Accept a ring (array of points), a Polygon or a MultiPolygon.
function norm(g) {
  if (!g.length) return [];
  if (typeof g[0][0] === 'number') return [[clean(g)]];
  if (typeof g[0][0][0] === 'number') return [g.map(clean)];
  return g;
}

export const union = (...g) => polygonClipping.union(...g.map(norm));
export const diff = (a, ...b) =>
  b.length ? polygonClipping.difference(norm(a), ...b.map(norm)) : norm(a);
export const inter = (a, b) => polygonClipping.intersection(norm(a), norm(b));

// ---- Samplers ------------------------------------------------------------------
const lerp = (a, b, t) => a + (b - a) * t;

export function cubic(p0, p1, p2, p3, n = 40) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

export function quad(p0, p1, p2, n = 12) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

// A path from absolute commands: ['M', x, y], ['L', x, y], ['C', x1, y1, x2, y2, x, y],
// ['Q', x1, y1, x, y].
export function path(cmds) {
  const pts = [];
  let cur;
  for (const [k, ...a] of cmds) {
    if (k === 'M' || k === 'L') {
      cur = [a[0], a[1]];
      pts.push(cur);
    } else if (k === 'C') {
      pts.push(...cubic(cur, [a[0], a[1]], [a[2], a[3]], [a[4], a[5]]));
      cur = [a[4], a[5]];
    } else if (k === 'Q') {
      pts.push(...quad(cur, [a[0], a[1]], [a[2], a[3]]));
      cur = [a[2], a[3]];
    }
  }
  return pts;
}

// Arc of the circle through L and R with the given apex y (apex at x = midpoint).
function arcThrough(L, R, apexY, n = 80) {
  const mx = (L[0] + R[0]) / 2;
  const hw = (R[0] - L[0]) / 2;
  const s = L[1] - apexY; // s > 0: bulges up
  const r = (hw * hw + s * s) / (2 * Math.abs(s));
  const cy = apexY + Math.sign(s) * r;
  const a0 = Math.atan2(L[1] - cy, L[0] - mx);
  const a1 = Math.atan2(R[1] - cy, R[0] - mx);
  let d = a1 - a0;
  // The short way round: these arcs are under a semicircle.
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (d * i) / n;
    out.push([mx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

// Almond: two circular arcs meeting at pointed corners; top and bottom are the apex y values.
export function almond(cx, cy, hw, top, bottom) {
  const L = [cx - hw, cy];
  const R = [cx + hw, cy];
  const up = arcThrough(L, R, top);
  const lo = arcThrough(R, L, bottom);
  return [...up, ...lo.slice(1, -1)];
}

// Polygon with rounded corners (one radius, or one per corner).
export function roundPoly(pts, r) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const rr = Array.isArray(r) ? r[i] : r;
    if (!rr) {
      out.push(p);
      continue;
    }
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ka = Math.min(rr, da / 2) / da;
    const kb = Math.min(rr, db / 2) / db;
    const s = [lerp(p[0], a[0], ka), lerp(p[1], a[1], ka)];
    const e = [lerp(p[0], b[0], kb), lerp(p[1], b[1], kb)];
    out.push(s, ...quad(s, p, e, 10));
  }
  return out;
}

// Navigation arrow: tip, right wing, notch, left wing.
export function navArrow(cx, tipY, wingY, hw, notchY, r = 16) {
  return roundPoly(
    [
      [cx, tipY],
      [cx + hw, wingY],
      [cx, notchY],
      [cx - hw, wingY],
    ],
    [r, r, r * 0.6, r],
  );
}

// Offset a closed, smooth ring by d (positive grows it).
export function offsetRing(pts, d) {
  const n = pts.length;
  // Orientation from the shoelace area; positive is clockwise on screen (y down).
  let A = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    A += p[0] * q[1] - q[0] * p[1];
  }
  const sgn = A > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    return [p[0] + sgn * ty * d, p[1] - sgn * tx * d];
  });
}

// A thick line along an open polyline whose width changes linearly from w0 (start) to
// w1 (end), with butt ends.
export function taperLine(pts, w0, w1) {
  const L = [];
  const R = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    const w = (w0 + (w1 - w0) * (i / (pts.length - 1))) / 2;
    L.push([p[0] - ty * w, p[1] + tx * w]);
    R.push([p[0] + ty * w, p[1] - tx * w]);
  });
  return [...L, ...R.reverse()];
}

// ---- Output --------------------------------------------------------------------
const f = (v) => (Math.round(v * 10) / 10).toString();

/** Path data for a shape: one closed subpath per ring, to be filled even-odd. */
export function toD(geom) {
  let d = '';
  for (const poly of norm(geom)) {
    for (const ring of poly) {
      const last = ring[ring.length - 1];
      const pts = ring[0][0] === last[0] && ring[0][1] === last[1] ? ring.slice(0, -1) : ring;
      d += 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
    }
  }
  return d;
}

/** Every point of a shape, flattened. */
export function points(geom) {
  return norm(geom).flat(2);
}

/** [minX, minY, maxX, maxY] of a shape. */
export function bounds(geom) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points(geom)) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

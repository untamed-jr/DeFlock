// Geometry for the Sightroute mark: a lens (two circular arcs) split by a road
// in perspective that sweeps up from below into the far corner, with a
// pupil above it. Everything is built from arcs and cubic Bezier curves in a
// 1024 x 1024 design space, so the output paths need no masks or filters.
//
// Usage: import { markParts } from './mark-geometry.mjs';
// `node brand/source/build-svgs.mjs` writes the SVG files in brand/.

const round = (n) => Math.round(n * 100) / 100;
const pt = ([x, y]) => `${round(x)} ${round(y)}`;

export const LENS = { cx: 512, cy: 512, halfWidth: 344, halfHeight: 214 };
export const PUPIL = { cx: 484, cy: 456, r: 82, gap: 36 };
// Road edges run from outside the lens (bottom) to the far tip, narrowing with distance.
export const ROAD = {
  upper: [
    [300, 790],
    [420, 640],
    [640, 610],
    [856, 512],
  ],
  lower: [
    [460, 830],
    [540, 700],
    [720, 640],
    [856, 512],
  ],
};
// Lane dashes: [tStart, tEnd] along the road, and width as a share of road width.
export const DASHES = {
  segments: [
    [0.37, 0.5],
    [0.6, 0.7],
    [0.78, 0.84],
  ],
  share: 0.22,
};

const lensRadius = () => {
  const { halfWidth: w, halfHeight: h } = LENS;
  return (w * w + h * h) / (2 * h);
};

const bez = (p, t) => {
  const u = 1 - t;
  return [0, 1].map(
    (i) =>
      u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i],
  );
};

// Split a cubic at t and return the part from t to 1.
const tail = (p, t) => {
  const lerp = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const a = lerp(p[0], p[1]);
  const b = lerp(p[1], p[2]);
  const c = lerp(p[2], p[3]);
  const d = lerp(a, b);
  const e = lerp(b, c);
  const f = lerp(d, e);
  return [f, e, c, p[3]];
};

// Signed distance-like test: is the point inside the lower circle of the lens?
const insideLowerCircle = ([x, y]) => {
  const r = lensRadius();
  const cy = LENS.cy + LENS.halfHeight - r;
  return Math.hypot(x - LENS.cx, y - cy) < r;
};

// Find where a road edge enters the lens through the lower arc (bisection).
const entry = (p) => {
  let lo = 0;
  let hi = 0.6;
  if (insideLowerCircle(bez(p, lo)) || !insideLowerCircle(bez(p, hi))) {
    throw new Error('road edge must start outside and cross the lower arc');
  }
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (insideLowerCircle(bez(p, mid))) hi = mid;
    else lo = mid;
  }
  return hi;
};

const cubicTo = (c) => `C${pt(c[1])} ${pt(c[2])} ${pt(c[3])}`;
const reverse = (c) => [c[3], c[2], c[1], c[0]];

export function markParts() {
  const r = round(lensRadius());
  const left = [LENS.cx - LENS.halfWidth, LENS.cy];
  const right = [LENS.cx + LENS.halfWidth, LENS.cy];
  const tu = entry(ROAD.upper);
  const tl = entry(ROAD.lower);
  const upper = tail(ROAD.upper, tu);
  const lower = tail(ROAD.lower, tl);

  const { cx, cy, r: pr, gap } = PUPIL;
  const hole = pr + gap;
  // Upper lid: top arc, back along the road's upper edge, short lower arc to the corner.
  // The pupil gap is a counter-clockwise circle so it cuts a hole with nonzero fill.
  const lid =
    `M${pt(left)}A${r} ${r} 0 0 1 ${pt(right)}` +
    cubicTo(reverse(upper)) +
    `A${r} ${r} 0 0 1 ${pt(left)}Z` +
    `M${round(cx - hole)} ${cy}a${hole} ${hole} 0 1 0 ${hole * 2} 0a${hole} ${hole} 0 1 0 ${-hole * 2} 0Z`;
  // Lower lid: along the road's lower edge to the tip, then the bottom arc back.
  const crescent = `M${pt(lower[0])}${cubicTo(lower)}A${r} ${r} 0 0 1 ${pt(lower[0])}Z`;
  const pupil = `M${round(cx - pr)} ${cy}a${pr} ${pr} 0 1 1 ${pr * 2} 0a${pr} ${pr} 0 1 1 ${-pr * 2} 0Z`;

  // Lane dashes: quads between the edges, sized with the local road width.
  const dashes = DASHES.segments
    .map(([a, b]) => {
      const n = 10;
      const left = [];
      const rightSide = [];
      for (let i = 0; i <= n; i++) {
        const t = a + ((b - a) * i) / n;
        const u = bez(ROAD.upper, t);
        const l = bez(ROAD.lower, t);
        const k = DASHES.share / 2;
        const mix = (s) => [u[0] + (l[0] - u[0]) * s, u[1] + (l[1] - u[1]) * s];
        left.push(mix(0.5 - k));
        rightSide.push(mix(0.5 + k));
      }
      return `M${[...left, ...rightSide.reverse()].map(pt).join('L')}Z`;
    })
    .join('');

  return { lid, crescent, pupil, dashes };
}

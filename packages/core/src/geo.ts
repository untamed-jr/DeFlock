import type { LatLng } from './types';

/** Mean Earth radius in meters (IUGG). */
export const EARTH_RADIUS_METERS = 6371008.8;

const DEG = Math.PI / 180;

/** Great-circle distance between two points, in meters. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * DEG;
  const dLon = (b.lon - a.lon) * DEG;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Normalizes any angle to [0, 360). */
export function normalizeDegrees(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

/** Initial great-circle bearing from `a` to `b`, degrees clockwise from north in [0, 360). */
export function bearingDegrees(a: LatLng, b: LatLng): number {
  const phi1 = a.lat * DEG;
  const phi2 = b.lat * DEG;
  const dLon = (b.lon - a.lon) * DEG;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return normalizeDegrees(Math.atan2(y, x) / DEG);
}

/** Smallest absolute difference between two headings, in [0, 180]. */
export function angleDiffDegrees(a: number, b: number): number {
  const d = Math.abs(normalizeDegrees(a) - normalizeDegrees(b));
  return d > 180 ? 360 - d : d;
}

/** The point `distanceMeters` from `start` along the initial bearing `bearingDeg`. */
export function destinationPoint(
  start: LatLng,
  bearingDeg: number,
  distanceMeters: number,
): LatLng {
  const delta = distanceMeters / EARTH_RADIUS_METERS;
  const theta = bearingDeg * DEG;
  const phi1 = start.lat * DEG;
  const lambda1 = start.lon * DEG;
  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta),
  );
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
    );
  return { lat: phi2 / DEG, lon: ((lambda2 / DEG + 540) % 360) - 180 };
}

/** Wraps a longitude difference into [-180, 180]. */
function wrapLonDelta(d: number): number {
  if (d > 180) return d - 360;
  if (d < -180) return d + 360;
  return d;
}

/**
 * Projects `p` onto the segment `a`→`b`.
 *
 * Uses a local equirectangular plane centered on the segment (longitude scaled by cos(lat)),
 * which is accurate to well under a meter for road-length segments. `t` is the clamped position
 * along the segment (0 at `a`, 1 at `b`); `distanceMeters` is the great-circle distance from `p`
 * to the projected point.
 */
export function projectToSegment(
  p: LatLng,
  a: LatLng,
  b: LatLng,
): { distanceMeters: number; t: number; point: LatLng } {
  const kx = Math.cos(((a.lat + b.lat) / 2) * DEG);
  const bx = wrapLonDelta(b.lon - a.lon) * kx;
  const by = b.lat - a.lat;
  const px = wrapLonDelta(p.lon - a.lon) * kx;
  const py = p.lat - a.lat;
  const len2 = bx * bx + by * by;
  let t = len2 > 0 ? (px * bx + py * by) / len2 : 0;
  if (!Number.isFinite(t) || t < 0) t = 0;
  else if (t > 1) t = 1;
  const point: LatLng =
    t === 0
      ? { lat: a.lat, lon: a.lon }
      : t === 1
        ? { lat: b.lat, lon: b.lon }
        : { lat: a.lat + by * t, lon: a.lon + wrapLonDelta(b.lon - a.lon) * t };
  return { distanceMeters: haversineMeters(p, point), t, point };
}

/** Running distance in meters from the first point to each point of `shape`. */
export function cumulativeDistances(shape: LatLng[]): number[] {
  const out: number[] = [];
  let total = 0;
  for (let i = 0; i < shape.length; i++) {
    if (i > 0) total += haversineMeters(shape[i - 1]!, shape[i]!);
    out.push(total);
  }
  return out;
}

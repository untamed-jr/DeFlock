/**
 * Polyline encoder (Google's algorithm), the same as `encodePolyline` in
 * `packages/core/src/polyline.ts`. Copied rather than imported so the Worker bundle stays free of
 * the app's core library. `tests/geoapify.test.ts` decodes its output with core's decoder, so the
 * two cannot drift apart unnoticed.
 */

export interface Point {
  lat: number;
  lon: number;
}

/** Rounds half away from zero, so encoding is symmetric for negative coordinates. */
function roundHalfAway(v: number): number {
  return Math.sign(v) * Math.round(Math.abs(v));
}

function encodeValue(value: number): string {
  let v = value < 0 ? -value * 2 - 1 : value * 2;
  let out = '';
  while (v >= 0x20) {
    out += String.fromCharCode((0x20 | (v % 32)) + 63);
    v = Math.floor(v / 32);
  }
  return out + String.fromCharCode(v + 63);
}

/** Encodes points as a polyline. Valhalla shapes use precision 6. */
export function encodePolyline(points: Point[], precision = 6): string {
  const factor = 10 ** precision;
  let prevLat = 0;
  let prevLon = 0;
  let out = '';
  for (const p of points) {
    const lat = roundHalfAway(p.lat * factor);
    const lon = roundHalfAway(p.lon * factor);
    out += encodeValue(lat - prevLat) + encodeValue(lon - prevLon);
    prevLat = lat;
    prevLon = lon;
  }
  return out;
}

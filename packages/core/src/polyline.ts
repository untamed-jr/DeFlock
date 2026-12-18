import type { LatLng } from './types';

/**
 * Decodes an encoded polyline (Google's algorithm). Valhalla uses precision 6, Google precision 5.
 * Throws `TypeError` if the string ends in the middle of a value.
 */
export function decodePolyline(encoded: string, precision = 6): LatLng[] {
  const factor = 10 ** precision;
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;

  const readValue = (): number => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      if (index >= encoded.length) throw new TypeError('Invalid polyline');
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) throw new TypeError('Invalid polyline');
      result += (byte & 0x1f) * 2 ** shift;
      shift += 5;
    } while (byte >= 0x20);
    // Zig-zag decode without 32-bit overflow.
    return result % 2 === 1 ? -(result + 1) / 2 : result / 2;
  };

  while (index < encoded.length) {
    lat += readValue();
    lon += readValue();
    points.push({ lat: lat / factor, lon: lon / factor });
  }
  return points;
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

/** Encodes points as a polyline. Deltas are computed on rounded integers so errors don't accumulate. */
export function encodePolyline(points: LatLng[], precision = 6): string {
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

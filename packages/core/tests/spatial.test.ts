import { describe, expect, it } from 'vitest';
import { destinationPoint, haversineMeters } from '../src/geo';
import { CameraIndex } from '../src/spatial';
import type { Camera } from '../src/types';

const center = { lat: 39.95, lon: -75.165 }; // Philadelphia
function camAt(id: string, bearing: number, meters: number, type: Camera['type'] = 'alpr'): Camera {
  const p = destinationPoint(center, bearing, meters);
  return { id, lat: p.lat, lon: p.lon, type };
}

describe('CameraIndex', () => {
  it('reports its size and skips cameras with invalid coordinates', () => {
    const idx = new CameraIndex([
      camAt('a', 0, 10),
      { id: 'bad', lat: Number.NaN, lon: 0, type: 'speed' },
      { id: 'bad2', lat: 95, lon: 0, type: 'speed' },
    ]);
    expect(idx.size).toBe(1);
  });

  it('near() includes points just inside and excludes points just outside the radius', () => {
    const idx = new CameraIndex([camAt('in', 45, 495), camAt('out', 45, 505)]);
    expect(idx.near(center, 500).map((c) => c.id)).toEqual(['in']);
  });

  it('near() works in every direction at US latitudes and negative longitudes', () => {
    const cams = [0, 90, 180, 270].map((b) => camAt(`b${b}`, b, 900));
    const idx = new CameraIndex(cams);
    expect(idx.near(center, 950)).toHaveLength(4);
    expect(idx.near(center, 850)).toHaveLength(0);
  });

  it('near() works across cell borders', () => {
    // Points straddling the 0.01° grid line at lat 39.95 / lon -75.17.
    const a: Camera = { id: 'a', lat: 39.94999, lon: -75.17001, type: 'alpr' };
    const b: Camera = { id: 'b', lat: 39.95001, lon: -75.16999, type: 'alpr' };
    const idx = new CameraIndex([a, b]);
    expect(
      idx
        .near({ lat: 39.95, lon: -75.17 }, 5)
        .map((c) => c.id)
        .sort(),
    ).toEqual(['a', 'b']);
  });

  it('near() sorts by distance', () => {
    const idx = new CameraIndex([
      camAt('far', 10, 300),
      camAt('near', 200, 100),
      camAt('mid', 90, 200),
    ]);
    expect(idx.near(center, 1000).map((c) => c.id)).toEqual(['near', 'mid', 'far']);
  });

  it('near() handles radii larger than many cells', () => {
    const idx = new CameraIndex([camAt('a', 0, 40_000), camAt('b', 180, 60_000)]);
    expect(idx.near(center, 50_000).map((c) => c.id)).toEqual(['a']);
  });

  it('near() returns nothing for a zero or invalid radius', () => {
    const idx = new CameraIndex([camAt('a', 0, 1)]);
    expect(idx.near(center, -1)).toEqual([]);
    expect(idx.near(center, Number.NaN)).toEqual([]);
  });

  it('near() works across the antimeridian', () => {
    const idx = new CameraIndex([
      { id: 'w', lat: 51.8, lon: 179.9995, type: 'alpr' },
      { id: 'e', lat: 51.8, lon: -179.9995, type: 'alpr' },
    ]);
    expect(
      idx
        .near({ lat: 51.8, lon: 180 }, 100)
        .map((c) => c.id)
        .sort(),
    ).toEqual(['e', 'w']);
  });

  it('within() returns cameras inside a bbox, inclusive', () => {
    const cams: Camera[] = [
      { id: 'a', lat: 40.0, lon: -75.0, type: 'alpr' },
      { id: 'b', lat: 40.05, lon: -74.95, type: 'speed' },
      { id: 'c', lat: 40.2, lon: -75.0, type: 'red_light' },
    ];
    const idx = new CameraIndex(cams);
    expect(
      idx
        .within({ minLat: 40, minLon: -75, maxLat: 40.1, maxLon: -74.9 })
        .map((c) => c.id)
        .sort(),
    ).toEqual(['a', 'b']);
    expect(idx.within({ minLat: 41, minLon: -75, maxLat: 40, maxLon: -74 })).toEqual([]);
  });

  it('within() handles a large bbox and one crossing the antimeridian', () => {
    const idx = new CameraIndex([
      { id: 'w', lat: 52, lon: 179.5, type: 'alpr' },
      { id: 'e', lat: 52, lon: -179.5, type: 'alpr' },
      { id: 'us', lat: 40, lon: -100, type: 'alpr' },
    ]);
    expect(idx.within({ minLat: -90, minLon: -180, maxLat: 90, maxLon: 180 })).toHaveLength(3);
    expect(
      idx
        .within({ minLat: 50, minLon: 179, maxLat: 53, maxLon: -179 })
        .map((c) => c.id)
        .sort(),
    ).toEqual(['e', 'w']);
  });

  it('accepts a custom cell size', () => {
    const idx = new CameraIndex([camAt('a', 0, 100)], 0.1);
    expect(idx.near(center, 150)).toHaveLength(1);
  });

  it('near() matches a brute-force scan at every US latitude and radius', () => {
    // Longitude cells shrink with latitude (0.01° is ~1.0 km at 25°N, ~0.73 km at 49°N, ~0.36 km
    // at 71°N), so the cell window has to widen. Checked against a linear scan.
    let seed = 0x9e3779b9;
    const rnd = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    for (const lat0 of [25, 37, 48.95, 64, 71]) {
      const cams: Camera[] = Array.from({ length: 3000 }, (_, i) => ({
        id: `c${i}`,
        lat: lat0 + rnd() * 0.08,
        lon: -100.04 + rnd() * 0.08,
        type: 'alpr',
      }));
      const idx = new CameraIndex(cams);
      for (let q = 0; q < 100; q++) {
        const p = { lat: lat0 + rnd() * 0.08, lon: -100.04 + rnd() * 0.08 };
        const radius = [25, 150, 500, 800, 1200, 3000][q % 6]!;
        const expected = cams.filter((c) => haversineMeters(p, c) <= radius).map((c) => c.id);
        expect(
          idx
            .near(p, radius)
            .map((c) => c.id)
            .sort(),
        ).toEqual(expected.sort());
      }
    }
  });
});

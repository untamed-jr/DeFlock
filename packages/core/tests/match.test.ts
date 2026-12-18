import { describe, expect, it } from 'vitest';
import { destinationPoint } from '../src/geo';
import { camerasOnRoute } from '../src/match';
import { CameraIndex } from '../src/spatial';
import type { Camera, LatLng } from '../src/types';

// A 2 km route heading due north from Denver, sampled every 100 m.
const start = { lat: 39.7392, lon: -104.9903 };
const shape: LatLng[] = Array.from({ length: 21 }, (_, i) => destinationPoint(start, 0, i * 100));

function offRoute(id: string, along: number, offset: number, extra: Partial<Camera> = {}): Camera {
  const onLine = destinationPoint(start, 0, along);
  const p = destinationPoint(onLine, 90, offset);
  return { id, lat: p.lat, lon: p.lon, type: 'alpr', ...extra };
}

describe('camerasOnRoute', () => {
  it('hits a camera 20 m off the line and not one 40 m off', () => {
    const idx = new CameraIndex([offRoute('near', 550, 20), offRoute('far', 750, 40)]);
    const hits = camerasOnRoute(shape, idx);
    expect(hits.map((h) => h.camera.id)).toEqual(['near']);
    expect(hits[0]?.shapeIndex).toBe(5);
    expect(hits[0]?.distanceAlongMeters).toBeCloseTo(550, 0);
  });

  it('honors a custom buffer', () => {
    const idx = new CameraIndex([offRoute('far', 750, 40)]);
    expect(camerasOnRoute(shape, idx, { bufferMeters: 50 })).toHaveLength(1);
  });

  it('yields a single hit for a camera near two segments', () => {
    // Sits right at the vertex between segments 2 and 3.
    const idx = new CameraIndex([offRoute('vertex', 300, 5)]);
    const hits = camerasOnRoute(shape, idx);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.distanceAlongMeters).toBeCloseTo(300, 0);
  });

  it('dedupes a camera passed twice on an out-and-back route', () => {
    const outAndBack = [...shape, ...shape.slice(0, -1).reverse()];
    const idx = new CameraIndex([offRoute('c', 500, 10)]);
    expect(camerasOnRoute(outAndBack, idx)).toHaveLength(1);
  });

  it('sorts hits by distance along the route', () => {
    const idx = new CameraIndex([
      offRoute('c3', 1800, 5),
      offRoute('c1', 200, 5),
      offRoute('c2', 1000, -5),
    ]);
    expect(camerasOnRoute(shape, idx).map((h) => h.camera.id)).toEqual(['c1', 'c2', 'c3']);
  });

  it('filters by camera type', () => {
    const idx = new CameraIndex([
      offRoute('a', 200, 5, { type: 'alpr' }),
      offRoute('s', 400, 5, { type: 'speed' }),
      offRoute('r', 600, 5, { type: 'red_light' }),
    ]);
    expect(
      camerasOnRoute(shape, idx, { types: ['speed', 'red_light'] }).map((h) => h.camera.id),
    ).toEqual(['s', 'r']);
    expect(camerasOnRoute(shape, idx, { types: [] })).toEqual([]);
  });

  it('skips a camera facing perpendicular to the segment', () => {
    const idx = new CameraIndex([
      offRoute('cross', 400, 10, { directions: [90] }),
      offRoute('facing', 800, 10, { directions: [180] }),
    ]);
    expect(camerasOnRoute(shape, idx).map((h) => h.camera.id)).toEqual(['facing']);
    expect(camerasOnRoute(shape, idx, { directional: false })).toHaveLength(2);
  });

  it('finds cameras along a single long segment', () => {
    const longShape = [start, destinationPoint(start, 45, 20_000)];
    const mid = destinationPoint(start, 45, 10_000);
    const cam = destinationPoint(mid, 135, 15);
    const idx = new CameraIndex([{ id: 'x', lat: cam.lat, lon: cam.lon, type: 'alpr' }]);
    const hits = camerasOnRoute(longShape, idx);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.distanceAlongMeters).toBeCloseTo(10_000, -1);
  });

  it('handles degenerate shapes', () => {
    const idx = new CameraIndex([offRoute('a', 0, 5)]);
    expect(camerasOnRoute([], idx)).toEqual([]);
    const one = camerasOnRoute([start], idx);
    expect(one).toHaveLength(1);
    expect(one[0]?.shapeIndex).toBe(0);
    expect(camerasOnRoute([start, start, ...shape.slice(1)], idx)).toHaveLength(1);
  });

  it('matches a 500 km route against 150k cameras quickly and finds every planted camera', () => {
    let seed = 12345;
    const rnd = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    // ~500 km of winding road (~13,500 points): 30 m steps with a 1.5 km straight every 200th.
    const long: LatLng[] = [];
    let p: LatLng = { lat: 31, lon: -100 };
    let meters = 0;
    for (let i = 0; meters < 500_000; i++) {
      long.push(p);
      const step = i % 200 === 0 ? 1500 : 30;
      p = destinationPoint(p, 45 + 40 * Math.sin(i / 60), step);
      meters += step;
    }
    const lats = long.map((q) => q.lat);
    const lons = long.map((q) => q.lon);
    const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
    const [minLon, maxLon] = [Math.min(...lons), Math.max(...lons)];
    const cams: Camera[] = Array.from({ length: 150_000 }, (_, i) => ({
      id: `r${i}`,
      lat: minLat + rnd() * (maxLat - minLat),
      lon: minLon + rnd() * (maxLon - minLon),
      type: 'alpr',
    }));
    // Planted cameras 10 m to the side of every 250th segment's midpoint.
    const planted: string[] = [];
    for (let i = 100; i < long.length - 1; i += 250) {
      const a = long[i]!;
      const b = long[i + 1]!;
      const mid = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 };
      const side = destinationPoint(mid, 45 + 40 * Math.sin(i / 60) + 90, 10);
      planted.push(`p${i}`);
      cams.push({ id: `p${i}`, lat: side.lat, lon: side.lon, type: 'alpr' });
    }
    const idx = new CameraIndex(cams);
    camerasOnRoute(long.slice(0, 500), idx); // warm up
    const t0 = performance.now();
    const hits = camerasOnRoute(long, idx);
    const elapsed = performance.now() - t0;
    const ids = new Set(hits.map((h) => h.camera.id));
    for (const id of planted) expect(ids.has(id)).toBe(true);
    for (let i = 1; i < hits.length; i++) {
      expect(hits[i]!.distanceAlongMeters).toBeGreaterThanOrEqual(hits[i - 1]!.distanceAlongMeters);
    }
    // Typically ~20 ms; the bound is generous for slow CI machines.
    expect(elapsed).toBeLessThan(1000);
  });
});

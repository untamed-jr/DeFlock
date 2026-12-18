import { describe, expect, it } from 'vitest';
import {
  angleDiffDegrees,
  bearingDegrees,
  cumulativeDistances,
  destinationPoint,
  haversineMeters,
  projectToSegment,
} from '../src/geo';

describe('haversineMeters', () => {
  it('measures one degree of longitude at the equator', () => {
    expect(haversineMeters({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(111195, -0.5);
    expect(Math.abs(haversineMeters({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }) - 111195)).toBeLessThan(
      1,
    );
  });

  it('is zero for identical points and symmetric', () => {
    const a = { lat: 40.7128, lon: -74.006 };
    const b = { lat: 40.7306, lon: -73.9352 };
    expect(haversineMeters(a, a)).toBe(0);
    expect(haversineMeters(a, b)).toBeCloseTo(haversineMeters(b, a), 9);
  });

  it('shrinks longitude spans with latitude', () => {
    const d = haversineMeters({ lat: 60, lon: 0 }, { lat: 60, lon: 1 });
    expect(d).toBeGreaterThan(55500);
    expect(d).toBeLessThan(55700);
  });
});

describe('bearingDegrees', () => {
  it('points north and east', () => {
    expect(bearingDegrees({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(0, 9);
    expect(bearingDegrees({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(90, 9);
  });

  it('returns values in [0, 360)', () => {
    expect(bearingDegrees({ lat: 0, lon: 0 }, { lat: -1, lon: 0 })).toBeCloseTo(180, 9);
    expect(bearingDegrees({ lat: 0, lon: 0 }, { lat: 0, lon: -1 })).toBeCloseTo(270, 9);
    const b = bearingDegrees({ lat: 40, lon: -75 }, { lat: 40.001, lon: -75.0001 });
    expect(b).toBeGreaterThanOrEqual(0);
    expect(b).toBeLessThan(360);
  });
});

describe('angleDiffDegrees', () => {
  it('wraps around north', () => {
    expect(angleDiffDegrees(350, 10)).toBe(20);
    expect(angleDiffDegrees(10, 350)).toBe(20);
  });

  it('is between 0 and 180', () => {
    expect(angleDiffDegrees(0, 180)).toBe(180);
    expect(angleDiffDegrees(90, 90)).toBe(0);
    expect(angleDiffDegrees(-90, 270)).toBe(0);
    expect(angleDiffDegrees(725, 0)).toBe(5);
  });
});

describe('projectToSegment', () => {
  it('gives t = 0.5 at the midpoint', () => {
    const r = projectToSegment({ lat: 0, lon: 0.5 }, { lat: 0, lon: 0 }, { lat: 0, lon: 1 });
    expect(r.t).toBeCloseTo(0.5, 9);
    expect(r.distanceMeters).toBeCloseTo(0, 6);
    expect(r.point.lon).toBeCloseTo(0.5, 9);
  });

  it('clamps beyond the ends', () => {
    const a = { lat: 0, lon: 0 };
    const b = { lat: 0, lon: 1 };
    expect(projectToSegment({ lat: 0, lon: -1 }, a, b).t).toBe(0);
    expect(projectToSegment({ lat: 0, lon: 2 }, a, b).t).toBe(1);
  });

  it('measures perpendicular offset correctly at US latitudes', () => {
    // East-west street at 40°N; point 20 m north of its middle.
    const a = { lat: 40, lon: -75.001 };
    const b = { lat: 40, lon: -74.999 };
    const p = destinationPoint({ lat: 40, lon: -75 }, 0, 20);
    const r = projectToSegment(p, a, b);
    expect(r.distanceMeters).toBeCloseTo(20, 1);
    expect(r.t).toBeCloseTo(0.5, 3);
  });

  it('measures offset from a north-south street using cos(lat) scaling', () => {
    const a = { lat: 39.999, lon: -105 };
    const b = { lat: 40.001, lon: -105 };
    const p = destinationPoint({ lat: 40, lon: -105 }, 90, 25);
    expect(projectToSegment(p, a, b).distanceMeters).toBeCloseTo(25, 1);
  });

  it('handles a zero-length segment without NaN', () => {
    const a = { lat: 40, lon: -75 };
    const r = projectToSegment({ lat: 40.001, lon: -75 }, a, a);
    expect(r.t).toBe(0);
    expect(r.point).toEqual(a);
    expect(r.distanceMeters).toBeCloseTo(111.2, 0);
  });
});

describe('cumulativeDistances', () => {
  it('accumulates segment lengths', () => {
    const d = cumulativeDistances([
      { lat: 0, lon: 0 },
      { lat: 0, lon: 1 },
      { lat: 0, lon: 2 },
    ]);
    expect(d).toHaveLength(3);
    expect(d[0]).toBe(0);
    expect(d[1]).toBeCloseTo(111195, -1);
    expect(d[2]).toBeCloseTo(2 * 111195, -1);
  });

  it('handles empty and single-point shapes', () => {
    expect(cumulativeDistances([])).toEqual([]);
    expect(cumulativeDistances([{ lat: 1, lon: 1 }])).toEqual([0]);
  });
});

describe('destinationPoint', () => {
  it('round-trips with haversine and bearing', () => {
    const start = { lat: 37.7749, lon: -122.4194 };
    const end = destinationPoint(start, 45, 1000);
    expect(haversineMeters(start, end)).toBeCloseTo(1000, 3);
    expect(bearingDegrees(start, end)).toBeCloseTo(45, 2);
  });
});

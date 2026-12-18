import { describe, expect, it } from 'vitest';
import { cumulativeDistances, destinationPoint } from '../src/geo';
import { createOffRouteDetector, snapToRoute } from '../src/progress';
import type { LatLng, Maneuver, Route, RouteProgress } from '../src/index';

const start = { lat: 39.7392, lon: -104.9903 };
const shape: LatLng[] = Array.from({ length: 21 }, (_, i) => destinationPoint(start, 0, i * 100));
const total = cumulativeDistances(shape).at(-1)!;

function man(type: Maneuver['type'], b: number, e: number, timeSeconds: number): Maneuver {
  return {
    type,
    instruction: type,
    streetNames: [],
    beginShapeIndex: b,
    endShapeIndex: e,
    lengthMeters: (e - b) * 100,
    timeSeconds,
  };
}

const route: Route = {
  id: 'r',
  shape,
  distanceMeters: total,
  durationSeconds: 200,
  maneuvers: [man('depart', 0, 10, 100), man('straight', 10, 20, 100), man('arrive', 20, 20, 0)],
  summary: '',
};

function at(along: number, eastOffset = 0): LatLng {
  return destinationPoint(destinationPoint(start, 0, along), 90, eastOffset);
}

describe('snapToRoute', () => {
  it('gives the correct remaining distance mid-route, within 1%', () => {
    const p = snapToRoute(route, at(750, 10));
    expect(p.shapeIndex).toBe(7);
    expect(p.offsetMeters).toBeCloseTo(10, 1);
    expect(p.distanceAlongMeters).toBeCloseTo(750, 0);
    expect(Math.abs(p.remainingMeters - 1250) / 1250).toBeLessThan(0.01);
    expect(p.snapped.lat).toBeCloseTo(at(750).lat, 6);
  });

  it('reports the upcoming maneuver and the distance to it', () => {
    const p = snapToRoute(route, at(750));
    expect(p.maneuverIndex).toBe(1);
    expect(p.distanceToManeuverMeters).toBeCloseTo(250, 0);
    const late = snapToRoute(route, at(1500));
    expect(late.maneuverIndex).toBe(2);
    expect(late.distanceToManeuverMeters).toBeCloseTo(500, 0);
  });

  it('derives remaining time from maneuver times', () => {
    expect(snapToRoute(route, at(750)).remainingSeconds).toBeCloseTo(125, 0);
    expect(snapToRoute(route, at(0)).remainingSeconds).toBeCloseTo(200, 6);
    expect(snapToRoute(route, at(1500)).remainingSeconds).toBeCloseTo(50, 0);
  });

  it('clamps before the start and after the end', () => {
    const before = snapToRoute(route, at(-100));
    expect(before.distanceAlongMeters).toBe(0);
    expect(before.offsetMeters).toBeCloseTo(100, 0);
    expect(before.maneuverIndex).toBe(1);
    const after = snapToRoute(route, at(2100));
    expect(after.remainingMeters).toBeCloseTo(0, 6);
    expect(after.remainingSeconds).toBeCloseTo(0, 6);
    expect(after.maneuverIndex).toBe(2);
    expect(after.distanceToManeuverMeters).toBeCloseTo(0, 6);
  });

  it('scales remaining distance to the route total when the shape length differs', () => {
    const p = snapToRoute({ ...route, distanceMeters: total * 1.1 }, at(1000));
    expect(p.remainingMeters).toBeCloseTo(total * 1.1 * 0.5, 0);
  });

  it('uses the hint to pick the right pass on an out-and-back route', () => {
    const back = [...shape, ...shape.slice(0, -1).reverse()];
    const r: Route = { ...route, shape: back, distanceMeters: 4000, maneuvers: [] };
    const p = at(500, 2);
    expect(snapToRoute(r, p).shapeIndex).toBe(5);
    const later = snapToRoute(r, p, 30);
    expect(later.shapeIndex).toBe(34);
    expect(later.distanceAlongMeters).toBeCloseTo(3500, 0);
  });

  it('falls back to a full search when the hint is far off', () => {
    const p = snapToRoute(route, at(300, 5), 18);
    expect(p.shapeIndex).toBe(3);
    expect(p.offsetMeters).toBeCloseTo(5, 0);
  });

  it('handles a route with no maneuvers', () => {
    const p = snapToRoute({ ...route, maneuvers: [] }, at(500));
    expect(p.maneuverIndex).toBe(-1);
    expect(p.remainingSeconds).toBeCloseTo(150, 0);
    expect(p.distanceToManeuverMeters).toBeCloseTo(1500, 0);
  });

  it('handles single-point routes and rejects empty ones', () => {
    const p = snapToRoute({ ...route, shape: [start], maneuvers: [] }, at(50));
    expect(p.shapeIndex).toBe(0);
    expect(p.offsetMeters).toBeCloseTo(50, 0);
    expect(p.remainingMeters).toBe(0);
    expect(() => snapToRoute({ ...route, shape: [] }, start)).toThrow(TypeError);
  });
});

describe('createOffRouteDetector', () => {
  const progress = (offsetMeters: number): RouteProgress => ({
    ...snapToRoute(route, at(500)),
    offsetMeters,
  });

  it('requires 2 consecutive off-route fixes', () => {
    const isOff = createOffRouteDetector();
    expect(isOff(progress(80), 10)).toBe(false);
    expect(isOff(progress(80), 10)).toBe(true);
    expect(isOff(progress(80), 10)).toBe(true);
  });

  it('resets on any on-route fix', () => {
    const isOff = createOffRouteDetector();
    expect(isOff(progress(80), 5)).toBe(false);
    expect(isOff(progress(10), 5)).toBe(false);
    expect(isOff(progress(80), 5)).toBe(false);
    expect(isOff(progress(80), 5)).toBe(true);
  });

  it('adds GPS accuracy to the threshold', () => {
    const isOff = createOffRouteDetector();
    expect(isOff(progress(60), 30)).toBe(false);
    expect(isOff(progress(60), 30)).toBe(false);
    expect(isOff(progress(60), 10)).toBe(false);
    expect(isOff(progress(60), 10)).toBe(true);
  });

  it('treats an invalid accuracy as zero and honors custom options', () => {
    const isOff = createOffRouteDetector({ thresholdMeters: 20, consecutive: 3 });
    expect(isOff(progress(25), Number.NaN)).toBe(false);
    expect(isOff(progress(25), -5)).toBe(false);
    expect(isOff(progress(25), 0)).toBe(true);
  });
});

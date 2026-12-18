import { describe, expect, it } from '@jest/globals';

import { isUsableFix, toFix } from '../src/nav/fix';

const coords = { latitude: 37.5, longitude: -122.25, accuracy: 5, heading: 90, speed: 12 };

describe('toFix', () => {
  it('copies a normal location', () => {
    expect(toFix({ coords, timestamp: 1000 })).toEqual({
      lat: 37.5,
      lon: -122.25,
      accuracy: 5,
      heading: 90,
      speed: 12,
      timestamp: 1000,
    });
  });

  it('treats heading -1 and null as unknown', () => {
    expect(toFix({ coords: { ...coords, heading: -1 }, timestamp: 1 }).heading).toBeUndefined();
    expect(toFix({ coords: { ...coords, heading: null }, timestamp: 1 }).heading).toBeUndefined();
    expect(toFix({ coords: { ...coords, heading: NaN }, timestamp: 1 }).heading).toBeUndefined();
    expect('heading' in toFix({ coords: { ...coords, heading: -1 }, timestamp: 1 })).toBe(false);
  });

  it('keeps heading 0 (due north) and wraps 360', () => {
    expect(toFix({ coords: { ...coords, heading: 0 }, timestamp: 1 }).heading).toBe(0);
    expect(toFix({ coords: { ...coords, heading: 360 }, timestamp: 1 }).heading).toBe(0);
  });

  it('treats negative and null speed as unknown, and keeps 0 (stopped)', () => {
    expect(toFix({ coords: { ...coords, speed: -1 }, timestamp: 1 }).speed).toBeUndefined();
    expect(toFix({ coords: { ...coords, speed: null }, timestamp: 1 }).speed).toBeUndefined();
    expect(toFix({ coords: { ...coords, speed: 0 }, timestamp: 1 }).speed).toBe(0);
  });

  it('makes unknown accuracy unusable instead of perfect', () => {
    const unknown = toFix({ coords: { ...coords, accuracy: null }, timestamp: 1 });
    expect(unknown.accuracy).toBe(Number.POSITIVE_INFINITY);
    expect(isUsableFix(unknown)).toBe(false);
    expect(toFix({ coords: { ...coords, accuracy: -1 }, timestamp: 1 }).accuracy).toBe(
      Number.POSITIVE_INFINITY,
    );
  });
});

describe('isUsableFix', () => {
  it('accepts fixes up to 100 m accuracy and rejects worse or invalid ones', () => {
    const fix = toFix({ coords, timestamp: 1 });
    expect(isUsableFix(fix)).toBe(true);
    expect(isUsableFix({ ...fix, accuracy: 100 })).toBe(true);
    expect(isUsableFix({ ...fix, accuracy: 101 })).toBe(false);
    expect(isUsableFix({ ...fix, lat: NaN })).toBe(false);
    expect(isUsableFix({ ...fix, lat: 91 })).toBe(false);
  });
});

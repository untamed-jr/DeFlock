import { describe, expect, it } from 'vitest';
import { isRelevantToTravel } from '../src/direction';
import type { Camera } from '../src/types';

const base: Camera = { id: 'c', lat: 40, lon: -75, type: 'alpr' };

describe('isRelevantToTravel', () => {
  it('treats cameras without a known direction as relevant', () => {
    expect(isRelevantToTravel(base, 0)).toBe(true);
    expect(isRelevantToTravel({ ...base, directions: [] }, 123)).toBe(true);
  });

  it('skips a camera facing perpendicular to travel', () => {
    expect(isRelevantToTravel({ ...base, directions: [90] }, 0)).toBe(false);
    expect(isRelevantToTravel({ ...base, directions: [270] }, 0)).toBe(false);
  });

  it('accepts a camera facing oncoming or same-direction traffic', () => {
    expect(isRelevantToTravel({ ...base, directions: [180] }, 0)).toBe(true);
    expect(isRelevantToTravel({ ...base, directions: [0] }, 0)).toBe(true);
    expect(isRelevantToTravel({ ...base, directions: [350] }, 10)).toBe(true);
  });

  it('honors the tolerance, inclusively', () => {
    expect(isRelevantToTravel({ ...base, directions: [60] }, 0)).toBe(true);
    expect(isRelevantToTravel({ ...base, directions: [61] }, 0)).toBe(false);
    expect(isRelevantToTravel({ ...base, directions: [30] }, 0, 20)).toBe(false);
  });

  it('matches if any of several directions matches', () => {
    expect(isRelevantToTravel({ ...base, directions: [90, 200] }, 0)).toBe(true);
    expect(isRelevantToTravel({ ...base, directions: [90, 270] }, 0)).toBe(false);
  });

  it('treats an unknown travel bearing as relevant', () => {
    expect(isRelevantToTravel({ ...base, directions: [90] }, Number.NaN)).toBe(true);
  });
});

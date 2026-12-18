import { describe, expect, it } from 'vitest';
import { decodeDataset, encodeDataset } from '../src/dataset';
import type { Camera } from '../src/types';

const cams: Camera[] = [
  { id: 'osm-n1', lat: 40.712776, lon: -74.005974, type: 'alpr', directions: [90, 270] },
  { id: 'osm-n2', lat: 34.052235, lon: -118.243683, type: 'speed' },
  { id: 'osm-n3', lat: 41.878113, lon: -87.629799, type: 'red_light' },
];

describe('dataset codec', () => {
  it('round-trips exactly', () => {
    const decoded = decodeDataset(encodeDataset(cams, '2026-12-18T00:00:00Z'));
    expect(decoded.generatedAt).toBe('2026-12-18T00:00:00Z');
    expect(decoded.cameras).toEqual(cams);
  });

  it('rejects an invalid payload', () => {
    expect(() => decodeDataset({ v: 2 } as never)).toThrow(TypeError);
  });

  it('skips malformed rows', () => {
    const decoded = decodeDataset({ v: 1, t: 'x', c: [['a', 1, 2, 9 as 0]] });
    expect(decoded.cameras).toEqual([]);
  });
});

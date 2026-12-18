import { describe, expect, it } from 'vitest';
import { decodeDataset, encodeDataset, type CompactDataset } from '../src/dataset';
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

  it('skips malformed rows and drops malformed directions instead of throwing', () => {
    const data = {
      v: 1,
      t: 'x',
      c: [
        null,
        'junk',
        ['a', 30_000_000, -97_000_000, 0, 'north'],
        ['b', 1, 2, 1, [90, 'x', null]],
      ],
    } as unknown as CompactDataset;
    const { cameras } = decodeDataset(data);
    expect(cameras).toEqual([
      { id: 'a', lat: 30, lon: -97, type: 'alpr' },
      { id: 'b', lat: 0.000001, lon: 0.000002, type: 'speed', directions: [90] },
    ]);
  });
});

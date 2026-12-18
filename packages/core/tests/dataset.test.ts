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

  it('rejects a payload whose build time is not a string', () => {
    // The app compares build times to pick the newer data, so a missing one can't be defaulted.
    for (const t of [undefined, null, 1734480000, { at: 'now' }]) {
      const data = { v: 1, t, c: [['a', 1, 2, 0]] } as unknown as CompactDataset;
      expect(() => decodeDataset(data), JSON.stringify(t)).toThrow(TypeError);
    }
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
  describe('operator table', () => {
    const rt = (c: Camera[]) => decodeDataset(encodeDataset(c, 't')).cameras;

    it('round-trips operator with and without directions', () => {
      const withOp: Camera[] = [
        { id: 'a', lat: 1, lon: 2, type: 'alpr', directions: [90], operator: 'City PD' },
        { id: 'b', lat: 3, lon: 4, type: 'alpr', operator: 'City PD' },
        { id: 'c', lat: 5, lon: 6, type: 'speed', operator: 'County' },
        { id: 'd', lat: 7, lon: 8, type: 'red_light' },
      ];
      expect(rt(withOp)).toEqual(withOp);
    });

    it('stores each distinct operator once and omits the 6th element when absent', () => {
      const data = encodeDataset(
        [
          { id: 'a', lat: 1, lon: 2, type: 'alpr', operator: 'X' },
          { id: 'b', lat: 1, lon: 2, type: 'alpr', operator: 'X' },
          { id: 'c', lat: 1, lon: 2, type: 'alpr', directions: [5] },
        ],
        't',
      );
      expect(data.o).toEqual(['X']);
      expect(data.c[0]).toEqual(['a', 1_000_000, 2_000_000, 0, 0, 0]);
      expect(data.c[2]).toEqual(['c', 1_000_000, 2_000_000, 0, [5]]);
    });

    it('falls back to brand and does not invent brand on decode', () => {
      const out = rt([{ id: 'a', lat: 1, lon: 2, type: 'alpr', brand: 'Acme' }]);
      expect(out).toEqual([{ id: 'a', lat: 1, lon: 2, type: 'alpr', operator: 'Acme' }]);
      expect(out[0]).not.toHaveProperty('brand');
    });

    it('prefers operator over brand', () => {
      const out = rt([{ id: 'a', lat: 1, lon: 2, type: 'alpr', operator: 'O', brand: 'B' }]);
      expect(out[0]?.operator).toBe('O');
    });

    it('omits o when no camera has an operator', () => {
      expect(encodeDataset(cams, 't').o).toBeUndefined();
    });

    it('ignores out-of-range, negative, non-integer or non-number indexes', () => {
      const data = {
        v: 1,
        t: 't',
        o: ['A', 5 as unknown as string],
        c: [
          ['a', 1, 2, 0, 0, 7],
          ['b', 1, 2, 0, 0, -1],
          ['c', 1, 2, 0, 0, 0.5],
          ['d', 1, 2, 0, 0, '0'],
          ['e', 1, 2, 0, 0, 1],
          ['f', 1, 2, 0, [10], 0],
        ],
      } as unknown as CompactDataset;
      expect(decodeDataset(data).cameras).toEqual([
        { id: 'a', lat: 0.000001, lon: 0.000002, type: 'alpr' },
        { id: 'b', lat: 0.000001, lon: 0.000002, type: 'alpr' },
        { id: 'c', lat: 0.000001, lon: 0.000002, type: 'alpr' },
        { id: 'd', lat: 0.000001, lon: 0.000002, type: 'alpr' },
        { id: 'e', lat: 0.000001, lon: 0.000002, type: 'alpr' },
        { id: 'f', lat: 0.000001, lon: 0.000002, type: 'alpr', directions: [10], operator: 'A' },
      ]);
    });

    it('decodes an old file with no o table, and tolerates a malformed o', () => {
      const old = { v: 1, t: 't', c: [['a', 1, 2, 0, [1], 0]] } as unknown as CompactDataset;
      expect(decodeDataset(old).cameras[0]).toEqual({
        id: 'a',
        lat: 0.000001,
        lon: 0.000002,
        type: 'alpr',
        directions: [1],
      });
      const bad = { ...old, o: 'nope' } as unknown as CompactDataset;
      expect(decodeDataset(bad).cameras).toHaveLength(1);
    });
  });
});

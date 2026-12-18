import { describe, expect, it } from 'vitest';
import { decodePolyline, encodePolyline } from '../src/polyline';

describe('polyline', () => {
  it("decodes Google's documented sample at precision 5", () => {
    const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5);
    expect(pts).toHaveLength(3);
    expect(pts[0]?.lat).toBeCloseTo(38.5, 9);
    expect(pts[0]?.lon).toBeCloseTo(-120.2, 9);
    expect(pts[1]?.lat).toBeCloseTo(40.7, 9);
    expect(pts[1]?.lon).toBeCloseTo(-120.95, 9);
    expect(pts[2]?.lat).toBeCloseTo(43.252, 9);
    expect(pts[2]?.lon).toBeCloseTo(-126.453, 9);
  });

  it("encodes Google's documented sample at precision 5", () => {
    expect(
      encodePolyline(
        [
          { lat: 38.5, lon: -120.2 },
          { lat: 40.7, lon: -120.95 },
          { lat: 43.252, lon: -126.453 },
        ],
        5,
      ),
    ).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  });

  it('round-trips at precision 6 (the default) to 1e-6', () => {
    const pts = [
      { lat: 40.712776, lon: -74.005974 },
      { lat: 40.712801, lon: -74.005901 },
      { lat: 40.7135, lon: -74.0049 },
      { lat: -33.868819, lon: 151.209295 },
      { lat: 0, lon: 0 },
      { lat: -0.000001, lon: 179.999999 },
    ];
    const decoded = decodePolyline(encodePolyline(pts));
    expect(decoded).toHaveLength(pts.length);
    decoded.forEach((p, i) => {
      expect(Math.abs(p.lat - pts[i]!.lat)).toBeLessThanOrEqual(1e-6);
      expect(Math.abs(p.lon - pts[i]!.lon)).toBeLessThanOrEqual(1e-6);
    });
  });

  it('rounds sub-precision values symmetrically', () => {
    const decoded = decodePolyline(
      encodePolyline([
        { lat: 1.0000004, lon: -1.0000004 },
        { lat: 1.0000006, lon: -1.0000006 },
      ]),
    );
    expect(decoded[0]).toEqual({ lat: 1, lon: -1 });
    expect(decoded[1]).toEqual({ lat: 1.000001, lon: -1.000001 });
  });

  it('handles empty input', () => {
    expect(decodePolyline('')).toEqual([]);
    expect(encodePolyline([])).toBe('');
  });

  it('throws on a truncated polyline', () => {
    expect(() => decodePolyline('_p~iF~ps|U_')).toThrow(TypeError);
    expect(() => decodePolyline('_p~iF')).toThrow(TypeError);
  });
});

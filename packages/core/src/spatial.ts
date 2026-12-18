import { haversineMeters } from './geo';
import type { Camera, LatLng } from './types';

export interface BBox {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

/** Conservative (slightly short) meters per degree, so cell windows always cover the radius. */
const METERS_PER_DEGREE_MIN = 110_000;
const DEG = Math.PI / 180;

function isValid(c: Camera): boolean {
  return (
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lon) &&
    c.lat >= -90 &&
    c.lat <= 90 &&
    c.lon >= -180 &&
    c.lon <= 180
  );
}

/**
 * A uniform lat/lon grid over cameras for fast radius and bounding-box queries.
 * Built once per dataset; queries are allocation-light and safe to run on every GPS fix.
 */
export class CameraIndex {
  private readonly cell: number;
  private readonly lonCells: number;
  private readonly latCells: number;
  private readonly grid = new Map<number, Camera[]>();
  private readonly all: Camera[] = [];

  constructor(cameras: Camera[], cellDegrees = 0.01) {
    this.cell = Number.isFinite(cellDegrees) && cellDegrees > 0 ? cellDegrees : 0.01;
    this.lonCells = Math.ceil(360 / this.cell);
    this.latCells = Math.ceil(180 / this.cell);
    for (const cam of cameras) {
      if (!isValid(cam)) continue;
      this.all.push(cam);
      const key = this.key(this.latIndex(cam.lat), this.lonIndex(cam.lon));
      const bucket = this.grid.get(key);
      if (bucket) bucket.push(cam);
      else this.grid.set(key, [cam]);
    }
  }

  /** Number of indexed cameras. */
  get size(): number {
    return this.all.length;
  }

  /** Cameras within `radiusMeters` of `p`, nearest first. */
  near(p: LatLng, radiusMeters: number): Camera[] {
    if (!(radiusMeters >= 0) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return [];
    const dLat = radiusMeters / METERS_PER_DEGREE_MIN;
    const edgeLat = Math.min(89.9, Math.abs(p.lat) + dLat);
    const dLon = radiusMeters / (METERS_PER_DEGREE_MIN * Math.cos(edgeLat * DEG));
    const found: Array<{ cam: Camera; d: number }> = [];
    const consider = (cam: Camera): void => {
      const d = haversineMeters(p, cam);
      if (d <= radiusMeters) found.push({ cam, d });
    };
    this.scan(p.lat - dLat, p.lat + dLat, p.lon - dLon, p.lon + dLon, consider);
    found.sort((a, b) => a.d - b.d);
    return found.map((f) => f.cam);
  }

  /**
   * Cameras inside `bbox` (edges inclusive). A bbox with `minLon > maxLon` is read as crossing
   * the antimeridian.
   */
  within(bbox: BBox): Camera[] {
    const { minLat, minLon, maxLat, maxLon } = bbox;
    if (![minLat, minLon, maxLat, maxLon].every(Number.isFinite) || minLat > maxLat) return [];
    const crosses = minLon > maxLon;
    const out: Camera[] = [];
    const taken = new Set<Camera>();
    const consider = (cam: Camera): void => {
      if (taken.has(cam) || cam.lat < minLat || cam.lat > maxLat) return;
      const inLon = crosses
        ? cam.lon >= minLon || cam.lon <= maxLon
        : cam.lon >= minLon && cam.lon <= maxLon;
      if (inLon) {
        taken.add(cam);
        out.push(cam);
      }
    };
    if (crosses) {
      this.scan(minLat, maxLat, minLon, 180, consider);
      // Both halves can touch the cell at ±180; `taken` keeps each camera once.
      this.scan(minLat, maxLat, -180, maxLon, consider);
    } else {
      this.scan(minLat, maxLat, minLon, maxLon, consider);
    }
    return out;
  }

  /**
   * Visits each camera in the grid cells overlapping the window once. Longitudes outside
   * [-180, 180] wrap. Falls back to a linear scan when the window covers more cells than cameras.
   */
  private scan(
    minLat: number,
    maxLat: number,
    minLon: number,
    maxLon: number,
    visit: (cam: Camera) => void,
  ): void {
    const lat0 = this.latIndex(Math.max(-90, minLat));
    const lat1 = this.latIndex(Math.min(90, maxLat));
    const lonSpan = maxLon - minLon;
    const rawLon0 = Math.floor((minLon + 180) / this.cell);
    const rawLon1 = Math.floor((maxLon + 180) / this.cell);
    const lonCount =
      lonSpan >= 360 ? this.lonCells : Math.min(this.lonCells, rawLon1 - rawLon0 + 1);
    const cellCount = (lat1 - lat0 + 1) * lonCount;
    if (cellCount > this.all.length) {
      // Cheaper to look at every camera; callers re-check exact bounds.
      for (const cam of this.all) visit(cam);
      return;
    }
    const seen = new Set<number>();
    for (let li = lat0; li <= lat1; li++) {
      for (let k = 0; k < lonCount; k++) {
        const key = this.key(li, this.wrapLon(rawLon0 + k));
        if (seen.has(key)) continue;
        seen.add(key);
        const bucket = this.grid.get(key);
        if (bucket) for (const cam of bucket) visit(cam);
      }
    }
  }

  private latIndex(lat: number): number {
    return Math.min(this.latCells - 1, Math.floor((lat + 90) / this.cell));
  }

  private lonIndex(lon: number): number {
    return this.wrapLon(Math.floor((lon + 180) / this.cell));
  }

  private wrapLon(i: number): number {
    const m = i % this.lonCells;
    return m < 0 ? m + this.lonCells : m;
  }

  private key(latIdx: number, lonIdx: number): number {
    return latIdx * this.lonCells + lonIdx;
  }
}

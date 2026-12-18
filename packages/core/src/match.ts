import { bearingDegrees, cumulativeDistances, haversineMeters, projectToSegment } from './geo';
import { isRelevantToTravel } from './direction';
import type { CameraIndex } from './spatial';
import type { Camera, CameraType, LatLng } from './types';

export interface RouteCameraHit {
  camera: Camera;
  /** Index of the shape point that starts the segment the camera sits beside. */
  shapeIndex: number;
  /** Distance from the route start to the camera's projection on the route, in meters. */
  distanceAlongMeters: number;
}

export interface CamerasOnRouteOptions {
  /** Max distance from the route line, in meters. Default 25. */
  bufferMeters?: number;
  /** Camera types to include. Default: all types. */
  types?: CameraType[];
  /**
   * Only count cameras whose facing direction suits travel along the segment they sit beside
   * (see `isRelevantToTravel`; cameras with unknown direction always count). Default true, per the
   * spec's scoring rule. Pass false to match on distance alone.
   */
  directional?: boolean;
}

const METERS_PER_DEGREE_LAT = 111_000;
const DEG = Math.PI / 180;

/**
 * Cameras within `bufferMeters` of the route line, sorted by distance along the route and
 * deduplicated by camera id (the closest pass to the line wins; ties go to the earlier one).
 */
export function camerasOnRoute(
  shape: LatLng[],
  index: CameraIndex,
  opts: CamerasOnRouteOptions = {},
): RouteCameraHit[] {
  const buffer = opts.bufferMeters ?? 25;
  const types = opts.types ? new Set(opts.types) : null;
  const directional = opts.directional ?? true;
  if (shape.length === 0 || (types && types.size === 0)) return [];

  const best = new Map<string, RouteCameraHit & { offset: number }>();
  const consider = (cam: Camera, shapeIndex: number, along: number, offset: number): void => {
    if (types && !types.has(cam.type)) return;
    const prev = best.get(cam.id);
    if (!prev || offset < prev.offset) {
      best.set(cam.id, { camera: cam, shapeIndex, distanceAlongMeters: along, offset });
    }
  };

  if (shape.length === 1) {
    const p = shape[0]!;
    for (const cam of index.near(p, buffer)) consider(cam, 0, 0, haversineMeters(p, cam));
  } else {
    const cum = cumulativeDistances(shape);
    const padLat = buffer / METERS_PER_DEGREE_LAT;
    for (let i = 0; i < shape.length - 1; i++) {
      const a = shape[i]!;
      const b = shape[i + 1]!;
      const segLen = cum[i + 1]! - cum[i]!;
      if (segLen === 0 && i > 0) continue; // duplicate point; the neighbours cover it
      const maxAbsLat = Math.min(89, Math.max(Math.abs(a.lat), Math.abs(b.lat)) + padLat);
      const padLon = buffer / (METERS_PER_DEGREE_LAT * Math.cos(maxAbsLat * DEG));
      const candidates = index.within({
        minLat: Math.min(a.lat, b.lat) - padLat,
        maxLat: Math.max(a.lat, b.lat) + padLat,
        minLon: Math.min(a.lon, b.lon) - padLon,
        maxLon: Math.max(a.lon, b.lon) + padLon,
      });
      if (candidates.length === 0) continue;
      const segBearing = segLen > 0 ? bearingDegrees(a, b) : Number.NaN;
      for (const cam of candidates) {
        const proj = projectToSegment(cam, a, b);
        if (proj.distanceMeters > buffer) continue;
        if (directional && !isRelevantToTravel(cam, segBearing)) continue;
        consider(cam, i, cum[i]! + proj.t * segLen, proj.distanceMeters);
      }
    }
  }

  return [...best.values()]
    .sort((x, y) => x.distanceAlongMeters - y.distanceAlongMeters)
    .map(({ camera, shapeIndex, distanceAlongMeters }) => ({
      camera,
      shapeIndex,
      distanceAlongMeters,
    }));
}

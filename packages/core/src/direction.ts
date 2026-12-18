import { angleDiffDegrees } from './geo';
import type { Camera } from './types';

/**
 * Whether a camera can see traffic moving on `travelBearing`.
 *
 * Cameras with no known direction count as relevant. Otherwise a camera is relevant when any of its
 * facing directions is within `toleranceDeg` of the travel bearing (reads rear plates) or of the
 * opposite bearing (faces oncoming traffic, reads front plates). A camera facing across the road
 * (for example on a cross street) is not relevant. An unknown travel bearing counts as relevant.
 */
export function isRelevantToTravel(
  camera: Camera,
  travelBearing: number,
  toleranceDeg = 60,
): boolean {
  const dirs = camera.directions;
  if (!dirs || dirs.length === 0 || !Number.isFinite(travelBearing)) return true;
  return dirs.some(
    (d) =>
      !Number.isFinite(d) ||
      angleDiffDegrees(d, travelBearing) <= toleranceDeg ||
      angleDiffDegrees(d, travelBearing + 180) <= toleranceDeg,
  );
}

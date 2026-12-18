import {
  angleDiffDegrees,
  bearingDegrees,
  haversineMeters,
  isRelevantToTravel,
  type Camera,
  type CameraIndex,
  type CameraType,
  type LatLng,
} from '@sightroute/core';

export interface CameraAhead {
  camera: Camera;
  distanceMeters: number;
}

/** How far ahead Drive mode looks for the "next camera" readout. */
export const LOOKAHEAD_METERS = 3000;
const AHEAD_TOLERANCE_DEG = 60;

/**
 * The closest camera of the given types that is ahead of the driver (within 60° of the heading)
 * and faces their direction of travel. With no heading yet, nothing counts as "ahead".
 */
export function nearestCameraAhead(
  index: CameraIndex,
  position: LatLng,
  headingDegrees: number | undefined,
  types: readonly CameraType[],
  radiusMeters = LOOKAHEAD_METERS,
): CameraAhead | null {
  if (headingDegrees === undefined || !Number.isFinite(headingDegrees)) return null;
  let best: CameraAhead | null = null;
  for (const camera of index.near(position, radiusMeters)) {
    if (!types.includes(camera.type)) continue;
    if (angleDiffDegrees(bearingDegrees(position, camera), headingDegrees) > AHEAD_TOLERANCE_DEG) {
      continue;
    }
    if (!isRelevantToTravel(camera, headingDegrees)) continue;
    const distanceMeters = haversineMeters(position, camera);
    if (!best || distanceMeters < best.distanceMeters) best = { camera, distanceMeters };
  }
  return best;
}

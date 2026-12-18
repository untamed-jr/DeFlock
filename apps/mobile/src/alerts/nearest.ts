import {
  AHEAD_TOLERANCE_DEG,
  CAMERA_TYPES,
  camerasOnRoute,
  angleDiffDegrees,
  bearingDegrees,
  haversineMeters,
  isRelevantToTravel,
  type Camera,
  type CameraIndex,
  type CameraType,
  type LatLng,
  type Route,
} from '@sightroute/core';

export interface CameraAhead {
  camera: Camera;
  distanceMeters: number;
}

/** How far ahead Drive mode looks for the "next camera" readout. */
export const LOOKAHEAD_METERS = 3000;

/**
 * The closest camera of the given types that is ahead of the driver (within 60° of the heading,
 * the same test the alert engine uses) and faces their direction of travel. With no heading yet, nothing counts as "ahead".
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

/** A camera this close to the route line counts as being on the route. */
export const ROUTE_ALERT_BUFFER_METERS = 40;

/**
 * Ids of the cameras of the given types within 40 m of the route line. In route mode only these
 * alert, which keeps out cameras on parallel streets and overpasses. Matched on distance alone;
 * the alert engine still checks which way each camera faces. Compute once per route or reroute.
 */
export function routeCameraIds(
  route: Route,
  index: CameraIndex,
  types: readonly CameraType[],
): Set<string> {
  const hits = camerasOnRoute(route.shape, index, {
    bufferMeters: ROUTE_ALERT_BUFFER_METERS,
    types: [...types],
    directional: false,
  });
  return new Set(hits.map((hit) => hit.camera.id));
}

/** The part of the trip state the route filter needs; the navigation session sends it per fix. */
export interface RouteAlertContext {
  /** The route being followed. Undefined in Drive mode. */
  route?: Route;
  offRoute: boolean;
}

/**
 * Makes the function that answers, for one fix, which cameras may start an alert: the ids of the
 * cameras on the route, or null for no filter (off the route, Drive mode, no camera data). Off
 * the route every camera ahead alerts, because the route line no longer says which road the
 * driver is on.
 *
 * Call it with the state of the fix being handled and pass the result along with that fix. The
 * set is matched once per route and camera index and reused until either changes, so it is ready
 * for the first fix and after a reroute without waiting for a render.
 *
 * Cameras of every type are in the set: which types alert is the alert engine's decision, and
 * the user can change it during a trip.
 */
export function createRouteAlertFilter(): (
  context: RouteAlertContext,
  index: CameraIndex | null,
) => ReadonlySet<string> | null {
  let cached: { route: Route; index: CameraIndex; ids: ReadonlySet<string> } | null = null;
  return (context, index) => {
    const { route } = context;
    if (!route || !index || context.offRoute) return null;
    if (!cached || cached.route !== route || cached.index !== index) {
      cached = { route, index, ids: routeCameraIds(route, index, CAMERA_TYPES) };
    }
    return cached.ids;
  };
}

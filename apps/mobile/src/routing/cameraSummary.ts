import {
  CAMERA_TYPES,
  camerasOnRoute,
  type CameraIndex,
  type CameraType,
  type PlannedRoutes,
  type Route,
  type RouteCameraHit,
  type ScoredRoute,
} from '@sightroute/core';

/** Cameras of every alert type on one route, for display. */
export interface RouteCameraSummary {
  count: number;
  /** Distinct types present, in `CAMERA_TYPES` order. */
  types: CameraType[];
  hits: RouteCameraHit[];
}

export const EMPTY_SUMMARY: RouteCameraSummary = Object.freeze({
  count: 0,
  types: [],
  hits: [],
}) as RouteCameraSummary;

/**
 * Camera types a Privacy route plans around: plate readers, plus speed and red-light cameras
 * when the user turned on "Also avoid speed & red-light cameras".
 */
export function avoidTypesFor(avoidEnforcementCameras: boolean): CameraType[] {
  return avoidEnforcementCameras ? ['alpr', 'speed', 'red_light'] : ['alpr'];
}

/**
 * Counts the cameras of the given alert types on a route. The planner only counts the types it
 * avoids, so the route card uses this to show everything the driver will pass.
 */
export function summarizeRouteCameras(
  route: Route,
  index: CameraIndex | null,
  types: readonly CameraType[],
): RouteCameraSummary {
  if (!index || types.length === 0) return EMPTY_SUMMARY;
  const hits = camerasOnRoute(route.shape, index, { types: [...types] });
  const present = new Set(hits.map((h) => h.camera.type));
  return { count: hits.length, types: CAMERA_TYPES.filter((t) => present.has(t)), hits };
}

/** The fastest route of a plan. */
export function fastestRoute(plan: PlannedRoutes): ScoredRoute | undefined {
  return [...plan.routes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];
}

/** Whole minutes `route` takes over `fastest`, never negative. */
export function extraMinutes(route: Route, fastest: Route | undefined): number {
  if (!fastest) return 0;
  return Math.max(0, Math.round((route.durationSeconds - fastest.durationSeconds) / 60));
}

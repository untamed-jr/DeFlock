import type { Fix, Maneuver, PlannedRoutes, Route, ScoredRoute } from '@sightroute/core';

/** About 111 m per 0.001° of longitude on the equator. */
export const DEG_PER_METER = 1 / 111_195;

function maneuver(partial: Partial<Maneuver>): Maneuver {
  return {
    type: 'straight',
    instruction: 'Continue.',
    streetNames: [],
    beginShapeIndex: 0,
    endShapeIndex: 1,
    lengthMeters: 0,
    timeSeconds: 0,
    ...partial,
  };
}

/** A straight route due east along the equator, `lengthMeters` long, starting at lon 0. */
export function eastRoute(id = 'east', lengthMeters = 2000, lat = 0): ScoredRoute {
  const route: Route = {
    id,
    shape: [
      { lat, lon: 0 },
      { lat, lon: lengthMeters * DEG_PER_METER },
    ],
    distanceMeters: lengthMeters,
    durationSeconds: lengthMeters / 10,
    summary: 'First Street',
    maneuvers: [
      maneuver({
        type: 'depart',
        instruction: 'Drive east on First Street.',
        streetNames: ['First Street'],
        lengthMeters,
        timeSeconds: lengthMeters / 10,
      }),
      maneuver({
        type: 'arrive',
        instruction: 'You have arrived at your destination.',
        beginShapeIndex: 1,
        endShapeIndex: 1,
      }),
    ],
  };
  return { ...route, hits: [], cameraCount: 0 };
}

export function planOf(route: ScoredRoute): PlannedRoutes {
  return {
    routes: [route],
    recommendedId: route.id,
    mode: 'privacy',
    avoidedCount: 0,
    unavoidableCount: 0,
    baselineCameraCount: 0,
  };
}

/** A fix `eastMeters` along the equator and `northMeters` off it, heading east at 10 m/s. */
export function fixAt(eastMeters: number, northMeters = 0, extra: Partial<Fix> = {}): Fix {
  return {
    lat: northMeters * DEG_PER_METER,
    lon: eastMeters * DEG_PER_METER,
    accuracy: 5,
    heading: 90,
    speed: 10,
    timestamp: Date.now(),
    ...extra,
  };
}

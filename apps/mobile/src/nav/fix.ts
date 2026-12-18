import type { Fix } from '@sightroute/core';

/** The parts of expo-location's `LocationObject` that navigation uses. */
export interface LocationLike {
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    heading: number | null;
    speed: number | null;
  };
  timestamp: number;
}

/** Fixes less accurate than this are not used for guidance or alerts (same limit as core's alert engine). */
export const MAX_USABLE_ACCURACY_METERS = 100;

/**
 * Converts a platform location to core's `Fix`.
 * - Unknown accuracy becomes `Infinity`, so the fix is treated as unusable rather than perfect.
 * - Heading is unknown when null, negative (iOS reports -1) or not finite.
 * - Speed is unknown when null, negative (iOS reports -1) or not finite.
 */
export function toFix(location: LocationLike): Fix {
  const { latitude, longitude, accuracy, heading, speed } = location.coords;
  const fix: Fix = {
    lat: latitude,
    lon: longitude,
    accuracy:
      typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0
        ? accuracy
        : Number.POSITIVE_INFINITY,
    timestamp: location.timestamp,
  };
  if (typeof heading === 'number' && Number.isFinite(heading) && heading >= 0) {
    fix.heading = heading % 360;
  }
  if (typeof speed === 'number' && Number.isFinite(speed) && speed >= 0) {
    fix.speed = speed;
  }
  return fix;
}

/** True when a fix is good enough to snap to the route, detect off-route or measure distances. */
export function isUsableFix(fix: Fix): boolean {
  return (
    Number.isFinite(fix.lat) &&
    Number.isFinite(fix.lon) &&
    Math.abs(fix.lat) <= 90 &&
    Math.abs(fix.lon) <= 180 &&
    Number.isFinite(fix.accuracy) &&
    fix.accuracy <= MAX_USABLE_ACCURACY_METERS
  );
}

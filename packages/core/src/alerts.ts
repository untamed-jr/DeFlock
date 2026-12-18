import { angleDiffDegrees, bearingDegrees, haversineMeters } from './geo';
import { isRelevantToTravel } from './direction';
import type { CameraIndex } from './spatial';
import type { Camera, CameraType } from './types';

/** A location fix, as delivered by the platform's location service. */
export interface Fix {
  lat: number;
  lon: number;
  /** Horizontal accuracy radius in meters. */
  accuracy: number;
  /** Course over ground, degrees from north. Negative or NaN means unknown. */
  heading?: number;
  /** Ground speed in m/s. */
  speed?: number;
  /** Milliseconds since the epoch. */
  timestamp: number;
}

export type AlertEvent = {
  kind: 'approach' | 'reminder' | 'passed';
  camera: Camera;
  distanceMeters: number;
};

export interface AlertEngineOptions {
  types: CameraType[];
  /** First-alert distance in meters. Default 500; at least 800 at 20 m/s (~45 mph) and above. */
  distanceMeters?: number;
  /** Second, closer alert. Default 150 m. */
  reminderMeters?: number;
  /** A passed camera can alert again once the driver is this far past it. Default 100 m. */
  rearmMeters?: number;
  /**
   * Limits which cameras can start an alert, for example to the cameras on the active route.
   * Called on every `update` for each camera that would otherwise alert, so the answer can change
   * during a trip (off route, reroute) without recreating the engine and losing its state.
   *
   * A camera that is not a candidate is not seen at all: nothing is recorded for it, so it alerts
   * as soon as it becomes a candidate while ahead and in range. A camera that has already alerted
   * finishes its pass (`reminder`, `passed`) even if it stops being a candidate.
   */
  isCandidate?: (camera: Camera) => boolean;
}

export interface AlertEngine {
  update(fix: Fix): AlertEvent[];
  reset(): void;
}

/** Fixes less accurate than this are ignored entirely. */
const MAX_ACCURACY_METERS = 100;
/** A camera is "ahead" when its bearing is within this many degrees of the heading. */
const AHEAD_TOLERANCE_DEG = 60;
/** A tracked camera is "behind" (passed) when its bearing is more than this off the heading. */
const BEHIND_DEG = 90;
/** Consecutive accepted fixes with the camera behind before it counts as passed. */
const BEHIND_FIXES = 2;
/** Below this reported speed (m/s) the heading is held: no reported or derived heading is used. */
const MIN_HEADING_SPEED = 1;
/**
 * Minimum movement before a heading is derived from fixes (filters GPS jitter). The fix's own
 * accuracy radius is used when larger.
 */
const MIN_HEADING_DISPLACEMENT_METERS = 10;
/**
 * A camera reported as passed alerts again when it is ahead once more and the driver is at least
 * this much nearer to it than when it was reported (more when the fix is less accurate). That is a
 * new approach: the driver turned off and came back, or the road looped. Jitter can't produce it.
 */
const REAPPROACH_METERS = 50;
const HIGH_SPEED_MPS = 20;
const HIGH_SPEED_DISTANCE_METERS = 800;

type Stage = 'approached' | 'reminded' | 'passed';

/**
 * On-device camera alert state machine. Feed it every location fix; it returns the alerts to play.
 *
 * - Fixes with accuracy over 100 m (or unknown) are ignored and change no state.
 * - Heading comes from the fix when moving; otherwise from the bearing between fixes at least
 *   max(10 m, accuracy) apart. Below 1 m/s the last heading is held. With no heading yet, no new
 *   alerts are raised.
 * - Only cameras ahead (within 60° of the heading) whose facing suits the travel direction alert,
 *   and only those `isCandidate` accepts, when it is given.
 * - Each camera alerts once per pass: `approach`, then `reminder` at `reminderMeters`, then
 *   `passed` once it has been behind for 2 accepted fixes (also when the driver turns away from
 *   it or it drops out of range, so the UI can dismiss the alert). Until `reset()`, every
 *   `approach` is followed by exactly one `passed`.
 * - It re-arms after the driver is `rearmMeters` past it, or when the driver heads for it again
 *   after it was reported passed from a distance (turned off and came back around).
 */
export function createAlertEngine(index: CameraIndex, opts: AlertEngineOptions): AlertEngine {
  const types = new Set(opts.types);
  const baseDistance = opts.distanceMeters ?? 500;
  const reminderMeters = opts.reminderMeters ?? 150;
  const rearmMeters = opts.rearmMeters ?? 100;
  const isCandidate = opts.isCandidate;
  /** Tracked cameras farther than this are forgotten (the driver turned away without passing). */
  const forgetMeters = Math.max(baseDistance, HIGH_SPEED_DISTANCE_METERS) + rearmMeters;

  const state = new Map<
    string,
    {
      camera: Camera;
      stage: Stage;
      closest: number;
      behindFixes: number;
      /** Distance to the camera when it was reported as passed. */
      passedAt: number;
    }
  >();
  let heading: number | null = null;
  let anchor: { lat: number; lon: number } | null = null;

  const updateHeading = (fix: Fix): void => {
    const speed =
      fix.speed !== undefined && Number.isFinite(fix.speed) && fix.speed >= 0 ? fix.speed : null;
    // Stopped or crawling: neither the reported heading nor GPS jitter says where we're going.
    if (speed !== null && speed < MIN_HEADING_SPEED) return;
    const reported = fix.heading;
    if (reported !== undefined && Number.isFinite(reported) && reported >= 0) {
      heading = reported % 360;
      anchor = { lat: fix.lat, lon: fix.lon };
      return;
    }
    if (!anchor) {
      anchor = { lat: fix.lat, lon: fix.lon };
      return;
    }
    const minMove = Math.max(MIN_HEADING_DISPLACEMENT_METERS, fix.accuracy);
    if (haversineMeters(anchor, fix) >= minMove) {
      heading = bearingDegrees(anchor, fix);
      anchor = { lat: fix.lat, lon: fix.lon };
    }
  };

  return {
    update(fix: Fix): AlertEvent[] {
      if (
        !Number.isFinite(fix.lat) ||
        !Number.isFinite(fix.lon) ||
        !Number.isFinite(fix.accuracy) ||
        fix.accuracy > MAX_ACCURACY_METERS
      ) {
        return [];
      }
      updateHeading(fix);
      const events: AlertEvent[] = [];
      const offAhead = (cam: Camera): number =>
        heading === null ? 180 : angleDiffDegrees(bearingDegrees(fix, cam), heading);

      // Tracked cameras: reminders, passes, re-arming and forgetting.
      for (const [id, entry] of state) {
        const d = haversineMeters(fix, entry.camera);
        entry.closest = Math.min(entry.closest, d);
        if (entry.stage === 'passed') {
          // Re-arm once clearly past: `rearmMeters` beyond both the camera and the closest
          // approach. The second condition stops a heading wobble far from the camera from
          // re-alerting it.
          const clear = d > rearmMeters && d >= entry.closest + rearmMeters;
          // Or when it was dismissed from a distance (a turn, a loop ramp, bad headings) and the
          // driver is now heading for it again. Without this the driver could go on to pass it
          // with no alert at all.
          const reapproach =
            d <= entry.passedAt - Math.max(REAPPROACH_METERS, fix.accuracy) &&
            offAhead(entry.camera) <= AHEAD_TOLERANCE_DEG;
          if (clear || reapproach) state.delete(id);
          continue;
        }
        if (d > forgetMeters) {
          // Out of range without being seen behind (a gap in fixes, such as a tunnel). Still
          // report it, so the UI can dismiss the alert.
          state.delete(id);
          events.push({ kind: 'passed', camera: entry.camera, distanceMeters: d });
          continue;
        }
        if (heading === null) continue;
        const off = offAhead(entry.camera);
        entry.behindFixes = off > BEHIND_DEG ? entry.behindFixes + 1 : 0;
        if (entry.behindFixes >= BEHIND_FIXES) {
          entry.stage = 'passed';
          entry.passedAt = d;
          events.push({ kind: 'passed', camera: entry.camera, distanceMeters: d });
        } else if (entry.behindFixes > 0) {
          continue;
        } else if (entry.stage === 'approached' && d <= reminderMeters) {
          entry.stage = 'reminded';
          events.push({ kind: 'reminder', camera: entry.camera, distanceMeters: d });
        }
      }

      // New approaches.
      if (heading !== null) {
        const alertDistance =
          fix.speed !== undefined && fix.speed >= HIGH_SPEED_MPS
            ? Math.max(baseDistance, HIGH_SPEED_DISTANCE_METERS)
            : baseDistance;
        for (const cam of index.near(fix, alertDistance)) {
          if (!types.has(cam.type) || state.has(cam.id)) continue;
          if (offAhead(cam) > AHEAD_TOLERANCE_DEG) continue;
          if (!isRelevantToTravel(cam, heading)) continue;
          // Last, and before any state is written: a camera filtered out here must be able to
          // alert on a later fix, once it is a candidate.
          if (isCandidate && !isCandidate(cam)) continue;
          const d = haversineMeters(fix, cam);
          state.set(cam.id, {
            camera: cam,
            stage: d <= reminderMeters ? 'reminded' : 'approached',
            closest: d,
            behindFixes: 0,
            passedAt: 0,
          });
          events.push({ kind: 'approach', camera: cam, distanceMeters: d });
        }
      }

      return events.sort((a, b) => a.distanceMeters - b.distanceMeters);
    },
    reset(): void {
      state.clear();
      heading = null;
      anchor = null;
    },
  };
}

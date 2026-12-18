export type FoldPosture = 'flat' | 'half_open' | 'closed' | 'unknown';

export type HingeOrientation = 'vertical' | 'horizontal';

/** A hinge or fold that divides the window, in window coordinates (dp / points). */
export interface Hinge {
  x: number;
  y: number;
  width: number;
  height: number;
  orientation: HingeOrientation;
}

export interface FoldPostureState {
  posture: FoldPosture;
  hinge?: Hinge;
}

/** Shape the native side sends. Kept loose because it crosses the bridge. */
export interface NativeFoldPosturePayload {
  posture?: unknown;
  hinge?: unknown;
}

export type FoldPostureEvents = {
  onPostureChange: (payload: NativeFoldPosturePayload) => void;
};

export const UNKNOWN_POSTURE: FoldPostureState = { posture: 'unknown' };

const POSTURES: readonly FoldPosture[] = ['flat', 'half_open', 'closed', 'unknown'];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseHinge(raw: unknown): Hinge | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const h = raw as Record<string, unknown>;
  const { x, y, width, height, orientation } = h;
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) return undefined;
  if (!isFiniteNumber(width) || !isFiniteNumber(height)) return undefined;
  if (width < 0 || height < 0) return undefined;
  if (orientation !== 'vertical' && orientation !== 'horizontal') return undefined;
  return { x, y, width, height, orientation };
}

/** Validates a native payload. Anything malformed becomes `unknown` with no hinge. */
export function parseFoldPosture(raw: unknown): FoldPostureState {
  if (typeof raw !== 'object' || raw === null) return UNKNOWN_POSTURE;
  const payload = raw as NativeFoldPosturePayload;
  const posture = POSTURES.find((p) => p === payload.posture) ?? 'unknown';
  const hinge = parseHinge(payload.hinge);
  return hinge ? { posture, hinge } : { posture };
}

export function sameFoldPosture(a: FoldPostureState, b: FoldPostureState): boolean {
  if (a.posture !== b.posture) return false;
  if (!a.hinge || !b.hinge) return a.hinge === b.hinge;
  return (
    a.hinge.x === b.hinge.x &&
    a.hinge.y === b.hinge.y &&
    a.hinge.width === b.hinge.width &&
    a.hinge.height === b.hinge.height &&
    a.hinge.orientation === b.hinge.orientation
  );
}

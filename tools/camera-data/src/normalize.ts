import { CAMERA_TYPES, type Camera, type CameraType } from '@sightroute/core';

type Tags = Record<string, string>;

/** Why an element did not become a camera. Every skipped element lands in exactly one bucket. */
export interface SkipCounts {
  /** Not an object, or no valid positive integer id or known `type`. */
  malformed: number;
  /** Element types we do not read (ways, areas…). */
  unsupportedType: number;
  /** Node without numeric `lat`/`lon`. */
  noCoordinates: number;
  /** `lat` outside [-90, 90] or `lon` outside [-180, 180]. */
  outOfRange: number;
  /** Node with no camera tags and not a device of an enforcement relation. */
  unclassified: number;
  /** A node id seen before; the first occurrence is kept. */
  duplicate: number;
}

export interface NormalizeReport {
  elements: number;
  relations: number;
  cameras: number;
  countsByType: Record<CameraType, number>;
  skipped: SkipCounts;
}

export interface NormalizeResult {
  cameras: Camera[];
  report: NormalizeReport;
}

const CARDINALS: Record<string, number> = {
  N: 0,
  NNE: 22.5,
  NE: 45,
  ENE: 67.5,
  E: 90,
  ESE: 112.5,
  SE: 135,
  SSE: 157.5,
  S: 180,
  SSW: 202.5,
  SW: 225,
  WSW: 247.5,
  W: 270,
  WNW: 292.5,
  NW: 315,
  NNW: 337.5,
};

const NUMBER_RE = /^-?\d+(?:\.\d+)?$/;
const RANGE_RE = /^(-?\d+(?:\.\d+)?|[A-Za-z]{1,3})\s*-\s*(-?\d+(?:\.\d+)?|[A-Za-z]{1,3})$/;

function singleBearing(part: string): number | undefined {
  const upper = part.toUpperCase();
  if (upper in CARDINALS) return CARDINALS[upper];
  if (NUMBER_RE.test(part)) {
    const n = Number(part);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function normalizeDegrees(deg: number): number {
  const rounded = Math.round(((deg % 360) + 360) % 360);
  return rounded === 360 ? 0 : rounded;
}

/**
 * Parses an OSM `direction` / `camera:direction` value into whole degrees in [0, 360).
 *
 * Accepts numbers (`"90"`, `"-45"`, `"92.5"`), 16-point cardinals (`"NE"`), `;`-lists
 * (`"90;270"`) and field-of-view ranges (`"45-135"`, read clockwise, so the midpoint).
 * Parts it cannot read (`"forward"`, `"both"`) are dropped. Returns `undefined` when nothing
 * is left, which callers treat as "direction unknown".
 */
export function parseDirections(value: string | undefined): number[] | undefined {
  if (typeof value !== 'string') return undefined;
  const out: number[] = [];
  for (const raw of value.split(';')) {
    const part = raw.trim();
    if (!part) continue;
    let deg = singleBearing(part);
    if (deg === undefined) {
      const m = RANGE_RE.exec(part);
      const from = m?.[1] !== undefined ? singleBearing(m[1]) : undefined;
      const to = m?.[2] !== undefined ? singleBearing(m[2]) : undefined;
      if (from !== undefined && to !== undefined) {
        const span = (((to - from) % 360) + 360) % 360;
        deg = from + span / 2;
      }
    }
    if (deg === undefined) continue;
    const normalized = normalizeDegrees(deg);
    if (!out.includes(normalized)) out.push(normalized);
  }
  return out.length > 0 ? out : undefined;
}

function splitValues(value: string | undefined): string[] {
  return value ? value.split(';').map((v) => v.trim().toLowerCase()) : [];
}

/**
 * Camera type for a node, or `undefined` when nothing marks it as a camera.
 *
 * Precedence: ALPR tags, then the node's own `enforcement=*`, then the `enforcement=*` of a
 * relation that lists it as `device` (`relationType`), then `highway=speed_camera`. A device
 * of a red-light relation that is also tagged `highway=speed_camera` is therefore red-light.
 */
export function classifyNode(tags: Tags, relationType?: CameraType): CameraType | undefined {
  if (
    tags['man_made'] === 'surveillance' &&
    splitValues(tags['surveillance:type']).includes('alpr')
  ) {
    return 'alpr';
  }
  return (
    enforcementType(tags['enforcement']) ??
    relationType ??
    (tags['highway'] === 'speed_camera' ? 'speed' : undefined)
  );
}

/** Camera type from an element's own tags alone. */
export function classifyTags(tags: Tags): CameraType | undefined {
  return classifyNode(tags);
}

function enforcementType(value: string | undefined): CameraType | undefined {
  const values = splitValues(value);
  if (values.includes('traffic_signals')) return 'red_light';
  if (values.includes('maxspeed')) return 'speed';
  return undefined;
}

function readTags(raw: unknown): Tags {
  const tags: Tags = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return tags;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string') tags[k] = v;
  }
  return tags;
}

function isPositiveId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}

/**
 * Maps each `device` node of an enforcement relation to the camera type the relation implies.
 * The first relation to claim a node wins.
 */
function deviceTypes(elements: unknown[]): { types: Map<number, CameraType>; relations: number } {
  const types = new Map<number, CameraType>();
  let relations = 0;
  for (const el of elements) {
    if (typeof el !== 'object' || el === null) continue;
    const rec = el as Record<string, unknown>;
    if (rec.type !== 'relation' || !isPositiveId(rec.id)) continue;
    relations++;
    const type = enforcementType(readTags(rec.tags)['enforcement']);
    if (!type || !Array.isArray(rec.members)) continue;
    for (const member of rec.members as unknown[]) {
      if (typeof member !== 'object' || member === null) continue;
      const m = member as Record<string, unknown>;
      if (m.type === 'node' && m.role === 'device' && isPositiveId(m.ref) && !types.has(m.ref)) {
        types.set(m.ref, type);
      }
    }
  }
  return { types, relations };
}

function emptyCounts(): Record<CameraType, number> {
  return Object.fromEntries(CAMERA_TYPES.map((t) => [t, 0])) as Record<CameraType, number>;
}

/**
 * Turns raw Overpass `elements` into cameras. Pure: never throws on bad input, and counts every
 * element it skips. Output is sorted by OSM node id so builds are byte-for-byte reproducible.
 *
 * Types follow `classifyNode`: a `device` of an enforcement relation takes the relation's type
 * unless the node itself is an ALPR or carries its own `enforcement=*`.
 */
export function normalizeElements(elements: unknown[]): NormalizeResult {
  const skipped: SkipCounts = {
    malformed: 0,
    unsupportedType: 0,
    noCoordinates: 0,
    outOfRange: 0,
    unclassified: 0,
    duplicate: 0,
  };
  const { types: relationTypes, relations } = deviceTypes(elements);
  const seen = new Set<number>();
  const found: Array<{ osmId: number; camera: Camera }> = [];

  for (const el of elements) {
    if (typeof el !== 'object' || el === null || Array.isArray(el)) {
      skipped.malformed++;
      continue;
    }
    const rec = el as Record<string, unknown>;
    if (typeof rec.type !== 'string' || !isPositiveId(rec.id)) {
      skipped.malformed++;
      continue;
    }
    if (rec.type === 'relation') continue;
    if (rec.type !== 'node') {
      skipped.unsupportedType++;
      continue;
    }
    const { id, lat, lon } = rec;
    if (
      typeof lat !== 'number' ||
      typeof lon !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon)
    ) {
      skipped.noCoordinates++;
      continue;
    }
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      skipped.outOfRange++;
      continue;
    }
    if (seen.has(id)) {
      skipped.duplicate++;
      continue;
    }
    const tags = readTags(rec.tags);
    const type = classifyNode(tags, relationTypes.get(id));
    if (!type) {
      skipped.unclassified++;
      continue;
    }
    seen.add(id);

    const camera: Camera = { id: `osm-n${id}`, lat, lon, type };
    const directions =
      parseDirections(tags['direction']) ?? parseDirections(tags['camera:direction']);
    if (directions) camera.directions = directions;
    if (tags['operator']) camera.operator = tags['operator'];
    if (tags['brand']) camera.brand = tags['brand'];
    found.push({ osmId: id, camera });
  }

  found.sort((a, b) => a.osmId - b.osmId);
  const cameras = found.map((f) => f.camera);
  const countsByType = emptyCounts();
  for (const cam of cameras) countsByType[cam.type]++;

  return {
    cameras,
    report: {
      elements: elements.length,
      relations,
      cameras: cameras.length,
      countsByType,
      skipped,
    },
  };
}

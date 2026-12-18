import type { Camera, CameraType } from './types';

const TYPE_TO_CODE: Record<CameraType, 0 | 1 | 2> = { alpr: 0, speed: 1, red_light: 2 };
const CODE_TO_TYPE: Record<0 | 1 | 2, CameraType> = { 0: 'alpr', 1: 'speed', 2: 'red_light' };
const SCALE = 1e6;

/**
 * Compact wire format for the camera dataset: lat/lon are integers scaled by 1e6.
 *
 * Row: `[id, lat, lon, typeCode, dirs?, operatorIndex?]`. `dirs` is `0` when a camera has an
 * operator but no directions. `o` is the table of distinct operator names (the OSM `operator`
 * tag, else `brand`); it is absent when no camera has one. Files without `o` still decode.
 */
export interface CompactDataset {
  v: 1;
  t: string;
  c: Array<[string, number, number, 0 | 1 | 2, (number[] | 0)?, number?]>;
  o?: string[];
}

export function encodeDataset(cams: Camera[], generatedAt: string): CompactDataset {
  const operators: string[] = [];
  const operatorIndex = new Map<string, number>();
  const c = cams.map((cam) => {
    const row: CompactDataset['c'][number] = [
      cam.id,
      Math.round(cam.lat * SCALE),
      Math.round(cam.lon * SCALE),
      TYPE_TO_CODE[cam.type],
    ];
    const hasDirs = !!cam.directions && cam.directions.length > 0;
    const operator = cam.operator || cam.brand;
    if (operator) {
      let index = operatorIndex.get(operator);
      if (index === undefined) {
        index = operators.length;
        operators.push(operator);
        operatorIndex.set(operator, index);
      }
      row.push(hasDirs ? cam.directions : 0, index);
    } else if (hasDirs) {
      row.push(cam.directions);
    }
    return row;
  });
  const data: CompactDataset = { v: 1, t: generatedAt, c };
  if (operators.length > 0) data.o = operators;
  return data;
}

export function decodeDataset(data: CompactDataset): { generatedAt: string; cameras: Camera[] } {
  // Header problems reject the whole file; a bad row is skipped. The build time is a header
  // field: the app compares it to pick the newer data, so it can't be defaulted.
  if (!data || data.v !== 1 || typeof data.t !== 'string' || !Array.isArray(data.c)) {
    throw new TypeError('Invalid camera dataset');
  }
  const cameras: Camera[] = [];
  const table: unknown[] = Array.isArray(data.o) ? data.o : [];
  for (const row of data.c as unknown[]) {
    // The file may come from a cache or a download, so every row is checked.
    if (!Array.isArray(row)) continue;
    const [id, lat, lon, code, directions, operatorRef] = row as unknown[];
    const type = typeof code === 'number' ? CODE_TO_TYPE[code as 0 | 1 | 2] : undefined;
    if (
      typeof id !== 'string' ||
      typeof lat !== 'number' ||
      typeof lon !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      !type
    ) {
      continue;
    }
    const cam: Camera = { id, lat: lat / SCALE, lon: lon / SCALE, type };
    if (Array.isArray(directions)) {
      const dirs = directions.filter(
        (d): d is number => typeof d === 'number' && Number.isFinite(d),
      );
      if (dirs.length > 0) cam.directions = dirs;
    }
    if (typeof operatorRef === 'number' && Number.isInteger(operatorRef) && operatorRef >= 0) {
      const operator = table[operatorRef];
      if (typeof operator === 'string' && operator) cam.operator = operator;
    }
    cameras.push(cam);
  }
  return { generatedAt: data.t, cameras };
}

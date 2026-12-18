import type { Camera, CameraType } from './types';

const TYPE_TO_CODE: Record<CameraType, 0 | 1 | 2> = { alpr: 0, speed: 1, red_light: 2 };
const CODE_TO_TYPE: Record<0 | 1 | 2, CameraType> = { 0: 'alpr', 1: 'speed', 2: 'red_light' };
const SCALE = 1e6;

/** Compact wire format for the camera dataset: lat/lon are integers scaled by 1e6. */
export interface CompactDataset {
  v: 1;
  t: string;
  c: Array<[string, number, number, 0 | 1 | 2, number[]?]>;
}

export function encodeDataset(cams: Camera[], generatedAt: string): CompactDataset {
  return {
    v: 1,
    t: generatedAt,
    c: cams.map((cam) => {
      const row: [string, number, number, 0 | 1 | 2, number[]?] = [
        cam.id,
        Math.round(cam.lat * SCALE),
        Math.round(cam.lon * SCALE),
        TYPE_TO_CODE[cam.type],
      ];
      if (cam.directions && cam.directions.length > 0) row.push(cam.directions);
      return row;
    }),
  };
}

export function decodeDataset(data: CompactDataset): { generatedAt: string; cameras: Camera[] } {
  if (!data || data.v !== 1 || !Array.isArray(data.c)) {
    throw new TypeError('Invalid camera dataset');
  }
  const cameras: Camera[] = [];
  for (const row of data.c as unknown[]) {
    // The file may come from a cache or a download, so every row is checked.
    if (!Array.isArray(row)) continue;
    const [id, lat, lon, code, directions] = row as unknown[];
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
    cameras.push(cam);
  }
  return { generatedAt: data.t, cameras };
}

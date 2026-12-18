/**
 * The dataset manifest published next to `cameras.v1.json` by the camera data tool
 * (tools/camera-data). Only the fields the app relies on are checked.
 */
export interface DatasetManifest {
  version: 1;
  /** ISO timestamp of the dataset build. */
  generatedAt: string;
  count: number;
  /** Lowercase hex SHA-256 of the dataset file's bytes. */
  sha256: string;
  bytes: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** The manifest's fields, or null when it is malformed or from an unknown format version. */
export function parseManifest(value: unknown): DatasetManifest | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const { generatedAt, count, sha256, bytes } = value;
  if (typeof generatedAt !== 'string' || Number.isNaN(Date.parse(generatedAt))) return null;
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) return null;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) return null;
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 0) return null;
  return { version: 1, generatedAt, count, sha256, bytes };
}

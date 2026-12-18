import bundledManifestJson from '../../assets/data/manifest.json';
import { parseManifest, type DatasetManifest } from './manifest';

/**
 * The manifest of the camera snapshot bundled with the app (written by
 * `npm run build -w tools/camera-data -- --app-snapshot`). Small, so it is part of the JS bundle.
 */
export const BUNDLED_MANIFEST: DatasetManifest | null = parseManifest(bundledManifestJson);

/**
 * The Metro asset module of the bundled snapshot (`assets/data/cameras.v1.camdata`, ~7 MB of
 * compact JSON). It is a file asset, read from disk at run time, never parsed into the JS bundle.
 *
 * Required lazily so that merely importing the data layer (for example in a screen test) never
 * loads the file.
 */
export function bundledSnapshotModule(): number {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../assets/data/cameras.v1.camdata') as number;
}

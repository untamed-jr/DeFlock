import { readFile, rename } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { buildOutputs, DATASET_FILE, formatReport, writeOutputs, type BuildOutputs } from './build';
import { normalizeElements, type NormalizeReport } from './normalize';
import {
  buildQuery,
  fetchOverpass,
  OVERPASS_ENDPOINT,
  OVERPASS_ENDPOINTS,
  parseOverpassResponse,
  type FetchOverpassOptions,
  type OverpassResponse,
} from './overpass';

/** Repo root, found from this file's location (tools/camera-data/src/cli.ts). */
const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Where `--app-snapshot` puts the copy bundled into the mobile app. */
export const APP_SNAPSHOT_DIR = resolve(REPO_ROOT, 'apps/mobile/assets/data');

/**
 * File name of the dataset in the app snapshot. The bytes are the same as `cameras.v1.json`,
 * but the app bundles it as a Metro asset (loaded from disk at run time, never parsed into the
 * JS bundle), and Metro treats `.json` as source, so it gets its own extension.
 */
export const APP_SNAPSHOT_FILE = 'cameras.v1.camdata';

export const USAGE = `Usage: npm run build -w tools/camera-data -- --out <dir> [options]

Builds the camera dataset (cameras.v1.json + manifest.json) from OpenStreetMap.

Options:
  --out <dir>         Output directory (default: site/data)
  --fixture <file>    Read an Overpass JSON response from a file instead of the network
  --endpoint <url>    Use only this Overpass interpreter (default: ${OVERPASS_ENDPOINT}, then mirrors)
  --min-count <n>     Fail without writing if fewer than n cameras are found (default: 0)
  --app-snapshot      Also write the files to apps/mobile/assets/data
                      (the dataset as ${APP_SNAPSHOT_FILE})
  --help              Show this help

Relative paths resolve against the directory npm was run from.`;

export interface RunDeps {
  /** Base for relative paths. npm sets INIT_CWD to where `npm run` was invoked. */
  cwd?: string;
  appSnapshotDir?: string;
  fetch?: (query: string, opts: FetchOverpassOptions) => Promise<OverpassResponse>;
  now?: () => Date;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

export interface RunResult {
  outDir: string;
  appSnapshotDir?: string;
  outputs: BuildOutputs;
  report: NormalizeReport;
}

export class CliError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliError';
  }
}

/** Runs the build. Throws `CliError` for bad arguments or a dataset below `--min-count`. */
export async function run(argv: string[], deps: RunDeps = {}): Promise<RunResult | undefined> {
  const stdout = deps.stdout ?? ((t: string) => process.stdout.write(`${t}\n`));
  const stderr = deps.stderr ?? ((t: string) => process.stderr.write(`${t}\n`));
  const cwd = deps.cwd ?? process.env.INIT_CWD ?? process.cwd();

  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        out: { type: 'string', default: 'site/data' },
        fixture: { type: 'string' },
        endpoint: { type: 'string' },
        'min-count': { type: 'string', default: '0' },
        'app-snapshot': { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (err) {
    throw new CliError(`${err instanceof Error ? err.message : String(err)}\n\n${USAGE}`);
  }
  if (values.help) {
    stdout(USAGE);
    return undefined;
  }
  const minCount = Number(values['min-count']);
  if (!Number.isInteger(minCount) || minCount < 0) {
    throw new CliError(`--min-count must be a non-negative integer, got "${values['min-count']}"`);
  }
  const abs = (p: string) => (isAbsolute(p) ? p : resolve(cwd, p));
  const outDir = abs(values.out);

  let response: OverpassResponse;
  if (values.fixture) {
    const text = await readFile(abs(values.fixture), 'utf8');
    response = parseOverpassResponse(JSON.parse(text));
  } else {
    const fetcher = deps.fetch ?? fetchOverpass;
    const endpoints = values.endpoint ? [values.endpoint] : OVERPASS_ENDPOINTS;
    stdout(`Querying Overpass (${endpoints.map((e) => new URL(e).host).join(', ')}) …`);
    response = await fetcher(buildQuery(), {
      endpoints,
      onRetry: ({ attempt, delayMs, reason }) =>
        stderr(
          `Attempt ${attempt} failed (${reason}); retrying in ${Math.round(delayMs / 1000)} s`,
        ),
    });
  }

  const { cameras, report } = normalizeElements(response.elements);
  if (cameras.length < minCount) {
    throw new CliError(
      `Only ${cameras.length} cameras found, below --min-count ${minCount}. Nothing written.`,
    );
  }
  const generatedAt = (deps.now ?? (() => new Date()))().toISOString();
  const outputs = buildOutputs(cameras, report.countsByType, generatedAt);

  await writeOutputs(outDir, outputs);
  const result: RunResult = { outDir, outputs, report };
  if (values['app-snapshot']) {
    result.appSnapshotDir = deps.appSnapshotDir ?? APP_SNAPSHOT_DIR;
    await writeOutputs(result.appSnapshotDir, outputs);
    await rename(
      join(result.appSnapshotDir, DATASET_FILE),
      join(result.appSnapshotDir, APP_SNAPSHOT_FILE),
    );
  }

  stdout(formatReport(report, outputs.manifest));
  if (response.osm3s?.timestamp_osm_base) {
    stdout(`  OSM data as of:  ${response.osm3s.timestamp_osm_base}`);
  }
  stdout(`  written to:      ${outDir}`);
  if (result.appSnapshotDir) stdout(`  app snapshot:    ${result.appSnapshotDir}`);
  return result;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  run(process.argv.slice(2)).catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  });
}

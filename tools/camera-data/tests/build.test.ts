import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decodeDataset, type Camera, type CompactDataset } from '@sightroute/core';
import { buildOutputs, formatReport, writeOutputs } from '../src/build';
import { CliError, run } from '../src/cli';
import { normalizeElements } from '../src/normalize';
import {
  OVERPASS_ENDPOINTS,
  type FetchOverpassOptions,
  type OverpassResponse,
} from '../src/overpass';

const FIXTURE = fileURLToPath(new URL('./fixtures/overpass-sample.json', import.meta.url));
const NOW = () => new Date('2026-12-18T07:17:00.000Z');

const cams: Camera[] = [
  { id: 'osm-n1', lat: 33.748995, lon: -84.387982, type: 'alpr', directions: [45] },
  { id: 'osm-n2', lat: 40.7128, lon: -74.006, type: 'speed' },
];

describe('buildOutputs', () => {
  it('carries operator (or brand) through the operator table', () => {
    const withOps: Camera[] = [
      { id: 'a', lat: 1, lon: 2, type: 'alpr', operator: 'City PD', brand: 'Acme' },
      { id: 'b', lat: 1, lon: 2, type: 'alpr', brand: 'Acme', directions: [90] },
      { id: 'c', lat: 1, lon: 2, type: 'speed', operator: 'City PD' },
    ];
    const { dataset } = buildOutputs(withOps, { alpr: 2, speed: 1, red_light: 0 }, 't');
    const parsed = JSON.parse(dataset.toString('utf8')) as CompactDataset;
    expect(parsed.o).toEqual(['City PD', 'Acme']);
    expect(decodeDataset(parsed).cameras.map((c) => c.operator)).toEqual([
      'City PD',
      'Acme',
      'City PD',
    ]);
  });

  it('encodes with the core codec and describes the exact bytes in the manifest', () => {
    const { dataset, manifest } = buildOutputs(
      cams,
      { alpr: 1, speed: 1, red_light: 0 },
      '2026-12-18T07:17:00.000Z',
    );
    const parsed = JSON.parse(dataset.toString('utf8')) as CompactDataset;
    expect(parsed).toEqual({
      v: 1,
      t: '2026-12-18T07:17:00.000Z',
      c: [
        ['osm-n1', 33748995, -84387982, 0, [45]],
        ['osm-n2', 40712800, -74006000, 1],
      ],
    });
    expect(decodeDataset(parsed).cameras).toEqual(cams);
    expect(manifest).toEqual({
      version: 1,
      generatedAt: '2026-12-18T07:17:00.000Z',
      count: 2,
      countsByType: { alpr: 1, speed: 1, red_light: 0 },
      sha256: createHash('sha256').update(dataset).digest('hex'),
      bytes: dataset.byteLength,
      license: 'ODbL-1.0',
      attribution: '© OpenStreetMap contributors',
    });
  });

  it('produces a valid empty dataset', () => {
    const { dataset, manifest } = buildOutputs([], { alpr: 0, speed: 0, red_light: 0 }, 'x');
    expect(dataset.toString('utf8')).toBe('{"v":1,"t":"x","c":[]}');
    expect(manifest.count).toBe(0);
  });
});

describe('formatReport', () => {
  it('lists counts by type and skip reasons', () => {
    const fixture = { elements: [{ type: 'node', id: 1, lat: 1, lon: 1 }, null] };
    const { cameras, report } = normalizeElements(fixture.elements);
    const { manifest } = buildOutputs(cameras, report.countsByType, 't');
    const text = formatReport(report, manifest);
    expect(text).toContain('cameras:         0');
    expect(text).toContain('malformed:     1');
    expect(text).toContain('unclassified:  1');
  });
});

describe('writeOutputs and the CLI', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'camera-data-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('queries the main instance and mirrors by default, or only --endpoint when given', async () => {
    const seen: Array<readonly string[] | undefined> = [];
    const fetch = async (_q: string, opts: FetchOverpassOptions): Promise<OverpassResponse> => {
      seen.push(opts.endpoint ? [opts.endpoint] : opts.endpoints);
      return JSON.parse(await readFile(FIXTURE, 'utf8')) as OverpassResponse;
    };
    const quiet = { stdout: () => {}, stderr: () => {}, fetch, appSnapshotDir: join(dir, 'app') };
    await run(['--out', join(dir, 'a'), '--min-count', '0'], quiet);
    await run(['--out', join(dir, 'b'), '--min-count', '0', '--endpoint', 'https://x/api'], quiet);
    expect(seen[0]).toEqual(OVERPASS_ENDPOINTS);
    expect(seen[1]).toEqual(['https://x/api']);
  });

  it('writes the dataset and a manifest whose sha256 matches the file', async () => {
    await writeOutputs(
      join(dir, 'nested'),
      buildOutputs(cams, { alpr: 1, speed: 1, red_light: 0 }, 't'),
    );
    const bytes = await readFile(join(dir, 'nested', 'cameras.v1.json'));
    const manifest = JSON.parse(await readFile(join(dir, 'nested', 'manifest.json'), 'utf8')) as {
      sha256: string;
      bytes: number;
    };
    expect(manifest.sha256).toBe(createHash('sha256').update(bytes).digest('hex'));
    expect(manifest.bytes).toBe(bytes.byteLength);
  });

  it('builds from a fixture, resolving relative paths against cwd, with an app snapshot', async () => {
    const lines: string[] = [];
    const result = await run(['--out', 'site/data', '--fixture', FIXTURE, '--app-snapshot'], {
      cwd: dir,
      appSnapshotDir: join(dir, 'app'),
      now: NOW,
      stdout: (t) => lines.push(t),
    });
    expect(result?.outDir).toBe(join(dir, 'site/data'));
    const site = await readFile(join(dir, 'site/data/cameras.v1.json'));
    const app = await readFile(join(dir, 'app/cameras.v1.camdata'));
    expect(app.equals(site)).toBe(true);
    const appManifest = JSON.parse(await readFile(join(dir, 'app/manifest.json'), 'utf8')) as {
      count: number;
      countsByType: unknown;
    };
    expect(appManifest.count).toBe(11);
    expect(appManifest.countsByType).toEqual({ alpr: 3, speed: 5, red_light: 3 });
    const decoded = decodeDataset(JSON.parse(site.toString('utf8')) as CompactDataset);
    expect(decoded.generatedAt).toBe('2026-12-18T07:17:00.000Z');
    expect(decoded.cameras).toHaveLength(11);
    expect(lines.join('\n')).toContain('OSM data as of:  2026-12-18T06:59:21Z');
  });

  it('uses the network fetcher when no fixture is given', async () => {
    let query = '';
    const fetch = async (q: string): Promise<OverpassResponse> => {
      query = q;
      return {
        elements: [{ type: 'node', id: 5, lat: 1, lon: 2, tags: { highway: 'speed_camera' } }],
      };
    };
    const result = await run(['--out', dir], { fetch, now: NOW, stdout: () => {} });
    expect(query).toContain('area["ISO3166-1"="US"]');
    expect(result?.outputs.manifest.count).toBe(1);
  });

  it('refuses to write a dataset below --min-count', async () => {
    const out = join(dir, 'out');
    await expect(
      run(['--out', out, '--fixture', FIXTURE, '--min-count', '1000'], { stdout: () => {} }),
    ).rejects.toThrow(CliError);
    await expect(readFile(join(out, 'manifest.json'))).rejects.toThrow();
  });

  it('rejects a fixture that carries an Overpass error remark', async () => {
    const bad = join(dir, 'partial.json');
    await writeFile(
      bad,
      JSON.stringify({ elements: [], remark: 'runtime error: Query timed out' }),
    );
    await expect(run(['--out', dir, '--fixture', bad], { stdout: () => {} })).rejects.toThrow(
      'incomplete result',
    );
  });

  it('rejects unknown flags and bad numbers', async () => {
    await expect(run(['--nope'], { stdout: () => {} })).rejects.toThrow(CliError);
    await expect(run(['--min-count', 'lots'], { stdout: () => {} })).rejects.toThrow(
      '--min-count must be a non-negative integer',
    );
  });
});

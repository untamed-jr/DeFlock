import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { encodeDataset, type Camera, type CameraType } from '@sightroute/core';
import type { NormalizeReport } from './normalize';

export const DATASET_FILE = 'cameras.v1.json';
export const MANIFEST_FILE = 'manifest.json';

/** Published next to the dataset. `sha256` and `bytes` describe the exact dataset file. */
export interface DatasetManifest {
  version: 1;
  generatedAt: string;
  count: number;
  countsByType: Record<CameraType, number>;
  sha256: string;
  bytes: number;
  license: 'ODbL-1.0';
  attribution: '© OpenStreetMap contributors';
}

export interface BuildOutputs {
  dataset: Buffer;
  manifest: DatasetManifest;
}

/** Encodes the cameras with core's compact codec and describes the result in a manifest. */
export function buildOutputs(
  cameras: Camera[],
  countsByType: Record<CameraType, number>,
  generatedAt: string,
): BuildOutputs {
  const dataset = Buffer.from(JSON.stringify(encodeDataset(cameras, generatedAt)), 'utf8');
  return {
    dataset,
    manifest: {
      version: 1,
      generatedAt,
      count: cameras.length,
      countsByType: { ...countsByType },
      sha256: createHash('sha256').update(dataset).digest('hex'),
      bytes: dataset.byteLength,
      license: 'ODbL-1.0',
      attribution: '© OpenStreetMap contributors',
    },
  };
}

/** Writes `cameras.v1.json` and `manifest.json` into `dir`, creating it if needed. */
export async function writeOutputs(dir: string, outputs: BuildOutputs): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, DATASET_FILE), outputs.dataset);
  await writeFile(join(dir, MANIFEST_FILE), `${JSON.stringify(outputs.manifest, null, 2)}\n`);
}

/** Human-readable build report for the CLI and the workflow log. */
export function formatReport(report: NormalizeReport, manifest: DatasetManifest): string {
  const { skipped } = report;
  const skippedTotal = Object.values(skipped).reduce((a, b) => a + b, 0);
  return [
    `Camera dataset built ${manifest.generatedAt}`,
    `  elements read:   ${report.elements} (${report.relations} relations)`,
    `  cameras:         ${manifest.count}`,
    `    alpr:          ${manifest.countsByType.alpr}`,
    `    speed:         ${manifest.countsByType.speed}`,
    `    red_light:     ${manifest.countsByType.red_light}`,
    `  skipped:         ${skippedTotal}`,
    `    malformed:     ${skipped.malformed}`,
    `    unsupported:   ${skipped.unsupportedType}`,
    `    no coords:     ${skipped.noCoordinates}`,
    `    out of range:  ${skipped.outOfRange}`,
    `    unclassified:  ${skipped.unclassified}`,
    `    duplicate:     ${skipped.duplicate}`,
    `  size:            ${manifest.bytes} bytes`,
    `  sha256:          ${manifest.sha256}`,
  ].join('\n');
}

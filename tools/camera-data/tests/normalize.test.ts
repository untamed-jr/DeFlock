import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classifyNode, classifyTags, normalizeElements, parseDirections } from '../src/normalize';

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/overpass-sample.json', import.meta.url), 'utf8'),
) as { elements: unknown[] };

describe('parseDirections', () => {
  it('parses cardinal directions', () => {
    expect(parseDirections('NE')).toEqual([45]);
    expect(parseDirections('n')).toEqual([0]);
    expect(parseDirections('WSW')).toEqual([248]);
  });

  it('parses ;-separated lists', () => {
    expect(parseDirections('90;270')).toEqual([90, 270]);
    expect(parseDirections(' 0 ; SE ;')).toEqual([0, 135]);
  });

  it('normalizes into [0, 360) whole degrees and dedupes', () => {
    expect(parseDirections('360')).toEqual([0]);
    expect(parseDirections('-90')).toEqual([270]);
    expect(parseDirections('92.6')).toEqual([93]);
    expect(parseDirections('720;0')).toEqual([0]);
  });

  it('reads field-of-view ranges as their clockwise midpoint', () => {
    expect(parseDirections('45-135')).toEqual([90]);
    expect(parseDirections('315-45')).toEqual([0]);
    expect(parseDirections('NW-NE')).toEqual([0]);
  });

  it('drops parts it cannot read and returns undefined when nothing is left', () => {
    expect(parseDirections('forward;90')).toEqual([90]);
    expect(parseDirections('forward')).toBeUndefined();
    expect(parseDirections('both')).toBeUndefined();
    expect(parseDirections('')).toBeUndefined();
    expect(parseDirections(undefined)).toBeUndefined();
  });
});

describe('classifyTags', () => {
  it('maps OSM tags to camera types', () => {
    expect(classifyTags({ man_made: 'surveillance', 'surveillance:type': 'ALPR' })).toBe('alpr');
    expect(classifyTags({ highway: 'speed_camera' })).toBe('speed');
    expect(classifyTags({ enforcement: 'maxspeed' })).toBe('speed');
    expect(classifyTags({ highway: 'traffic_signals', enforcement: 'traffic_signals' })).toBe(
      'red_light',
    );
    expect(classifyTags({ highway: 'traffic_signals' })).toBeUndefined();
    expect(
      classifyTags({ man_made: 'surveillance', 'surveillance:type': 'camera' }),
    ).toBeUndefined();
  });
});

describe('normalizeElements', () => {
  const { cameras, report } = normalizeElements(fixture.elements);
  const byId = new Map(cameras.map((c) => [c.id, c]));

  it('skips malformed elements and dedupes by id', () => {
    expect(report.elements).toBe(25);
    expect(report.relations).toBe(3);
    expect(report.skipped).toEqual({
      malformed: 4,
      unsupportedType: 1,
      noCoordinates: 2,
      outOfRange: 2,
      unclassified: 1,
      duplicate: 1,
    });
    expect(cameras).toHaveLength(11);
    expect(new Set(cameras.map((c) => c.id)).size).toBe(cameras.length);
    expect(report.cameras).toBe(11);
    expect(report.countsByType).toEqual({ alpr: 3, speed: 5, red_light: 3 });
  });

  it('keeps the first occurrence of a duplicated node', () => {
    expect(byId.get('osm-n11735126001')).toEqual({
      id: 'osm-n11735126001',
      lat: 33.7489954,
      lon: -84.3879824,
      type: 'alpr',
      directions: [45],
      operator: 'Atlanta Police Department',
      brand: 'Flock Safety',
    });
  });

  it('types relation devices from the relation', () => {
    expect(byId.get('osm-n4200000010')).toMatchObject({ type: 'speed' });
    expect(byId.get('osm-n4200000010')?.directions).toBeUndefined();
    expect(byId.get('osm-n4200000020')).toMatchObject({ type: 'red_light', directions: [90] });
    // from/to members are not cameras
    expect(byId.has('osm-n4200000011')).toBe(false);
  });

  it('types a device by its relation ahead of highway=speed_camera', () => {
    // Order: ALPR tags, own enforcement=*, the relation's enforcement=*, highway=speed_camera.
    expect(byId.get('osm-n4200000030')).toMatchObject({ type: 'red_light', directions: [270] });
    expect(classifyNode({ highway: 'speed_camera' }, 'red_light')).toBe('red_light');
    expect(classifyNode({ enforcement: 'maxspeed' }, 'red_light')).toBe('speed');
    expect(classifyNode({ man_made: 'surveillance', 'surveillance:type': 'ALPR' }, 'speed')).toBe(
      'alpr',
    );
  });

  it('reads direction, then camera:direction', () => {
    expect(byId.get('osm-n11735126002')?.directions).toEqual([90, 270]);
    expect(byId.get('osm-n11735126003')?.directions).toEqual([180]);
    expect(byId.get('osm-n4200000001')?.directions).toEqual([0]);
  });

  it('keeps valid coordinates at the antimeridian', () => {
    expect(byId.get('osm-n4200000040')).toMatchObject({ lat: 52.9, lon: 179.6 });
    expect(byId.get('osm-n4200000041')).toMatchObject({ lon: -180, directions: [0] });
  });

  it('sorts cameras by numeric OSM id', () => {
    const ids = cameras.map((c) => Number(c.id.slice('osm-n'.length)));
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it('never throws on hostile input', () => {
    const odd: unknown[] = [
      undefined,
      42,
      [],
      { type: 'node', id: 1.5, lat: 1, lon: 1 },
      { type: 'node', id: 7, lat: Number.NaN, lon: 1, tags: { highway: 'speed_camera' } },
      { type: 'node', id: 8, lat: 1, lon: 1, tags: 'nope' },
      { type: 'relation', id: 9, tags: { enforcement: 'maxspeed' }, members: 'nope' },
      { type: 'relation', id: 10, tags: { enforcement: 'maxspeed' }, members: [null, 3] },
    ];
    const result = normalizeElements(odd);
    expect(result.cameras).toEqual([]);
    expect(result.report.skipped).toMatchObject({
      malformed: 4,
      noCoordinates: 1,
      unclassified: 1,
    });
  });
});

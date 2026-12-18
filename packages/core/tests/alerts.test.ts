import { describe, expect, it } from 'vitest';
import { createAlertEngine, type AlertEvent, type Fix } from '../src/alerts';
import { destinationPoint } from '../src/geo';
import { CameraIndex } from '../src/spatial';
import type { Camera, LatLng } from '../src/types';

// A northbound road through Austin, TX.
const road0 = { lat: 30.2672, lon: -97.7431 };
const onRoad = (north: number, east = 0): LatLng =>
  destinationPoint(destinationPoint(road0, 0, north), 90, east);

function cam(id: string, north: number, extra: Partial<Camera> = {}, east = 8): Camera {
  const p = onRoad(north, east);
  return { id, lat: p.lat, lon: p.lon, type: 'alpr', ...extra };
}

let t = 0;
function fix(north: number, extra: Partial<Fix> = {}, east = 0): Fix {
  const p = onRoad(north, east);
  t += 1000;
  return { lat: p.lat, lon: p.lon, accuracy: 5, heading: 0, speed: 15, timestamp: t, ...extra };
}

/** Drives north (or south) from `from` to `to` in `step` meter increments, collecting events. */
function drive(
  engine: ReturnType<typeof createAlertEngine>,
  from: number,
  to: number,
  step = 20,
  extra: Partial<Fix> = {},
): AlertEvent[] {
  const events: AlertEvent[] = [];
  const dir = to >= from ? 1 : -1;
  for (let n = from; dir > 0 ? n <= to : n >= to; n += step * dir) {
    events.push(...engine.update(fix(n, { heading: dir > 0 ? 0 : 180, ...extra })));
  }
  return events;
}

const kinds = (events: AlertEvent[], id?: string) =>
  events.filter((e) => !id || e.camera.id === id).map((e) => e.kind);

describe('createAlertEngine', () => {
  it('emits approach, reminder at 150 m and passed, once each per pass', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 1000)]), { types: ['alpr'] });
    const events = drive(engine, 0, 1300);
    expect(kinds(events)).toEqual(['approach', 'reminder', 'passed']);
    expect(events[0]!.distanceMeters).toBeLessThanOrEqual(500);
    expect(events[0]!.distanceMeters).toBeGreaterThan(480);
    expect(events[1]!.distanceMeters).toBeLessThanOrEqual(150);
    expect(events[1]!.distanceMeters).toBeGreaterThan(130);
  });

  it('dedupes per camera and skips perpendicular', () => {
    // Two cameras at one intersection: one watches our road, one watches the cross street.
    const index = new CameraIndex([
      cam('ours', 600, { directions: [180] }),
      cam('ours2', 605, { directions: [0] }, -8),
      cam('cross', 600, { directions: [90] }, -10),
    ]);
    const engine = createAlertEngine(index, { types: ['alpr'] });
    const events = drive(engine, 0, 700, 5);
    expect(kinds(events, 'ours')).toEqual(['approach', 'reminder', 'passed']);
    expect(kinds(events, 'ours2')).toEqual(['approach', 'reminder', 'passed']);
    expect(kinds(events, 'cross')).toEqual([]);
  });

  it('ignores fixes with accuracy > 100 m', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 300)]), { types: ['alpr'] });
    expect(engine.update(fix(0, { accuracy: 150 }))).toEqual([]);
    expect(engine.update(fix(0, { accuracy: Number.NaN }))).toEqual([]);
    expect(kinds(engine.update(fix(0, { accuracy: 100 })))).toEqual(['approach']);
  });

  it('does not let a rejected fix move the derived heading', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 300, {}, 0)]), { types: ['alpr'] });
    expect(engine.update(fix(0, { heading: undefined }))).toEqual([]);
    // A wild fix 200 m west; if it were used, the next bearing would point east of north.
    expect(engine.update(fix(0, { heading: undefined, accuracy: 300 }, -200))).toEqual([]);
    expect(kinds(engine.update(fix(20, { heading: undefined })))).toEqual(['approach']);
  });

  it('re-arms after passing and alerts again on the next pass', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 500)]), { types: ['alpr'] });
    const first = drive(engine, 0, 700);
    expect(kinds(first)).toEqual(['approach', 'reminder', 'passed']);
    // U-turn and drive back south past it.
    const back = drive(engine, 700, 0);
    expect(kinds(back)).toEqual(['approach', 'reminder', 'passed']);
  });

  it('does not re-alert while still within the re-arm distance', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 500)]), { types: ['alpr'] });
    drive(engine, 300, 560);
    // Turn around 60 m past it: the camera is not re-armed yet.
    expect(drive(engine, 560, 300)).toEqual([]);
  });

  it('only alerts for cameras ahead', () => {
    const engine = createAlertEngine(
      new CameraIndex([cam('behind', -200), cam('side', 0, {}, 300)]),
      { types: ['alpr'] },
    );
    expect(drive(engine, 0, 100)).toEqual([]);
  });

  it('filters by type', () => {
    const index = new CameraIndex([cam('s', 300, { type: 'speed' }), cam('a', 350)]);
    const engine = createAlertEngine(index, { types: ['alpr'] });
    expect(engine.update(fix(0)).map((e) => e.camera.id)).toEqual(['a']);
  });

  it('uses at least 800 m at speeds of 20 m/s and above', () => {
    const index = new CameraIndex([cam('c', 700)]);
    const slow = createAlertEngine(index, { types: ['alpr'] });
    expect(slow.update(fix(0, { speed: 10 }))).toEqual([]);
    const fast = createAlertEngine(index, { types: ['alpr'] });
    expect(kinds(fast.update(fix(0, { speed: 25 })))).toEqual(['approach']);
    const far = createAlertEngine(index, { types: ['alpr'], distanceMeters: 1000 });
    expect(kinds(far.update(fix(0, { speed: 5 })))).toEqual(['approach']);
  });

  it('emits only an approach when first seen inside the reminder distance', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 100)]), { types: ['alpr'] });
    expect(kinds(drive(engine, 0, 90, 10))).toEqual(['approach']);
  });

  it('honors custom reminder and re-arm distances', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 500)]), {
      types: ['alpr'],
      reminderMeters: 300,
      rearmMeters: 20,
    });
    const events = drive(engine, 0, 560);
    expect(kinds(events)).toEqual(['approach', 'reminder', 'passed']);
    expect(events[1]!.distanceMeters).toBeLessThanOrEqual(300);
    // Back south: first seen 60 m away, inside the reminder distance, so approach only.
    expect(kinds(drive(engine, 560, 300))).toEqual(['approach', 'passed']);
  });

  it('needs a heading: none on a lone fix, then derives one from real movement', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 300, {}, 0)]), { types: ['alpr'] });
    expect(engine.update(fix(0, { heading: -1 }))).toEqual([]);
    // 4 m of jitter is not movement.
    expect(engine.update(fix(4, { heading: Number.NaN }))).toEqual([]);
    expect(kinds(engine.update(fix(15, { heading: undefined })))).toEqual(['approach']);
  });

  it('ignores the reported heading when nearly stopped', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 200, {}, 0)]), { types: ['alpr'] });
    // A stopped phone reports a bogus heading that happens to point at the camera.
    expect(engine.update(fix(0, { heading: 0, speed: 0.2 }))).toEqual([]);
  });

  it('does not report passed from GPS jitter while stopped', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 200, {}, 0)]), { types: ['alpr'] });
    expect(kinds(engine.update(fix(0)))).toEqual(['approach']);
    // Stopped at a light: fixes wander a few meters and heading reports are junk.
    const events = [
      ...engine.update(fix(-3, { speed: 0, heading: 180 }, 2)),
      ...engine.update(fix(2, { speed: 0, heading: 270 }, -3)),
      ...engine.update(fix(-1, { speed: 0, heading: undefined }, 1)),
    ];
    expect(events).toEqual([]);
    expect(kinds(drive(engine, 20, 300))).toEqual(['reminder', 'passed']);
  });

  it('reports passed when turning away, and alerts on a later approach', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 450, {}, 0)]), { types: ['alpr'] });
    expect(kinds(engine.update(fix(0)))).toEqual(['approach']);
    // Turn east and drive 1.5 km away without passing it, then come back.
    const away: AlertEvent[] = [];
    for (let e = 0; e <= 1500; e += 100) away.push(...engine.update(fix(0, { heading: 90 }, e)));
    expect(kinds(away)).toEqual(['passed']);
    for (let e = 1500; e >= 0; e -= 100) engine.update(fix(0, { heading: 270 }, e));
    expect(kinds(engine.update(fix(10)))).toEqual(['approach']);
  });

  it('needs 2 consecutive behind fixes to report passed, so one bad heading keeps the reminder', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 450, {}, 0)]), { types: ['alpr'] });
    expect(kinds(engine.update(fix(0)))).toEqual(['approach']);
    expect(engine.update(fix(5, { heading: 100 }))).toEqual([]);
    expect(engine.update(fix(10, { heading: 0 }))).toEqual([]);
    expect(kinds(drive(engine, 30, 500))).toEqual(['reminder', 'passed']);
  });

  it('holds the heading through a GPS jump while stopped', () => {
    const index = new CameraIndex([cam('behind', 300, {}, 0), cam('ahead', 900, {}, 0)]);
    const engine = createAlertEngine(index, { types: ['alpr'] });
    const before = drive(engine, 0, 420);
    expect(kinds(before, 'behind')).toEqual(['approach', 'reminder', 'passed']);
    expect(kinds(before, 'ahead')).toEqual(['approach']);
    // Stopped at a light: one fix jumps 15 m back (speed reported 0), then one with unknown speed
    // and a 30 m accuracy radius. Neither may flip the heading.
    expect(engine.update(fix(420, { speed: 0, heading: undefined, accuracy: 20 }))).toEqual([]);
    expect(engine.update(fix(405, { speed: 0, heading: undefined, accuracy: 20 }))).toEqual([]);
    expect(engine.update(fix(395, { speed: undefined, heading: undefined, accuracy: 30 }))).toEqual(
      [],
    );
    // iOS reports -1 for both when it has no valid course or speed.
    expect(engine.update(fix(405, { speed: -1, heading: -1, accuracy: 20 }))).toEqual([]);
    const after = drive(engine, 440, 1000);
    expect(kinds(after, 'ahead')).toEqual(['reminder', 'passed']);
    expect(kinds(after, 'behind')).toEqual([]);
  });

  it('skips fixes with invalid coordinates', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 300)]), { types: ['alpr'] });
    expect(engine.update({ ...fix(0), lat: Number.NaN })).toEqual([]);
  });

  it('sorts events by distance', () => {
    const engine = createAlertEngine(new CameraIndex([cam('far', 450), cam('near', 250)]), {
      types: ['alpr'],
    });
    expect(engine.update(fix(0)).map((e) => e.camera.id)).toEqual(['near', 'far']);
  });

  it('reset() clears all state', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 300)]), { types: ['alpr'] });
    expect(kinds(engine.update(fix(0)))).toEqual(['approach']);
    expect(engine.update(fix(10))).toEqual([]);
    engine.reset();
    expect(kinds(engine.update(fix(10)))).toEqual(['approach']);
  });
});

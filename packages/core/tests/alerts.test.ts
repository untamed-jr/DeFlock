import { describe, expect, it } from 'vitest';
import {
  AHEAD_TOLERANCE_DEG,
  HIGH_SPEED_ALERT_METERS,
  createAlertEngine,
  type AlertEvent,
  type Fix,
} from '../src/alerts';
import { destinationPoint } from '../src/geo';
import { CameraIndex } from '../src/spatial';
import type { Camera, CameraType, LatLng } from '../src/types';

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

  it('alerts again when the driver turns off, goes around the block and then passes the camera', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 400, {}, 0)]), { types: ['alpr'] });
    const events: AlertEvent[] = [];
    for (let n = 0; n <= 200; n += 15) events.push(...engine.update(fix(n)));
    // Right turn 200 m short of the camera, one block east, north, then west past the camera.
    for (let e = 15; e <= 150; e += 15) events.push(...engine.update(fix(200, { heading: 90 }, e)));
    for (let n = 215; n <= 400; n += 15) events.push(...engine.update(fix(n, {}, 150)));
    const before = events.length;
    for (let e = 135; e >= -150; e -= 15) {
      events.push(...engine.update(fix(400, { heading: 270 }, e)));
    }
    expect(kinds(events.slice(0, before))).toEqual(['approach', 'passed']);
    const second = events.slice(before);
    expect(kinds(second)).toEqual(['approach', 'passed']);
    // The second alert comes before the camera, not after it.
    expect(second[0]!.distanceMeters).toBeGreaterThan(100);
  });

  it('recovers when two bad headings far out dismissed the alert', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 600, {}, 0)]), { types: ['alpr'] });
    expect(kinds(engine.update(fix(120)))).toEqual(['approach']);
    // A loop ramp or two junk headings: the camera reads as behind for two fixes.
    expect(engine.update(fix(135, { heading: 180 }))).toEqual([]);
    expect(kinds(engine.update(fix(150, { heading: 180 })))).toEqual(['passed']);
    const rest = drive(engine, 165, 800, 15);
    expect(kinds(rest)).toEqual(['approach', 'reminder', 'passed']);
    expect(rest[0]!.distanceMeters).toBeGreaterThan(300);
  });

  it('does not alert again from junk headings while creeping away just past a camera', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 300, {}, 0)]), { types: ['alpr'] });
    expect(kinds(drive(engine, 0, 340))).toEqual(['approach', 'reminder', 'passed']);
    // Stop-and-go just past the camera: the position wanders and the heading reports point back.
    const events = [
      ...engine.update(fix(350, { speed: 2, heading: 180 })),
      ...engine.update(fix(335, { speed: 2, heading: 170 })),
      ...engine.update(fix(360, { speed: 2, heading: 200 })),
      ...engine.update(fix(345, { speed: 2, heading: 180 })),
      ...engine.update(fix(380, { speed: 2, heading: 190 })),
    ];
    expect(events).toEqual([]);
  });

  it('reports passed when a tracked camera is dropped after a gap in fixes', () => {
    const engine = createAlertEngine(new CameraIndex([cam('c', 400, {}, 0)]), { types: ['alpr'] });
    expect(kinds(engine.update(fix(0)))).toEqual(['approach']);
    // A tunnel: the next usable fix is 1.6 km past the camera. The UI still has to be told.
    expect(kinds(engine.update(fix(2000)))).toEqual(['passed']);
    expect(engine.update(fix(2030))).toEqual([]);
  });

  it('alerts at highway speed with 1 Hz fixes, wherever the fixes happen to land', () => {
    for (let phase = 0; phase < 35; phase += 5) {
      const engine = createAlertEngine(new CameraIndex([cam('c', 2000)]), { types: ['alpr'] });
      const events = drive(engine, phase, 2400, 35, { speed: 35 });
      expect(kinds(events)).toEqual(['approach', 'reminder', 'passed']);
      expect(events[0]!.distanceMeters).toBeGreaterThan(760);
      expect(events[1]!.distanceMeters).toBeGreaterThan(110);
    }
  });

  it('alerts once each for two cameras 15 m apart', () => {
    const index = new CameraIndex([cam('a', 600), cam('b', 615, {}, -8)]);
    const engine = createAlertEngine(index, { types: ['alpr'] });
    const events = drive(engine, 0, 900, 15);
    expect(kinds(events, 'a')).toEqual(['approach', 'reminder', 'passed']);
    expect(kinds(events, 'b')).toEqual(['approach', 'reminder', 'passed']);
  });

  describe('isCandidate (route mode: only cameras on the route)', () => {
    // The route is the northbound road. `on` is on it; `parallel` is on a street 200 m east.
    const routeIndex = () =>
      new CameraIndex([cam('on', 1500, {}, 0), cam('parallel', 600, {}, 200)]);
    /** An engine whose candidate set the test can swap, as the app does on off-route and reroute. */
    function filtered(index: CameraIndex, initial: string[] | null) {
      let only: Set<string> | null = initial ? new Set(initial) : null;
      const engine = createAlertEngine(index, {
        types: ['alpr'],
        isCandidate: (camera) => !only || only.has(camera.id),
      });
      return {
        engine,
        setOnly: (ids: string[] | null) => {
          only = ids ? new Set(ids) : null;
        },
      };
    }

    it('on the route, a camera on a parallel street does not alert', () => {
      const { engine } = filtered(routeIndex(), ['on']);
      // Passes within 200 m of `parallel`, which is ahead and in range from about 140 m on.
      const events = drive(engine, 0, 1000);
      expect(kinds(events, 'parallel')).toEqual([]);
      expect(kinds(events)).toEqual(['approach']);
      expect(events[0]!.camera.id).toBe('on');
    });

    it('alerts at once for a suppressed camera when the driver leaves the route toward it', () => {
      const { engine, setOnly } = filtered(routeIndex(), ['on']);
      expect(drive(engine, 0, 400)).toEqual([]);
      // Off the route, heading north-east for the camera 283 m away.
      setOnly(null);
      const events = engine.update(fix(400, { heading: 45 }));
      expect(kinds(events)).toEqual(['approach']);
      expect(events[0]!.camera.id).toBe('parallel');
      expect(events[0]!.distanceMeters).toBeCloseTo(283, 0);
      // And the rest of the pass is normal: a reminder, then passed.
      const rest: AlertEvent[] = [];
      for (let m = 20; m <= 400; m += 20) {
        const along = m / Math.SQRT2;
        rest.push(...engine.update(fix(400 + along, { heading: 45 }, along)));
      }
      expect(kinds(rest)).toEqual(['reminder', 'passed']);
    });

    it('alerts at the normal distance for a camera first met after leaving the route', () => {
      const index = new CameraIndex([cam('side', 1200, {}, 150)]);
      const { engine, setOnly } = filtered(index, []);
      expect(drive(engine, 0, 300)).toEqual([]);
      setOnly(null);
      const events = drive(engine, 320, 900);
      expect(kinds(events)).toEqual(['approach']);
      expect(events[0]!.distanceMeters).toBeLessThanOrEqual(500);
      expect(events[0]!.distanceMeters).toBeGreaterThan(480);
    });

    it('does not alert twice for an on-route camera when the driver goes off route and back', () => {
      const index = new CameraIndex([cam('on', 800, {}, 0)]);
      const { engine, setOnly } = filtered(index, ['on']);
      expect(kinds(drive(engine, 0, 400))).toEqual(['approach']);
      setOnly(null);
      expect(drive(engine, 420, 500)).toEqual([]);
      setOnly(['on']);
      expect(kinds(drive(engine, 520, 1000))).toEqual(['reminder', 'passed']);
    });

    it('a reroute swaps the candidates without alerting again for cameras already alerted', () => {
      const index = new CameraIndex([
        cam('shared', 700, {}, 0),
        cam('old-only', 720, {}, 5),
        cam('new-only', 1300, {}, 0),
      ]);
      const { engine, setOnly } = filtered(index, ['shared', 'old-only']);
      const before = drive(engine, 0, 400);
      expect(kinds(before, 'shared')).toEqual(['approach']);
      expect(kinds(before, 'old-only')).toEqual(['approach']);
      // The new route keeps `shared`, drops `old-only` and adds `new-only`.
      setOnly(['shared', 'new-only']);
      const after = drive(engine, 420, 1600);
      expect(kinds(after, 'shared')).toEqual(['reminder', 'passed']);
      // Already announced, so it still finishes: the card needs its `passed`.
      expect(kinds(after, 'old-only')).toEqual(['reminder', 'passed']);
      expect(kinds(after, 'new-only')).toEqual(['approach', 'reminder', 'passed']);
    });

    it('re-arms normally: a camera on the new route alerts again on the next pass', () => {
      const index = new CameraIndex([cam('shared', 500, {}, 0)]);
      const { engine, setOnly } = filtered(index, ['shared']);
      expect(kinds(drive(engine, 0, 700))).toEqual(['approach', 'reminder', 'passed']);
      setOnly(['shared', 'other']);
      // U-turn and back past it.
      expect(kinds(drive(engine, 700, 0))).toEqual(['approach', 'reminder', 'passed']);
    });

    it('a camera that leaves the candidate set does not alert again until it is back in it', () => {
      const index = new CameraIndex([cam('c', 500, {}, 0)]);
      const { engine, setOnly } = filtered(index, ['c']);
      expect(kinds(drive(engine, 0, 700))).toEqual(['approach', 'reminder', 'passed']);
      setOnly([]);
      expect(drive(engine, 700, 0)).toEqual([]);
      setOnly(['c']);
      expect(kinds(drive(engine, 0, 700))).toEqual(['approach', 'reminder', 'passed']);
    });
  });
  describe('settings read on every fix (changed during a trip)', () => {
    /** An engine whose types and distance the test can change, as Settings does mid-trip. */
    function live(index: CameraIndex, initial: { types: CameraType[]; distance?: number }) {
      const current = { ...initial };
      const engine = createAlertEngine(index, {
        types: () => current.types,
        distanceMeters: () => current.distance ?? 500,
      });
      return { engine, current };
    }

    it('changing the distance or the types does not alert again for a camera being approached', () => {
      const { engine, current } = live(new CameraIndex([cam('c', 1000)]), { types: ['alpr'] });
      expect(kinds(drive(engine, 0, 600))).toEqual(['approach']);
      current.distance = 800;
      expect(drive(engine, 620, 700)).toEqual([]);
      current.distance = 300;
      current.types = ['alpr', 'speed'];
      expect(drive(engine, 720, 800)).toEqual([]);
      // The pass finishes once: one reminder, one passed.
      expect(kinds(drive(engine, 820, 1300))).toEqual(['reminder', 'passed']);
    });

    it('a new distance applies to the next camera', () => {
      const index = new CameraIndex([cam('near', 1000), cam('far', 3000)]);
      const { engine, current } = live(index, { types: ['alpr'], distance: 300 });
      const first = drive(engine, 0, 1300);
      expect(kinds(first)).toEqual(['approach', 'reminder', 'passed']);
      expect(first[0]!.distanceMeters).toBeLessThanOrEqual(300);
      expect(first[0]!.distanceMeters).toBeGreaterThan(280);
      current.distance = 800;
      const second = drive(engine, 1320, 2400);
      expect(kinds(second)).toEqual(['approach']);
      expect(second[0]!.distanceMeters).toBeLessThanOrEqual(800);
      expect(second[0]!.distanceMeters).toBeGreaterThan(780);
    });

    it('a shorter distance does not drop and re-announce a camera already alerted from farther out', () => {
      const { engine, current } = live(new CameraIndex([cam('c', 1500)]), {
        types: ['alpr'],
        distance: 1200,
      });
      expect(kinds(drive(engine, 0, 400))).toEqual(['approach']);
      // 1,080 m away: beyond the forget distance a 300 m setting would give.
      current.distance = 300;
      expect(drive(engine, 420, 1300)).toEqual([]);
      expect(kinds(drive(engine, 1320, 1800))).toEqual(['reminder', 'passed']);
    });

    it('a newly enabled type alerts normally, even with the camera already in range', () => {
      const { engine, current } = live(new CameraIndex([cam('s', 1000, { type: 'speed' })]), {
        types: ['alpr'],
      });
      expect(drive(engine, 0, 700)).toEqual([]);
      current.types = ['alpr', 'speed'];
      const events = drive(engine, 720, 1300);
      expect(kinds(events)).toEqual(['approach', 'reminder', 'passed']);
      expect(events[0]!.distanceMeters).toBeCloseTo(280, -1);
    });

    it('a newly disabled type starts no alerts; one already alerted only reports passed', () => {
      const index = new CameraIndex([
        cam('s1', 1000, { type: 'speed' }),
        cam('s2', 2500, { type: 'speed' }),
        cam('a', 2600),
      ]);
      const { engine, current } = live(index, { types: ['alpr', 'speed'] });
      expect(kinds(drive(engine, 0, 600), 's1')).toEqual(['approach']);
      current.types = ['alpr'];
      const rest = drive(engine, 620, 2900);
      // No reminder chime for a type the driver just turned off, but the card still goes.
      expect(kinds(rest, 's1')).toEqual(['passed']);
      expect(kinds(rest, 's2')).toEqual([]);
      expect(kinds(rest, 'a')).toEqual(['approach', 'reminder', 'passed']);
    });
  });

  describe('camera index read on every fix (data refreshed during a trip)', () => {
    it('keeps what it has announced when the index is swapped for one with the same ids', () => {
      let index = new CameraIndex([cam('c', 1000), cam('d', 2000)]);
      const engine = createAlertEngine(() => index, { types: ['alpr'] });
      const before = drive(engine, 0, 600);
      expect(kinds(before, 'c')).toEqual(['approach']);

      // A background refresh: new objects, same stable ids, plus a camera that is new.
      index = new CameraIndex([cam('c', 1000), cam('d', 2000), cam('new', 1500)]);
      const after = drive(engine, 620, 2300);
      expect(kinds(after, 'c')).toEqual(['reminder', 'passed']);
      expect(kinds(after, 'new')).toEqual(['approach', 'reminder', 'passed']);
      expect(kinds(after, 'd')).toEqual(['approach', 'reminder', 'passed']);
    });

    it('still takes a plain index', () => {
      const engine = createAlertEngine(new CameraIndex([cam('c', 1000)]), { types: ['alpr'] });
      expect(kinds(drive(engine, 0, 1300))).toEqual(['approach', 'reminder', 'passed']);
    });
  });

  it('exports the distances and angles the app shares with it', () => {
    expect(AHEAD_TOLERANCE_DEG).toBe(60);
    expect(HIGH_SPEED_ALERT_METERS).toBe(800);
    // The exported value is the one in use: at 20 m/s the alert comes at 800 m.
    const engine = createAlertEngine(new CameraIndex([cam('c', 2000)]), { types: ['alpr'] });
    const events = drive(engine, 0, 1400, 20, { speed: 20 });
    expect(events[0]!.distanceMeters).toBeLessThanOrEqual(HIGH_SPEED_ALERT_METERS);
    expect(events[0]!.distanceMeters).toBeGreaterThan(HIGH_SPEED_ALERT_METERS - 20);
  });
});

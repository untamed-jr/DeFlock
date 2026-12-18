import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  CameraIndex,
  type AlertEngineOptions,
  type AlertEvent,
  type Camera,
} from '@sightroute/core';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { AlertCard } from '../src/alerts/AlertCard';
import { nearestCameraAhead, routeCameraIds } from '../src/alerts/nearest';
import {
  useCameraAlerts,
  type AlertSettings,
  type CameraAlertDeps,
} from '../src/alerts/useCameraAlerts';
import type { SpeechLine } from '../src/nav/speechQueue';
import { DEG_PER_METER, eastRoute, fixAt } from './navFixtures';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(async () => undefined) }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Warning: 'warning' },
  ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('../src/alerts/sounds', () => ({
  playAlertSound: jest.fn(),
  SOUND_DURATION_MS: { chime: 700, soft: 350 },
}));

const settings: AlertSettings = {
  alertTypes: ['alpr', 'speed', 'red_light'],
  alertDistanceMeters: 500,
  alertSound: true,
  alertVoice: true,
  alertHaptics: true,
  units: 'imperial',
};

/** A camera on the equator `eastMeters` east of the origin. */
function cam(id: string, eastMeters: number, type: Camera['type'] = 'alpr'): Camera {
  return { id, lat: 0, lon: eastMeters * DEG_PER_METER, type };
}

function harness() {
  const index = new CameraIndex([]);
  let next: AlertEvent[] = [];
  const engineOptions: AlertEngineOptions[] = [];
  const said: SpeechLine[] = [];
  const deps = {
    createEngine: jest.fn((_index: CameraIndex, opts: AlertEngineOptions) => {
      engineOptions.push(opts);
      return {
        update: () => {
          const events = next;
          next = [];
          return events;
        },
        reset: () => undefined,
      };
    }),
    playSound: jest.fn(),
    say: jest.fn((line: SpeechLine) => {
      said.push(line);
    }),
    silence: jest.fn(),
    haptic: jest.fn(),
    now: () => 1000,
  } satisfies CameraAlertDeps;
  return {
    index,
    deps,
    said,
    engineOptions,
    /** Events the fake engine returns for the next fix. */
    emit: (...events: AlertEvent[]) => {
      next = events;
    },
  };
}

const textOf = (line: SpeechLine) => (typeof line.text === 'function' ? line.text() : line.text);

describe('useCameraAlerts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('builds the engine from the settings', async () => {
    const h = harness();
    await renderHook(() =>
      useCameraAlerts(
        h.index,
        { ...settings, alertTypes: ['alpr'], alertDistanceMeters: 800 },
        { deps: h.deps },
      ),
    );
    expect(h.engineOptions).toEqual([{ types: ['alpr'], distanceMeters: 800 }]);
  });

  it('approach: chime, then the voice line after the chime, a warning vibration and the card', async () => {
    const h = harness();
    const camera = cam('c1', 152);
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit({ kind: 'approach', camera, distanceMeters: 152 });
    await act(async () => result.current.handleFix(fixAt(0)));

    expect(h.deps.playSound).toHaveBeenCalledWith('chime');
    expect(h.deps.haptic).toHaveBeenCalledWith('warning');
    expect(h.said).toHaveLength(1);
    expect(h.said[0]).toMatchObject({ priority: 'camera', notBefore: 1000 + 700 + 150 });
    expect(textOf(h.said[0]!)).toBe('License plate camera ahead, 500 feet');
    expect(result.current.alert).toMatchObject({ camera, distanceMeters: 152 });
  });

  it('the voice line uses the distance at the moment it is spoken, and is stale once passed', async () => {
    const h = harness();
    const camera = cam('c1', 400);
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit({ kind: 'approach', camera, distanceMeters: 400 });
    await act(async () => result.current.handleFix(fixAt(0)));
    await act(async () => result.current.handleFix(fixAt(248)));
    expect(textOf(h.said[0]!)).toBe('License plate camera ahead, 500 feet');
    expect(h.said[0]!.isStale?.()).toBe(false);

    h.emit({ kind: 'passed', camera, distanceMeters: 20 });
    await act(async () => result.current.handleFix(fixAt(420)));
    expect(h.said[0]!.isStale?.()).toBe(true);
    expect(textOf(h.said[0]!)).toBeNull();
    expect(result.current.alert).toBeNull();
  });

  it('counts the card distance down on every fix', async () => {
    const h = harness();
    const camera = cam('c1', 500);
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit({ kind: 'approach', camera, distanceMeters: 500 });
    await act(async () => result.current.handleFix(fixAt(0)));
    await act(async () => result.current.handleFix(fixAt(100)));
    expect(result.current.alert?.distanceMeters).toBeCloseTo(400, 0);
    await act(async () => result.current.handleFix(fixAt(350)));
    expect(result.current.alert?.distanceMeters).toBeCloseTo(150, 0);
  });

  it('reminder: a soft chime and a light vibration, no voice', async () => {
    const h = harness();
    const camera = cam('c1', 500);
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit({ kind: 'approach', camera, distanceMeters: 500 });
    await act(async () => result.current.handleFix(fixAt(0)));
    jest.clearAllMocks();
    h.emit({ kind: 'reminder', camera, distanceMeters: 150 });
    await act(async () => result.current.handleFix(fixAt(350)));
    expect(h.deps.playSound).toHaveBeenCalledTimes(1);
    expect(h.deps.playSound).toHaveBeenCalledWith('soft');
    expect(h.deps.haptic).toHaveBeenCalledWith('light');
    expect(h.deps.say).not.toHaveBeenCalled();
  });

  it('respects the sound, voice and vibration settings', async () => {
    const camera = cam('c1', 300);
    const cases: Array<[Partial<AlertSettings>, { sound: number; voice: number; haptic: number }]> =
      [
        [{ alertSound: false }, { sound: 0, voice: 1, haptic: 1 }],
        [{ alertVoice: false }, { sound: 1, voice: 0, haptic: 1 }],
        [{ alertHaptics: false }, { sound: 1, voice: 1, haptic: 0 }],
        [
          { alertSound: false, alertVoice: false, alertHaptics: false },
          { sound: 0, voice: 0, haptic: 0 },
        ],
      ];
    for (const [override, expected] of cases) {
      const h = harness();
      const s = { ...settings, ...override };
      const { result } = await renderHook(() => useCameraAlerts(h.index, s, { deps: h.deps }));
      h.emit({ kind: 'approach', camera, distanceMeters: 300 });
      await act(async () => result.current.handleFix(fixAt(0)));
      h.emit({ kind: 'reminder', camera, distanceMeters: 150 });
      await act(async () => result.current.handleFix(fixAt(150)));

      expect(h.deps.playSound).toHaveBeenCalledTimes(expected.sound * 2);
      expect(h.deps.say).toHaveBeenCalledTimes(expected.voice);
      expect(h.deps.haptic).toHaveBeenCalledTimes(expected.haptic * 2);
      // The card shows whatever the settings are.
      expect(result.current.alert?.camera.id).toBe('c1');
    }
  });

  it('without the chime the voice does not wait', async () => {
    const h = harness();
    const s = { ...settings, alertSound: false };
    const { result } = await renderHook(() => useCameraAlerts(h.index, s, { deps: h.deps }));
    h.emit({ kind: 'approach', camera: cam('c1', 300), distanceMeters: 300 });
    await act(async () => result.current.handleFix(fixAt(0)));
    expect(h.said[0]!.notBefore).toBeUndefined();
  });

  it('mute silences chime and voice but keeps vibration and the card, and stops current speech', async () => {
    const h = harness();
    const { result, rerender } = await renderHook(
      ({ muted }: { muted: boolean }) =>
        useCameraAlerts(h.index, settings, { deps: h.deps, muted }),
      { initialProps: { muted: true } },
    );
    expect(h.deps.silence).toHaveBeenCalledTimes(1);
    h.emit({ kind: 'approach', camera: cam('c1', 300), distanceMeters: 300 });
    await act(async () => result.current.handleFix(fixAt(0)));
    expect(h.deps.playSound).not.toHaveBeenCalled();
    expect(h.deps.say).not.toHaveBeenCalled();
    expect(h.deps.haptic).toHaveBeenCalledWith('warning');
    expect(result.current.alert?.camera.id).toBe('c1');

    await rerender({ muted: false });
    h.emit({ kind: 'approach', camera: cam('c2', 600), distanceMeters: 400 });
    await act(async () => result.current.handleFix(fixAt(200)));
    expect(h.deps.playSound).toHaveBeenCalledWith('chime');
    expect(h.deps.say).toHaveBeenCalledTimes(1);
  });

  it('two cameras at once: one chime, one voice line, nearest on the card, then the other', async () => {
    const h = harness();
    const near = cam('near', 200, 'red_light');
    const far = cam('far', 260, 'alpr');
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit(
      { kind: 'approach', camera: near, distanceMeters: 200 },
      { kind: 'approach', camera: far, distanceMeters: 260 },
    );
    await act(async () => result.current.handleFix(fixAt(0)));
    expect(h.deps.playSound).toHaveBeenCalledTimes(1);
    expect(h.deps.say).toHaveBeenCalledTimes(1);
    expect(textOf(h.said[0]!)).toBe('Red light camera ahead, 700 feet');
    expect(result.current.alert?.camera.id).toBe('near');

    h.emit({ kind: 'passed', camera: near, distanceMeters: 15 });
    await act(async () => result.current.handleFix(fixAt(215)));
    expect(result.current.alert?.camera.id).toBe('far');
  });

  it('dismiss hides the card for that camera only', async () => {
    const h = harness();
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit({ kind: 'approach', camera: cam('c1', 400), distanceMeters: 400 });
    await act(async () => result.current.handleFix(fixAt(0)));
    await act(async () => result.current.dismiss());
    expect(result.current.alert).toBeNull();
    await act(async () => result.current.handleFix(fixAt(100)));
    expect(result.current.alert).toBeNull();

    h.emit({ kind: 'approach', camera: cam('c2', 600), distanceMeters: 450 });
    await act(async () => result.current.handleFix(fixAt(150)));
    expect(result.current.alert?.camera.id).toBe('c2');
  });

  it('drops the card when the driver moves away without a passed event', async () => {
    const h = harness();
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit({ kind: 'approach', camera: cam('c1', 400), distanceMeters: 400 });
    await act(async () => result.current.handleFix(fixAt(0)));
    await act(async () => result.current.handleFix(fixAt(100)));
    // Turned around: 160 m further away than the closest point.
    await act(async () => result.current.handleFix(fixAt(-60)));
    expect(result.current.alert).toBeNull();
  });

  it('ignores unusable fixes and does nothing without camera data', async () => {
    const h = harness();
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit({ kind: 'approach', camera: cam('c1', 400), distanceMeters: 400 });
    await act(async () => result.current.handleFix(fixAt(0, 0, { accuracy: 500 })));
    expect(h.deps.playSound).not.toHaveBeenCalled();

    const none = harness();
    const { result: empty } = await renderHook(() =>
      useCameraAlerts(null, settings, { deps: none.deps }),
    );
    await act(async () => empty.current.handleFix(fixAt(0)));
    expect(none.deps.createEngine).not.toHaveBeenCalled();
    expect(empty.current.alert).toBeNull();
  });

  it('route mode: only cameras on the route alert; without the filter all do', async () => {
    const h = harness();
    const onRoute = cam('on-route', 300);
    const parallel = cam('parallel', 320, 'speed');
    const only = new Set(['on-route']);
    const { result, rerender } = await renderHook(
      ({ ids }: { ids: ReadonlySet<string> | null }) =>
        useCameraAlerts(h.index, settings, { deps: h.deps, onlyCameraIds: ids }),
      { initialProps: { ids: only as ReadonlySet<string> | null } },
    );
    h.emit({ kind: 'approach', camera: parallel, distanceMeters: 320 });
    await act(async () => result.current.handleFix(fixAt(0)));
    expect(h.deps.playSound).not.toHaveBeenCalled();
    expect(h.deps.say).not.toHaveBeenCalled();
    expect(h.deps.haptic).not.toHaveBeenCalled();
    expect(result.current.alert).toBeNull();

    // Its reminder and pass are ignored too.
    h.emit({ kind: 'reminder', camera: parallel, distanceMeters: 150 });
    await act(async () => result.current.handleFix(fixAt(170)));
    expect(h.deps.playSound).not.toHaveBeenCalled();
    expect(h.deps.haptic).not.toHaveBeenCalled();

    h.emit({ kind: 'approach', camera: onRoute, distanceMeters: 120 });
    await act(async () => result.current.handleFix(fixAt(180)));
    expect(h.deps.playSound).toHaveBeenCalledWith('chime');
    expect(result.current.alert?.camera.id).toBe('on-route');

    // Off the route (or Drive mode): the filter is lifted.
    await rerender({ ids: null });
    h.emit({ kind: 'approach', camera: cam('elsewhere', 600), distanceMeters: 400 });
    await act(async () => result.current.handleFix(fixAt(200)));
    expect(h.deps.say).toHaveBeenCalledTimes(2);
  });

  it('a camera can alert again after it was passed, and a far-away pass still dismisses', async () => {
    const h = harness();
    const camera = cam('c1', 400);
    const { result } = await renderHook(() => useCameraAlerts(h.index, settings, { deps: h.deps }));
    h.emit({ kind: 'approach', camera, distanceMeters: 400 });
    await act(async () => result.current.handleFix(fixAt(0)));
    const firstLine = h.said[0]!;
    // After a tunnel the pass arrives late, far beyond the camera.
    h.emit({ kind: 'passed', camera, distanceMeters: 700 });
    await act(async () => result.current.handleFix(fixAt(450)));
    expect(result.current.alert).toBeNull();
    expect(firstLine.isStale?.()).toBe(true);

    // Coming back toward it: a fresh alert, card and voice line.
    h.emit({ kind: 'approach', camera, distanceMeters: 350 });
    await act(async () => result.current.handleFix(fixAt(750)));
    expect(result.current.alert).toMatchObject({ camera, distanceMeters: 350 });
    expect(h.deps.playSound).toHaveBeenCalledTimes(2);
    expect(h.said).toHaveLength(2);
    expect(h.said[1]!.key).toBe(h.said[0]!.key);
    expect(textOf(h.said[1]!)).toBe('License plate camera ahead, a quarter mile');

    h.emit({ kind: 'passed', camera, distanceMeters: 30 });
    await act(async () => result.current.handleFix(fixAt(430)));
    expect(result.current.alert).toBeNull();
  });

  it('works with the real engine end to end', async () => {
    const real = harness();
    const index = new CameraIndex([cam('osm-n1', 600)]);
    const { createEngine: _fake, ...deps } = real.deps;
    const { result } = await renderHook(() => useCameraAlerts(index, settings, { deps }));
    await act(async () => result.current.handleFix(fixAt(0)));
    expect(result.current.alert).toBeNull();
    await act(async () => result.current.handleFix(fixAt(448)));
    expect(result.current.alert?.camera.id).toBe('osm-n1');
    expect(textOf(real.said[0]!)).toBe('License plate camera ahead, 500 feet');
    await act(async () => result.current.handleFix(fixAt(620)));
    await act(async () => result.current.handleFix(fixAt(640)));
    expect(result.current.alert).toBeNull();
  });
});

describe('AlertCard', () => {
  it('shows the type and distance, announces once per camera, and dismisses on tap', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    const onDismiss = jest.fn();
    const camera = cam('c1', 152);
    const view = await render(
      <AlertCard alert={{ camera, distanceMeters: 152 }} units="imperial" onDismiss={onDismiss} />,
    );
    expect(screen.getByTestId('alert-name')).toHaveTextContent('License plate camera ahead');
    expect(screen.getByTestId('alert-distance')).toHaveTextContent('500 ft');
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('License plate camera ahead, 500 feet');

    await view.rerender(
      <AlertCard alert={{ camera, distanceMeters: 91 }} units="imperial" onDismiss={onDismiss} />,
    );
    expect(screen.getByTestId('alert-distance')).toHaveTextContent('300 ft');
    expect(announce).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('nearestCameraAhead', () => {
  const index = new CameraIndex([
    cam('behind', -300),
    cam('ahead-far', 900, 'speed'),
    cam('ahead-near', 400),
  ]);

  it('finds the closest camera ahead of the heading', () => {
    expect(nearestCameraAhead(index, { lat: 0, lon: 0 }, 90, ['alpr', 'speed'])?.camera.id).toBe(
      'ahead-near',
    );
    expect(nearestCameraAhead(index, { lat: 0, lon: 0 }, 270, ['alpr', 'speed'])?.camera.id).toBe(
      'behind',
    );
  });

  it('filters by type and needs a heading', () => {
    expect(nearestCameraAhead(index, { lat: 0, lon: 0 }, 90, ['speed'])?.camera.id).toBe(
      'ahead-far',
    );
    expect(nearestCameraAhead(index, { lat: 0, lon: 0 }, undefined, ['alpr'])).toBeNull();
    expect(nearestCameraAhead(index, { lat: 0, lon: 0 }, 0, ['alpr', 'speed'])).toBeNull();
  });
});

describe('routeCameraIds', () => {
  it('keeps cameras within 40 m of the route line and of the alert types', () => {
    const at = (
      id: string,
      east: number,
      north: number,
      type: Camera['type'] = 'alpr',
    ): Camera => ({
      id,
      lat: north * DEG_PER_METER,
      lon: east * DEG_PER_METER,
      type,
    });
    const index = new CameraIndex([
      at('on', 500, 10),
      at('edge', 800, 35),
      at('parallel', 600, 90),
      at('speed-on', 900, 5, 'speed'),
      // Faces across the road: kept here, the alert engine decides on direction.
      { ...at('sideways', 1200, 8), directions: [0] },
    ]);
    const route = eastRoute('r', 2000);
    expect([...routeCameraIds(route, index, ['alpr', 'speed', 'red_light'])].sort()).toEqual([
      'edge',
      'on',
      'sideways',
      'speed-on',
    ]);
    expect([...routeCameraIds(route, index, ['speed'])]).toEqual(['speed-on']);
  });
});

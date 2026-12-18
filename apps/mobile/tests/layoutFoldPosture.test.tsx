/// <reference types="jest" />
// TypeScript 6 defaults `types` to [], so the Jest globals need an explicit reference.
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { Dimensions, Text } from 'react-native';

// Workaround for a duplicate React in this install: the app pins react 19.3.0
// (apps/mobile/node_modules/react) while react-native, the test renderer and RNTL use the
// hoisted 19.3.1. Two copies break hooks ("Cannot read properties of null (reading
// 'useState')"). Point app code at the renderer's copy. Remove once React is deduped.
jest.mock('react', () => jest.requireActual('../../../node_modules/react'));

import type { NativeFoldPosturePayload } from '../modules/fold-posture/src/FoldPosture.types';

type Listener = (payload: NativeFoldPosturePayload) => void;

const mockFold = {
  payload: { posture: 'unknown', hinge: null } as NativeFoldPosturePayload,
  listener: undefined as Listener | undefined,
  available: false,
};

jest.mock('../modules/fold-posture/src/FoldPostureModule', () => ({
  __esModule: true,
  get default() {
    if (!mockFold.available) return null;
    return {
      getPosture: () => mockFold.payload,
      addListener: (_event: string, listener: Listener) => {
        mockFold.listener = listener;
        return {
          remove: () => {
            mockFold.listener = undefined;
          },
        };
      },
    };
  },
}));

// Imported after jest.mock so the hook sees the mockFold module.
import { useFoldPosture } from '../modules/fold-posture';
import { AdaptiveShell } from '../src/layout/AdaptiveShell';
import { useLayoutMode } from '../src/layout/useLayoutMode';

async function setWindow(width: number, height: number) {
  await act(async () => {
    Dimensions.set({
      window: { width, height, scale: 2, fontScale: 1 },
      screen: { width, height, scale: 2, fontScale: 1 },
    });
  });
}

beforeEach(() => {
  mockFold.payload = { posture: 'unknown', hinge: null };
  mockFold.listener = undefined;
  mockFold.available = false;
});

describe('useFoldPosture', () => {
  it('falls back to unknown when the native module is missing', async () => {
    const { result } = await renderHook(() => useFoldPosture());
    expect(result.current).toEqual({ posture: 'unknown' });
  });

  it('reads the native posture and follows posture events', async () => {
    mockFold.available = true;
    mockFold.payload = { posture: 'flat', hinge: null };
    const { result } = await renderHook(() => useFoldPosture());
    expect(result.current).toEqual({ posture: 'flat' });

    await act(async () => {
      mockFold.listener?.({
        posture: 'half_open',
        hinge: { x: 0, y: 440, width: 1104, height: 4, orientation: 'horizontal' },
      });
    });
    expect(result.current).toEqual({
      posture: 'half_open',
      hinge: { x: 0, y: 440, width: 1104, height: 4, orientation: 'horizontal' },
    });
  });
});

describe('useLayoutMode with a native fold', () => {
  it('reports tabletop for a half-open horizontal hinge', async () => {
    await setWindow(1104, 884);
    mockFold.available = true;
    mockFold.payload = {
      posture: 'half_open',
      hinge: { x: 0, y: 440, width: 1104, height: 4, orientation: 'horizontal' },
    };
    const { result } = await renderHook(() => useLayoutMode());
    expect(result.current).toEqual({
      width: 'expanded',
      tabletop: true,
      hingeRect: { x: 0, y: 440, width: 1104, height: 4 },
    });
  });
});

describe('AdaptiveShell with a native fold', () => {
  it('tabletop: map above the hinge and panel below it', async () => {
    await setWindow(1104, 884);
    mockFold.available = true;
    mockFold.payload = {
      posture: 'half_open',
      hinge: { x: 0, y: 440, width: 1104, height: 4, orientation: 'horizontal' },
    };
    await render(<AdaptiveShell map={<Text>map</Text>} panel={<Text>panel</Text>} />);

    expect(screen.getByTestId('adaptive-shell-map')).toHaveStyle({ top: 0, height: 440 });
    expect(screen.getByTestId('adaptive-shell-panel')).toHaveStyle({ top: 444, height: 440 });
  });

  it('vertical hinge: the side panel sits on the far side of the hinge from the map', async () => {
    await setWindow(884, 1104);
    mockFold.available = true;
    mockFold.payload = {
      posture: 'half_open',
      hinge: { x: 440, y: 0, width: 4, height: 1104, orientation: 'vertical' },
    };
    await render(<AdaptiveShell map={<Text>map</Text>} panel={<Text>panel</Text>} />);

    expect(screen.getByTestId('adaptive-shell-map')).toHaveStyle({ left: 444, width: 440 });
    expect(screen.getByTestId('adaptive-shell-panel')).toHaveStyle({ left: 0, width: 440 });
  });
});

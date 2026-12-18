/// <reference types="jest" />
// TypeScript 6 defaults `types` to [], so the Jest globals need an explicit reference.
import { act, render, screen } from '@testing-library/react-native';
import { Dimensions, Text } from 'react-native';

// Workaround for a duplicate React in this install: the app pins react 19.3.0
// (apps/mobile/node_modules/react) while react-native, the test renderer and RNTL use the
// hoisted 19.3.1. Two copies break hooks ("Cannot read properties of null (reading
// 'useState')"). Point app code at the renderer's copy. Remove once React is deduped.
jest.mock('react', () => jest.requireActual('../../../node_modules/react'));

import { AdaptiveShell } from '../src/layout/AdaptiveShell';

async function setWindow(width: number, height: number) {
  await act(async () => {
    Dimensions.set({
      window: { width, height, scale: 2, fontScale: 1 },
      screen: { width, height, scale: 2, fontScale: 1 },
    });
  });
}

const shell = (panelVisible?: boolean) => (
  <AdaptiveShell
    map={<Text>map content</Text>}
    panel={<Text>panel content</Text>}
    panelVisible={panelVisible}
  />
);

describe('AdaptiveShell (no native fold module, as in Jest and Expo Go)', () => {
  it('compact: map fills the window and the panel is anchored to the bottom', async () => {
    await setWindow(393, 852);
    await render(shell());

    expect(screen.getByText('map content')).toBeOnTheScreen();
    expect(screen.getByText('panel content')).toBeOnTheScreen();
    expect(screen.getByTestId('adaptive-shell-map')).toHaveStyle({
      left: 0,
      top: 0,
      width: 393,
      height: 852,
    });
    expect(screen.getByTestId('adaptive-shell-panel')).toHaveStyle({
      left: 0,
      width: 393,
      bottom: 0,
    });
  });

  it('expanded: map plus a 360 dp side panel', async () => {
    await setWindow(1000, 800);
    await render(shell());

    expect(screen.getByTestId('adaptive-shell-panel')).toHaveStyle({
      left: 0,
      top: 0,
      width: 360,
      height: 800,
    });
    expect(screen.getByTestId('adaptive-shell-map')).toHaveStyle({
      left: 360,
      top: 0,
      width: 640,
      height: 800,
    });
  });

  it('does not render the panel when panelVisible is false', async () => {
    await setWindow(393, 852);
    await render(shell(false));

    expect(screen.getByText('map content')).toBeOnTheScreen();
    expect(screen.queryByText('panel content')).toBeNull();
  });
});

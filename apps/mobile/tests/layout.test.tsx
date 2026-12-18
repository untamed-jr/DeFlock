import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';
import RootLayout from '../src/app/_layout';
import Onboarding from '../src/app/onboarding';
import { SETTINGS_STORAGE_KEY, useSettings } from '../src/state/settings';

// See onboarding.test.tsx: point the app's duplicate react at the root copy.
jest.mock('react', () => jest.requireActual('../../../node_modules/react'));
jest.mock('react/jsx-runtime', () => jest.requireActual('../../../node_modules/react/jsx-runtime'));
jest.mock('react/jsx-dev-runtime', () =>
  jest.requireActual('../../../node_modules/react/jsx-dev-runtime'),
);
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@gorhom/bottom-sheet', () => jest.requireActual('@gorhom/bottom-sheet/mock'));
jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn() }));

function Home() {
  return <Text>map home</Text>;
}

const routes = {
  _layout: RootLayout,
  index: Home,
  onboarding: Onboarding,
  settings: () => <Text>settings</Text>,
  about: () => <Text>about</Text>,
};

describe('root layout', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useSettings.getState().resetAll();
    await useSettings.persist.rehydrate();
  });

  it('sends a new user to onboarding, then to the map once onboarded', async () => {
    const router = await renderRouter(routes, { initialUrl: '/' });
    expect(router.getPathname()).toBe('/onboarding');
    expect(screen.queryByText('map home')).toBeNull();

    await act(async () => useSettings.getState().set({ onboarded: true }));
    expect(router.getPathname()).toBe('/');
    expect(screen.getByText('map home')).toBeTruthy();
  });

  it('redirects deep links to onboarding until onboarded', async () => {
    const router = await renderRouter(routes, { initialUrl: '/about' });
    expect(router.getPathname()).toBe('/onboarding');
  });

  it('lets an onboarded user open screens directly', async () => {
    await AsyncStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ state: { onboarded: true }, version: 1 }),
    );
    await useSettings.persist.rehydrate();
    const router = await renderRouter(routes, { initialUrl: '/settings' });
    expect(router.getPathname()).toBe('/settings');
  });
});

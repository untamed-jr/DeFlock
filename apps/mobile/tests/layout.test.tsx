import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';
import RootLayout from '../src/app/_layout';
import Onboarding from '../src/app/onboarding';
import { SETTINGS_STORAGE_KEY, useSettings } from '../src/state/settings';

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
  // Screens other engineers add; the layout lists them in the onboarded group.
  search: () => <Text>search</Text>,
  route: () => <Text>route</Text>,
  navigate: () => <Text>navigate</Text>,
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

  it.each(['/about', '/search', '/navigate'])(
    'redirects a deep link to %s to onboarding until onboarded',
    async (url) => {
      const router = await renderRouter(routes, { initialUrl: url });
      expect(router.getPathname()).toBe('/onboarding');
    },
  );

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

import type { ConfigContext, ExpoConfig } from 'expo/config';
import rootPackage from '../../package.json';

const RELAY_URL = process.env.EXPO_PUBLIC_RELAY_URL ?? 'https://relay.sightroute.workers.dev';
const DATA_BASE_URL =
  process.env.EXPO_PUBLIC_DATA_BASE_URL ?? 'https://untamed-jr.github.io/DeFlock/data';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Sightroute',
  slug: 'sightroute',
  scheme: 'sightroute',
  // Store version strings must be plain numbers: 1.0.0-rc.2 ships as 1.0.0 (build number differs).
  version: rootPackage.version.split('-')[0],
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'app.sightroute',
    supportsTablet: false,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'Sightroute uses your location to show cameras near you, warn you as you approach them, and guide you along your route. Your location never leaves your phone for alerts.',
      UIBackgroundModes: ['location', 'audio'],
    },
  },
  android: {
    package: 'app.sightroute',
    adaptiveIcon: {
      backgroundColor: '#0B0F14',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: [
      'ACCESS_FINE_LOCATION',
      'ACCESS_COARSE_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'POST_NOTIFICATIONS',
    ],
    blockedPermissions: ['ACCESS_BACKGROUND_LOCATION'],
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-audio',
    'expo-localization',
    'expo-asset',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#0B0F14',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Sightroute uses your location to show cameras near you, warn you as you approach them, and guide you along your route. Your location never leaves your phone for alerts.',
        isIosBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
        isAndroidBackgroundLocationEnabled: false,
      },
    ],
    '@maplibre/maplibre-react-native',
    ['expo-build-properties', { ios: { deploymentTarget: '16.4' } }],
  ],
  experiments: { typedRoutes: true },
  extra: {
    // Set after `eas init` (owner step); EAS builds fail without it.
    ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
    relayUrl: RELAY_URL,
    dataBaseUrl: DATA_BASE_URL,
    relayToken: process.env.EXPO_PUBLIC_RELAY_TOKEN ?? 'dev',
  },
});

import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { ExpoConfig } from 'expo/config';

const ENV_KEYS = ['EXPO_PUBLIC_RELAY_URL', 'EXPO_PUBLIC_RELAY_TOKEN'] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

function loadConfig(): ExpoConfig {
  let config: ExpoConfig | undefined;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../app.config') as { default: (ctx: { config: object }) => ExpoConfig };
    config = mod.default({ config: {} });
  });
  if (!config) throw new Error('app.config did not load');
  return config;
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('app.config relay URL', () => {
  it('has no relay URL when the build does not set one, so nothing is sent to a host we do not run', () => {
    delete process.env.EXPO_PUBLIC_RELAY_URL;
    expect(loadConfig().extra?.relayUrl).toBe('');
  });

  it('uses the relay URL the build sets', () => {
    process.env.EXPO_PUBLIC_RELAY_URL = 'https://sightroute-relay.example.workers.dev';
    expect(loadConfig().extra?.relayUrl).toBe('https://sightroute-relay.example.workers.dev');
  });
});

import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { PermissionsAndroid, Platform } from 'react-native';

import { requestTripNotificationPermission } from '../src/nav/notificationPermission';

const POST = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;

function onPlatform(os: 'ios' | 'android', version: number | string) {
  jest.replaceProperty(Platform, 'OS', os);
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
}

function mockPermissions(granted: boolean, request: () => Promise<string> = async () => 'granted') {
  const check = jest.spyOn(PermissionsAndroid, 'check').mockImplementation(async () => granted);
  const ask = jest
    .spyOn(PermissionsAndroid, 'request')
    .mockImplementation(request as typeof PermissionsAndroid.request);
  return { check, ask };
}

/** Lets the helper's un-awaited check and request run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('trip notification permission', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('asks on Android 13 (API 33) and later when not yet granted', async () => {
    onPlatform('android', 33);
    const { check, ask } = mockPermissions(false);
    requestTripNotificationPermission();
    await settle();
    expect(check).toHaveBeenCalledWith(POST);
    expect(ask).toHaveBeenCalledWith(POST);
  });

  it('does not ask again once granted', async () => {
    onPlatform('android', 35);
    const { check, ask } = mockPermissions(true);
    requestTripNotificationPermission();
    await settle();
    expect(check).toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });

  it('does nothing before Android 13, where the permission does not exist', async () => {
    onPlatform('android', 32);
    const { check, ask } = mockPermissions(false);
    requestTripNotificationPermission();
    await settle();
    expect(check).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });

  it('does nothing on iOS', async () => {
    onPlatform('ios', '27.1');
    const { check, ask } = mockPermissions(false);
    requestTripNotificationPermission();
    await settle();
    expect(check).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });

  it('returns at once and never throws, whatever the answer', async () => {
    onPlatform('android', 34);
    // The user hasn't answered yet: nothing waits for them.
    mockPermissions(false, () => new Promise<string>(() => undefined));
    expect(requestTripNotificationPermission()).toBeUndefined();

    jest.restoreAllMocks();
    onPlatform('android', 34);
    jest.spyOn(PermissionsAndroid, 'check').mockRejectedValue(new Error('no activity'));
    expect(() => requestTripNotificationPermission()).not.toThrow();
    await settle();
  });
});

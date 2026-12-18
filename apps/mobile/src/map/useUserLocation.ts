import type { LatLng } from '@sightroute/core';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

export type LocationPermission = 'unknown' | 'granted' | 'denied';

export interface UserLocation {
  permission: LocationPermission;
  /** The latest position while permission is granted. */
  position?: LatLng;
  /**
   * Asks for "While Using" location access, or opens the app's system settings when the
   * system won't ask again.
   */
  request: () => Promise<void>;
}

/** Updates often enough for the nearby count, rarely enough to be easy on the battery. */
const WATCH_OPTIONS: Location.LocationOptions = {
  accuracy: Location.Accuracy.Balanced,
  distanceInterval: 25,
  timeInterval: 5000,
};

/**
 * The user's position for the map home, using foreground ("While Using") permission only.
 * Never asks for "Always". Position stays in memory and is never sent anywhere.
 */
export function useUserLocation(): UserLocation {
  const [permission, setPermission] = useState<LocationPermission>('unknown');
  const [position, setPosition] = useState<LatLng>();
  const canAskAgain = useRef(true);

  const apply = useCallback((res: Location.LocationPermissionResponse) => {
    canAskAgain.current = res.canAskAgain;
    setPermission(res.granted ? 'granted' : res.status === 'undetermined' ? 'unknown' : 'denied');
    return res.granted;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let res = await Location.getForegroundPermissionsAsync();
        if (!res.granted && res.status === 'undetermined') {
          res = await Location.requestForegroundPermissionsAsync();
        }
        if (cancelled) return;
        if (!apply(res)) setPermission('denied');
      } catch {
        if (!cancelled) setPermission('denied');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apply]);

  useEffect(() => {
    if (permission !== 'granted') return;
    let cancelled = false;
    let subscription: Location.LocationSubscription | undefined;
    const update = (loc: Location.LocationObject) => {
      if (!cancelled) setPosition({ lat: loc.coords.latitude, lon: loc.coords.longitude });
    };
    Location.getLastKnownPositionAsync()
      .then((loc) => {
        if (loc) update(loc);
      })
      .catch(() => undefined);
    Location.watchPositionAsync(WATCH_OPTIONS, update)
      .then((sub) => {
        if (cancelled) sub.remove();
        else subscription = sub;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [permission]);

  const request = useCallback(async () => {
    if (!canAskAgain.current) {
      await Linking.openSettings().catch(() => undefined);
      return;
    }
    try {
      apply(await Location.requestForegroundPermissionsAsync());
    } catch {
      setPermission('denied');
    }
  }, [apply]);

  return { permission, position, request };
}

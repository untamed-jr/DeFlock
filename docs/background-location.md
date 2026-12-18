# Background location during a trip

Sightroute keeps location updates coming while the app is in the background, but only during
an active navigation or Drive session, and only with "While Using the App" permission. It never
asks for "Always" location.

This page records what was checked, what the app does, and what has not been tested on a device.

**Checked against:** `expo-location` 58.0.24 and `expo-task-manager` 58.0.x, by reading the
native sources in `node_modules` on 2026-12-18. **Not yet run on a phone:** see
[Not verified on a device](#not-verified-on-a-device).

## Summary

|                                                       | iOS                                                 | Android                                                                                                     |
| ----------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| API used                                              | `startLocationUpdatesAsync` with a TaskManager task | The same, with the `foregroundService` option                                                               |
| Permission needed                                     | Foreground ("While Using the App") only             | Foreground (`ACCESS_FINE_LOCATION`) only                                                                    |
| Works without "Always" / `ACCESS_BACKGROUND_LOCATION` | Yes                                                 | Yes, because a foreground service is used                                                                   |
| What the user sees                                    | Blue location indicator in the status bar           | Ongoing notification: "Sightroute is guiding your trip" (navigation) or "Camera alerts are on" (Drive mode) |
| Must be started while the app is on screen            | Yes (it is: a trip starts from a tap)               | Yes; expo-location refuses otherwise                                                                        |
| Fallback if the task can't start                      | `watchPositionAsync`, foreground only               | `watchPositionAsync`, foreground only                                                                       |

So the answer to "does `startLocationUpdatesAsync` work with only when-in-use permission in SDK
58?" is **yes on both platforms**, and no per-platform fallback is needed. The fallback exists
only for runtime failures.

## What the sources say

### iOS (`ios/LocationModule.swift`, `ios/TaskConsumers/EXLocationTaskConsumer.m`)

`startLocationUpdatesAsync` checks three things and nothing else:

1. Location Services are on.
2. **Foreground** permission is granted (`ensureForegroundLocationPermissions`). The source
   comments that a user-initiated session "does NOT require the background location permission",
   and the module does not check it.
3. The app declares the `location` background mode (`UIBackgroundModes`).

The task consumer then creates a `CLLocationManager` with
`allowsBackgroundLocationUpdates = YES` and calls `startUpdatingLocation`. With "While Using the
App" authorization, iOS keeps delivering updates after the app goes to the background as long as
the session was started in the foreground, and shows the blue indicator because we pass
`showsBackgroundLocationIndicator: true`.

The consumer also calls `startMonitoringSignificantLocationChanges`. As far as we know that
service only relaunches a terminated app with "Always" authorization, which Sightroute never has;
this is from Apple's documentation, not from the expo-location source, and is on the list to
verify below.

Geofencing (`startGeofencingAsync`) does require background permission. Sightroute does not use
it.

### Android (`LocationModule.kt`, `taskConsumers/LocationTaskConsumer.kt`)

`startLocationUpdatesAsync` throws unless all of these hold:

1. Foreground location permission is granted.
2. Either background permission is granted **or** the `foregroundService` option is set. We
   always set it, so `ACCESS_BACKGROUND_LOCATION` is not needed. It is blocked in
   `app.config.ts`.
3. The app is in the foreground at the time of the call
   (`ForegroundServiceStartNotAllowedException` otherwise).
4. `FOREGROUND_SERVICE` and, on Android 14+, `FOREGROUND_SERVICE_LOCATION` are in the manifest.
   Both are in `app.config.ts`.

The consumer then starts `LocationTaskService` as a foreground service with our notification.
Fixes are reported immediately while the activity is on screen. While it is paused they go
through a "deferred" buffer, which reports as soon as `deferredUpdatesInterval` and
`deferredUpdatesDistance` are met; we set both to 0, so every fix is reported.

## What the app does

All of this is in `apps/mobile/src/nav/locationTask.ts`.

- **Task:** `sightroute-trip-location`, defined at module top level with
  `TaskManager.defineTask`. It converts each location to core's `Fix` and forwards it to the one
  active trip session, held in memory. Nothing is written to disk or sent anywhere.
- **Options:** `accuracy: BestForNavigation`, `activityType: AutomotiveNavigation`,
  `showsBackgroundLocationIndicator: true`, `pausesUpdatesAutomatically: false`,
  `timeInterval: 1000`, `distanceInterval: 0`, both deferral options 0, and a `foregroundService`
  with `killServiceOnDestroy: true`.
- **Permission:** `getForegroundPermissionsAsync`, then `requestForegroundPermissionsAsync` if it
  can still be asked. `requestBackgroundPermissionsAsync` is never called; tests assert this.
- **One source of fixes:** the task, or the `watchPositionAsync` fallback, never both. Batches
  are forwarded oldest first and a timestamp is never forwarded twice. This matters because
  off-route detection and "camera passed" both count consecutive fixes.
- **Fallback:** if `startLocationUpdatesAsync` throws (Expo Go, a refused foreground-service
  start, no task manager), tracking falls back to `watchPositionAsync` with the same accuracy.
  Guidance and alerts then work only while the app is on screen.

### Location never outlives a trip

Task registrations are stored by the OS side of expo-task-manager and survive an app kill. Four
guards keep location from running with no trip:

1. `startTripTracking` returns a stop function; the navigation session calls it on End, on
   arrival and when the screen unmounts.
2. If End or unmount happens while tracking is still starting, the session stops it the moment
   the start finishes.
3. When `locationTask.ts` loads, it stops the task if a previous run left it registered. This
   depends on the module being loaded at app start. Today it is, because expo-router loads every
   route module up front (`EXPO_ROUTER_IMPORT_MODE` is `sync` unless async routes are turned on)
   and `app/navigate.tsx` imports it. To not depend on that, `app/_layout.tsx` should have a
   side-effect import: `import '../nav/locationTask';`.
4. If the task fires and no trip session exists, the task stops itself. And if it fires before the
   task is defined at all, expo-task-manager's own JS unregisters it (`build/TaskManager.js`).

On Android, `killServiceOnDestroy: true` also ends the foreground service when the app is
swiped away.

## Audio in the background

- The chime uses `expo-audio` with `playsInSilentMode: true`, `interruptionMode: 'duckOthers'`
  and `shouldPlayInBackground: true`. Navigation apps play guidance with the ringer switch on
  silent, and a silenced camera alert defeats its purpose; the in-app mute button and the Sound
  and Voice settings are the controls. `UIBackgroundModes` already includes `audio`.
- Speech uses `expo-speech`. On iOS it runs with `useApplicationAudioSession: false`, so the
  system gives speech its own session, lowers other audio for the length of the line and
  restores it afterwards.
- On Android, `expo-speech` does not request audio focus, so speech plays over music at full
  volume without lowering it. The chime does lower it (through `expo-audio`'s focus request).
  Ducking Android speech would need a small native change: request
  `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK` around each utterance.

## Not verified on a device

None of this has been run on hardware yet. The owner has an iPhone Duo and no Android device, so
the Android items need a tester or an emulator with mock locations.

- iOS: updates and the blue indicator continue with the screen locked or another app in front,
  for a whole trip, with "While Using the App" permission.
- iOS: chime and speech are audible from the background, and music returns to full volume after
  each line.
- iOS: speech with `useApplicationAudioSession: false` is audible with the ringer switch on
  silent and from the background. If it isn't, change that option to `true` in
  `src/nav/voice.ts` so speech uses the app's own session (which is set to play in silent mode).
- iOS: a terminated app is not relaunched by significant-location-change monitoring.
- Android: the foreground-service notification appears and updates continue in the background.
- Android: how late fixes arrive in the background. They are handed to JS through a JobScheduler
  job, which may add delay. If alerts turn out late, the fix is native: deliver fixes from the
  service directly instead of through a job.
- Android 13+: the notification is only visible in the drawer if `POST_NOTIFICATIONS` has been
  granted at runtime. The service runs either way. When a trip's foreground service has started
  (navigation or Drive), `src/nav/notificationPermission.ts` checks the permission with
  `PermissionsAndroid` and asks for it if needed. It asks only after the location prompt has
  been answered, never waits for the answer or delays the trip, stores nothing about it, and
  does nothing on iOS or below API 33. Check on a device that the notification appears once the
  permission is granted mid-trip, and that the request is not dropped while the location
  prompt is up.
- Android 15+: playing the chime from the background relies on the location foreground service
  counting as a visible app for audio focus.
- Both: behavior when the OS kills the app mid-trip for memory. Expected: location stops (iOS
  cannot relaunch us without "Always"; Android's service is destroyed with the app), and the
  next launch clears the stale task.

## If this ever stops working without "Always"

If a later SDK makes background permission mandatory for `startLocationUpdatesAsync`, do not
request it. Options, in order of preference:

1. A small local Expo module (next to `modules/fold-posture`) that starts a
   `CLLocationManager` with `allowsBackgroundLocationUpdates` on iOS and a
   `foregroundServiceType="location"` service on Android. Both platforms allow this with
   foreground permission; only expo-location's own check would be in the way.
2. Foreground-only tracking (`watchPositionAsync`), with the screen kept awake. The code already
   falls back to this.

`expo-location/next` (a newer API exported by the package, with a `LocationUpdatesHandle`) was
not evaluated in depth and is not used.

## Config this depends on (in `app.config.ts`)

Checked with `expo prebuild`: the generated Info.plist has only `NSLocationWhenInUseUsageDescription`
among the location, motion and microphone keys, and `UIBackgroundModes` is exactly
`location` and `audio`.

- iOS: `UIBackgroundModes: ['location', 'audio']` and `NSLocationWhenInUseUsageDescription`.
  expo-task-manager always adds a `fetch` mode; a small plugin in `app.config.ts`
  (`withoutBackgroundFetch`) removes it, since no background fetch runs.
- expo-location plugin: `isIosBackgroundLocationEnabled: true`,
  `isAndroidForegroundServiceEnabled: true`, `isAndroidBackgroundLocationEnabled: false`, and
  `locationAlwaysAndWhenInUsePermission`, `locationAlwaysPermission`, `motionUsagePermission`
  and `locationFullAccuracyPermission` set to `false`, so no "Always", motion or temporary
  full-accuracy strings are written.
- expo-audio plugin: `microphonePermission: false`, `recordAudioAndroid: false`,
  `enableBackgroundPlayback: false`. The app never records, and it never starts expo-audio's
  lock-screen media service (only `setActiveForLockScreen` does), so neither the microphone
  permission nor a media-playback foreground service is declared.
- Android: `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`. Blocked:
  `ACCESS_BACKGROUND_LOCATION`, `RECORD_AUDIO`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`,
  `SYSTEM_ALERT_WINDOW`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`.

# fold-posture

Local Expo module that reports the fold posture and, when a hinge divides the window, the hinge
rect. `src/layout/useLayoutMode.ts` and `src/layout/AdaptiveShell.tsx` use it to keep the map and
panels off the fold.

```ts
import { useFoldPosture } from '../../modules/fold-posture';

const { posture, hinge } = useFoldPosture();
// posture: 'flat' | 'half_open' | 'closed' | 'unknown'
// hinge?: { x, y, width, height, orientation: 'vertical' | 'horizontal' } in window dp
```

When the native module is missing (Jest, Expo Go, web, or a dev build made before this module
existed), `requireOptionalNativeModule('FoldPosture')` returns `null` and the hook returns
`{ posture: 'unknown' }`. Layout then adapts from window size alone. Native payloads are validated
in `parseFoldPosture`; anything malformed becomes `unknown`.

`AdaptiveShell` computes its frames in window coordinates, the same space as the hinge rect. Mount
it full-window at the window origin (no router header, safe-area padding or margin around it) and
apply safe-area insets inside `map` and `panel`; otherwise the frames shift relative to the hinge.

## Linking

Nothing to configure. Expo autolinking scans the app's `modules/` directory for packages with an
`expo-module.config.json` next to a `package.json`.

- Expo docs, Autolinking: local modules are searched in `nativeModulesDir`, "which defaults to
  `./modules/`" (https://docs.expo.dev/modules/autolinking/).
- Checked against the installed `expo-modules-autolinking@58.1.0`:
  `nativeModulesDir` defaults to `resolvePathMaybe('./modules', appRoot)`, and
  `npx expo-modules-autolinking resolve -p android|apple` in `apps/mobile` lists `fold-posture`
  (Android class `app.sightroute.foldposture.FoldPostureModule`, pod `FoldPosture`).
- File layout follows `expo-module-template-local` (what `npx create-expo-module --local`
  generates) and the module DSL in `expo-modules-core@58.2.3`.

A development build is required (`npx expo run:ios|android` or EAS); Expo Go does not include it.

## Android: Jetpack WindowManager

`android/.../FoldPostureModule.kt` collects
`WindowInfoTracker.getOrCreate(activity).windowLayoutInfo(activity)` on the module's main
coroutine scope and maps the first `FoldingFeature`:

| WindowManager                        | JS                                   |
| ------------------------------------ | ------------------------------------ |
| `state == FLAT`                      | `flat`                               |
| `state == HALF_OPENED`               | `half_open`                          |
| no `FoldingFeature`                  | `unknown`                            |
| `isSeparating == true`               | `hinge` from `bounds` (px / density) |
| `orientation == VERTICAL/HORIZONTAL` | `hinge.orientation`                  |

- The hinge is reported only when `isSeparating` is true. Android docs: "A foldable device that is
  `HALF_OPENED` always reports `isSeparating` as true", and it is also true on dual-screen devices
  when the app spans both screens. A flat, non-separating fold doesn't split the layout.
- `bounds` are window pixels; dividing by display density gives the dp that `useWindowDimensions`
  uses.
- WindowManager has no "closed" state: a folded phone shows the app on its outer screen with no
  `FoldingFeature`, which looks the same as a regular phone. Android therefore never reports
  `closed`.
- Events fire only when the posture or the hinge rect changes.
- Dependency: `androidx.window:window:1.5.1`, the current stable release (release page, updated
  December 16, 2026). The callback adapter in `window-java` is deprecated in 1.6.0-alpha06, so the
  module uses the Flow API, which needs only `window`.

Sources:

- https://developer.android.com/develop/ui/compose/layouts/adaptive/foldables/make-your-app-fold-aware
  (`state`, `orientation`, `occlusionType`, `isSeparating`, `bounds`, tabletop = `HALF_OPENED` +
  `HORIZONTAL`, book = `HALF_OPENED` + `VERTICAL`)
- https://developer.android.com/jetpack/androidx/releases/window (1.5.1 stable)
- https://developer.android.com/reference/kotlin/androidx/window/java/layout/WindowInfoTrackerCallbackAdapter
  (deprecation note)

## iOS: iPhone Duo (iOS 27.1)

All names below were confirmed in Apple's documentation (developer.apple.com JSON for each page,
all marked "iOS 27.1"):

- `UIHingeInteraction`: "An interaction for observing the hinge state associated with the view's
  hierarchy." `init(updateHandler: (UIHingeInteraction, UIHingeInteraction.Update) -> Void)`.
  https://developer.apple.com/documentation/uikit/uihingeinteraction
- `UIHingeInteraction.Update.hinge: UIHinge?`: `nil` when the interaction leaves a hierarchy that
  provides hinge updates.
- `UIHinge.status: UIHinge.Status` (`closed`, `fullyOpen`, `partiallyOpen`, `unknown`) and
  `UIHinge.angle: CGFloat` (radians). https://developer.apple.com/documentation/uikit/uihinge
- `UIView.reservedRegions(kind:options:) -> [UIView.ReservedRegion]`, kinds `.occlusion` and
  `.division`, option `.includeInactive`; each region has `frame` (view coordinates, points,
  margins included), `isActive`, `kind`, `margins`.
  https://developer.apple.com/documentation/uikit/uiview/reservedregion
- Apple on divisions: "A division is active only when the device is partially open or closed.
  When iPhone Duo is fully open, the division is inactive", and "To find which direction the fold
  runs, compare the width and height of the division's frame."
- Overview: "Preparing your app for iPhone Duo"
  https://developer.apple.com/documentation/technologyoverviews/preparing-your-app-for-iphone-duo

What the module does:

| UIKit                                     | JS                      |
| ----------------------------------------- | ----------------------- |
| `UIHinge.Status.fullyOpen`                | `flat`                  |
| `UIHinge.Status.partiallyOpen`            | `half_open`             |
| `UIHinge.Status.closed`                   | `closed`                |
| `.unknown`, `nil` hinge, no hinge API     | `unknown`               |
| first active `.division` region on window | `hinge` (frame, points) |

- A `UIHingeInteraction` is added to the key window. Its handler fires as the angle changes; the
  module emits `onPostureChange` only when the posture or the division rect changes.
- The rect comes from `reservedRegions(kind: .division)` on the window, so it is in window points,
  the same units as React Native dp. `getPosture()` also refreshes it on the main thread, and
  `useFoldPosture` calls `getPosture()` on every window-size change, so rotation updates it.
- The hinge angle is not exposed: Apple's guidance is to lay out with reserved regions, not
  angles.

### Compile guards

The iOS 27.1 code is wrapped in `#if compiler(>=6.4) && FOLD_POSTURE_HINGE_SDK` and
`if #available(iOS 27.1, *)`.

`compiler(>=6.4)` alone is not enough. Apple's release notes say Xcode 27 "includes Swift 6.4 and
SDKs for iOS 27", and Xcode 27.1 "includes Swift 6.4 and SDKs for iOS 27.1". So Xcode 27.0 passes
the compiler check but its SDK has no `UIHingeInteraction`. `ios/FoldPosture.podspec` runs
`xcrun --sdk iphoneos --show-sdk-version` at `pod install` time and defines
`FOLD_POSTURE_HINGE_SDK` only for SDK 27.1 or later. With an older Xcode, a failed detection, or
an iOS version below 27.1 at run time, the module compiles and reports `unknown` with no hinge.
The layout still adapts from window size.

## Not verified here (Linux, no Xcode or Android SDK)

- The Swift and Kotlin sources have not been compiled. First EAS or local build: check
  `FoldPostureModule.swift` with Xcode 27.1 (hinge path on) and with an older Xcode (flag off),
  and `FoldPostureModule.kt` with the app's Gradle setup.
- On iPhone Duo, confirm: `UIHingeInteraction` on the key window receives updates; the
  `.division` frame lines up with `useWindowDimensions`; the podspec flag is set (Pods build log:
  `-D FOLD_POSTURE_HINGE_SDK`).
- If the app builds through Expo's Swift Package Manager path instead of CocoaPods, the podspec
  flag is not applied and the hinge path stays off. Add the same condition there
  (`swiftSettings: [.define("FOLD_POSTURE_HINGE_SDK")]`) once the build uses SDK 27.1.
- On an Android foldable emulator (Pixel Fold or 7.6" Fold-in), confirm tabletop and book
  postures and the hinge rect.
- Not handled: iPhone Duo's vertical navigation, tab and tool bars. They apply to UIKit and SwiftUI
  bars, and this React Native UI draws its own controls.

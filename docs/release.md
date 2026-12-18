# Release process

How Sightroute versions, tags, builds and ships. One-time account setup is in
[owner-setup.md](owner-setup.md).

## Versioning rule (the owner's)

| Stage                                           | Version            | Example                           |
| ----------------------------------------------- | ------------------ | --------------------------------- |
| Feature milestone while unreleased              | bump the **minor** | 0.1.0 → 0.2.0 → 0.3.0             |
| Fix or correction within a milestone            | bump the **patch** | 0.1.0 → 0.1.1 → 0.1.2, then 0.2.0 |
| Final candidates before the public store launch | `1.0.0-rc.N` tags  | v1.0.0-rc.1, v1.0.0-rc.2          |
| Public App Store and Play production launch     | 1.0.0              | v1.0.0                            |

Everything before 1.0.0 goes to **TestFlight and the Play testing tracks only**, never to the
public stores. 1.0.0 is not cut until the TestFlight phase is done.

## Conventional Commits drive the version

[release-please](https://github.com/googleapis/release-please) reads the commit messages on
`main`:

- `feat:` → minor bump while below 1.0 (`bump-minor-pre-major: true` in
  `release-please-config.json`).
- `fix:` → patch bump. `perf:` and `revert:` also count as releasable changes.
- `docs:`, `chore:`, `ci:`, `test:`, `refactor:`, `style:`, `build:` → no release on their own,
  and release-please's default changelog hides them.
- `feat!:` or a `BREAKING CHANGE:` footer is a major bump after 1.0. Below 1.0, the config's
  `bump-minor-pre-major` turns it into a minor bump instead.

Dependabot commits use the `chore(deps):` (npm) and `ci:` (GitHub Actions) prefixes, so they never
cut a release by themselves.

## How a release happens

1. Merge pull requests into `main` with **squash merge** (owner-setup step 3.7), so each PR title
   becomes one Conventional Commit.
2. The **Release Please** workflow (`.github/workflows/release-please.yml`) runs on every push to
   `main`. It opens or updates a pull request titled like `chore(main): release 0.2.0` that bumps
   `package.json`, `.release-please-manifest.json` and `CHANGELOG.md`.
3. When you're ready, review and merge that pull request. The workflow then creates the tag
   (`v0.2.0`) and the GitHub Release with the changelog as notes.
4. Run the **EAS build** workflow with profile `production` (see below) and submit.

The release PR is opened with the workflow's token, and GitHub does not run other workflows for
PRs opened that way, so CI won't show on it. Either run `npm run check` locally before merging,
or add a `RELEASE_PLEASE_TOKEN` secret (owner-setup step 15), which makes CI run on release PRs.

### Release candidates (1.0.0-rc.N)

release-please accepts a `Release-As:` footer whose value "must be a SemVer version, such as
`2.0.0` or `2.0.0-rc.1`" ([release-please README](https://github.com/googleapis/release-please#how-do-i-change-the-version-number)).
When the app is ready for final candidates:

```bash
git commit --allow-empty -m "chore: release 1.0.0-rc.1" -m "Release-As: 1.0.0-rc.1"
git push origin main
```

Merge the release PR it opens; that tags `v1.0.0-rc.1`. In the GitHub Release, tick **Set as a
pre-release**. For the next candidate use `Release-As: 1.0.0-rc.2`. For the launch, use
`Release-As: 1.0.0`.

**Store version strings must stay plain numbers.** Apple's `CFBundleShortVersionString` only
accepts dot-separated integers, and Play's `versionName` should match it. `apps/mobile/app.config.ts`
currently copies the root `package.json` version as is, so an `-rc.N` version would reach the
build. Until the app config strips the suffix (raised with the lead; for example
`rootPackage.version.split('-')[0]`), set the version for RC builds by hand or don't build from
an RC tag. An RC build is uploaded as app version **1.0.0** with a new build number, and the
`v1.0.0-rc.N` tag records which commit it was.

## App version and build numbers (EAS remote versioning)

There are two numbers on every build:

| Number                                    | iOS name                          | Android name  | Where it comes from                                                                       |
| ----------------------------------------- | --------------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| App version (what users see)              | `CFBundleShortVersionString`      | `versionName` | `version` in `app.config.ts`, which reads the root `package.json` (set by release-please) |
| Build number (must increase every upload) | `CFBundleVersion` (`buildNumber`) | `versionCode` | Stored on Expo's servers                                                                  |

`apps/mobile/eas.json` sets `"appVersionSource": "remote"` and `"autoIncrement": true` on the
`production` profile. Expo's docs say that with the remote source, Expo's servers "store and
manage" the build numbers, which "are considered the source of truth", and the first build starts
at 1 when none exist yet ([Expo: app versions](https://docs.expo.dev/build-reference/app-versions/)).
Each production build increments the build number automatically, so you never edit it.

Useful commands (run in `apps/mobile`):

```bash
npx eas-cli@latest build:version:get                 # show the current remote build numbers
npx eas-cli@latest build:version:set -p ios          # set it, e.g. after a manual upload
npx eas-cli@latest build:version:sync -p android     # write remote numbers into local native files
```

So `0.1.0 (1)`, `0.1.0 (2)` and `0.1.1 (3)` are normal: the build number keeps rising across
versions.

## Building

Run **Actions → EAS build → Run workflow** on GitHub:

| Input    | Choices             | Notes                                                                                                                                                                                 |
| -------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| platform | android, ios, all   | `all` runs both jobs.                                                                                                                                                                 |
| profile  | preview, production | `preview`: internal distribution (Android APK, iOS ad hoc for registered devices). `production`: store builds (Android AAB, iOS App Store build) with auto-incremented build numbers. |
| submit   | on/off              | Only for `production`: Android submits to the Play internal track, iOS to TestFlight.                                                                                                 |

Where each platform builds:

- **Android** builds on EAS cloud servers. The job queues the build and finishes; follow progress
  on expo.dev. With submit on, EAS submits the finished build itself.
- **iOS** builds on GitHub's `xcode-27` runner with `eas build --local`, with Xcode 27.1 selected,
  because full iPhone Duo support needs the iOS 27.1 SDK. The `.ipa` is attached to the workflow
  run as an artifact for 14 days. Expo's cloud image for SDK 58 (`sdk-58`) reportedly also ships
  Xcode 27.1 (not verified here), so a cloud iOS build may work too. The local path costs
  nothing on a public repository and pins the exact Xcode.

You can also build from the owner's Mac: `cd apps/mobile && npx eas-cli@latest build --platform ios --profile production --local`.

## Tracks

### iOS: TestFlight

1. **Internal testing**: the owner and App Store Connect users. Builds are available minutes
   after processing, with no review.
2. **External testing with a public link**: add a group under TestFlight → External Testing,
   submit the build for Beta App Review (the first build of a version needs a full review), then
   **Create Public Link**. Apple allows up to 10,000 external testers per app
   ([Apple: invite external testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers)).
3. **App Store**: only from 1.0.0, after the RC phase.

### Android: Play testing tracks

1. **Internal testing**: up to 100 testers, available within minutes, may skip full review.
   `eas submit` sends production builds here.
2. **Closed testing**: email lists or a Google Group, with an opt-in link once the app status is
   "Published". Promote a build from internal testing in Play Console.
3. **Open testing** and **Production**: only from 1.0.0.

The owner's account is an organization account. Google documents the 12-tester / 14-day
closed-test requirement for **personal** accounts created after 13 November 2023
([Google: app testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)).

## Release checklist

- [ ] `npm run check` is green on `main`.
- [ ] Release PR reviewed and merged; tag and GitHub Release exist.
- [ ] EAS build workflow run for `production` on both platforms; builds appear in TestFlight and
      the Play internal track.
- [ ] Smoke test on the owner's iPhone Duo (folded, unfolded, half-folded) and an Android
      emulator: onboarding, map and cameras, alerts in Drive mode, a Privacy route, navigation in
      the background.
- [ ] Store listing claims still match the build (`store/`).
- [ ] Privacy answers still true (`store/privacy-labels.md`, `store/data-safety.md`).
- [ ] Promote to external TestFlight / closed testing when ready.

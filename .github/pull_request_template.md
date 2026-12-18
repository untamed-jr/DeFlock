## What this changes

<!-- One or two sentences. Link the issue: "Closes #123". -->

## Why

## How I tested it

<!-- Commands you ran, devices or simulators you used (include foldables if the UI changed). -->

## Checklist

- [ ] The PR title follows [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`feat: …`, `fix(core): …`).
- [ ] `npm run check` passes locally (format, lint, typecheck, tests).
- [ ] New logic has tests (Vitest for packages, workers and tools; jest-expo for the app).
- [ ] No analytics, tracking, crash SDKs or new network destinations. If this sends anything new off the phone, I explained why above and updated `docs/privacy-data-flows.md`.
- [ ] UI strings live in `apps/mobile/src/i18n/en.ts` and use privacy-and-awareness wording.
- [ ] UI changes work with large text, VoiceOver/TalkBack, dark mode, and on a foldable (or a resizable emulator).
- [ ] Docs updated where behaviour changed.

<!-- By contributing you agree to follow the Code of Conduct (CODE_OF_CONDUCT.md). -->

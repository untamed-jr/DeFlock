# Security policy

Sightroute's promise is that your trips stay on your phone. A bug that breaks that promise is a
security bug, and we treat it as one.

## Reporting a vulnerability

**Please report privately. Do not open a public issue, discussion or pull request.**

1. Go to the repository's [**Security** tab → **Advisories**](https://github.com/untamed-jr/sightroute/security/advisories)
   and click **Report a vulnerability**
   ([direct link](https://github.com/untamed-jr/sightroute/security/advisories/new)).
2. Describe the problem, the affected part (app, relay, data tool, website, workflows), how to
   reproduce it, and the impact you expect.
3. Submit. Only you and the maintainers can see the report. GitHub explains the process in
   [Privately reporting a security vulnerability](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability).

If the button is missing, private reporting may not be switched on yet. In that case, open a
public issue that says only "Please enable private vulnerability reporting, I have a security
report", with **no details**, and we'll reply with a private channel.

## What to expect

Sightroute is maintained by a small team, so these are targets rather than guarantees:

- Acknowledge a report within **3 business days**.
- Confirm or rule out the issue within **10 business days**, and ship a fix for confirmed
  high-severity issues within **30 days**.
- We credit reporters in the advisory and release notes, unless you prefer not to be named.
- Sightroute is a volunteer, donation-supported project, so there is no paid bug bounty.

## Scope

In scope, with examples of what we most want to hear about:

- **Data leaving the device that shouldn't**: the app sending location, searches or identifiers
  anywhere beyond what `docs/privacy-data-flows.md` describes.
- **The relay** (`workers/relay`): logging or storing requests, forwarding client IP addresses or
  headers upstream, leaking the upstream API key, bypassing the rate limit or app token in ways
  that run up cost, or reaching hosts other than the configured upstream.
- **The app** (`apps/mobile`): exposed local data, unsafe deep links, permission misuse.
- **The data pipeline and website** (`tools/camera-data`, `site/`, GitHub Actions): tampering with
  the published camera dataset, script injection in workflows, leaked secrets.

Out of scope:

- Wrong, missing or outdated camera locations. These are data quality issues; fix them on
  OpenStreetMap or use the "Missing or incorrect camera" issue form.
- Reports that only show the relay's app token can be read from the app binary. It is shipped in
  the app by design and only gates casual abuse; rate limits do the real work.
- Denial of service through traffic volume, social engineering, and physical attacks.
- Vulnerabilities in third-party services (Stadia Maps, OpenFreeMap, GitHub, Cloudflare, Expo).
  Report those to the vendor; tell us if Sightroute needs to react.

## Supported versions

Only the latest release on each store and the `main` branch receive security fixes.

# Changelog

## [0.2.1](https://github.com/untamed-jr/sightroute/compare/v0.2.0...v0.2.1) (2026-12-19)


### Bug Fixes

* **core:** retry a failed Privacy route round once ([2fea0a4](https://github.com/untamed-jr/sightroute/commit/2fea0a48944e5088949ee35b65021a692b5c66f9))
* **mobile:** say why a Privacy route search stopped ([2933bef](https://github.com/untamed-jr/sightroute/commit/2933befa1119d6019453963ab5d504656f4f15bd))
* **relay:** allow 180 requests a minute per client ([30c3dcd](https://github.com/untamed-jr/sightroute/commit/30c3dcdd59b17b0aceb1f166575113f8b84ffdb7))

## [0.2.0](https://github.com/untamed-jr/sightroute/compare/v0.1.0...v0.2.0) (2026-12-18)


### Features

* **brand:** replace the eye mark with the shield-and-eye logo ([3c5ee91](https://github.com/untamed-jr/sightroute/commit/3c5ee91e9dc80a0002bfb29dfa570c2449037a8d))
* **mobile:** credit Geoapify next to routes and search results ([e746a57](https://github.com/untamed-jr/sightroute/commit/e746a57848b215774bc53d3e4cdcd92b58bdd675))
* **relay:** switch the upstream to Geoapify ([403110b](https://github.com/untamed-jr/sightroute/commit/403110b930cca46e0f7e51840521e7a88813ec7e))


### Bug Fixes

* **core:** avoid cameras at their point on the route, not their mapped spot ([c3fdc13](https://github.com/untamed-jr/sightroute/commit/c3fdc135ed5276401b295d722e10410c3dd90934))
* **core:** search up to six avoidance rounds for a Privacy route ([36499ac](https://github.com/untamed-jr/sightroute/commit/36499acd5796c28f5c98cc1f198ce4677ed17e3f))
* **mobile:** stop saying searches are never stored ([45d251c](https://github.com/untamed-jr/sightroute/commit/45d251cd8a094ef7fdc74e8d9abbea42bf1ca07b))
* **relay:** read Geoapify distance units regardless of case ([802153a](https://github.com/untamed-jr/sightroute/commit/802153a62ad5a4ad46e3180d79ec19c8545c1b1f))

## 0.1.0 (2026-12-18)


### Features

* **brand:** add Sightroute mark, wordmark, lockups and rendered app icons ([b5d157f](https://github.com/untamed-jr/DeFlock/commit/b5d157f2149ccdf51d6f30f55ca880aeec430e6e))
* **core:** add geo, matching, routing adapters, planner, progress and alerts ([8b6aee9](https://github.com/untamed-jr/DeFlock/commit/8b6aee95ce8b5cd945548452cf8e03ee7dd9df36))
* **core:** add shared types and camera dataset codec ([79212ae](https://github.com/untamed-jr/DeFlock/commit/79212aee08c4111e263712e0e5652571f3e0ece5))
* **core:** carry camera operator in the compact dataset via a lookup table ([932f41d](https://github.com/untamed-jr/DeFlock/commit/932f41d9790476222b9594555260563f5eb46b75))
* **data:** add camera dataset tool and nightly Pages publish ([3549060](https://github.com/untamed-jr/DeFlock/commit/3549060e6b1cfd5f4e449036dc1487b85d8a6b3c))
* **mobile:** add app shell with theme, settings, onboarding and about ([1daf2ae](https://github.com/untamed-jr/DeFlock/commit/1daf2ae8c9f8f9976274352fee6198186a45726a))
* **mobile:** add fold-posture module and adaptive foldable layout ([fded814](https://github.com/untamed-jr/DeFlock/commit/fded814fd09288fb3fa2948d57132caafed6c60a))
* **mobile:** add map home, camera layer and camera data loading ([dc1d12b](https://github.com/untamed-jr/DeFlock/commit/dc1d12bd5c3771258116dea168abd7fccc6f1020))
* **mobile:** add relay client, search, route preview and Privacy route ([b2a6cb7](https://github.com/untamed-jr/DeFlock/commit/b2a6cb7fd9335b4008d31b6b031743380859a715))
* **mobile:** add trip store and contracts for camera index and relay client ([f9f0e5f](https://github.com/untamed-jr/DeFlock/commit/f9f0e5f86b15d55e96c79018f8e1788547373bc3))
* **mobile:** add turn-by-turn navigation, Drive mode and camera alerts ([cef67ab](https://github.com/untamed-jr/DeFlock/commit/cef67abf60c88ffcf82ea4023b20d5e12e2126ed))
* **mobile:** ask for notification permission when a trip starts on Android 13+ ([b5cda2a](https://github.com/untamed-jr/DeFlock/commit/b5cda2a02561a40b349ba404cf749f12fa47f99f))
* **mobile:** put search in the adaptive shell ([bbf8724](https://github.com/untamed-jr/DeFlock/commit/bbf8724a7ae90d8b33978aa59297810f701f939c))
* **mobile:** remember the last Privacy route choice ([92c321b](https://github.com/untamed-jr/DeFlock/commit/92c321b61ab82f84248c93d3d988ab794b23395d))
* **mobile:** say on the route card when a Privacy route search couldn't finish ([4ebeaef](https://github.com/untamed-jr/DeFlock/commit/4ebeaef9e663e97960abf552448236a9c1bec923))
* **mobile:** separate what the map shows from what alerts ([428a4eb](https://github.com/untamed-jr/DeFlock/commit/428a4eb43cc0b7509e65632979818d22b9c2d707))
* **relay:** add no-logging privacy relay Worker ([82c98fc](https://github.com/untamed-jr/DeFlock/commit/82c98fcc9143de42e05d3f21fc5658b4b434169e))
* **site:** add landing, privacy policy, terms, support and 404 pages ([e303391](https://github.com/untamed-jr/DeFlock/commit/e303391476a26eb20b5e043e4d259b7359269cde))


### Bug Fixes

* **alerts:** filter route cameras inside the alert engine so none are missed ([416e188](https://github.com/untamed-jr/DeFlock/commit/416e1887d1597a11d6bf771b749f7f8bd60f7786))
* **alerts:** keep alert state when camera data refreshes mid-trip ([472ee4a](https://github.com/untamed-jr/DeFlock/commit/472ee4aa19d224b5ba10f86a0ed6986d96873a19))
* **camera-data:** try Overpass mirrors and never leave the site without data ([5deab71](https://github.com/untamed-jr/DeFlock/commit/5deab71a1565318593c46d9dbcaf82ed62ea00ac))
* **core:** hold heading while stopped and require 2 behind fixes to pass ([4b96f36](https://github.com/untamed-jr/DeFlock/commit/4b96f3650c599bab08a81d516f36ceb7988c195f))
* **core:** hold the snap through a U-turn approach and flag unfinished privacy plans ([28d1edb](https://github.com/untamed-jr/DeFlock/commit/28d1edb3a5a809be769c507d0c62836234657c2f))
* **core:** keep route snapping on the right pass and re-alert on a second approach ([15b3743](https://github.com/untamed-jr/DeFlock/commit/15b3743cc387b2135ec29c97b48c4e7f9aafe9fc))
* **core:** parse routes with very long shapes ([b56eaa5](https://github.com/untamed-jr/DeFlock/commit/b56eaa5f6b38977296df274200044fff5e0fe0db))
* **core:** read alert types and distance per fix, export shared alert constants ([46e450b](https://github.com/untamed-jr/DeFlock/commit/46e450bd967f7ba3f3e228a2f9f97e2147ac2b92))
* **core:** reject camera datasets whose build time is not a string ([551c3b7](https://github.com/untamed-jr/DeFlock/commit/551c3b702f530c5288014c4380dff5e1a6d07041))
* **fold-posture:** make the podspec's SDK check callable under CocoaPods ([0c5f6dc](https://github.com/untamed-jr/DeFlock/commit/0c5f6dc96ecd449c76d56b104fd9f0acdaffc74b))
* **fold:** make fold posture tracking start and stop thread-safe ([20caf8f](https://github.com/untamed-jr/DeFlock/commit/20caf8f9dbb97932420d8a5f0abd53dd57ed3381))
* **mobile:** anchor phone search to the top of the window ([573faa6](https://github.com/untamed-jr/DeFlock/commit/573faa6efd0e5f2a30ada9c3bc45416de2fad0eb))
* **mobile:** declare only the permissions and background modes the app uses ([31b183a](https://github.com/untamed-jr/DeFlock/commit/31b183afb5d9731d24a95046afbf5d0523fa4905))
* **mobile:** dedupe React and add Jest types to app typecheck ([45a4930](https://github.com/untamed-jr/DeFlock/commit/45a4930da2cf6a9512e608525ee38841f442bbe2))
* **mobile:** drop a reroute that finishes after arrival ([92236e2](https://github.com/untamed-jr/DeFlock/commit/92236e205f62b9d68c5c1142623574afa888f478))
* **mobile:** filter route alerts by the state of the same fix, keep alerts across settings changes ([037f96b](https://github.com/untamed-jr/DeFlock/commit/037f96b37e39142fdb0f70cb8fb45a4aff3bd40b))
* **mobile:** filter route-mode alerts to the route and harden trip tracking ([cd0de3b](https://github.com/untamed-jr/DeFlock/commit/cd0de3b107cc412c1785906a9051bf17dcceb74c))
* **mobile:** guard future routes, AA alert text, one-write reset, dedupe React ([8516b94](https://github.com/untamed-jr/DeFlock/commit/8516b94a5fc9230f44bcb7d73b8bac69e2aecaa7))
* **mobile:** harden camera clustering, refresh and first follow ([cf9aa16](https://github.com/untamed-jr/DeFlock/commit/cf9aa167ae049dc3b192b9b64b3220f18ec59f85))
* **mobile:** keep the map credit clear of buttons and the alert ring under markers ([95f83dd](https://github.com/untamed-jr/DeFlock/commit/95f83dd0c58738626b4ea6d6933511b5d0ec5988))
* **mobile:** make no camera claims without camera data; go back without a destination ([41fdd49](https://github.com/untamed-jr/DeFlock/commit/41fdd4921eb7961fbdfbd91f5b6ba1f384d78236))
* **mobile:** no placeholder relay URL in builds ([0b2f8cf](https://github.com/untamed-jr/DeFlock/commit/0b2f8cf46349094ad44a932e46047f6f179febcc))
* **mobile:** reroute with the camera types the trip was planned with ([745b382](https://github.com/untamed-jr/DeFlock/commit/745b3826f04e4b597c4310da01d06d7cd2277270))
* **mobile:** stop trip state leaking from one trip into the next ([d5490dd](https://github.com/untamed-jr/DeFlock/commit/d5490ddbb1338bf6e66fbe10f372164594875dae))
* **mobile:** strip pre-release tag from store version and prep EAS submit config ([d0f3a19](https://github.com/untamed-jr/DeFlock/commit/d0f3a19cf6961322bb25eb63bf72f03cf747dd38))
* **nav:** retry a reroute without the heading when none starts that way ([d2b7b10](https://github.com/untamed-jr/DeFlock/commit/d2b7b10f09c95ab1c882c6112aed6e119f126b60))
* **nav:** send the direction of travel with reroutes ([96b4a22](https://github.com/untamed-jr/DeFlock/commit/96b4a228d85af03bc22d6d0021643734ec13886c))
* **relay:** validate route id and directions_options, drop unused options ([f6850b9](https://github.com/untamed-jr/DeFlock/commit/f6850b989c44e3dd65323c16363687c66b9cc74d))
* reroute without camera data, guard release builds, note relay IP check ([94c0b40](https://github.com/untamed-jr/DeFlock/commit/94c0b403eca8acd12947ef4157e1b82405ea1885))
* **site:** align privacy claims with relay code; soften route wording ([e68a765](https://github.com/untamed-jr/DeFlock/commit/e68a7650d0ffdadad5db1148eb6d231fd4bdbe67))
* **site:** state tile and location flows precisely; fix 404 skip link ([929e016](https://github.com/untamed-jr/DeFlock/commit/929e016e3199709156689678c2c9d0dff961571d))

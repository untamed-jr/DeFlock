# Sightroute brand

The mark is a lens: an eye whose lower lid is a road. The road rises from below, narrows with distance and runs into the far corner of the eye, and the pupil sits above it. It says "see what's on your route" in one shape. It is built only from circle arcs and cubic curves, with no hairlines, so it holds up from a 16 px favicon to a 1024 px store icon.

## Files

| File                           | Use                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| `logo-mark.svg`                | The mark on dark backgrounds (teal lens, light pupil). Primary.                          |
| `logo-mark-on-light.svg`       | The mark on light backgrounds (teal lens, dark pupil).                                   |
| `logo-mark-mono.svg`           | One colour, `currentColor`. For single-ink printing, watermarks and inline SVG.          |
| `logo-mark-small.svg`          | No lane dashes. Use at 48 px and below.                                                  |
| `wordmark.svg`                 | "Sightroute" in light text for dark backgrounds. The dot of the i is teal.               |
| `wordmark-on-light.svg`        | Dark text for light backgrounds.                                                         |
| `logo-horizontal.svg`          | Mark and wordmark side by side, for dark backgrounds. Primary lockup.                    |
| `logo-horizontal-on-light.svg` | The lockup for light backgrounds.                                                        |
| `logo.svg`                     | The lockup in teal only. Works on light and dark, so it suits the README and GitHub.     |
| `icon/*.svg`                   | Sources for the app icons, splash, favicon and social card. Rendered to PNG by a script. |
| `source/`                      | The generator. Every SVG above is written by it; do not hand-edit the outputs.           |

## Colours

| Name  | Hex       | Use                                                         |
| ----- | --------- | ----------------------------------------------------------- |
| Teal  | `#1F8A70` | The one accent. The lens, the i-dot, large fills and icons. |
| Ink   | `#0B0F14` | Dark background, the dark theme, dark text.                 |
| Paper | `#F4F7F9` | Light pupil and text on Ink.                                |
| White | `#FFFFFF` | Light background.                                           |

Teal is a brand colour, not a text colour. It has 4.5:1 contrast on Ink and 4.3:1 on White, which is too low for body text or links on light backgrounds. For text use these tints (WCAG AA verified):

| Name        | Hex       | Contrast       | Use                                              |
| ----------- | --------- | -------------- | ------------------------------------------------ |
| Teal text   | `#17705B` | 6.0:1 on White | Links, buttons and accents on light backgrounds. |
| Teal bright | `#3CC79E` | 9.0:1 on Ink   | Links, buttons and accents on dark backgrounds.  |

The app's alert colours (ALPR `#7C5CFF`, speed `#F5A524`, red-light `#E5484D`) belong to the map and alerts, not the brand. Keep them out of logos.

## Clear space and size

- **Clear space:** keep empty space around the mark and the lockups equal to half the lens height on every side. No text, edges or other logos inside it.
- **Minimum size:** the mark 24 px wide (use `logo-mark-small.svg` below 48 px; the favicon already does); the horizontal lockup 120 px wide.
- **App icon:** the mark sits on Ink, centred. iOS rounds the corners itself, so the source is a full square. Android's adaptive foreground keeps the mark inside the 66/108 safe circle, so no launcher mask crops it.

## Do

- Use the files as they are, at their proportions.
- Put the mark on Ink, White or a flat photo area dark or light enough to keep the pupil distinct.
- Use `logo.svg` where you can't know the background colour.

## Don't

- Recolour the lens, add gradients, outlines, shadows or glows, or rotate or stretch the mark.
- Rebuild it as a map pin, put it inside a pin or add a ghost, bird or badge shape.
- Retype the wordmark in another font or change its letter spacing.
- Use "Flock", "DeFlock" or any other company's mark in or next to the logo. Sightroute is independent and works with public OpenStreetMap data.
- Pair the logo with copy about evading police or enforcement. The brand is about privacy and awareness.

## Typography

- The wordmark is Inter Display SemiBold, converted to outlines, so no font is needed to display it. Inter is by Rasmus Andersson, under the SIL Open Font License 1.1.
- The website uses the system font stack (no web fonts are loaded).

## Regenerating

```sh
node brand/source/build-svgs.mjs   # writes every SVG in brand/ and brand/icon/
node scripts/render-icons.mjs      # renders apps/mobile/assets/*.png and site/assets/*.png
```

`render-icons.mjs` checks its own output: exact pixel sizes, an opaque RGB iOS icon with no alpha channel, a solid Android background, and the Android foreground, monochrome and splash marks inside the safe circle. It exits non-zero if a check fails.

- The mark's geometry lives in `source/mark-geometry.mjs` (lens, pupil, road edges, lane dashes), in a 1024 px design space.
- The wordmark and social-card tagline outlines are stored in `source/*-glyphs.json`. To change the text, rerun `source/outline-wordmark.py` (needs Python with `fonttools` and `uharfbuzz`, which shape the text with kerning):

```sh
python3 brand/source/outline-wordmark.py /path/to/InterDisplay-SemiBold.otf Sightroute brand/source/wordmark-glyphs.json -10
```

The last argument is the tracking in font units.

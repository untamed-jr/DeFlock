// Writes every SVG in brand/ from the mark geometry and the outlined wordmark.
// Run from the repo root, after `npm ci` (the geometry needs polygon-clipping):
//   node brand/source/build-svgs.mjs
// Then render the PNGs: node scripts/render-icons.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { markParts } from './mark-geometry.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const brand = join(here, '..');

export const COLORS = {
  teal: '#1F8A70',
  ink: '#0B0F14',
  paper: '#F4F7F9',
  white: '#FFFFFF',
};

const parts = markParts();
const glyphs = JSON.parse(readFileSync(join(here, 'wordmark-glyphs.json'), 'utf8'));

// Shield bounds in the 1024 design space.
const [bx0, by0, bx1, by1] = parts.box;
const BOX = { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 };

const r2 = (n) => Math.round(n * 100) / 100;
const r6 = (n) => Number(n.toFixed(6));

const fill = (colour, d) => `<path fill="${colour}" fill-rule="evenodd" d="${d}"/>`;

// The mark's colourings.
// dark: the eye is a cut-out showing the background, and the road runs off the shield's
//   point.
// light: the eye is filled with Ink, and a teal border keeps the point.
// solid: one path in one colour (mono, logo.svg, the Android themed icon).
const MARK = {
  dark: () => fill(COLORS.teal, parts.shieldOpen) + fill(COLORS.white, parts.white),
  light: () =>
    fill(COLORS.teal, parts.shield) +
    fill(COLORS.ink, parts.eye) +
    fill(COLORS.white, parts.whiteKept),
  solid: (colour) => fill(colour, parts.mono),
};

// Wordmark glyphs, with the dot of the "i" split out so it can take the accent.
function wordmarkGroup({ text, dot }) {
  const body = [];
  const dots = [];
  for (const g of glyphs.glyphs) {
    if (g.name === 'i') {
      const sorted = [...g.contours].sort((a, b) => b.minY - a.minY);
      dots.push(sorted[0].d);
      body.push(...sorted.slice(1).map((c) => c.d));
    } else {
      body.push(...g.contours.map((c) => c.d));
    }
  }
  return `<path fill="${text}" d="${body.join('')}"/><path fill="${dot}" d="${dots.join('')}"/>`;
}

// Wordmark metrics in font units (y is flipped: baseline at 0, caps at -capHeight).
const WM = {
  capHeight: glyphs.capHeight,
  // Ink bounds measured from the outlines (ascender of "h" and "t" sits above caps).
  left: 73,
  top: -1514,
  bottom: 432, // descender of "g"
  right: 9617,
};

const svg = (viewBox, body, title, attrs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg"${attrs} viewBox="${viewBox}" role="img" aria-labelledby="t"><title id="t">${title}</title>${body}</svg>\n`;

function write(name, content) {
  const file = join(brand, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

// --- Mark -------------------------------------------------------------------
const pad = 24;
const markBox = [BOX.x - pad, BOX.y - pad, BOX.w + pad * 2, BOX.h + pad * 2].map(r2).join(' ');
write('logo-mark.svg', svg(markBox, MARK.dark(), 'Sightroute'));
write('logo-mark-on-light.svg', svg(markBox, MARK.light(), 'Sightroute'));
write(
  'logo-mark-mono.svg',
  svg(markBox, MARK.solid('currentColor'), 'Sightroute', ' fill="currentColor"'),
);
// For 48 px and below. The mark has no fine details (it was checked at 16, 29, 32 and 48 px),
// so this is the dark-background mark unchanged; keep the file so small uses have their own
// source if a simplified shape is ever needed.
write('logo-mark-small.svg', svg(markBox, MARK.dark(), 'Sightroute'));

// --- Wordmark -----------------------------------------------------------------
const wmBox = `${WM.left - 40} ${WM.top - 40} ${WM.right - WM.left + 80} ${WM.bottom - WM.top + 80}`;
write(
  'wordmark.svg',
  svg(wmBox, wordmarkGroup({ text: COLORS.paper, dot: COLORS.teal }), 'Sightroute'),
);
write(
  'wordmark-on-light.svg',
  svg(wmBox, wordmarkGroup({ text: COLORS.ink, dot: COLORS.teal }), 'Sightroute'),
);

// --- Horizontal lockup --------------------------------------------------------
// The shield is drawn 1.8x the cap height and centred on the caps; the gap
// between mark and word is 0.45x the cap height.
function lockup({ mark, text, dot }) {
  const capPx = 100;
  const fontScale = capPx / WM.capHeight;
  const markScale = (capPx * 1.8) / BOX.h;
  const markW = BOX.w * markScale;
  const markH = BOX.h * markScale;
  const gap = capPx * 0.45;
  const textX = markW + gap;
  const height = 200;
  const baseline = height / 2 + capPx / 2;
  const markY = baseline - capPx / 2 - markH / 2;
  const width = textX + (WM.right - WM.left) * fontScale;
  const body =
    `<g transform="translate(${r2(-BOX.x * markScale)} ${r2(markY - BOX.y * markScale)}) scale(${r6(markScale)})">${mark}</g>` +
    `<g transform="translate(${r2(textX - WM.left * fontScale)} ${r2(baseline)}) scale(${r6(fontScale)})">${wordmarkGroup({ text, dot })}</g>`;
  return svg(`-16 0 ${r2(width + 32)} ${height}`, body, 'Sightroute');
}
const onDark = { mark: MARK.dark(), text: COLORS.paper, dot: COLORS.teal };
const onLight = { mark: MARK.light(), text: COLORS.ink, dot: COLORS.teal };
write('logo-horizontal.svg', lockup(onDark));
write('logo-horizontal-on-light.svg', lockup(onLight));
// Works on any background: everything in the accent colour, the mark's white parts cut out.
write('logo.svg', lockup({ mark: MARK.solid(COLORS.teal), text: COLORS.teal, dot: COLORS.teal }));

// --- App icon sources (rendered to PNG by scripts/render-icons.mjs) ------------
const tile = (body, bg = COLORS.ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${body}</svg>\n`;

// Scale the shield so its longer side is `size`, centred on its bounding box.
const fit = (size, body) => {
  const s = size / Math.max(BOX.w, BOX.h);
  const tx = 512 - (BOX.x + BOX.w / 2) * s;
  const ty = 512 - (BOX.y + BOX.h / 2) * s;
  return `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(4)})">${body}</g>`;
};

// Scale and place the shield so every point of it lies within `radius` of the canvas
// centre: the centre of its smallest enclosing circle (on the axis of symmetry, found by
// ternary search) goes to (512, 512).
const fitCircle = (radius, body) => {
  const cx = BOX.x + BOX.w / 2;
  const reach = (cy) => Math.max(...parts.hull.map(([x, y]) => Math.hypot(x - cx, y - cy)));
  let lo = BOX.y;
  let hi = BOX.y + BOX.h;
  for (let i = 0; i < 100; i++) {
    const a = lo + (hi - lo) / 3;
    const b = hi - (hi - lo) / 3;
    if (reach(a) < reach(b)) hi = b;
    else lo = a;
  }
  const cy = (lo + hi) / 2;
  const s = radius / reach(cy);
  return `<g transform="translate(${r2(512 - cx * s)} ${r2(512 - cy * s)}) scale(${r6(s)})">${body}</g>`;
};

// Android's 66/108 safe circle is r = 313 px of 1024; keep a few px clear for antialiasing.
const SAFE_RADIUS = 304;

// iOS: full-bleed square, opaque; iOS applies the corner mask. The shield's longer side
// is 700 px, about 68 % of the tile.
write('icon/ios.svg', tile(fit(700, MARK.dark())));
// Android adaptive foreground: transparent, the shield inside the safe circle.
write('icon/android-foreground.svg', tile(fitCircle(SAFE_RADIUS, MARK.dark()), null));
write('icon/android-background.svg', tile('', COLORS.ink));
// Android themed icon: the launcher uses only the alpha channel, so the one-colour mark.
write('icon/android-monochrome.svg', tile(fitCircle(SAFE_RADIUS, MARK.solid(COLORS.white)), null));
// Splash: transparent over Ink; Android 12+ masks it to a circle, so it shares the
// foreground's placement.
write('icon/splash.svg', tile(fitCircle(SAFE_RADIUS, MARK.dark()), null));
// Favicon: the small mark, large on a rounded Ink tile.
write(
  'icon/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="224" fill="${COLORS.ink}"/>${fit(860, MARK.dark())}</svg>\n`,
);
process.stdout.write('brand SVGs written\n');

// --- Social card (1200 x 630, for link previews) --------------------------------
{
  const tag = JSON.parse(readFileSync(join(here, 'tagline-glyphs.json'), 'utf8'));
  const tagPaths = tag.glyphs.flatMap((g) => g.contours.map((c) => c.d)).join('');
  const W = 1200;
  const H = 630;
  // Lockup at 760 px wide, centred, with the tagline under it.
  const lock = lockup(onDark);
  const [, , lw, lh] = lock
    .match(/viewBox="([^"]+)"/)[1]
    .split(' ')
    .map(Number);
  const inner = lock
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>\n$/, '')
    .replace(/<title[^>]*>[^<]*<\/title>/, '');
  const s = 760 / lw;
  const lockTop = 200;
  const tagCap = 30;
  const tagScale = tagCap / tag.capHeight;
  const tagWidth = tag.advance * tagScale;
  const body =
    `<rect width="${W}" height="${H}" fill="${COLORS.ink}"/>` +
    `<g transform="translate(${r2((W - 760) / 2 + 16 * s)} ${lockTop}) scale(${r6(s)})">${inner}</g>` +
    `<g transform="translate(${r2((W - tagWidth) / 2)} ${r2(lockTop + lh * s + 70)}) scale(${r6(tagScale)})"><path fill="#AEB8C2" d="${tagPaths}"/></g>`;
  write(
    'icon/social-card.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${body}</svg>\n`,
  );
}

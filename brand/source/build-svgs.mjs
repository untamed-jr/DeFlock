// Writes every SVG in brand/ from the mark geometry and the outlined wordmark.
// Run from the repo root: node brand/source/build-svgs.mjs
// Then render the PNGs: node scripts/render-icons.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { markParts, LENS } from './mark-geometry.mjs';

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

// Lens bounds in the 1024 design space.
const LENS_BOX = {
  x: LENS.cx - LENS.halfWidth,
  y: LENS.cy - LENS.halfHeight,
  w: LENS.halfWidth * 2,
  h: LENS.halfHeight * 2,
};

const r2 = (n) => Math.round(n * 100) / 100;

function markGroup({ lens, pupil, dashes = true }) {
  return (
    `<path fill="${lens}" d="${parts.lid}${parts.crescent}"/>` +
    `<path fill="${pupil}" d="${parts.pupil}"/>` +
    (dashes ? `<path fill="${lens}" d="${parts.dashes}"/>` : '')
  );
}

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

const svg = (viewBox, body, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-labelledby="t"><title id="t">${title}</title>${body}</svg>\n`;

function write(name, content) {
  const file = join(brand, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

// --- Mark -------------------------------------------------------------------
const pad = 24;
const markBox = `${LENS_BOX.x - pad} ${LENS_BOX.y - pad} ${LENS_BOX.w + pad * 2} ${LENS_BOX.h + pad * 2}`;
write(
  'logo-mark.svg',
  svg(markBox, markGroup({ lens: COLORS.teal, pupil: COLORS.paper }), 'Sightroute'),
);
write(
  'logo-mark-on-light.svg',
  svg(markBox, markGroup({ lens: COLORS.teal, pupil: COLORS.ink }), 'Sightroute'),
);
write(
  'logo-mark-mono.svg',
  svg(markBox, markGroup({ lens: 'currentColor', pupil: 'currentColor' }), 'Sightroute'),
);
write(
  'logo-mark-small.svg',
  svg(markBox, markGroup({ lens: COLORS.teal, pupil: COLORS.paper, dashes: false }), 'Sightroute'),
);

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
// The lens is drawn 1.5x the cap height and centred on the caps; the
// gap between mark and word is 0.3x the lens height.
function lockup({ lens, pupil, text, dot }) {
  const capPx = 100;
  const fontScale = capPx / WM.capHeight;
  const markScale = (capPx * 1.5) / LENS_BOX.h;
  const lensW = LENS_BOX.w * markScale;
  const lensH = LENS_BOX.h * markScale;
  const gap = lensH * 0.3;
  const textX = lensW + gap;
  const height = 200;
  const baseline = height / 2 + capPx / 2;
  const markY = baseline - capPx / 2 - lensH / 2;
  const width = textX + (WM.right - WM.left) * fontScale;
  const body =
    `<g transform="translate(${r2(-LENS_BOX.x * markScale)} ${r2(markY - LENS_BOX.y * markScale)}) scale(${r2(markScale * 1e4) / 1e4})">${markGroup({ lens, pupil })}</g>` +
    `<g transform="translate(${r2(textX - WM.left * fontScale)} ${r2(baseline)}) scale(${r2(fontScale * 1e5) / 1e5})">${wordmarkGroup({ text, dot })}</g>`;
  return svg(`-16 0 ${r2(width + 32)} ${height}`, body, 'Sightroute');
}
const onDark = { lens: COLORS.teal, pupil: COLORS.paper, text: COLORS.paper, dot: COLORS.teal };
const onLight = { lens: COLORS.teal, pupil: COLORS.ink, text: COLORS.ink, dot: COLORS.teal };
write('logo-horizontal.svg', lockup(onDark));
write('logo-horizontal-on-light.svg', lockup(onLight));
// Works on any background: everything in the accent colour.
write(
  'logo.svg',
  lockup({ lens: COLORS.teal, pupil: COLORS.teal, text: COLORS.teal, dot: COLORS.teal }),
);

// --- App icon sources (rendered to PNG by scripts/render-icons.mjs) ------------
const tile = (body, bg = COLORS.ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${body}</svg>\n`;
const scaled = (s, body) =>
  `<g transform="translate(${r2(512 - 512 * s)} ${r2(512 - 512 * s)}) scale(${s})">${body}</g>`;

// Scale that keeps the lens tips inside Android's 66/108 safe circle (r = 313 px).
const SAFE = 0.89;

// iOS: full-bleed square, opaque; iOS applies the corner mask.
write('icon/ios.svg', tile(scaled(1.12, markGroup({ lens: COLORS.teal, pupil: COLORS.paper }))));
// Android adaptive foreground: transparent, mark inside the 66/108 safe circle (r = 313 px).
write(
  'icon/android-foreground.svg',
  tile(scaled(SAFE, markGroup({ lens: COLORS.teal, pupil: COLORS.paper })), null),
);
write('icon/android-background.svg', tile('', COLORS.ink));
// Android themed icon: the launcher uses only the alpha channel.
write(
  'icon/android-monochrome.svg',
  tile(scaled(SAFE, markGroup({ lens: COLORS.white, pupil: COLORS.white })), null),
);
// Splash: transparent; Android 12+ masks it to a circle, so it shares the foreground's padding.
write(
  'icon/splash.svg',
  tile(scaled(SAFE, markGroup({ lens: COLORS.teal, pupil: COLORS.paper })), null),
);
// Favicon: no lane dashes (they blur below 64 px), larger mark on a rounded tile.
write(
  'icon/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="224" fill="${COLORS.ink}"/>${scaled(1.3, markGroup({ lens: COLORS.teal, pupil: COLORS.paper, dashes: false }))}</svg>\n`,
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
    `<g transform="translate(${r2((W - 760) / 2 + 16 * s)} ${lockTop}) scale(${r2(s * 1e4) / 1e4})">${inner}</g>` +
    `<g transform="translate(${r2((W - tagWidth) / 2)} ${r2(lockTop + lh * s + 70)}) scale(${r2(tagScale * 1e5) / 1e5})"><path fill="#AEB8C2" d="${tagPaths}"/></g>`;
  write(
    'icon/social-card.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${body}</svg>\n`,
  );
}

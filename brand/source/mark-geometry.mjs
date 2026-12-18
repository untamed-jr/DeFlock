// Geometry for the Sightroute mark: a soft teal shield holding an almond eye. A winding
// white road rises from the shield's point, crosses the eye's lower lid and ends as the
// white navigation-arrow pupil. The curve keeps the road from reading as a necktie.
//
// On dark backgrounds the eye is a cut-out that shows the background, and the road runs
// off the shield's point. On light backgrounds the eye is filled with Ink and a teal
// border keeps the point, so the shield's outline stays whole against white. In one
// colour the road is a channel cut from the eye down, and the arrow stays solid in the eye.
//
// All shapes are polygons in a 1024 x 1024 design space, combined with polygon-clipping
// and written out as even-odd path data.
//
// Usage: import { markParts } from './mark-geometry.mjs';
// `node brand/source/build-svgs.mjs` writes the SVG files in brand/.
import {
  almond,
  bounds,
  cubic,
  diff,
  inter,
  navArrow,
  offsetRing,
  path,
  points,
  taperLine,
  toD,
  union,
} from './geometry.mjs';

// The soft shield: 640 wide, from y 158 to 888.
export const SHIELD = path([
  ['M', 482, 168],
  ['Q', 512, 148, 542, 168],
  ['C', 620, 210, 708, 224, 782, 226],
  ['Q', 832, 228, 832, 278],
  ['L', 832, 500],
  ['C', 832, 700, 700, 815, 528, 884],
  ['Q', 512, 891, 496, 884],
  ['C', 324, 815, 192, 700, 192, 500],
  ['L', 192, 278],
  ['Q', 192, 228, 242, 226],
  ['C', 316, 224, 404, 210, 482, 168],
]);

// The teal border that keeps the shield's point on light backgrounds and in one colour.
export const BORDER = 72;

/**
 * The mark's shapes as path data.
 * @returns {{ shield: string, shieldOpen: string, eye: string, white: string, whiteKept: string, mono: string, box: number[], hull: number[][] }}
 *   shield: the whole teal body. shieldOpen: the body with the eye cut out (on dark).
 *   eye: the eye, filled with Ink on light backgrounds. white: the arrow and the road
 *   running off the point (on dark). whiteKept: the same with a teal border at the point
 *   (on light). mono: one shape for one colour. box: the shield's [minX, minY, maxX, maxY].
 *   hull: the shield's outline points, for fitting.
 */
export function markParts() {
  const eye = almond(512, 418, 232, 262, 574);
  const arrow = navArrow(512, 330, 500, 86, 462, 16);
  // The road's centre line, from inside the eye down past the shield's point; it widens
  // from 66 to 250 units in perspective.
  const centre = [
    [512, 446],
    ...cubic([512, 446], [512, 620], [404, 640], [430, 780], 40),
    ...cubic([430, 780], [444, 850], [500, 880], [540, 960], 20),
  ];
  const band = taperLine(centre, 66, 250);
  const road = inter(band, SHIELD);
  const roadKept = inter(band, offsetRing(SHIELD, -BORDER));
  return {
    shield: toD(SHIELD),
    shieldOpen: toD(diff(SHIELD, eye)),
    eye: toD(inter(eye, SHIELD)),
    white: toD(union(arrow, road)),
    whiteKept: toD(union(arrow, roadKept)),
    mono: toD(union(diff(SHIELD, eye, roadKept), arrow)),
    box: bounds(SHIELD),
    hull: points(SHIELD),
  };
}

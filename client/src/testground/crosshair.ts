// The crosshair at the view's middle and the fitted sight's marks, as No Shores draws its crosshair: the rifle's shape
// while it can shoot what the crosshair is on (out in first person, aimed in third), dimmed and ringed in white as a
// reload fills; else, with the blade drawn, a small dot, the melee reticle, in either view. At the sights in first
// person no crosshair shows: the red dot is drawn on its glass and the optic's reticle in its lens instead. Every
// shape is shaded under a dark edge a pixel deep, so it reads on any ground. Pure: laid as overlay marks in canvas
// pixels.
import type { Sight } from '../platform/testground.ts';

/** The crosshair shown: the rifle's (No Shores' thunderlock circle, the chainbell's own) or the melee dot, and the
 *  reload's share while one fills. */
export interface CrosshairLook {
  readonly reticle: 'circle' | 'melee';
  readonly reload: number | null;
}

/** The crosshair for the weapon drawn: the rifle's while `sights` (out in first person, aimed in third) and not
 *  `raised` toward the sights at all; none with the rifle out in third person unaimed, or raised; the melee dot with
 *  the blade; none with the hands empty. */
export function crosshairOf(
  weapon: 'none' | 'blade' | 'rifle',
  sights: boolean,
  raised: boolean,
  reload: number | null,
): CrosshairLook | null {
  if (weapon === 'none') return null;
  if (weapon === 'blade') return { reticle: 'melee', reload: null };
  if (!sights || raised) return null;
  return { reticle: 'circle', reload };
}

/** A mark of the overlay: a disc, a ring (its arc from and to, turns clockwise from the top) or a bar, in canvas
 *  pixels, its colour (0 to 1, with its cover), and the ellipse it is clipped to (none: radii 0). */
export type OverlayMark =
  | { readonly kind: 'disc'; readonly at: readonly [number, number]; readonly radius: number }
  | {
      readonly kind: 'ring';
      readonly at: readonly [number, number];
      readonly radius: number;
      readonly width: number;
      readonly arc: readonly [number, number];
    }
  | {
      readonly kind: 'bar';
      readonly from: readonly [number, number];
      readonly to: readonly [number, number];
      readonly width: number;
    };
export type Drawn = OverlayMark & {
  readonly colour: readonly [number, number, number, number];
  readonly soft: number;
  readonly clip: readonly [number, number, number, number];
};

/** The overlay's colours, palette steps: the ink (the palette's nearest to No Shores' #f2f2f2), the dark edge, the
 *  red dot's ember and its ring's, the optic's lines, and the red dot's glass's tint. */
export interface OverlayInks {
  readonly ink: readonly [number, number, number];
  readonly edge: readonly [number, number, number];
  readonly dot: readonly [number, number, number];
  readonly glow: readonly [number, number, number];
  readonly lines: readonly [number, number, number];
  readonly tint: readonly [number, number, number];
}

/** No Shores' crosshair, in CSS pixels: the dot's radius, the circle's radius and line, the reload ring's radius and
 *  line, the ink's cover dimmed under a reload, the ring's empty part's cover, and the dark edge's depth and cover. */
export const CROSSHAIR = {
  dot: 1.5,
  circle: 7,
  line: 2,
  ring: 14,
  ringLine: 3,
  dimmed: 0.5,
  empty: 0.22,
  edge: 1,
  edgeCover: 0.6,
} as const;
/** The red dot in design pixels, as the forge cannot draw it (its pixels opaque or empty): the dot this wide, a softer
 *  ring a pixel wide round it at this cover, and the glass's faint tint at this; and the optic's reticle in CSS pixels
 *  (its lines' width and the centre mark's radius). Calls, the dot's size and its tint the lead's. */
export const RED_DOT = { across: 2.5, ring: 1, ringCover: 0.45, tintCover: 0.12 } as const;
export const OPTIC = { line: 1, centre: 1.5 } as const;

const NO_CLIP = [0, 0, 0, 0] as const;

/** `mark` shaded: its dark edge first, `unit` canvas pixels a CSS pixel deep, then itself. */
function shaded(
  mark: OverlayMark,
  colour: readonly [number, number, number],
  cover: number,
  inks: OverlayInks,
  unit: number,
) {
  const deeper = CROSSHAIR.edge * unit;
  const edge =
    mark.kind === 'disc' ? { ...mark, radius: mark.radius + deeper } : { ...mark, width: mark.width + 2 * deeper };
  return [
    { ...edge, colour: [...inks.edge, CROSSHAIR.edgeCover * cover] as const, soft: deeper, clip: NO_CLIP },
    { ...mark, colour: [...colour, cover] as const, soft: 0.5, clip: NO_CLIP },
  ] as Drawn[];
}

/** The crosshair's marks at the canvas's middle `middle`, `unit` canvas pixels a CSS pixel, the rifle's circle bloomed
 *  `bloom` CSS pixels wider by the shots. */
export function crosshairMarks(
  look: CrosshairLook,
  middle: readonly [number, number],
  inks: OverlayInks,
  unit: number,
  bloom = 0,
) {
  const marks: Drawn[] = [];
  const cover = look.reload === null ? 1 : CROSSHAIR.dimmed;
  if (look.reload !== null) {
    const fill = Math.min(1, Math.max(0, look.reload));
    const ring = { kind: 'ring', at: middle, radius: CROSSHAIR.ring * unit, width: CROSSHAIR.ringLine * unit } as const;
    if (fill > 0) marks.push(...shaded({ ...ring, arc: [0, fill] }, inks.ink, 1, inks, unit));
    if (fill < 1) marks.push(...shaded({ ...ring, arc: [fill, 1] }, inks.ink, CROSSHAIR.empty, inks, unit));
  }
  marks.push(...shaded({ kind: 'disc', at: middle, radius: CROSSHAIR.dot * unit }, inks.ink, cover, inks, unit));
  if (look.reticle === 'circle') {
    const radius = (CROSSHAIR.circle + bloom) * unit;
    const circle = { kind: 'ring', at: middle, radius, width: CROSSHAIR.line * unit } as const;
    marks.push(...shaded({ ...circle, arc: [0, 1] }, inks.ink, cover, inks, unit));
  }
  return marks;
}

/** Where a sight's marks stand this frame, in canvas pixels: the point it looks at, and the red dot's glass or the
 *  optic's lens, each an ellipse (its middle, then its half width and half height: the design screen is stretched
 *  over the canvas, so the forge's round lens stands as an ellipse on it). */
export interface SightMarks {
  readonly sight: Sight;
  readonly aim: readonly [number, number];
  readonly window?: readonly [number, number, number, number];
  readonly lens?: readonly [number, number, number, number];
}

/** The red dot on its glass, the glass tinted, or the optic's reticle across its lens (a line each way through the
 *  point it looks at, and a centre mark): none for the iron sights. `unit` canvas pixels a CSS pixel, `pixel` a design
 *  pixel. */
export function sightMarks(marks: SightMarks, inks: OverlayInks, unit: number, pixel = unit): Drawn[] {
  const { aim } = marks;
  if (marks.sight === 'reddot' && marks.window) {
    const clip = marks.window;
    const dot = (RED_DOT.across / 2) * pixel;
    const glass = Math.max(clip[2], clip[3]);
    return [
      {
        kind: 'disc',
        at: [clip[0], clip[1]],
        radius: glass,
        colour: [...inks.tint, RED_DOT.tintCover],
        soft: 0.5,
        clip,
      },
      {
        kind: 'ring',
        at: aim,
        radius: dot + (RED_DOT.ring * pixel) / 2,
        width: RED_DOT.ring * pixel,
        arc: [0, 1],
        colour: [...inks.glow, RED_DOT.ringCover],
        soft: pixel / 2,
        clip,
      },
      { kind: 'disc', at: aim, radius: dot, colour: [...inks.dot, 1], soft: 0.5, clip },
    ];
  }
  if (marks.sight !== 'optic' || !marks.lens) return [];
  const clip = marks.lens;
  const [x, y, wide, tall] = clip;
  const colour = [...inks.lines, 1] as const;
  const out: Drawn[] = [
    {
      kind: 'bar',
      from: [x - wide, aim[1]],
      to: [x + wide, aim[1]],
      width: OPTIC.line * unit,
      colour,
      soft: 0.5,
      clip,
    },
    {
      kind: 'bar',
      from: [aim[0], y - tall],
      to: [aim[0], y + tall],
      width: OPTIC.line * unit,
      colour,
      soft: 0.5,
      clip,
    },
  ];
  out.push({ kind: 'disc', at: aim, radius: OPTIC.centre * unit, colour: [...inks.dot, 1], soft: 0.5, clip });
  return out;
}

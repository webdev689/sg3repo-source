// The Hollow Orbit on a screen of any landscape shape. ChatGPT drew it for one 16∶9 picture, 768×432 logical pixels;
// here the picture takes the screen's own shape and always holds the whole 768×432, so the HUD keeps its size and fits:
// 432 high on a screen wider than 16∶9, 768 wide on one narrower. What the reference drew by an edge or a corner moves
// to the same edge or corner of the screen's safe area, by the offsets `edges` gives; at 16∶9 with no safe area every
// offset is 0, and each frame is the reference's. A screen taller than wide is the page's to bar: it lays the canvas
// out at 16∶9 there.
import type { View } from '../../platform/messages.ts';

/** The reference's picture: what ChatGPT drew for, and what every screen shows at least all of. */
export const REF = { width: 768, height: 432 } as const;

/** A screen as the mission draws on it, in logical pixels: its size, and its safe area's insets (top, right, bottom,
 *  left). */
export interface Screen {
  readonly width: number;
  readonly height: number;
  readonly safe: readonly [number, number, number, number];
}

/** The widest screen: WebGPU's widest texture where a device asks for no more, as the game's does, which the world, its
 *  depth and the Keel are drawn at. A canvas wider than about 19∶1 shows it stretched, where such a screen drew
 *  nothing. */
const WIDEST = 8192;

/** The reference's own screen. */
export const REF_SCREEN: Screen = { ...REF, safe: [0, 0, 0, 0] };

/** The screen a canvas laid out as `view` shows, whole pixels: 432 high and as wide as its shape, or, where its shape
 *  is narrower than 16∶9, 768 wide and as high as its shape; the reference's where the canvas has no size yet or is
 *  taller than wide. */
export function screenOf(view: View): Screen {
  const shape = view.width / view.height;
  if (!(shape >= 1 && Number.isFinite(shape) && view.ratio > 0)) return REF_SCREEN;
  const wider = shape >= REF.width / REF.height;
  const width = wider ? Math.min(Math.round(REF.height * shape), WIDEST) : REF.width;
  const height = wider ? REF.height : Math.round(REF.width / shape);
  // Logical pixels to a CSS pixel, as the canvas spans the screen.
  const scale = (width * view.ratio) / view.width;
  const [top, right, bottom, left] = view.safe ?? [0, 0, 0, 0];
  return { width, height, safe: [top * scale, right * scale, bottom * scale, left * scale] };
}

/** How far what the reference drew moves on a screen, logical pixels: by its left, top, right and bottom edge to the
 *  same edge of the safe area (`l`, `t`, `r`, `b`), and by its middle to the screen's (`x`, `y`); and the screen's
 *  size (`w`, `h`). */
export interface Edges {
  readonly l: number;
  readonly t: number;
  readonly r: number;
  readonly b: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The offsets on `screen`, whole pixels, so the HUD's pixel art stays on the grid. */
export function edges({ width, height, safe: [top, right, bottom, left] }: Screen): Edges {
  const round = Math.round;
  return {
    l: round(left),
    t: round(top),
    r: round(width - REF.width - right),
    b: round(height - REF.height - bottom),
    x: round((width - REF.width) / 2),
    y: round((height - REF.height) / 2),
    w: width,
    h: height,
  };
}

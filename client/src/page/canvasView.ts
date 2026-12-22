// The canvas's size in the device's own pixels, told to the game as it changes. The browser says it exactly where it
// can (`devicePixelContentBoxSize`, which Safari lacks); elsewhere it is the CSS size times the pixel ratio, and a
// change of ratio alone (a window moved to another screen, a zoom) is heard through a media query, since the CSS size
// did not change. The screen's safe area goes with it, for the game to place its HUD inside.
import type { Insets, View } from '../platform/messages.ts';

/** How long a browser may take to move its safe area after it says the screen turned, milliseconds. */
const TURN_MS = 500;

/** A box's size as a ResizeObserver gives it: across (inline) and down (block). */
interface BoxSize {
  readonly inlineSize: number;
  readonly blockSize: number;
}

/** What the canvas's observer says of it. */
export interface Observed {
  readonly contentBoxSize: readonly BoxSize[];
  readonly devicePixelContentBoxSize?: readonly BoxSize[] | undefined;
}

/** The view of a canvas `observed` on a screen of `pixelRatio` device pixels to a CSS pixel; a broken ratio counts
 *  as one. Where the browser gives the device pixels, the ratio is theirs to the CSS size, which the screen's own may
 *  miss by the rounding of the canvas's edges. */
export function viewOf(observed: Observed, pixelRatio: number): View {
  const ratio = Number.isFinite(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1;
  const css = observed.contentBoxSize[0] ?? { inlineSize: 0, blockSize: 0 };
  const exact = observed.devicePixelContentBoxSize?.[0];
  if (!exact) return { width: Math.round(css.inlineSize * ratio), height: Math.round(css.blockSize * ratio), ratio };
  return {
    width: exact.inlineSize,
    height: exact.blockSize,
    ratio: css.inlineSize > 0 ? exact.inlineSize / css.inlineSize : ratio,
  };
}

/** The safe area's insets, which the menus' style gives the canvas as its scroll margins (`menuLook.ts`); none where
 *  they are not lengths. */
function safeArea(canvas: HTMLCanvasElement): Insets {
  const margins = getComputedStyle(canvas);
  const inset = (margin: string) => Number.parseFloat(margin) || 0;
  return [
    inset(margins.scrollMarginTop),
    inset(margins.scrollMarginRight),
    inset(margins.scrollMarginBottom),
    inset(margins.scrollMarginLeft),
  ];
}

/** Tells `said` the canvas's view at once, and again each time it changes, with the safe area as it is then: a phone
 *  turned changes both. What it gives back stops the watch. */
export function watchCanvas(canvas: HTMLCanvasElement, said: (view: View) => void): () => void {
  let last: Observed | null = null;
  const tell = () => {
    if (last) said({ ...viewOf(last, devicePixelRatio), safe: safeArea(canvas) });
  };
  const observer = new ResizeObserver((entries) => {
    last = entries[0] ?? last;
    tell();
  });
  try {
    observer.observe(canvas, { box: 'device-pixel-content-box' });
  } catch {
    // A browser without that box refuses the option: the content box, times the ratio, is the next best.
    observer.observe(canvas);
  }
  const stop = new AbortController();
  const ratioChanges = () =>
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        tell();
        ratioChanges();
      },
      { once: true, signal: stop.signal },
    );
  ratioChanges();
  // Turned end for end, a phone moves its notch to the other side and keeps the canvas's size, which no observer hears.
  const turned = () => {
    tell();
    setTimeout(tell, TURN_MS);
  };
  screen.orientation?.addEventListener('change', turned, { signal: stop.signal });
  return () => {
    last = null;
    observer.disconnect();
    stop.abort();
  };
}

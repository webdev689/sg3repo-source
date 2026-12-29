// A small pixel-art picture in a canvas the menus' style sizes, each of its pixels shown the same size. The style's
// `pixelated` scaling, at a factor seldom whole, made some of its rows and columns a screen pixel wider than others.
// The picture is drawn into the canvas at the whole multiple of its size just above the size it is shown at, its
// pixels repeated, and the page brings that down smoothly (the canvas's style leaves `image-rendering` as it is), as
// `crisp` does for the game's own pictures. A canvas shown at a new size, or first shown, is drawn again.

/** The picture each canvas shows. */
const shown = new WeakMap<HTMLCanvasElement, ImageBitmap | OffscreenCanvas>();
let watch: ResizeObserver | undefined;

/** Share a finished, native-size gun profile across menu rows, including any
 * already on screen. Their own attachment layers stay intact. */
export function showGunProfile(key: string, picture: ImageBitmap) {
  const canvas = document.createElement('canvas');
  canvas.width = picture.width;
  canvas.height = picture.height;
  const brush = canvas.getContext('2d');
  if (!brush) return;
  brush.drawImage(picture, 0, 0);
  document.documentElement.style.setProperty(key, `url(${canvas.toDataURL()})`);
}

/** How many times over a picture `height` pixels tall is drawn, to be shown `shownHeight` device pixels tall. */
export function timesOver(shownHeight: number, height: number): number {
  return Math.max(1, Math.ceil(shownHeight / height));
}

/** Shows `picture` in `canvas`, now and each time the canvas's shown size changes. */
export function showEven(canvas: HTMLCanvasElement, picture: ImageBitmap | OffscreenCanvas): void {
  shown.set(canvas, picture);
  watch ??= new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) draw(target as HTMLCanvasElement, contentRect.height);
  });
  watch.observe(canvas);
  draw(canvas, canvas.getBoundingClientRect().height);
}

function draw(canvas: HTMLCanvasElement, cssHeight: number): void {
  const picture = shown.get(canvas);
  // A menu's picture is released as the menu begins to fade out. It has no size then, and drawing it throws.
  if (!canvas.isConnected || !picture?.width) {
    watch?.unobserve(canvas);
    return;
  }
  const times = timesOver(cssHeight * devicePixelRatio, picture.height);
  canvas.width = picture.width * times;
  canvas.height = picture.height * times;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.imageSmoothingEnabled = false;
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
}

/** Keep both paused bodies through a settings redraw, without crossing the
 * two bitmap streams when a slow upload returns out of order. */
export class PauseFigures {
  private readonly figures = new Map<boolean, ImageBitmap>();

  set(picture: ImageBitmap, soldier = false) {
    this.figures.get(soldier)?.close();
    this.figures.set(soldier, picture);
  }

  /** Shows each body in the canvases `panel` has for it. */
  show(panel: ParentNode) {
    for (const [soldier, picture] of this.figures) {
      const selector = soldier ? 'canvas[data-field-actor]' : 'canvas.pauseActor';
      for (const canvas of panel.querySelectorAll<HTMLCanvasElement>(selector)) showEven(canvas, picture);
    }
  }

  clear() {
    for (const picture of this.figures.values()) picture.close();
    this.figures.clear();
  }
}

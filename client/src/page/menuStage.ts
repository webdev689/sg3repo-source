import { MARKUP, STYLE } from './menuLook.ts';
import { faces } from '../platform/fonts.ts';
import { PREFS_KEY } from '../platform/preferences.ts';
import { readPrefs } from './menuText.ts';
import { steadyPage, watchMotion } from './pageMotion.ts';

/** One game stage for both the full menus and the two smaller terminal views. */
export function mountStage(page: Document, canvas: HTMLCanvasElement, storage: () => Storage) {
  const stage = page.createElement('main');
  stage.id = 'stage';
  stage.setAttribute('aria-label', 'Stargrim · The Hollow Orbit');
  canvas.before(stage);
  stage.append(canvas);
  stage.insertAdjacentHTML('beforeend', MARKUP);
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  page.adoptedStyleSheets = [...page.adoptedStyleSheets, sheet];
  for (const face of faces()) {
    page.fonts.add(face);
    face.load().catch(() => {});
  }
  let unavailable = false;
  const view = page.defaultView ?? window;
  let kept: string | null = null;
  try {
    kept = storage().getItem(PREFS_KEY);
  } catch {
    unavailable = true;
  }
  const system = view.matchMedia('(prefers-reduced-motion: reduce)');
  watchMotion(page, system);
  const prefs = readPrefs(kept, system.matches);
  steadyPage(page, prefs.steady);
  const touchScreen = view.matchMedia('(pointer: coarse)').matches;
  return { prefs, touchScreen, unavailable };
}

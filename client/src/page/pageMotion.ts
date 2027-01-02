import { UI_ENTER, UI_EXIT } from '../platform/uiMotion.ts';

// Menus change authority, focus and input on the press. Only their paint lingers. Never snapshot the game or
// a canvas, and never animate individual controls during a roster, aim or inventory refresh.
const ease = 'cubic-bezier(.14,.75,.24,1)';
const out = { duration: UI_EXIT * 1000, easing: 'ease-in', fill: 'forwards' } as const;
const motion = (part: HTMLElement) =>
  typeof part.animate === 'function' &&
  !part.ownerDocument.hidden &&
  !part.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches &&
  !part.closest('[data-steady],[data-reduced-motion]');

const running = new Map<HTMLElement, { active: Animation; finish: () => void }>();

// CSS handles its own media query and steady override. Scripted exits must release their inert layers too.
function settle(page: Document) {
  for (const [part, clip] of running) if (part.ownerDocument === page) clip.finish();
}

export function steadyPage(page: Document, steady: boolean) {
  page.body.toggleAttribute('data-steady', steady);
  if (steady) settle(page);
}

export function watchMotion(page: Document, system: MediaQueryList) {
  system.addEventListener('change', () => {
    if (system.matches) settle(page);
  });
  page.addEventListener('visibilitychange', () => {
    if (page.hidden) settle(page);
  });
}

export function stopMotion(part: HTMLElement) {
  const previous = running.get(part);
  running.delete(part);
  previous?.active.cancel();
}

function play(part: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, end?: () => void) {
  const active = part.animate(frames, options);
  const finish = () => {
    if (running.get(part)?.active !== active) return;
    running.delete(part);
    end?.();
    if (active.playState !== 'idle') active.cancel();
  };
  running.set(part, { active, finish });
  active.onfinish = active.oncancel = finish;
}

function painted(part: HTMLElement) {
  const { opacity, translate } = part.ownerDocument.defaultView!.getComputedStyle(part);
  return { opacity, translate };
}

/** Full-screen input shields fade in place. Moving one exposes a strip of playable canvas to taps. */
export function arrive(part: HTMLElement, page = false, resume?: Keyframe) {
  stopMotion(part);
  if (!motion(part)) return;
  const shield = part.id === 'panel' || part.id === 'envoy';
  const start: Keyframe = { opacity: shield || page ? 0.2 : 0 };
  if (!shield) start.translate = page ? '.62em 0' : '0 8px';
  play(part, [resume ?? start, {}], {
    duration: page ? UI_ENTER * 1000 : 240,
    easing: ease,
  });
}

/** Slide through the top edge even when a safe inset or a stacked compass moves the card down. */
export function slideNews(part: HTMLElement, clear?: () => void) {
  stopMotion(part);
  if (!motion(part)) return;
  const edge = { translate: '0 calc(-100% - var(--news-top) - 1em)', opacity: 0 };
  const rest = { translate: '0 0', opacity: 1 };
  if (clear) play(part, [rest, edge], out, clear);
  else play(part, [edge, rest], { duration: UI_ENTER * 1000, easing: ease });
}

/** A brief lift, then a snap back into the top edge. The notice owns its hard expiry even if playback stalls. */
export function popAway(part: HTMLElement, clear: () => void) {
  stopMotion(part);
  if (!motion(part)) return;
  play(
    part,
    [
      { opacity: 1, transform: 'translateY(0) scale(1)' },
      { opacity: 1, transform: 'translateY(-.1em) scale(1.015)', offset: 0.26 },
      { opacity: 0, transform: 'translateY(-1.3em) scale(.86)' },
    ],
    out,
    clear,
  );
}

/** A later announcement cancels an earlier line's pending clear. */
export function fadeLine(part: HTMLElement, clear: () => void) {
  const start = running.has(part) ? painted(part) : {};
  stopMotion(part);
  if (!part.textContent || !motion(part)) return clear();
  play(part, [start, { opacity: 0, translate: '0 5px' }], out, clear);
}

// Browser-controlled visibility. The game releases focus immediately. Supporting engines defer just the paint of
// display:none and removal from the dialog top layer. Earlier engines keep the original instant dismissal.
export function controls(selector: string) {
  return `@media(prefers-reduced-motion:no-preference){
 ${selector}{transition:opacity ${UI_ENTER}s ease-out,translate ${UI_ENTER}s cubic-bezier(.14,.75,.24,1),display ${UI_ENTER}s allow-discrete}
 ${selector}[hidden]{transition-duration:${UI_EXIT}s;pointer-events:none;interactivity:inert;opacity:0;translate:0 5px}
 @starting-style{${selector}:not([hidden]){opacity:0;translate:0 6px}}
}`;
}

// A departing menu keeps its real elements in an inert shadow tree. The next menu can immediately reuse the same
// ids. The shared stylesheet, authored canvases and scroll positions stay with the old view, with no bitmap copy.
const last = new WeakMap<HTMLElement, HTMLElement>();
export function depart(part: HTMLElement) {
  const stage = part.parentElement;
  const panel = part.id === 'panel';
  if (!stage) return;
  if (!motion(part) || part.hidden || !part.firstChild) {
    if (!panel) part.remove();
    return;
  }
  const doc = part.ownerDocument;
  const start = painted(part);
  stopMotion(part);
  last.get(stage)?.remove();
  const host = doc.createElement('div');
  host.inert = true;
  host.style.display = 'contents';
  const layer = host.attachShadow({ mode: 'closed' });
  layer.adoptedStyleSheets = doc.adoptedStyleSheets;
  last.set(stage, host);
  stage.insertBefore(host, part);
  const sheet = panel ? doc.createElement('div') : part;
  if (panel) {
    sheet.id = part.id;
    sheet.className = part.className;
    sheet.append(...part.childNodes);
  }
  sheet.inert = true;
  sheet.style.animation = 'none';
  layer.append(sheet);
  play(sheet, [start, { opacity: 0, translate: '0 6px' }], out, () => {
    host.remove();
    if (last.get(stage) === host) last.delete(stage);
  });
}

export function turnMenu(panel: HTMLElement, previous: string, next: string) {
  if (previous === next) return;
  if (previous) depart(panel);
  else if (panel.parentElement) last.get(panel.parentElement)?.remove();
  stopMotion(panel);
  // These three screens have their own authored entrance.
  if (!['commanders', 'operations', 'outcome'].includes(next)) arrive(panel);
}

/** Tabs stay in the document. Take the old one out of layout at its original size while it fades, leaving the
 *  incoming tab its whole space, even on a phone where a row of plates becomes a single scrolling column. */
const held = new WeakMap<HTMLElement, () => void>();
export function turnPages(pages: readonly HTMLElement[], next: HTMLElement, animate = true) {
  const before = pages.find((page) => !page.hidden && page !== next);
  const resume = before && held.has(next) ? painted(next) : undefined;
  // Clear any previous departure before measuring this exchange, including rapid A → B → C.
  if (before)
    for (const page of pages) {
      const restore = held.get(page);
      if (restore) {
        stopMotion(page);
        restore();
      }
    }
  if (before && animate && motion(before) && before.offsetWidth) {
    const { style, offsetLeft, offsetTop, offsetWidth, offsetHeight } = before;
    const previous = style.cssText;
    const { display, opacity, translate } = before.ownerDocument.defaultView!.getComputedStyle(before);
    stopMotion(before);
    before.inert = true;
    Object.assign(style, {
      position: 'absolute',
      left: offsetLeft + 'px',
      top: offsetTop + 'px',
      width: offsetWidth + 'px',
      height: offsetHeight + 'px',
      margin: '0',
    });
    style.setProperty('display', display, 'important');
    const restore = () => {
      held.delete(before);
      style.cssText = previous;
      before.inert = false;
    };
    held.set(before, restore);
    play(
      before,
      [
        { opacity, translate },
        { opacity: 0, translate: '-.48em 0' },
      ],
      { ...out, easing: 'ease-out' },
      restore,
    );
  }
  for (const page of pages) page.hidden = page !== next;
  if (before && animate) arrive(next, true, resume);
}

/** Layout dimensions alone include outgoing tabs and dialogs while their paint lingers. */
export function fadingControl(part: HTMLElement) {
  return part.matches?.('[hidden],[hidden] *,[inert],[inert] *,dialog:not([open]) *');
}

/** Async answers may arrive while an outgoing menu still paints inside its inert layer. */
export function activeControl(control: HTMLElement) {
  return control.isConnected && !control.closest?.('[inert]');
}

/** A one-shot confirmation removes itself after the native close transition. Input is already released. */
export function removeAfterClose(dialog: HTMLDialogElement) {
  const pending = dialog.getAnimations?.().map((animation) => animation.finished) ?? [];
  if (!pending.length) return dialog.remove();
  void Promise.allSettled(pending).then(() => {
    if (!dialog.open) dialog.remove();
  });
}

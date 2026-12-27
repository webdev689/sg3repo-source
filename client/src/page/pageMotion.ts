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

const running = new WeakMap<HTMLElement, Animation>();

function stop(part: HTMLElement) {
  const previous = running.get(part);
  running.delete(part);
  previous?.cancel();
}

function play(part: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, end?: () => void) {
  const active = part.animate(frames, options);
  running.set(part, active);
  active.onfinish = active.oncancel = () => {
    if (running.get(part) !== active) return;
    running.delete(part);
    end?.();
    if (active.playState === 'finished') active.cancel();
  };
}

/** A whole surface comes up from below. A changed page of one comes across the frame. */
export function arrive(part: HTMLElement, page = false) {
  stop(part);
  if (!motion(part)) return;
  play(part, [{ opacity: page ? 0.2 : 0, translate: page ? '.62em 0' : '0 8px' }, {}], {
    duration: page ? UI_ENTER * 1000 : 240,
    easing: ease,
  });
}

/** A later announcement cancels an earlier line's pending clear. */
export function fadeLine(part: HTMLElement, clear: () => void) {
  stop(part);
  if (!part.textContent || !motion(part)) return clear();
  play(part, [{}, { opacity: 0, translate: '0 5px' }], out, clear);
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
  const { opacity, translate } = doc.defaultView!.getComputedStyle(part);
  stop(part);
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
  play(
    sheet,
    [
      { opacity, translate },
      { opacity: 0, translate: '0 6px' },
    ],
    out,
    () => {
      host.remove();
      if (last.get(stage) === host) last.delete(stage);
    },
  );
}

export function turnMenu(panel: HTMLElement, previous: string, next: string) {
  if (previous === next) return;
  if (previous) depart(panel);
  else if (panel.parentElement) last.get(panel.parentElement)?.remove();
  stop(panel);
  // These three screens have their own authored entrance.
  if (!['commanders', 'operations', 'outcome'].includes(next)) arrive(panel);
}

/** Tabs stay in the document. Take the old one out of layout at its original size while it fades, leaving the
 *  incoming tab its whole space, even on a phone where a row of plates becomes a single scrolling column. */
const held = new WeakMap<HTMLElement, () => void>();
export function turnPages(pages: readonly HTMLElement[], next: HTMLElement, animate = true) {
  const before = pages.find((page) => !page.hidden && page !== next);
  // Clear any previous departure before measuring this exchange, including rapid A → B → C.
  if (before)
    for (const page of pages) {
      const restore = held.get(page);
      if (restore) {
        stop(page);
        restore();
      }
    }
  if (before && animate && motion(before) && before.offsetWidth) {
    const { style, offsetLeft, offsetTop, offsetWidth, offsetHeight } = before;
    const previous = style.cssText;
    const { display, opacity, translate } = before.ownerDocument.defaultView!.getComputedStyle(before);
    stop(before);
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
  if (before && animate) arrive(next, true);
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

// The page's side of a game's thread, as its page starts it: the canvas handed over, keys, mouse, pad, sound, the
// pointer's lock and the title film sent to it, and what it says done on the page.
import type { DesktopBridge } from '../platform/desktop.ts';
import type { ToPage } from '../platform/messages.ts';
import type { SocialHost } from '../platform/social.ts';
import { watchCanvas } from './canvasView.ts';
import { Film } from './film.ts';
import { hearPageFaults, PageHost } from './host.ts';
import { hearInput, PadReader, padsNow } from './input.ts';
import { envoyScreen } from './envoyScreen.ts';
import { Menus } from './menu.ts';
import type { Notice } from './notice.ts';
import { perfAsked, PerfReadout } from './perfReadout.ts';
import { PointerLock } from './pointerLock.ts';
import { reloadAllowed, reloadAllowedFor } from './reload.ts';
import type { SoundHost } from './sound.ts';

/** Plays the game's thread `game` on `canvas`, saying what stops it with `notice`; `begun` where the opening's title
 *  start was given. */
export function play(
  canvas: HTMLCanvasElement,
  notice: Notice,
  game: Worker,
  begun: boolean,
  sound: SoundHost,
  desktop: DesktopBridge | null,
  social?: SocialHost,
): PageHost {
  const lock = new PointerLock(canvas, document, window);
  const film = new Film(document, (said, transfer) => host.post({ kind: 'film', film: said }, transfer));
  const pads = new PadReader();
  const envoy = envoyScreen(
    (choice) => host.post({ kind: 'choice', choice }),
    () => menus.commanderKept(),
  );
  const host: PageHost = new PageHost({
    game,
    canvas: canvas.transferControlToOffscreen(),
    overlay: () => menus.overlay.transferControlToOffscreen(),
    foreground: () => menus.foreground.transferControlToOffscreen(),
    notice,
    sound,
    lock,
    menus: {
      heard: (said) => {
        if (said.kind === 'envoy') return envoy.show(said.data);
        menus.heard(said);
      },
    },
    film,
    perf: perfAsked(location.search) ? new PerfReadout(document) : null,
    pad: () => {
      const sample = pads.read(padsNow());
      if (sample !== undefined) envoy.pad(sample);
      return sample;
    },
    reload: () => location.reload(),
    reloadAllowed: () => reloadAllowed(() => sessionStorage, Date.now()),
    reloadAllowedFor: (protocol) => reloadAllowedFor(() => sessionStorage, protocol),
    search: location.search,
    begun,
    desktop,
  });
  // The stage takes the canvas into it, before the canvas is focused, and tells the game the settings it keeps.
  const menus = new Menus(
    document,
    canvas,
    (said) => host.post(said),
    (event) => sound.heard(event),
    undefined,
    desktop,
  );
  if (social) menus.social = social;
  // Focus in the canvas, the page's application, has a screen reader pass the player's keys to the game.
  canvas.focus();
  game.addEventListener('message', (event: MessageEvent<ToPage>) => {
    host.heard(event.data);
  });
  // An error that reaches the page is one the game's thread could not catch: its script did not load or run. Handled
  // here, it is not passed on to the page's window as one of the page's own.
  game.addEventListener('error', (event) => {
    event.preventDefault();
    host.faulted(event.message || 'its script did not load', 'notLoaded');
  });
  game.addEventListener('messageerror', () => host.faulted('a message from the game could not be read'));
  hearPageFaults(window, host);
  hearInput(canvas, host.input, lock, (event) => sound.heard(event));
  const shown = () => host.shown(document.hidden);
  document.addEventListener('visibilitychange', shown);
  // A browser may hide the page on leaving it without a visibility change; one shown from its cache comes back.
  addEventListener('pagehide', () => host.shown(true));
  addEventListener('pageshow', shown);
  shown();
  watchCanvas(canvas, (view) => host.resized(view));
  const frame = () => {
    if (!host.frame()) return;
    menus.frame(padsNow());
    film.frame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return host;
}

// The game's page: one canvas, handed to the game's own thread to draw on, and the page's side of it, which handles
// keys, mouse, sound and the pointer's lock, as only a page may. A browser that cannot run the game is told so plainly.
import type { ToPage } from '../platform/messages.ts';
import { watchCanvas } from './canvasView.ts';
import { hearPageFaults, PageHost } from './host.ts';
import { hearInput, PadReader, padsNow } from './input.ts';
import { Notice } from './notice.ts';
import { perfAsked, PerfReadout } from './perfReadout.ts';
import { PointerLock } from './pointerLock.ts';
import { reloadAllowed, reloadAllowedFor } from './reload.ts';
import { SoundHost } from './sound.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('index.html has no <canvas id="game">');
const notice = new Notice(document);

// Without WebGPU, or a canvas the game's thread can draw on, nothing can be drawn at all. The line is shown once the
// page has drawn its empty region: a screen reader hears only a change to a region it already knew.
if (!('gpu' in navigator) || typeof canvas.transferControlToOffscreen !== 'function')
  requestAnimationFrame(() => setTimeout(() => notice.show('noWebGpu')));
else play(canvas);

function play(canvas: HTMLCanvasElement): void {
  // Focus in the canvas, the page's application, has a screen reader pass the player's keys to the game.
  canvas.focus();
  const game = new Worker(new URL('../game/gameWorker.ts', import.meta.url), { type: 'module' });
  const lock = new PointerLock(canvas, document, window);
  const pads = new PadReader();
  const sound = new SoundHost((clock) => host.post({ kind: 'clock', clock }));
  const host = new PageHost({
    game,
    canvas: canvas.transferControlToOffscreen(),
    notice,
    sound,
    lock,
    perf: perfAsked(location.search) ? new PerfReadout(document) : null,
    pad: () => pads.read(padsNow()),
    reload: () => location.reload(),
    reloadAllowed: () => reloadAllowed(() => sessionStorage, Date.now()),
    reloadAllowedFor: (protocol) => reloadAllowedFor(() => sessionStorage, protocol),
    search: location.search,
  });
  game.addEventListener('message', (event: MessageEvent<ToPage>) => host.heard(event.data));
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
    if (host.frame()) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

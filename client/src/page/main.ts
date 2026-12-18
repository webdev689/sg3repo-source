// The game's page: one canvas, handed to the game's own thread to draw on, and the page's side of it, which handles
// keys, mouse, sound and the pointer's lock, as only a page may. The opening plays first, unless the address says
// `?opening=off`, and its title's start begins the game's crossing. A browser that cannot run the game is told so
// plainly.
import type { PageHost } from './host.ts';
import { SoundHost } from './sound.ts';
import { Notice } from './notice.ts';
import { playOpening } from './opening.ts';
import { play } from './play.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('index.html has no <canvas id="game">');
const notice = new Notice(document);

// Without WebGPU, or a canvas the game's thread can draw on, nothing can be drawn at all. The line is shown once the
// page has drawn its empty region: a screen reader hears only a change to a region it already knew.
if (!('gpu' in navigator) || typeof canvas.transferControlToOffscreen !== 'function')
  requestAnimationFrame(() => setTimeout(() => notice.show('noWebGpu')));
else {
  // The game's thread starts now, asking for its device and loading its code while the opening plays.
  const game = new Worker(new URL('../game/gameWorker.ts', import.meta.url), { type: 'module' });
  let host: PageHost | undefined;
  const sound = new SoundHost((clock) => host?.post({ kind: 'clock', clock }));
  const start = (begun: boolean) => {
    host = play(canvas, notice, game, begun, sound);
  };
  if (new URLSearchParams(location.search).get('opening') === 'off') start(false);
  else void playOpening(document, start, matchMedia('(prefers-reduced-motion: reduce)').matches, sound);
}

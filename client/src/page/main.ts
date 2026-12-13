// The game's page: one canvas, handed to the game's own thread to draw on, and the page's side of it, which handles
// keys, mouse, sound and the pointer's lock, as only a page may. A browser that cannot run the game is told so plainly.
import { Notice } from './notice.ts';
import { play } from './play.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('index.html has no <canvas id="game">');
const notice = new Notice(document);

// Without WebGPU, or a canvas the game's thread can draw on, nothing can be drawn at all. The line is shown once the
// page has drawn its empty region: a screen reader hears only a change to a region it already knew.
if (!('gpu' in navigator) || typeof canvas.transferControlToOffscreen !== 'function')
  requestAnimationFrame(() => setTimeout(() => notice.show('noWebGpu')));
else play(canvas, notice, new Worker(new URL('../game/gameWorker.ts', import.meta.url), { type: 'module' }));

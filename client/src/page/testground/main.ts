// The testground's page: one canvas, handed to the testground's own thread to draw the figure and the course on, and
// the panel beside it that dresses, arms and plays the figure. The page's side is the game's page's, with the panel's
// messages heard as its own.
import { isTestground, type ToTestground } from '../../platform/testground.ts';
import { Notice } from '../notice.ts';
import { play } from '../play.ts';
import { buildPanel } from './panel.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('testground/index.html has no <canvas id="game">');
const notice = new Notice(document);

if (!('gpu' in navigator) || typeof canvas.transferControlToOffscreen !== 'function')
  requestAnimationFrame(() => setTimeout(() => notice.show('noWebGpu')));
else {
  const game = new Worker(new URL('../../testground/testgroundWorker.ts', import.meta.url), { type: 'module' });
  const panel = buildPanel(document, canvas, (ask) =>
    game.postMessage({ kind: 'testground', ask } satisfies ToTestground),
  );
  play(canvas, notice, game, (message) => {
    if (!isTestground(message)) return false;
    if ('said' in message) panel.heard(message.said);
    return true;
  });
}

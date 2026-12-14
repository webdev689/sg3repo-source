// The testspace's page: one canvas, handed to the testspace's own thread to fly the ship on, and the panel beside it
// that paints the ship. The page's side is the game's page's, with the panel's messages heard as its own.
import { type Ask, isTestspace, type ToTestspace } from '../../platform/testspace.ts';
import { Notice } from '../notice.ts';
import { play } from '../play.ts';
import { buildPanel } from './panel.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('testspace/index.html has no <canvas id="game">');
const notice = new Notice(document);

if (!('gpu' in navigator) || typeof canvas.transferControlToOffscreen !== 'function')
  requestAnimationFrame(() => setTimeout(() => notice.show('noWebGpu')));
else {
  const game = new Worker(new URL('../../testspace/testspaceWorker.ts', import.meta.url), { type: 'module' });
  const ask = (asked: Ask) => game.postMessage({ kind: 'testspace', ask: asked } satisfies ToTestspace);
  const panel = buildPanel(document, canvas, ask);
  // The game's thread cannot see what the player asked of motion, so the page tells it, and again as it changes.
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  ask({ kind: 'motion', reduced: motion.matches });
  motion.addEventListener('change', () => ask({ kind: 'motion', reduced: motion.matches }));
  play(canvas, notice, game, (message) => {
    if (!isTestspace(message)) return false;
    if ('said' in message) panel.heard(message.said);
    return true;
  });
}

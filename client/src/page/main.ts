import type { ToGame } from '../platform/messages.ts';

// The game runs on a thread of its own, so the page's thread stays free for input.
const game = new Worker(new URL('../game/gameWorker.ts', import.meta.url), { type: 'module' });
game.postMessage({ kind: 'start' } satisfies ToGame);

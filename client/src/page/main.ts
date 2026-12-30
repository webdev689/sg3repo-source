// The game's page: one canvas, handed to the game's own thread to draw on, and the page's side of it, which handles
// keys, mouse, sound and the pointer's lock. The portal and `?opening=off` skip the opening. Else its title's
// start begins the game's crossing. A browser that cannot run the game is told so plainly.
import { discordCame } from './discordCame.ts';
import { desktopBridge } from '../platform/desktop.ts';
import type { ToGame, ToPage } from '../platform/messages.ts';
import { fetchAudio, loadEarly } from './audioBank.ts';
import { besideFilm } from './besideFilm.ts';
import type { PageHost } from './host.ts';
import { type AskMusic, type AskVoice, soundThread } from './soundThread.ts';
import { Score } from './score.ts';
import { SoundHost } from './sound.ts';
import { Notice } from './notice.ts';
import { playOpening } from './opening.ts';
import { rookieGamers } from './rookieGamers.ts';

declare const __ROOKIEGAMERS__: string;
const rookie = typeof __ROOKIEGAMERS__ === 'string' ? __ROOKIEGAMERS__ : '';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('index.html has no <canvas id="game">');
const notice = new Notice(document);

// Without WebGPU, or a canvas the game's thread can draw on, nothing can be drawn at all. The line is shown once the
// page has drawn its empty region: a screen reader hears only a change to a region it already knew.
if (!('gpu' in navigator) || typeof canvas.transferControlToOffscreen !== 'function')
  requestAnimationFrame(() => setTimeout(() => notice.show('noWebGpu')));
else {
  // The game's thread starts now, asking for its device and loading its code while the opening plays, then what it
  // boots with, as the film can spare the link.
  const game = new Worker(new URL('../game/gameWorker.ts', import.meta.url), { type: 'module' });
  // The page's side of the game, every menu of it, comes on its own, so the opening's gate does not wait for it. Where
  // it fails, the start asks for it again: the connection may be back by the end of the opening.
  const load = () => import('./play.ts');
  const playing = load();
  playing.catch(() => undefined);
  // In the desktop app, the app hears the thread's ask for its device from the start, while the opening plays: a
  // message no one listens for is lost.
  const desktop = desktopBridge(window);
  game.addEventListener('message', (event: MessageEvent<ToPage>) => {
    if (event.data.kind === 'desktop') desktop?.ask(event.data.ask);
  });
  let host: PageHost | undefined;
  let unloaded: string | null = null;
  // An error that reaches the page is one the game's thread could not catch: its script did not load or run. It may
  // come while the opening plays, and is kept until there is a host to say so. Handled here, it is not passed on to
  // the page's window as one of the page's own.
  game.addEventListener('error', (event) => {
    event.preventDefault();
    unloaded = event.message || 'its script did not load';
    host?.faulted(unloaded, 'notLoaded');
  });
  // The opening's score plays first, so it is asked for before the game's own first sounds.
  // A player back from Discord is mid-way through a sign-in: no opening plays, and the commanders open at once.
  const came = discordCame(location, history);
  const opens = !rookie && !came && new URLSearchParams(location.search).get('opening') !== 'off';
  const score = opens ? loadEarly(fetchAudio, ['opening/score']) : null;
  // The planets' music is made on a thread of its own, which starts with the first mission.
  const music: AskMusic = soundThread(
    () => new Worker(new URL('../music/musicWorker.ts', import.meta.url), { type: 'module' }),
  );
  // The speech has one too, as a line cannot wait behind a part of the music.
  const voice: AskVoice = soundThread(
    () => new Worker(new URL('../speech/speechWorker.ts', import.meta.url), { type: 'module' }),
  );
  const mix = new Score(loadEarly(), music, voice);
  const sound = rookie ? rookieGamers(rookie, game, mix) : new SoundHost(undefined, mix);
  const start = (begun: boolean, muted: boolean) => {
    playing.catch(load).then(
      ({ play }) => {
        host = play(canvas, notice, game, begun, muted, sound, desktop, came);
        if (unloaded !== null) host.faulted(unloaded, 'notLoaded');
      },
      (error: unknown) => {
        console.error('The game did not load:', error);
        game.terminate();
        notice.show('notLoaded');
      },
    );
  };
  if (score) {
    const stop = besideFilm(document, (comes) => game.postMessage({ kind: 'preload', comes } satisfies ToGame));
    const started: typeof start = (begun, muted) => (stop(), start(begun, muted));
    void playOpening(document, started, sound, score);
  } else start(came !== null, false);
}

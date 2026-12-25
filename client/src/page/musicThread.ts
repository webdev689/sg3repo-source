// The page's side of the music's thread (music/musicWorker.ts): each ask, and the answer it is waiting for.
import type { FromMusic, ToMusic } from '../music/composer.ts';

/** Asks the music's thread for something, which answers when it has made it. */
export type AskMusic = (ask: ToMusic) => Promise<FromMusic>;

/** Asks of the worker `start` makes, begun by the first ask. It answers in the order it is asked. */
type Thread = Pick<Worker, 'postMessage' | 'onmessage' | 'onerror' | 'terminate'>;
export function musicThread(start: () => Thread): AskMusic {
  let thread: Thread | undefined;
  const waiting: { done: (said: FromMusic) => void; failed: (error: Error) => void }[] = [];
  return (ask) =>
    new Promise((done, failed) => {
      if (!thread) {
        const begun = (thread = start());
        thread.onmessage = ({ data }: MessageEvent<FromMusic>) => waiting.shift()?.done(data);
        // A thread that broke answers nothing more: the next ask starts another.
        thread.onerror = (event: Partial<ErrorEvent>) => {
          begun.terminate();
          thread = undefined;
          for (const each of waiting.splice(0)) each.failed(Error(event.message ?? 'its thread stopped'));
        };
      }
      waiting.push({ done, failed });
      thread.postMessage(ask);
    });
}

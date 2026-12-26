// The page's side of a thread that makes sound for it, the planets' music (music/musicWorker.ts) or the speech
// (speech/speechWorker.ts): each ask, and the answer it is waiting for.
import type { FromMusic, ToMusic } from '../music/composer.ts';
import type { BlurbLine } from '../platform/messages.ts';

/** Asks the music's thread for something, which answers when it has made it. */
export type AskMusic = (ask: ToMusic) => Promise<FromMusic>;
/** Asks the speech's thread for the voice of a line. */
export type AskVoice = (line: BlurbLine) => Promise<Float32Array>;

/** Asks of the worker `start` makes, begun by the first ask. It answers in the order it is asked. */
type Thread = Pick<Worker, 'postMessage' | 'onmessage' | 'onerror' | 'terminate'>;
export function soundThread<Ask, Said>(start: () => Thread): (ask: Ask) => Promise<Said> {
  let thread: Thread | undefined;
  const waiting: { done: (said: Said) => void; failed: (error: Error) => void }[] = [];
  return (ask) =>
    new Promise((done, failed) => {
      if (!thread) {
        const begun = (thread = start());
        thread.onmessage = ({ data }: MessageEvent<Said>) => waiting.shift()?.done(data);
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

// The speech's own thread: it makes the voice of each line for the page, which goes on hearing the keys and the mouse
// meanwhile.
import type { BlurbLine } from '../platform/messages.ts';
import { dialogueVoice } from './delivery.ts';

const thread = globalThis as unknown as {
  onmessage: (event: MessageEvent<BlurbLine>) => void;
  postMessage: (voice: Float32Array, moved: Transferable[]) => void;
};
thread.onmessage = ({ data }) => {
  const voice = dialogueVoice(data);
  // Moved to the page, and not copied.
  thread.postMessage(voice, [voice.buffer]);
};

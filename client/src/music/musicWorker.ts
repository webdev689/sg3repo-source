// The music's own thread: it composes and plays a planet's music for the page a part ahead, so neither the page nor the
// game waits for it.
import { Composer, type FromMusic, type ToMusic } from './composer.ts';

const composer = new Composer();
const thread = globalThis as unknown as {
  onmessage: (event: MessageEvent<ToMusic>) => void;
  postMessage: (said: FromMusic, moved: Transferable[]) => void;
};
thread.onmessage = ({ data }) => {
  const said = composer.answer(data);
  thread.postMessage(said, 'part' in said ? soundsOf(said.part.layers) : soundsOf(said.stings));
};
/** The sounds in `held`, which move to the page and are not copied. */
const soundsOf = (held: Readonly<Record<string, readonly Float32Array[] | null>>): Transferable[] =>
  Object.values(held).flatMap((sound) => sound?.map((side) => side.buffer as ArrayBuffer) ?? []);

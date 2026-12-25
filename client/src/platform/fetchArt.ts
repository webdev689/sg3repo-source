// The art over the player's own link: each file whole in hand, or asked for again. Each thread counts its own.
import { artAt, type ArtName } from './art.ts';

/** How long none of the files under way may receive a byte before the link has stalled, milliseconds. One clock is all
 *  of theirs: some fifty share a phone's link at the start, where one may rightly get nothing for long. */
const STALL_MS = 30_000;
/** How long a file that failed is left before it is asked for again, milliseconds. */
const AGAIN_MS = 2000;

/** A file of the art did not download, asked for twice: the connection's doing, not the file's. */
export class ArtNotLoaded extends Error {}

let underWay = 0;
/** What the files under way are cut off by. */
let link = new AbortController();
let clock: ReturnType<typeof setTimeout> | undefined;

/** Starts the clock again, as a file is asked for, receives some of itself or ends. */
function heard(): void {
  clearTimeout(clock);
  if (underWay === 0) return;
  clock = setTimeout(() => {
    link.abort(new Error('the link stalled'));
    link = new AbortController();
  }, STALL_MS);
}

async function ask(name: ArtName): Promise<Response> {
  underWay++;
  heard();
  try {
    const answer = await fetch(artAt(name), { signal: link.signal });
    if (!answer.ok || !answer.body) throw new Error(`answered ${answer.status}`);
    const counted = new TransformStream<Uint8Array, Uint8Array>({
      transform(bytes, out) {
        heard();
        out.enqueue(bytes);
      },
    });
    return new Response(await new Response(answer.body.pipeThrough(counted)).arrayBuffer(), answer);
  } finally {
    underWay--;
    heard();
  }
}

/** The file `name`, all of it in hand. Throws `ArtNotLoaded` where it fails twice over. */
export async function fetchArt(name: ArtName): Promise<Response> {
  try {
    return await ask(name);
  } catch {
    await new Promise((again) => setTimeout(again, AGAIN_MS));
  }
  return ask(name).catch((error: unknown) => {
    throw new ArtNotLoaded(`The art's ${name} did not load: ${String(error)}`);
  });
}

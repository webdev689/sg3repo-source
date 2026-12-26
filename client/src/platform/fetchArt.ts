// The art over the player's own link: each file whole in hand or asked for again, and as many at once as the page can
// spare. Each thread counts its own.
import { artAt, type ArtName } from './art.ts';

/** How long none of the files the game waits on may receive a byte before the link has stalled, milliseconds. One clock
 *  is all of theirs: some fifty share a phone's link at the start, where one may rightly get nothing for long. */
const STALL_MS = 30_000;
/** How long a file that failed is left before it is asked for again, milliseconds. */
const AGAIN_MS = 2000;

/** A file of the art did not download, asked for twice: the connection's doing, not the file's. */
export class ArtNotLoaded extends Error {}

/** How many files may be under way at once, and how many are. */
let [most, underWay] = [Infinity, 0];
const waiting: (() => void)[] = [];
/** What the files under way are cut off by. */
let link = new AbortController();
let clock: ReturnType<typeof setTimeout> | undefined;

function cut(why: string): void {
  link.abort(new Error(why));
  link = new AbortController();
}

/** Starts the clock again, as a file is asked for, receives some of itself or ends. */
function heard(): void {
  clearTimeout(clock);
  if (underWay > 0 && most === Infinity) clock = setTimeout(() => cut('the link stalled'), STALL_MS);
}

/** Has this thread's art come `files` at a time. A few leave most of the link to the opening's film, and none of them
 *  is given up while nothing waits on it; 0 cuts them off, for the browser to take up where they were; Infinity, as it
 *  is at first, is for a game that waits on them. */
export function artAtOnce(files: number): void {
  most = files;
  if (most === 0) cut('the film wants the link');
  for (const wake of waiting.splice(0)) wake();
  heard();
}

async function ask(name: ArtName): Promise<Response> {
  while (underWay >= most) await new Promise<void>((wake) => waiting.push(wake));
  underWay++;
  heard();
  try {
    const { signal } = link;
    const answer = await fetch(artAt(name), { signal, priority: most === Infinity ? 'auto' : 'low' });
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
    waiting.shift()?.();
    heard();
  }
}

/** The file `name`, all of it in hand. Throws `ArtNotLoaded` where it fails twice over while the game waits on it. */
export async function fetchArt(name: ArtName): Promise<Response> {
  for (let failed = false; ;) {
    try {
      return await ask(name);
    } catch (error) {
      if (failed) throw new ArtNotLoaded(`The art's ${name} did not load: ${String(error)}`);
      failed = most === Infinity;
    }
    // One held back for the film waits for its turn alone.
    if (most > 0) await new Promise((again) => setTimeout(again, AGAIN_MS));
  }
}

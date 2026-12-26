// Whether the opening's film can spare the link for what the game boots with. The browser keeps some ten seconds of
// the film ahead of its picture, or more, and rests its download while it has them: that rest is what the film spares.

/** How long the film may go on downloading before the link is its alone again, milliseconds: a small part of what lay
 *  ahead of its picture as the download began. */
const PATIENCE_MS = 3000;
/** What a film's download and its playing are heard by. Its own events do not rise to the page, but are heard on their
 *  way down. */
const TOLD = ['progress', 'suspend', 'timeupdate'];
const DOWN = { capture: true };

/** Tells `said`, as it changes, whether the opening on `page` can spare the link: once each of its decoders has as much
 *  of the film as the browser wants, until one goes short for long. Returns what stops the telling. */
export function besideFilm(page: Document, said: (comes: boolean) => void): () => void {
  let comes = false;
  /** When a decoder first went short of what the browser wants. */
  let short = Infinity;
  const look = () => {
    const films = [...page.querySelectorAll<HTMLVideoElement>('#shell video')].filter((film) => film.src);
    if (films.length === 0) return;
    const now = performance.now();
    const fed = films.every((film) => film.networkState === film.NETWORK_IDLE);
    short = fed ? Infinity : Math.min(short, now);
    if ((fed || (comes && now - short < PATIENCE_MS)) !== comes) said((comes = !comes));
  };
  for (const kind of TOLD) page.addEventListener(kind, look, DOWN);
  return () => {
    for (const kind of TOLD) page.removeEventListener(kind, look, DOWN);
  };
}

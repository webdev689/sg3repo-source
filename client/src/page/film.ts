// The title film, The Hollow Orbit's `video#film`: played on the page, where only a page may play a video, muted and
// looping, and each new picture of it sent to the game's thread, whose 2D layer draws the title over the poster and
// under the crossing's ship as the reference drew its film.
import { artAt } from '../platform/art.ts';
import type { FilmSaid } from '../platform/messages.ts';

export class Film {
  private readonly video: HTMLVideoElement;
  private readonly send: (film: FilmSaid, transfer: Transferable[]) => void;
  /** The time of the picture last sent, or of one being read. */
  private sentAt = -1;
  private reading = false;

  /** The film on `page`, its pictures sent with `send`. */
  constructor(page: Document, send: (film: FilmSaid, transfer: Transferable[]) => void) {
    this.send = send;
    const video = page.createElement('video');
    video.hidden = video.playsInline = video.muted = video.loop = true;
    video.preload = 'none';
    // The film is the art's, served from another origin: asked for openly, so its pictures may be read.
    video.crossOrigin = 'anonymous';
    video.src = artAt('mission/title/film');
    page.body.append(video);
    this.video = video;
  }

  /** Plays the film, or pauses it, as the game asks. */
  play(play: boolean): void {
    if (play) this.video.play().catch(() => undefined);
    else this.video.pause();
  }

  /** Each page frame: the film's picture, sent where it is new. */
  frame(): void {
    const { video } = this;
    if (this.reading || video.readyState < 2 || video.currentTime === this.sentAt) return;
    const { readyState, currentTime } = video;
    [this.reading, this.sentAt] = [true, currentTime];
    createImageBitmap(video).then(
      (frame) => {
        this.reading = false;
        this.send({ readyState, currentTime, frame }, [frame]);
      },
      () => {
        this.reading = false;
      },
    );
  }
}

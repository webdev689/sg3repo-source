// The opening, The Flight from Sol and its looping title, played on the page before the game, as ChatGPT's player for
// it was built (opening kit v8, `src/player.html`), its steps kept one for one. One audio clock runs it all
// (openingClock.ts). A second decoder readies the film's next pass out of sight, so the one in view never seeks as it
// wraps. The title's start hands the page to the game, once.
import { openingScore, scoreLevel } from './openingScore.ts';
import { artAt } from '../platform/art.ts';
import {
  A_END,
  A_START,
  END,
  FRAMES,
  frameAt,
  HIT,
  patrol,
  PERIOD,
  PREROLL,
  READY,
  scoreAt,
  V_LOOP,
} from './openingClock.ts';
import { faces, MARKUP, STYLE } from './openingLook.ts';
import { openPicture, type Picture } from './openingPicture.ts';
import { openAudio, type SoundHost } from './sound.ts';

type Start = (begun: boolean) => void;
type Phase = 'gate' | 'loading' | 'film' | 'title' | 'leaving' | 'done';

/** One of the film's two decoders, with what the player keeps on it. */
interface Deck {
  readonly video: HTMLVideoElement;
  /** Counts each wait for a frame, so a later one cancels an earlier. */
  token: number;
  /** Readied for the next pass. */
  ready: boolean;
  /** When its position was last set to the clock's. */
  corrected: number;
}

/**
 * Plays the opening on `page`, and calls `started` once: as the title's start hands the page to the game, the start
 * given, or at once where the opening cannot play here, so the game is never kept behind it, its own title to start.
 * `reduced` is the player's ask for reduced motion: Begin then shows the title still, with its music.
 */
export async function playOpening(page: Document, started: Start, reduced: boolean, sound: SoundHost): Promise<void> {
  const shell = page.createElement('main');
  shell.id = 'shell';
  shell.innerHTML = MARKUP;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  page.adoptedStyleSheets = [...page.adoptedStyleSheets, sheet];
  const fonts = faces();
  for (const face of fonts) {
    page.fonts.add(face);
    face.load().catch(() => {});
  }
  page.body.append(shell);
  const ended = (begun: boolean) => {
    shell.remove();
    page.adoptedStyleSheets = page.adoptedStyleSheets.filter((other) => other !== sheet);
    for (const face of fonts) page.fonts.delete(face);
    started(begun);
  };
  const canvas = shell.querySelector('canvas');
  let picture: Picture | null = null;
  try {
    picture = canvas && (await openPicture(canvas));
  } catch (error) {
    console.warn('The opening has no picture:', error);
  }
  if (!picture) return ended(false);
  new Opening(page, shell, picture, reduced, ended, sound);
}

class Opening {
  private readonly page: Document;
  private readonly shell: HTMLElement;
  private readonly picture: Picture;
  /** A soft, dim copy of the picture filling the screen around it, so no bars show (`#glow`). */
  private readonly glow: CanvasRenderingContext2D | null;
  private readonly reduced: boolean;
  private readonly sound: SoundHost;
  private readonly ended: Start;
  private front: Deck;
  private back: Deck;
  private phase: Phase = 'gate';
  private still = false;
  private epoch = 0;
  private audio: AudioContext | null = null;
  private bus: GainNode | null = null;
  private music: AudioBuffer | null = null;
  private voice: AudioBufferSourceNode | null = null;
  private decoding: Promise<AudioBuffer> | null = null;
  private muted = false;
  /** The score's level: at full scale it stood 10.5 dB over the game's music that follows it (measured offline). */
  private readonly level = scoreLevel();
  private clockOrigin = 0;
  /** Where on the clock the opening stopped while hidden or paused. */
  private hiddenAt: number | null = null;
  private cycle = 0;
  private raf = 0;
  private timer = 0;
  private paused = false;
  private readonly heard: [EventTarget, string, (event: Event) => void][];

  constructor(page: Document, shell: HTMLElement, picture: Picture, reduced: boolean, ended: Start, sound: SoundHost) {
    this.page = page;
    this.shell = shell;
    this.picture = picture;
    this.glow = this.part<HTMLCanvasElement>('glow').getContext('2d');
    this.reduced = reduced;
    this.ended = ended;
    this.sound = sound;
    const deck = (name: string): Deck => ({
      video: this.part<HTMLVideoElement>(name),
      token: 0,
      ready: false,
      corrected: -1,
    });
    this.front = deck('front');
    this.back = deck('back');
    for (const { video } of [this.front, this.back]) {
      // The film is the art's, served from another origin: asked for openly, so its frames may be drawn.
      video.crossOrigin = 'anonymous';
      video.addEventListener('seeked', () => {
        if (this.paused && this.active() && this.front.video === video) this.paint(video);
      });
    }
    const scrub = this.part<HTMLInputElement>('scrub');
    scrub.oninput = () => this.reviewFrame(Number(scrub.value));
    this.part('enter').onclick = () => void this.launch(reduced ? V_LOOP : 0, reduced);
    this.part('skip').onclick = () => this.skip();
    this.part('pause').onclick = (event) => {
      this.togglePause();
      if (event.detail) this.part('pause').blur();
    };
    const root = page.documentElement;
    this.part('full').hidden = !(page.fullscreenEnabled && typeof root.requestFullscreen === 'function');
    this.part('full').onclick = (event) => {
      void this.fullscreen();
      if (event.detail) this.part('full').blur();
    };
    this.part('mute').onclick = (event) => {
      this.toggleSound();
      if (event.detail) this.part('mute').blur();
    };
    this.part('start').onclick = () => this.start();
    const view = page.defaultView ?? window;
    this.heard = [
      [
        page,
        'fullscreenchange',
        () => this.part('full').setAttribute('aria-pressed', String(!!page.fullscreenElement)),
      ],
      [page, 'visibilitychange', () => (page.hidden ? this.hide() : void this.show())],
      [view, 'pagehide', () => this.hide()],
      [view, 'pageshow', () => void this.show()],
      [page, 'pointermove', () => this.reveal()],
      [page, 'pointerdown', () => this.reveal()],
      [page, 'keydown', (event) => this.key(event as KeyboardEvent)],
    ];
    for (const [target, name, handler] of this.heard) target.addEventListener(name, handler);
  }

  private part<T extends HTMLElement = HTMLElement>(id: string): T {
    const found = this.shell.querySelector<T>(`#${id}`);
    if (!found) throw new Error(`the opening's markup has no #${id}`);
    return found;
  }

  private active(): boolean {
    return this.phase === 'film' || this.phase === 'title';
  }

  private showFrame(frame: number): void {
    const n = Math.max(0, Math.min(FRAMES, frame));
    const { section, stamp } = frameAt(n);
    const scrub = this.part<HTMLInputElement>('scrub');
    scrub.value = String(n);
    scrub.setAttribute('aria-valuetext', `${section} · ${stamp} · Frame ${n}`);
    this.part('scene').textContent = section;
    this.part('stamp').textContent = `${stamp}  /  ${String(n).padStart(4, '0')}`;
  }

  /** A seek by hand while paused, rebased to the title's first pass; a pause alone keeps the score's own loop. */
  private reviewFrame(n: number): void {
    if (!this.paused || !this.active() || this.still) return;
    this.showFrame(n);
    this.hiddenAt = Number(this.part<HTMLInputElement>('scrub').value) / 25;
    this.cycle = 0;
    this.phase = this.hiddenAt >= READY ? 'title' : 'film';
    this.part('skip').hidden = this.hiddenAt >= HIT;
    this.label();
    this.front.video.pause();
    this.front.video.currentTime = this.hiddenAt + 0.001;
    this.standby();
  }

  private label(): void {
    const said = this.phase === 'title' ? 'Stargrim title above Raum' : 'Stargrim opening cinematic';
    this.part('picture').setAttribute('aria-label', said);
  }

  private setPaused(paused: boolean): void {
    this.paused = paused;
    this.part('pause').setAttribute('aria-pressed', String(paused));
    this.part('pause').setAttribute('aria-label', paused ? 'Play' : 'Pause');
    this.part('hud').classList.toggle('paused', paused);
    this.part('review').hidden = !paused || this.still;
    if (this.active()) this.part('start').hidden = paused || this.phase !== 'title';
    if (paused && !this.still && this.audio) {
      const elapsed = this.hiddenAt ?? this.audio.currentTime - this.clockOrigin;
      this.showFrame(Math.floor(this.patrol(elapsed).pos * 25 + 0.0001));
    }
  }

  private togglePause(): void {
    if (!this.active()) return;
    if (!this.paused) (this.page.activeElement as HTMLElement | null)?.blur();
    this.setPaused(!this.paused);
    if (this.paused) this.hide();
    else void this.show();
    this.reveal();
  }

  private async fullscreen(): Promise<void> {
    if (this.part('full').hidden) return;
    try {
      // The whole page, not the player alone, so the game it hands over to is in full screen too.
      if (this.page.fullscreenElement) await this.page.exitFullscreen();
      else {
        await this.page.documentElement.requestFullscreen();
        // In full screen the browser keeps Escape to leave it, and the game never hears it: locked, a tap is the
        // game's (its pause) and the browser leaves full screen as it is held. Browsers without the lock keep theirs.
        const keyboard = (this.page.defaultView?.navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } })
          ?.keyboard;
        await keyboard?.lock?.(['Escape']).catch(() => undefined);
      }
    } catch {
      this.part('full').hidden = true;
    }
  }

  /** Seeks `deck` to `t` once its metadata is in, then waits for a frame decoded there: whether it is still wanted. */
  private cue(deck: Deck, t: number): Promise<boolean> {
    const token = ++deck.token;
    const { video } = deck;
    if (!video.src) video.src = artAt('opening/film');
    if (video.error) return Promise.reject(new Error(`The film cannot play: ${video.error.message}`));
    return new Promise((resolve, reject) => {
      const start = performance.now();
      let armed = false;
      const check = () => {
        if (deck.token !== token) return resolve(false);
        if (video.error || performance.now() - start > 20000)
          return reject(new Error(video.error ? `The film cannot play: ${video.error.message}` : 'Video timeout'));
        if (video.readyState >= 1 && !armed) {
          armed = true;
          if (Math.abs(video.currentTime - t) > 0.001) video.currentTime = t;
        }
        if (armed && video.readyState >= 2 && !video.seeking) return resolve(true);
        setTimeout(check, 16);
      };
      check();
    });
  }

  /** Begin starts the audio clock and decodes the film's loop. */
  private async loadSound(): Promise<void> {
    if (!this.audio) {
      // The game's own audio, which this one becomes at the title's start.
      this.audio = openAudio((options) => new AudioContext(options));
      this.bus = this.audio.createGain();
      this.bus.connect(this.audio.destination);
    }
    const audio = this.audio;
    const resumed = audio.resume();
    this.decoding ??= openingScore(audio);
    const [, music] = await Promise.all([resumed, this.decoding]);
    this.music = music;
  }

  private stopAudio(): void {
    if (!this.voice) return;
    try {
      this.voice.stop();
    } catch {
      // Never started.
    }
    this.voice.disconnect();
    this.voice = null;
  }

  private gain(value: number, seconds: number): void {
    if (!this.bus || !this.audio) return;
    const t = this.audio.currentTime;
    const gain = this.bus.gain;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value, t);
    gain.linearRampToValueAtTime(value, t + seconds);
  }

  /** Plays the score from the film's time `t`: past the film, the matching sample of the clean loop, never the
   *  title's one-shot strike again. */
  private playAudio(t: number): void {
    const { audio, bus, music } = this;
    if (!audio || !bus || !music) return;
    this.stopAudio();
    const voice = audio.createBufferSource();
    voice.buffer = music;
    voice.loop = true;
    voice.loopStart = A_START;
    voice.loopEnd = Math.min(A_END, music.duration);
    const offset = scoreAt(t, music.sampleRate, voice.loopEnd);
    voice.connect(bus);
    const now = audio.currentTime;
    this.clockOrigin = now - t;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(0, now);
    voice.start(now, offset);
    this.voice = voice;
    this.gain(this.muted ? 0 : this.level, t > 0 ? 0.065 : 0.012);
  }

  private hideHud(): void {
    clearTimeout(this.timer);
    this.part('hud').classList.remove('open');
    if (this.active() && !this.paused) this.shell.classList.add('inactive');
  }

  private reveal(): void {
    if (!this.active()) return;
    clearTimeout(this.timer);
    this.part('hud').classList.add('open');
    this.shell.classList.remove('inactive');
    this.timer = setTimeout(() => this.hideHud(), 1850);
  }

  private paint(video: HTMLVideoElement): void {
    if (video.readyState < 2 || video.seeking) return;
    this.picture.paint(video);
    this.glow?.drawImage(video, 0, 0, this.glow.canvas.width, this.glow.canvas.height);
  }

  /** Readies the second decoder at the first frame of the title's loop, behind the one in view. */
  private standby(): void {
    const back = this.back;
    back.video.pause();
    back.video.playbackRate = 1;
    back.ready = false;
    back.corrected = -1;
    this.cue(back, V_LOOP - PREROLL).then(
      (ready) => {
        if (ready && this.back === back) back.ready = true;
      },
      () => {},
    );
  }

  /** Holds `deck` to the clock's `pos`: a jump where it has drifted far, else a play rate a little off one. */
  private correct(deck: Deck, pos: number): void {
    const { video } = deck;
    if (!this.audio || video.seeking || video.readyState < 2) return;
    const drift = pos - video.currentTime;
    if (video.ended || (Math.abs(drift) > 0.12 && this.audio.currentTime - deck.corrected > 0.4)) {
      deck.corrected = this.audio.currentTime;
      video.currentTime = pos;
      return;
    }
    const rate = Math.abs(drift) > 0.032 ? 1 + Math.min(0.04, Math.max(-0.04, drift * 0.7)) : 1;
    if (Math.abs(rate - video.playbackRate) > 0.004) video.playbackRate = rate;
    if (video.paused && !video.seeking && !video.ended) video.play().catch(() => {});
  }

  private patrol(time: number): { loops: number; pos: number } {
    return patrol(time, this.audio?.sampleRate ?? 48000);
  }

  private advance(): void {
    if (!this.active() || this.hiddenAt !== null || !this.audio) return;
    const time = this.audio.currentTime - this.clockOrigin;
    const { loops, pos } = this.patrol(time);
    if (!this.still) {
      if (loops !== this.cycle) {
        this.cycle = loops;
        [this.front, this.back] = [this.back, this.front];
        // A decoder in view before it was ready drops its wait; the canvas keeps its last frame meanwhile.
        this.front.token++;
        this.front.corrected = -1;
        this.standby();
      }
      if (pos >= END - PREROLL && this.back.ready) this.correct(this.back, pos - PERIOD);
      this.correct(this.front, pos);
      this.paint(this.front.video);
    }
    if (time >= HIT && !this.part('skip').hidden) this.part('skip').hidden = true;
    if (time >= READY && this.phase === 'film') {
      this.phase = 'title';
      this.part('start').hidden = false;
      this.label();
    }
    this.raf = requestAnimationFrame(() => this.advance());
  }

  /** The opening cannot play here: the game starts without it. */
  private problem(error: unknown): void {
    console.warn('The opening cannot play here, so the game starts without it:', error);
    this.finish(false);
  }

  private async launch(t: number, freeze: boolean): Promise<void> {
    if (this.phase === 'loading' || this.phase === 'leaving' || this.phase === 'done') return;
    const tag = ++this.epoch;
    const first = this.phase === 'gate';
    this.phase = 'loading';
    this.setPaused(false);
    this.still = freeze;
    this.hiddenAt = null;
    this.cycle = 0;
    cancelAnimationFrame(this.raf);
    this.stopAudio();
    this.front.video.pause();
    this.back.video.pause();
    this.front.video.playbackRate = 1;
    this.part<HTMLButtonElement>('enter').disabled = true;
    this.part('hud').hidden = true;
    this.part('start').hidden = true;
    this.part('skip').hidden = t >= HIT;
    if (!first) this.part('entry').hidden = true;
    const status = setTimeout(() => {
      if (first && this.phase === 'loading') this.part('label').textContent = 'Loading';
    }, 250);
    try {
      const sound = this.loadSound();
      for (const { video } of [this.front, this.back]) {
        video.defaultMuted = video.muted = true;
        video.playsInline = true;
      }
      if (!this.front.video.src) this.front.video.src = artAt('opening/film');
      const place = this.patrol(t);
      this.cycle = place.loops;
      await Promise.all([sound, this.cue(this.front, place.pos)]);
      if (tag !== this.epoch) return;
      if (!this.still) await this.front.video.play();
      clearTimeout(status);
      this.paint(this.front.video);
      this.part('entry').hidden = true;
      this.part('screen').className = 'on';
      this.part('hud').hidden = false;
      this.part('picture').setAttribute('aria-label', 'Stargrim opening cinematic');
      this.phase = 'film';
      this.playAudio(t);
      if (!this.still) this.standby();
      this.hideHud();
      if (this.page.hidden) return this.hide();
      this.advance();
    } catch (error) {
      clearTimeout(status);
      if (tag === this.epoch) this.problem(error);
    }
  }

  private skip(): void {
    if (this.phase !== 'film' || this.part('skip').hidden) return;
    this.part('skip').blur();
    this.part('skip').hidden = true;
    this.gain(0, 0.035);
    setTimeout(() => {
      if (this.phase === 'film') void this.launch(HIT, false);
    }, 45);
  }

  private toggleSound(): void {
    if (!this.active()) return;
    this.muted = !this.muted;
    this.part('mute').setAttribute('aria-pressed', String(this.muted));
    this.gain(this.muted ? 0 : this.level, 0.045);
    this.reveal();
  }

  /** The title's start: the picture and the score fade, and the page is the game's. */
  private start(): void {
    if (this.phase !== 'title' || this.paused) return;
    this.phase = 'leaving';
    if (this.audio) this.sound.adopt(this.audio);
    this.part('start').hidden = this.part('hud').hidden = true;
    this.shell.classList.remove('inactive');
    clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    this.front.video.pause();
    this.back.video.pause();
    const duration = this.reduced ? 0.1 : 0.62;
    this.gain(0, duration);
    this.part('screen').className = 'exit';
    setTimeout(() => this.finish(true), duration * 1000 + 30);
  }

  /** Lets go of the film, the score, the device and every handler, and hands the page to the game, `begun` where the
   *  title's start was given. */
  private finish(begun: boolean): void {
    if (this.phase === 'done') return;
    this.phase = 'done';
    clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    this.stopAudio();
    for (const { video } of [this.front, this.back]) {
      video.removeAttribute('src');
      video.load();
    }
    for (const [target, name, handler] of this.heard) target.removeEventListener(name, handler);
    this.music = null;
    this.decoding = null;
    this.bus?.disconnect();
    this.bus = null;
    if (!begun) this.audio?.close().catch(() => {});
    this.audio = null;
    this.picture.close();
    this.ended(begun);
  }

  private hide(): void {
    if (!this.active() || this.hiddenAt !== null || !this.audio) return;
    this.hiddenAt = this.audio.currentTime - this.clockOrigin;
    cancelAnimationFrame(this.raf);
    this.front.video.pause();
    this.back.video.pause();
    this.stopAudio();
  }

  private async show(): Promise<void> {
    if (this.paused || !this.active() || this.hiddenAt === null || this.page.hidden || !this.audio) return;
    const t = this.hiddenAt;
    const gone = () => this.paused || this.page.hidden || !this.active() || this.hiddenAt !== t;
    try {
      await this.audio.resume();
      if (gone()) return;
      // A phone's decoder may say it ended after a tab is suspended near its last frame; played as it is, it would
      // start the film over.
      if (!this.still) {
        const place = this.patrol(t);
        this.cycle = place.loops;
        const video = this.front.video;
        if (video.ended || Math.abs(video.currentTime - place.pos) > 0.055) await this.cue(this.front, place.pos);
        if (gone()) return;
        await video.play();
      }
      if (gone()) return;
      this.playAudio(t);
      this.hiddenAt = null;
      this.advance();
    } catch {
      if (!this.active()) return;
      this.part('entry').hidden = false;
      this.part<HTMLButtonElement>('enter').disabled = false;
      this.part('label').textContent = 'Resume';
      this.part('enter').onclick = () => {
        this.part('entry').hidden = true;
        void this.show();
      };
    }
  }

  private key(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const active = this.active();
    if (this.paused && !this.still && active && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      const step = (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 25 : 1);
      this.reviewFrame(Number(this.part<HTMLInputElement>('scrub').value) + step);
      return;
    }
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (event.key === 'Escape' && this.phase === 'film') {
      event.preventDefault();
      return this.skip();
    }
    if (key === 'f' && active) {
      event.preventDefault();
      return void this.fullscreen();
    }
    if (key === 'p' && active) {
      event.preventDefault();
      return this.togglePause();
    }
    if (key === 'm' && active) {
      event.preventDefault();
      return this.toggleSound();
    }
    if (event.key === 'Tab' && active) this.reveal();
    if (event.key === 'Enter' || event.key === ' ') {
      if ((event.target as Element | null)?.tagName === 'BUTTON') return;
      event.preventDefault();
      if (this.paused && active) this.togglePause();
      else if (this.phase === 'gate') this.part('enter').click();
      else if (this.phase === 'title') this.start();
      else this.reveal();
    }
  }
}

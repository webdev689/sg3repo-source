// The sound board's player: the game's own score, on the page's speakers, told a scene as it happens or one sound by
// itself. Each play is a new score over recordings read once, so nothing of the last one carries over.
import { ART, type ArtName } from '../../../client/src/platform/art.ts';
import type { LoadAudio } from '../../../client/src/page/audioBank.ts';
import { PanelSound, type PanelCue } from '../../../client/src/page/panelSound.ts';
import { Score, type ScoreAudio } from '../../../client/src/page/score.ts';
import { UtilitySound } from '../../../client/src/page/utilitySound.ts';
import { desired } from '../../../client/src/platform/directions.ts';
import { defaultVolume } from '../../../client/src/platform/preferences.ts';
import { MUSIC, SOUNDS } from '../../../client/src/platform/soundSheet.ts';
import { asked, MOMENTS } from '../moments.ts';
import { saidIn, tell, type Said } from '../tell.ts';
import { takesIn, type Kind, type Option } from './choices.ts';

/** One play: its score, and the gain all it sounds goes through. */
interface Run {
  readonly score: Score;
  readonly audio: ScoreAudio;
  readonly out: GainNode;
  readonly sources: Set<AudioBufferSourceNode>;
  timer?: ReturnType<typeof setInterval>;
}

/** The sounds heard only within a scene of the game, and the scene. */
const WITHIN: Readonly<Record<string, string>> = { panthers: 'siege', strafe: 'siege', survey: 'survey' };
/** The recorders' sounds whose word in a script is not their name. */
const WORDS: Readonly<Record<string, string>> = { gun: 'shot', hurt: 'pain' };
const LEAD = 0.12;
/** The seconds from one take of a sound to its next, played by itself. */
const APART = 1.8;
/** The bytes a text in base 64 holds. */
const unpacked = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer;
const turn = () => new Promise((done) => setTimeout(done, 0));

export class Stage {
  /** How many sounds are read, and how many were asked for. */
  read = 0;
  wanted = 0;
  /** What did not load, until it does. */
  readonly failed = new Set<ArtName>();
  private busy = 0;
  private audio: AudioContext | null = null;
  private run: Run | null = null;
  private ticket = 0;
  private meter: AnalyserNode | null = null;
  private readonly files = new Map<ArtName, Promise<ArrayBuffer>>();
  private readonly decoded = new Map<string, Promise<AudioBuffer>>();
  private readonly fileOf: (name: ArtName) => string;

  /** `fileOf` gives a recording's address beside the page. */
  constructor(fileOf: (name: ArtName) => string) {
    this.fileOf = fileOf;
  }

  private track<Made>(work: Promise<Made>): Promise<Made> {
    this.busy++;
    return work.finally(() => this.busy--);
  }

  private readonly load: LoadAudio = (name) => {
    let file = this.files.get(name);
    if (!file) {
      this.wanted++;
      const from = this.fileOf(name);
      file = fetch(from).then(async (answer) => {
        if (!answer.ok) throw Error(`${name} did not load (${answer.status})`);
        const bytes = from.endsWith('.txt') ? unpacked(await answer.text()) : await answer.arrayBuffer();
        this.failed.delete(name);
        this.read++;
        return bytes;
      });
      this.files.set(name, file);
      file.catch(() => {
        this.failed.add(name);
        this.files.delete(name);
      });
    }
    // A decode takes the bytes it is given, so each gets its own copy.
    return this.track(file.then((bytes) => bytes.slice(0)));
  };

  /** Decodes `bytes` once, however many scores ask: the same recording has the same length and the same samples. */
  private decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
    const view = new Uint8Array(bytes);
    const step = Math.max(1, Math.floor(view.length / 4096));
    let mark = 7;
    for (let index = 0; index < view.length; index += step) mark = (Math.imul(mark, 31) + view[index]!) | 0;
    const key = `${view.length}:${mark}`;
    let made = this.decoded.get(key);
    if (!made) {
      made = this.audio!.decodeAudioData(bytes);
      this.decoded.set(key, made);
      made.catch(() => this.decoded.delete(key));
    }
    return this.track(made);
  }

  /** Waits until nothing asked for is still being read, and all that waited on it has run. */
  private async settle(): Promise<void> {
    for (let still = 0; still < 2; still = this.busy ? 0 : still + 1) await turn();
  }

  /** A new score, silent until `out` is turned up. */
  private open(): Run {
    const real = this.audio!;
    const out = real.createGain();
    out.gain.value = 0;
    out.connect(this.meter!);
    const sources = new Set<AudioBufferSourceNode>();
    // The page's one context, but each score is heard through its own gain and never stops the clock for the next.
    const own: Partial<Record<string | symbol, unknown>> = {
      destination: out,
      decodeAudioData: (bytes: ArrayBuffer) => this.decode(bytes),
      createBufferSource: () => {
        const source = real.createBufferSource();
        sources.add(source);
        return source;
      },
      suspend: () => Promise.resolve(),
      close: () => Promise.resolve(),
    };
    const audio = new Proxy(real, {
      get(target, key) {
        if (key in own) return own[key];
        const value: unknown = Reflect.get(target, key, target);
        return typeof value === 'function' ? (value.bind(target) as unknown) : value;
      },
    }) as ScoreAudio;
    const score = new Score(this.load);
    score.unlock(audio);
    score.volume(defaultVolume, 1, {});
    return { score, audio, out, sources };
  }

  private close(run: Run): void {
    clearInterval(run.timer);
    const now = this.audio!.currentTime;
    run.out.gain.setTargetAtTime(0, now, 0.015);
    setTimeout(() => {
      for (const source of run.sources) {
        try {
          source.stop();
        } catch {
          // One that never started has nothing to stop.
        }
      }
      run.out.disconnect();
    }, 120);
  }

  stop(): void {
    this.ticket++;
    if (this.run) this.close(this.run);
    this.run = null;
  }

  /** Wakes the speakers, which a page may do only as it is pressed, and gives a fresh score with all it needs read. */
  private async fresh(): Promise<Run | null> {
    this.stop();
    const mine = this.ticket;
    if (!this.audio) {
      this.audio = new AudioContext({ sampleRate: 48_000 });
      this.meter = this.audio.createAnalyser();
      this.meter.fftSize = 2048;
      this.meter.connect(this.audio.destination);
    }
    const awake = this.audio.resume();
    const run = this.open();
    await awake;
    await run.score.ready();
    await this.settle();
    if (mine === this.ticket) return (this.run = run);
    this.close(run);
    return null;
  }

  /** Reads all a scene will ask for, by telling a silent score of each thing in it once. */
  private async rehearse(said: readonly (readonly [number, Said])[]): Promise<void> {
    const run = this.open();
    const told = new Set<string>();
    for (const [, command] of said) {
      if (command.kind !== 'cue' && command.kind !== 'fx' && command.kind !== 'blurb' && command.kind !== 'aftermath')
        continue;
      const key = command.kind === 'fx' ? command.voice : JSON.stringify(command);
      if (told.has(key)) continue;
      told.add(key);
      tell(run.score, run.audio, command);
      if (command.kind !== 'fx') await this.settle();
    }
    await this.settle();
    this.close(run);
  }

  /** Plays the moment `name`; `begun` is called as its first second starts and `over` as it ends by itself. */
  async play(name: string, begun: () => void, over: () => void): Promise<void> {
    const run = await this.fresh();
    if (!run) return;
    const moment = MOMENTS[name]!;
    const said = [...saidIn(moment)].sort(([one], [two]) => one - two);
    await this.rehearse(said);
    if (this.run === run) this.start(run, said, moment.seconds, begun, over);
  }

  private start(
    run: Run,
    said: readonly (readonly [number, Said])[],
    seconds: number,
    begun: () => void,
    over: () => void,
  ): void {
    const audio = this.audio!;
    const from = audio.currentTime + LEAD;
    let next = 0;
    run.out.gain.setValueAtTime(1, audio.currentTime);
    run.timer = setInterval(() => {
      const now = audio.currentTime - from;
      for (; next < said.length && said[next]![0] <= now; next++) tell(run.score, run.audio, said[next]![1]);
      if (now < seconds) return;
      this.stop();
      over();
    }, 8);
    begun();
  }

  /** Plays one line of the sheet by itself. */
  async solo(kind: Kind, name: string, begun: () => void, over: () => void): Promise<void> {
    if (kind === 'sounds' && WITHIN[name]) return this.play(WITHIN[name], begun, over);
    const run = await this.fresh();
    if (!run) return;
    if (kind === 'sounds' && /^(?:menu\.|court\.(?:buy|refuse)$)/.test(name)) {
      run.out.gain.value = 1;
      new PanelSound(() => run.audio as unknown as AudioContext, this.load).play(name as PanelCue, defaultVolume);
      begun();
      return void setTimeout(() => this.run === run && over(), 1200);
    }
    if (kind === 'sounds' && name.startsWith('utility.')) return this.tool(run, name.slice(8), begun, over);
    const [said, seconds] = this.alone(kind, name);
    await this.rehearse(said);
    if (this.run === run) this.start(run, said, seconds, begun, over);
  }

  private alone(kind: Kind, name: string): [[number, Said][], number] {
    if (kind === 'recorded') {
      const script = `*${WORDS[name] ?? name}*`;
      const line = {
        speaker: 'Iles',
        channel: 'recording',
        text: '',
        script,
        duration: desired(script, 'Four'),
      } as const;
      return [[[0, { kind: 'blurb', line }]], line.duration + 0.4];
    }
    if (kind === 'music') return [[[0, { kind: 'cue', name }]], 30];
    if (kind === 'rooms') {
      MUSIC['only the room'] = { use: '', room: name, plays: 'room' };
      return [[[0, { kind: 'cue', name: 'only the room' }]], 12];
    }
    if (name === 'soldierFall') {
      const { takes = [0] } = SOUNDS[name]!;
      const falls = [...takes.keys()].map((take): [number, Said] => [
        0.1 + take * APART,
        { kind: 'aftermath', cue: { actor: take, take: 'chest', direction: 0, at: [0, -5], gain: 0.56 } },
      ]);
      return [[[0, { kind: 'aftermath', cue: 'prepare' }], ...falls], takes.length * APART + 2];
    }
    // Each of its takes, one after another.
    const { takes = [0], gap = 0 } = SOUNDS[name]!;
    const apart = Math.max(APART, gap + 0.3);
    return [
      [...takes.keys()].map((take) => [take * apart, { kind: 'fx', voice: asked(name), pan: 0 }]),
      takes.length * apart + 3,
    ];
  }

  /** The repair tool runs for two seconds and stops; the crate's sounds play once. */
  private async tool(run: Run, name: string, begun: () => void, over: () => void): Promise<void> {
    const tool = new UtilitySound(run.audio, { dry: run.out }, this.load);
    const motor = name === 'start' || name === 'stop';
    await tool.prepare(motor ? 'repairTool' : 'ammoCrate');
    if (this.run !== run) return;
    run.out.gain.value = defaultVolume;
    begun();
    await tool.trigger(motor ? 'start' : (name as 'unclip' | 'supply' | 'ready'));
    if (motor) setTimeout(() => this.run === run && void tool.trigger('stop'), 2000);
    setTimeout(() => this.run === run && over(), motor ? 3200 : 2500);
  }

  /** How loud the speakers are now, from 0 at -50 dB to 1 at -10. */
  level(): number {
    if (!this.meter || !this.run) return 0;
    const wave = new Float32Array(this.meter.fftSize);
    this.meter.getFloatTimeDomainData(wave);
    const power = wave.reduce((sum, value) => sum + value * value, 0) / wave.length;
    return Math.max(0, Math.min(1, (10 * Math.log10(power + 1e-9) + 50) / 40));
  }
}

/** Has the board's recordings beside the game's, by the names its options give them: files with no hash. */
export function register(options: readonly Option[]): void {
  for (const { id, file } of options.flatMap(takesIn))
    (ART as Record<string, unknown>)[`freesound/${id}`] = [file, '', 0];
}

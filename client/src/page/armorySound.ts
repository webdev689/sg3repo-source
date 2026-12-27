// The authoring kit schedules a sequence of mono 24 kHz takes for each gun and blade action.
import { ART, type ArtName } from '../platform/art.ts';
import type { LoadAudio, Sample } from './audioBank.ts';
import { shortly } from './scoreMixer.ts';

type Note = [id: string, ms: number, gain: number, rate: number, pan?: number];
type Index = { takes: Record<string, [number, number]>; events: Record<string, Note[]> };
type Emit = (sample: Sample, when: number, pan: number) => void;

export function armoryEvent(name: string) {
  return /^(?:(?:fire|reload)[A-Z][a-z]+[01]|blade[A-Z]\w+(?:Crimson|Jovian|Saturnian|Dorset))$/.test(name);
}

/** The owner's Freesound picks, by the part of a Dorset gun or a blade each plays for. A magazine's own two knocks
 *  cover the takes that filled the gap beside it, so those rest. */
const PARTS: Readonly<Record<string, string>> = {
  release: 'reload.magOut',
  clear: '',
  insert: '',
  seat: 'reload.magIn',
  return: 'reload.bolt',
  cycle: 'reload.bolt',
};
const REVOLVER: Readonly<Record<string, string>> = { brass: 'reload.brass', loader: 'reload.loader' };
const BLADE: Readonly<Record<string, string>> = {
  draw: 'blade.draw',
  charge: 'blade.hum',
  sheathe: 'blade.sheathe',
  shard: 'blade.impact',
};
/** The pick that plays in place of the take `id`: none if it has none, '' if the take rests. */
export function pickFor(id: string): ArtName | '' | undefined {
  const [, gun, part = ''] = /^(Sentry|Barrage|Longwatch|Breacher|Marshal)(?:-(\w+))?$/.exec(id) ?? [];
  const blade = /^([a-z]+)(?:Crimson|Jovian|Saturnian|Dorset)$/.exec(id)?.[1] ?? '';
  const pick = gun ? (part ? (gun === 'Marshal' ? REVOLVER : PARTS)[part] : 'shot.' + gun) : BLADE[blade];
  if (!pick) return pick as '' | undefined;
  return Object.hasOwn(ART, 'freesound/' + pick) ? (`freesound/${pick}` as ArtName) : undefined;
}

const RATE = 24_000;
/** How long a pick that failed is left before a shot asks for it again. */
const AGAIN_MS = 10_000;
/** Where the whistle in each maker's heavy strike stands 0.14 s in, Hz; it falls at one rate in all four. */
const WHISTLE: Readonly<Record<string, number>> = { Crimson: 398, Jovian: 445, Saturnian: 539, Dorset: 352 };
/** The heavy strike `id` without the ring and the falling whistle of its wind-up, which the owner heard as weird: a
 *  notch follows each until the blow lands, and the swing's air and body stay. */
export function unwhistled(id: string, pcm: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const from = WHISTLE[id.slice('heavy'.length)];
  if (!from) return pcm;
  const whistle = (time: number) => from * Math.exp(-4.1 * (time - 0.14));
  let wave = pcm;
  for (const pitch of [whistle, whistle, () => 562]) {
    let [heard, older, played, elder] = [0, 0, 0, 0];
    wave = wave.map((x, index) => {
      const time = index / RATE;
      const turn = (2 * Math.PI * Math.min(900, pitch(time))) / RATE;
      const [wide, bend] = [Math.sin(turn) / 2.4, -2 * Math.cos(turn)];
      const y = (x + bend * heard + older - bend * played - (1 - wide) * elder) / (1 + wide);
      [older, heard, elder, played] = [heard, x, played, y];
      const blow = Math.max(0, Math.min(1, (time - 0.31) / 0.06));
      return y * (1 - blow) + x * blow;
    });
  }
  return wave;
}

export class ArmorySound {
  private pending?: Promise<void> | undefined;
  private sheet?: { data: DataView; index: Index };
  private readonly decoded = new Map<string, AudioBuffer>();
  private readonly picked = new Map<ArtName, AudioBuffer>();
  /** The picks on their way, which every shot until they are in waits on, rather than asking again. */
  private readonly coming = new Map<ArtName, Promise<void>>();
  /** Fetches the kit's sheet, and once there is a clock to decode them, the picks, before the first shot. */
  prepare(load: LoadAudio, audio?: Pick<BaseAudioContext, 'decodeAudioData'> | null) {
    this.pending ??= load('mission/arms/cues')
      .then((bytes) => {
        const end = 4 + new DataView(bytes).getUint32(0, true);
        const index = JSON.parse(new TextDecoder().decode(bytes.slice(4, end))) as Index;
        this.sheet = { data: new DataView(bytes, end), index };
      })
      .catch((cause: unknown) => {
        this.pending = undefined;
        throw cause;
      });
    if (!audio) return this.pending;
    return this.pending.then(() => this.warm(audio, load, Object.keys(this.sheet!.index.takes)));
  }

  /** Decodes the picks of `takes` not heard yet. One that fails leaves the kit's own take, and is asked for again after
   *  a while, not at each shot until then. */
  private async warm(audio: Pick<BaseAudioContext, 'decodeAudioData'>, load: LoadAudio, takes: readonly string[]) {
    const cold = new Set(takes.map(pickFor).filter((pick) => pick && !this.picked.has(pick)) as ArtName[]);
    const fetched = async (pick: ArtName) => {
      const buffer = await load(pick)
        .then((bytes) => audio.decodeAudioData(bytes))
        .catch(() => undefined);
      if (!buffer) return void setTimeout(() => this.coming.delete(pick), AGAIN_MS);
      this.picked.set(pick, buffer);
      this.coming.delete(pick);
    };
    await Promise.all(
      [...cold].map((pick) => {
        const coming = this.coming.get(pick) ?? fetched(pick);
        this.coming.set(pick, coming);
        return coming;
      }),
    );
  }

  private take(audio: BaseAudioContext, id: string): AudioBuffer {
    const known = this.decoded.get(id);
    if (known) return known;
    const { data, index } = this.sheet!;
    const [first, count] = index.takes[id]!;
    const buffer = audio.createBuffer(1, count, RATE);
    const pcm = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) pcm[i] = data.getInt16(2 * (first + i), true) / 32768;
    pcm.set(unwhistled(id, pcm));
    this.decoded.set(id, buffer);
    return buffer;
  }

  /** Lays the takes of the event `name` from `t` on. At `pace` times a reload's stock speed they come closer together,
   *  and each keeps its pitch. */
  async play(
    audio: BaseAudioContext,
    load: LoadAudio,
    name: string,
    t: number,
    pan: number,
    current: () => boolean,
    emit: Emit,
    pace = 1,
  ) {
    if (!this.sheet) await this.prepare(load);
    const notes = (this.sheet!.index.events[name] ?? []).filter(([id]) => pickFor(id) !== '');
    const picks = notes.map(([id]) => pickFor(id));
    if (picks.some((pick) => pick && !this.picked.has(pick))) {
      const takes = notes.map(([id]) => id);
      const warm = this.warm(audio, load, takes);
      // A pick that is late leaves this shot the kit's own take. An offline clock stands still, so there none is late.
      await ('startRendering' in audio ? warm : shortly(warm));
    }
    if (!current() || audio.currentTime - t > 0.12) return;
    const start = Math.max(t, audio.currentTime + 0.002);
    for (const [index, [id, delay, gain, rate, offset = 0]] of notes.entries()) {
      // A pick plays at its own pitch, as the owner heard it.
      const pick = this.picked.get(picks[index] as ArtName);
      const sample = pick ? { buffer: pick, gain, rate: 1 } : { buffer: this.take(audio, id), gain, rate };
      emit(sample, start + (delay * 0.001) / pace, Math.max(-1, Math.min(1, pan + offset)));
    }
  }
}

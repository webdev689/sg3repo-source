// The authoring kit schedules a sequence of mono 24 kHz takes for each gun and blade action.
import type { LoadAudio, Sample } from './audioBank.ts';

type Note = [id: string, ms: number, gain: number, rate: number, pan?: number];
type Index = { takes: Record<string, [number, number]>; events: Record<string, Note[]> };
type Emit = (sample: Sample, when: number, pan: number) => void;

export function armoryEvent(name: string) {
  return /^(?:(?:fire|reload)[A-Z][a-z]+[01]|blade[A-Z]\w+(?:Crimson|Jovian|Saturnian|Dorset))$/.test(name);
}

export class ArmorySound {
  private pending?: Promise<void> | undefined;
  private sheet?: { data: DataView; index: Index };
  private readonly decoded = new Map<string, AudioBuffer>();
  prepare(load: LoadAudio) {
    return (this.pending ??= load('mission/arms/cues')
      .then((bytes) => {
        const end = 4 + new DataView(bytes).getUint32(0, true);
        const index = JSON.parse(new TextDecoder().decode(bytes.slice(4, end))) as Index;
        this.sheet = { data: new DataView(bytes, end), index };
      })
      .catch((cause: unknown) => {
        this.pending = undefined;
        throw cause;
      }));
  }

  async play(
    audio: BaseAudioContext,
    load: LoadAudio,
    name: string,
    t: number,
    pan: number,
    current: () => boolean,
    emit: Emit,
  ) {
    if (!this.sheet) await this.prepare(load);
    if (!current() || audio.currentTime - t > 0.12) return;
    const { data, index } = this.sheet!;
    const start = Math.max(t, audio.currentTime + 0.002);
    for (const [id, delay, gain, rate, offset = 0] of index.events[name] ?? []) {
      let buffer = this.decoded.get(id);
      if (!buffer) {
        const [first, count] = index.takes[id]!;
        buffer = audio.createBuffer(1, count, 24000);
        const pcm = buffer.getChannelData(0);
        for (let i = 0; i < count; i++) pcm[i] = data.getInt16(2 * (first + i), true) / 32768;
        this.decoded.set(id, buffer);
      }
      emit({ buffer, gain, rate }, start + delay * 0.001, Math.max(-1, Math.min(1, pan + offset)));
    }
  }
}

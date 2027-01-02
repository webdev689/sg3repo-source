// One immutable, hash-checked download for the score, the field tools and the menu's separate context.
// Only the selected clip is copied. The decoder takes ownership of its input.
import { ART } from '../platform/art.ts';
import { selected } from '../platform/soundSheet.ts';
import type { LoadAudio } from './audioBank.ts';

type Bank = (name: string) => ArrayBuffer;
const banks = new WeakMap<LoadAudio, { read: Promise<Bank>; retry: number; wait: number }>();

function unpack(bytes: ArrayBuffer): Bank {
  if (bytes.byteLength !== ART['sfx-01/bank'][2]) throw Error('Incomplete SFX bank');
  const length = new DataView(bytes).getUint32(0, true);
  const start = length + 4;
  if (!length || start >= bytes.byteLength) throw Error('Invalid SFX index');
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length))) as {
    version: number;
    cues: Record<string, [number, number]>;
  };
  if (index.version !== 1 || !index.cues) throw Error('Unknown SFX bank');
  const ranges = new Map<number, number>();
  for (const pair of Object.values(index.cues)) {
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isSafeInteger)) throw Error('Invalid SFX span');
    const [offset, size] = pair;
    if (size <= 0 || (ranges.get(offset) ?? size) !== size) throw Error('Invalid SFX size');
    ranges.set(offset, size);
  }
  let cursor = 0;
  for (const [offset, size] of [...ranges].sort(([left], [right]) => left - right)) {
    if (offset !== cursor) throw Error('Overlapping or missing SFX data');
    cursor += size;
  }
  if (start + cursor !== bytes.byteLength) throw Error('Truncated SFX data');
  return (name) => {
    if (!Object.hasOwn(index.cues, name)) throw Error('Missing SFX cue ' + name);
    const [offset, size] = index.cues[name]!;
    return bytes.slice(start + offset, start + offset + size);
  };
}

const origins = new WeakMap<LoadAudio, LoadAudio>();
export function primeSfx(early: LoadAudio, load: LoadAudio): void {
  origins.set(early, load);
  void sfxBank(load).catch(() => undefined);
}
export function sfxBank(source: LoadAudio): Promise<Bank> {
  const load = origins.get(source) ?? source;
  const cached = banks.get(load);
  if (cached && Date.now() < cached.retry) return cached.read;
  const wait = cached ? Math.min(cached.wait * 2, 300_000) : 5000;
  const entry = { read: load('sfx-01/bank').then(unpack), retry: Infinity, wait };
  banks.set(load, entry);
  // A missing pack must not start a request per sound, nor a poor link spend 6 MB every few seconds. The old
  // recordings remain playable.
  void entry.read.catch(() => {
    entry.retry = Date.now() + wait;
  });
  return entry.read;
}

/** Whether the bank is in hand, asking for it if not. Its download is never waited for: 6 MB take a slow phone half a
 *  minute, and a sound waiting on them would be missed. */
export const sfxHere = (load: LoadAudio): Promise<boolean> =>
  Promise.race([
    sfxBank(load).then(
      () => true,
      () => false,
    ),
    new Promise<boolean>((resolve) => setTimeout(resolve, 0, false)),
  ]);

export async function sfxBytes(load: LoadAudio, name: string): Promise<ArrayBuffer> {
  return (await sfxBank(load))(name);
}

async function decodeSfx(audio: Pick<BaseAudioContext, 'decodeAudioData'>, load: LoadAudio, name: string) {
  if (!selected(name)) throw Error('No selected take for ' + name);
  return { buffer: await audio.decodeAudioData(await sfxBytes(load, name)), approved: true as const, gain: 1 };
}

// Menus and field tools decode in their own contexts. Reuse an older clip while the bank downloads or is offline,
// but let the next action try the selected one again after the shared bank's retry delay.
export function localTakes() {
  type Clip = { buffer: AudioBuffer; gain: number; approved?: boolean };
  const active = new Map<string, Promise<Clip>>();
  const old = new Map<string, AudioBuffer>();
  return (
    audio: Pick<BaseAudioContext, 'decodeAudioData'>,
    load: LoadAudio,
    name: string,
    fallback: () => Promise<AudioBuffer>,
  ) => {
    const ready = active.get(name);
    if (ready) return ready;
    const chosen = async () => {
      if (!(await sfxHere(load))) throw Error('The SFX bank is not in hand');
      return decodeSfx(audio, load, name);
    };
    const task = chosen().then(
      (clip) => {
        old.delete(name);
        return clip;
      },
      async () => {
        try {
          const buffer = old.get(name) ?? (await fallback());
          old.set(name, buffer);
          return { buffer, gain: 1 };
        } finally {
          active.delete(name);
        }
      },
    );
    active.set(name, task);
    return task;
  };
}

// What a called vehicle's running gear sounds like where no recording has it alone: a belt's shoes slapping the ground,
// a turret's electric drive, and bent panels rattling. Each is made once and played round and round
// (`page/heldSound.ts`), as fast and as loud as the thing itself goes.
import type { Sample } from './audioBank.ts';
import { Wobble } from './scoreTables.ts';

const RATE = 24_000;
const TURN = 2 * Math.PI;

/** Seconds round, and what is written into them. */
type Loop = readonly [seconds: number, write: (to: Float32Array, between: (a: number, b: number) => number) => void];

const LOOPS: Readonly<Record<string, Loop>> = {
  // Twelve shoes a second at the loop's own speed. Each slaps the ground, and its pin ticks.
  'called.belt': [
    2,
    (to, between) => {
      const shoes = 24;
      for (let shoe = 0; shoe < shoes; shoe++) {
        const first = Math.floor((shoe + between(-0.1, 0.1)) * (to.length / shoes) + to.length);
        const [push, pin] = [between(0.62, 1), between(1500, 2300)];
        let dull = 0;
        for (let i = 0; i < 1700; i++) {
          const t = i / RATE;
          dull += 0.3 * (between(-1, 1) - dull);
          const slap = dull * 1.2 * Math.exp(-t * 92) + 0.5 * Math.sin(t * TURN * 108) * Math.exp(-t * 70);
          const tick = 0.13 * Math.sin(t * TURN * pin) * Math.exp(-t * 160);
          to[(first + i) % to.length]! += push * (slap + tick) * Math.min(1, i / 16);
        }
      }
    },
  ],
  // The hum of its motor and the teeth of its ring, as they sound flat out. Whole turns of both fit the loop.
  'called.servo': [
    1,
    (to) => {
      for (let i = 0; i < to.length; i++) {
        const t = i / RATE;
        let hum = 0;
        for (let part = 1; part <= 6; part++) hum += Math.sin(t * TURN * 500 * part) / part;
        to[i] = 0.32 * hum + 0.3 * Math.asin(Math.sin(t * TURN * 1850));
      }
    },
  ],
  // Loose fasteners knock in pairs, never evenly.
  'called.rattle': [
    6.71,
    (to, between) => {
      for (let pair = 0; pair < 58; pair++) {
        const first = Math.floor(between(0, to.length));
        const [turn, late] = [(between(340, 854) * TURN) / RATE, Math.floor(between(0.013, 0.044) * RATE)];
        const dies = between(0.992, 0.997);
        for (let i = 0, loud = between(0.27, 1) ** 2; i < 1900; i++, loud *= dies) {
          const ring = 0.51 * Math.sin(i * turn) + 0.16 * Math.sin(i * turn * 2.509) + between(-0.56, 0.56);
          const knock = loud * Math.min(1, i / 12) * ring;
          to[(first + i) % to.length]! += knock;
          to[(first + i + late) % to.length]! += 0.43 * knock;
        }
      }
    },
  ],
};

const made = new Map<string, Sample>();

/** The loop of the sheet's line `voice`, if code makes it. */
export function builtLoop(audio: Pick<BaseAudioContext, 'createBuffer'>, voice: string): Sample | undefined {
  const known = made.get(voice);
  if (known) return known;
  const loop = Object.hasOwn(LOOPS, voice) ? LOOPS[voice] : undefined;
  if (!loop) return undefined;
  const [seconds, write] = loop;
  const wobble = new Wobble();
  const buffer = audio.createBuffer(1, Math.round(seconds * RATE), RATE);
  write(buffer.getChannelData(0), (a, b) => a + wobble.next() * (b - a));
  const sample = { buffer, gain: 1, rate: 1 };
  made.set(voice, sample);
  return sample;
}

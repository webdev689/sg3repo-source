// The air of the planet a mission is on, made up as it goes: its wind, its weather and its water as they come and go
// where the player stands, and what is heard now and then far off. Every planet has its own mix of its ground's, and
// its own voices for what lives there.
import { boltAt, flash, galeRate, stormWave, weatherAt } from '../mission/operations/front.ts';
import { inShelter, type World } from '../mission/operations/world.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { Ground } from '../platform/planetMusic.ts';
import type { HeldSound } from '../platform/strikeSounds.ts';
import type { MissionState } from '../rules/mission.ts';
import { brokenOff } from './runClock.ts';

export type AirRun = Pick<MissionState, 't' | 'p' | 'dead' | 'paused'> & { readonly world?: World };

/** What goes on all the time: how loud between two fronts of weather and in the middle of one, how fast it runs, how
 *  far the gusts move it, as a share, and the pitch it is muffled over, Hz: what hisses on and on is static to the
 *  player. */
type Bed = readonly [voice: string, clear: number, front: number, rate: number, gusts: number, cut?: number];
// prettier-ignore
const BEDS: Readonly<Record<Ground, readonly Bed[]>> = {
  spore: [['air.gale', 0.11, 0.43, 1, 0.9], ['air.insects', 0.35, 0.04, 1, 0.3, 3450], ['air.rain', 0, 0.6, 1, 0.2, 700]],
  frost: [['air.gale', 0.16, 0.71, 1.12, 0.8]],
  cinder: [['air.lava', 0.53, 0.45, 1, 0.25], ['air.gale', 0.12, 0.6, 0.72, 0.6], ['air.embers', 0.09, 0.38, 1, 0.4, 2700]],
  ocean: [['air.surf', 0.55, 0.85, 1, 0.2], ['air.gale', 0.14, 0.5, 1, 0.9], ['air.rain', 0, 0.55, 1, 0.2, 700]],
  desert: [['air.gale', 0.15, 0.76, 0.9, 0.9]],
  crystal: [['air.gale', 0.1, 0.49, 1.3, 0.8]],
  storm: [['air.gale', 0.25, 0.77, 0.92, 0.75], ['air.rain', 0.07, 0.6, 0.94, 0.3, 700]],
};

/** The local air beneath the weather. The front carries the sound of moving ice and storm towers,
 *  but covers the canopy and the shore. The two cutoffs keep the wind from turning into a wash of hiss. */
type Land = readonly [clear: number, front: number, openHz: number, coveredHz: number];
const LAND: Readonly<Record<Ground, Land>> = {
  spore: [0.4, 0.17, 4900, 1700],
  frost: [0.425, 0.5, 4550, 2300],
  cinder: [0.48, 0.38, 4300, 1900],
  ocean: [0.4, 0.31, 4350, 1950],
  desert: [0.445, 0.425, 3500, 1250],
  crystal: [0.435, 0.39, 5300, 2600],
  storm: [0.37, 0.46, 3800, 1850],
};

/** What is heard now and then: the seconds from one to the next, least and most, and how far off, metres. `clear` is
 *  heard only out of the weather. */
interface Call {
  readonly voice: string;
  readonly gap: readonly [number, number];
  readonly far: readonly [number, number];
  readonly clear?: true;
}
// prettier-ignore
const CALLS: Readonly<Record<Ground, readonly Call[]>> = {
  spore: [{ voice: 'air.beast', gap: [24, 60], far: [60, 140], clear: true }, { voice: 'air.chirp', gap: [7, 22], far: [18, 60], clear: true }],
  frost: [{ voice: 'air.ice', gap: [14, 42], far: [40, 130] }, { voice: 'air.gust', gap: [12, 34], far: [20, 50] }],
  cinder: [{ voice: 'air.eruption', gap: [22, 60], far: [70, 140] }, { voice: 'air.rocks', gap: [18, 50], far: [40, 110] }],
  ocean: [{ voice: 'air.deep', gap: [26, 70], far: [60, 140] }, { voice: 'air.chirp', gap: [10, 34], far: [30, 90], clear: true }],
  desert: [{ voice: 'air.gust', gap: [12, 36], far: [20, 60] }, { voice: 'air.rocks', gap: [30, 80], far: [60, 140] }, { voice: 'air.beast', gap: [40, 100], far: [90, 180], clear: true }],
  crystal: [{ voice: 'air.sing', gap: [9, 28], far: [20, 80] }, { voice: 'air.ice', gap: [30, 80], far: [50, 130] }],
  storm: [{ voice: 'air.gust', gap: [8, 24], far: [15, 50] }, { voice: 'air.rocks', gap: [40, 100], far: [60, 140] }],
};
const SINGS = ['air.singLow', 'air.singMid', 'air.singHigh'] as const;
/** How far off the lightning strikes, metres, and how fast its thunder comes. */
const STRIKES = [230, 700] as const;
const THUNDER = 340;

/** A number from 0 to 1 that `seed` and `nth` always give. */
function drawn(seed: number, nth: number): number {
  const mixed = Math.imul(seed ^ Math.imul(nth + 1, 0x9e3779b1), 0x85ebca6b);
  return ((Math.imul(mixed ^ (mixed >>> 15), 0xc2b2ae35) ^ (mixed >>> 7)) >>> 0) / 2 ** 32;
}
const between = ([least, most]: readonly [number, number], share: number) => least + (most - least) * share;
/** The planet's own number, by its name. */
const nameOf = (id: string) => [...id].reduce((sum, letter) => Math.imul(sum, 31) + letter.charCodeAt(0), 7);

/** How hard it blows now, from 0 to 1: long swells with short gusts on them, never the same twice. */
export function gustAt(seed: number, t: number): number {
  const [slow, mid, fast] = [0, 1, 2].map((nth) => drawn(seed, nth) * 6.28);
  const swell = Math.sin(t * 0.11 + slow!) + 0.6 * Math.sin(t * 0.283 + mid!),
    gust = Math.max(0, Math.sin(t * 0.71 + fast!)) ** 3;
  return Math.max(0, Math.min(1, 0.42 + 0.22 * swell + 0.35 * gust));
}
/** How much of the weather is over the player, from 0 to 1, as the sky they see has it. */
export const frontOf = ({ t, p, world }: AirRun) => weatherAt(stormWave(world!.sky, t), p.x, p.z);

/** What goes on in the air where the player stands. */
export function airOf(run: AirRun): HeldSound[] {
  const { world, t, p } = run;
  if (!world) return [];
  const wind = stormWave(world.sky, t),
    front = weatherAt(wind, p.x, p.z),
    gust = gustAt(world.sky, t),
    own = nameOf(world.id),
    direction = Math.atan2(wind[0], -wind[1]) - p.yaw;
  const sounds: HeldSound[] = BEDS[world.ground].map(([voice, clear, full, rate, gusts, cut], nth) => {
    // The wind can cross the whole field of hearing. Water, wildlife and fire remain at their own bearing.
    const pan =
      voice === 'air.gale'
        ? 0.35 * Math.sin(direction)
        : voice === 'air.rain'
          ? 0.08 * Math.sin(direction)
          : 0.23 * Math.sin(drawn(own, 27 + nth) * 6.283 - p.yaw);
    const share = 0.75 + 0.5 * drawn(own, nth),
      blown = 1 - gusts + 2 * gusts * gust;
    return {
      ...{ id: voice, voice, pan, ...(cut && { cut }) },
      gain: (clear + (full - clear) * front) * share * blown,
      rate: rate * (0.92 + 0.16 * drawn(own, nth + 9)) * (1 + 0.12 * gusts * (gust - 0.5)),
    };
  });
  const [clear, full, openHz, coveredHz] = LAND[world.ground];
  // Long swells and patches across the wind make a walk sound different from waiting in place.
  const across = (wind[0] * p.z - wind[1] * p.x) / 34 + drawn(own, 33) * 6.283,
    swell = Math.sin(t * (0.13 + 0.055 * drawn(world.sky, 34)) + across),
    level = (0.9 + 0.2 * drawn(own, 35)) * (1 + 0.2 * swell + 0.1 * (gust - 0.5)),
    voice = 'air.land.' + world.ground;
  sounds.push({
    id: voice,
    voice,
    gain: (clear + (full - clear) * front) * level,
    // Retain the recording's stereo width, leaving the stronger directions to the local calls.
    pan: 0.11 * Math.sin(across - p.yaw),
    rate: (0.94 + 0.12 * drawn(own, 36)) * (1 + 0.008 * swell),
    cut: openHz + (coveredHz - openHz) * front,
  });
  // The entrance stays open. Crossfade the planet's own loops as the
  // listener descends past the lintel, leaving the sound on the roof alone.
  const b = world.pump;
  if (!b || !inShelter(b, p.x, p.motion?.height ?? Infinity, p.z)) return sounds;
  const depth = Math.min(1, (b.z + 12 - p.z) / 7);
  const room = sounds.map((sound) => ({
    ...sound,
    gain: sound.gain * (1 - 0.86 * depth),
    cut: Math.min(sound.cut ?? 15000, 15000 - 14400 * depth),
  }));
  if (b.powered) {
    const offset = b.x - p.x,
      ahead = p.z - b.z - 4;
    room.push({
      id: 'pump',
      bus: 'ambience',
      voice: 'machine.run',
      gain: (0.29 * depth) / (1 + (offset * offset + ahead * ahead) / 84),
      rate: 0.64,
      cut: 1120,
      pan: 0.5 * Math.sin(Math.atan2(offset, ahead) - p.yaw),
    });
  }
  return room;
}

/** What is heard now and then. */
export class AirTrack {
  private last: AirRun | null = null;
  /** When each of the ground's calls comes next, on the run's clock, and how many have come. */
  private due: number[] = [];
  private drawnAt = 0;
  private thunder: { at: number; far: number; x: number; z: number } | null = null;
  private quietUntil = 0;

  follow(run: AirRun, send: (command: ScoreCommand) => void, open: () => void): void {
    const { last } = this,
      { world, t, p } = run;
    this.last = run;
    if (!world) {
      this.due = [];
      this.thunder = null;
      return;
    }
    const calls = CALLS[world.ground];
    if (
      last?.world?.id !== world.id ||
      last.world.sky !== world.sky ||
      last.world.ground !== world.ground ||
      brokenOff(last.t, t) ||
      (last.dead && !run.dead)
    ) {
      this.drawnAt = 0;
      this.quietUntil = t;
      this.thunder = null;
      this.due = calls.map(({ gap }) => t + between(gap, this.next(run)) * 0.6);
      return;
    }
    if (run.paused || run.dead) return;
    const front = frontOf(run),
      own = nameOf(world.id);
    this.storm(run, last, front, send);
    if (t < this.quietUntil || (world.pump && inShelter(world.pump, p.x, p.motion?.height ?? Infinity, p.z))) return;
    for (const [nth, { voice, gap, far, clear }] of calls.entries()) {
      if (t < this.due[nth]!) continue;
      this.due[nth] = t + between(gap, this.next(run));
      if (clear && front > 0.55) continue;
      const wind = voice === 'air.gust' ? stormWave(world.sky, t) : undefined,
        turn = wind ? Math.atan2(wind[0], -wind[1]) + (this.next(run) - 0.5) * 0.6 : this.next(run) * 6.283,
        off = between(far, this.next(run)),
        spot = [p.x + Math.sin(turn) * off, p.z - Math.cos(turn) * off] as const,
        sings = voice === 'air.sing';
      open();
      send({
        ...{ kind: 'fx', voice: sings ? SINGS[Math.floor(this.next(run) * SINGS.length)]! : voice, pan: 0, at: spot },
        gain: (voice === 'air.chirp' ? 0.65 : 1) * (0.7 + 0.3 * this.next(run)),
        // What lives on each planet has its own size, and so its own voice; a crystal's stays in tune.
        ...(!sings && { rate: (0.74 + 0.5 * drawn(own, nth + 20)) * (0.94 + 0.12 * this.next(run)) }),
      });
      // Keep a second call out of the first one's attack. It may answer from another direction.
      this.quietUntil = t + 1.8;
      break;
    }
  }

  /** Thunder, as long after its flash as it is far off. */
  private storm(run: AirRun, last: AirRun, front: number, send: (command: ScoreCommand) => void): void {
    const { ground, sky } = run.world!;
    if (ground !== 'storm' && ground !== 'spore' && ground !== 'ocean') return;
    const { t, p } = run,
      speed = ground === 'storm' ? galeRate : 1,
      { count, since } = flash(sky, t * speed),
      elapsed = since / speed;
    // Cross the flash peak even when a slow frame skipped the bright part of it.
    if (elapsed >= 0 && elapsed < t - last.t && front > 0.2) {
      if (ground === 'storm') {
        const { x, z, height } = boltAt(sky, count, p);
        const far = Math.hypot(x - p.x, z - p.z, height);
        this.thunder = { at: t - elapsed + far / THUNDER, far, x, z };
      } else {
        // Rain worlds have sheet lightning alone. Give each flash a fixed source in its cloud.
        const far = between(STRIKES, drawn(sky, count * 2)),
          angle = drawn(sky, count * 2 + 1) * 6.283;
        this.thunder = {
          at: t - elapsed + far / THUNDER,
          far,
          x: p.x + Math.sin(angle) * far,
          z: p.z - Math.cos(angle) * far,
        };
      }
    }
    if (!this.thunder || t < this.thunder.at) return;
    const { far, x, z } = this.thunder;
    this.thunder = null;
    this.quietUntil = t + 1.5;
    const pan = 0.65 * Math.sin(Math.atan2(x - p.x, p.z - z) - p.yaw);
    send({ kind: 'fx', voice: 'air.thunder', pan, gain: Math.min(1, 260 / far) });
  }

  private next(run: AirRun): number {
    return drawn(run.world!.sky ^ nameOf(run.world!.id), 100 + this.drawnAt++);
  }
}

// The air of the planet a mission is on, made up as it goes: its wind, its weather and its water as they come and go
// where the player stands, and what is heard now and then far off. Every planet has its own mix of its ground's, and
// its own voices for what lives there.
import { galeRate, sheetLight, stormWave, weatherAt, windAt } from '../mission/operations/front.ts';
import type { World } from '../mission/operations/world.ts';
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
  spore: [['air.gale', 0.16, 0.5, 1, 0.9], ['air.insects', 0.45, 0.06, 1, 0.3], ['air.rain', 0, 0.6, 1, 0.2, 700]],
  frost: [['air.gale', 0.25, 1, 1.12, 0.8]],
  cinder: [['air.lava', 0.75, 0.6, 1, 0.25], ['air.gale', 0.12, 0.6, 0.72, 0.6], ['air.embers', 0.12, 0.5, 1, 0.4]],
  ocean: [['air.surf', 0.9, 1.1, 1, 0.2], ['air.gale', 0.14, 0.5, 1, 0.9], ['air.rain', 0, 0.55, 1, 0.2, 700]],
  desert: [['air.gale', 0.2, 1, 0.9, 0.9]],
  crystal: [['air.gale', 0.16, 0.7, 1.3, 0.8]],
  storm: [['air.gale', 0.45, 1, 0.92, 0.75], ['air.rain', 0.07, 0.6, 0.94, 0.3, 700]],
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
const frontOf = ({ t, p, world }: AirRun) => weatherAt(stormWave(world!.sky, t), p.x, p.z);

/** What goes on in the air where the player stands. */
export function airOf(run: AirRun): HeldSound[] {
  const { world, t, p } = run;
  if (!world) return [];
  const front = frontOf(run),
    gust = gustAt(world.sky, t),
    own = nameOf(world.id),
    { x, z } = windAt(world.sky),
    // It blows from one side, and round to the other as they turn.
    pan = 0.35 * Math.sin(Math.atan2(x, -z) - p.yaw);
  return BEDS[world.ground].map(([voice, clear, full, rate, gusts, cut], nth) => {
    const share = 0.75 + 0.5 * drawn(own, nth),
      blown = 1 - gusts + 2 * gusts * gust;
    return {
      ...{ id: voice, voice, pan, ...(cut && { cut }) },
      gain: (clear + (full - clear) * front) * share * blown,
      rate: rate * (0.92 + 0.16 * drawn(own, nth + 9)) * (1 + 0.12 * gusts * (gust - 0.5)),
    };
  });
}

/** What is heard now and then. */
export class AirTrack {
  private last: AirRun | null = null;
  /** When each of the ground's calls comes next, on the run's clock, and how many have come. */
  private due: number[] = [];
  private drawnAt = 0;
  private thunder: { at: number; far: number } | null = null;

  follow(run: AirRun, send: (command: ScoreCommand) => void, open: () => void): void {
    const { last } = this,
      { world, t, p } = run;
    this.last = run;
    if (!world) return void (this.due = []);
    const calls = CALLS[world.ground];
    if (!last || last.world?.id !== world.id || brokenOff(last.t, t)) {
      this.thunder = null;
      this.due = calls.map(({ gap }) => t + between(gap, this.next(run)) * 0.6);
      return;
    }
    if (run.paused || run.dead) return;
    const front = frontOf(run),
      own = nameOf(world.id);
    for (const [nth, { voice, gap, far, clear }] of calls.entries()) {
      if (t < this.due[nth]!) continue;
      this.due[nth] = t + between(gap, this.next(run));
      if (clear && front > 0.55) continue;
      const turn = this.next(run) * 6.283,
        off = between(far, this.next(run)),
        spot = [p.x + Math.sin(turn) * off, p.z + Math.cos(turn) * off] as const,
        sings = voice === 'air.sing';
      open();
      send({
        ...{ kind: 'fx', voice: sings ? SINGS[Math.floor(this.next(run) * SINGS.length)]! : voice, pan: 0, at: spot },
        ...{ gain: 0.7 + 0.3 * this.next(run) },
        // What lives on each planet has its own size, and so its own voice; a crystal's stays in tune.
        ...(!sings && { rate: (0.74 + 0.5 * drawn(own, nth + 20)) * (0.94 + 0.12 * this.next(run)) }),
      });
    }
    this.storm(run, last, front, send);
  }

  /** Thunder, as long after its flash as it is far off. */
  private storm(run: AirRun, last: AirRun, front: number, send: (command: ScoreCommand) => void): void {
    const { ground, sky } = run.world!,
      { t } = run,
      flash = (time: number) => sheetLight(sky, ground === 'storm' ? time * galeRate : time);
    if ((ground === 'storm' || ground === 'spore' || ground === 'ocean') && flash(last.t) < 0.5 && flash(t) >= 0.5) {
      const far = between(STRIKES, this.next(run));
      if (front > 0.25) this.thunder = { at: t + far / THUNDER, far };
    }
    if (!this.thunder || t < this.thunder.at) return;
    const { far } = this.thunder;
    this.thunder = null;
    send({ kind: 'fx', voice: 'air.thunder', pan: this.next(run) - 0.5, gain: Math.min(1, 260 / far) });
  }

  private next(run: AirRun): number {
    return drawn(run.world!.sky ^ nameOf(run.world!.id), 100 + this.drawnAt++);
  }
}

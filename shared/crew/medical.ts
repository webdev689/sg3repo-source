// What a mission's end finds each Starfarer who went to be: fit, hurt, short of a limb or dead, and what stays with
// them. Every roll is the soldier's own for that mission, so asking again never changes it.
import type { FieldEffect } from './fieldSources.ts';
import { roll } from './recruitIdentity.ts';
import type { Sent } from './sortie.ts';

export const limbs = ['left arm', 'right arm', 'left leg', 'right leg'] as const;
export type Limb = (typeof limbs)[number];
/** How long an injury keeps a Starfarer off duty, a bionic's fitting included, and what each mission of another's takes
 *  off that. */
export const HEALS = 60 * 60_000;
export const SOONER = 15 * 60_000;

export interface Effect extends FieldEffect {
  /** How many deployments it was given for, by which it is short or long, and the mission it came of. */
  readonly duration?: number;
  readonly mission?: string;
}

export interface Checkup {
  readonly outcome: 'fit' | 'injured' | 'bionic' | 'repair' | 'dead';
  /** What to call it: none for one who is fit, or dead. */
  readonly injury: string;
  readonly limb?: Limb;
}

/** The chances of each, in hundredths: of a limb lost among those who live, and of an injury over all. */
export function risks({ status, damage, maxHp, downs }: Pick<Sent, 'status' | 'damage' | 'maxHp' | 'downs'>) {
  if (status === 'standing') return { death: 0, limb: 0, injury: Math.min(75, (20 * damage) / maxHp + 15 * downs) };
  return status === 'left' ? { death: 50, limb: 25, injury: 37.5 } : { death: 10, limb: 10, injury: 81 };
}

function injuryName({ cause, site, limb }: Sent): string {
  const what = cause.toLowerCase(),
    where = site || (limb ?? '');
  if (!what || what === 'unknown') return 'Temporary injury';
  if (/burn|heat|flame|plasma|acid/.test(what) || what === 'fire') return 'Burn';
  if (/blade|claw|slash|cut/.test(what)) return 'Deep cut';
  if (/head|skull/i.test(where)) return 'Concussion';
  if (/chest|rib|torso/i.test(where)) return 'Broken ribs';
  if (/leg|knee|thigh|shin/i.test(where)) return 'Fractured leg';
  if (/shoulder|arm/i.test(where)) return 'Shoulder wound';
  return 'Temporary injury';
}

/** How `sent` is after `mission`, who went from `pad` and has `bionics` already. It is rolled by the pad, as each crew
 *  is told of another's people by other ids, and all of them are to find the same. */
export function diagnose(sent: Sent, bionics: readonly string[], mission: string, pad: number): Checkup {
  const { status } = sent;
  const { death, limb: loses, injury } = risks(sent);
  const chance = (event: string) => roll(pad, mission, event) * 100;
  if (chance('death') < death) return { outcome: 'dead', injury: '' };
  if (chance('limb') < loses) {
    const hit = limbs.find((each) => each === sent.site.toLowerCase());
    const limb = sent.limb ?? hit ?? limbs[Math.floor(roll(pad, mission, 'side') * limbs.length)]!;
    const outcome = bionics.includes(limb) ? 'repair' : 'bionic';
    return { outcome, limb, injury: `Bionic ${outcome === 'repair' ? outcome : 'fitting'}, ${limb}` };
  }
  // Whoever did not walk out and still lives, whole, is always hurt.
  if (status !== 'standing' || chance('injury') < injury) return { outcome: 'injured', injury: injuryName(sent) };
  return { outcome: 'fit', injury: '' };
}

// An 800-ticket table holds every approved probability as an integer: an effect's id, how many deployments it is
// given for, and how many tickets.
export const TICKETS = 800;
const pools = {
  B: [
    ['B1', 4, 35],
    ['B2', 3, 60],
    ['B3', 3, 25],
    ['B3', 4, 35],
    ['B4', 3, 40],
    ['B5', 4, 30],
    ['B6', 5, 40],
    ['B7', 1, 65],
    ['B7', 2, 75],
    ['B8', 2, 25],
  ],
  E1: [
    ['E1', 2, 15],
    ['E1', 4, 40],
    ['E1', 5, 35],
  ],
  E2: [
    ['E2', 1, 35],
    ['E2', 2, 35],
  ],
  E3: [
    ['E3', 1, 35],
    ['E3', 2, 35],
  ],
  E4: [
    ['E4', 3, 90],
    ['E4', 5, 70],
  ],
  E5: [
    ['E5', 1, 20],
    ['E5', 2, 25],
    ['E5', 3, 40],
  ],
  E6: [
    ['E6', 2, 20],
    ['E6', 3, 35],
    ['E6', 4, 45],
  ],
  E7: [['E7', 1, 120]],
} as const;
export type Pool = keyof typeof pools;

export function effectFor(pool: Pool, ticket: number, mission: string, limb?: Limb): Effect | undefined {
  let left = ticket;
  for (const [id, duration, tickets] of pools[pool]) {
    if (left < tickets) return { id, remaining: duration, duration, mission, ...(limb && { limb }) };
    left -= tickets;
  }
  return undefined;
}

export type Seen = Pick<Sent, 'status' | 'downs' | 'rescued' | 'lastStand'> & Pick<Checkup, 'outcome'>;

/** Which of what happened to `one` of `all` who went may stay with them: the first of these alone, whether it does or
 *  not. */
export function poolOf(one: Seen, all: readonly Seen[], primary: boolean): Pool | null {
  if (one.outcome === 'dead') return null;
  if (one.outcome === 'bionic' || one.outcome === 'repair') return 'B';
  if (one.outcome === 'injured') return one.status === 'carried' ? 'E1' : one.status === 'left' ? 'E2' : 'E3';
  if (all.some(({ outcome }) => outcome === 'dead')) return 'E4';
  if (one.rescued.length) return 'E5';
  const standing = all.filter(({ status }) => status === 'standing');
  if (one.lastStand && all.length > 1 && standing.length === 1 && standing[0] === one) return 'E6';
  return primary && standing.length === all.length && all.every(({ downs }) => !downs) ? 'E7' : null;
}

/** The effects someone who went has from here: a deployment less of each, and `award`, which takes the place of the
 *  same one and of the other as short or as long as itself. One long effect and one short, for two deployments at most,
 *  are held at a time. */
export function advanceEffects(held: readonly Effect[], award?: Effect): Effect[] {
  // A long effect stays long when only one deployment of it is left.
  const short = ({ duration, remaining }: Effect) => (duration ?? remaining) <= 2;
  const kept = held.filter(
    (old) => old.remaining > 1 && !(award && (award.id === old.id || short(award) === short(old))),
  );
  return [
    ...kept.map((old) => ({ ...old, duration: old.duration ?? old.remaining, remaining: old.remaining - 1 })),
    ...(award ? [award] : []),
  ];
}

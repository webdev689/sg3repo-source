// What a strike has to say on the screen: what it is doing and how far along it is, which way is clear of it, who it
// can reach, and what it did once it is over.
import { GUN_RUN } from '../../platform/strikeSounds.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import { BOMB, PASS } from '../ordnance/jet.ts';
import { FIRES, OPENS, PIECE, strikes } from '../ordnance/warnings.ts';
import type { Host, Run } from '../run.ts';
import { callClock } from './supportCue.ts';

/** How long the beam burns, and how many rounds a gun run fires. */
const BURNS = 8;
const ROUNDS = GUN_RUN.rounds;
/** How a barrage is fired: its salvos, the shells of each, a second apart, and the seconds from salvo to salvo. */
const SALVOS = 5;
const SHELLS = 3;
const EVERY: Readonly<Record<number, number>> = { [PIECE.barrage]: 4.5, [PIECE.walking]: 5 };
/** Metres from the middle of each that its harm still reaches the player, or that it still throws them. */
const HARM = { artillery: 12, lane: 1.3, beam: 2.8, barrage: 36 + 7.2, walking: 12.5 + 7.2, railcannon: 10 } as const;
/** What a barrage walks on by, each salvo. */
const STEP = 25;
/** How long after the last of it a strike says what it did, and for how long. */
const SETTLES = { artillery: 0.95, strafe: 0.5, beam: 0.7, guns: 0.1 } as const;
export const TOLD = 3;

export type Tone = 'gold' | 'red';
export interface Cue {
  readonly slot: number;
  readonly state: string;
  readonly tone: Tone;
  /** What is left of it, as it is said, and how full its bar is. */
  readonly left: string;
  readonly full: number;
}

const { ceil, hypot, max, min } = Math;
const share = (value: number) => max(0, min(1, value));
const seconds = (left: number) => (ceil(max(0, left) * 10) / 10).toFixed(1) + ' s';

/** When a strike is over, on its own clock, and says what it did. */
export function settled({ slot }: StrikeWork): number {
  if (slot === PIECE.artillery) return BOMB.hits + SETTLES.artillery;
  if (slot === PIECE.strafe) return PASS.opens + PASS.fires + SETTLES.strafe;
  if (slot === PIECE.beam) return FIRES + BURNS + SETTLES.beam;
  if (slot === PIECE.railcannon) return OPENS[slot]! + SETTLES.guns;
  return OPENS[slot]! + EVERY[slot]! * (SALVOS - 1) + SHELLS - 1 + SETTLES.guns;
}

function working(work: StrikeWork): Cue {
  const { slot, age } = work;
  const cue = (state: string, left: string, full: number): Cue => ({
    slot,
    state,
    tone: 'red',
    left,
    full: share(full),
  });
  if (slot === PIECE.artillery) return cue('INCOMING', seconds(BOMB.hits - age), 1 - age / BOMB.hits);
  if (slot === PIECE.strafe) {
    if (age < PASS.opens) return cue('INCOMING', seconds(PASS.lands - age), 1 - age / PASS.opens);
    const rounds = max(0, ROUNDS - (work.fired ?? 0));
    return cue('FIRING', String(rounds), rounds / ROUNDS);
  }
  if (slot === PIECE.beam) {
    const left = FIRES + BURNS - age;
    if (work.foot) return cue('FIRING', seconds(left), left / BURNS);
    return cue('CHARGING', seconds(FIRES - age), (age - callClock.land) / (FIRES - callClock.land));
  }
  const opens = OPENS[slot]!;
  const waited = (age - callClock.land) / (opens - callClock.land);
  if (slot === PIECE.railcannon) return age < opens ? cue('AIMING', seconds(opens - age), waited) : cue('FIRED', '', 0);
  if (age < opens) return cue('FIRING IN', seconds(opens - age), waited);
  const salvo = min(SALVOS, (work.rounds?.[0]?.salvo ?? SALVOS - 1) + 1);
  return cue(`SALVO ${salvo} OF ${SALVOS}`, '', (work.rounds?.length ?? 0) / (SALVOS * SHELLS));
}

/** The strike being called or at work: the latest, where there are several. */
export function strikeCue({ support, works }: Pick<Run, 'support' | 'works'>): Cue | null {
  const { flight = null, selected = 0 } = support ?? {};
  if (flight && strikes(flight.slot)) {
    const { slot, age } = flight;
    const state = age < callClock.release ? 'THROWING' : 'BEACON OUT';
    return { slot, state, tone: 'gold', left: '', full: share(age / callClock.land) };
  }
  if (!flight && strikes(selected)) return { slot: selected, state: 'AIMING', tone: 'gold', left: '', full: 1 };
  const work = works?.findLast((one) => one.age < settled(one));
  if (!work) return null;
  // Until it locks its beacon is still in the air.
  if (work.age >= callClock.land) return working(work);
  return { slot: work.slot, state: 'BEACON OUT', tone: 'gold', left: '', full: share(work.age / callClock.land) };
}

const deeds = (first: string, killed: number, hurt: number, none: string) =>
  !killed && !hurt ? none : `${killed} ${first}` + (hurt ? `, ${hurt} HURT` : '');
/** What a strike that is over did, for as long as it says so. */
export function strikeResult(works: readonly StrikeWork[] | undefined): { said: string; hit: boolean } | null {
  const work = works?.findLast((one) => one.age >= settled(one) && one.age < settled(one) + TOLD);
  if (!work) return null;
  const { slot, killed = 0, hurt = 0 } = work;
  const hit = killed + hurt > 0;
  if (slot === PIECE.artillery) return { said: deeds('KILLED', killed, hurt, 'Nothing in the ring'), hit };
  if (slot === PIECE.beam) return { said: deeds('BURNED', killed, hurt, 'Nothing in its reach'), hit };
  if (slot !== PIECE.strafe) return { said: deeds('KILLED', killed, hurt, 'Nothing in its reach'), hit };
  return { said: killed ? `${killed} KILLED` : hurt ? 'SOME HURT' : 'Nothing in the lane', hit };
}

/** The way out of the harm that is coming, a direction over the ground, or null where the player is clear of it. */
export function wayOut(
  work: StrikeWork,
  { x, z }: { readonly x: number; readonly z: number },
): [number, number] | null {
  const { slot, age, yaw } = work;
  const ahead = [Math.sin(yaw), -Math.cos(yaw)] as const;
  const from = (cx: number, cz: number, reach: number): [number, number] | null => {
    const [dx, dz] = [x - cx, z - cz];
    const far = hypot(dx, dz);
    if (far >= reach) return null;
    return far < 0.01 ? [ahead[0], ahead[1]] : [dx / far, dz / far];
  };
  if (slot === PIECE.artillery) return age < BOMB.hits ? from(work.x, work.z, HARM.artillery) : null;
  if (slot === PIECE.beam) {
    if (age >= FIRES + BURNS) return null;
    const [cx, , cz] = work.foot ?? [work.x, 0, work.z];
    return from(cx, cz, HARM.beam + (work.foot ? 1.1 : 0.6));
  }
  if (slot === PIECE.strafe) {
    const { lane } = work;
    if (!lane || age >= PASS.lands + PASS.fires) return null;
    const [dx, dz] = [x - lane.x, z - lane.z];
    const [on, side] = [dx * lane.dx + dz * lane.dz, dz * lane.dx - dx * lane.dz];
    const beyond = hypot(max(-on, 0, on - PASS.long), max(0, Math.abs(side) - PASS.half));
    if (beyond >= HARM.lane) return null;
    const way = side < 0 ? -1 : 1;
    return [-lane.dz * way, lane.dx * way];
  }
  const next = work.rounds?.[0];
  if (!next) return null;
  if (slot === PIECE.railcannon) return from(next.x, next.z, HARM.railcannon);
  const on = slot === PIECE.walking ? STEP * next.salvo : 0;
  const reach = slot === PIECE.walking ? HARM.walking : HARM.barrage;
  return from(work.x + ahead[0] * on, work.z + ahead[1] * on, reach);
}

/** Whether a creature can be aimed at: it stands, and has come out. */
export const standing = ({ hp, appearance }: Pick<Host, 'hp' | 'appearance'>) => hp > 0 && appearance > 0;

/** The one the railcannon would take from `at`: the one with the most health there, and the nearest of those. */
export function biggest(host: readonly Host[], at: { readonly x: number; readonly z: number }, reach: number) {
  let best: Host | null = null;
  let most = -Infinity;
  for (const foe of host) {
    const far = hypot(foe.x - at.x, foe.z - at.z);
    const worth = foe.full * 100 - far;
    if (!standing(foe) || far > reach || worth <= most) continue;
    [best, most] = [foe, worth];
  }
  return best;
}
export const within = (foe: Host, at: { readonly x: number; readonly z: number }, reach: number) =>
  standing(foe) && hypot(foe.x - at.x, foe.z - at.z) <= reach;

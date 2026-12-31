// What a strike has to say on the screen: what it is doing and how far along it is, which way is clear of it, who it
// can reach, and what it did once it is over.
import {
  BOMB,
  bombDue,
  BURNS,
  EVERY,
  FIRES,
  OPENS,
  PASS,
  PIECE,
  SALVOS,
  SHELLS,
  callClock,
  laneLive,
  strikes,
} from '../ordnance/clock.ts';
import { observerImpact, type Position } from '../ordnance/observer.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { REACH } from '../ordnance/warnings.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import type { Host, Run } from '../run.ts';

/** Metres from the middle of each that its harm still reaches the player, or that it still throws them; a barrage's
 *  shells, from where each lands. */
const HARM = { artillery: 12, lane: 1.3, beam: 2.8, shell: 7.2, railcannon: 10 } as const;
/** What a barrage walks on by, each salvo. */
const STEP = 25;
/** How long after the last of it a strike says what it did, where that is more than a moment, and for how long. */
const SETTLES: Readonly<Record<number, number>> = { [PIECE.artillery]: 0.95, [PIECE.strafe]: 0.5, [PIECE.beam]: 0.7 };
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

const ROUNDS = PASS.rounds;
const { ceil, hypot, max, min } = Math;
const share = (value: number) => max(0, min(1, value));
// Strip subtraction noise at a tenth boundary, e.g. 2.39 - 1.39 = 1.0000000000000002.
export const callSeconds = (left: number) => (ceil(max(0, left * 10 - 1e-9)) / 10).toFixed(1) + ' s';

/** When the last of its harm is done, and when it says what that did. */
function ends({ slot, salvos = SALVOS }: Pick<StrikeWork, 'slot' | 'salvos'>): number {
  if (slot === PIECE.artillery) return BOMB.hits;
  if (slot === PIECE.strafe) return PASS.opens + PASS.fires;
  if (slot === PIECE.beam) return FIRES + BURNS;
  if (slot === PIECE.railcannon) return OPENS[slot]!;
  return OPENS[slot]! + EVERY[slot]! * (salvos - 1) + SHELLS - 1;
}
export const settled = (work: StrikeWork): number =>
  work.slot === PIECE.strafe && laneLive(work) && work.shots?.length
    ? Infinity
    : ends(work) + (SETTLES[work.slot] ?? 0.1);

function working(work: StrikeWork): Cue | null {
  const { slot, age, salvos = SALVOS } = work;
  // The guns say so for a moment yet.
  if (slot === PIECE.strafe) {
    if (!laneLive(work)) return null;
  } else if (age >= ends(work) && slot < PIECE.barrage) return null;
  const cue = (state: string, left: string, full: number): Cue => ({
    slot,
    state,
    tone: 'red',
    left,
    full: share(full),
  });
  if (slot === PIECE.artillery) return cue('INCOMING', callSeconds(BOMB.hits - age), 1 - age / BOMB.hits);
  if (slot === PIECE.strafe) {
    if (age < PASS.opens) return cue('INCOMING', callSeconds(PASS.opens - age), 1 - age / PASS.opens);
    const rounds = max(0, ROUNDS - (work.fired ?? 0));
    if (!rounds && work.shots?.length) return cue('INCOMING', String(work.shots.length), work.shots.length / ROUNDS);
    return cue('FIRING', String(rounds), rounds / ROUNDS);
  }
  if (slot === PIECE.beam) {
    const left = FIRES + BURNS - age;
    if (work.foot) return cue('FIRING', callSeconds(left), left / BURNS);
    return cue('CHARGING', callSeconds(FIRES - age), (age - callClock.land) / (FIRES - callClock.land));
  }
  const opens = OPENS[slot]!;
  const waited = (age - callClock.land) / (opens - callClock.land);
  if (slot === PIECE.railcannon)
    return age < opens ? cue('AIMING', callSeconds(opens - age), waited) : cue('FIRED', '', 0);
  if (age < opens) return cue('FIRING IN', callSeconds(opens - age), waited);
  const salvo = min(salvos, (work.rounds?.[0]?.salvo ?? salvos - 1) + 1);
  return cue(`SALVO ${salvo} OF ${salvos}`, '', (work.rounds?.length ?? 0) / (salvos * SHELLS));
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
  const { slot, target, killed = 0, hurt = 0 } = work;
  const hit = killed + hurt > 0;
  if (slot === PIECE.artillery) return { said: deeds('KILLED', killed, hurt, 'Nothing in the ring'), hit };
  if (slot === PIECE.beam) return { said: deeds('BURNED', killed, hurt, 'Nothing in its reach'), hit };
  // A roof over the enemy it locked onto takes the round.
  const none = target ? 'Missed its target' : 'Nothing in its reach';
  if (slot !== PIECE.strafe) return { said: deeds('KILLED', killed, hurt, none), hit };
  return { said: killed ? `${killed} KILLED` : hurt ? 'SOME HURT' : 'Nothing in the lane', hit };
}

/** The way out of the harm that is coming, a direction over the ground, or null where the player is clear of it. */
export function wayOut(work: StrikeWork, player: Position): [number, number] | null {
  const { x, z } = player;
  const { slot, age, yaw } = work;
  const ahead = [Math.sin(yaw), -Math.cos(yaw)] as const;
  const from = (cx: number, cz: number, reach: number): [number, number] | null => {
    const [dx, dz] = [x - cx, z - cz];
    const far = hypot(dx, dz);
    if (far >= reach) return null;
    return far < 0.01 ? [ahead[0], ahead[1]] : [dx / far, dz / far];
  };
  if (work.army) {
    const shot = observerImpact(work, player);
    return shot?.danger ? from(shot.x, shot.z, Infinity) : null;
  }
  if (slot === PIECE.artillery) return bombDue(work) ? from(work.x, work.z, HARM.artillery) : null;
  if (slot === PIECE.beam) {
    if (age >= FIRES + BURNS) return null;
    const [cx, , cz] = work.foot ?? [work.x, 0, work.z];
    return from(cx, cz, HARM.beam + (work.foot ? 1.1 : 0.6));
  }
  if (slot === PIECE.strafe) {
    const { lane } = work;
    if (!lane || !laneLive(work)) return null;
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
  const reach = (work.reach ?? REACH[slot]![1]) + HARM.shell;
  return from(work.x + ahead[0] * on, work.z + ahead[1] * on, reach);
}

/** Whether a creature can be aimed at: it stands, and has come out. */
export const standing = ({ hp, appearance }: Pick<Host, 'hp' | 'appearance'>) => hp > 0 && appearance > 0;

/** The one the railcannon would take from `at`: the one with the most health there, and the nearest of those. It passes
 *  over a nest, as the rules do. */
export function biggest(
  host: readonly Host[],
  at: { readonly x: number; readonly z: number },
  reach: number,
  vehicles: readonly VehicleState[] = [],
) {
  let best: Host | VehicleState | null = null;
  let most = -Infinity;
  for (const foe of host) {
    const far = hypot(foe.x - at.x, foe.z - at.z);
    const worth = foe.full * 100 - far;
    if (!standing(foe) || foe.t < 0 || foe.flicker?.invulnerable || foe.kind === 'nest' || far > reach || worth <= most)
      continue;
    [best, most] = [foe, worth];
  }
  for (const car of vehicles) {
    if (!car.hostile || car.wrecked !== null || car.hp <= 0) continue;
    const far = hypot(car.x - at.x, car.z - at.z);
    const worth = car.full * 100 - far;
    if (far > reach || worth <= most) continue;
    [best, most] = [car, worth];
  }
  return best;
}
export const within = (foe: Host, at: { readonly x: number; readonly z: number }, reach: number) =>
  standing(foe) && hypot(foe.x - at.x, foe.z - at.z) <= reach;

/** An observer calls a fixed grid. Label the impact that the ground and escape arrow show. */
export function fireMission(work: StrikeWork, player?: Position) {
  const shot = observerImpact(work, player);
  if (!work.army || !shot) return;
  const side = work.army;
  const whose = side === 'ours' ? 'Allied' : 'Enemy';
  const gun =
    work.slot === PIECE.barrage
      ? `barrage ${shot.number}/${SHELLS}`
      : work.slot === PIECE.artillery
        ? 'artillery'
        : 'railcannon';
  const left = shot.hit - work.age;
  return { ...shot, side, left, label: `${whose} ${gun}   ${callSeconds(left)}` };
}

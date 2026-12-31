// What warns of a strike before it comes: the arc a beacon will take, the shaft that stands on it once it is locked,
// and the marks on the ground, one for each call, which the ground's own shader draws where the harm really ends.
import { BOMB, bombDue, FIRES, OPENS, PASS, PIECE, callClock, strikes, laneLive, resolvedRounds } from './clock.ts';
import { exposed, observerImpact, type Position } from './observer.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import { MOST, STRIKE_AT, ZONE } from '../render/strikeGround.ts';
import type { Run } from '../run.ts';
import { add, along, type Brush, clamp, cos, floor, hypot, mix, norm, sin, sub, type V } from './kit.ts';

/** How each is marked on the ground, and how far it reaches from the beacon, unless its rank has it reach otherwise. */
export const REACH: Readonly<Record<number, readonly [zone: number, reach: number]>> = {
  [PIECE.artillery]: [ZONE.artillery, 12],
  [PIECE.strafe]: [ZONE.strafe, 0],
  [PIECE.beam]: [ZONE.beam, 16],
  [PIECE.barrage]: [ZONE.ring, 36],
  [PIECE.walking]: [ZONE.walk, 12.5],
  [PIECE.railcannon]: [ZONE.rail, 30],
};
const GOLD: V = [1, 0.72, 0.36];
const HOT: V = [1, 0.36, 0.16];

/** A call as the ground shows it: where, how far it has got, and the salvo falling. */
interface Mark {
  slot: number;
  at: V;
  yaw: number;
  /** 1 aimed, 2 locked, 3 burning, 4 allied observer. */
  state: number;
  danger?: boolean;
  close: number;
  salvo: number;
  reach?: number | undefined;
}

/** How far the wait before a call's blow has run: 1 as it locks, 0 as it strikes. */
const left = (age: number, strikes: number) => clamp((strikes - age) / (strikes - callClock.land));

function working(work: StrikeWork, player: Position): Mark | null {
  const { slot, age, x, y, z, yaw, reach } = work;
  const mark: Mark = { slot, at: [x, y, z], yaw, state: 2, close: 0, salvo: 0, reach };
  if (work.army) {
    const shot = observerImpact(work, player);
    if (!shot) return null;
    return {
      ...mark,
      at: [shot.x, shot.y, shot.z],
      state: work.army === 'ours' ? 4 : 2,
      danger: shot.danger,
      reach: shot.radius,
      close: 1 - shot.progress,
    };
  }
  switch (slot) {
    case PIECE.artillery:
      return bombDue(work) ? { ...mark, close: left(age, BOMB.hits) } : null;
    case PIECE.strafe:
      if (!laneLive(work)) return null;
      mark.close = age < PASS.opens ? left(age, PASS.opens) : -resolvedRounds(work) / PASS.rounds;
      return mark;
    case PIECE.beam:
      if (work.foot) return { ...mark, at: work.foot, state: 3 };
      return age < FIRES ? { ...mark, close: left(age, FIRES) } : null;
    case PIECE.railcannon:
      return age < OPENS[slot]! ? mark : null;
    default: {
      const next = work.rounds?.[0];
      return next ? { ...mark, salvo: next.salvo } : null;
    }
  }
}

/** Every call there is to warn of: the one being aimed, the one in the air and those at work. */
export function marked(run: Run, ground: (x: number, z: number) => number): Mark[] {
  const player = exposed(run);
  const { x, z } = player;
  const far = ({ at }: Mark) => hypot(at[0] - x, at[2] - z);
  // Keep a threatened hull's warning even if closer allied calls fill the four shader slots.
  const out = (run.works ?? [])
    .flatMap((work) => working(work, player) ?? [])
    .sort((a, b) => Number(!!a.danger) - Number(!!b.danger) || far(b) - far(a))
    .slice(-MOST.marks);
  const { selected = 0, target, flight } = run.support ?? {};
  const spot = flight ?? target;
  const slot = flight?.slot ?? selected;
  if (spot && strikes(slot)) {
    const yaw = flight ? (run.thrown?.yaw ?? run.p.yaw) : run.p.yaw;
    const at: V = [spot.x, ground(spot.x, spot.z), spot.z];
    out.push({ slot, at, yaw, state: 1, close: 1, salvo: flight ? 0 : -1, reach: spot.reach });
  }
  return out.slice(-MOST.marks);
}

/** Lays the marks into the ground's uniform. */
export function lay(uniform: Float32Array, marks: readonly Mark[]): void {
  uniform.fill(0, STRIKE_AT.marks, STRIKE_AT.shock);
  for (const [i, { slot, at, yaw, state, close, salvo, ...own }] of marks.entries()) {
    const [zone, usual] = REACH[slot] ?? [ZONE.none, 0];
    const reach = own.reach ?? usual;
    uniform.set([...at, state], STRIKE_AT.marks + i * 4);
    uniform.set([zone, reach, sin(yaw), -cos(yaw)], STRIKE_AT.zones + i * 4);
    uniform[STRIKE_AT.close + i] = close;
    uniform[STRIKE_AT.salvo + i] = salvo;
  }
}

/** The way a beacon will fly from the hand to where it is aimed. */
export function arc(brush: Brush, from: V, spot: V, time: number): void {
  const to = add(spot, [0, 0.1, 0]);
  const at = (f: number): V => [
    mix(from[0], to[0], f),
    mix(from[1], to[1], f) + 9.6 * f * (1 - f),
    mix(from[2], to[2], f),
  ];
  for (let i = 1; i < 22; i++)
    if ((i + floor(time * 14)) % 3) brush.ribbon(at(i / 22), at((i + 0.8) / 22), 0.035, 0.035, GOLD, 0.75);
}

/** The shaft over a locked beacon: straight up for the jet's strikes, and up to the `ship` that fires the others. */
export function shaft(brush: Brush, work: StrikeWork, ship: V, time: number): void {
  const { slot, age } = work;
  const jet = slot === PIECE.artillery || slot === PIECE.strafe;
  const ends = slot === PIECE.artillery ? BOMB.hits : slot === PIECE.strafe ? PASS.opens + 0.4 : (OPENS[slot] ?? FIRES);
  if (age >= ends) return;
  const foot: V = [work.x, work.y + 0.15, work.z];
  const grown = clamp((age - (work.army ? 0 : callClock.land)) * 3.2);
  const colour: V = work.army === 'ours' ? [0.25, 1, 0.78] : HOT;
  const top = along(foot, jet ? [0, 1, 0] : norm(sub(ship, foot)), 2 + (jet ? 50 : 30) * grown);
  const pulse = 1 + 0.2 * sin(time * 26);
  const on = slot === PIECE.strafe ? 1 - clamp((age - PASS.opens) * 2.5) : 1;
  brush.ribbon(top, foot, 0.04, (jet ? 0.18 : 0.16) * pulse * on, colour, (jet ? 0.95 : 0.9) * on);
  brush.ribbon(top, foot, jet ? 0.35 : 0.3, jet ? 0.95 : 0.8, colour, (jet ? 0.17 : 0.15) * on);
}
/** Whether a call's beacon still stands where it landed. */
export const standing = (work: StrikeWork): boolean => {
  const { slot, age } = work;
  if (slot === PIECE.artillery) return bombDue(work);
  return age < (slot === PIECE.strafe ? PASS.opens + 0.4 : (OPENS[slot] ?? FIRES));
};

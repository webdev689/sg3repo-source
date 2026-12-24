// What warns of a strike before it comes: the arc a beacon will take, the shaft that stands on it once it is locked,
// and the marks on the ground, one for each call, which the ground's own shader draws where the harm really ends.
import type { StrikeWork } from '../../rules/ordnance.ts';
import { MOST, STRIKE_AT, ZONE } from '../render/strikeGround.ts';
import type { Run } from '../run.ts';
import { callClock } from '../scene/supportCue.ts';
import { BOMB, PASS } from './jet.ts';
import { add, along, type Brush, clamp, cos, floor, mix, norm, sin, sub, type V } from './kit.ts';

/** The pieces' places in the rules' own list (`ordnance.rs`). */
export const PIECE = { artillery: 5, strafe: 6, beam: 7, barrage: 8, walking: 9, railcannon: 10 } as const;
/** Whether the strikes' own picture shows this piece, in place of the intro's marks on the ground. */
export const strikes = (slot: number): boolean => slot >= PIECE.artillery && slot <= PIECE.railcannon;

/** When the vessel fires its beam, and when each of its guns' calls opens, on the clock of the throw. */
export const FIRES = 3.4;
export const OPENS: Readonly<Record<number, number>> = {
  [PIECE.barrage]: callClock.land + 8.45,
  [PIECE.walking]: callClock.land + 5.45,
  [PIECE.railcannon]: callClock.land + 1.25,
};
/** How each is marked on the ground, and how far it reaches from the beacon. */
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
  /** 1 aimed, 2 locked, 3 burning. */
  state: number;
  close: number;
  salvo: number;
}

/** How far the wait before a call's blow has run: 1 as it locks, 0 as it strikes. */
const left = (age: number, strikes: number) => clamp((strikes - age) / (strikes - callClock.land));

function working(work: StrikeWork): Mark | null {
  const { slot, age, x, y, z, yaw } = work;
  const mark: Mark = { slot, at: [x, y, z], yaw, state: 2, close: 0, salvo: 0 };
  switch (slot) {
    case PIECE.artillery:
      return age < BOMB.hits ? { ...mark, close: left(age, BOMB.hits) } : null;
    case PIECE.strafe:
      if (age >= PASS.lands + PASS.fires + 0.1) return null;
      mark.close = age < PASS.lands ? left(age, PASS.lands) : -clamp((age - PASS.lands) / PASS.fires, 0.001, 1);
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
  const out: Mark[] = [];
  for (const work of run.works ?? []) {
    const mark = working(work);
    if (mark) out.push(mark);
  }
  const { selected = 0, target, flight } = run.support ?? {};
  const spot = flight ?? target;
  const slot = flight?.slot ?? selected;
  if (spot && strikes(slot)) {
    const yaw = flight ? (run.thrown?.yaw ?? run.p.yaw) : run.p.yaw;
    const at: V = [spot.x, ground(spot.x, spot.z), spot.z];
    out.push({ slot, at, yaw, state: 1, close: 1, salvo: flight ? 0 : -1 });
  }
  return out.slice(-MOST.marks);
}

/** Lays the marks into the ground's uniform. */
export function lay(uniform: Float32Array, marks: readonly Mark[]): void {
  uniform.fill(0, STRIKE_AT.marks, STRIKE_AT.shock);
  for (const [i, { slot, at, yaw, state, close, salvo }] of marks.entries()) {
    const [zone, reach] = REACH[slot] ?? [ZONE.none, 0];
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

/** The shaft over a locked beacon: straight up for the jet's strikes, and up to your vessel for its own. */
export function shaft(brush: Brush, work: StrikeWork, vessel: V, time: number): void {
  const { slot, age } = work;
  const jet = slot === PIECE.artillery || slot === PIECE.strafe;
  const ends = slot === PIECE.artillery ? BOMB.hits : slot === PIECE.strafe ? PASS.opens + 0.4 : (OPENS[slot] ?? FIRES);
  if (age >= ends) return;
  const foot: V = [work.x, work.y + 0.15, work.z];
  const grown = clamp((age - callClock.land) * 3.2);
  const top = along(foot, jet ? [0, 1, 0] : norm(sub(vessel, foot)), 2 + (jet ? 50 : 30) * grown);
  const pulse = 1 + 0.2 * sin(time * 26);
  const on = slot === PIECE.strafe ? 1 - clamp((age - PASS.opens) * 2.5) : 1;
  brush.ribbon(top, foot, 0.04, (jet ? 0.18 : 0.16) * pulse * on, HOT, (jet ? 0.95 : 0.9) * on);
  brush.ribbon(top, foot, jet ? 0.35 : 0.3, jet ? 0.95 : 0.8, HOT, (jet ? 0.17 : 0.15) * on);
}
/** Whether a call's beacon still stands where it landed. */
export const standing = ({ slot, age }: StrikeWork): boolean =>
  age < (slot === PIECE.artillery ? BOMB.hits : slot === PIECE.strafe ? PASS.opens + 0.4 : (OPENS[slot] ?? FIRES));

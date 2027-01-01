import type { MissionKind, Rally, Start } from './rally.ts';

/** The Company can discuss its orders without sharing a manifest, landing mark or receipt. */
export type RadioMission = {
  readonly stage: 'selected' | 'locked' | 'active' | 'refused';
  readonly at: string;
  readonly kind: MissionKind;
  readonly level: number;
};

/** Only joined commanders see the rally. A member waiting at the pads can still hear
 *  what the Company is flying, even if the leader has already picked a different mission. */
export function missionForRadio(
  account: string,
  present: Iterable<{ readonly account: string }>,
  { planned, locked, refused }: Pick<Rally, 'planned' | 'locked' | 'refused'>,
  flight: { readonly start: Pick<Start, 'planned'>; readonly over: number } | null,
): RadioMission | null {
  if (!account || !Array.from(present).some((member) => member.account === account)) return null;
  // The room plays out the final frames after settlement. Neither the finished flight
  // nor the old order still on the pads is a current assignment during that interval.
  if (flight?.over) return null;
  const order = flight?.start.planned ?? planned;
  if (!order) return null;
  const stage = flight ? 'active' : refused ? 'refused' : locked ? 'locked' : 'selected';
  return { stage, at: order.at, kind: order.kind, level: order.level };
}

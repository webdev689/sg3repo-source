import { callClock, PIECE } from '../ordnance/clock.ts';
import type { Profile, Run, Step } from '../run.ts';
import { stageOf } from '../../platform/introStage.ts';
import { handsOf } from '../squad.ts';
import { pieceOf } from '../../platform/ordnance.ts';

export const strikeRadius = 8;
export const fieldCalls = (step: Step) => stageOf(step).fieldSupport;
export const relay = { x: -8.5, z: 196 } as const;
export const canCall = (step: Step, drill: boolean, support: Run['support']) =>
  stageOf(step).heavy ||
  (drill && stageOf(step).heavyLanded) ||
  fieldCalls(step) ||
  (stageOf(step).relay && (support?.available[3] || support?.selected === 4));

type Playback = Pick<Run, 'step' | 'age' | 'ordnance' | 'p' | 'support' | 'squad' | 'brought'>;

/** Keep the target and warning until resolution, even when a wave or an objective
 * changes. A planted beacon stays in one place as the player runs out of its circle, whichever commander threw it. */
export function supportCue(run: Playback) {
  const s = run.support;
  const calls = handsOf(run).flatMap(({ flight }) => flight ?? []);
  const flight =
    calls.find(({ slot, x, z }) => slot === 3 && Math.hypot(x - run.p.x, z - run.p.z) < strikeRadius) ?? s?.flight;
  const elapsed = flight?.age ?? (stageOf(run.step).heavyInbound ? run.age : null);
  const slot = flight?.slot ?? (elapsed !== null ? 1 : s?.selected || (run.ordnance === 'ready' ? 1 : 0));
  const target = flight ?? s?.target;
  const distance = target ? Math.hypot(target.x - run.p.x, target.z - run.p.z) : null;
  const danger = slot === 3 && distance !== null && distance < strikeRadius;
  // Field equipment and vehicles leave the hand at beacon lock. The intro, supplies and
  // Kinetic strike remain on the support clock until impact (support.rs, advance_beacon).
  const duration = run.brought && slot !== 2 && slot !== 3 ? callClock.land : callClock.impact;
  const remaining = elapsed === null ? 0 : Math.max(0, duration - elapsed);
  const detail =
    elapsed === null ? 'ARMED' : elapsed < callClock.release ? 'DRAW' : elapsed < callClock.land ? 'THROWN' : 'LOCK';
  const name = (pieceOf(slot) ?? pieceOf(1)!).name.toUpperCase();
  const ready = Number(!!s?.available[1]) + Number(!!s?.available[2]) + Number(!!s?.available[3]);
  const wait = Math.min(
    s?.crate ? Infinity : (s?.cooldown[1] ?? Infinity),
    s?.strikes ? (s.cooldown[2] ?? Infinity) : Infinity,
  );
  return { elapsed, slot, target, distance, danger, remaining, duration, detail, name, ready, wait };
}

/** Only the piece the rules have in reach can be picked up. */
export const landedNear = ({ landed }: Pick<Run, 'landed'>) => {
  const piece = landed?.find(({ near }) => near);
  return piece && pieceOf(piece.slot);
};

/** Tell the soldier which pack they give up, even if it has no charges left. */
export function landedPrompt(use: string, run: Pick<Run, 'landed' | 'heavy'>, profile: Pick<Profile, 'boostPack'>) {
  const item = landedNear(run);
  if (!item) return;
  const worn = profile.boostPack ? PIECE.boost : run.heavy?.pack !== undefined ? PIECE.pack : undefined;
  if (worn && (item.id === 'boost' || item.id === 'pack')) {
    const previous = pieceOf(worn)!;
    if (item.id !== previous.id) return `${use}   Swap ${previous.name} for ${item.name}`;
  }
  return `${use}   Take the ${item.name}`;
}

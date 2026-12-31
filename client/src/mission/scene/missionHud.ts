// Which kind of mission the run is on, for the compass, the field display and the wrist.
import { choiceBase, shiftListed, shiftHint, shiftOrders, shiftPins, shiftStrip } from './expeditionHud.ts';
import { fieldLock } from './lockHud.ts';
import type { FieldFront } from '../../rules/operation.ts';
import { lineHint, linePin, lineStrip } from './lineHud.ts';
import { quickLabel } from './finds.ts';
import { type LootStatus, openFind } from '../findSource.ts';
import { missionOf, type MissionKinds } from '../activeMission.ts';
import { type Prompt, wayHint } from './wayHud.ts';
import { conquestHint, conquestOrders, conquestPins, conquestStrips } from './conquestHud.ts';
import { postsWanted, type InFight } from './conquestTasks.ts';
import { holdHint, holdOrders, holdPins, holdStrips } from './holdHud.ts';
import { sortieHint, sortieOrders, sortiePins, sortieStrips } from './sortieHud.ts';
import { tasksLeft, tracks, type Place } from './sortieTasks.ts';

export { missionOf };

type On = Parameters<typeof sortiePins>[0] &
  MissionKinds &
  Pick<Partial<InFight>, 'squad'> & { readonly front?: FieldFront<unknown> };

function live(run: On) {
  const mission = run.hold ?? run.sortie;
  return (
    mission && !mission.outcome && (mission.exit.phase === 'locked' || mission.exit.phase === 'ready') && run.front
  );
}

/** `tracked` is the job or the post the player picked on the wrist. */
export function missionPins(run: On, tracked = -1) {
  if (run.expedition) return shiftPins(run, tracked);
  const pins = run.hold ? holdPins(run) : run.conquest ? conquestPins(run, tracked) : sortiePins(run, tracked);
  const front = live(run);
  if (!front) return pins;
  // The first matching unit is the one in the room's order. Its numbered pin leaves space
  // for another crew. Once salvage takes over, the crew can ask for help again.
  const lead = run.sortie?.jobs[0];
  const numbered =
    lead?.mark && !lead.fallback && lead.state !== 'done'
      ? run.sortie?.order === 2
        ? front.sites.find((site) => site.kind === 'recover')
        : run.sortie?.order === 6
          ? front.sites.find((site) => site.kind === 'rescue' || site.kind === 'escort')
          : undefined
      : undefined;
  const call = linePin(run, (run.hold ?? run.sortie)?.exit, numbered);
  if (call) pins.push(call);
  return pins;
}
export function missionStrips(run: On, tracked = -1) {
  if (run.expedition) {
    shiftStrip(run, tracked);
    if (!run.expedition.outcome) fieldLock();
    return;
  }
  if (run.hold) holdStrips(run);
  else if (run.conquest) conquestStrips(run, tracked);
  else sortieStrips(run, tracked);
  if (run.front && !fieldLock() && live(run)) lineStrip(run, (run.hold ?? run.sortie)?.exit);
}
/** Preserve rescue, boarding and objective prompts. Only the room's current
 * search offer can be replaced with the controls for its revealed contents. */
export function missionHint(
  run: On & { readonly lootStatus?: LootStatus },
  use: string,
  inspect?: string,
): Prompt | undefined {
  const base = offerHint(run, use);
  if (!inspect) return base;
  const status = run.lootStatus;
  const source = openFind(run)?.source;
  const packed = status?.packed?.length ? 'Packed ' + quickLabel(status.packed) : undefined;
  if (source && base?.[1]?.progress !== undefined) {
    const count = source.items.length;
    const choice = inspect + '   Inspect';
    if (status?.blocked) return [(packed ?? 'No room') + ' · ' + count + ' left     ' + choice];
    // The room decides which rows fit. Never imply it will take the first
    // weapon when only smaller items or a partial stack can be packed.
    const contents = count === 1 ? quickLabel(source.items) : count + ' stacks';
    return [use + '   Hold to pack · ' + contents + '     ' + choice, { progress: status?.progress ?? 0 }];
  }
  if (!base && packed) return [packed];
  return base;
}

function offerHint(run: On, use: string) {
  if (run.expedition) return shiftHint(run, use);
  // As in an Expedition, boarding takes priority over loot. Keep the gate and dismount
  // controls that can get a soldier to the pad.
  const mission = missionOf(run);
  if (mission && !mission.outcome && (mission.use?.does === 'take' || run.sortie?.use?.does === 'open')) {
    const boarding = wayHint(run, mission.exit);
    if (boarding) return boarding;
  }
  const core = run.hold ? holdHint(run, use) : run.conquest ? conquestHint(run, use) : sortieHint(run, use);
  const front = live(run);
  return core ?? (front ? lineHint(front, use) : undefined);
}
export const missionTasks = (run: On, use: string, tracked = -1) =>
  run.expedition
    ? shiftOrders(run, use, tracked)
    : run.hold
      ? holdOrders(run, use)
      : run.conquest
        ? conquestOrders(run, use, tracked)
        : sortieOrders(run, use, tracked);

/** When the wrist switches to extraction, its inputs must stop picking jobs or posts too. */
function selectable({ sortie, conquest }: MissionKinds) {
  const mission = sortie ?? conquest;
  return mission && !mission.outcome && mission.exit.phase === 'locked';
}

/** Whether the one tracked can still be, or nothing when the wrist lists no choices. */
export function tracking(run: MissionKinds, tracked: number) {
  if (run.expedition) {
    const base = choiceBase(run.expedition);
    return base === undefined ? undefined : tracked === base || tracked === base + 1;
  }
  if (!selectable(run)) return;
  return run.sortie ? tracks({ sortie: run.sortie }, tracked) : !!run.conquest?.posts[tracked];
}
/** The place among them of the first or the second the wrist lists. */
export function listed(
  run: { readonly p: Place; readonly front?: FieldFront<unknown> } & MissionKinds,
  tracked: number,
  second: boolean,
): number | undefined {
  if (run.expedition) return shiftListed(run.expedition, run.p, tracked, second);
  if (!selectable(run)) return;
  const { p, sortie, conquest } = run,
    n = Number(second);
  if (sortie) {
    const task = tasksLeft({ p, sortie, front: run.front }, tracked)[n];
    return task && task.id - 1;
  }
  return conquest && postsWanted({ p, conquest }, tracked)[n]?.index;
}

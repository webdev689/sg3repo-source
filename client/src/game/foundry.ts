import { factions } from '../../../shared/crew/portrait.ts';
import { validLivery } from '../platform/liveries.ts';
import type { Form } from '../platform/missionStage.ts';
import { validVesselName, vesselName } from '../platform/vesselName.ts';
import type { Choice, Menu, MenuSaid } from '../platform/messages.ts';
import type { MissionFile, MissionAct } from '../rules/mission.ts';
import type { Platform } from '../platform/platform.ts';

export function needsFoundry(file: MissionFile) {
  return file.cleared && !file.practice && !file.drill && !file.pledge && file.intro?.commander !== false;
}

function service(file: MissionFile) {
  return file.intro
    ? { survivor: { seed: file.intro.seed, points: file.soldierServicePoints ?? 0, kills: file.intro.kills ?? 0 } }
    : {};
}

export function foundryMenu(file: MissionFile, online: boolean): Extract<Menu, { kind: 'foundry' }> {
  return {
    kind: 'foundry',
    alias: file.alias,
    vessel: vesselName(file.intro),
    livery: file.intro?.livery ?? -1,
    online,
    returning: !!file.cleared,
    ...service(file),
  };
}

export function signRecord(profile: MissionFile, faction: string): MissionAct | null {
  const foundry = factions.findIndex((name) => name === faction);
  if (foundry < 0 || profile.pledge || profile.practice || profile.drill) return null;
  return { pledge: { origin: profile.origin, path: profile.path, foundry } };
}

type CreationChoice = Extract<
  Choice,
  {
    kind:
      | 'commission'
      | 'livery'
      | 'look'
      | 'confirmLook'
      | 'history'
      | 'editLook'
      | 'backHistory'
      | 'signPledge'
      | 'confirmHistory';
  }
>;
type CreationChange =
  | { preview: Partial<Pick<MissionFile, 'look' | 'origin' | 'path' | 'intro'>> }
  | { open: 'history' | 'foundry' }
  | { act: MissionAct };

/** A paint or background preview stays local. Only a confirmed form can submit a room act.
 * The final pledge panel runs over history for a new commander or orbit for a returning one. */
export function creationChoice(
  choice: CreationChoice,
  profile: MissionFile,
  form: Form | null,
  signing: boolean,
): CreationChange | null {
  const { origin, path } = profile;
  switch (choice.kind) {
    case 'commission':
    case 'livery': {
      const { livery } = choice;
      const { intro } = profile;
      if (!intro || form !== 'commission' || !validLivery(livery)) return null;
      if (choice.kind === 'livery') {
        const vessel = validVesselName(choice.vessel) ? choice.vessel : '';
        return { preview: { intro: { ...intro, vessel, livery } } };
      }
      return validVesselName(choice.name) ? { act: { commission: { name: choice.name, livery } } } : null;
    }
    case 'look':
      return form === 'create' ? { preview: { look: choice.look } } : null;
    case 'confirmLook':
      return form === 'create' ? { act: { look: profile.look } } : null;
    case 'signPledge': {
      const act = signing && signRecord(profile, choice.faction);
      return act ? { act } : null;
    }
    case 'history':
      return form === 'history' ? { preview: { origin: choice.origin, path: choice.path } } : null;
    case 'editLook':
      return form === 'history' ? { act: { editLook: { origin, path } } } : null;
    case 'backHistory':
      return form === 'history' && signing ? { open: 'history' } : null;
    case 'confirmHistory':
      if (form !== 'history') return null;
      return profile.intro ? { open: 'foundry' } : { act: { history: { origin, path } } };
  }
}

/** Enlist only after authoritative confirmation. Reconcile a missed local write on resume. */
export function crewUpdates(platform: Pick<Platform, 'menus'>) {
  let previous = '';
  return (file: MissionFile | undefined, slot: number) => {
    if (!file?.pledge || file.practice || file.drill) {
      previous = '';
      return;
    }
    const key = JSON.stringify([slot, file.alias, file.pledge, file.intro?.seed]);
    if (key === previous) return;
    previous = key;
    const message: MenuSaid = { kind: 'enlist', alias: file.alias, faction: file.pledge, slot, ...service(file) };
    platform.menus(message);
  };
}

import { factions } from '../../../shared/crew/portrait.ts';
import { validLivery } from '../platform/liveries.ts';
import type { Form } from '../platform/missionStage.ts';
import { validVesselName, vesselName } from '../platform/vesselName.ts';
import { type CrewOwner, crewOwner, serviceOf } from '../../../shared/crew/crewOwner.ts';
import type { Choice, Menu } from '../platform/messages.ts';
import type { MissionFile, MissionAct } from '../rules/mission.ts';

export function needsFoundry(file: MissionFile) {
  return file.cleared && !file.practice && !file.drill && !file.pledge && file.intro?.commander !== false;
}

export function foundryMenu(file: MissionFile, online: boolean): Extract<Menu, { kind: 'foundry' }> {
  return {
    kind: 'foundry',
    alias: file.alias,
    vessel: vesselName(file.intro),
    livery: file.intro?.livery ?? -1,
    online,
    returning: !!file.cleared,
    ...serviceOf(file),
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
      | 'module'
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
        return { preview: { intro: { ...intro, vessel, livery, modules: choice.modules } } };
      }
      return validVesselName(choice.name) ? { act: { commission: { name: choice.name, livery } } } : null;
    }
    case 'module':
      return profile.intro && form === 'commission' ? { act: { module: choice.module } } : null;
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

/** Calls `serves` as the commander's file first says whose crew it is, and each time their missions pay. Enlist only
 *  after authoritative confirmation. Reconcile a missed write on resume. */
export function crewUpdates(serves: (owner: CrewOwner, slot: number) => void) {
  let previous = '';
  return (file: MissionFile | undefined, slot: number) => {
    const owner = file ? crewOwner(file) : null;
    const key = owner ? JSON.stringify([slot, owner.alias, owner.faction, owner.survivor?.seed, owner.earned]) : '';
    if (key === previous) return;
    previous = key;
    if (owner) serves(owner, slot);
  };
}

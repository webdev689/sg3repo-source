// The room saves one seed. Opening a menu or re-entering a checkpoint must
// never draw from a fresh pool, nor write a hire to the local recruit desk.
import { fieldLook, starfarerLook } from '../../../shared/crew/portrait.ts';
import { style, type Field } from '../../../shared/crew/look.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord, type Starfarer } from '../../../shared/crew/starfarer.ts';
import type { FieldSoldier } from '../../../shared/fieldSoldier.ts';

interface Pilot {
  readonly alias: string;
  readonly look: Readonly<Record<Field, number>>;
  readonly intro?: { readonly seed: number; readonly kills?: number };
  readonly soldierServicePoints?: number;
  readonly practice?: boolean;
  readonly drill?: boolean;
  /** The drill's own trial of a bionic hand. */
  readonly steel?: boolean;
  /** Who the player is on a mission. */
  readonly pilot?: Starfarer;
}

interface FieldIdentity {
  readonly name: string;
  readonly call: string;
  readonly look: Pilot['look'];
  readonly soldier: Starfarer | null;
}

/** The hand on the gun: metal for whoever has a bionic arm, else of the soldier's skin. */
export function handOf(run: { readonly soldier?: FieldSoldier }, profile: Pilot) {
  if (run.soldier?.bionicArm || (profile.steel && profile.drill)) return 'Bionic';
  return fieldIdentity(profile).look.skin;
}

// Several render passes need the same member each frame. The room can send
// a fresh profile object at every tick, so cache by identity, not reference.
let last: { seed: number; owner: string; points: number; identity: FieldIdentity } | undefined;

/** A soldier of the crew as they are drawn on a mission, in their faction's attire: the same object for the same
 *  record. */
const members = new WeakMap<Starfarer, FieldIdentity>();
export function memberIdentity(soldier: Starfarer): FieldIdentity {
  let member = members.get(soldier);
  if (!member) {
    const { name, call, seed, faction } = soldier;
    members.set(soldier, (member = { name, call, look: fieldLook(seed, faction), soldier }));
  }
  return member;
}

export function fieldIdentity(profile: Pilot): FieldIdentity {
  if (profile.pilot) return memberIdentity(profile.pilot);
  const { intro, alias, look, soldierServicePoints: points = 0 } = profile;
  if (!intro || !alias || profile.practice || profile.drill) return { name: alias, call: alias, look, soldier: null };
  const { seed, kills = 0 } = intro;
  if (last && last.seed === seed && last.owner === alias && last.points === points && last.identity.soldier) {
    // The room can roll the tally back on a retry. Leave existing pause snapshots intact.
    const soldier = last.identity.soldier;
    if (soldier.kills !== kills) last.identity = { ...last.identity, soldier: { ...soldier, kills } };
    return last.identity;
  }
  const recruit = openingRecruit(alias, { seed, points, kills });
  const soldier = starfarerRecord(recruit, alias);
  if (!soldier) throw Error('Invalid opening Starfarer.');
  const identity = {
    name: soldier.name,
    call: soldier.call,
    look: style(starfarerLook(soldier.seed, soldier.faction)),
    soldier,
  };
  last = { seed, owner: alias, points, identity };
  return identity;
}

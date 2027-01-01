import type { Look } from '../crew/look.ts';
import type { Member, Sigil } from './types.ts';
import { guns, axisTuning } from './catalog.ts';
import type { ArmoryChoice, Foundry } from '../armory.ts';
export type Equipment = Pick<Member, 'equipped' | 'dress'> & { sigil?: Sigil };

// The Union feature owns the optional extensions to the portable crew records.
// An undressed roster still uses the identical base schema and identity.
declare module '../crew/recruitRoster.ts' {
  interface Roster {
    unionKit?: Equipment | null;
  }
}
declare module '../crew/starfarer.ts' {
  interface Starfarer {
    uniform?: Dress;
  }
}
export function uniform(member: Member, sigil?: Sigil): Equipment | null {
  const { equipped, dress } = member;
  return equipped.length || dress ? { equipped, ...(dress && { dress }), ...(sigil && { sigil }) } : null;
}

export function issue(equipment: Equipment | null | undefined, foundry: Foundry): ArmoryChoice | null {
  const frame = equipment?.equipped.find((key) => guns.includes(key));
  if (!frame) return null;
  const common = { foundry, tuning: axisTuning(frame) };
  if (frame === 'veil') return { ...common, variant: 4, sight: 2, skin: 'nebula' };
  if (frame === 'shatter') return { ...common, variant: 7, sight: 0, skin: 'faultline' };
  return { ...common, variant: 3, sight: 1, skin: 'undertow' };
}

export interface Dress {
  outfit: boolean;
  headgear: number;
  sigil?: Sigil;
}
export function dressFor(kit: Equipment | null | undefined, serial: number): Dress | undefined {
  if (!kit || !Array.isArray(kit.equipped)) return;
  const choice =
    kit.dress?.[String(serial)] ?? (kit.equipped.includes('starfarer') ? { outfit: true, headgear: 0 } : null);
  if (!choice || !Number.isInteger(choice.headgear) || choice.headgear < 0 || choice.headgear > 3) return;
  return { ...choice, ...(choice.outfit && kit.sigil && { sigil: kit.sigil }) };
}
export function dressedLook(original: Look, dress?: Dress) {
  if (!dress) return original;
  return {
    ...original,
    ...(dress.outfit && { outfit: 7 }),
    ...(dress.headgear && { headset: dress.headgear === 3 ? 0 : dress.headgear }),
  };
}

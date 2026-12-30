// How whoever the player goes down as stands, for the page's bars and the pause card to read.
import type { FieldSoldier } from '../../../shared/fieldSoldier.ts';

type Deployed = { readonly p: { readonly hp: number }; readonly soldier?: FieldSoldier };

export const fullHealth = (run: Pick<Deployed, 'soldier'>) => run.soldier?.maxHp ?? 100;
/** Whether a Medpatch would heal them: hurt, with an arm it works on. */
export const patchable = (run: Deployed) => run.p.hp < fullHealth(run) && !run.soldier?.bionicArm;

/** How many the utility slot has left: the room's count, which takes in the pack's spares, or the issued Medpatches of
 *  `file` until it says. */
export const utilityStock = (
  run: { readonly utility?: { readonly stock: number } | null; readonly utilityEmpty?: true },
  file: { readonly haul?: { readonly field: { readonly medkit: readonly number[] } } | null },
) =>
  run.utility?.stock ?? (run.utilityEmpty ? 0 : (file.haul?.field.medkit.reduce((sum, count) => sum + count, 0) ?? 0));

/** The health Second Wind works below and up to (`second_wind.rs`). */
export const ceiling = 50;

/** What Second Wind is about, for whoever holds it. */
function windStatus({ p, soldier }: Deployed) {
  const wind = soldier?.wind;
  if (!wind) return;
  let status = 'Healing';
  if (p.hp <= 0) status = 'Down';
  else if (wind.left <= 0) status = 'Spent';
  else if (p.hp >= ceiling) status = 'At least half health';
  else if (wind.wait > 0) status = `Wait ${Math.ceil(wind.wait)} s`;
  return `Second Wind · ${status} · ${Math.round(wind.left)} HP left`;
}

/** Who the soldier is and how the deployment has gone for them, as the pause card words it. */
export interface ServiceReadings extends Pick<FieldSoldier, 'maxHp' | 'maxStamina' | 'damage' | 'healed' | 'downs'> {
  readonly lowHp: boolean;
  readonly wind?: string;
}

/** What the pause menu reads of the deployment. */
export function serviceReadings(run: Deployed): ServiceReadings | undefined {
  const { soldier } = run;
  if (!soldier) return;
  const { maxHp, maxStamina, low: lowHp, damage, healed, downs } = soldier;
  const wind = windStatus(run);
  return { maxHp, maxStamina, lowHp, damage, healed, downs, ...(wind && { wind }) };
}

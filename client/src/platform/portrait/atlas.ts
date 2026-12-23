// The original Commander v5 rig serves both actors. Only small comms portraits use the mission's skin ramps.
import { artAt } from '../art.ts';
import type { Ramp } from '../../../../shared/crew/look.ts';
import { validateRig, type Rig } from './rig.ts';

export let rig: Rig;
export let skins: readonly Ramp[] = [];
let loading: Promise<void> | undefined;

async function prepare(): Promise<void> {
  const [bones, ramps] = await Promise.all([fetch(artAt('mission/crew/rig')), fetch(artAt('mission/crew/skin'))]);
  if (!bones.ok || !ramps.ok) throw Error('Commander kit failed to load');
  const [data, table] = await Promise.all([bones.json() as Promise<Rig>, ramps.json() as Promise<unknown>]);
  if (!Array.isArray(table) || table.length !== 6 || !table.every((row) => Array.isArray(row) && row.length === 7))
    throw Error('Crew skin ramps failed to read');
  skins = table as Ramp[];
  rig = validateRig(data);
}

/** The kit, loaded once; a load that failed is tried again at the next ask. */
export function load(): Promise<void> {
  return (loading ??= prepare().catch((error: unknown) => {
    loading = undefined;
    throw error;
  }));
}

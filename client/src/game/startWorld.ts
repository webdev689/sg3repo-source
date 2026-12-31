import { worldAtlas } from '../gpu/conquestAtlas.ts';
import { loadTravel } from '../mission/crew/combat.ts';
import { loadCompany } from '../rules/company.ts';
import { loadMission } from '../rules/mission.ts';
import type { Kit } from './missionRoute.ts';
import type { Stamps } from '../gpu/gpuTimer.ts';
import type { Platform } from '../platform/platform.ts';
import { Keel } from '../mission/keel/keel.ts';
import { renderer } from '../mission/render/renderer.ts';
import { followBlood, loadAftermath } from '../mission/hostiles/aftermath.ts';
import { bootParts } from './bootParts.ts';
import type { Layers } from './layers.ts';

// The deck, live play and practice bays share the same device, world renderer and compiled mission.
export async function startWorld(device: GPUDevice, layers: Layers, stamps: Stamps, platform: Platform) {
  const blood = platform.prefs?.blood !== false;
  const booted = Promise.all([
    renderer(device, () => layers.world, stamps),
    bootParts(),
    Keel.prepare(device, layers.bridge.format, stamps),
    loadAftermath(blood),
  ]);
  const [world, [mission, poster]] = await booted.catch((error: unknown) => {
    const why = error instanceof Error ? error.message : String(error);
    platform.menus({ kind: 'loading', loading: { kind: 'failed', why } });
    throw error;
  });
  followBlood(blood, 'Dorset');

  return { world, mission, poster };
}

/** Only a deployment needs the field renderer and Company predictor. A local inspector shares
 *  its separate compiled module between the two rules instances, never with the campaign. */
export async function startField(
  device: GPUDevice,
  layers: Layers,
  stamps: Stamps,
  company: boolean,
  developer?: Promise<WebAssembly.Module>,
): Promise<Kit> {
  const [rules, pen, shared] = await Promise.all([
    loadMission(developer),
    renderer(device, () => layers.world, stamps, true, worldAtlas(device)),
    company ? loadCompany(developer) : undefined,
    loadTravel(),
  ]);
  return shared ? [rules, pen, shared] : [rules, pen];
}

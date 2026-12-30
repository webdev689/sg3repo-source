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

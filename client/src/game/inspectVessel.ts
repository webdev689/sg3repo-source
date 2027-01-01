import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';
import { look } from '../mission/keel/frame.ts';
import { Inspection } from '../mission/keel/inspection.ts';
import { Keel } from '../mission/keel/keel.ts';
import { tiersOf } from '../platform/vesselModules.ts';

const width = 960,
  height = 540;
const { eye, hfov } = new Inspection().camera('ship', 0, width / height, true);

/** One transparent Operations view of the inspected commander's own fitted Keel.
 * The page owns the transferred picture. The worker keeps no per-player surface. */
export function sightVessel(
  device: GPUDevice,
  format: GPUTextureFormat,
  profile: CommanderDisplay,
): ImageBitmap | undefined {
  if (!profile.vessel || typeof OffscreenCanvas === 'undefined') return;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!context) return;
  const { vessel, livery, modules, foundry, union } = profile;
  // Keep the Operations angle and center the hull as the nacelles, mast and launch bay extend its silhouette.
  const { bays, drives, bridge } = tiersOf(modules);
  const x = drives >= 2 ? -0.5 : -1.5;
  const y = (bridge ? 0.2 : -0.7) - (bays >= 2 ? 0.7 : 0);
  const camera = look({ eye, hfov, target: [x, y, 0] });
  try {
    context.configure({ device, format, alphaMode: 'premultiplied' });
    Keel.inspect(camera, context.getCurrentTexture(), {
      intro: { vessel, livery, modules },
      pledge: foundry,
      // An omitted override would paint the viewer's own insignia on a visitor.
      unionSigil: union?.insignia ? union.sigil : null,
    });
    return canvas.transferToImageBitmap();
  } finally {
    context.unconfigure();
  }
}

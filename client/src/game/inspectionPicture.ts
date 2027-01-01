import type { InspectionPicture, InspectionRequest } from '../platform/inspection.ts';
import { inspectCommander } from './inspectCommander.ts';
import { sightVessel } from './inspectVessel.ts';

/** A missing atlas or lost GPU surface must leave the other view and the service record usable. */
export function inspectionPicture(
  device: GPUDevice,
  format: GPUTextureFormat,
  { ask, commander }: InspectionRequest,
): InspectionPicture {
  let actor: ImageData | undefined;
  let vessel: ImageBitmap | undefined;
  try {
    if (commander.look)
      actor = inspectCommander(commander.look, commander.union?.outfit ? commander.union.sigil : undefined);
  } catch {
    actor = undefined;
  }
  try {
    vessel = sightVessel(device, format, commander);
  } catch {
    vessel = undefined;
  }
  return { kind: 'inspection', ask, ...(actor && { actor }), ...(vessel && { vessel }) };
}

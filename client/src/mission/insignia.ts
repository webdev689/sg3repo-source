import { emblems } from '../platform/envoys.ts';
import { artPicture } from './fetch.ts';

// Both the ship painter and the Court retain the approved transparent envoy marks.
let art: Promise<(ImageBitmap | null)[]> | undefined;
export function insignia() {
  return (art ??= Promise.all(emblems.map((id) => artPicture(id).catch(() => null))));
}

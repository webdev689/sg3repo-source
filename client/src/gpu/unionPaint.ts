// Only repaint the two original enamel materials, retaining each triangle's
// baked incident light, the unpainted fittings and every Foundry drive.
import { tints } from '../../../shared/union/catalog.ts';
import type { HullFace } from './capitalHulls.ts';

export function frigateColor(face: HullFace, paint: number): string {
  const tone = tints[paint];
  if (!tone || face.enamel === undefined) return face.color;
  const rgb = Number.parseInt(tone.slice(1), 16);
  const channel = (offset: number) => Math.min(255, Math.round(((rgb >> offset) & 255) * face.enamel!));
  return '#' + (channel(16) * 65536 + channel(8) * 256 + channel(0)).toString(16).padStart(6, '0');
}

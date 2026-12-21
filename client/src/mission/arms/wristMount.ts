// Pixel coordinates are relative to the centre of the transponder. The extra
// run of forearm exits below the picture even at ultrawide aspect ratios.
import { hand, mechanical, steelRamp } from './wristHand.ts';

export const mount = { width: 400, height: 96, x: 304, y: 48 } as const;
const { width, x: cx, y: cy } = mount;
type Pixels = Pick<ImageData, 'width' | 'height' | 'data'>;
const words = (p: Pixels) => new Uint32Array(p.data.buffer, p.data.byteOffset, p.data.byteLength / 4);

/**
 * Register armory cel 1 along the straight line from elbow to wrist.
 * Perspective widens the silhouette symmetrically, leaving the centre
 * fixed behind the watch. Only the fingers in the checking cel curl.
 */
export function fitWrist(forearm: Pixels, target: Pixels, skin: readonly number[] | undefined) {
  const source = words(forearm);
  const out = words(target);
  out.fill(0);
  // Join the hand at the wrist crease. The atlas wrist is at (155,81) and the
  // shaft runs 8 pixels right for every 6 pixels up the source.
  const seam = 17;
  for (let along = -cx; along < seam; along++) {
    const radius = Math.round(14 + Math.min(14, Math.max(0, 14 - along) * 0.094));
    let u = along / 1.22;
    // Outside the atlas repeat only an unjointed section, in full 8:6 steps.
    if (u < -130) u += 80 * Math.ceil((-130 - u) / 80);
    for (let across = -radius; across <= radius; across++) {
      const v = 0.5 + (across / radius) * (along > 10 ? 7.5 : 9);
      const x = Math.floor(155 + 0.8 * u + 0.6 * v);
      const y = Math.floor(81 - 0.6 * u + 0.8 * v);
      out[(cy + across) * width + cx + along] = source[y * forearm.width + x]!;
    }
  }
  const rows = skin ? hand : mechanical;
  const palette = skin ?? steelRamp;
  for (let row = 0; row < rows.length; row++) {
    const line = rows[row]!;
    const start = (cy - 18 + row) * width + cx + seam;
    for (let x = 0; x < line.length; x++) {
      if (line[x] !== '.') out[start + x] = palette[Number.parseInt(line[x]!, 17)]!;
    }
  }
}

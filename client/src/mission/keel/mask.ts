// The Keel's silhouette for the crossing (`Keel.mask`, painted in `prepare` in The Hollow Orbit's `src/deck.js`):
// an orthographic view of the hull, every triangle of the modules the ship carries filled and stroked in one dark ink,
// 768 by 294.
import { type Group, shown, type Tiers, VERTEX_BYTES } from './frame.ts';

/** The silhouette's size in pixels. */
export const MASK_SIZE = [768, 294] as const;

/** What of a 2D context the silhouette paints with. */
export type Ink = Pick<
  OffscreenCanvasRenderingContext2D,
  'fillStyle' | 'strokeStyle' | 'beginPath' | 'lineTo' | 'closePath' | 'stroke' | 'fill'
>;

/** Paints the silhouette of `exterior`, as `state` fits it out, with `ctx`. */
export function paintMask(ctx: Ink, exterior: { groups: readonly Group[]; buffer: ArrayBuffer }, state: Tiers): void {
  // Orthographic Keel silhouette from the exact assembled hull triangles.
  ctx.fillStyle = '#050811';
  const a = new DataView(exterior.buffer);
  for (const group of exterior.groups) {
    if (!shown(group, state)) continue;
    for (let i = group.first; i < group.first + group.count; i += 3) {
      ctx.beginPath();
      for (let j = i; j < i + 3; j++) {
        const k = j * VERTEX_BYTES,
          x = a.getFloat32(k, true),
          y = a.getFloat32(k + 4, true),
          z = a.getFloat32(k + 8, true);
        ctx.lineTo(384 + x * 41 - z * 6, 160 - y * 40 + z * 10);
      }
      ctx.closePath();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.stroke();
      ctx.fill();
    }
  }
}

import type { City } from './raumData.ts';

type Component = { readonly vertices: Float32Array; readonly texture: OffscreenCanvas };
export type MotorPool = Record<'hull' | 'turret' | 'barrel' | 'fl' | 'fr' | 'rl' | 'rr', Component>;

/** Park the approved field rig on the two wheel cradles of Bastion Row.
 * The entire rig stays in its original metre scale. Lower just the traverse
 * ring and barrel onto the bench for the fitter to work on. Preserve the
 * original baked vertex lighting and UVs rather than shading the paint twice. */
export function hoistPanther(city: City, rig: MotorPool, first: number) {
  const groups = ['hull', 'fl', 'fr', 'rl', 'rr', 'turret', 'barrel'] as const;
  const count = groups.reduce((n, key) => n + rig[key].vertices.length / 8, 0);
  const mesh = new Float32Array(count * 12);
  let off = 0;
  for (const key of groups) {
    const stripped = key === 'turret' || key === 'barrel';
    const data = rig[key].vertices;
    for (let i = 0; i < data.length; i += 8) {
      // Local +Z is south, local +X west. The field's right is east.
      mesh[off] = 15.5 - (stripped ? 8.78 : 7.42) + data[i]!;
      mesh[off + 1] = (stripped ? -1.16 : 2.26) + data[i + 1]!;
      mesh[off + 2] = 24 + (stripped ? 26.83 : 26.41) + data[i + 2]!;
      mesh[off + 4] = 1;
      for (let j = 0; j < 5; j++) mesh[off + 6 + j] = data[i + 3 + j]!;
      mesh[off + 11] = 47;
      off += 12;
    }
  }
  city.parts.push({
    id: 'Bastion Row / Panther hoist',
    first,
    count,
    min: [6, 1, 47],
    max: [9.6, 4.6, 53.3],
    track: [],
  });
  return mesh;
}

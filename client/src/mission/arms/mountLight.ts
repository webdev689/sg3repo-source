// A fitting in the R8 pack was outlined against empty space, before being laid on
// the rail. Resolve the silhouette of the assembled gun at the receiver's 2× pitch.
import type { WeaponSkin } from '../../../../shared/armory.ts';
import type { Firearm } from './firearmAtlas.ts';
import { hasPrismBand, offAxisGlass } from './offAxisGlass.ts';
import { housingTone, inkHousing } from './opticInk.ts';
import { metalTones } from './reloadLight.ts';

/** Coverage is the body at native pitch with one extra sample outside the fitting on
 * each side. A mounting foot commonly ends on the very last row of the cropped tile. */
export function finishMount(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  coverage: Uint8Array,
  view: Pick<Firearm, 'zoom'>,
  finish?: WeaponSkin,
  shotAge = 74,
) {
  const ink = new Uint32Array(data.buffer, data.byteOffset, w * h);
  const native = ink.slice();
  const ramp = metalTones();
  const pitch = (w >> 1) + 2;
  const sample = (x: number, y: number) => (x < 0 || x >= w || y < 0 || y >= h ? 0 : native[y * w + x]!);
  const body = (x: number, y: number) => coverage[((y >> 1) + 1) * pitch + (x >> 1) + 1] === 255;
  // Work before sealing. The glass and steel share colours once the prism is opaque.
  for (let i = 0; i < native.length; i++) {
    const tone = ramp.get(native[i]!);
    if (tone?.level !== 0) continue;
    const x = i % w,
      y = Math.floor(i / w);
    let contact = 0,
      outline = false,
      face = tone;
    for (const d of [-1, 1]) {
      for (const horizontal of [true, false]) {
        const dx = horizontal ? d : 0,
          dy = horizontal ? 0 : d;
        const u = x + dx,
          v = y + dy;
        if (!sample(u, v) && !body(u, v)) outline = true;
        // Follow the face one native texel inward. A dark gasket or a recess bounded by
        // other optic pixels has no exposed side and retains its authored contrast.
        for (let n = 1; n <= 2; n++) {
          const a = x + dx * n,
            b = y + dy * n;
          if (sample(a, b)) continue;
          if (body(a, b)) contact = Math.max(contact, 3 - n);
          const neighbour = ramp.get(sample(x - dx * (3 - n), y - dy * (3 - n)));
          if (neighbour && neighbour.level > face.level) face = neighbour;
          break;
        }
      }
    }
    // At a corner one side can see sky while the next is flush with the
    // receiver. Carry the material shadow right up to that point.
    if (outline && contact < 2) continue;
    // Match the housing's display ramp. Using the old receiver ramp here
    // can make the foot brighter than the painted face above it.
    if (contact) ink[i] = housingTone(face.material, Math.max(1, face.level - 1));
    else if (face.level) ink[i] = housingTone(face.material, face.level);
  }
  // The R8 Meridian has its own alpha-coded optical surface. Resolve the
  // mask while that information still exists, before sealing the prism.
  const closed = view.zoom >= 1.5 && !(view.zoom === 2 && hasPrismBand(native));
  const housing = inkHousing(ink, native, w, closed, finish, shotAge);
  offAxisGlass(data, w, h, view);
  // Reuse the source buffer for the isolated housing. Neither open glass nor an
  // illuminated accent should receive the room lamp twice over the finished gun.
  for (let i = 0; i < native.length; i++) native[i] = housing[i] ? ink[i]! : 0;
  return new Uint8ClampedArray(native.buffer);
}

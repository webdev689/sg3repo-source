// What the Keel's renderer settles before the GPU draws (`gpuRenderer` in The Hollow Orbit's `assets/keel.js`): the
// 20-byte vertex, the ship's gzipped buffer, which groups a frame draws, and the camera's basis and focal lengths.

import type { Orbit } from '../../gpu/bridge.ts';
import type { Slot } from './pixels.ts';

/** One draw of a ship: a run of its triangles, shown by its module slot's tier, in a zone of the deck. */
export interface Group {
  name: string;
  slot: string;
  tier: number;
  zone: string;
  /** First instance selects a moving bulkhead leaf, zero for static steel. */
  slide?: number;
  first: number;
  count: number;
}

/** The tier each module slot (`bays`, `drives`, `bridge`) carries. */
export type Tiers = Readonly<Record<string, number>>;

/** A camera on the Keel: its eye, its yaw and pitch (radians), and its horizontal field of view (degrees). */
export interface DeckCamera {
  eye: readonly [number, number, number];
  yaw: number;
  pitch: number;
  hfov: number;
  orbit?: Orbit;
  /** Fit an exterior view to the left half of the registry. */
  preview?: boolean;
  gaps?: readonly [number, number];
}

/** Bytes of one vertex: position f32×3, uv unorm16×2, lighting unorm8×4. */
export const VERTEX_BYTES = 20;

/** RGB carries baked light. Alpha carries emission weight, with values 1 and 2 reserved aboard
 *  for polished metal and glass. */
export const VERTEX: GPUVertexBufferLayout = {
  arrayStride: VERTEX_BYTES,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'unorm16x2' },
    { shaderLocation: 2, offset: 16, format: 'unorm8x4' },
  ],
};

/** Whether the ship carries `g`: fixed, or fitted at its slot's level. What a basic slot shows goes with its first
 *  upgrade, and each level keeps what the ones before it added. */
export function shown(g: Group, state: Tiers): boolean {
  if (g.slot === 'fixed') return true;
  const level = state[g.slot] ?? 0;
  return g.tier === 0 ? level === 0 : level >= g.tier;
}

/** Whether `g` is left out from `cam` on a picture `aspect` wide: from the command bay looking forward, at a field of
 *  view no wider than 110°, nothing outside the command zone can be seen. */
export function culled(g: Group, cam: DeckCamera, aspect: number): boolean {
  const { eye, yaw, pitch, hfov } = cam;
  return (
    g.zone !== 'command' &&
    eye[2] < -5.4 &&
    Math.cos(yaw) > 0.93 &&
    Math.abs(pitch) < 0.45 &&
    hfov <= 110 &&
    aspect > 1.2
  );
}

/** The scene shader's `View` for `cam` on a `w` by `h` picture: eye and fog, the right, up and forward directions, each
 *  before one ink of the `lamps` inside, and the focal lengths, filled out to the 80 bytes a uniform of its shape
 *  takes. */
export function viewOf(
  cam: DeckCamera,
  w: number,
  h: number,
  atmospheric: number,
  [red = 1, green = 1, blue = 1]: readonly number[] = [],
): Float32Array {
  const { eye, yaw, pitch, hfov } = cam;
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const f = 1 / Math.tan((hfov * Math.PI) / 360);
  // prettier-ignore
  return new Float32Array([
    ...eye, atmospheric,
    cy, 0, sy, red,
    -sy * sp, cp, cy * sp, green,
    sy * cp, sp, -cy * cp, blue,
    f, (f * w) / h, ...(cam.gaps ?? [0, 0]),
  ]);
}

/** The field of view across a `w` by `h` picture, degrees, that shows at least what `hfov` shows across a 16∶9 one:
 *  wider on a wider picture, which keeps the vertical; the same on a narrower one, which sees more above and below. */
export function widened(hfov: number, w: number, h: number): number {
  const wide = w / h / (16 / 9);
  return wide > 1 ? (2 * Math.atan(Math.tan((hfov * Math.PI) / 360) * wide) * 180) / Math.PI : hfov;
}

/** A camera at `eye` looking at `target`, `hfov` degrees across. */
export function look({
  eye,
  target,
  hfov,
}: {
  eye: readonly [number, number, number];
  target: readonly [number, number, number];
  hfov: number;
}): DeckCamera {
  const [x, y, z] = target.map((v, i) => v - eye[i]!) as [number, number, number];
  return { eye: [...eye], yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)), hfov };
}

// The old command bay's sky is no longer drawn. Its slot can hold the new
// door sign without moving a single baked UV on the rest of the deck.
export const relaySign = { w: 288, h: 150 } as const;
const title = 'FIRING RANGE';
export const rangeSign = { title, w: title.length * 6 - 1, h: 7 } as const;

/** Keep the passage, crew recess, Operations and hangar at their authored coordinates.
 *  The first threshold feet are at -5.126, the old bay furniture starts at -5.78.
 *  The bay's glazing alone showed the painted sky, the dearest tile of the atlas, so that is not painted either. */
export function joinedDeck<
  T extends { groups: Group[]; blocks?: readonly { z: number }[]; atlas: { tiles: Readonly<Record<string, Slot>> } },
>(deck: T) {
  const tiles = Object.fromEntries(Object.entries(deck.atlas.tiles).filter(([key]) => key !== 'sky'));
  const sky = deck.atlas.tiles['sky'];
  const { w, h } = rangeSign;
  if (sky && sky.w >= w && sky.h >= h) tiles['litRange'] ??= { x: sky.x, y: sky.y, w, h };
  // The service display and range header share the retired sky slot, with separate mip gutters.
  if (sky && sky.w >= relaySign.w && sky.h >= 16 + relaySign.h)
    tiles['litSolRelay'] ??= { x: sky.x, y: sky.y + 16, ...relaySign };
  return {
    ...deck,
    atlas: { ...deck.atlas, tiles },
    groups: deck.groups.filter((g) => g.zone !== 'command'),
    blocks: deck.blocks?.filter((b) => b.z >= -5.5) ?? [],
  };
}

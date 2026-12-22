// What the Keel's renderer settles before the GPU draws (`gpuRenderer` in The Hollow Orbit's `assets/keel.js`): the
// 20-byte vertex, the ship's gzipped buffer, which groups a frame draws, and the camera's basis and focal lengths.

/** One draw of a ship: a run of its triangles, shown by its module slot's tier, in a zone of the deck. */
export interface Group {
  name: string;
  slot: string;
  tier: number;
  zone: string;
  first: number;
  count: number;
}

/** The tier each module slot (`bays`, `drives`, `bridge`) carries. */
export type Tiers = Readonly<Record<string, unknown>>;

/** A camera on the Keel: its eye, its yaw and pitch (radians), its horizontal field of view (degrees), and the
 *  galaxy chart's turn (radians). */
export interface DeckCamera {
  eye: readonly [number, number, number];
  yaw: number;
  pitch: number;
  hfov: number;
  rotation?: number;
  orbit?: { time: number; planet: string };
  /** Fit an exterior view to the left half of the registry. */
  preview?: boolean;
}

/** Bytes of one vertex: position f32×3, uv unorm16×2, lighting unorm8×4. */
export const VERTEX_BYTES = 20;

/** The vertex as the GPU reads it: rgb of the lighting is the baked light, a its emission weight. */
export const VERTEX: GPUVertexBufferLayout = {
  arrayStride: VERTEX_BYTES,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'unorm16x2' },
    { shaderLocation: 2, offset: 16, format: 'unorm8x4' },
  ],
};

/** The bytes of a gzipped stream. */
export function inflate(stream: ReadableStream<BufferSource>): Promise<ArrayBuffer> {
  return new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Whether the ship carries `g`: fixed, or its slot's tier. */
export const shown = (g: Group, state: Tiers): boolean => g.slot === 'fixed' || state[g.slot] === g.tier;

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

/** The scene shader's `View` for `cam` on a `w` by `h` picture: eye and fog, the right, up and forward directions,
 *  the focal lengths, and the Chart projection's spin (sine and cosine; none where its sine is 0). */
export function viewOf(
  cam: DeckCamera,
  w: number,
  h: number,
  atmospheric: number,
  spin: readonly [number, number],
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
    cy, 0, sy, 0,
    -sy * sp, cp, cy * sp, 0,
    sy * cp, sp, -cy * cp, 0,
    f, (f * w) / h, ...spin,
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

/** Keep the passage, crew recess, Operations and hangar at their authored coordinates.
 *  The first threshold feet are at -5.126, the old bay furniture starts at -5.78. */
export function joinedDeck<T extends { groups: Group[]; blocks?: readonly { z: number }[] }>(deck: T) {
  return {
    ...deck,
    groups: deck.groups.filter((g) => g.zone !== 'command'),
    blocks: deck.blocks?.filter((b) => b.z >= -5.5) ?? [],
  };
}

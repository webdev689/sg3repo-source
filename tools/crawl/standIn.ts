// Stand-ins for the art the crawl check draws with. None of the art is in git, and none is needed: what crawls is how a
// picture is read, not which picture it is, and these have harder edges than any of it. The sizes are the art's own,
// where a shader counts on them.
import { deckFittings } from '../../client/src/mission/keel/fittings.ts';
import { deckPieces } from '../../client/src/mission/keel/hangarPieces.ts';
import { hullPieces } from '../../client/src/mission/keel/hullPieces.ts';
import { HANGAR, Kit, SPACE } from '../../client/src/mission/keel/kit.ts';
import { makeMaterials, materialTile } from '../../client/src/mission/keel/pixels.ts';
import { ART, artAt, type ArtName } from '../../client/src/platform/art.ts';

type Point = readonly [number, number, number];
type Slot = readonly [x: number, y: number, w: number, h: number];

/** Numbers from 0 to 1, the same ones on every run. */
function dice(seed: number) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

/** A picture of light and dark plates, seams and rivets, every edge between two pixels hard, a share `clear` of its
 *  plates cut out. */
async function plates(width: number, height: number, clear = 0): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext('2d')!;
  const roll = dice(width * 7 + height);
  const image = pen.createImageData(width, height);
  const inks = new Uint32Array(image.data.buffer);
  const tones = [0xff1c2430, 0xff8f9aa8, 0xff39465a, 0xffd8e4f0, 0xff2b5fae, 0xff141a22];
  const across = Math.ceil(width / 8);
  const cells = Array.from({ length: across * Math.ceil(height / 8) }, () =>
    roll() < clear ? -1 : Math.floor(roll() * tones.length),
  );
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const tone = tones[cells[(y >> 3) * across + (x >> 3)]!];
      if (tone === undefined) continue;
      const seam = x % 16 === 0 || y % 16 === 0;
      inks[y * width + x] = seam ? 0xff05070a : (x ^ y) % 5 === 0 ? 0xffe8f2ff : tone;
    }
  pen.putImageData(image, 0, 0);
  return canvas.convertToBlob();
}

const packed = (body: BodyInit) =>
  new Response(new Response(body).body!.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();

/** Faces, each from a corner along two edges, its picture's corners at `slot`. */
class Mesh<Corner> {
  readonly corners: { at: Point; normal: Point; uv: readonly [number, number]; more: Corner }[] = [];
  private readonly size: readonly [number, number];
  constructor(width: number, height: number) {
    this.size = [width, height];
  }
  face([x, y, z]: Point, along: Point, up: Point, slot: Slot, more: Corner) {
    const [width, height] = this.size;
    const normal: Point = [
      along[1] * up[2] - along[2] * up[1],
      along[2] * up[0] - along[0] * up[2],
      along[0] * up[1] - along[1] * up[0],
    ];
    const length = Math.hypot(...normal);
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ] as const)
      this.corners.push({
        at: [x + along[0] * a + up[0] * b, y + along[1] * a + up[1] * b, z + along[2] * a + up[2] * b],
        normal: [normal[0] / length, normal[1] / length, normal[2] / length],
        uv: [(slot[0] + slot[2] * a) / width, (slot[1] + slot[3] * b) / height],
        more,
      });
  }
  box([x, y, z]: Point, [w, h, deep]: Point, slot: Slot, more: Corner) {
    this.face([x, y, z], [w, 0, 0], [0, h, 0], slot, more);
    this.face([x, y, z + deep], [w, 0, 0], [0, h, 0], slot, more);
    this.face([x, y, z], [0, 0, deep], [0, h, 0], slot, more);
    this.face([x + w, y, z], [0, 0, deep], [0, h, 0], slot, more);
    this.face([x, y, z], [w, 0, 0], [0, 0, deep], slot, more);
    this.face([x, y + h, z], [w, 0, 0], [0, 0, deep], slot, more);
  }
}

const tile = ([x, y, w, h]: Slot, name: string, rest = {}) =>
  [name, { x, y, w, h, metres: 4, emission: false, alpha: false, pbr: true, ...rest }] as const;
/** The passage's own tiles, painted by the game: each at the size it paints. */
const shipSheet = [1024, 1024] as const;
const slots = {
  floor: [2, 2, 256, 256],
  wall: [262, 2, 256, 256],
  grate: [522, 2, 64, 64],
  litWhite: [654, 2, 8, 8],
  trim: [690, 2, 64, 64],
  screenMap: [522, 134, 432, 192],
} as const satisfies Record<string, Slot>;
const lit = [255, 255, 255, 255] as const;
const plain = [190, 190, 190, 0] as const;

/** A passage eighteen metres long: a plated floor with gratings let into it, walls, thin lit strips and posts. */
function passage() {
  const mesh = new Mesh<readonly [number, number, number, number]>(...shipSheet);
  for (let z = -7; z < 11; z += 2) {
    mesh.face([-1.6, 0, z], [3.2, 0, 0], [0, 0, 2], slots.floor, plain);
    mesh.face([-0.5, 0.02, z], [1, 0, 0], [0, 0, 1.6], slots.grate, plain);
    mesh.face([-1.6, 2.6, z], [3.2, 0, 0], [0, 0, 2], slots.floor, plain);
    for (const x of [-1.6, 1.6]) {
      mesh.face([x, 0, z], [0, 0, 2], [0, 2.6, 0], slots.wall, plain);
      mesh.box([x * 0.96, 0.4, z], [0.03, 0.03, 1.9], slots.litWhite, lit);
      mesh.box([x * 0.94, 0, z], [0.05, 2.6, 0.05], slots.trim, plain);
    }
  }
  const bytes = new DataView(new ArrayBuffer(mesh.corners.length * 20));
  mesh.corners.forEach(({ at, uv, more }, i) => {
    at.forEach((n, axis) => bytes.setFloat32(i * 20 + axis * 4, n, true));
    uv.forEach((n, axis) => bytes.setUint16(i * 20 + 12 + axis * 2, Math.round(n * 65535), true));
    more.forEach((n, channel) => bytes.setUint8(i * 20 + 16 + channel, n));
  });
  return { bytes, count: mesh.corners.length };
}

/** The closed doors and lift signs are visible on a basic ship. Give each tile its own
 *  space below the chart, with the same two-pixel border as the rest of the sheet. */
function pieceTiles(ext: boolean): [string, Slot][] {
  const asked = new Set<string>();
  const tiles = new Proxy({}, { get: (_none, name: string) => (asked.add(name), { x: 0, y: 0, w: 64, h: 64 }) });
  for (const { draw } of ext ? hullPieces : deckPieces) draw(new Kit({ size: shipSheet, tiles }, ext ? SPACE : HANGAR));
  const painted = makeMaterials(9627, 'crimson', 'IRON VOW', ext);
  const extra: [string, Slot][] = [];
  let left = 2,
    top = 330,
    height = 0;
  for (const name of asked) {
    if (name in slots) continue;
    const { w, h } = materialTile(painted, name);
    if (left + w + 2 > shipSheet[0]) {
      left = 2;
      top += height + 4;
      height = 0;
    }
    if (left + w + 2 > shipSheet[0] || top + h + 2 > shipSheet[1]) throw Error('No room for ' + name);
    extra.push([name, [left, top, w, h]]);
    height = Math.max(height, h);
    left += w + 4;
  }
  return extra;
}

/** A ship's parts, the hull's the passage's mesh in the hull's own colours. */
const parts = (ext: boolean) => ({
  ext,
  name: 'IRON VOW',
  groups: [
    { name: 'Passage', zone: 'passage', slot: 'fixed', tier: 0, first: 0, count: passage().count },
    // The parts the deck's fittings are copies of. The ship drawn here is basic, so it shows none of them.
    ...(ext ? [] : deckFittings).map(({ from, slot }) => ({
      ...{ name: from, zone: 'passage', slot, tier: 1, first: 0, count: 3 },
    })),
  ],
  blocks: [],
  fields: [],
  atlas: {
    size: shipSheet,
    seed: 9627,
    wear: 43,
    tiles: Object.fromEntries(
      Object.entries<Slot>(slots)
        .filter(([name]) => !ext || name !== 'screenMap')
        .concat(pieceTiles(ext))
        .map(([name, slot]) => tile(slot, name, name === 'litWhite' ? { emission: true } : {})),
    ),
  },
});

/** The round bridge: a plated deck, its rail, posts and lit strips against the window, and the chart's table. */
function bridge() {
  const mesh = new Mesh<readonly [number, number, number, number]>(1024, 1024);
  const [steel, glow, glass] = [
    [0, 1, 0, 0],
    [1, 1, 0, 0],
    [10, 1, 0, 0],
  ] as const;
  for (let x = -7; x < 7; x += 2)
    for (let z = -7; z < 7; z += 2)
      mesh.face([x, 0, z], [2, 0, 0], [0, 0, 2], [((x + 7) % 4) * 128 + 4, ((z + 7) % 4) * 128 + 4, 248, 248], steel);
  for (let i = 0; i < 32; i++) {
    const [x, z] = [Math.cos((i * Math.PI) / 16) * 6.2, Math.sin((i * Math.PI) / 16) * 6.2];
    const [along, over] = [Math.cos(((i + 1) * Math.PI) / 16) * 6.2 - x, Math.sin(((i + 1) * Math.PI) / 16) * 6.2 - z];
    // The way in from the passage stays open.
    if (z > 5) continue;
    mesh.box([x, 0, z], [0.05, i % 4 ? 1 : 4, 0.05], [520, 520, 120, 120], steel);
    for (const y of [0.3, 0.6, 0.95]) mesh.face([x, y, z], [along, 0, over], [0, 0.04, 0], [660, 520, 120, 32], steel);
    mesh.face([x, 0.05, z], [along, 0, over], [0, 0.03, 0], [800, 520, 64, 16], glow);
  }
  mesh.box([-1.6, 0, -1], [3.2, 0.95, 2], [520, 660, 240, 240], steel);
  mesh.face([-1.5, 0.96, -0.94], [3, 0, 0], [0, 0, 1.88], [0, 0, 1024, 1024], glass);
  const numbers = new Float32Array(ART['mission/keel/bridge'][2] / 4);
  mesh.corners.forEach(({ at, normal, uv, more }, i) => {
    numbers.set([...at, ...normal, ...uv, ...more], i * 12);
  });
  return numbers;
}

/** Sol Court with little in it but what the code builds: its avenues, their paving and their signs. Of its own it has a
 *  bright plate and a dark one in the same plane, a slanted one, as its walls have many: the eye sees one or the
 *  other, never now one and now the other. */
function court() {
  const mesh = new Mesh<{ colour: readonly [number, number, number]; material: number }>(1, 1);
  mesh.face([0, 0.4, -31], [3.1, 0, 1.3], [0.4, 2.3, 0], [0, 0, 1, 1], { colour: [0.02, 0.03, 0.05], material: 0 });
  mesh.face([0.412, 0.63, -30.844], [2.17, 0, 0.91], [0.28, 1.61, 0], [0, 0, 1, 1], {
    colour: [0.9, 0.9, 0.9],
    material: 11,
  });
  const plate = { id: 'Plates', first: 0, count: mesh.corners.length, track: [], min: [0, 0.4, -31], max: [4, 3, -29] };
  // A Keel on its way over, with two such plates: the fleet's own code welds them, turns them and brings them to size.
  const keel = ([x, y, z]: Point): Point => [z * 19.5, y * 19.5, -x * 19.5];
  const hull = [0.03, 4].map((shade) => ({ colour: [shade, shade, shade] as const, material: 21 }));
  mesh.face(keel([-1.2, 3, -28.6]), keel([4.1, 0, 1.7]), keel([0.3, 2.9, 0]), [0, 0, 1, 1], hull[0]!);
  mesh.face(keel([-0.07, 4.015, -28.175]), keel([2.05, 0, 0.85]), keel([0.12, 1.16, 0]), [0, 0, 1, 1], hull[1]!);
  // Its lettering, which no passing ship shows.
  for (let i = 0; i < 4; i++)
    mesh.face(keel([-1, 3 + i / 2, -28]), keel([1, 0, 0]), keel([0, 1, 0]), [0, 0, 1, 1], hull[0]!);
  const count = mesh.corners.length - plate.count;
  const carrier = {
    id: 'Iron Vow',
    first: plate.count,
    count,
    track: [],
    min: keel([4, 3, -29]),
    max: keel([-2, 6, -26]),
  };
  const passing = {
    id: 'Flight / Dart 16',
    first: 0,
    count: 0,
    track: [[0, 0, 0, 0]],
    min: [-2, 3, -29],
    max: [4, 6, -26],
  };
  const numbers = Float32Array.from(
    mesh.corners.flatMap(({ at, normal, uv, more }) => [...at, ...normal, ...more.colour, ...uv, more.material]),
  );
  const nothing = { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' };
  const names = ['glyph', 'fern.', 'mallow.', 'trailing.'].flatMap((kind) => [0, 1, 2, 3].map((i) => kind + String(i)));
  const tex = Object.fromEntries(names.map((name, i) => [name, [2 + (i % 8) * 132, 2 + (i >> 3) * 132, 128, 128]]));
  for (let i = 0; i < 4; i++) tex['copper.' + i] = [813 + i * 216, 1314, 212, 192];
  const city = {
    parts: [plate, carrier, passing],
    tex,
    lights: [],
    glows: [],
    flora: [],
    movers: [],
    blocks: [],
    people: [],
  };
  const text = new TextEncoder().encode(JSON.stringify({ ...city, cutData: nothing }));
  const start = 4 + Math.ceil(text.length / 4) * 4;
  const bytes = new Uint8Array(start + numbers.byteLength);
  new DataView(bytes.buffer).setUint32(0, text.length, true);
  bytes.set(text, 4);
  bytes.set(new Uint8Array(numbers.buffer), start);
  return bytes;
}

const files: Partial<Record<ArtName, () => BodyInit | Promise<BodyInit>>> = {
  'mission/keel/deck-parts': () => JSON.stringify(parts(false)),
  'mission/keel/deck': () => packed(passage().bytes),
  'mission/keel/hull-parts': () => JSON.stringify(parts(true)),
  'mission/keel/hull': () => packed(passage().bytes),
  'mission/keel/bridge': bridge,
  'mission/keel/bridge-atlas': () => plates(1024, 1024),
  'mission/keel/worlds': () => plates(3072, 2176),
  'raum/scene': () => packed(court()),
  'raum/atlas': () => plates(2048, 2048, 0.25),
  'raum/copper': () => plates(424, 384, 0.25),
  'raum/actors': () => plates(1024, 1024),
  'raum/materials': () => plates(1024, 1280),
  'raum/sky': () => plates(2048, 2048),
};

/** From here on the art is fetched from the stand-ins. A file with none fails, as the art's own server would. */
export function standIn(): void {
  const made = new Map(Object.entries(files).map(([name, make]) => [artAt(name as ArtName), make]));
  const real = globalThis.fetch;
  globalThis.fetch = async (asked, options) => {
    const url = asked instanceof Request ? asked.url : String(asked);
    const make = made.get(url);
    if (make) return new Response(await make());
    const name = (Object.keys(ART) as ArtName[]).find((known) => artAt(known) === url);
    if (name) throw new Error(`The crawl check has no stand-in for the art's ${name}`);
    return real(asked, options);
  };
}

/** A cut-out's picture, a figure's unless a size is asked for: plates, a quarter of them cut out. */
export async function cutOut(width = 64, height = 96) {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d')!.drawImage(await createImageBitmap(await plates(width, height, 0.25)), 0, 0);
  return canvas;
}
export const sheet = async (width: number, height: number) =>
  createImageBitmap(await plates(width, height), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

// The Lattice's bodies, as The Hollow Orbit's `hostiles/player.js` draws them: each cel of the atlases a picture of
// its own, the Bulwark's organ cysts laid over its body by its armour mask, and the dithered contact shadows under
// them. All atlases use straight alpha at native scale. The fight draws the Bulwark from the Lattice Bulwark's own
// two pages instead, as its `player.js` does: their cels already show each organ, scar and ending.
import type { BossForm } from '../../rules/enemies.ts';
import { paintBoss } from './bossForms.ts';
import type { ArtName } from '../../platform/art.ts';
import { beginFlicker, loadFlickerArt } from './flickerArt.ts';
import { LatticeBank, type Resident, type Source } from './lattice.ts';
import { artPicture, artTable, inflated } from '../fetch.ts';
import type { G, Picture, Point } from '../render/g.ts';
import { loadSoldiers } from './soldier.ts';
import { beginSoldiers } from './soldierLooks.ts';
import { loadBlood } from './blood.ts';
import { indexAt, type Anim } from './anim.ts';

/** An atlas page: its cel size, its number of variants, its columns and its clips by `<variant>_<action>_<dir>`. */
interface Page {
  w: number;
  h: number;
  n: number;
  cols: number;
  anims: Record<string, Anim>;
}

/** What the runtime reads of the build's data beside the pages' pictures (`tools/stargrim/derive_hostiles.py`). */
interface Data {
  pages: Record<string, Page>;
  variants: Record<string, (Source & { ground?: number })[]>;
  awaken: [number, number][][];
  contacts: number[][];
}

/** A page of the Bulwark's fight: per cel, its three organ sites and its ten deck contacts. */
interface FightPage extends Omit<Page, 'n'> {
  sites: [number, number][][];
  contacts: Contact[][];
}

/** A deck contact in native image pixels: `[x, y, load 0 to 1, horizontal radius]`. */
export type Contact = readonly [number, number, number, number];

/** The fight's table (`tools/stargrim/derive_bulwark.py`): its pages, the page of each mask and of each ending. */
interface Fight {
  pages: Record<string, FightPage>;
  variants: string[];
  endings: Record<string, string>;
}

const FIGHT = {
  bulwark: 'mission/bulwark/bulwark',
  'bulwark-open': 'mission/bulwark/bulwark-open',
} as const satisfies Record<string, ArtName>;

const PAGES = {
  bulwark: 'mission/hostiles/bulwark',
  cyst: 'mission/hostiles/cyst',
  fallen: 'mission/hostiles/fallen',
} as const satisfies Record<string, ArtName>;

// The rules read these too: each organ's horizontal fraction from the left edge, vertical fraction from the lower
// edge and radius as a fraction of height; each body's bottom padding and width, as fractions of its height.
const points: readonly Point[] = [
  [0.2692307692307692, 0.627906976744186, 0.07906976744186046],
  [0.7307692307692307, 0.627906976744186, 0.07906976744186046],
  [0.5, 0.36046511627906974, 0.07906976744186046],
];
const sites: readonly (readonly [number, number])[] = [
  [56, 64],
  [152, 64],
  [104, 110],
];
const foot: Readonly<Record<string, number>> = {
  bulwark: 0.046511627906976744,
  fallen: 0.07407407407407407,
  soldier: 0.1,
  husk: 0.125,
  skitter: 0.20967741935483872,
};
const aspect: Readonly<Record<string, number>> = {
  bulwark: 1.2093023255813953,
  fallen: 1.9259259259259258,
  soldier: 1.2,
  husk: 1.6666666666666667,
  skitter: 2.5806451612903225,
};

let data: Data | undefined;
let fight: Fight | undefined;
let loading: Promise<void> | undefined;
let awakening: Anim | undefined;
let sockets: Point[][] = [];
let tracks: Record<string, Point[][]> = {};
/** The last cels shown of the Bulwark, in its awakening and in the fight, and of the fallen. There are hundreds of
 *  these large pictures, so only the last 128 are kept. */
const cels = new Map<string, Picture>(),
  images: Record<string, ImageBitmap> = {},
  fightImages: Record<string, ImageBitmap> = {};

let residents: Record<Resident, LatticeBank>;

const resident = (kind: Resident) => inflated(`mission/hostiles/${kind}`);

function beginRun(seed: number) {
  beginFlicker(seed);
  beginSoldiers(seed);
  residents.husk.beginRun(seed);
  residents.skitter.beginRun(seed);
}

async function load(): Promise<void> {
  const decode = (into: Record<string, ImageBitmap>, pages: Record<string, ArtName>) =>
    Object.entries(pages).map(async ([key, name]) => {
      into[key] = await artPicture(name);
    });
  const [table, own, husk, skitter] = await Promise.all([
    artTable<Data>('mission/hostiles/data'),
    artTable<Fight>('mission/bulwark/data'),
    resident('husk'),
    resident('skitter'),
    loadFlickerArt(),
    loadBlood(),
    loadSoldiers(),
    ...decode(images, PAGES),
    ...decode(fightImages, FIGHT),
  ]);
  const bulwark = table.pages['bulwark']!;
  awakening = bulwark.anims['0_awaken_0']!;
  sockets = table.awaken.map((row) => row.map(([x, y], k): Point => [x / bulwark.w, 1 - y / bulwark.h, points[k]![2]]));
  tracks = Object.fromEntries(
    Object.entries(own.pages).map(([id, { w, h, sites }]) => [
      id,
      sites.map((row) => row.map(([x, y], k): Point => [x / w, 1 - y / h, points[k]![2]])),
    ]),
  );
  residents = {
    husk: new LatticeBank('husk', table.pages.husk!, table.variants.husk!, husk),
    skitter: new LatticeBank('skitter', table.pages.skitter!, table.variants.skitter!, skitter),
  };
  data = table;
  fight = own;
}

function loaded(): Data {
  if (!data) throw Error('Hostiles.ready has not settled');
  return data;
}

function page2d(w: number, h: number, read = false): OffscreenCanvasRenderingContext2D {
  return new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: read })!;
}

function stamp(ctx: OffscreenCanvasRenderingContext2D, id: string, frame: number, x = 0, y = 0): void {
  const p = loaded().pages[id]!,
    { w, h, cols } = p;
  ctx.drawImage(images[id]!, (frame % cols) * w, Math.floor(frame / cols) * h, w, h, x, y, w, h);
}

const awakenPoints = (t: number): Point[] => sockets[indexAt(awakening!, t) - awakening!.base]!;

// The awakening stays on the mission's own page; every other Bulwark clip is the fight's.
const fought = (kind: string, action: string) => kind === 'bulwark' && action !== 'awaken';

function locate(
  action: string,
  timeSeconds: number,
  mask: number,
): { page: string; index: number; clip: Anim; pose: string } {
  if (!fight) throw Error('Hostiles.ready has not settled');
  const { pages, variants, endings } = fight;
  const ending = Object.hasOwn(endings, action);
  const page = ending ? endings[action]! : variants[mask & 3]!;
  const { anims } = pages[page]!;
  const variant = ending ? 0 : mask & 3;
  const pose = anims[variant + '_' + action + '_0'] ? action : 'idle';
  const clip = anims[variant + '_' + pose + '_0']!;
  return { page, index: indexAt(clip, timeSeconds, 1e-9), clip, pose };
}
/** The 3D rig and target markers must sample the same authored frame as the room. */
export function articulatedFrame(action: string, age: number, mask: number) {
  const { page, index, clip, pose } = locate(action, age, mask);
  const frame = index - clip.base;
  return {
    action: pose,
    frame,
    time: frame / Math.max(1, clip.count - Number(!clip.loop)),
    sites: tracks[page]![index]!,
  };
}
/** The Bulwark's three organs in the fight's cel at `ageSeconds` into `action`, as `points` measures them. */
function pointsAt(action = 'idle', ageSeconds = 0, mask = 0): readonly Point[] {
  const { page, index } = locate(action, ageSeconds, mask);
  return tracks[page]![index]!;
}
// Native image coordinates, pressure from 0 to 1, horizontal pixel radius.
// A shared read-only row also drives the arena's dust and impact effects.
function contactsAt(action = 'idle', ageSeconds = 0, mask = 0): readonly Contact[] {
  const { page, index } = locate(action, ageSeconds, mask);
  return fight!.pages[page]!.contacts[index]!;
}
/** The `w`×`h` cel `id`, which `paint` paints when it is not one of the last shown. */
function kept(
  id: string,
  w: number,
  h: number,
  paint: (ctx: OffscreenCanvasRenderingContext2D) => void,
  read = false,
): Picture {
  let cel = cels.get(id);
  if (cel) cels.delete(id);
  else {
    const ctx = page2d(w, h, read);
    ctx.imageSmoothingEnabled = false;
    paint(ctx);
    cel = ctx.canvas;
    if (cels.size >= 128) cels.delete(cels.keys().next().value!);
  }
  cels.set(id, cel);
  return cel;
}
function fightFrame(action: string, timeSeconds: number, mask: number, form: BossForm): Picture {
  const { page, index, clip, pose } = locate(action, timeSeconds, mask);
  const { w, h, cols, sites, contacts } = fight!.pages[page]!;
  return kept(
    `fight ${form} ${page} ${index}`,
    w,
    h,
    (ctx) => {
      ctx.drawImage(fightImages[page]!, (index % cols) * w, Math.floor(index / cols) * h, w, h, 0, 0, w, h);
      const frame = index - clip.base;
      const image = ctx.getImageData(0, 0, w, h);
      paintBoss(new Uint32Array(image.data.buffer), w, h, {
        form,
        sites: sites[index]!,
        contacts: contacts[index]!,
        action: pose,
        mask,
        frame,
        phase: frame / Math.max(1, clip.count - Number(!clip.loop)),
      });
      ctx.putImageData(image, 0, 0);
    },
    true,
  );
}

function frame(
  kind: string,
  action = 'idle',
  timeSeconds = 0,
  mask = 0,
  dir = 0,
  live?: G,
  form: BossForm = 'bulwark',
): Picture {
  if (kind === 'husk' || kind === 'skitter') return residents[kind].frame(action, timeSeconds, mask, dir, live);
  if (fought(kind, action)) return fightFrame(action, timeSeconds, mask, form);
  const p = loaded().pages[kind];
  if (!p) throw Error('Unknown enemy ' + kind);
  const { anims, w, h, n } = p;
  const variant = Math.abs(mask | 0) % n;
  const d = ((Math.round(dir) % 8) + 8) % 8;
  const active =
    anims[variant + '_' + action + '_' + d] || anims[variant + '_' + action + '_0'] || anims[variant + '_idle_0'];
  const { base } = active!,
    index = indexAt(active!, timeSeconds);
  const broken = kind === 'bulwark' ? (action === 'death' ? 7 : mask & 7) : 0;
  return kept(`${kind} ${index} ${broken}`, w, h, (ctx) => {
    stamp(ctx, kind, index);
    if (kind !== 'bulwark') return;
    for (let k = 0; k < 3; k++) {
      if (broken & (1 << k)) continue;
      const intro = action === 'awaken';
      const [x, y] = intro ? loaded().awaken[index - base]![k]! : sites[k]!;
      const site = k === 2 && (broken & 3) !== 3 ? 3 : k;
      // Land on the idle organ pulse at the exact handover.
      const phase = intro ? (index - base + 3) % 12 : (index - base) % 12;
      stamp(ctx, 'cyst', site * 12 + phase, x - 16, y - 16);
    }
  });
}

// A dithered contact patch survives the renderer's alpha cutout pass.
// Its size follows the body, never the transparent debris margin.
const decals = new Map<number, Picture>();
function decal(pooled: number): Picture {
  if (decals.has(pooled)) return decals.get(pooled)!;
  const ctx = page2d(96, 64);
  let state = 729211;
  const noise = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 96; x++) {
      const u = (x - 48) / 47,
        v = (y - 32) / 31,
        d = u * u + v * v;
      const grain = noise(),
        wet =
          pooled &&
          d < 0.44 * (pooled / 6) + 0.077 * Math.sin(9 * u + 3 * v) + 0.1 * Math.sin(11 * v - u) + grain * 0.05;
      if (!wet && grain > 1.24 - d * 1.54) continue;
      ctx.fillStyle = wet ? (grain > 0.5 ? '#380916' : '#310b12') : grain > 0.58 ? '#18171b' : '#101016';
      ctx.fillRect(x, y, 1, 1);
    }
  if (pooled)
    for (let j = 0; j < (83 * pooled) / 6; j++) {
      const a = noise() * 6.28,
        d = (0.62 + noise() * 0.34) * Math.sqrt(pooled / 6);
      ctx.fillStyle = j % 2 ? '#411022' : '#521525';
      ctx.fillRect(
        Math.round(48 + Math.cos(a) * 46 * d),
        Math.round(32 + Math.sin(a) * 31 * d),
        j % 3 ? 1 : 2,
        j % 4 ? 1 : 2,
      );
    }
  decals.set(pooled, ctx.canvas);
  return ctx.canvas;
}

function groundAt(kind: string, variant = 0): number {
  if (kind === 'bulwark') return 2.2;
  if (kind === 'fallen') return 0;
  const roster = data?.variants?.[kind];
  return roster?.[Math.abs(variant | 0) % roster.length]?.ground ?? 0.67;
}

// Anchor the stipple at the same ankle and wrist positions as the baked pose.
// A raised limb loses its contact shadow, leaving the broad shell occlusion.
// The optional trailing parameters keep older callers' fixed decals working.
function shadow(
  g: G,
  kind: string,
  x: number,
  y: number,
  z: number,
  h: number,
  dead = false,
  pose: string | null = null,
  age = 0,
  variant = 0,
  /** How far the ground at a point is over the ground under the body, where it slopes. */
  rise?: (x: number, z: number) => number,
): void {
  if (fought(kind, pose ?? 'idle')) {
    const w = h * 0.52,
      d = w * 0.45;
    const at = (u: number, v: number): Point => [x + u, y + 0.018 + (rise?.(x + u, z + v) ?? 0), z + v];
    g.tile(decal(dead ? 6 : 0), at(-w, -d), at(w, -d), at(w, d), at(-w, d));
    return;
  }
  const falling = pose === 'death',
    ground = groundAt(kind, variant);
  const pool = kind === 'fallen' ? 1 : falling ? Math.max(0, Math.min(1, (age - ground) * 2.2)) : Number(dead);
  const biped = kind === 'husk' || kind === 'soldier';
  const r = biped
    ? 0.2 * (1 + 1.3 * pool)
    : kind === 'bulwark'
      ? 0.422 + 0.105 * pool
      : kind === 'skitter'
        ? 0.43
        : 0.72;
  const w = h * r,
    d = w * (biped ? 0.83 - 0.38 * pool : 0.45);
  const q = y + 0.018,
    yaw = g.cam?.yaw || 0,
    ca = Math.cos(yaw),
    sa = Math.sin(yaw);
  // The camera-facing atlas uses +X right and +Z toward the camera.
  const point = (u: number, v: number, t: number): Point => {
    const [px, pz] = [x + ca * u - sa * v, z + sa * u + ca * v];
    return [px, q + t + (rise?.(px, pz) ?? 0), pz];
  };
  const pad = (U: number, V: number, W: number, D: number, t: number, s: number) =>
    g.tile(decal(s), point(U - W, V - D, t), point(U + W, V - D, t), point(U + W, V + D, t), point(U - W, V + D, t));
  // Blood v2 follows the deck in world space. Turning may rotate the contact shadow only.
  pad(0, 0, w, d, 0, falling ? 0 : Math.round(pool * 6));
  if (kind !== 'bulwark' || !pose) return;
  const a = loaded().pages['bulwark']!.anims['0_' + pose + '_0'];
  if (!a) return;
  const set = loaded().contacts[indexAt(a, age)]!,
    unit = h / loaded().pages['bulwark']!.h;
  for (let j = 0; j < 6; j++) {
    const scale = set[3 * j + 2]! / 100;
    if (scale < 0.08) continue;
    const radius = unit * (j < 2 ? 22 : 15) * scale;
    pad(set[3 * j]! * 0.1 * unit, set[3 * j + 1]! * 0.1 * unit * 0.34, radius, radius * 0.74, 0.003 + j * 0.00044, 0);
  }
}

/** The Lattice's bodies: `await Hostiles.ready` (it fetches the atlases on first asking), then `frame(kind, action,
 *  seconds, mask, dir)` is the cel to draw as a sprite, `shadow` lays its contact patches through `g`, and
 *  `awakenPoints(seconds)` follows the organs through the Bulwark's awakening. In the fight, `pointsAt` and
 *  `contactsAt` give each cel's organs and deck contacts. `points`, `aspect` and `foot` are the rules' too. A
 *  live body passes its renderer to reuse one surface per spawn. The optional final argument to frame selects
 *  the Lattice form on the Bulwark's skeleton. Treat returned pictures and rows as read-only. */
export const Hostiles = Object.freeze({
  get ready(): Promise<void> {
    return (loading ??= load());
  },
  beginRun,
  frame,
  sever: (k: Resident, age: number, id: number, g: G) => residents[k].sever(age, id, g),
  contactPatch: () => decal(0),
  points,
  pointsAt,
  contactsAt,
  awakenPoints,
  aspect,
  foot,
  shadow,
  groundAt,
});

// The forge's index of what it rendered (`looks.json`): each body's moves, the cell each layer's frames are laid in,
// which layers each move draws, and the weights that settle which layer shows where two meet. Read as it is served,
// so a broken or partial index says what is wrong rather than drawing nonsense.

/** One move's cell in a layer's strip: its size in pixels, its frames, and the root on it: the cell pixel the body's
 *  feet stand on, or, in first person, the one on the design screen's top left corner. */
export interface Cell extends Marks {
  readonly cell: readonly [number, number];
  readonly frames: number;
  readonly root: readonly [number, number];
}

/** A four-sided face as seen: its corners' x and y in turn, top left, top right, bottom right, bottom left. */
export type Quad = readonly [number, number, number, number, number, number, number, number];

/** What a move marks on its pictures for the page to draw by, a value a frame: where a shot leaves the muzzle, in
 *  each view (first person's one view in design pixels, a figure's five in cell pixels from the cell's top left); and
 *  in first person, all in design pixels: aimed, where the sight looks, the optic's lens (its middle and radius) and
 *  the red dot's window (its middle and its radii across and down); and on the rifle, its counter's glass, which the
 *  forge leaves dark (its top the edge away from the stock), or null where the glass is hidden or off the screen. */
export interface Marks {
  readonly muzzle?: readonly (readonly (readonly [number, number])[])[];
  readonly aim?: readonly (readonly [number, number])[];
  readonly lens?: readonly (readonly [number, number, number])[];
  readonly window?: readonly (readonly [number, number, number, number])[];
  readonly counter?: readonly (Quad | null)[];
}

/** A body the forge renders: its moves, a layer's own cells where they differ from the move's, and each layer's
 *  moves. */
export interface BodyIndex {
  readonly moves: Readonly<Record<string, Cell>>;
  readonly cells: Readonly<Record<string, Readonly<Record<string, Cell>>>>;
  readonly layers: Readonly<Record<string, readonly string[]>>;
}

/** The forge's index: its bodies, the weights of its layers (metres: a layer's order and cover bring it nearer where
 *  it meets another, `under` keeps a worn layer under what hangs over it), the body's parts each worn layer hides
 *  (one bit a part, by its number in a depth texel's blue), how a depth texel counts metres, and the marks of the
 *  texels the page may recolour (`skin`, `hair`), in the high four bits of a depth texel's blue. */
export interface ForgeIndex {
  readonly bodies: Readonly<Record<string, BodyIndex>>;
  readonly order: Readonly<Record<string, number>>;
  readonly cover: Readonly<Record<string, number>>;
  readonly under: Readonly<Record<string, number>>;
  readonly hides: Readonly<Record<string, number>>;
  readonly depth: { readonly base: number; readonly scale: number };
  readonly tones: Readonly<Record<string, number>>;
}

/** The body's parts by the forge's names, in the order of their numbers in a depth texel's blue, from 1. */
export const PARTS = ['torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R', 'skull', 'barefoot_L', 'barefoot_R'] as const;

/** A depth strip's units when the index gives none: tenths of a millimetre from 3 m before the root. */
const DEPTH = { base: -3, scale: 10000 } as const;

class Unreadable extends Error {
  override readonly name = 'Unreadable';
}

const record = (value: unknown, what: string): Readonly<Record<string, unknown>> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Unreadable(`${what} is no object`);
  return value as Readonly<Record<string, unknown>>;
};

const pair = (value: unknown, what: string): readonly [number, number] => {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((each) => Number.isFinite(each)))
    throw new Unreadable(`${what} is no pair of numbers`);
  return [value[0] as number, value[1] as number];
};

/** A value a frame, each `size` numbers, where `value` gives one; it must give one for every frame. */
function perFrame<Tuple extends readonly number[]>(value: unknown, size: number, frames: number, what: string) {
  return framed<Tuple>(value, size, frames, what, false) as Tuple[] | undefined;
}

/** As `perFrame`, but where `hidden` a frame may give null for none. */
function framed<Tuple extends readonly number[]>(
  value: unknown,
  size: number,
  frames: number,
  what: string,
  hidden: boolean,
): (Tuple | null)[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length !== frames) throw new Unreadable(`${what} has not one a frame`);
  return value.map((each: unknown, frame) => {
    if (hidden && each === null) return null;
    if (!Array.isArray(each) || each.length !== size || !each.every((part) => Number.isFinite(part)))
      throw new Unreadable(`${what} in frame ${frame} is not ${size} numbers`);
    return each as unknown as Tuple;
  });
}

/** A muzzle's points: first person's frames alone, or a figure's frames in each of its views. */
function muzzles(value: unknown, frames: number, what: string) {
  if (value === undefined) return undefined;
  const views = Array.isArray(value) && Array.isArray(value[0]) && Array.isArray(value[0][0]) ? value : [value];
  return views.map((view: unknown) => perFrame<[number, number]>(view, 2, frames, what) ?? []);
}

function cellOf(value: unknown, what: string): Cell {
  const given = record(value, what);
  const frames = given.frames;
  if (!Number.isInteger(frames) || (frames as number) < 1) throw new Unreadable(`${what} has no frames`);
  const cell = pair(given.cell, `${what}'s cell`);
  if (cell[0] < 1 || cell[1] < 1) throw new Unreadable(`${what}'s cell is empty`);
  const count = frames as number;
  const marks = {
    muzzle: muzzles(given.muzzle, count, `${what}'s muzzle`),
    aim: perFrame<[number, number]>(given.aim, 2, count, `${what}'s aim`),
    lens: perFrame<[number, number, number]>(given.lens, 3, count, `${what}'s lens`),
    window: perFrame<[number, number, number, number]>(given.window, 4, count, `${what}'s window`),
    counter: framed<Quad>(given.counter, 8, count, `${what}'s counter`, true),
  };
  // Only the marks the move gives: a mark it lacks is no key at all.
  const kept: Marks = Object.fromEntries(Object.entries(marks).filter(([, each]) => each !== undefined));
  return { cell, frames: count, root: pair(given.root, `${what}'s root`), ...kept };
}

const cells = (value: unknown, what: string): Record<string, Cell> =>
  Object.fromEntries(
    Object.entries(record(value, what)).map(([name, each]) => [name, cellOf(each, `${what} ${name}`)]),
  );

/** Each worn layer's hidden parts as bits, from the names the index lists for it. */
const hides = (value: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(record(value ?? {}, 'its hides')).map(([layer, parts]) => {
      if (!Array.isArray(parts)) throw new Unreadable(`its hides list no parts for ${layer}`);
      const bits = parts.map((part) => {
        const number = PARTS.indexOf(part as (typeof PARTS)[number]) + 1;
        if (number === 0) throw new Unreadable(`its hides name no part ${String(part)} for ${layer}`);
        return 1 << number;
      });
      return [layer, bits.reduce((all, bit) => all | bit, 0)];
    }),
  );

const weights = (value: unknown, what: string): Record<string, number> => {
  if (value === undefined) return {};
  const given = Object.entries(record(value, what));
  if (!given.every(([, weight]) => Number.isFinite(weight))) throw new Unreadable(`${what} holds no number`);
  return Object.fromEntries(given) as Record<string, number>;
};

/** The body first person's one figure is read as: its index holds its moves at the top, and its strips lie in the
 *  folder of that name beside the bodies'. */
export const FIRST_PERSON = 'fp';

/** The index from its JSON; throws, saying what is wrong, where it is not one. A body's moves are read under
 *  `moves`, or `anims` as No Shores names them. */
export function readIndex(json: unknown): ForgeIndex {
  const index = record(json, 'the index');
  const given = index.bodies ?? (index.moves === undefined ? undefined : { [FIRST_PERSON]: index });
  const bodies = Object.entries(record(given, 'its bodies')).map(([name, value]): [string, BodyIndex] => {
    const body = record(value, name);
    const moves = cells(body.moves ?? body.anims, `${name}'s moves`);
    const own = Object.entries(record(body.cells ?? {}, `${name}'s cells`));
    const layers = Object.entries(record(body.layers, `${name}'s layers`)).map(([layer, list]) => {
      if (!Array.isArray(list) || !list.every((move) => typeof move === 'string'))
        throw new Unreadable(`${name}'s layer ${layer} lists no moves`);
      return [layer, list] as const;
    });
    const layerCells = own.map(([layer, list]) => [layer, cells(list, `${name}'s ${layer}`)] as const);
    return [name, { moves, cells: Object.fromEntries(layerCells), layers: Object.fromEntries(layers) }];
  });
  const depth = index.depth === undefined ? DEPTH : record(index.depth, 'its depth');
  const [base, scale] = [depth.base, depth.scale];
  if (!Number.isFinite(base) || !Number.isFinite(scale) || (scale as number) <= 0)
    throw new Unreadable('its depth has no base and scale');
  return {
    bodies: Object.fromEntries(bodies),
    order: weights(index.order, 'its order'),
    cover: weights(index.cover, 'its cover'),
    under: weights(index.under, 'its under'),
    hides: hides(index.hides),
    depth: { base: base as number, scale: scale as number },
    tones: weights(index.tones, 'its tones'),
  };
}

/** The parts whose skin `layers` hide between them, one bit a part: a worn layer leaves out the skin it covers. */
export const hiddenParts = (index: ForgeIndex, layers: readonly string[]): number =>
  layers.reduce((all, layer) => all | (index.hides[layer] ?? 0), 0);

/** Whether the forge draws `layer` in `move` on `body`. */
export const draws = (index: ForgeIndex, body: string, layer: string, move: string): boolean =>
  index.bodies[body]?.layers[layer]?.includes(move) ?? false;

/** A layer's cell in `move`: its own where the index gives one, else the move's. */
export function layerCell(index: ForgeIndex, body: string, layer: string, move: string): Cell | null {
  const own = index.bodies[body];
  return own?.cells[layer]?.[move] ?? own?.moves[move] ?? null;
}

/** The box every one of `layers` fills about the root in `move`, the root's place on it, and the move's frames. */
export function boxOf(index: ForgeIndex, body: string, layers: readonly string[], move: string): Cell | null {
  const base = index.bodies[body]?.moves[move];
  if (!base) return null;
  let [left, top, right, low] = [0, 0, 0, 0];
  for (const layer of layers.length > 0 ? layers : ['body']) {
    const own = layerCell(index, body, layer, move);
    if (!own) continue;
    [left, top] = [Math.max(left, own.root[0]), Math.max(top, own.root[1])];
    [right, low] = [Math.max(right, own.cell[0] - own.root[0]), Math.max(low, own.cell[1] - own.root[1])];
  }
  return { cell: [left + right, top + low], frames: base.frames, root: [left, top] };
}

/** Where a shot leaves the muzzle in `move`'s `frame` seen from `view` (first person's is view 0), as the index
 *  marks it; null where it marks none. */
export const muzzleOf = (index: ForgeIndex, body: string, move: string, view: number, frame: number) =>
  index.bodies[body]?.moves[move]?.muzzle?.[view]?.[frame] ?? null;

/** How many frames `move` has on `body`; none where the index lacks it. */
export const framesOf = (index: ForgeIndex, body: string, move: string): number =>
  index.bodies[body]?.moves[move]?.frames ?? 0;

/** Every move the index holds for `body`, by name. */
export const movesOf = (index: ForgeIndex, body: string): string[] =>
  Object.keys(index.bodies[body]?.moves ?? {}).sort();

/** A layer's strip in a move, its colour or its depth, as the forge names it under its folder. */
export const stripPath = (body: string, layer: string, move: string, depth = false): string =>
  `${body}/${layer}_${move}${depth ? '_z' : ''}.png`;

/** Both pictures of a layer's strip in a move, its colour then its depth. */
export const stripPair = (body: string, layer: string, move: string): string[] => [
  stripPath(body, layer, move),
  stripPath(body, layer, move, true),
];

/** Every strip the index holds for `body`, each layer's in each move it is drawn in. */
export const everyStrip = (index: ForgeIndex, body: string): string[] =>
  Object.entries(index.bodies[body]?.layers ?? {}).flatMap(([layer, moves]) =>
    moves.flatMap((move) => stripPair(body, layer, move)),
  );

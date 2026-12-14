// The forge's index of the ships it drew (`ships/ships.json`, tools/forge/sheets.py): the grid of turns a ship is drawn
// at, each ship's layers as cells on the sheets, its paint's channels, and the effects that fly free.
// Read as it is served, so a broken index says what is wrong rather than drawing nonsense.

/** A frame on the sheets: its page, its box there (x, y, width, height), and its corner's offset in pixels from the
 *  pixel its ship's middle (or its effect's) lands on. */
export type SheetCell = readonly [number, number, number, number, number, number, number];

/** The turns a ship is drawn at, off the chasing camera's way, degrees: nose right, nose up, right wing down. */
export interface Grid {
  readonly yaws: readonly number[];
  readonly pitches: readonly number[];
  readonly rolls: readonly number[];
}

/** A paint channel: its name and the ramp and step its pixels were drawn on. */
export interface Channel {
  readonly name: string;
  readonly ramp: string;
  readonly step: number;
}

/** A ship: each layer's cells, a list a frame of a list a view; and its paint's channels, numbered from 1 in a
 *  depth texel's blue. */
export interface ShipIndex {
  readonly layers: Readonly<Record<string, readonly (readonly (SheetCell | null)[])[]>>;
  readonly channels: readonly Channel[];
}

/** The index: pixels a metre at a ship's middle, the camera's look down (degrees), the grid, how a depth texel counts
 *  metres (`(depth - base) * scale` in its red and green), the sheets' pages, the ships, and each free effect's cells
 *  a frame. */
export interface ShipsIndex {
  readonly pxPerM: number;
  readonly elevation: number;
  readonly views: Grid;
  readonly depth: { readonly base: number; readonly scale: number };
  readonly pages: readonly { readonly colour: string; readonly depth: string }[];
  readonly ships: Readonly<Record<string, ShipIndex>>;
  readonly effects: Readonly<Record<string, readonly (SheetCell | null)[]>>;
}

class Unreadable extends Error {
  override readonly name = 'Unreadable';
}

const record = (value: unknown, what: string): Readonly<Record<string, unknown>> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Unreadable(`${what} is no object`);
  return value as Readonly<Record<string, unknown>>;
};

const list = (value: unknown, what: string): readonly unknown[] => {
  if (!Array.isArray(value)) throw new Unreadable(`${what} is no list`);
  return value;
};

const number = (value: unknown, what: string): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Unreadable(`${what} is no number`);
  return value;
};

const text = (value: unknown, what: string): string => {
  if (typeof value !== 'string') throw new Unreadable(`${what} is no text`);
  return value;
};

function cellOf(value: unknown, pages: number, what: string): SheetCell | null {
  if (value === null) return null;
  const parts = list(value, what).map((part, index) => number(part, `${what}'s part ${index}`));
  const [page = -1, , , width = 0, height = 0] = parts;
  if (parts.length !== 7 || !Number.isInteger(page) || page < 0 || page >= pages || width <= 0 || height <= 0)
    throw new Unreadable(`${what} is no cell on the sheets`);
  return parts as unknown as SheetCell;
}

const entries = <Value>(value: unknown, what: string, read: (each: unknown, name: string) => Value) =>
  Object.fromEntries(Object.entries(record(value, what)).map(([name, each]) => [name, read(each, name)]));

/** The index from its JSON; throws, saying what is wrong, where it is not one the forge writes. */
export function readShips(json: unknown): ShipsIndex {
  const index = record(json, 'the ships index');
  const pages = list(index.pages, 'its pages').map((page, n) => {
    const { colour, depth } = record(page, `page ${n}`);
    return { colour: text(colour, `page ${n}'s colour`), depth: text(depth, `page ${n}'s depth`) };
  });
  const views = record(index.views, 'its views');
  const axis = (name: string) => list(views[name], `its ${name}`).map((angle) => number(angle, `a turn of ${name}`));
  const depth = record(index.depth, 'its depth');
  const cells = (value: unknown, what: string) =>
    list(value, what).map((cell, n) => cellOf(cell, pages.length, `${what}'s cell ${n}`));
  return {
    pxPerM: number(index.pxPerM, 'its pixels a metre'),
    elevation: number(index.elevation, 'its elevation'),
    views: { yaws: axis('yaws'), pitches: axis('pitches'), rolls: axis('rolls') },
    depth: { base: number(depth.base, "its depth's base"), scale: number(depth.scale, "its depth's scale") },
    pages,
    ships: entries(index.ships, 'its ships', (ship, name) => {
      const own = record(ship, name);
      return {
        layers: entries(own.layers, `${name}'s layers`, (frames, layer) =>
          list(frames, layer).map((views, frame) => cells(views, `${layer} frame ${frame}`)),
        ),
        channels: list(own.channels, `${name}'s channels`).map((channel, n) => {
          const parts = record(channel, `${name}'s channel ${n}`);
          return {
            name: text(parts.name, `channel ${n}'s name`),
            ramp: text(parts.ramp, `channel ${n}'s ramp`),
            step: number(parts.step, `channel ${n}'s step`),
          };
        }),
      };
    }),
    effects: entries(index.effects, 'its effects', (frames, name) => cells(frames, name)),
  };
}

/** Where in `values` the one nearest `value` is, past either end the end; but `kept`, a place in `values`, while
 *  the nearest is no more than `margin` nearer. */
function nearest(values: readonly number[], value: number, kept: number, margin: number): number {
  const best = values.reduce(
    (best, each, index) => (Math.abs(each - value) < Math.abs((values[best] ?? 0) - value) ? index : best),
    0,
  );
  const keptAt = values[kept];
  const near = (index: number) => Math.abs((values[index] ?? 0) - value);
  return keptAt !== undefined && near(kept) - near(best) <= margin ? kept : best;
}

/** The grid's view nearest a turn (degrees), numbered as the forge numbers them, the rolls fastest. Given the view
 *  shown `last`, each of its angles holds until another is nearer by more than `margin` degrees, so a turn held near
 *  the middle of two views never flickers between them. */
export function viewAt(grid: Grid, yaw: number, pitch: number, roll: number, last = -1, margin = 0): number {
  const [pitches, rolls] = [grid.pitches.length, grid.rolls.length];
  const was = last < 0 ? [-1, -1, -1] : [Math.floor(last / (pitches * rolls)), Math.floor(last / rolls) % pitches];
  const turned = nearest(grid.yaws, yaw, was[0] ?? -1, margin) * pitches;
  const pitched = (turned + nearest(grid.pitches, pitch, was[1] ?? -1, margin)) * rolls;
  return pitched + nearest(grid.rolls, roll, last < 0 ? -1 : last % rolls, margin);
}

/** How many frames `layer` of `ship` has: 0 where the forge drew no such layer. */
export const framesOf = (ship: ShipIndex, layer: string): number => ship.layers[layer]?.length ?? 0;

/** A layer's cell in a frame and a view: null where it draws nothing there, or has no such frame. */
export const cellAt = (ship: ShipIndex, layer: string, frame: number, view: number): SheetCell | null =>
  ship.layers[layer]?.[frame]?.[view] ?? null;

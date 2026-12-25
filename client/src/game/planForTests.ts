// A mission planned at the galaxy console with no page behind it, alone or with a Company whose room each test speaks
// for, for the tests of the plan and of the way down.
import type { Mustered, Planned, Rally, Say, Start } from '../../../shared/rooms/rally.ts';
import type { Sides } from '../../../shared/war/cause.ts';
import type { Reported } from '../net/warLink.ts';
import type { BriefingChoice, BriefingSaid } from '../platform/briefing.ts';
import type { Pad } from '../platform/input.ts';
import type { MenuSaid } from '../platform/messages.ts';
import { Briefing, type Pads } from './briefing.ts';
import type { Site } from './missionPlan.ts';
import { fileOf, KIT, runAt, shellAt } from './shellForTests.ts';

export const site: Site = { at: 'kestrel/high-kite', world: 'Kestrel', site: 'High Kite' };
const names = ['OffscreenCanvas', 'ImageData', 'createImageBitmap'] as const;

type Hook = (does: () => void) => void;
/** Has every map's picture made of nothing in each test of a file, by the hooks it hands over, and counts those let go
 *  unseen. */
export function pictures(beforeEach: Hook, afterEach: Hook) {
  const kept = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const),
    seen = { closed: 0 };
  beforeEach(() => {
    seen.closed = 0;
    const pen = new Proxy({}, { get: () => () => undefined, set: () => true });
    const made = {
      OffscreenCanvas: class {
        getContext = () => pen;
      },
      ImageData: class {},
      createImageBitmap: () => Promise.resolve({ close: () => void seen.closed++ }),
    };
    for (const name of names) Object.defineProperty(globalThis, name, { configurable: true, value: made[name] });
  });
  afterEach(() => {
    for (const [name, was] of kept)
      if (was) Object.defineProperty(globalThis, name, was);
      else Reflect.deleteProperty(globalThis, name);
  });
  return seen;
}

type Told = Omit<Say, 'down'>;
/** The room of a Company, whose word each test gives, and what it is told. */
export class Room {
  rally: Rally | null = null;
  readonly told: Told[] = [];
  readonly bounds: Start[] = [];
  left = 0;
  musters = (where: 'console' | 'pads', say: Omit<Told, 'at'>) => void this.told.push({ at: where, ...say });
  bound = (start: Start) => void this.bounds.push(start);
  lands = () => undefined;
  tick = () => undefined;
  leave = () => void this.left++;
  get last() {
    return this.told.at(-1)!;
  }
}
export const soldier = {
  name: 'Bram Li',
  call: 'Slip',
  faction: 'Dorset',
  seed: 4,
  points: 0,
  gun: null,
  field: null,
} as const;
export const mate = (player: number, more: Partial<Mustered> = {}): Mustered => ({
  ...{ player, account: null, name: `Pilot ${player}`, pledge: null, leads: player === 1, at: 'console', mark: null },
  ...{ ready: false, down: false, squad: [soldier] },
  ...more,
});
export const planned: Planned = {
  ...{ at: site.at, kind: 'open', level: 2, drop: null, day: 20_000, won: 0, cause: null },
};
/** The Company as its room tells the commander `player` of it. */
export const rallyOf = (player: number, commanders: readonly Mustered[], more: Partial<Rally> = {}): Rally => ({
  ...{ player, commanders, locked: false, seat: null, planned, count: null, wait: null, start: null, refused: null },
  told: null,
  ...{ paid: 0, ...more },
});

/** The bank of a commander whose missions paid `credits`. */
const paid = (credits: number) => {
  const none = { credits: 0, alloy: 0, plate: [], medkit: [] };
  return { bank: { ...none, credits }, field: none };
};

interface Around {
  /** What their missions paid, which opens every difficulty unless it is less. */
  readonly credits?: number;
  readonly link?: { war: Reported | null; hour: number } | null;
  readonly armies?: (sides: Sides) => Promise<unknown>;
  /** Whether the player leads their Company. */
  readonly leads?: boolean;
}
export function planning(room: Room | null = null, around: Around = {}) {
  const { credits = 6960, link = null, armies = () => Promise.resolve(), leads = true } = around,
    said: (BriefingSaid | null)[] = [],
    news: string[] = [],
    pads: { -readonly [Key in keyof Pads<Room>]: Pads<Room>[Key] } = { room, leader: room && 'Pilot 1', leads },
    chart = {
      landing: undefined as Site | undefined,
      shuts: [] as string[],
      settle: (to?: Site) => void (chart.landing = to),
      shut: (_shell: unknown, words: string) => void chart.shuts.push(words),
    },
    page = {
      pad: null as Pad | null,
      menus: (each: MenuSaid) => {
        if (each.kind === 'briefing') said.push(each.said);
        else if (each.kind === 'news' || each.kind === 'announce') news.push(each.text);
      },
    };
  const { shell } = shellAt('orbit', {
    profile: fileOf({ cleared: true, save: 'orbit', haul: paid(credits) }),
    p: runAt('orbit').p,
  });
  const briefing = new Briefing(
    page,
    KIT.guns,
    () => pads,
    link,
    chart,
    armies,
    () => 20_000,
  );
  const ask = (...asked: BriefingChoice[]) =>
    briefing.holds(
      shell,
      asked.map((each) => ({ kind: 'briefing', asked: each })),
    );
  /** The map as the page is told of it, once its picture is made. */
  const map = async () => {
    await new Promise(setImmediate);
    const last = said.findLast((each) => each && 'map' in each);
    if (!last || !('map' in last)) throw new Error('the page was told no map');
    return last;
  };
  return { said, news, chart, page, shell, briefing, ask, map, pads };
}

// The galaxy map's table aboard a Union's frigate, for the route that opens it. It is the vessel's own table with its
// long side to the deck: a quarter turn puts the commander and the camera where the vessel has them round its own.
import type { Union, UnionView } from '../../../shared/union/types.ts';
import { planetName } from '../../../shared/union/catalog.ts';
import { lens as viewAt, type View } from '../gpu/raumPath.ts';
import type { Camera } from '../mission/keel/keel.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { unionLink } from '../net/unionLink.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Choice } from '../platform/messages.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
import { BRIDGE_Z, FRIGATE_TABLE as table } from '../platform/vessel.ts';
import type { UnionOrders } from './conquestTypes.ts';
import type { GalaxyRoute } from './galaxyRoute.ts';
import { atTable } from './galaxyTable.ts';
import type { HomeRoute } from './homeRoute.ts';
import type { Shell } from './shell.ts';
import { aboard } from './unionTravel.ts';

const quarter = Math.PI / 2;
/** The height of a standing commander's eyes. */
const EYES = 1.65;

/** A camera over the frigate's deck, as the vessel's bridge would have it round its own table. */
export function toBridge({ eye: [x, y, z], front, fov }: Pick<View, 'eye' | 'front' | 'fov'>): Camera {
  return {
    ...{ x: z - table.z, y, z: BRIDGE_Z + table.x - x, fov },
    yaw: Math.atan2(front[0], -front[2]) - quarter,
    pitch: Math.asin(Math.max(-1, Math.min(1, front[1]))),
  };
}

/** The same the other way: a camera on the bridge, over the frigate's deck. */
export const toDeck = ({ x, y, z, yaw, pitch, fov }: Camera): View =>
  viewAt([table.x + BRIDGE_Z - z, y, table.z + x], yaw + quarter, pitch, 0, fov);

/** How the map's route has the deck drawn behind it. */
export interface Behind {
  readonly cam: View;
  /** The chart's lift off the glass, negative as it gathers an order. */
  readonly lift: number;
  /** How much of the deck's own readings still shows, 0 to 1. */
  readonly readings: number;
}

/** The deck as last drawn for a commander who walks it. */
export interface Walked {
  readonly player: { readonly x: number; readonly z: number; readonly yaw: number; readonly pitch: number };
  readonly cam: View;
  readonly seated: boolean;
  readonly touch: boolean;
  readonly padMode: boolean;
  readonly behind: (target: GPUTexture, time: number, view: Behind) => void;
}

/** What a frame of the walk takes from the map's route, and tells it. */
export interface TableFrame {
  /** The map has the frame: the deck is only drawn, as the map's own lens sees it. */
  readonly chart?: Behind;
  /** Where the commander and their camera are, as drawn. */
  readonly walked?: (seen: Pick<Walked, 'player' | 'cam' | 'seated'>) => void;
}

/** A deck that is not the vessel's with a galaxy map table on it, all of it in the vessel's own coordinates. */
export interface ChartDeck {
  readonly berth: { planet: string; guest: boolean };
  readonly orders: UnionOrders | undefined;
  readonly eye: Camera | null;
  /** The clock the deck's crew and sky go by. */
  readonly time: number;
  readonly name: string;
  free(shell: Shell): boolean;
  near(): boolean;
  behind(target: GPUTexture, lens: Camera, lift: number, readings: number): void;
  warp(planet: string): void;
}

/** What a Union has to order from its map, and who may: its leader and officers, aboard their own frigate. */
function ordersOf({ me, formations }: UnionView, house: Union): UnionOrders {
  return {
    ...{ name: house.name, tag: house.tag, home: house.home, rally: house.goal },
    officer: me.tag === house.tag && me.rank !== 'Member',
    ships: formations.map(({ name, tag, planet, aboard }) => ({ name, tag, planet, crew: aboard.length })),
    sending: () => unionLink.ordering,
    send: (order) => unionLink.order(order),
  };
}

export class FrigateChart implements ChartDeck {
  /** The map is up, or on its way: the walk waits for it. */
  open = false;
  walked: Walked | undefined;
  /** The table's prompt over the deck, for the game to paint. */
  cue: (ctx: OffscreenCanvasRenderingContext2D, motion: UiMotion) => void = () => undefined;
  private readonly visit: { readonly time: number; walks(shell: Shell): boolean };
  private read: UnionView | undefined;
  private told: UnionOrders | undefined;

  constructor(visit: FrigateChart['visit']) {
    this.visit = visit;
  }

  private get house() {
    return aboard(unionLink.current());
  }
  /** Whether the commander is aboard a frigate, with its deck drawn. */
  get aboard() {
    return !!this.walked && !!this.house;
  }
  get name() {
    return this.house?.name ?? '';
  }
  get time() {
    return this.visit.time;
  }
  get orders() {
    const view = unionLink.current(),
      { house } = this;
    if (view !== this.read) [this.read, this.told] = [view, view && house && ordersOf(view, house)];
    return this.told;
  }
  get berth() {
    return { planet: planetName(this.house?.ship?.planet ?? 'raum'), guest: !this.orders?.officer };
  }
  get eye() {
    return this.walked ? toBridge(this.walked.cam) : null;
  }
  free(shell: Shell) {
    return this.aboard && this.visit.walks(shell);
  }
  /** Whether the commander stands at the table, as the vessel asks it. */
  near() {
    if (!this.walked || this.walked.seated) return false;
    const { x, z, yaw, pitch } = this.walked.player;
    return atTable({ x: z - table.z, y: EYES, z: BRIDGE_Z + table.x - x, yaw: yaw - quarter, pitch });
  }
  behind(target: GPUTexture, lens: Camera, lift: number, readings: number) {
    this.walked?.behind(target, this.visit.time, { cam: toDeck(lens), lift, readings });
  }
  warp(planet: string) {
    unionLink.order({ type: 'jump', planet: planet.toLowerCase() });
  }
}

/** Has the map's route open from the frigate's table while the commander is aboard one. */
export function joinMap(home: HomeRoute, galaxy: GalaxyRoute, shell: Shell, screen: () => Screen) {
  const { map } = home;
  galaxy.deck = () => (home.active && map.aboard ? map : undefined);
  map.cue = (ctx, motion) => galaxy.deckPrompt(ctx, screen(), shell, motion);
}

/** The table's own keys, which the walk would take for a seat or the sound. */
const tableKey = (event: InputEvent) =>
  event.kind === 'key' && event.down && ['e', 'm'].includes(event.key.toLowerCase());

/** A frame of a visit: the galaxy map's while a frigate's has it, else the walk's. Whether it was the map's. */
export function stepVisit(
  home: HomeRoute,
  galaxy: GalaxyRoute,
  shell: Shell,
  screen: Screen,
  clock: { readonly now: number; readonly elapsed: number },
  events: readonly InputEvent[],
  choices: readonly Choice[],
): boolean {
  const { map } = home;
  const { now, elapsed } = clock;
  map.open = false;
  // While the mouse is held, the browser gives a finger's press no place.
  if (
    shell.locked &&
    events.some((event) => event.kind === 'pointer' && event.phase === 'down' && event.type === 'touch')
  )
    shell.release();
  let rest = events;
  galaxy.underway = false;
  if (!map.aboard) {
    if (galaxy.active) galaxy.stop();
  } else {
    const near = map.free(shell) && map.near();
    if (near && !galaxy.active) [shell.touchMode, shell.padMode] = [map.walked!.touch, map.walked!.padMode];
    map.open = galaxy.step(shell, screen, now, events, choices.length > 0);
    if (!map.open && near) rest = galaxy.deckEvents.filter((event) => !tableKey(event));
  }
  home.step(shell, elapsed, rest, choices);
  return map.open;
}

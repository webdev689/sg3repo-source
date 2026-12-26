// Conquest WebGPU 2.1 geography. Ship position is independent of the inspected world.
// All positions in the chart are logical (CSS) pixels.
import { landing } from '../mission/operations/landings.ts';
import { barred, standing, type Theater } from './conquestWar.ts';
import { stateWords } from './frontWords.ts';

export interface Faction {
  id: string;
  name: string;
  short: string;
  color: string;
}
export interface Region {
  id: string;
  name: string;
  lon: number;
  lat: number;
}
export interface World {
  id: string;
  name: string;
  seed: number;
  kind: string;
  system: string;
  ring: boolean;
  regions: Region[];
}
export interface Sector {
  id: string;
  name: string;
}
export interface System {
  id: string;
  name: string;
  sector: string;
  palette: number;
}
export interface Campaign {
  factions: Faction[];
  worlds: World[];
  sectors: Sector[];
  systems: System[];
}
export type XY = readonly [number, number];
export interface Topology {
  hub: string;
  sectors: {
    id: string;
    centerDegrees: number;
    territories: { worldId: string; band: number; anchor: XY; boundary: XY[] }[];
  }[];
}
export interface Landing {
  readonly at: string;
  readonly world: string;
  readonly site: string;
}
export interface ChartState {
  data: Campaign;
  map: Topology;
  world: World;
  system: System;
  sector: Sector;
  at: World | null;
  /** The player is aboard a vessel not their own, which only its commander takes elsewhere. */
  guest?: boolean;
  /** The planet the vessel is to warp to, as the chart is closed for it. */
  course?: string;
  /** The landing site of the mission locked in, and the one the player asks to plan a mission at. */
  landing?: Landing;
  plan?: Landing;
  /** The region of the mission chosen by whoever leads the player, and whether it is locked in. */
  chosen?: { readonly at: string; readonly locked: boolean } | null;
  level: 0 | 1 | 2 | 3;
  layer: 'terrain' | 'power' | 'lattice';
  site: number;
  time: number;
  yaw: number;
  overhead: number;
  zoom: number;
  zoomTarget?: string;
  panX: number;
  panY: number;
  lift: number;
  hover: string;
  lon: number;
  lat: number;
  borders: boolean;
  modal: '' | 'worlds' | 'guide' | 'war' | 'council' | 'fleets';
  /** The proposal under inspection, scoped to its faction and round. Never a landing site. */
  proposal?: string;
  scroll: number;
  query: string;
  searchKeys?: boolean;
  /** Whether the last press was a finger's. */
  touched?: boolean;
  filter: string;
  systemsOpen?: boolean;
  /** The war as last told; null or none where there is no report of it. */
  theater?: Theater | null;
  /** The report row or fleet under inspection. */
  row?: number;
}
export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Face = 'mono' | 'display' | 'signal';
export interface Paint {
  rect(x: number, y: number, w: number, h: number, color: string): void;
  gradient(x: number, y: number, w: number, h: number, top: string, bottom: string): void;
  line(x: number, y: number, x2: number, y2: number, color: string, width?: number): void;
  triangle(a: XY, b: XY, c: XY, color: string, colorB?: string, colorC?: string, material?: number): void;
  circle(x: number, y: number, radius: number, color: string): void;
  glow(x: number, y: number, radius: number, color: string): void;
  // Glyphs centered vertically at y, size in CSS pixels. Colors #RRGGBB or #RRGGBBAA.
  text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    face?: Face,
    align?: 'left' | 'center' | 'right',
    maxWidth?: number,
  ): void;
  width(value: string, size: number, face?: Face): number;
  // logo, faction0..3, unit0..3, pod0..3, crest0..2. Center anchor.
  image(key: string, x: number, y: number, w: number, h: number, tint?: string, radians?: number): void;
  planet(
    body: World,
    x: number,
    y: number,
    radius: number,
    lon: number,
    lat: number,
    time: number,
    region?: number,
    ground?: { readonly held: number; readonly attacked: number },
  ): void;
  sun(x: number, y: number, radius: number, palette: number, time: number): void;
  clip(box: Bounds | null): void;
  // Each new hit overlays previous ones. Null clip restores full screen.
  hit(id: string, x: number, y: number, w: number, h: number): void;
  polygon(id: string, points: readonly XY[]): void;
}

// Only region geometry ships with the navigation chart. Never infer that a region
// without an ownership or threat update is unclaimed or free of the Lattice.
export function survey(world: World) {
  const total = world.regions.length;
  return total ? total + ' regions' : 'Safe city';
}

/** Whose a planet is, or how many regions it has where nobody has told. */
export function allegiance(state: Pick<ChartState, 'theater'>, world: World) {
  const known = standing(state.theater, world.id);
  return known ? stateWords(known) : survey(world);
}

/** Where the action over a planet's system leads: into the planet the vessel is at, or to another. */
export function passage({ at, world, guest }: ChartState): 'inspect' | 'warp' | 'held' {
  return at === world ? 'inspect' : guest ? 'held' : 'warp';
}

/** The landing site in view, where its planet has ground to land on. */
export function groundSite({ world, site }: ChartState) {
  const region = world.regions[site];
  return region && landing(region.id) ? { at: region.id, world: world.name, site: region.name } : undefined;
}

/** Why no mission can be planned at the site in view, in the button's few words; undefined where one can, or where no
 *  war is told to go by. */
export function refusal(state: ChartState): string | undefined {
  const site = groundSite(state);
  if (site && state.guest && state.chosen?.at !== site.at) return 'Only your leader chooses';
  return site && state.theater ? barred(state.theater, site.at) : undefined;
}

/** How far a region is on the way to a mission: locked in, or chosen by whoever leads the player. */
export const mission = ({ landing, chosen }: ChartState, region: string) =>
  region === landing?.at || (region === chosen?.at && chosen.locked)
    ? ' / LOCKED IN'
    : region === chosen?.at
      ? ' / CHOSEN'
      : '';

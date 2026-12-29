// The interior plan is the only source of geometry for art, navigation, the wrist and mission orders.
import { contractOf } from './shiftContract.ts';
import { extension, greatHall, type Landmark } from './shiftWings.ts';
import { dryDock, serviceCut } from './shiftService.ts';
import { expose } from './shiftPerimeter.ts';
import { provinces, type Province } from './provinces.ts';
import { diversifyCircuits } from './shiftCircuits.ts';
import { refit, type Form } from './shiftRooms.ts';
import { installCrossing, type Crossing } from './shiftCrossing.ts';
import { strata, type Strata } from './shiftStrata.ts';
import type { XZ } from './land.ts';
import type { Find } from '../../../../shared/missionPay.ts';

export type Site = 'wreck' | 'cave' | 'derelict';
export type Role =
  | 'arrival'
  | 'relay'
  | 'roll'
  | 'box'
  | 'release'
  | 'ward'
  | 'freight'
  | 'turbine'
  | 'mess'
  | 'pump'
  | 'drill'
  | 'berths'
  | 'store'
  | 'sump'
  | 'lock'
  | 'gallery'
  | 'chapel';
export type Side = 'N' | 'E' | 'S' | 'W';
export interface Cover extends XZ {
  pier?: boolean;
  w: number;
  d: number;
  h: number;
  kind: 'crate' | 'bank' | 'bed' | 'rock' | 'pipe' | 'pillar' | 'tank' | 'table' | 'rack';
}
export interface Room extends XZ {
  id: number;
  role: Role;
  name: string;
  w: number;
  d: number;
  h: number;
  opens: Side[];
  cover: Cover[];
  crossing?: Crossing;
  form?: Form;
  landmark?: Landmark;
}
export interface Hall extends XZ {
  a: number;
  b: number;
  w: number;
  d: number;
  h: number;
  alongX: boolean;
  exterior?: 1 | -1;
  service?: boolean;
}
export interface Door extends XZ {
  acrossX: boolean;
  kind: 'relay' | 'roll' | 'release';
}
export interface ExpeditionPlan extends Strata {
  readonly province: Province;
  readonly at: string;
  seed: number;
  site: Site;
  level: number;
  rooms: Room[];
  halls: Hall[];
  doors: Door[];
  landing: XZ;
  exit: XZ;
  relay: XZ;
  roll: XZ;
  box: XZ;
  release: XZ;
  finds: Find[];
}

export const deck = 0.5,
  wall = 0.7,
  opening = 6,
  gateHeight = 7.5,
  gateDepth = 0.65;

import { findsAt, pile } from '../../../../shared/missionPay.ts';
import { random, shuffled } from './land.ts';

export const sites = ['derelict', 'wreck', 'cave'] as const;
export const siteNames = { wreck: 'Mercy of Kestrel', cave: 'Nine Bell Mine', derelict: 'The Ice House' };
export const siteTypes = { wreck: 'Downed vessel', cave: 'Caverns', derelict: 'Space derelict' };

// A second way in, a link between work faces, or a way around a stalled freight line.
export const workplaces = { wreck: 'Stretcher intake', cave: 'Cross tunnel', derelict: 'Night dispatch' };
export const bypasses = { wreck: 'Scrub room', cave: 'Blasting shelter', derelict: 'Customs' };
export const outerWorks = { wreck: 'Sterilizer', cave: 'Fan house', derelict: 'Air plant' };

// The crew had a working day before the place fell. Keep changing rooms by the entrance,
// heavy equipment by the breaker and quiet places beyond the isolation doors.
const names: Record<Role, [string, string, string]> = {
  arrival: ['Boat bay', 'Casualty lock', 'Cage landing'],
  relay: ['Shore power', 'Backup power', 'Drive power'],
  roll: ['Purser’s office', 'Triage register', 'Lamp tally'],
  box: ['Cold archive', 'Flight recorder', 'Blast recorder'],
  release: ['Cargo interlock', 'Stretcher return', 'Ore bypass'],
  ward: ['Isolation', 'Burn ward', 'Aid post'],
  freight: ['Cold stores', 'Stretcher bay', 'Ore bins'],
  turbine: ['Compressor', 'Port turbine', 'Ventilation'],
  mess: ['Night galley', 'Galley', 'Canteen'],
  pump: ['Cryo feed', 'Bilge pumps', 'Drain pumps'],
  drill: ['Mooring winch', 'Winch room', 'Drill head'],
  berths: ['Standby bunks', 'Crew bunks', 'Sleep shack'],
  store: ['Spare seals', 'Stores', 'Tool store'],
  sump: ['Water tank', 'Flood tank', 'Sump'],
  lock: ['Vacuum lock', 'Decon', 'Dust gate'],
  gallery: ['Spine', 'Main passage', 'Haul road'],
  chapel: ['Memorial', 'Chapel', 'Candle shelf'],
};
const contents: Record<Role, Cover['kind'][]> = {
  arrival: ['rack', 'bank', 'crate', 'crate'],
  relay: ['tank', 'pipe', 'bank', 'pillar'],
  roll: ['bank', 'table', 'bed', 'rack'],
  box: ['bank', 'pillar', 'rack', 'crate'],
  release: ['crate', 'bank', 'tank'],
  ward: ['bed', 'bank', 'bed', 'bed'],
  freight: ['crate', 'rack', 'crate', 'crate'],
  turbine: ['pillar', 'pipe', 'pillar', 'bank'],
  mess: ['table', 'table', 'rack'],
  pump: ['pipe', 'tank', 'pipe', 'tank'],
  drill: ['bank', 'pillar', 'pipe'],
  berths: ['bed', 'rack', 'bed', 'bed'],
  store: ['crate', 'rack', 'rack', 'crate'],
  sump: ['tank', 'pipe', 'rock'],
  lock: ['bank', 'rack'],
  gallery: ['pillar', 'crate', 'pillar'],
  chapel: ['table', 'pillar', 'table'],
};
const shapes: Record<Cover['kind'], [number, number, number]> = {
  crate: [2.6, 2.2, 1.5],
  bank: [3.5, 1.3, 1.8],
  bed: [2.7, 1.3, 0.95],
  rock: [3.4, 3.2, 2.9],
  pipe: [3.5, 1.7, 1.35],
  pillar: [2, 2, 0],
  tank: [2.6, 2.6, 3.6],
  table: [3.5, 1.65, 0.97],
  rack: [3.2, 1.5, 2.7],
};

function furnish(room: Room, site: Site, r: () => number, seed: number) {
  const { role, x, z, w, d, h } = room;
  const turn = Math.floor(r() * 4);
  contents[role].forEach((item, i) => {
    const corner = (i + turn) % 4;
    const kind = site === 'cave' && (item === 'pillar' || (i === 2 && r() < 0.65)) ? 'rock' : item;
    // The recorder's old blast bank becomes an inner partition on the new charts.
    // Keep the four-metre axial lanes, the rib behind it and the original random
    // draw count. Its entire silhouette belongs to one destructible field part.
    const partition = seed >= 109 && role === 'box' && kind === 'bank';
    const [a, b, tall] = partition ? ([7.75, 1.3, 4.85] as const) : shapes[kind],
      along = role === 'ward' || role === 'berths' || r() < 0.5;
    const width = along ? a : b,
      depth = along ? b : a;
    const offset = (side: number, size: number) => 4 + size / 2 + r() * (side / 2 - size - 5);
    const cx = x + (corner === 0 || corner === 3 ? -1 : 1) * offset(w, width);
    const cz = z + (corner < 2 ? -1 : 1) * offset(d, depth);
    room.cover.push({ kind, x: cx, z: cz, w: width, d: depth, h: tall || h });
  });
}

export type Grid = [x: number, z: number];
export interface Cell {
  at: Grid;
  stationName?: string;
  role: Role;
}
export type Join = [a: Cell, b: Cell, gate?: Door['kind']];

// Start with two paths to power. The relay is on the far corner of a working circuit.
// After the seal comes a second circuit through the freight return. Only a deliberate
// detour beyond the registry can reach the incident recorder. No unmotivated dead ends.
function layout(site: Site, r: () => number, extended: boolean, pattern: number, deep: boolean) {
  const cells: Cell[] = [],
    joins: Join[] = [];
  const add = (x: number, z: number, role: Role) => {
    const cell: Cell = { at: [x, z], role };
    cells.push(cell);
    return cell;
  };
  const pass = (from: Cell, to: Cell, gate?: Door['kind']) => {
    joins.push(gate ? [from, to, gate] : [from, to]);
    return to;
  };
  const pick = (...choices: Role[]) => {
    const fresh = choices.filter((role) => !cells.some((cell) => cell.role === role));
    const pool = fresh.length ? fresh : choices;
    return pool[Math.floor(r() * pool.length)]!;
  };
  const port = 1 + Number(r() < (site === 'wreck' ? 0.75 : 0.36));
  const top = 2 + Number(r() < (site === 'cave' ? 0.8 : 0.58) || deep);
  const starboard = 1 + Number(r() < (site === 'derelict' ? 0.75 : 0.5));
  const start = add(0, 0, 'arrival');
  const fork = pass(start, add(0, -1, pick('mess', 'berths', 'gallery')));
  let a = fork,
    b = fork;
  for (let x = 1; x <= port; x++) a = pass(a, add(-x, -1, x === 1 ? 'freight' : pick('drill', 'store')));
  for (let z = 2; z < top; z++) a = pass(a, add(-port, -z, site === 'cave' ? 'drill' : 'pump'));
  const relay = pass(a, add(-port, -top, 'relay'));
  for (let z = 2; z <= top; z++) b = pass(b, add(0, -z, z === top ? 'lock' : pick('ward', 'mess', 'berths')));
  const seal = b;
  for (let x = 1; x < port; x++) b = pass(b, add(-x, -top, 'turbine'));
  pass(b, relay);

  // A quiet side chamber is sometimes accessible from two sides. Its supplies always exist.
  const pocket = pass(a, add(a.at[0] - 1, a.at[1], pick('store', 'sump', 'drill')));
  if (r() < 0.45) pass(pass(pocket, add(-port - 1, -top, site === 'cave' ? 'pump' : 'drill')), relay);

  // People passed through two separate sides of a changing station. Freight bypasses
  // it entirely. Opening the return therefore saves two whole spans on every map.
  const dirty = pass(seal, add(0, -top - 1, site === 'derelict' ? 'lock' : 'pump'), 'relay');
  const clean = pass(dirty, add(1, -top - 1, site === 'wreck' ? 'ward' : 'store'));
  dirty.stationName = { wreck: 'Wash down', cave: 'Boot wash', derelict: 'Air shower' }[site];
  clean.stationName = { wreck: 'Pre-op', cave: 'Changing room', derelict: 'Suit check' }[site];
  let inside = pass(clean, add(1, -top, starboard === 1 ? 'roll' : pick('ward', 'berths')));
  if (starboard === 2) inside = pass(inside, add(2, -top, 'roll'));
  const roll = inside;
  // On some shifts unload through the port in the spine. On others, follow the long wall.
  const bend = starboard === 2 ? Math.floor(r() * top) : 0;
  let x = starboard;
  for (let n = top - 1; n >= 0; n--) {
    if (n === 0 && x === 1) break;
    inside = pass(inside, add(x, -n, n === 0 ? 'freight' : n === 1 ? pick('pump', 'sump', 'drill') : 'gallery'));
    if (x === 2 && n === bend && n > 0) {
      inside = pass(inside, add(1, -n, 'lock'));
      x = 1;
    }
  }
  const release = pass(inside, add(1, 0, 'release'));
  pass(release, start, 'release');
  const depth = 1 + Number(r() < 0.6);
  const up = starboard > 1 && r() < 0.52;
  let back = roll;
  for (let n = 1; n <= depth; n++)
    back = pass(
      back,
      add(starboard + (up ? 0 : n), -top - (up ? n : 0), n === 1 ? 'chapel' : 'gallery'),
      n === 1 ? 'roll' : undefined,
    );
  pass(back, add(starboard + (up ? 1 : depth), -top - (up ? depth : 1), 'box'));
  // Add passages after the original draws. None connect opposite sides of a seal.
  if (extended) {
    const find = (x: number, z: number) => cells.find((c) => c.at[0] === x && c.at[1] === z);
    if (site === 'wreck') {
      // One fire team can take the casualty entrance while the rest hold the spine.
      const intake = pass(start, add(-1, 0, 'ward'));
      intake.stationName = workplaces.wreck;
      pass(intake, find(-1, -1)!);
    } else if (site === 'cave') {
      // Follow the existing seam. Stretching a shallow mine for a third row
      // would also move the objective, change the recorder and lengthen the escape.
      if (top === 3) {
        const cut = find(-1, -2) ?? pass(find(-2, -2)!, add(-1, -2, 'drill'));
        cut.stationName = workplaces.cave;
        pass(cut, find(0, -2)!);
        if (port === 2) pass(cut, find(-1, -1)!);
      } else if (port === 2) {
        const cut = find(-1, -2)!;
        cut.stationName = workplaces.cave;
        pass(cut, find(-1, -1)!);
      } else {
        const cut = pass(start, add(-1, 0, 'drill'));
        cut.stationName = workplaces.cave;
        pass(cut, a);
        pass(pass(cut, add(-2, 0, 'sump')), pocket);
      }
    } else {
      // The cold chain needs a second lane past the last loading turn.
      const east = inside.at[0] === 2;
      const row = east ? 1 : -1;
      const pickup = find(2, row) ?? add(2, row, 'store');
      const dispatch = east ? add(1, 1, 'freight') : add(2, 0, 'freight');
      dispatch.stationName = workplaces.derelict;
      const linked = joins.some(([a, b]) => (a === inside && b === pickup) || (b === inside && a === pickup));
      if (!linked) pass(inside, pickup);
      pass(pass(pickup, dispatch), release);
    }
  }
  // Beyond isolation, keep adjacent passages on the same side of the locks. In a narrow
  // archive the spare line runs over the wash rooms. A wide one can go straight to the roll.
  if (pattern && cells.length < 24) {
    const annex = (x: number, z: number) => cells.find((c) => c.at[0] === x && c.at[1] === z);
    const corner = annex(2, -top - 1);
    const wide = starboard === 2 && !corner;
    const long = wide && pattern === 3 && cells.length <= 20;
    if (wide && pattern !== 2 && !long) {
      const bypass = pass(clean, add(2, -top - 1, 'gallery'));
      bypass.stationName = bypasses[site];
      pass(bypass, roll);
    } else if (cells.length <= 22) {
      const outer = pass(dirty, add(0, -top - 2, 'pump'));
      const spare = pass(outer, add(1, -top - 2, 'store'));
      outer.stationName = outerWorks[site];
      pass(spare, clean);
      // In some wide plans, bypass the change room entirely. Never touch the sealed archive.
      if (long) {
        const far = pass(spare, add(2, -top - 2, 'gallery'));
        pass(pass(far, add(2, -top - 1, 'lock')), roll);
      }
    }
  }
  return { cells, joins, top };
}

export function planExpedition(
  seed: number,
  level: number,
  province: Province = provinces[seed % provinces.length]!,
  at = '',
): ExpeditionPlan {
  const site = sites[seed % 3]!;
  // The original survey of each site is retained. The next two surveys open its service passages.
  const extended = seed > 0 && (seed - 1) % 9 >= 3;
  const geology = random(seed ^ 0x4e8bb);
  const pattern = seed < 4 ? 0 : Math.floor(geology() * 4);
  const contract = contractOf(seed);
  const { cells, joins, top } = layout(site, random(seed ^ 0x782be), extended, pattern, contract === 8);
  extension(contract, cells, joins);
  diversifyCircuits(seed, site, cells, joins);
  const first = top === 2 ? 3 : 5;
  const choices = top === 2 ? 3 : 7;
  const pick = contract === 8 ? 7 : seed < 4 ? first : 1 + Math.floor(geology() * choices);
  const r = random(seed ^ 0xc144),
    mirror = r() < 0.5 ? -1 : 1;
  const spacing = () => 36 + 2 * Math.floor(4 * r());
  const centers = (offset: number, vertical = false) => {
    const p = new Map([[0, 0]]);
    for (const sign of [-1, 1]) {
      for (let i = 1; i <= 5; i++) {
        const mask = 1 << (i - 1);
        const ramp = vertical && sign < 0 && (pick & mask) !== 0;
        const gap = spacing() + (ramp ? 12 : 0);
        p.set(sign * i, p.get(sign * (i - 1))! + sign * gap);
      }
    }
    // Keep the central aisle at positive zero when mirroring. A descent projected
    // onto the aisle must have the same coordinates as its room and route cache.
    return (at: number) => (at === 0 ? 0 : p.get(at)! * offset);
  };
  const east = centers(mirror),
    south = centers(1, true);
  const levels = strata(seed, site, top, south, pick);
  const rooms = cells.map(({ at: [u, v], role, stationName }, id): Room => {
    const big = ['arrival', 'relay', 'roll', 'box'].includes(role);
    const span = () => (big ? 28 : 20 + 2 * Math.floor(r() * 6));
    const room: Room = {
      x: east(u),
      z: south(v),
      id,
      role,
      name: stationName ?? names[role][seed % 3]!,
      w: span(),
      d: span(),
      h: big ? 13 : 8 + Math.floor(r() * 5),
      opens: [],
      cover: [],
    };
    // A sorting line gets a broad work face. A utility duct stays narrow with an unbroken
    // central lane. Never move the working stations or the six-metre openings.
    if (!big && !stationName && role === 'gallery') {
      room.w = levels.variant === 1 ? 20 : 32;
      room.d = levels.variant === 1 ? 32 : 20;
      room.h = site === 'cave' ? 15 : 9;
    } else if (role === 'pump' || role === 'turbine') {
      room.h = 14 + levels.variant;
    }
    furnish(room, site, random(seed ^ Math.imul(72871, id + 3)), seed);
    return room;
  });
  for (const room of rooms) {
    const same = rooms.filter((other) => other.role === room.role && !cells[other.id]!.stationName);
    if (cells[room.id]!.stationName) continue;
    if (same.length > 1) room.name += ' ' + String.fromCharCode(65 + same.indexOf(room));
  }
  for (const [one, two] of joins) {
    const a = rooms[cells.indexOf(one)]!,
      b = rooms[cells.indexOf(two)]!;
    const alongX = a.z === b.z;
    a.opens.push(alongX ? (b.x > a.x ? 'E' : 'W') : b.z > a.z ? 'S' : 'N');
    b.opens.push(alongX ? (b.x > a.x ? 'W' : 'E') : b.z > a.z ? 'N' : 'S');
  }
  installCrossing(seed, rooms, cells, joins);
  refit(seed, rooms, cells);
  dryDock(seed, rooms);
  greatHall(seed, contract, rooms, cells);
  const cut = serviceCut(seed, rooms, cells, joins);
  const halls: Hall[] = [],
    doors: Door[] = [];
  for (const join of joins) {
    const [one, two, gate] = join;
    const a = rooms[cells.indexOf(one)]!,
      b = rooms[cells.indexOf(two)]!;
    const alongX = a.z === b.z,
      dx = Math.sign(b.x - a.x),
      dz = Math.sign(b.z - a.z);
    const x0 = a.x + (dx * a.w) / 2,
      x1 = b.x - (dx * b.w) / 2,
      z0 = a.z + (dz * a.d) / 2,
      z1 = b.z - (dz * b.d) / 2;
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2;
    halls.push({
      a: a.id,
      b: b.id,
      x,
      z,
      w: alongX ? Math.abs(x1 - x0) : opening,
      d: alongX ? opening : Math.abs(z1 - z0),
      h: gateHeight,
      alongX,
      ...(join === cut ? { service: true } : {}),
    });
    if (gate) doors.push({ x, z, acrossX: !alongX, kind: gate });
  }
  const point = (role: Role) => {
    const { x, z } = rooms.find((o) => o.role === role)!;
    return { x, z };
  };
  const exit = point('arrival'),
    box = point('box');
  const loot = random(seed ^ 0xa8af),
    pool = shuffled(
      rooms.filter((o) => o.role !== 'arrival' && o.role !== 'box'),
      loot,
    );
  const places = [...pool, ...pool].map(({ x, z }, i) => ({ x: x + (i < pool.length ? 5 : -5), z }));
  const finds: Find[] = [];
  // Reserve one of the existing alloy piles. The total payout and shard rolls stay unchanged.
  const service = pool.find((o) => o.name === workplaces[site]);
  if (service) places.unshift(...places.splice(pool.indexOf(service), 1));
  const onlyWay = pool.find((o) => o.opens.length === 1);
  if (onlyWay) {
    const place = places.findIndex((p) => p.x === onlyWay.x + 5 && p.z === onlyWay.z);
    places.unshift(...places.splice(place, 1));
  }
  for (const kind of ['alloy', 'shards'] as const)
    for (let i = 0; i < findsAt(level)[kind]; i++) finds.push({ ...places.shift()!, kind, count: pile[kind] });
  finds.push({ kind: 'weapon', count: pile.weapon, x: box.x + 4, z: box.z });
  const plan: ExpeditionPlan = {
    ...levels,
    province,
    at,
    seed,
    site,
    level,
    rooms,
    halls,
    doors: ['relay', 'roll', 'release'].map((k) => doors.find((d) => d.kind === k)!),
    landing: { x: 0, z: 4 },
    exit,
    relay: point('relay'),
    roll: point('roll'),
    box,
    release: point('release'),
    finds,
  };
  expose(plan);
  return plan;
}

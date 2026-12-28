// A deployment's visual history. The rules still own every pose, floor, crater and hit. Store measured metres,
// not input or elapsed frames. Walking a road can displace old footsteps but never the site of a fight.
import type { MissionState } from '../../rules/mission.ts';
import type { Crater } from '../../rules/ordnance.ts';
import type { G, Usage } from '../render/g.ts';
import { cutsInto, sameCut } from '../scene/fragments.ts';
import { PressedCover } from './pressedCover.ts';
import type { Region } from './regions.ts';
import { axle, growth, track, traceArt, type Axle, type Remnant, type Trace } from './traceArt.ts';
import { RoadSkin } from './traceRoad.ts';

export type TraceFeed = Partial<Pick<MissionState, 'ride' | 'vehicles' | 'dead' | 'marks'>> & {
  p?: Pick<MissionState['p'], 'x' | 'z' | 'yaw' | 'motion'>;
  driving?: boolean;
};
type Source = number | string;
type Path = {
  x: number;
  z: number;
  yaw: number;
  at: number;
  side: number;
  carry: number;
  rear?: Axle;
  reverse?: boolean;
};
type Cell = {
  x: number;
  z: number;
  slot: string;
  stamps: Trace[];
  revision: number;
  life: number;
};
type View = (x: number, z: number, r: number, y: number, h: number) => Usage | undefined;
const span = 16;
let sequence = 0;
const traffic = { cells: 80, stamps: 72 };
const battle = { cells: 48, stamps: 16 };
const cut = { cells: 32, stamps: 12 };

export class SurfaceTraces {
  readonly cover = new PressedCover();
  readonly roads = new RoadSkin();
  readonly session = ++sequence;
  blood = true;
  private readonly region: Region;
  private readonly grade: (x: number, z: number) => number;
  private readonly walkers = new Map<Source, Path>();
  private readonly drivers = new Map<Source, Path>();
  private readonly wrecks = new Map<number, number>();
  private readonly paths = new Map<number, Cell>();
  private readonly scars = new Map<number, Cell>();
  private readonly pits = new Map<number, Cell>();
  private readonly stores = [this.paths, this.scars, this.pits];
  private dug: readonly Crater[] = [];
  private wet: MissionState['marks'] = [];
  private now = -Infinity;

  constructor(region: Region, grade: (x: number, z: number) => number) {
    this.region = region;
    this.grade = grade;
  }
  reset() {
    for (const store of this.stores) store.clear();
    this.walkers.clear();
    this.drivers.clear();
    this.wrecks.clear();
    this.cover.reset();
    this.dug = [];
    this.wet = [];
    this.now = -Infinity;
  }
  /** Takes back what fell from broken parts, and leaves every track, stain and wreck. */
  clear() {
    this.lift(this.scars, (m) => m.of === 'part');
  }
  floor = (x: number, z: number, ceiling = Infinity) => this.roads.height(x, z, this.grade(x, z), ceiling);

  private press({ kind, x, z, yaw, radius }: Trace, add: boolean) {
    if (kind === 'blood' || this.region.roadDistance?.(x, z) < 5) return;
    if (kind === 'tyres') {
      for (const d of [-track, track])
        this.cover.press(x + d * Math.cos(yaw), z + d * Math.sin(yaw), radius + 0.18, false, add);
    } else this.cover.press(x, z, kind === 'boots' ? 0.51 : radius, kind === 'scorch', add);
  }

  private keep(m: Trace, store = this.scars) {
    const i = Math.floor(m.x / span),
      j = Math.floor(m.z / span),
      id = i + j * 65536;
    const walk = store === this.paths;
    const limit = walk ? traffic : store === this.scars ? battle : cut;
    let cell = store.get(id);
    if (cell) store.delete(id);
    else {
      let slot = (walk ? 'tracks/' : store === this.scars ? 'scars/' : 'cuts/') + store.size;
      if (store.size === limit.cells) {
        const [key, old] = store.entries().next().value!;
        store.delete(key);
        for (const item of old.stamps) this.press(item, false);
        slot = old.slot;
      }
      cell = { x: (i + 0.5) * span, z: (j + 0.5) * span, slot, stamps: [], revision: 0, life: 0 };
    }
    store.set(id, cell);
    const stamps = cell.stamps;
    if (stamps.length === limit.stamps) {
      // Fresh impacts under a broken wall can replace loose material, but leave its roots in place.
      const old =
        store === this.scars
          ? Math.max(
              0,
              stamps.findIndex((item) => item.kind !== 'lattice'),
            )
          : 0;
      this.press(stamps.splice(old, 1)[0]!, false);
    }
    stamps.push(m);
    this.press(m, true);
    cell.revision = ++sequence;
  }

  private lift(store: Map<number, Cell>, gone: (m: Trace) => boolean) {
    for (const cell of store.values()) {
      const left = cell.stamps.filter((m) => !gone(m));
      if (left.length === cell.stamps.length) continue;
      for (const m of cell.stamps) if (gone(m)) this.press(m, false);
      cell.stamps = left;
      cell.revision = ++sequence;
    }
  }

  mark(kind: Remnant, x: number, z: number, radius: number, at: number, seed: number, part = false) {
    if (radius <= 0) return;
    const m: Trace = { kind, x, z, radius: Math.min(4, radius), yaw: seed * 2.4, side: 1, at, ceiling: Infinity };
    this.keep(part ? { ...m, of: 'part' } : m);
  }

  /** A correction replaces the cuts, including deepened craters and the full lengths of beam furrows. The squares of
   *  every other crater stay as they were made. */
  excavate(cuts: readonly Crater[], at: number) {
    const gone = this.dug.filter((old) => !cuts.some((c) => sameCut(c, old))),
      fresh = cuts.filter((c) => !this.dug.some((old) => sameCut(c, old)));
    this.dug = cuts;
    if (gone.length) this.lift(this.pits, ({ of }) => !!of && of !== 'part' && gone.some((c) => sameCut(c, of)));
    for (const of of fresh) {
      const { x, z, radius, tx = x, tz = z } = of;
      const r = Math.min(4, radius * 1.27);
      const n = Math.min(32, Math.ceil(Math.hypot(tx - x, tz - z) / Math.max(0.5, r)));
      for (let i = 0; i <= n; i++) {
        const f = n ? i / n : 0;
        this.keep(
          {
            x: x + f * (tx - x),
            z: z + f * (tz - z),
            kind: 'scorch',
            radius: r,
            at,
            yaw: x + i,
            side: 1,
            ceiling: Infinity,
            of,
          },
          this.pits,
        );
      }
    }
    const under = ({ x, z }: Trace) => fresh.some((c) => cutsInto(c, x, z, x, z));
    if (fresh.length) for (const store of [this.paths, this.scars]) this.lift(store, under);
  }

  boot(id: Source, x: number, z: number, yaw: number, t: number, ceiling = Infinity) {
    this.sample(this.walkers, id, x, z, yaw, t, ceiling);
  }
  tyres(id: Source, x: number, z: number, yaw: number, t: number, ceiling = Infinity, reverse = false) {
    const last = this.drivers.get(id);
    if (last && last.reverse !== reverse) this.drivers.delete(id);
    const behind = reverse ? -axle : axle;
    this.sample(this.drivers, id, x - behind * Math.sin(yaw), z + behind * Math.cos(yaw), yaw, t, ceiling);
    this.drivers.get(id)!.reverse = reverse;
  }
  private sample(
    sources: Map<Source, Path>,
    id: Source,
    x: number,
    z: number,
    yaw: number,
    t: number,
    ceiling: number,
  ) {
    const p = sources.get(id),
      wheels = sources === this.drivers;
    const dx = p ? x - p.x : 0,
      dz = p ? z - p.z : 0;
    const length = Math.hypot(dx, dz);
    if (!p || t < p.at || t - p.at > 1 || length > (wheels ? 6 : 2.3)) {
      if (!p && sources.size === 32) sources.delete(sources.keys().next().value!);
      sources.set(id, { x, z, yaw, at: t, side: 1, carry: 0 });
      return;
    }
    p.at = t;
    if (wheels && !p.rear) p.rear = { x: p.x, z: p.z, c: Math.cos(p.yaw), s: Math.sin(p.yaw) };
    if (length < 0.0001) return;
    const step = wheels ? 0.82 : 0.61;
    const count = Math.floor((length + p.carry + 1e-8) / step);
    for (let i = 1; i <= count; i++) {
      const fraction = (i * step - p.carry) / length;
      const dxYaw = yaw - p.yaw;
      const direction = p.yaw + fraction * Math.atan2(Math.sin(dxYaw), Math.cos(dxYaw));
      const c = Math.cos(direction),
        s = Math.sin(direction);
      const u = p.x + dx * fraction,
        v = p.z + dz * fraction;
      const m: Trace = {
        kind: wheels ? 'tyres' : 'boots',
        x: u + c * p.side * 0.115,
        z: v + s * p.side * 0.115,
        yaw: direction + p.side * 0.075,
        radius: step / 2,
        at: t,
        side: p.side,
        ceiling,
      };
      if (wheels) {
        const old = p.rear ?? { x: p.x, z: p.z, c: Math.cos(p.yaw), s: Math.sin(p.yaw) };
        p.rear = { x: u, z: v, c, s };
        m.from = old;
        m.to = p.rear;
        m.x = (old.x + u) / 2;
        m.z = (old.z + v) / 2;
        m.yaw = direction;
      }
      if (this.floor(m.x, m.z, ceiling) > 0.02) this.keep(m, this.paths);
      p.side = -p.side;
    }
    p.carry = Math.max(0, p.carry + length - count * step);
    p.x = x;
    p.z = z;
    p.yaw = yaw;
  }

  follow({ p, driving, ride, dead, vehicles, marks }: TraceFeed, time: number) {
    if (time < this.now) {
      this.walkers.clear();
      this.drivers.clear();
      this.wet = [];
    }
    this.now = time;
    const feet = p?.motion?.height;
    if (
      p &&
      !driving &&
      !ride &&
      !dead &&
      (!p.motion || p.motion.kind === 'ground') &&
      (feet === undefined || feet <= this.floor(p.x, p.z) + 0.45)
    )
      this.boot(0, p.x, p.z, p.yaw, time, feet === undefined ? Infinity : feet + 1);
    else this.walkers.delete(0);

    for (const car of vehicles ?? []) {
      const { id, x, z, yaw, roam, wrecked } = car;
      if (wrecked !== null && this.wrecks.get(id) !== wrecked) {
        if (this.wrecks.size === 64) this.wrecks.delete(this.wrecks.keys().next().value!);
        this.wrecks.set(id, wrecked);
        this.mark('scorch', x, z, 3.6, wrecked, id);
        this.mark('rubble', x, z, 3.2, wrecked, id);
      }
      if (car.frame !== 'panther' || wrecked !== null || (roam && (!roam.contact || roam.tipped || roam.tumbles)))
        this.drivers.delete(id);
      else this.tyres(id, x, z, yaw, time, car.y + 1.25, car.speed < 0);
    }

    // The transient mark and body art own wet blood and fresh impacts. Archive dry residue only after a mark
    // rolls out of the run, and only on open ground. Never copy an upper-storey pool through a floor.
    if (marks) {
      if (this.wet.length && (this.wet[0]?.born !== marks[0]?.born || this.wet.length > marks.length)) {
        const active = new Set(marks.map((m) => m.seed));
        for (const m of this.wet) {
          if (m.level > 0 || active.has(m.seed) || time - m.born < 0.45) continue;
          const kind = m.type === 'fracture' ? 'rubble' : m.type === 'scorch' ? 'scorch' : 'blood';
          this.mark(kind, m.x, m.z, m.radius, m.born, m.seed);
        }
      }
      this.wet = marks;
    }
  }

  stats() {
    const count = { cells: 0, boots: 0, tyres: 0, blood: 0, scorch: 0, rubble: 0, lattice: 0, oldest: Infinity };
    for (const store of this.stores)
      for (const cell of store.values()) {
        count.cells++;
        for (const m of cell.stamps) {
          count[m.kind]++;
          count.oldest = Math.min(count.oldest, m.at);
        }
      }
    return { ...count, oldest: isFinite(count.oldest) ? count.oldest : null };
  }

  draw(g: G, time: number, visible: View) {
    for (const store of this.stores) {
      const trail = store === this.paths;
      const reach = (trail ? 44 : 86) * (g.cam.visualTier === 0 ? 0.65 : 1);
      for (const cell of store.values()) {
        if (!cell.stamps.length || (cell.x - g.cam.x) ** 2 + (cell.z - g.cam.z) ** 2 > reach * reach) continue;
        const h = this.floor(cell.x, cell.z);
        const usage = visible(cell.x, cell.z, 16, h, 24);
        if (!usage || usage === 'light') continue;
        if (store === this.scars) {
          let life = 0;
          for (const m of cell.stamps) if (m.kind === 'lattice') life += growth(m.at, time);
          if (life !== cell.life) {
            cell.life = life;
            cell.revision = ++sequence;
          }
        }
        g.cache(
          'ops-' + cell.slot,
          () => {
            for (const m of cell.stamps) {
              if (!this.blood && m.kind === 'blood') continue;
              traceArt(g, m, this.region.province.climate, this.floor, time);
            }
          },
          String(cell.revision) + (this.blood ? '' : '/clean'),
          'visible',
        );
      }
    }
  }
}

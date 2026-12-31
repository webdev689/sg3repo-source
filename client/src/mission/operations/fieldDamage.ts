// The region supplies positions, the rules own contacts, support collapse and cuts. Order changes keep the same
// area's damage.
import type { Opening } from '../../rules/operation.ts';
import { drawBreach, supports, tornSection } from '../fracture.ts';
import { basis, zoom } from '../render/geometry.ts';
import type { FieldG, G, Camera, Point, Colour, Usage } from '../render/g.ts';
import { cutBounds, cutsInto, depthOf, sameCut } from '../scene/fragments.ts';
import type { Reach } from './runoff.ts';
import type { Crater } from '../../rules/ordnance.ts';
import { drawEquipment, equipRows, type Loose } from './fieldFixtures.ts';
import { drawCoverPanel, drawImpact, type ImpactArt } from './impactArt.ts';
import { standsAt, type InteriorPart, type Stage } from './breakable.ts';
import type { Built } from './cityParts.ts';
import type { XZ } from './land.ts';
import { strewn } from './outcrops.ts';
import { fieldParts } from './fieldParts.ts';
import { gapTo, type Region } from './regions.ts';
import { Ruts } from '../ordnance/ruts.ts';
import { Marks, surfaceBrush } from '../ordnance/marks.ts';
import { Brush } from '../ordnance/kit.ts';
import { SurfaceTraces, type TraceFeed } from './surfaceTraces.ts';
export { barricade, fieldParts } from './fieldParts.ts';

type Geometry = { id: string; x: number; y: number; z: number; w: number; h: number; d: number; yaw: number };
export type FieldPart = Geometry &
  InteriorPart & {
    kind: 'rail' | 'shell' | 'bay' | 'piece' | 'deck';
    paint: Colour;
    built?: Built;
    hoist?: true;
    glass?: true;
    loose?: Loose;
    mount?: string;
    overhead?: true;
  };
type Changed = { id: number; hp: number; scar: number; dx: number; dz: number; at: number; opening?: Opening };
export type Cut = Crater;
type Dug = { key: string; cuts: Cut[]; wet?: string };
export type Snapshot = {
  contact?: { id: number; x: number; y: number; z: number };
  parts: readonly Changed[];
  buildings?: readonly { id: number; stage: Stage; at: number; dx: number; dz: number }[];
  craters: readonly Cut[];
};
/** How far down a building is, how far it was before, when it came down and the way it was pushed. */
export type Down = Readonly<{ stage: Stage; was: Stage; at: number; dx: number; dz: number }>;
type Door = {
  memory: WebAssembly.Memory;
  field_clear(): void;
  field_part(...args: number[]): number;
  field_blocked(...args: number[]): number;
  field_contact?(...args: number[]): number;
  field_fire(...args: number[]): number;
  field_state(): bigint;
  release(at: number, length: number): void;
};
export type Strike = 'shot' | 'blast' | 'ram';
/** The numbers the rules know each kind of solid by. */
export const solidKind = { shell: 0, bay: 1, rail: 2, piece: 3, deck: 8 } as const;
/** Shared with Land::read. The survey keeps even destructible flights standing. */
export function partCode(part: FieldPart, survey = false) {
  if (part.hoist && !survey) return 9;
  if (part.stair) return (part.kind === 'piece' && !survey ? 6 : 4) + Number(part.stair < 0);
  return part.overhead ? 10 : solidKind[part.built && survey ? 'shell' : part.kind];
}
/** Whether a solid is there before anything has broken: a ruin is not. */
export const standsWhole = ({ built }: FieldPart) => !built || standsAt(built.stages, 0);

/** Invert the actual camera projection, including phone and ultrawide framing. */
export function fieldRay(camera: Camera, width: number, height: number, u = 0.5, v = 0.5): Point {
  const { F, R, U, scale } = basis(camera);
  const k = (scale * zoom(width, height)[1] * height) / 2;
  const vec = F.map((f, i) => f + (R[i]! * (u - 0.5) * width + U[i]! * (0.5 - v) * height) / k);
  const n = Math.hypot(...vec);
  return [vec[0]! / n, vec[1]! / n, vec[2]! / n];
}

/** Whether a blast digs a crater at a point: open soil, clear of roads, sites and whatever is built. */
export function digs(op: Region, x: number, z: number, height = op.height(x, z)) {
  const b = op.shelter;
  if (b && Math.abs(x - b.x) <= 16 && Math.abs(z - b.z - 6) <= 26) return false;
  if (Math.max(Math.abs(x), Math.abs(z)) > op.radius - 4 || height < 0.65 || op.roadDistance(x, z) < 10) return false;
  // Most are far off to one side, which costs less to see than how far.
  const by = (s: XZ, far: number) => Math.abs(s.x - x) < far && Math.abs(s.z - z) < far;
  if (op.sites.some((s) => by(s, 37) && Math.hypot(s.x - x, s.z - z) < 37)) return false;
  if (op.landmarks.some((s) => (s.city ? gapTo(s, x, z) < 1 : by(s, s.radius + 3) && gapTo(s, x, z) < 3))) return false;
  return !op.outskirts.some((s) => by(s, s.radius + 3) && gapTo(s, x, z) < 3);
}

/** The seconds after which nothing of what broke still moves, and how far from it, in metres, any of it may lie. */
const SETTLED = 6,
  STREWN = 30;
/** A crater told apart from any other, and from itself once it is deeper. */
/** How far from its water's course a stream asks how high the ground is, metres: its bank and its splash fan. */
export const BANK = 12;
type Section = Pick<Reach, 'x' | 'z' | 'x1' | 'z1'>;
const cutKey = ({ x, z, radius, depth, tx, tz, lip }: Cut) => [x, z, radius, depth, tx, tz, lip].join();

/** What `parts` of a region and its soil have lost, as it is drawn. The rules own what breaks: `take` hears it. */
export class FieldWear {
  readonly traces: SurfaceTraces;
  readonly parts: readonly FieldPart[];
  private readonly breached = new Map<number, Opening>();
  private current?: readonly FieldPart[];
  /** Keep authored ids unchanged. Reindex the camera and mark bins only when a wall actually changes. */
  get solids(): readonly FieldPart[] {
    if (!this.breached.size) return this.parts;
    if (this.current) return this.current;
    const solids = this.parts.slice();
    for (const [id, hole] of this.breached) {
      const part = this.parts[id]!;
      supports(part, hole).forEach((p, i) =>
        solids.push({
          ...p,
          kind: 'shell',
          paint: part.paint,
          id: 'cut/' + id + '/' + hole.seed + '/' + i,
          building: part.building ?? part.id,
        }),
      );
    }
    return (this.current = solids);
  }
  readonly region: Region;
  protected readonly changed = new Map<string, Changed>();
  /** The buildings that are not whole, by the name their pieces share. */
  readonly down = new Map<string, Down>();
  /** What was hit, with the craters that what fell from it may lie in. */
  protected readonly effects = new Map<number, { e: ImpactArt; at: number; pits: string }>();
  private readonly tiles = new Map<number, Dug>();
  private readonly channels = new Map<number, Dug>();
  private readonly cover = new Map<number, Dug>();
  private readonly mounts = new Map<string, FieldPart>();
  private readonly railRows: readonly FieldPart[];
  protected groundEffects: { e: ImpactArt; at: number }[] = [];
  craters: readonly Cut[] = [];
  /** Goes up with each change the sun's shadows show: a part broken or whole again, a building come down a stage, a
   *  crater. What only scars a part leaves its shadow as it was. */
  version = 0;
  constructor(region: Region, parts: readonly FieldPart[] = equipRows(fieldParts(region))) {
    this.region = region;
    this.parts = parts;
    this.traces = new SurfaceTraces(region, this.grade);
    this.railRows = this.parts.filter((p) => p.kind === 'rail');
    for (const p of parts) if (p.mount) this.mounts.set(p.mount, p);
  }
  reset() {
    this.traces.reset();
    this.mend();
  }
  /** Whole again before a correction is taken. Who walked, drove and bled here stays on the ground. */
  mend() {
    this.traces.clear();
    this.effects.clear();
    this.tiles.clear();
    this.channels.clear();
    this.cover.clear();
    this.changed.clear();
    this.breached.clear();
    delete this.current;
    this.down.clear();
    this.craters = [];
    this.groundEffects.length = 0;
    this.version++;
  }
  hp = (id: string) => this.changed.get(id)?.hp ?? 4;
  stage = (of: string): Stage => this.down.get(of)?.stage ?? 0;
  /** What has come down of all whose names start with `name`, for the key of whatever draws them. */
  marks = (name: string) => {
    let key = '';
    for (const [of, { stage }] of this.down) if (of.startsWith(name)) key += '/' + of.slice(name.length) + ':' + stage;
    return key;
  };
  /** Whether a solid is there now. */
  stands({ id, built }: FieldPart) {
    return built ? standsAt(built.stages, this.stage(built.of)) : this.hp(id) > 0;
  }
  grade = (x: number, z: number) => this.region.height(x, z) - depthOf(this.craters, x, z);
  /** Walkers and shots under a bridge meet the excavated bed. The deck is a separate solid. */
  bed = (x: number, z: number) => this.region.bed(x, z) - depthOf(this.craters, x, z);
  tileKey(id: number) {
    return this.tiles.get(id)?.key ?? '';
  }
  /** What was dug within reach of a tile's stream, whose `sections` those are: a hole further off leaves it be. */
  streamKey(id: number, sections: readonly Section[]) {
    const dug = this.channels.get(id);
    if (!dug) return '';
    const wets = (cut: Cut) =>
      sections.some(({ x, z, x1, z1 }) =>
        cutsInto(cut, Math.min(x, x1) - BANK, Math.min(z, z1) - BANK, Math.max(x, x1) + BANK, Math.max(z, z1) + BANK),
      );
    return (dug.wet ??= dug.cuts.filter(wets).map(cutKey).join('/'));
  }
  tileCuts(id: number) {
    return this.tiles.get(id)?.cuts;
  }
  coverCuts(i: number, j: number) {
    return this.cover.get(i + j * (this.region.radius / 32));
  }
  /** The damage as the rules have it at `time`. */
  take(snap: Snapshot, time: number) {
    const changedSoil =
      snap.craters.length !== this.craters.length || snap.craters.some((c, i) => !sameCut(c, this.craters[i]!));
    let shows = changedSoil;
    if (changedSoil) this.traces.excavate(snap.craters, time);
    for (const hit of snap.parts) {
      const part = this.parts[hit.id]!,
        prev = this.changed.get(part.id);
      if (prev?.hp === hit.hp && prev.opening?.seed === hit.opening?.seed) continue;
      if (hit.opening || prev?.opening) {
        if (hit.opening) this.breached.set(hit.id, hit.opening);
        else this.breached.delete(hit.id);
        delete this.current;
      }
      shows ||= hit.hp === 0 || prev?.hp === 0;
      this.changed.set(part.id, hit);
      const y = part.y - part.h / 2 + hit.scar;
      const source = hit.opening ? tornSection(part, hit.opening) : part;
      const c = snap.contact;
      const pt: Point = c?.id === hit.id ? [c.x, c.y, c.z] : [source.x, Math.min(y, source.y + source.h / 2), source.z];
      if (!hit.hp && !part.glass) this.traces.mark('rubble', pt[0], pt[2], 1.1, time, hit.id, true);
      if (!hit.hp && part.id.startsWith('overrun-')) this.traces.mark('lattice', pt[0], pt[2], 2.7, time, hit.id, true);
      this.effects.set(hit.id, {
        pits: '',
        at: Number.isFinite(hit.at) ? hit.at : time,
        e: {
          ...source,
          paint: part.paint,
          ...(part.loose ? { loose: part.loose } : {}),
          dx: hit.dx,
          dz: hit.dz,
          seed: hit.opening?.seed ?? hit.id + 1,
          broken: hit.hp === 0,
          hit: pt,
          ...(part.glass ? { pane: hit.hp } : {}),
        },
      });
    }
    for (const { id, stage, at, dx, dz } of snap.buildings ?? []) {
      const { of } = this.parts[id]!.built!,
        was = this.stage(of);
      if (stage === was) continue;
      shows = true;
      this.down.set(of, { stage, was, at, dx, dz });
      this.shed(id, was, stage, { at, dx, dz });
    }
    if (changedSoil) this.retile(snap.craters);
    for (const effect of this.effects.values()) {
      const { x, z } = effect.e,
        near = this.craters.filter((cut) => cutsInto(cut, x - STREWN, z - STREWN, x + STREWN, z + STREWN));
      effect.pits = near.map(cutKey).join('/');
    }
    if (shows) this.version++;
  }
  private retile(craters: readonly Cut[]) {
    this.craters = craters;
    this.tiles.clear();
    this.channels.clear();
    this.cover.clear();
    // A bare rubble surface has no province. Only wet outcrops strew seedlings beyond their
    // own tile. All surfaces need one 40 cm step for the last triangle.
    const within = { west: 0, east: 0, across: 0 },
      reach = this.region.province?.climate === 'rain' ? strewn : within;
    for (const cut of this.craters) {
      const [left, top, right, bottom] = cutBounds(cut),
        key = '/' + cutKey(cut);
      const mark = (tiles: Map<number, Dug>, span: number, { west, east, across }: typeof within) => {
        const n = (this.region.radius * 2) / span;
        const tile = (v: number) => Math.max(0, Math.min(n - 1, Math.floor((v + this.region.radius) / span)));
        for (let i = tile(left - 0.4 - east); i <= tile(right + 0.4 + west); i++)
          for (let j = tile(top - 0.4 - across); j <= tile(bottom + 0.4 + across); j++) {
            const id = i + n * j;
            const dug = tiles.get(id);
            if (dug) {
              dug.key += key;
              dug.cuts.push(cut);
            } else tiles.set(id, { key, cuts: [cut] });
          }
      };
      mark(this.tiles, 128, reach);
      // A section belongs to its upstream tile. Its four-metre step, bank and splash
      // fan can sample the grade across either edge or across a corner.
      mark(this.channels, 128, { west: BANK, east: BANK, across: BANK });
      mark(this.cover, 64, within);
    }
  }
  /** Sample the actual lost surfaces from bottom to top. A sill breaks out at the window, then higher
   * plates and a last section of roof follow, without spraying the whole intact building from its centre. */
  private shed(first: number, was: Stage, now: Stage, { at, dx, dz }: Pick<Down, 'at' | 'dx' | 'dz'>) {
    const part = this.parts[first]!,
      { of, make } = part.built!;
    if (make.metal) {
      this.effects.set(first, { pits: '', at, e: { ...part, dx, dz, seed: first + 1, broken: false } });
      return;
    }
    const lost: number[] = [];
    for (let i = first; this.parts[i]?.built?.of === of; i++) {
      const p = this.parts[i]!,
        mask = p.built!.stages;
      if (standsAt(mask, was) && !standsAt(mask, now) && (p.h > 0.3 || p.ceiling)) lost.push(i);
    }
    lost.sort((a, b) => this.parts[a]!.y - this.parts[b]!.y);
    const count = Math.min(3, lost.length);
    for (let i = 0; i < count; i++) {
      const index = lost[Math.round((i * (lost.length - 1)) / Math.max(1, count - 1))]!;
      const piece = this.parts[index]!;
      if (!i) {
        this.traces.mark('rubble', piece.x, piece.z, 1.8, at, index, true);
        if (of.startsWith('overrun-')) this.traces.mark('lattice', piece.x, piece.z, 2 + now * 0.6, at, index, true);
      }
      this.effects.set(index, {
        pits: '',
        at: at + i * 0.085,
        e: {
          ...piece,
          w: Math.min(7, piece.w),
          d: Math.min(7, piece.d),
          dx,
          dz,
          seed: index + 1,
          broken: true,
          quiet: true,
        },
      });
    }
  }
  draw(
    g: G,
    revision: string,
    time: number,
    steady: boolean,
    visible: (x: number, z: number, r: number, y: number, h: number) => Usage | undefined,
  ) {
    this.traces.draw(g, time, visible);
    for (const [id, hole] of this.breached) {
      const part = this.parts[id]!;
      const usage = visible(part.x, part.z, Math.hypot(part.w, part.d) / 2, part.y, part.h / 2 + 0.5);
      if (!usage) continue;
      const far = Math.hypot(part.x - g.cam.x, part.z - g.cam.z) > 82;
      const key = [revision, hole.seed, part.x, part.y, part.z, part.yaw, far].join('/');
      g.cache('ops-opening/' + id, () => drawBreach(g, part, hole, part.paint, far), key, usage);
    }
    // One static buffer per row. Losing a bearing must not rebuild the
    // intact barricades in other yards or draw distant rows behind the eye.
    for (let i = 0; i < this.railRows.length; i += 4) {
      const first = this.railRows[i]!;
      const usage = visible(first.x, first.z, 4, first.y, 1.5);
      if (!usage) continue;
      const kit = this.mounts.get(this.railRows[i + 1]!.id);
      let key = kit ? revision + '/kit/' + this.hp(kit.id) : revision;
      for (let j = i; j < i + 4; j++) {
        const item = this.changed.get(this.railRows[j]!.id);
        if (item) key += '/' + j + ':' + item.hp + ':' + item.scar;
      }
      g.cache(
        'ops-cover' + i,
        () => {
          for (let j = i; j < i + 4; j++) {
            const part = this.railRows[j]!,
              hit = this.changed.get(part.id);
            drawCoverPanel(
              g,
              part.x,
              part.y - part.h / 2,
              part.z,
              part.yaw,
              part.h,
              hit?.hp ?? 4,
              hit?.scar ?? 0,
              j,
              part.paint,
            );
          }
          if (kit) drawEquipment(g, kit, this.hp(kit.id));
        },
        key,
        usage,
      );
    }
    for (const [i, { e, at, pits }] of this.effects) {
      const age = time - at;
      if (!e.broken && e.pane === undefined && age > 2.4) {
        this.effects.delete(i);
        continue;
      }
      if (Math.hypot(e.x - g.cam.x, e.z - g.cam.z) > 390) continue;
      if (age > SETTLED) {
        // Rubble at rest stays for the whole mission, so it is built once, and only what is in view is drawn.
        const usage = visible(e.x, e.z, STREWN, e.y, STREWN);
        if (!usage || usage === 'light') continue;
        const revision = [pits, e.dx, e.dz, e.hit, e.seed, e.y, e.h, e.pane].join();
        g.cache('ops-rubble' + i, () => drawImpact(g, e, age, this.grade, true), revision, 'visible');
      } else drawImpact(g, e, age, this.grade, steady);
    }
    for (const { e, at } of this.groundEffects) {
      if (Math.hypot(e.x - g.cam.x, e.z - g.cam.z) < 390) drawImpact(g, e, time - at, this.grade, steady);
    }
  }
}

/** The survey page's own damage: contacts, support collapse and cuts by a mission WebAssembly instance of its own. Its
 *  buildings stand whole and never come down. */
export class FieldDamage extends FieldWear {
  private readonly door: Door;
  private readonly holes = new Marks();
  private get supports() {
    return { solids: this.solids, stands: (i: number) => this.stands(this.solids[i]!) };
  }

  override draw(...args: Parameters<FieldWear['draw']>) {
    super.draw(...args);
    if (!this.holes.count) return;
    const [g, , time, steady] = args;
    const brush = surfaceBrush(g);
    if (brush) this.holes.draw(brush, this.supports, time, steady);
  }
  private ruts?: Ruts;
  private brush?: Brush;
  private driven = -Infinity;

  /** The survey has a real driven Panther but no mission strike queue. Reuse its wheel spray and thrown gravel. */
  drive(g: FieldG, { vehicles, t }: Pick<TraceFeed, 'vehicles'> & { t: number }, steady: boolean) {
    if (!g.strikes || !vehicles?.length || steady) return;
    if (!this.brush || this.brush.layer !== g.strikes) {
      this.brush = new Brush(g.strikes);
      this.ruts = new Ruts(this.brush, this.grade);
    }
    this.brush.wind = g.cam.atmosphere?.weather?.wave;
    const dt = t - this.driven;
    if (dt < 0 || dt > 1) this.ruts!.reset();
    this.driven = t;
    this.ruts!.drive(vehicles, t, Math.min(0.1, dt));
    this.ruts!.draw(t);
  }
  constructor(region: Region, engine: WebAssembly.Instance) {
    super(region, equipRows(fieldParts(region).filter(standsWhole)));
    this.door = engine.exports as unknown as Door;
    this.reset();
  }
  override reset() {
    this.ruts?.reset();
    this.driven = -Infinity;
    this.holes.reset();
    this.door.field_clear();
    for (const p of this.parts)
      if (!this.door.field_part(p.x, p.y, p.z, p.w, p.h, p.d, p.yaw, partCode(p, true)))
        throw new Error('Unsupported operation geometry ' + p.id);
    super.reset();
  }
  get broken() {
    return [...this.changed.values()].filter((h) => h.hp === 0).length;
  }
  getScars() {
    return [...this.changed.values()];
  }
  get state() {
    return {
      broken: this.broken,
      cuts: this.craters.length,
      damaged: this.changed.size - this.broken,
      version: this.version,
    };
  }
  blocked(x: number, feet: number, z: number, r = 0.38, h = 1.79) {
    return !!this.door.field_blocked(x, feet, z, r, h);
  }
  private sync(time: number) {
    const answer = this.door.field_state(),
      ptr = Number(answer >> 32n),
      size = Number(answer & 0xffffffffn);
    try {
      const snap = JSON.parse(new TextDecoder().decode(new Uint8Array(this.door.memory.buffer, ptr, size))) as Snapshot;
      this.take(snap, time);
      return snap.contact;
    } finally {
      this.door.release(ptr, size);
    }
  }
  fire(cam: Pick<Camera, 'x' | 'y' | 'z'>, dir: Point, action: Strike, time: number) {
    const origin: Point = [cam.x, cam.y, cam.z];
    const point = (n: number): Point => [cam.x + dir[0] * n, cam.y + dir[1] * n, cam.z + dir[2] * n];
    const clear = (n: number) => {
      const [x, y, z] = point(n);
      return y - Math.max(0, this.bed(x, z));
    };
    const reach = action === 'ram' ? 3.25 : 900;
    let end = reach,
      soil = false;
    for (let t = 0.3; t <= reach; t += 0.45)
      if (clear(t) <= 0) {
        let a = Math.max(0, t - 0.45),
          b = t;
        for (let i = 0; i < 14; i++) {
          const v = (a + b) / 2;
          if (clear(v) > 0) a = v;
          else b = v;
        }
        end = b;
        const [x, , z] = point(b);
        soil = digs(this.region, x, z);
        break;
      }
    const mark = (at: Point, id?: number) => {
      const seed = at[0] * 3.1 + at[1] * 37.3 + at[2] * 9.7;
      this.holes.hit({ at, born: time, size: 0.096, seed }, this.supports, id);
    };
    const prior = this.craters.length;
    if (
      !this.door.field_fire(
        ...origin,
        ...dir,
        end,
        action === 'shot' ? 0 : action === 'blast' ? 1 : 2,
        time,
        Number(soil),
      )
    ) {
      if (action === 'shot') {
        const reach = this.door.field_contact?.(...origin, ...dir, end);
        if (reach !== undefined && reach >= 0) {
          mark(point(reach));
          return 'Hit';
        }
      }
      return 'No damage';
    }
    const last = this.effects.size;
    const met = this.sync(time);
    if (met && action === 'shot') mark([met.x, met.y, met.z], met.id);
    if (this.craters.length > prior) {
      const [x, y, z] = point(end);
      this.groundEffects.push({
        at: time,
        e: {
          x,
          y,
          z,
          h: 0.28,
          w: 1.5,
          d: 0.6,
          yaw: 0,
          seed: prior + 11,
          dx: dir[0],
          dz: dir[2],
          paint: 0x69503e,
          broken: true,
        },
      });
      return 'Ground strike';
    }
    if ([...this.effects.values()].some((v) => v.at === time && v.e.broken)) return 'Breached';
    return this.effects.size !== last || [...this.changed.values()].some((v) => v.at === time) ? 'Hit' : 'No change';
  }
}

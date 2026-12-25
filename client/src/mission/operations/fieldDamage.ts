// The region supplies positions, the rules own contacts, support collapse and cuts. Order changes keep the same
// area's damage.
import { basis, zoom } from '../render/geometry.ts';
import type { G, Camera, Point, Colour } from '../render/g.ts';
import { cutBounds, depthOf } from '../scene/fragments.ts';
import type { Crater } from '../../rules/ordnance.ts';
import { drawCoverPanel, drawImpact, type ImpactArt } from './impactArt.ts';
import { cityParts } from './cityParts.ts';
import { siteFrame } from './siteKit.ts';
import { gapTo, type Landmark, type Region } from './regions.ts';
import { planTown, planYard, size, type Town } from './townPlan.ts';

type Geometry = { id: string; x: number; y: number; z: number; w: number; h: number; d: number; yaw: number };
export type FieldPart = Geometry & { kind: 'rail' | 'shell' | 'bay'; paint: Colour };
type Changed = { id: number; hp: number; scar: number; dx: number; dz: number; at: number };
export type Cut = Crater;
export type Snapshot = {
  contact?: { id: number; x: number; y: number; z: number };
  parts: readonly Changed[];
  craters: Cut[];
};
type Door = {
  memory: WebAssembly.Memory;
  field_clear(): void;
  field_part(...args: number[]): number;
  field_blocked(...args: number[]): number;
  field_fire(...args: number[]): number;
  field_state(): bigint;
  release(at: number, length: number): void;
};
export type Strike = 'shot' | 'blast' | 'ram';
/** The numbers the rules know each kind of solid by. */
export const solidKind = { shell: 0, bay: 1, rail: 2 } as const;

/** A barricade: four panels side by side, on ground that `floor` gives the height of. */
export const barricade = (
  name: string,
  x: number,
  floor: (x: number, z: number) => number,
  z: number,
  angle: number,
): FieldPart[] =>
  [0, 1, 2, 3].map((i) => {
    const k = (i - 1.5) * 0.96,
      h = i === 0 || i === 3 ? 1.8 : 1.2,
      [u, v] = [x + k * Math.cos(angle), z + k * Math.sin(angle)];
    return {
      ...{ id: name + '-' + i, kind: 'rail', x: u, z: v, y: floor(u, v) + h / 2, w: 0.96, h, d: 0.68, yaw: -angle },
      paint: i === 0 || i === 3 ? 0x605549 : 0x4a6160,
    };
  });

export function fieldParts(op: Region): FieldPart[] {
  const pieces: FieldPart[] = [];
  const row = (name: string, x: number, y: number, z: number, angle: number) =>
    void pieces.push(...barricade(name, x, () => y, z, angle));
  const lots = (town: Town, h: Pick<Landmark, 'x' | 'y' | 'z' | 'angle' | 'seed'>, name: string) => {
    const { p, mirror } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
    town.lots.forEach(({ kind, x: u, z: v, spin }, i) => {
      if (kind === 'garden') return;
      const [w, d, tall] = size[kind],
        [x, y, z] = p(u, tall / 2, v);
      const yaw = -h.angle - mirror * spin;
      pieces.push({
        id: `${name}-lot-${i}`,
        kind: 'shell',
        x,
        y,
        z,
        w: w * 0.86,
        d: d * 0.8,
        h: tall,
        yaw,
        paint: 0x858581,
      });
    });
  };
  for (const h of op.landmarks) {
    if (h.city) {
      const { p, mirror, plan } = h.city;
      for (const part of cityParts(plan)) {
        const [x, y, z] = p(part.x, part.y, part.z);
        pieces.push({ ...part, x, y, z, yaw: -h.angle - mirror * part.yaw });
      }
      plan.rails.forEach((r, i) => row('barricade' + i, ...p(r.x, 0, r.z), h.angle + mirror * r.yaw));
    } else if (h.kind !== 'platform') {
      const { p } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
      for (const sign of [-1, 1]) {
        const [x, , z] = p(sign * 6, 0, h.radius + 1.7);
        row(h.kind + sign, x, op.height(x, z) - 0.035, z, h.angle);
      }
      if (h.kind === 'village' || h.kind === 'overrun')
        lots(planTown(h.seed, h.radius, h.kind === 'overrun'), h, h.kind);
    }
  }
  op.outskirts.forEach((h, i) => lots(planYard(h.kind, h.seed, h.radius), h, 'yard' + i));
  for (const site of op.sites) {
    for (const s of [-1, 1]) {
      const x = site.x + Math.cos(site.angle) * s * 7 - Math.sin(site.angle) * 29;
      const z = site.z + Math.sin(site.angle) * s * 7 + Math.cos(site.angle) * 29;
      if (op.roadDistance(x, z) > 5.7 && op.height(x, z) > 1)
        row('yard-' + site.kind + s, x, op.height(x, z) - 0.035, z, site.angle);
    }
  }
  return pieces;
}

/** Invert the actual camera projection, including phone and ultrawide framing. */
export function fieldRay(camera: Camera, width: number, height: number, u = 0.5, v = 0.5): Point {
  const { F, R, U, scale } = basis(camera);
  const k = (scale * zoom(width, height)[1] * height) / 2;
  const vec = F.map((f, i) => f + (R[i]! * (u - 0.5) * width + U[i]! * (0.5 - v) * height) / k);
  const n = Math.hypot(...vec);
  return [vec[0]! / n, vec[1]! / n, vec[2]! / n];
}

/** Whether a blast digs a crater at a point: open soil, clear of roads, sites and whatever is built. */
export function digs(op: Region, x: number, z: number) {
  if (Math.max(Math.abs(x), Math.abs(z)) > op.radius - 4 || op.height(x, z) < 0.65 || op.roadDistance(x, z) < 10)
    return false;
  if (op.sites.some((s) => Math.hypot(s.x - x, s.z - z) < 37)) return false;
  if (op.landmarks.some((s) => gapTo(s, x, z) < (s.city ? 1 : 3))) return false;
  if (op.outskirts.some((s) => gapTo(s, x, z) < 3)) return false;
  return true;
}

/** The seconds after which nothing of what broke still moves, and how far from it, in metres, any of it may lie. */
const SETTLED = 6,
  STREWN = 30;

/** What `parts` of a region and its soil have lost, as it is drawn. The rules own what breaks: `take` hears it. */
export class FieldWear {
  readonly parts: readonly FieldPart[];
  readonly region: Region;
  protected readonly changed = new Map<string, Changed>();
  protected readonly effects = new Map<number, { e: ImpactArt; at: number }>();
  private readonly tiles = new Map<number, string>();
  private readonly railRows: readonly FieldPart[];
  protected groundEffects: { e: ImpactArt; at: number }[] = [];
  craters: Cut[] = [];
  /** The craters told apart from any others, for what lies in them. */
  private dug = '';
  version = 0;
  constructor(region: Region, parts: readonly FieldPart[] = fieldParts(region)) {
    this.region = region;
    this.parts = parts;
    this.railRows = this.parts.filter((p) => p.kind === 'rail');
  }
  reset() {
    this.effects.clear();
    this.tiles.clear();
    this.changed.clear();
    this.craters = [];
    this.dug = '';
    this.groundEffects.length = 0;
    this.version++;
  }
  hp = (id: string) => this.changed.get(id)?.hp ?? 4;
  grade = (x: number, z: number) => this.region.height(x, z) - depthOf(this.craters, x, z);
  tileKey(id: number) {
    return this.tiles.get(id) ?? '';
  }
  /** The damage as the rules have it at `time`. */
  take(snap: Snapshot, time: number) {
    for (const hit of snap.parts) {
      const part = this.parts[hit.id]!,
        prev = this.changed.get(part.id);
      if (prev?.hp === hit.hp) continue;
      this.changed.set(part.id, hit);
      const y = part.y - part.h / 2 + hit.scar;
      const c = snap.contact;
      const pt: Point = c?.id === hit.id ? [c.x, c.y, c.z] : [part.x, y, part.z];
      this.effects.set(hit.id, {
        at: time,
        e: { ...part, dx: hit.dx, dz: hit.dz, seed: hit.id + 1, broken: hit.hp === 0, hit: pt },
      });
    }
    this.craters = snap.craters;
    this.dug = this.craters.map(({ x, z, radius, depth, tx, tz }) => [x, z, radius, depth, tx, tz].join()).join('/');
    this.tiles.clear();
    const n = this.region.radius / 64;
    for (const cut of this.craters) {
      const tile = (v: number) => Math.floor((v + this.region.radius) / 128);
      const [left, top, right, bottom] = cutBounds(cut);
      for (let i = tile(left); i <= tile(right); i++)
        for (let j = tile(top); j <= tile(bottom); j++) {
          const id = i + n * j;
          const furrow = cut.tx === undefined ? '' : ',' + cut.tx + ',' + cut.tz;
          this.tiles.set(
            id,
            this.tileKey(id) + '/' + cut.x + ',' + cut.z + ',' + cut.radius + ',' + cut.depth + furrow,
          );
        }
    }
    this.version++;
  }
  draw(
    g: G,
    revision: string,
    time: number,
    steady: boolean,
    visible: (x: number, z: number, r: number, y: number, h: number) => 'both' | 'light' | 'visible' | undefined,
  ) {
    // One static buffer per row. Losing a bearing must not rebuild the
    // intact barricades in other yards or draw distant rows behind the eye.
    for (let i = 0; i < this.railRows.length; i += 4) {
      const first = this.railRows[i]!;
      const usage = visible(first.x, first.z, 4, first.y, 1.5);
      if (!usage) continue;
      let key = revision;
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
        },
        key,
        usage,
      );
    }
    for (const [i, { e, at }] of this.effects) {
      const age = time - at;
      if (!e.broken && age > 2.4) {
        this.effects.delete(i);
        continue;
      }
      if (Math.hypot(e.x - g.cam.x, e.z - g.cam.z) > 390) continue;
      if (age > SETTLED) {
        // Rubble at rest stays for the whole mission, so it is built once, and only what is in view is drawn.
        const usage = visible(e.x, e.z, STREWN, e.y, STREWN);
        if (!usage || usage === 'light') continue;
        const revision = [this.dug, e.dx, e.dz, e.hit].join();
        g.cache('ops-rubble' + i, () => drawImpact(g, e, age, this.grade, true), revision, 'visible');
      } else drawImpact(g, e, age, this.grade, steady);
    }
    for (const { e, at } of this.groundEffects) {
      if (Math.hypot(e.x - g.cam.x, e.z - g.cam.z) < 390) drawImpact(g, e, time - at, this.grade, steady);
    }
  }
}

/** The survey page's own damage: contacts, support collapse and cuts by a mission WebAssembly instance of its own. */
export class FieldDamage extends FieldWear {
  private readonly door: Door;
  constructor(region: Region, engine: WebAssembly.Instance) {
    super(region);
    this.door = engine.exports as unknown as Door;
    this.reset();
  }
  override reset() {
    this.door.field_clear();
    for (const p of this.parts)
      if (!this.door.field_part(p.x, p.y, p.z, p.w, p.h, p.d, p.yaw, solidKind[p.kind]))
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
      this.take(
        JSON.parse(new TextDecoder().decode(new Uint8Array(this.door.memory.buffer, ptr, size))) as Snapshot,
        time,
      );
    } finally {
      this.door.release(ptr, size);
    }
  }
  fire(cam: Pick<Camera, 'x' | 'y' | 'z'>, dir: Point, action: Strike, time: number) {
    const origin: Point = [cam.x, cam.y, cam.z];
    const point = (n: number): Point => [cam.x + dir[0] * n, cam.y + dir[1] * n, cam.z + dir[2] * n];
    const clear = (n: number) => {
      const [x, y, z] = point(n);
      return y - Math.max(0, this.grade(x, z));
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
    )
      return 'No damage';
    const last = this.effects.size;
    this.sync(time);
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

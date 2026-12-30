// Draws a city in batches a street or a block at a time. Each batch holds one of three levels of detail, chosen by how
// near the eye is, so the whole skyline stands at any distance and only the streets round the eye carry their fittings.
import { withFieldSeed } from '../field/kit.ts';
import type { Camera, G, Usage } from '../render/g.ts';
import type { CityPlace } from './cityPlace.ts';
import { reaches } from './breakable.ts';
import { inside, spanX, storey, type Block, type Building, type Rect } from './cityPlan.ts';
import { cityStock } from './cityCover.ts';
import { drawLot, drawRooms } from './cityLandmarks.ts';
import { drawPosts, fringe } from './cityFringe.ts';
import { cutting, viaduct } from './cityRails.ts';
import { carriage, gateway, pavement, vehicle } from './cityStreets.ts';
import { colony } from './colony.ts';
import { sinking, sunk } from './comingDown.ts';
import type { Level } from './facades.ts';
import type { Cleared } from './clearance.ts';
import type { FieldWear } from './fieldDamage.ts';
import { nearRooms } from './nearRooms.ts';
import { ramparts, rings } from './ramparts.ts';
import { cityRuin } from './ruin.ts';
import { drawShutter } from './shutter.ts';
import { insetKit, siteKit, type Raw, type SiteKit } from './siteKit.ts';
import type { Terrain } from './provinces.ts';

type Visible = (x: number, z: number, r: number, y: number, margin: number) => Usage | undefined;
type Batch = {
  key: string;
  area: Rect;
  top: number;
  /** Drawn no further off than this, if set. */
  reach?: number;
  paint: (kit: SiteKit, level: Level) => void;
  /** What a hit has changed, for the batch's key. */
  marks?: () => string;
  /** The block whose rooms are drawn beside it, close by. */
  block?: Block;
};

/** The eye must come this near, in metres, for each level. A batch keeps its level until the eye is a tenth past it. */
const near = [92, 330] as const;
/** Batches that may change level in one frame. The rest keep what they show until the next. */
const budget = 2;
const wallRun = 7;
/** How near its walls the eye must come before a building's rooms are dressed, and how far it may then go. An open
 *  floor shows all it holds from further off. */
const dressed = ({ form }: Building) =>
  form === 'parking' || form === 'crane' || form === 'hall' ? ([14, 20] as const) : ([4, 8] as const);
/** Of those rooms only the storeys near the eye get their small things. It is taken to stand in the middle of a stretch
 *  this high, and in the next only once it is a little past the end. Nothing lies lower than the first. */
const stretch = 8;

export function levelFor(distance: number, shown?: Level): Level {
  const slack = (i: Level) => (shown !== undefined && shown <= i ? 1.1 : 1);
  return distance < near[0] * slack(0) ? 0 : distance < near[1] * slack(1) ? 1 : 2;
}

/** What the mission has done to a place, as whatever draws it asks. */
export type Damage = Pick<FieldWear, 'hp' | 'stage' | 'down' | 'marks'>;
const whole: Damage = { hp: () => 4, stage: () => 0, down: new Map(), marks: () => '' };

export function cityScene(
  place: CityPlace,
  terrain: Terrain,
  { hp, stage, down }: Damage = whole,
  cleared?: Cleared,
  begins?: Parameters<typeof gateway>[2],
) {
  const { plan, seed } = place;
  const batches: Batch[] = [];
  const rooms = nearRooms();
  let height = stretch / 2;
  const lot = (kit: SiteKit, b: Building, through?: (raw: Raw) => Raw) =>
    colony(insetKit(kit, b.x, b.z, (b.spin * Math.PI) / 2, b.seed, 0, through), terrain, cleared);
  const stages = (b: Block) => b.buildings.map((h) => stage('lot-' + h.id)).join('');
  const lots = new Map(plan.blocks.flatMap((k) => k.buildings.map((b) => ['lot-' + b.id, b] as const)));
  const cars = plan.cars.map((car, i) => ({ car, of: 'car-' + i }));
  const traffic = plan.streets.map((s) => cars.filter(({ car }) => inside(s, car.x, car.z)));
  plan.streets.forEach((s, i) =>
    batches.push({
      key: 'street' + i,
      area: s,
      top: 12,
      marks: () => traffic[i]!.map(({ of }) => stage(of)).join(''),
      paint: (kit, level) => {
        const at = (y: number) => colony(insetKit(kit, 0, 0, 0, seed + i, y), terrain, cleared);
        // Its asphalt is painted 3 cm up. It lies at the height the rules keep, so the shade at the boots shows.
        carriage(at(-0.03), plan, s, i, level);
        const c = at(0);
        for (const { car, of } of traffic[i]!) vehicle(c, stage(of) ? { ...car, wreck: true } : car, level);
      },
    }),
  );
  for (const b of plan.blocks) {
    const stock = b.buildings.flatMap(cityStock).map((p) => p.id);
    batches.push({
      key: 'block' + b.id,
      area: b,
      top: Math.max(30, ...b.buildings.map((h) => h.floors * storey + 40)),
      marks: () => stages(b) + (stock.length ? '/stock/' + stock.map((id) => hp(id)).join('') : ''),
      paint: (kit, level) => {
        // The painter's flags are 16 cm up. The rules have no kerb, so they lie as low as the street does.
        pavement(colony(insetKit(kit, 0, 0, 0, seed + b.id * 31, -0.162), terrain, cleared), plan, b, level);
        for (const h of b.buildings)
          drawLot(lot(kit, h), h, level, stage('lot-' + h.id), level ? 'outlines' : 'none', undefined, hp);
      },
      block: b,
    });
    for (const h of b.buildings)
      if (h.dock && h.damage < 3)
        batches.push({
          key: 'shutter' + h.id,
          area: { x0: h.x - 4, x1: h.x + 4, z0: h.z - h.d / 2, z1: h.z + h.d / 2 },
          top: 4,
          reach: 360,
          marks: () => String(hp('shutter-' + h.id)),
          paint: (kit, level) => drawShutter(lot(kit, h), h.d / 2, hp('shutter-' + h.id), level > 0),
        });
  }
  rings(plan).forEach((chain, ring) => {
    for (let i = 0; i < chain.length; i += wallRun) {
      const to = Math.min(chain.length, i + wallRun),
        run = chain.slice(i, to);
      const reach = (f: (...n: number[]) => number, k: 'x' | 'z', out: number) => f(...run.map((p) => p[k])) + out;
      batches.push({
        key: (ring ? 'keep' : 'wall') + i,
        area: {
          x0: reach(Math.min, 'x', -4),
          x1: reach(Math.max, 'x', 4),
          z0: reach(Math.min, 'z', -4),
          z1: reach(Math.max, 'z', 4),
        },
        top: 21,
        // A breach bares the ends of its neighbours, so a run also answers for the bay on either side.
        marks: () =>
          chain
            .slice(Math.max(0, i - 1), to + 1)
            .map((p) => (p.fixed ? '' : hp(p.id)))
            .join(''),
        paint: (kit, level) => ramparts(colony(kit, terrain), chain, hp, i, to, level),
      });
      // The belt of lights and fences is the outer wall's.
      if (ring) continue;
      batches.push({
        key: 'fringe' + i,
        area: {
          x0: reach(Math.min, 'x', -32),
          x1: reach(Math.max, 'x', 32),
          z0: reach(Math.min, 'z', -32),
          z1: reach(Math.max, 'z', 32),
        },
        top: 13,
        paint: (kit, level) => fringe(colony(kit, terrain), plan, run, level),
      });
    }
  });
  batches.push(
    {
      key: 'gates',
      area: { x0: -plan.half.x, x1: plan.half.x, z0: -plan.half.z, z1: plan.half.z },
      top: 6,
      paint: (kit) => gateway(colony(kit, terrain), plan, begins),
    },
    ...plan.gates.map(({ x, z }, i) => ({
      key: 'posts' + i,
      area: { x0: x - 80, x1: x + 80, z0: z - 80, z1: z + 80 },
      top: 2,
      paint: (kit: SiteKit, level: Level) => drawPosts(colony(kit, terrain), plan, i, level),
    })),
  );
  if (spanX(plan.cut))
    batches.push(
      { key: 'cut', area: plan.cut, top: 4, paint: (kit, level) => cutting(colony(kit, terrain), plan, level) },
      {
        key: 'line',
        area: { x0: plan.line.x - 8, x1: plan.line.x + 8, z0: plan.line.z0, z1: plan.line.z1 },
        top: 20,
        paint: (kit, level) => viaduct(colony(kit, terrain), plan, level),
      },
    );
  const shown = new Map<string, Level>();
  let eye = { x: Infinity, z: Infinity };
  /** What is on its way down, over the ruin that is already drawn. */
  const falling = (g: G, time: number, cam: Camera) => {
    for (const [of, { stage: now, was, at }] of down) {
      const b = lots.get(of);
      if (!b || time - at > 6) continue;
      const [torn, high] = reaches(b),
        floor = now === 1 ? torn : 0,
        drop = sunk(time - at, (was ? torn + 3 : high) - floor);
      if (drop === null) continue;
      const [x, , z] = place.p(b.x, 0, b.z),
        level = Math.hypot(x - cam.x, z - cam.z) < near[1] ? 1 : 2,
        lean = cityRuin(b, storey).lean * Math.min(0.13, (time - at) * 0.06);
      withFieldSeed(seed ^ 0x5b3a1, () => {
        const kit = siteKit(g, place.x, place.y, place.z, place.angle, seed);
        drawLot(lot(kit, b, sinking(drop, lean, floor)), b, level, was, 'outlines');
      });
    }
  };
  return function draw(g: G, cam: Camera, revision: string, visible: Visible, time?: number) {
    if (time !== undefined) falling(g, time, cam);
    // A cut to another view shows its full detail at once. Walking spreads the work over frames.
    let changes = Math.hypot(cam.x - eye.x, cam.z - eye.z) > 40 ? Infinity : budget;
    eye = { x: cam.x, z: cam.z };
    const at = place.local(cam.x, cam.z),
      lift = cam.y - place.y;
    const keep = (key: string, marks: string, usage: Usage, paint: (kit: SiteKit) => void) =>
      g.cache(
        'ops-city-' + key,
        () => withFieldSeed(seed ^ 0x5b3a1, () => paint(siteKit(g, place.x, place.y, place.z, place.angle, seed))),
        revision + '/' + marks,
        usage,
      );
    if (Math.abs(lift - height) > stretch / 2 + 1.4) height = (Math.max(0, Math.floor(lift / stretch)) + 0.5) * stretch;
    for (const [of, b] of lots) {
      const [w, d] = b.spin % 2 ? [b.d, b.w] : [b.w, b.d],
        gap = Math.max(Math.abs(b.x - at.x) - w / 2, Math.abs(b.z - at.z) - d / 2, lift - reaches(b)[1]),
        [come, go] = dressed(b);
      rooms.see(of, gap, come, go, () => changes-- > 0);
    }
    for (const { key, area, top, reach, paint, marks, block } of batches) {
      const mid = { x: (area.x0 + area.x1) / 2, z: (area.z0 + area.z1) / 2 },
        [x, y, z] = place.p(mid.x, 0, mid.z);
      const r = Math.hypot(area.x1 - area.x0, area.z1 - area.z0) / 2 + 4;
      const usage = visible(x, z, r, y + top / 2 - 4, top / 2 + 5);
      if (!usage) continue;
      const distance = Math.hypot(
        Math.max(area.x0 - at.x, at.x - area.x1, 0),
        Math.max(area.z0 - at.z, at.z - area.z1, 0),
        Math.max(0, lift - top),
      );
      if (reach && distance > reach) continue;
      const now = shown.get(key);
      let level = levelFor(distance, now);
      if (now !== undefined && level !== now && changes-- <= 0) level = now;
      shown.set(key, level);
      keep(key, level + '/' + (marks?.() ?? ''), usage, (kit) => paint(kit, level));
      if (!block || level) continue;
      // The rooms stand apart from the walls. Those round the eye are dressed, each building by itself, and the rest of
      // the block's are plain, so nobody's step makes the block again.
      const homes = block.buildings.map((b) => ({ b, of: 'lot-' + b.id, seat: rooms.at('lot-' + b.id) }));
      keep('rooms' + block.id, stages(block) + homes.map(({ seat }) => Number(seat < 0)).join(''), usage, (kit) => {
        for (const { b, of, seat } of homes) if (seat < 0) drawRooms(lot(kit, b), b, stage(of), 'plain');
      });
      for (const { b, of, seat } of homes)
        if (seat >= 0)
          keep('room' + seat, [b.id, stage(of), height].join('/'), usage, (kit) =>
            drawRooms(lot(kit, b), b, stage(of), 'dressed', height),
          );
    }
  };
}

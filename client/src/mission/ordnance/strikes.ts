// The strikes a commander calls, as the player sees them, from the beacon in the hand to the last ember. The rules
// say where each one is and what it did; this turns that into cards, light and marks on the ground, once a frame.
import { withGear } from '../mount.ts';
import { beamBy, BOMB, BURNS, cased, FALL, FIRES, PASS, PIECE, callClock } from './clock.ts';
import type { MissionEvent, MissionState } from '../../rules/mission.ts';
import type { OrdnanceEvent, StrikeWork } from '../../rules/ordnance.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { G } from '../render/g.ts';
import { AIR } from '../render/focus.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import { MOST, SCORCH, STRIKE_AT, touched, shadeFlights } from '../render/strikeGround.ts';
import type { Host, Run } from '../run.ts';
import type { Arms } from '../scene/elsewhere.ts';
import type { Field } from '../scene/frame.ts';
import type { Alight } from './flames.ts';
import { bomb, aircraft, breechAt, drawBomb, drawGun, drawJet, flightKey, gun, MUZZLE, spin } from './jet.ts';
import { add, along, Brush, clamp, exp, hypot, max, min, mix, mul, norm, sin, sub, UP, type V } from './kit.ts';
import { aglow, type Lamp, Lamps } from './lamps.ts';
import { Lobs } from './lobs.ts';
import { type Comfort, FLASH, Moments, WAKE } from './moments.ts';
import { Scars } from './scars.ts';
import type { Nozzle } from './stream.ts';
import { enemyOver, falling, ON_HULL, type Shaft, Sky, type Vessel, vesselOver } from './sky.ts';
import { arc, lay, marked, shaft, standing } from './warnings.ts';

const WHITE: V = [1, 0.86, 0.55];
const HOT: V = [1, 0.36, 0.16];

/** How long a beam's tail takes to fall. */
const TAIL = 0.2;
/** A beam as it is this frame, how much of it is there and how bright its light is. */
interface Cast {
  readonly shaft: Shaft;
  readonly live: number;
  readonly flash: number;
}

/** What a frame of the strikes is drawn from. */
export interface Scene {
  g: G;
  run: Run;
  field: Field;
  comfort: Comfort;
  /** How high the ground stands, craters and all. */
  soil: (x: number, z: number) => number;
  /** Where a creature's feet are, and how it is built: how tall, how high its middle is taken, and how wide. */
  body: (e: Host) => { y: number; tall: number; high: number; wide: number };
  /** Draws the thrown beacon, as every call's lies. */
  beacon: typeof Arms.beacon;
  /** The Flamethrower's nozzle in the hands, while it burns. */
  nozzle?: Nozzle | undefined;
  jets?: ReadonlyMap<number, Nozzle>;
}

const waiting: (OrdnanceEvent & { landing?: VehicleState })[] = [];
/** Takes what the rules said happened in a tick. It is shown in the next frame. */
export function trackOrdnance(
  events: readonly MissionEvent[],
  after: Pick<MissionState, 'works' | 'vehicles' | 'conquest'>,
): void {
  if (!after.works) return;
  for (const event of events) {
    if (event.kind !== 'ordnance') continue;
    // Several physics ticks can arrive before a picture. Keep the first contact and heading,
    // even when the next picture already shows a level hull or another jump.
    const car =
      event.what === 'landed' && event.vehicle !== undefined
        ? after.vehicles?.find(({ id }) => id === event.vehicle)
        : undefined;
    waiting.push(car ? { ...event, landing: withGear(car, after.conquest) } : event);
  }
  if (waiting.length > 600) waiting.splice(0, waiting.length - 600);
}

/** When, after a link opens, what it brings is felt, and how hard. */
const ARRIVES = [
  [0, 0.2],
  [0.95, 0.35],
] as const;
/** Metres off that hot air is still seen to move. */
const SHIMMERS = 34;
/** How long after it fell a burnt body starts to go. */
const CRUMBLES = 4.4;

export class Strikes {
  private readonly layer: StrikeLayer;
  private readonly brush: Brush;
  private readonly lamps = new Lamps();
  private readonly sky: Sky;
  readonly moments: Moments;
  private readonly lobs: Lobs;
  private soil: Scene['soil'] = () => 0;
  private last = -1;
  /** Each beam's tail, falling after it is cut. */
  private tails: { at: V; born: number }[] = [];
  /** The strikes whose jet has gone over its spot. */
  private readonly crossed = new Set<string>();
  /** The burnt bodies whose last flakes are in the air. */
  private readonly crumbled = new Set<number>();

  constructor(layer: StrikeLayer) {
    this.layer = layer;
    this.brush = new Brush(layer);
    const floor = (x: number, z: number) => this.soil(x, z);
    this.moments = new Moments(this.brush, floor);
    this.lobs = new Lobs(this.moments.debris);
    this.sky = new Sky(layer, floor);
  }

  /** How far the view is thrown, before the frame's camera is set. */
  sway(run: Run, comfort: Comfort): readonly [number, number] {
    this.moments.comfort = comfort;
    return this.moments.sway(run.t, beamBy(run.works, run.p));
  }

  /** Draws the frame. The layer already holds its eye. */
  draw(scene: Scene): void {
    const { run, field, comfort, soil } = scene;
    const { moments, layer } = this;
    const t = run.t;
    this.soil = soil;
    moments.field = field;
    moments.comfort = comfort;
    if (t < this.last - 0.5) this.reset();
    const dt = clamp(t - this.last, 0, 0.1);
    this.last = t;
    const works = run.works ?? [];
    const passes = works.filter(({ jet }) => jet);
    const off = ({ x, z }: OrdnanceEvent, { jet }: StrikeWork) => hypot(jet!.at[0] - x, jet!.at[2] - z);
    for (const event of waiting.splice(0)) {
      if (event.born > t + 0.5) continue;
      if (event.what === 'landed' && event.vehicle !== undefined) {
        const car = event.landing ?? run.vehicles?.find(({ id }) => id === event.vehicle);
        if (car && car.frame !== 'mastiff') {
          const { x, y, z, born, size, on } = event;
          moments.ruts.land(event.landing ?? withGear(car, run.conquest), [x, y, z], born, size, on === 'soil');
          continue;
        }
      }
      moments.take(event, passes.length > 1 ? passes.sort((a, b) => off(event, a) - off(event, b))[0] : passes[0]);
      if (event.what === 'beamOff') this.tails.push({ at: [event.x, event.y, event.z], born: event.born });
    }
    moments.pass(t, dt);
    const vehicles = run.vehicles ?? [];
    moments.ruts.drive(run.conquest ? vehicles.map((car) => withGear(car, run.conquest)) : vehicles, t, dt);
    const [x, , z] = layer.view.eye;
    moments.scars.follow(x, z);

    const { uniform } = layer;
    uniform.fill(0);
    uniform.fill(-1, STRIKE_AT.scorch, STRIKE_AT.decks);
    const vessel = vesselOver(layer.view.eye);
    const alight = burning(run, scene);
    const beams = this.beams(works, vessel, t, dt);
    const extra: Lamp[] = [...this.jets(scene, works, t), ...beams];
    if (run.fire?.alight) {
      const { x, y, z, yaw } = run.p;
      extra.push([x + sin(yaw) * 0.5, y - 0.5, z - Math.cos(yaw) * 0.5, 0.8 * min(1, run.fire.alight)]);
    }
    // The link opens with a jolt, and what it brings settles with a heavier one.
    for (const { x, z, born } of run.landed ?? [])
      for (const [when, hard] of ARRIVES)
        if (t >= born + when && t - dt < born + when) moments.kick([x, scene.soil(x, z), z], hard, t);
    extra.push(...moments.glints(t));
    const flash = Lobs.flash(run, comfort.steady);
    if (flash) extra.push(flash);
    this.lobs.draw(
      scene.g,
      run,
      comfort.steady,
      (at) => cased.push({ at, whole: true }),
      () => moments.kick(layer.view.eye, 0.14, t),
    );
    const { nozzle } = scene;
    if (nozzle) {
      const flutter = comfort.steady ? 1 : 0.9 + 0.1 * sin(t * 37);
      extra.push([...along(nozzle.at, nozzle.way, 1.7), 1.15 * nozzle.press * flutter]);
    }
    const rail = this.vesselFire(scene, works, vessel, t);
    this.warnings(scene, works, vessel, t);

    const day = 1 - 0.2 * (uniform[STRIKE_AT.scars + 3]! || 0) - 0.25 * rail;
    const lit = this.lamps.gather(run.fire, alight, extra, {
      eye: layer.view.eye,
      time: t,
      dt,
      steady: comfort.steady,
    });
    this.shimmer(scene, lit, beams, t);
    for (const [i, lamp] of lit.entries()) uniform.set([lamp[0], lamp[1], lamp[2], lamp[3] / 2], i * 4);
    const blasts = [...moments.lamps(t)].sort((a, b) => b[3] - a[3]);
    aglow.near = [...lit, ...blasts];
    for (const [i, one] of blasts.slice(0, MOST.blasts).entries()) uniform.set(one, STRIKE_AT.blasts + i * 4);
    for (const [i, { at, born }] of moments.scorch.entries())
      if (this.brush.depth(at) > -SCORCH.reach / SCORCH.rise) uniform.set([...at, t - born], STRIKE_AT.scorch + i * 4);
    if (moments.shock) {
      const { at, born, fast, far, bright } = moments.shock;
      const run = (t - born) * fast;
      if (run < far) uniform.set([at[0], at[2], run, bright * (1 - run / far)], STRIKE_AT.shock);
    }
    uniform.set([...vessel.at, 0], STRIKE_AT.hullAt);
    uniform.set([...vessel.right, ON_HULL.port[0]], STRIKE_AT.hullX);
    uniform.set([...vessel.up, ON_HULL.port[1]], STRIKE_AT.hullY);
    uniform[STRIKE_AT.misc] = comfort.steady ? 1 : 0;
    uniform[STRIKE_AT.misc + 2] = t;
    uniform[STRIKE_AT.misc + 3] = day;
    uniform.set([...moments.scars.centre, Scars.reach], STRIKE_AT.scars);
    layer.shown = true;

    for (const e of run.host) {
      const { id, hp, ordeal, downAt } = e;
      if (hp > 0 || !ordeal || ordeal.char <= 0.5 || ordeal.gone !== undefined) continue;
      if (t - (downAt ?? t) < CRUMBLES || this.crumbled.has(id)) continue;
      this.crumbled.add(id);
      moments.flames.ash(e.x, scene.body(e).y, e.z, e.kind !== 'skitter', t);
    }
    moments.flames.breathe(run.fire, alight, dt, t);
    moments.flames.draw(run.fire, alight, t, comfort.steady, run.company?.seat ?? 0, nozzle, scene.jets);
    moments.draw(t);
    moments.scars.upload();
    uniform[STRIKE_AT.touched] = touched(uniform, moments.scars.burnt);
  }
  /** Hot air over the nearest of what burns bends what is behind it, unless the player keeps the picture still. */
  private shimmer({ g, comfort }: Scene, lit: readonly Lamp[], beams: readonly Lamp[], t: number): void {
    const { air } = this.layer;
    let count = 0;
    air.fill(0);
    if (comfort.steady) return;
    for (const [x, y, z, warm] of lit) {
      if (count === AIR.most) break;
      const seen = g.project(x, y + 0.9, z);
      if (warm < 0.35 || seen.depth < 0.1 || seen.depth > SHIMMERS) continue;
      const wide = beams.some((beam) => hypot(beam[0] - x, beam[2] - z) < 1) ? 2.6 : 1.5;
      air.set([seen.x, seen.y, wide * seen.k, min(1, warm * 0.8)], count++ * 4);
    }
    air[AIR.clock - AIR.at] = t % 1000;
  }
  private reset(): void {
    this.moments.reset();
    this.lobs.reset();
    this.lamps.clear();
    this.crumbled.clear();
    this.tails = [];
    this.crossed.clear();
    waiting.length = 0;
  }

  /** The beacon, and what warns of each call. */
  private warnings(
    { g, run, soil, comfort, beacon }: Scene,
    works: readonly StrikeWork[],
    vessel: Vessel,
    t: number,
  ): void {
    const marks = marked(run, soil);
    lay(this.layer.uniform, marks);
    const aimed = marks.find(({ state }) => state === 1);
    if (aimed && !run.support?.flight) {
      const { eye, right, ahead } = this.layer.view;
      const palm = add(along(along(eye, ahead, 0.55), right, -0.2), [0, -0.1, 0]);
      arc(this.brush, palm, aimed.at, t);
    }
    for (const work of works) {
      if (!standing(work)) continue;
      shaft(this.brush, work, (work.army === 'theirs' ? enemyOver(this.layer.view.eye) : vessel).at, t);
      const { x, y, z, age, yaw } = work;
      const thrown = { yaw, fromX: x, fromZ: z, x, z, pitch: 0, reach: 0, origin: [x, y, z] as const };
      beacon(g, x, y + 0.098, z, t, 1, thrown, age - callClock.land, comfort.steady);
    }
  }

  /** The Fletcher, on a strike or down a lane, with its shadow, its bomb and its guns. Says what light they make. */
  private jets({ g, comfort, soil }: Scene, works: readonly StrikeWork[], t: number) {
    const lamps: (readonly [number, number, number, number])[] = [];
    const { brush, moments } = this;
    shadeFlights(this.layer.uniform, works, soil);
    for (const work of works) {
      const plane = work.bomber ?? work.jet;
      if (!plane) continue;
      const craft = aircraft(plane);
      drawJet(g, brush, craft, work, comfort.steady);
      const spot: V = [work.x, work.y, work.z];
      const [x, , z] = craft.at;
      const sinceOver = work.age - BOMB.over;
      const over = work.bomber ? sinceOver > -0.05 && sinceOver < 0.16 : hypot(x - work.x, z - work.z) < 12;
      if (over && !this.crossed.has(flightKey(work))) {
        this.crossed.add(flightKey(work));
        moments.flyby(work, craft.at, t);
      }
      if (work.bomber) {
        const { release } = work.bomber;
        if (release && work.age >= BOMB.hits - BOMB.falls && work.age < BOMB.hits)
          drawBomb(g, bomb(spot, release, work.age));
      } else if (work.jet) {
        const since = work.age - PASS.opens;
        const firing = Moments.firing(work);
        for (const side of [-1, 1]) {
          const aim = side < 0 ? work.jet.left : work.jet.other;
          // The right gun fires first. The other aim stays at the vertical placeholder until its own shot.
          const aimed = (work.fired ?? 0) >= (side > 0 ? 1 : 2);
          const target = aimed ? aim : norm(sub(spot, breechAt(craft, side)));
          const { at, way } = gun(craft, target, side, since);
          drawGun(g, at, way, spin(since, t));
          const muzzle = along(at, way, MUZZLE + 0.1);
          if (!firing || !aimed) continue;
          if (comfort.steady) moments.debris.flare(muzzle, 0.55, 0.45);
          else if (t - moments.glint[side < 0 ? 0 : 1] < 0.021) moments.debris.flare(muzzle, 1.05, 1);
        }
        if (firing) {
          const beat = 0.55 + 0.75 * exp(-(t - max(...moments.glint)) * 70);
          lamps.push([craft.at[0], craft.at[1] - 1.5, craft.at[2], comfort.steady ? 0.6 : beat]);
        }
        this.tracers(work);
      }
    }
    return lamps;
  }
  /** The gun run's rounds in the air. */
  private tracers(work: StrikeWork): void {
    const { eye } = this.layer.view;
    for (const [x, y, z, dx, dy, dz] of work.shots ?? []) {
      const [at, d]: [V, V] = [
        [x, y, z],
        [dx, dy, dz],
      ];
      const long = min(hypot(...sub(at, breechOfWork(work))), 15);
      const w = max(0.05, hypot(...sub(at, eye)) * 0.0017);
      this.brush.ribbon(along(at, d, -long), at, w * 0.5, w, WHITE, 1.25);
      this.brush.ribbon(along(at, d, -long * 0.6), at, w * 1.5, w * 4.4, HOT, 0.42);
    }
  }

  /** The Tactical Beams: the vessel charging, each beam itself and its tail. Says what light their feet make. */
  private beams(works: readonly StrikeWork[], vessel: Vessel, t: number, dt: number): Lamp[] {
    const { eye } = this.layer.view;
    const cast = works.flatMap((work) => (work.slot === PIECE.beam ? (this.beam(work, vessel, t, dt) ?? []) : []));
    this.tails = this.tails.filter(({ born }) => t - born < TAIL);
    for (const { at, born } of this.tails) {
      const k = clamp((t - born) / TAIL);
      cast.push({
        shaft: { at, from: 0, to: 1 - k * k, wide: 0.75, land: 1 - k, stones: false },
        live: 1 - k,
        flash: 1,
      });
    }
    const { sky, layer } = this;
    const { steady } = this.moments.comfort;
    for (const { shaft: one } of cast) sky.beam(one, vessel.port, t, steady);
    // The ground takes its light from the nearest alone.
    const far = ({ shaft: { at } }: Cast) => hypot(at[0] - eye[0], at[2] - eye[2]);
    const [near] = cast.filter(({ shaft: { from } }) => from === 0).sort((a, b) => far(a) - far(b));
    if (!near) return [];
    layer.uniform.set([...near.shaft.at, 0.72 * near.flash * near.live], STRIKE_AT.beam);
    layer.uniform.set(norm(sub(vessel.port, near.shaft.at)), STRIKE_AT.beamUp);
    layer.uniform[STRIKE_AT.scars + 3] = max(...cast.map(({ live }) => live));
    return cast.flatMap(({ shaft: { at, from, land } }) =>
      from ? [] : [[...along(at, UP, 0.7), (steady ? 0.95 : 0.95 + 0.18 * sin(t * 37)) * land] as const],
    );
  }

  private beam(work: StrikeWork, vessel: Vessel, t: number, dt: number): Cast | null {
    const { sky, moments, layer, soil } = this;
    const { steady } = moments.comfort;
    if (work.foot) {
      const age = work.age - FIRES;
      const left = BURNS - age;
      const shiver = steady ? 1 : 1 + 0.035 * sin(t * 31);
      const wide = (1 + 0.65 * exp(-age * 5.5)) * shiver * (left < 0.35 ? mix(0.7, 1, clamp(left / 0.35)) : 1);
      moments.burning(work.seed, work.foot, !!work.solid, t, dt);
      const shaft = { at: work.foot, from: 0, to: 1, wide, land: 1, stones: !steady };
      return { shaft, live: 1, flash: steady ? 1 : mix(1, 2.3, exp(-age * 7)) };
    }
    if (work.age < FIRES) {
      const [near, charge] = [FIRES - work.age, clamp((work.age - callClock.land) / (FIRES - callClock.land))];
      const at: V = [work.x, soil(work.x, work.z), work.z];
      layer.uniform[STRIKE_AT.misc + 1] = max(layer.uniform[STRIKE_AT.misc + 1]!, charge);
      if (near >= 0.12) sky.sight(add(at, [0, 0.1, 0]), vessel.port, charge, t, steady);
      else if (near > 0)
        return { shaft: { at, from: near / 0.12, to: 1, wide: 0.8, land: 0, stones: false }, live: 0, flash: 0 };
    }
    return null;
  }

  /** The guns in orbit, the vessel's and the enemy's: their flashes, the shells coming down and where each will land.
   *  Says how much of the sky a slug still lights. */
  private vesselFire({ run, soil, body }: Scene, works: readonly StrikeWork[], vessel: Vessel, t: number): number {
    const { sky, moments, layer } = this;
    const { uniform } = layer;
    const enemy = enemyOver(layer.view.eye);
    const [lands, rims] = [STRIKE_AT.lands, STRIKE_AT.rims];
    let n = 0;
    const land = ({ army }: StrikeWork, at: V, close: number, rim: number) => {
      // An allied observer's round cannot hurt the squad. Its teal mark says where it lands.
      if (army === 'ours' || n >= MOST.lands) return;
      uniform.set([...at, clamp(close, 0.01, 1)], lands + n * 4);
      uniform[rims + n++] = rim;
    };
    for (const work of works) {
      if (work.slot === PIECE.railcannon && work.rounds?.[0] && !work.rounds[0].foot) {
        const { x, z, at } = work.rounds[0];
        const charge = clamp((work.age - callClock.land) / (at - callClock.land));
        const foe = run.host.find(({ id }) => id === work.target);
        const spot: V = [x, soil(x, z), z];
        const ship = work.army === 'theirs' ? enemy : vessel;
        if (ship === vessel) uniform[STRIKE_AT.misc + 1] = max(uniform[STRIKE_AT.misc + 1]!, charge);
        land(work, spot, 1 - charge, 2.5);
        const middle = foe ? body(foe) : null;
        const car = run.vehicles?.find(({ id }) => id === work.target);
        const from: V = middle ? [x, middle.y + middle.high * 0.6, z] : car ? [x, car.y + 1.5, z] : spot;
        sky.line(from, ship.port, [0.03, 0.6], 2, 0.35 + 0.65 * charge, 0);
      }
      for (const { foot, at } of work.rounds ?? [])
        if (foot && work.slot !== PIECE.railcannon) land(work, foot, (at - work.age) / FALL, 4);
    }
    for (const { foot, born, seed, gun, rail, theirs } of moments.falling) {
      const age = t - born;
      const ship = theirs ? enemy : vessel;
      const from = rail ? ship.port : ship.decks[gun % 3]!;
      if (age < FLASH && age >= 0) {
        sky.muzzle(from, 1 - age / FLASH, seed);
        if (!rail && ship === vessel) uniform[STRIKE_AT.decks + (gun % 3) * 4 + 2] = 1 - age / FLASH;
      }
      const u = age / (rail ? 0.05 : FALL);
      if (u < 0 || u >= 1) continue;
      if (rail) sky.line(foot, from, [0.35, 3], 1, 1, seed);
      else sky.line(...falling(from, foot, u), [0.42, 0.12], 0, 1, seed);
    }
    for (const [i, [x, y]] of ON_HULL.decks.entries()) uniform.set([x, y], STRIKE_AT.decks + i * 4);
    let live = 0;
    for (const { foot, landed, seed, theirs } of moments.wakes) {
      const age = t - landed;
      const k = 1 - age / WAKE;
      const { port } = theirs ? enemy : vessel;
      sky.line(foot, port, [0.35 + 1.5 * (1 - k), 3 + 9 * (1 - k)], 1, k, seed);
      const glow = max(0, 1 - age / 0.35);
      if (!glow) continue;
      live = max(live, glow);
      if (glow > 0.3)
        sky.beam({ at: foot, from: 0, to: 1, wide: 0.55 * glow, land: glow, stones: false }, port, t, true);
      uniform.set([...foot, 2.6 * glow], STRIKE_AT.beam);
      uniform.set(norm(sub(port, foot)), STRIKE_AT.beamUp);
    }
    return live;
  }
}

const breechOfWork = ({ jet }: StrikeWork): V => (jet ? add(jet.at, mul(jet.up, -1)) : [0, 0, 0]);

/** The bodies that burn, as the fire is drawn on them. */
function burning(run: Run, { body }: Scene): Alight[] {
  const out: Alight[] = [];
  for (const e of run.host) {
    const { ordeal } = e;
    if (!ordeal || ordeal.burn <= 0 || ordeal.gone !== undefined) continue;
    const { y, tall, high, wide } = body(e);
    out.push({
      id: e.id,
      x: e.x,
      y,
      z: e.z,
      burn: ordeal.burn,
      lying: e.hp <= 0 && ordeal.up <= 0,
      tall,
      high,
      body: wide,
    });
  }
  return out;
}

// One rig, used by a caller, other pilots, the drop frame and the parked vehicle on the vessel.
// Coordinates match Frame::Mastiff and Vehicle::trunnion. The weapon stays stabilised while the
// pelvis moves under it. The support arm is solved back from the handle, never aimed independently.
import {
  MASTIFF_PLANTED,
  MASTIFF_RECHARGE,
  isMastiffArm,
  type Arms,
  type MastiffArms,
  type VehicleState,
} from '../../rules/vehicles.ts';
import { abs, cl, cos, hypot, max, min, mix, PI, sin, sm } from '../field/kit.ts';
import { type Axes, bank, compose, type Drawer, move, place, tilt, turn } from '../field/pantherRig.ts';
import { MASTIFF_STRIDE, mastiffBlow, mastiffLegs, mastiffStep } from '../mount.ts';
import { along, cross, dot, mul, norm, sub } from '../ordnance/kit.ts';
import type { G, Model, Picture, Point } from '../render/g.ts';
import { DRUM, fit, weapons } from './mastiffArsenal.ts';
import { brace, ELBOW, fist, upper, WRIST } from './mastiffGun.ts';
import { cell, foot, hatch, hips, shin, thigh } from './mastiffHull.ts';
import { mastiffSkin, metal } from './mastiffMetal.ts';
import { CANOPY_SCALE, canopyGun, lowerGlass, stroke } from './mastiffSight.ts';

const parts = { cell, hatch, hips, thigh, shin, foot, upper, brace, fist };
type Rig = Record<keyof typeof parts, Model>;
type Kits = Partial<Record<MastiffArms, ReturnType<typeof fit>>>;
const rigs = [
  new WeakMap<Picture, ReturnType<typeof build>>(),
  new WeakMap<Picture, ReturnType<typeof build>>(),
] as const;

function build(texture: Picture, fine: boolean) {
  const chassis = {} as Rig;
  const kits: Kits = {};
  const make = (part: typeof cell) => {
    const blank = metal(texture, fine);
    part(blank);
    return blank.finish();
  };
  for (const key of Object.keys(parts) as (keyof Rig)[]) chassis[key] = make(parts[key]);
  const equip = (arms: MastiffArms) => (kits[arms] ??= fit(arms, fine, make));
  return { chassis, kits, equip };
}

function rig(texture: Picture, fine: boolean) {
  const pool = rigs[fine ? 1 : 0];
  let built = pool.get(texture);
  if (!built) {
    built = build(texture, fine);
    pool.set(texture, built);
  }
  return built;
}

let skin: Picture | undefined;
/** One texture, chassis with its standard MG or extra arm per frame. Multiple calls and different loads
 * reuse the same bearings, legs and shell. Never build the rest of the arsenal. */
export function readyMastiff(arms: Arms | readonly Arms[] = 'machine'): void {
  if (!skin) {
    skin = mastiffSkin();
    return;
  }
  for (const fine of [false, true]) {
    const ready = rigs[fine ? 1 : 0].get(skin);
    if (!ready) {
      const chassis = rig(skin, fine);
      if (arms.includes('machine')) chassis.equip('machine');
      return;
    }
    for (const arm of typeof arms === 'string' ? [arms] : arms)
      if (isMastiffArm(arm) && !ready.kits[arm]) {
        ready.equip(arm);
        return;
      }
  }
}

/** The bend of two equal links in the plane given by pole. The last few centimetres of travel are
 * taken by the rams when the bearing reaches the edge of its envelope. */
function hinge(a: Point, b: Point, pole: Point, length: number, scale = 1) {
  const line = sub(b, a),
    direction = norm(line);
  const out = norm(along(pole, direction, -dot(pole, direction)));
  return along(along(a, line, 0.5), out, Math.sqrt(max(0.0025 * scale ** 2, length * length - dot(line, line) * 0.25)));
}

/** A part runs down its local Y axis. Use its own outboard hint to keep the shield facing out. */
function link(a: Point, b: Point, across: Point, width = 1): Axes {
  const up = sub(a, b);
  const back = norm(cross(across, up));
  return [mul(norm(cross(up, back)), width), up, mul(back, width)];
}

/** A footfall is a half stride. The walk has no suspension phase. At a run both soles clear
 * the deck between toe-off and the next strike. Use distance so replay and remote poses agree. */
function gait(car: VehicleState) {
  const [ahead, side] = mastiffLegs(car);
  const pace = hypot(ahead, side);
  const moving = sm(pace / 2.1);
  const sprint = sm((pace - 6.5) / 3.1);
  const step = mastiffStep(car);
  const sideStep = side / max(0.01, pace);
  const forward = ahead / max(0.01, pace);
  const pivot = cl(abs(car.yawRate) * 0.6);
  const { windup = 0, jet = 0, settle: left = 0, trod = 0, vy = 0, contact = 1 } = car.roam ?? {};
  const age = MASTIFF_RECHARGE - jet;
  const lifted = contact === 0 && jet > 0 && age < 2.4;
  const lands = !lifted && left > 0 && jet > 0;
  const since = (1 - left) * 0.5;
  const blow = mastiffBlow(car.roam);
  // How fast it falls, or fell. A soft landing catches the legs still half tucked, and goes on from there.
  const fall = lifted ? -vy : 10 * blow;
  // The last foot pushes off. The opposite knee takes the lead, then both feet reach down.
  const flight = lifted ? sm(age / 0.21) : lands && age - since < 2.4 ? sm((left - 0.7) / 0.3) : 0;
  const tuck = flight * sm((10 - fall) / 7);
  const load = max(sm(windup), lifted ? 1 - sm(age / 0.115) : 0);
  const touch = sm(left / MASTIFF_PLANTED);
  // Reach ahead while braking in the air. As the knees compress, the feet travel back relative
  // to the pelvis at ground speed. Once the suspension rebounds the ordinary stride takes over.
  const halfPlant = (1 - MASTIFF_PLANTED) * 0.25;
  const catchStep = lifted ? halfPlant : lands ? max(-halfPlant, halfPlant - since) * touch : 0;
  const reach = min(10, pace) * (catchStep * sm((fall - 4) / 6));
  const ready = lifted ? 1 : max(load, touch);
  const settle = (1 - ready) * (contact > 0 ? 1 : 0);
  // The knee that led in the air still does as the walker runs on over its planted feet.
  const lead = (lands ? mastiffStep({ left: trod }) : step) % 2 < 1 ? 1 : -1;
  // The knee folds over the planted foot first. The heavier cell follows, then settles once.
  const crush = load * 0.38 + blow * left ** 2 * sin(since * 15.6) * 0.72;
  return { moving, sprint, step, sideStep, forward, pivot, reach, tuck, crush, ready, settle, lead };
}

function poseFoot(car: VehicleState, side: number, gaitNow: ReturnType<typeof gait>) {
  const { moving, sprint, step, sideStep, forward, pivot, ready, tuck, lead, reach } = gaitNow;
  const phase = (step + (side > 0 ? 1 : 0)) % 2;
  const stance = 1 - 0.31 * sprint;
  const u = cl((phase - stance) / (2 - stance));
  // Match the speed of the ground at both ends of the swing. The toe trails before the knee pulls it through.
  const travel = (stance / 2 - phase + 2 * sm(u)) * (MASTIFF_STRIDE / 2);
  const swing = sin(PI * u) ** 2;
  const path = forward * moving + side * Math.sign(car.yawRate) * pivot * (1 - moving) * 0.27;
  const row = side * (0.17 + 0.19 * abs(sideStep) * moving);
  const planted = 0.652 + 0.097 * car.braking + 0.145 * abs(sideStep) * moving;
  const across =
    mix(side * planted + travel * sideStep * moving * 0.39, side * (0.82 - 0.11 * tuck), ready) +
    reach * sideStep * 0.39;
  const front = side === lead;
  const back = mix(row - travel * path, row, ready) - reach * forward + (front ? -0.64 : 1.0) * tuck;
  const lift = swing * ((0.42 + 0.51 * sprint) * moving + 0.21 * pivot) * (1 - ready) + (front ? 0.94 : 0.51) * tuck;
  // Heel rises first after toe-off. The ankle levels before it takes weight.
  const pitch =
    swing * ((u - 0.57) * 2.05 - 0.19) * moving * (0.35 + 0.65 * sprint) * (1 - ready) - (front ? 0.21 : 0.69) * tuck;
  return { across, back, lift, moving, pitch };
}

export function mastiffStride(car: VehicleState, side: number) {
  return poseFoot(car, side, gait(car));
}

function onGround(car: VehicleState, { across, back }: ReturnType<typeof poseFoot>): [number, number] {
  const [x, , z] = move(turn(car.yaw), [across, 0, back], [car.x, car.y, car.z]);
  return [x, z];
}

export function mastiffFoot(car: VehicleState, side: number): [number, number] {
  return onGround(car, mastiffStride(car, side));
}

export interface Pose {
  tint: Point;
  age: number;
  kick: number;
  lid: number;
  landed?: number | undefined;
  texture?: Picture;
  /** The pilot sees both arms on the fitted gun and the running gear below them. */
  pilot?: G | undefined;
  motion?: number;
  /** In transit or parked, before the room gives the walker a driver. */
  arms?: MastiffArms;
  shot?: number;
  fine: boolean;
  /** A frame in transit has no contact with the ground under its soles. */
  airborne: boolean;
}

export function mountMastiff(
  pen: Drawer,
  car: VehicleState,
  floor: (x: number, z: number) => number,
  {
    tint,
    age,
    kick,
    lid,
    landed,
    texture = mastiffSkin(),
    fine,
    airborne,
    pilot,
    motion = 1,
    arms = 'machine',
    shot = 9,
  }: Pose,
) {
  const { chassis: mesh, equip } = rig(texture, fine);
  if (car.roam && isMastiffArm(car.roam.arms)) arms = car.roam.arms;
  const kit = equip(arms);
  const load = weapons[arms];
  // Bracing takes up the travel at the elbow. The sliding barrel still completes its stroke.
  const throwBack = kick * (arms !== 'machine' && car.roam?.braced ? (arms === 'siege' ? 0.2 : 0.4) : 1);
  const body = compose(turn(car.yaw), compose(tilt(car.pitch), bank(car.roll)));
  const origin: Point = [car.x, car.y, car.z];
  const hull = (x: number, y: number, z: number) => move(body, [x, y, z], origin);
  const dead = sm(age / 0.73);
  const landing =
    landed !== undefined && landed >= 0 ? Math.exp(-landed * 5.6) * sin(min(PI * 2, landed * 12)) * 0.68 : 0;
  const stride = gait(car);
  const { step, sprint, moving, settle, crush, tuck, forward, sideStep } = stride;
  const cycle = step * PI;
  const roll = sin(cycle) * moving * settle;
  const run = sprint * settle;
  const sway = roll * (0.095 + 0.045 * run);
  const shock = landing + dead * 1.24;
  const bob = mix(0.079 + 0.067 * cos(cycle * 2), 0.163 + 0.147 * cos(cycle * 2 - 1.48), run);
  const sink = car.braking * 0.152 + moving * bob * settle + crush;
  const hip = hull(-sway, 2.5 - shock - sink, 0.11 * run + 0.24 * crush);
  const pelvis = compose(body, compose(turn(0.142 * cos(cycle) * run * forward), bank(-0.093 * roll * run)));
  const waist = hull(0, 2.5 - shock, 0);
  const swivel = compose(body, turn(car.turret.yaw - car.yaw));
  const stabilised = compose(swivel, compose(tilt(-dead * 0.43), bank(dead * 0.22)));
  // The arm is stabilised to the rules' trunnion, even as the shoulders dive into a sprint or a landing.
  const lean = -0.165 * run * forward - 0.13 * crush - 0.073 * tuck;
  const twist = -0.067 * run * cos(cycle);
  const banked = -0.104 * run * sideStep + 0.052 * run * roll;
  const head = compose(stabilised, compose(turn(twist), compose(tilt(lean), bank(banked))));
  const seat = move(
    head,
    [-sway * 0.37, -0.34 * sink - 0.45 * crush, throwBack * (arms === 'siege' ? 0.112 : 0.041) + 0.07 * run],
    waist,
  );
  const top = (x: number, y: number, z: number) => move(head, [x, y, z], seat);
  const joint = move(stabilised, [0.42, 0.9, -1], waist);
  const gun = compose(stabilised, tilt(car.turret.pitch * (1 - dead) - 0.24 * dead));
  const recoil = load.kick * throwBack;
  const slide = load.slide * kick;
  const world = stroke(gun, joint, recoil, slide, load.bore);
  const { cradle, muzzle } = world;
  const visor =
    pilot &&
    canopyGun(pilot.cam, gun, recoil, slide, load.bore, {
      sway,
      sink,
      crush,
      tuck,
      run,
      motion,
    });
  const damage = car.roam?.sides;
  const stain = (tone: number): Point => [tint[0] * tone, tint[1] * tone, tint[2] * tone];
  const dirt = 1 - 0.36 * (car.roam?.dirt ?? 0);
  // The knees stay beneath the pressure cell. Only the gun and its arms track the pilot's
  // look. A level or raised optic never shows the undercarriage, even on a tucked jump.
  const glass = pilot && lowerGlass(pilot);
  // Under a bridge the room can lower the eye into the hips. Preserve the angular
  // size and direction of every joint by shortening all three axes about the ground
  // contact, in proportion to the remaining eye height. Do not move the sight ray.
  const clearance = pilot ? cl((pilot.cam.y - car.y) / 4.04) : 1;
  const lower = (part: Model, axes: Axes, at: Point, color: Point) => {
    if (!glass) return place(pen, part, axes, at, color);
    if (clearance >= 1 - 1e-6) return glass.add(part, axes, at, color);
    const scaled: Axes = [mul(axes[0], clearance), mul(axes[1], clearance), mul(axes[2], clearance)];
    glass.add(part, scaled, along(origin, sub(at, origin), clearance), color);
  };
  lower(mesh.hips, pelvis, hip, tint);
  place(pen, mesh.cell, head, seat, stain(1 - 0.42 * (damage?.[0] ?? 0)));
  place(pen, mesh.hatch, compose(head, tilt(1.17 * lid * (1 - dead))), top(0, 2.35, 0.245), tint);
  const soles: Point[] = [];
  const lifts: number[] = [];
  for (const side of [-1, 1]) {
    const foot = poseFoot(car, side, stride);
    const { lift } = foot;
    const [x, z] = onGround(car, foot);
    const base = airborne || car.roam?.contact === 0 ? car.y : floor(x, z);
    const shoe: Point = [x, max(car.y - 0.63, min(car.y + 0.69, base)) + 0.32 + lift, z];
    const bearing = move(pelvis, [side * 0.568, -0.18, 0.072], hip);
    const knee = hinge(bearing, shoe, move(body, [side * 0.23, 0, -1]), 1.19);
    const wear = 1 - 0.53 * (damage?.[side === 1 ? 1 : 3] ?? 0);
    lower(mesh.thigh, link(bearing, knee, body[0]), bearing, stain(wear));
    lower(mesh.shin, link(knee, shoe, body[0]), knee, stain(wear * dirt));
    const sole = compose(turn(car.yaw + side * 0.117), compose(tilt(car.pitch + foot.pitch), bank(car.roll)));
    lower(mesh.foot, sole, shoe, stain(dirt));
    soles.push([x, base, z]);
    lifts.push(lift);
  }

  glass?.draw();
  const elbow = move(gun, ELBOW, cradle);
  const wrist = move(gun, WRIST, cradle);
  const shoulder = top(-1.123, 1.51, -0.115);
  const bent = hinge(shoulder, wrist, move(head, [-0.77, -1, 0.14]), 1.28);
  const right = top(1.135, 1.51, -0.115);
  const support = stain(1 - 0.47 * (damage?.[3] ?? 0));
  const weapon = stain(1 - 0.47 * (damage?.[1] ?? 0));
  place(pen, mesh.upper, link(right, elbow, head[0]), right, weapon);
  place(pen, mesh.upper, link(shoulder, bent, head[0]), shoulder, support);
  place(pen, mesh.brace, link(bent, wrist, head[1]), bent, support);
  const weaponPen = pilot ?? pen;
  const { gun: barrelAxes, cradle: receiverAt, barrelAt } = visor ?? world;
  place(weaponPen, kit.receiver, barrelAxes, receiverAt, weapon);
  place(pen, mesh.fist, gun, cradle, support);
  place(weaponPen, kit.barrel, barrelAxes, barrelAt, weapon);
  if (kit.gear) place(pen, kit.gear, head, seat, weapon);
  if (kit.action) {
    if (arms === 'salvo') {
      const index = sm((shot - 0.045) / 0.29);
      place(
        weaponPen,
        kit.action,
        compose(barrelAxes, bank((index * PI) / 3)),
        move(barrelAxes, DRUM, receiverAt),
        weapon,
      );
    } else if (arms === 'siege') {
      const open = sm((shot - 0.11) / 0.27) * sm(car.turret.wait / 0.61);
      place(
        weaponPen,
        kit.action,
        barrelAxes,
        move(barrelAxes, [0.351 * sm((open - 0.2) / 0.8), 0.125 * sm(open * 5), 0], receiverAt),
        weapon,
      );
    } else {
      const travel = arms === 'machine' ? 0.26 : 0.217;
      place(weaponPen, kit.action, barrelAxes, move(barrelAxes, [0, 0, travel * kick], receiverAt), weapon);
    }
  }
  if (kit.gauge) {
    const { heat, wait, locked } = car.turret;
    const value = cl(arms === 'siege' ? wait / 2.4 : heat);
    const [x, y, z] = kit.gauge.at;
    const color: Point =
      locked || value > 0.8 ? [1.8, 0.22, 0.05] : value > 0.57 ? [1.8, 0.94, 0.23] : [0.47, 1.53, 1.48];
    place(
      weaponPen,
      kit.gauge.needle,
      barrelAxes,
      move(barrelAxes, [x + 0.228 * (value - 0.5), y, z], receiverAt),
      age < 0 ? color : weapon,
    );
  }
  if (visor) {
    // Solve from the recoiling grip every frame so neither the knuckles nor the ram
    // can separate during the siege gun's long stroke.
    const handle = move(barrelAxes, WRIST, receiverAt);
    const pivot = hinge(visor.support, handle, visor.pole, 1.98 * CANOPY_SCALE, CANOPY_SCALE);
    place(weaponPen, mesh.upper, link(visor.support, pivot, barrelAxes[0], CANOPY_SCALE), visor.support, support);
    place(weaponPen, mesh.brace, link(pivot, handle, barrelAxes[1], CANOPY_SCALE), pivot, support);
    place(weaponPen, mesh.fist, barrelAxes, receiverAt, support);
    const pin = move(barrelAxes, ELBOW, receiverAt);
    place(weaponPen, mesh.upper, link(visor.shoulder, pin, barrelAxes[0], CANOPY_SCALE), visor.shoulder, weapon);
  }
  return { hull, gun, joint, muzzle, cradle, elbow, wrist, bent, top, soles, lifts, head, seat, visor };
}

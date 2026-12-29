import { stationGun } from '../mount.ts';
// A vehicle as the rules last posed it: its hull and running gear on the ground, its lamps, the dust it raises, what
// its damage gives off and the wreck it leaves. Any mission's scene draws its vehicles through this.
import type { Gun } from '../../rules/mission.ts';
import { isMastiffArm, type Arms, type RaiderState, type Supplies, type VehicleState } from '../../rules/vehicles.ts';
import { cl, cos, max, min, mix, PI, sin, sm, type V } from '../field/kit.ts';
import { barrelSight, SIGHT_SCALE } from '../field/barrelSight.ts';
import { gauge, SCALE } from '../field/meerkatGauge.ts';
import { barrelStroke } from '../field/meerkatMotion.ts';
import { meerkatSupport, mountMeerkat, type MeerkatRig } from '../field/meerkatRig.ts';
import { wisp } from '../field/paint.ts';
import { frontLock, hubs } from '../field/pantherDrive.ts';
import { type Drawer, move, type PantherRig, place } from '../field/pantherRig.ts';
import type { G, Point } from '../render/g.ts';
import type { Brass } from './mastiffBrass.ts';
import { exhaust } from './mastiffJets.ts';
import { mountMastiff } from './mastiffRig.ts';
import { CANOPY_SCALE } from './mastiffSight.ts';
import { sleeve } from './meerkatSleeve.ts';
import { motors } from './motorPool.ts';
import { type Inside, mountPanther, ROOF_BORE, ROOF_JOINT, roofJacket } from './pantherMount.ts';
import { supplyRack } from './supplyRack.ts';
import { shatter } from './wreckFire.ts';

export type Floor = (x: number, z: number) => number;

/** Each faction's paint, over the sand the hulls are made in, and the cold grey of the player's own in the opening. */
const PAINT: Readonly<Partial<Record<Gun, Point>>> = {
  Crimson: [1.3, 0.74, 0.66],
  Jovian: [0.72, 0.98, 1.3],
  Saturnian: [0.8, 1.22, 0.86],
  Dorset: [1.36, 1.14, 0.9],
};
const OURS: Point = [0.98, 1.02, 0.98];
/** What each streams from its aerial. */
const PENNANT: Readonly<Partial<Record<Gun, string>>> = {
  Crimson: '#e24a3e',
  Jovian: '#4c9fe2',
  Saturnian: '#52c48c',
  Dorset: '#e2963a',
};
const SCORCHED: Point = [0.5, 0.42, 0.39];

/** Each gun as it fires: how long its barrel takes to run out again, how big its flash is and how long that shows. */
const FIRES: Readonly<Record<Exclude<Arms, 'rack'>, readonly [runs: number, flash: number, shows: number]>> = {
  machine: [0.078, 1.04, 0.051],
  repeater: [0.164, 1.46, 0.063],
  siege: [0.89, 2.74, 0.092],
  salvo: [0.221, 1.25, 0.068],
  roof: [0.13, 1, 0.075],
  auto: [0.11, 1.5, 0.077],
  cannon: [0.85, 2.6, 0.075],
  launcher: [0.15, 1.4, 0.077],
};
/** How far the Panther's barrels are thrown back, metres. */
const THROWN = 0.069;
/** How far gone a hull is, 0 to 1: what the enemy has shot off it, or how its driver has bent it, the worse. */
export const worn = ({ hp, full, roam }: Pick<VehicleState, 'hp' | 'full' | 'roam'>) =>
  cl(max(1 - hp / full, roam ? roam.sides.reduce((sum, side) => sum + side, 0) / 4 : 0));

/** A place across, up and back from a vehicle's middle, turned with it. */
function beside(car: Pick<VehicleState, 'x' | 'z' | 'yaw'>, across: number, back: number): [number, number] {
  return [car.x + across * cos(car.yaw) - back * sin(car.yaw), car.z + across * sin(car.yaw) + back * cos(car.yaw)];
}

/** The way a front wheel is turned at this speed, as the driveline turns it (`drive.rs`). */
export const lock = (car: Pick<VehicleState, 'steer' | 'speed'>) =>
  (car.steer * 0.48) / (1 + 0.00272 * car.speed * car.speed);

/** The dust a vehicle raises where nothing keeps its tracks (`ruts.ts`). */
export function dust(g: G, car: VehicleState, t: number, floor: Floor) {
  const pace = Math.abs(car.speed);
  const tracks = car.frame === 'meerkat';
  const force = cl((pace - 1.5) / 11) * (tracks ? 1.35 : 1) + 0.9 * car.skid;
  if (force < 0.04) return;
  const [half, tail] = tracks ? [0.86 * SCALE, 1.7 * SCALE] : [1.12, 2.1];
  const n = tracks ? 26 : 22;
  for (let j = 0; j < n; j++) {
    const p = (t * 0.94 + j / n + car.id * 0.37) % 1;
    const side = j % 2 ? 1 : -1;
    // A puff stays where the wheel left it: the vehicle is that much farther on.
    const back = tail + car.speed * p * 0.95;
    const [x, z] = beside(car, side * (half + p * 1.5 + 0.24 * sin(j * 5.1)), back);
    const w = (0.5 + p * 1.9) * force * sm((1 - p) * 2.1);
    if (w < 0.05) continue;
    g.sprite(wisp(5), x, floor(x, z) + 0.03 + p * 0.4, z, w * 1.6, w * 0.62);
  }
}

/** What a beaten hull gives off before it goes: thin smoke at first, then black smoke and flame from its deck. */
function ailing(g: G, car: VehicleState, deck: Point, t: number, steady: boolean) {
  // A bent side smokes where it is bent (`ruts.ts`).
  const hurt = 1 - car.hp / car.full;
  if (hurt < 0.34) return;
  const heavy = sm((hurt - 0.34) / 0.5);
  for (let j = 0; j < 9; j++) {
    const p = (t * 0.7 + j / 9) % 1;
    const back = car.speed * p * 0.62;
    const [dx, dz] = [-sin(car.yaw) * back, cos(car.yaw) * back];
    const r = mix(0.5, 1.7, heavy) * (0.4 + 1.5 * p) * sm((1 - p) * 2.6);
    const rise = p * mix(1.6, 3.4, heavy);
    g.sprite(wisp(heavy > 0.45 ? 4 : 1), deck[0] + dx + 0.3 * sin(j * 2.4), deck[1] + rise, deck[2] + dz, r * 1.2, r);
  }
  if (heavy < 0.5) return;
  for (let i = 0; i < 4; i++) {
    const p = (t * 1.9 + i * 0.27) % 1;
    const r = (1 - p) * 0.5 * heavy;
    const [x, z] = [deck[0] + 0.42 * sin(i * 2.4) - sin(car.yaw) * p * 0.7, deck[2] + 0.42 * cos(i * 2.4)];
    g.tri([x - r * 0.4, deck[1], z], [x + r * 0.4, deck[1], z + 0.1], [x, deck[1] + 0.3 + p * 1.2, z], '#ffb04a');
    g.glow(x, deck[1] + 0.3 + p * 0.4, z, 1.5 * r, '#ff5924', steady ? 0.4 : 0.9);
  }
}

/** A whip aerial with its faction's pennant on it, streaming with the speed. */
function pennant(g: G, foot: Point, car: VehicleState, side: Gun, t: number, steady: boolean) {
  const lean = cl(Math.abs(car.speed) / 20) * 0.5;
  const top: V = [foot[0] - sin(car.yaw) * lean, foot[1] + 1.75, foot[2] + cos(car.yaw) * lean];
  g.rod(foot, top, 0.018, '#221d1b', 4);
  const hue = PENNANT[side] ?? '#8a949b';
  let last: readonly [V, V] = [
    [top[0], top[1], top[2]],
    [top[0], top[1] - 0.42, top[2]],
  ];
  for (let i = 1; i <= 4; i++) {
    const wave = steady ? 0 : sin(t * 13 - i * 1.4 + car.id) * 0.09 * i;
    const x = top[0] - sin(car.yaw) * 0.3 * i + cos(car.yaw) * wave,
      z = top[2] + cos(car.yaw) * 0.3 * i + sin(car.yaw) * wave;
    const [high, low] = [top[1] - i * 0.03, top[1] - 0.42 + i * 0.068];
    const next: readonly [V, V] = [
      [x, high, z],
      [x, low, z],
    ];
    g.quad(last[0], next[0], next[1], last[1], i === 2 ? '#2a2224' : hue);
    last = next;
  }
}

/** A round leaving the barrel: seconds since it did, and how big a gun. */
function flash(g: G, at: Point, way: Point, age: number, size: number, steady: boolean, shows = 0.075) {
  if (age < 0 || age > shows) return;
  const e = 1 - age / shows;
  const tip = (d: number, u: number): V => [at[0] + way[0] * d, at[1] + way[1] * d + u, at[2] + way[2] * d];
  g.glow(...tip(0.2 * size, 0), 1.5 * size * e, '#ffb863', steady ? 0.7 : 1.7);
  g.glow(...tip(0.1 * size, 0), 0.6 * size * e, '#fff1c9', steady ? 0.8 : 2);
  if (steady) return;
  g.tri(tip(0, 0.09 * size), tip(0, -0.09 * size), tip(1.3 * size * e, 0), '#ffe3a0');
  g.tri(tip(0.2 * size, 0.4 * size * e), tip(0.1 * size, 0), tip(0.45 * size, 0), '#ffa94d');
  g.tri(tip(0.2 * size, -0.36 * size * e), tip(0.1 * size, 0), tip(0.45 * size, 0), '#ffa94d');
}

/** A colour in place of its side's, and whether it is the enemy's where its side does not say so: an enemy's lamps burn
 *  amber and the eye of its gun red. */
export interface Look {
  /** The scene supplies a depth-tested plume and flash for this wreck. */
  readonly sceneFire?: boolean;
  /** The field already displays the wreck's persistent smoke screen. */
  readonly sceneSmoke?: boolean;
  readonly coat?: Point;
  readonly foe?: boolean;
  readonly brass?: Brass;
  /** The drop frame is carrying the vehicle. None of its running gear is on the ground yet. */
  readonly suspended?: boolean;
  /** Seconds since a walker's soles first touched the ground. */
  readonly landed?: number | undefined;
  /** How far open the hatch is, and the place a Meerkat's sight head looks at. */
  readonly lid?: number | undefined;
  readonly sight?: Point | undefined;
  /** What shows through a Panther's windows until it is wrecked. */
  readonly inside?: Inside | undefined;
  /** An alternate rig for distant armour or a standalone survey without a motor pool. */
  readonly panther?: PantherRig;
  readonly meerkat?: MeerkatRig;
  /** What one has before anyone can drive it, and the supplies on its rack. */
  readonly arms?: Arms;
  readonly supplies?: Supplies | undefined;
}

// Keep the exact gun transform for tracers and impact lighting. The sight already shows
// its housing, so the exterior meshes and the lights on that housing must stay out of its view.
const poseOnly: Drawer = { model: () => {}, quad: () => {} };

/** Draws one vehicle at the mission's time `t` over `floor`. A raider also shows what it is about to do. */
export function drawVehicle(
  g: G,
  car: VehicleState,
  t: number,
  steady: boolean,
  floor: Floor,
  raider?: Pick<RaiderState, 'duty' | 'charge' | 'wheel'>,
  { coat, foe = car.side !== null, lid, sight, inside, ...bare }: Look = {},
) {
  const dead = car.wrecked !== null;
  const atGun = !dead && !bare.suspended && g.cam?.gunner === car.id;
  const pen = atGun ? poseOnly : g;
  const age = dead ? t - car.wrecked : -1;
  const lit = car.struck !== null && !dead ? 0.55 * cl(1 - (t - car.struck) / 0.11) : 0;
  const { roam } = car;
  const clean = coat ?? (car.side && PAINT[car.side]) ?? OURS;
  // A beaten hull is blackened as far as it is beaten, so a repair can be seen to clean it.
  const burnt = dead ? sm(age * 3) : 0.5 * cl(1 - car.hp / car.full);
  const tint = clean.map((v, i) => mix(v, SCORCHED[i]!, burnt) * (1 + lit)) as unknown as Point;
  /** How much of a lamp still burns, by how hard its end was hit and what it takes to break it. */
  const burns = (end: 0 | 2, breaks: number) => 1 - sm(((roam?.sides[end] ?? 0) - breaks + 0.06) / 0.1);
  const shot = car.turret.fired === null ? 9 : t - car.turret.fired;
  const warm = raider?.duty === 'warn' ? raider.charge : raider?.duty === 'fire' ? 1 : 0;
  const fitted = bare.arms ?? stationGun(car);
  // Only the three tank guns fit. Use the same fallback for the barrel, recoil and muzzle flash.
  const tankGun = fitted === 'auto' || fitted === 'launcher' ? fitted : 'cannon';
  const arms = car.frame === 'meerkat' ? tankGun : fitted;
  const supplies = arms === 'rack' ? (roam?.supplies ?? car.supplies ?? bare.supplies ?? ([0, 0] as const)) : undefined;
  const [runs, blast, shows] = FIRES[arms === 'rack' ? 'roof' : arms];
  if (car.frame === 'mastiff') {
    const fine = Math.hypot(g.cam.x - car.x, g.cam.y - car.y, g.cam.z - car.z) < 55;
    const punch = arms === 'siege' ? 0.052 : arms === 'salvo' ? 0.034 : 0.016;
    const kick = dead || shot < 0 ? 0 : shot < punch ? shot / punch : sm(1 - (shot - punch) / (runs - punch));
    const mount = mountMastiff(pen, car, floor, {
      tint,
      age,
      kick,
      lid: lid ?? 0,
      landed: bare.landed,
      airborne: !!bare.suspended,
      pilot: atGun ? g : undefined,
      arms: isMastiffArm(arms) ? arms : 'machine',
      shot,
      fine,
    });
    const { top, soles, lifts, visor } = mount;
    const { gun, muzzle, cradle } = visor ?? mount;
    const sizeOf = visor ? CANOPY_SCALE : 1;
    if (!atGun && !bare.suspended && fine) {
      const y = floor(car.x, car.z);
      const high = cl((car.y - y) / 6);
      g.contact(
        car.x,
        y + 0.025,
        car.z,
        2.17 + high,
        1.65 + high,
        0.45 - 0.36 * high,
        undefined,
        (x, z) => floor(x, z) - y,
      );
      if (roam?.contact ?? 1)
        soles.forEach(([x, base, z], i) => {
          const weight = 1 - sm(lifts[i]! / 0.52);
          if (weight > 0.02) g.contact(x, base + 0.018, z, 0.62, 0.91, 0.74 * weight);
        });
    }
    if (dead) {
      shatter(g, [car.x, car.y, car.z], car.id, age, t, steady, floor, bare.sceneFire, bare.sceneSmoke);
      return mount;
    }
    const way: Point = [-gun[2][0] / sizeOf, -gun[2][1] / sizeOf, -gun[2][2] / sizeOf];
    if (fine && !steady && car.turret.fired !== null && (arms === 'machine' || arms === 'repeater'))
      bare.brass?.eject(car.id, car.turret.fired, t, visor ?? mount, arms === 'repeater', sizeOf);
    // This muzzle is only a few metres from the pilot. Keep the burst clear of the reticle.
    flash(g, muzzle, way, shot, atGun ? min(0.53, blast * 0.29) * sizeOf : blast, steady, shows);
    const heat = sm((car.turret.heat - 0.23) / 0.77);
    if (fine && arms !== 'machine') {
      // Hot vapour escapes outboard. Keep the sightline clear inside the canopy.
      const steam = arms === 'siege' ? sm((shot - 0.11) / 0.08) * sm((0.87 - shot) / 0.43) : car.turret.locked ? 1 : 0;
      if (steam > 0 && !steady) {
        for (let j = 0; j < 4; j++) {
          const p = (t * 1.87 + j / 4) % 1;
          const port = move(gun, [0.335 + p * 0.54, 0.226 + p * p * 0.68, -0.976 + p * 0.321], cradle);
          const size = sizeOf * steam * (0.16 + p * 0.28) * sm((1 - p) * 3);
          g.sprite(wisp(3), ...port, size, size * 0.78);
        }
      }
      if (atGun && heat > 0)
        g.glow(...move(gun, [0.184, 0.173, -1.474], cradle), 0.29 * sizeOf, '#ff6d23', heat * 0.45);
    }
    if (atGun) return mount;
    if (!bare.suspended) ailing(g, car, top(0, 1.8, 0.76), t, steady);
    if (fine && heat > 0) {
      for (const d of [1.51, 1.68, 1.86]) g.glow(...move(gun, [0, 0, -d], cradle), 0.43, '#ff5217', heat);
      if (car.turret.locked)
        for (let j = 0; j < 6; j++) {
          const p = (t * 1.79 + j / 6) % 1;
          const vent = top(j % 2 ? 0.62 : -0.62, 1.61 + p * 1.41, 1.22 + p * 0.38);
          g.sprite(wisp(3), ...vent, 0.41 + p, 0.37 + p);
        }
    }
    if (car.running) {
      exhaust(g, car, mount, t, steady, fine);
      g.glow(...top(-0.108, 1.77, -1.077), 0.64, foe ? '#ffb45c' : '#66e8ff', 0.84 * burns(0, 0.75));
      g.glow(...top(0.26, 1.77, -1.108), 0.36, foe ? '#ff893e' : '#a4fbff', 1.25 * burns(0, 0.51));
      if (foe && warm > 0) g.glow(...top(0.26, 1.77, -1.12), 0.75 + warm, '#ff3928', warm);
      for (const side of [-1, 1])
        g.glow(...top(side * 0.83, 1.71, 1.53), 0.57 + heat * 0.27, '#ff491b', (0.37 + heat) * burns(2, 0.84));
    }
    return mount;
  }
  if (car.frame === 'meerkat') {
    const mount = mountMeerkat(
      pen,
      bare.meerkat ?? motors.meerkat,
      {
        ...car,
        turret: car.turret.yaw - car.yaw,
        gun: car.turret.pitch,
        kick: dead ? 0 : barrelStroke(shot, runs),
        arms: tankGun,
        ...(!dead && (bare.suspended ? { down: 0 } : meerkatSupport(car, floor))),
        wear: roam,
        tint,
        lid,
        sight,
        wrecked: dead,
      },
      atGun ? g : undefined,
    );
    // The sleeve shares every millimetre of the sliding tube in either view.
    const tube = mount.sight ?? mount;
    if (mount.sight || (g.cam && Math.hypot(g.cam.x - car.x, g.cam.y - car.y, g.cam.z - car.z) < 28))
      place(g, sleeve(mount.arms), tube.gun, tube.slide, tint, gauge.joint);
    if (mount.sight) {
      flash(g, mount.sight.muzzle, mount.sight.way, shot, blast * 0.1 * SIGHT_SCALE, steady, shows);
      return mount;
    }
    if (dead) {
      shatter(g, [car.x, car.y, car.z], car.id, age, t, steady, floor, bare.sceneFire, bare.sceneSmoke);
      return mount;
    }
    const way: Point = [-mount.gun[2][0], -mount.gun[2][1], -mount.gun[2][2]];
    flash(g, mount.muzzle, way, shot, blast, steady, shows);
    if (!roam) dust(g, car, t, floor);
    ailing(g, car, mount.hull(0, 1.32, 1.1), t, steady);
    if (car.running)
      for (const s of [-1, 1]) {
        g.glow(...mount.hull(0.74 * s, 0.86, -1.72), 0.9 * SCALE, foe ? '#ffb45c' : '#cfe6ee', 0.9 * burns(0, 0.65));
        g.glow(...mount.hull(0.8 * s, 0.8, 1.72), 0.4 * SCALE, '#ff2d15', (0.6 + car.braking) * burns(2, 0.65));
      }
    const eye = move(mount.gun, [0.3, 0.16, -0.3], mount.joint);
    if (warm > 0) {
      g.glow(...eye, (0.5 + 1.4 * warm) * SCALE, '#ff4326', 0.8 + 1.4 * warm);
      g.glow(...mount.muzzle, (0.3 + 1.1 * warm) * SCALE, '#ffb04e', warm * (steady ? 0.9 : 1.2 + 0.4 * sin(t * 40)));
    } else g.glow(...eye, 0.42 * SCALE, foe ? '#ff532a' : '#7fe8dc', 0.9);
    if (raider?.duty === 'open') {
      // The breech stands open behind the mantlet, still hot, with its gas pouring out.
      const beat = steady ? 0.8 : 0.7 + 0.3 * sin(t * 17);
      for (const s of [-1, 1]) {
        const vent = move(mount.gun, [0.36 * s, 0.16, 0.06], mount.joint);
        g.glow(...vent, 1.25 * SCALE, '#ff8a2c', 1.5 * beat);
        g.glow(...vent, 0.5 * SCALE, '#fff0b8', 1.7 * beat);
        for (let j = 0; j < 4; j++) {
          const p = (t * 1.7 + j / 4 + (s > 0 ? 0.12 : 0)) % 1;
          const w = (0.24 + p * 0.9) * SCALE * sm((1 - p) * 3);
          g.sprite(wisp(3), vent[0] + s * p * 0.5 * cos(car.yaw), vent[1] + p * 1.3, vent[2], w * 1.2, w);
        }
      }
    }
    return mount;
  }
  const settle = dead ? sm(age / 0.6) : 0;
  const hop = dead ? 0.3 * sin(min(PI, age * 8)) * Math.exp(-age * 2) : 0;
  const turn = lock(car);
  const lifted = bare.suspended || roam?.tipped || roam?.tumbles || roam?.contact === 0;
  const stroke = !dead && shot >= 0 ? THROWN * sm(1 - shot / runs) : 0;
  const kick = roam ? stroke : 0;
  const rig = bare.panther ?? motors.panther;
  const mount = mountPanther(
    pen,
    rig,
    {
      x: car.x,
      y: car.y + hop - 0.11 * settle,
      z: car.z,
      yaw: car.yaw,
      pitch: car.pitch - (dead ? 0.03 * settle : 0),
      roll: car.roll + (dead ? (car.id % 2 ? 0.06 : -0.06) * settle : 0),
      gunYaw: car.turret.yaw - car.yaw + (dead ? (car.id % 2 ? 1 : -0.8) * sm(age / 0.8) : 0),
      gunPitch: mix(car.turret.pitch, car.id % 2 ? 0.5 : -0.12, settle),
      kick,
      sag: 0.16 * settle,
      loose: dead,
      down: dead ? undefined : lifted ? 0 : roam?.down,
      tint,
      ...(roam && { wear: roam }),
      inside: dead || atGun ? undefined : inside,
      rack: supplies && supplyRack(rig.hull.texture, ...supplies),
    },
    (i) => {
      const [, u, w] = hubs[i]!;
      const [x, z] = beside(car, u, w);
      const lift = bare.suspended ? 0 : dead ? undefined : roam?.springs[i];
      const lost = w < 0 && Math.sign(u) === raider?.wheel;
      return { x, z, lost, steer: w < 0 ? frontLock(turn, u) : 0, travel: -(u < 0 ? car.left : car.right), lift };
    },
    floor,
  );
  if (dead) {
    shatter(g, [car.x, car.y, car.z], car.id, age, t, steady, floor, bare.sceneFire, bare.sceneSmoke);
    return { ...mount, muzzle: mount.joint };
  }
  const barrel = (ahead: number) => move(mount.gun, [0, 0, kick - ahead], mount.joint);
  const muzzle = barrel(ROOF_BORE);
  if (atGun) {
    if (supplies) return { ...mount, muzzle };
    // The roof gun cycles in the gunner’s sight independently of the exterior hull.
    const view = barrelSight(g.cam, 'roof', mount.gun, ROOF_BORE, stroke);
    place(g, rig.barrel, view.gun, view.slide, tint, ROOF_JOINT);
    place(g, roofJacket(rig.barrel.texture), view.gun, view.slide, tint, ROOF_JOINT);
    flash(g, view.muzzle, view.way, shot, 0.22 * SIGHT_SCALE, steady, shows);
    return { ...mount, muzzle, traceFrom: view.muzzle };
  }
  const way: Point = [-mount.gun[2][0], -mount.gun[2][1], -mount.gun[2][2]];
  if (!supplies) flash(g, muzzle, way, shot, foe ? 1 : 0.55, steady);
  if (!roam) dust(g, car, t, floor);
  ailing(g, car, mount.hull(0, 1.72, 1.9), t, steady);
  if (car.side) pennant(g, mount.hull(-0.98, 1.86, 2.1), car, car.side, t, steady);
  if (car.running) {
    const beam = foe ? '#ffc073' : '#cfe6ee';
    // Whoever takes from the rack stands between its tail lamps, so at a stand its brakes do not light them.
    const brakes = supplies && Math.abs(car.speed) < 0.5 ? 0 : car.braking;
    for (const s of [-1, 1]) {
      const head = mount.hull(0.953 * s, 1.14, -2.676);
      const [lamp, tail] = [burns(0, s > 0 ? 0.34 : 0.58), burns(2, s > 0 ? 0.52 : 0.28)];
      g.glow(...head, 1.3, beam, (foe ? 0.95 : 0.5) * lamp);
      g.glow(...head, 0.5, foe ? '#ffe2ac' : '#ffffff', (foe ? 1.14 : 0.8) * lamp);
      g.glow(...mount.hull(0.927 * s, 1.184, 2.535), 0.62 + brakes * 0.7, '#ff2d15', (0.6 + brakes) * tail);
    }
  }
  if (supplies) return { ...mount, muzzle };
  if (foe) {
    const eye = move(mount.gun, [0.19, 0.12, -0.52], mount.joint);
    g.glow(...eye, 0.7 + 1.5 * warm, '#ff4326', 1 + 1.3 * warm);
    if (warm > 0) g.glow(...muzzle, 0.2 + 0.7 * warm, '#ffc06a', warm * 1.3);
  } else if (car.turret.heat > 0.3) {
    // The player's own barrels glow as they near their limit.
    const heat = cl((car.turret.heat - 0.3) / 0.7);
    for (const d of [0.5, 0.95, ROOF_BORE])
      g.glow(...barrel(d), 0.26 + 0.2 * heat, '#ff6a2c', heat * max(0.35, d / ROOF_BORE));
  }
  return { ...mount, muzzle };
}

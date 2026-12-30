// Every faction's soldiers on their feet: six looks over three rifles, and the Honorblade. Animation clocks follow the
// rifle and distance travelled in the room, so a dropped render frame cannot restart a shot.
import { scavenged } from './scavenger.ts';
import type { Army } from '../../rules/enemies.ts';
import { accents } from '../arms/bladeAtlas.ts';
import { frameAt } from '../crew/combat.ts';
import { inflated } from '../fetch.ts';
import { barrelPoint, facing, lightYaw, sideFrom } from '../field/fronts.ts';
import { lerpPoint } from '../field/kit.ts';
import type { G, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { beneath, footed, rising } from '../scene/level.ts';
import { ahead, aimLine, along, delta, type AimInk } from '../scene/ribbon.ts';
import { clamp, cos, ease, enemySize, hypot, pi, sin } from '../scene/shared.ts';
import type { Cut } from '../scene/trauma.ts';
import { scarred } from './blood.ts';
import { drillPixels, drillPose, drillHeading, type Drill } from './assaultDrill.ts';
import { Cels } from './cels.ts';
import { issues, rifleTravel, STRIKE, swing } from './soldierIssue.ts';
import { LOOKS, soldierLook } from './soldierLooks.ts';
import { Spans } from './spans.ts';

/** The clips of a look, in the pack's order. */
const frames = { Walk: 12, Sprint: 16, Idle: 24, Raise: 12, AimFire: 10, Reload: 36, Blade: 12 } as const;
type Clip = keyof typeof frames;
type Pose = readonly [Clip, number];
type Rifle = NonNullable<Host['rifle']>;
const unit = enemySize.soldier / 60;
const width = 96,
  height = 80,
  pivot = 72;
const starts = {} as Record<Clip, number>;
let each = 0;
for (const clip of Object.keys(frames) as Clip[]) {
  starts[clip] = each;
  each += frames[clip];
}
/** Each army asked for, with its cells once they are in. One let go while they load takes them with it. */
const sheets: Partial<Record<Army, { cells?: Spans }>> = {};
// The largest crowd is a Total War's: at most 171 cells at once, measured at Battle Reef from over a post. A look round
// it asks for some 1,900 in all: with 384 kept, 15 were painted again a frame, and with these 5.
const cels = new Cels<undefined>(width, height, 1024);

export async function loadSoldiers(army: Army = 'Dorset') {
  const name = army.toLowerCase() as Lowercase<Army>,
    sheet = (sheets[army] ??= {});
  sheet.cells ??= new Spans(await inflated(`mission/soldiers/${name}`), LOOKS * each * 8);
}
export const dropSoldiers = (army: Army) => delete sheets[army];

/** Whose look a soldier has: his army's, or Dorset's, which are always there, until his own are loaded. */
const dressed = (army: Army): Army => (sheets[army]?.cells ? army : 'Dorset');

const cellOf = (look: number, [clip, frame]: Pose, dir: number) => (look * each + starts[clip] + frame) * 8 + dir;

/** Where the barrel's mouth, or the blade's tip, is painted in a cell. */
export type Socket = (cell: number, army: Army) => readonly [number, number];
const painted: Socket = (cell, army) => {
  const { extra } = sheets[army]!.cells!;
  return [extra[2 * cell]!, extra[2 * cell + 1]!];
};

export function soldierDirection(camera: number, yaw: number) {
  return facing(sin(yaw), -cos(yaw), camera);
}

// The room parks the guards for the six-second airlock shot. Run their
// approach backwards from those exact marks so the handoff needs no warp.
// The outer file stays clear of the relay barricades as the inner file fans in.
export function patrolApproach(guard: Pick<Host, 'x' | 'z' | 'id'>, age: number) {
  const { x, z, id } = guard;
  const remaining = 3.42 + ((id * 7) % 10) * 0.24 - age;
  if (remaining <= -0.32) return;
  const turn = Math.abs(x) < 18 ? (Math.sign(x) * pi) / 4 : 0;
  // Brake on the last planted step. Sample the walk by metres, including
  // the slow final half step, and turn towards the lock only at rest.
  const brake = 0.36;
  const travel = remaining > brake ? remaining - brake / 2 : clamp(remaining / brake) ** 2 * (brake / 2);
  const cycles = travel / 0.96;
  const distance = cycles * 36 * unit;
  return {
    x: x + distance * sin(turn),
    z: z - distance * cos(turn),
    yaw: pi + turn * ease(1 + remaining / 0.32),
    frame: remaining > 0 ? (12 - (Math.ceil(cycles * 12) % 12)) % 12 : null,
  };
}

// Actual stride lengths from the sheets: 36 pixels for a walk, 80 for a sprint.
// Walking wounded, the leg on the injured side spends less time accepting weight.
function stride(distance: number, limp: boolean, id: number): Pose {
  const cycle = (distance / ((limp ? 36 : 80) * unit) + id * 0.317) % 1;
  if (!limp) return ['Sprint', Math.floor(cycle * 16)];
  const phase = cycle + sin(2 * pi * cycle) * 0.05 * (id & 1 ? 1 : -1);
  return ['Walk', Math.floor(phase * 12)];
}

export function soldierPose(e: Host, gun: Rifle, t: number): Pose {
  // The sheets have no climb. His legs drive him up at a run, one stride to a pull.
  if (e.climb) return ['Sprint', Math.floor(e.climb.at * 15.9)];
  if (e.hp > 0 && e.assault) return drillPose(e.assault, e.x, e.z).pose;
  // The simulation releases the feet after the burst's 140 ms recoil hold.
  if (e.status === 'walk') return stride(gun.step ?? 0, !!e.limp, e.id);
  if (gun.blade) return ['Blade', frameAt(swing, e.age * 1000)];
  const sheet = issues[gun.class];
  const { ready, shot, magazine } = sheet;
  const { interval, reload } = gun.drill ?? sheet;
  // His hands are at work, as they are on a magazine.
  if (e.tends) return ['Reload', 6 + (Math.floor(t * 9) % 10)];
  if (gun.reloading && e.cool <= reload + 1e-6) {
    const elapsed = (reload - e.cool) * 1000;
    return ['Reload', frameAt(magazine, gun.drill ? elapsed * (sheet.reload / reload) : elapsed)];
  }
  // The native trigger and eject events are on cel 1. Its 20 ms preparatory
  // pose belongs before the room releases the shot, including each follow-up.
  if (!gun.suppressed) {
    const trigger = ready + (gun.burst ?? 0) * interval;
    if (e.status === 'attack' && (e.wind || e.dealt) && (trigger - e.age) * 1000 <= shot[0]! + 1e-6)
      return ['AimFire', 0];
    const fired = gun.fired === null ? Infinity : (t - gun.fired) * 1000;
    const age = fired + shot[0]!;
    const lower = Math.floor((age - shot.reduce((sum, ms) => sum + ms, 0) + 1e-6) / 20);
    if (fired >= 0 && lower < 0) return ['AimFire', frameAt(shot, age)];
    if (e.status === 'attack') return ['Raise', Math.min(11, Math.floor(e.age * 50 + 1e-6))];
    // The authored Lower strip is Raise in reverse, including its ADS hold.
    if (lower >= 0 && lower < frames.Raise) return ['Raise', frames.Raise - 1 - lower];
  }
  return ['Idle', Math.floor((t + e.id * 0.179) / 0.08) % 24];
}

/** How far a soldier's contact shadow reaches either side of his boots, metres. */
const foot = 21 * unit;

/** Draws a soldier standing on `ground`, or on ground that `rise`s from it, and gives the cell he shows. */
function body(
  g: G,
  pos: Point,
  [army, look]: readonly [Army, number],
  pose: Pose,
  heading: number,
  ground: number,
  rise?: (x: number, z: number) => number,
  sites?: Cut[],
  t = 0,
  drill?: Drill,
  faded = false,
) {
  const [x, y, z] = pos;
  const painted = (cell: number) => {
    const sheet = sheets[army]!.cells!;
    const key = `${faded ? 'stray' : ''}${army}${cell}`;
    if (!drill)
      return cels.get(g, key, (pixels) => {
        sheet.copy(cell, pixels);
        if (faded) scavenged(pixels);
      }).ink;
    const dir = cell % 8;
    const legs = drill.legs ? cellOf(look, drill.legs, dir) : cell;
    const duck = Math.round(drill.duck * 60),
      tuck = Math.round(drill.tuck * 20);
    return cels.get(g, `${key}/${legs}/${duck}/${tuck}`, (pixels) => {
      drillPixels(pixels, sheet, cell, legs, dir, duck / 60, tuck / 20);
      if (faded) scavenged(pixels);
    }).ink;
  };
  if (g.casts) {
    // Blood decals never become a second caster. The light sees the same exposure of the clean uniform from its own
    // side.
    const lit = painted(cellOf(look, pose, soldierDirection(lightYaw, heading)));
    g.cast(lit, x, y - (height - pivot) * unit, z, width * unit, height * unit, [0, 0, 1, 1]);
  }
  const cell = cellOf(look, pose, soldierDirection(sideFrom(g.cam, x, z), heading));
  const ink = painted(cell);
  g.contact(x, ground, z, foot, 0.3, 1, [ink, width / 2, pivot], rise);
  const near = sites?.length && hypot(x - g.cam.x, z - g.cam.z) < 20;
  const picture = near ? scarred(g, ink, sites, t, height * unit, (height - pivot) / height, cell) : ink;
  g.sprite(picture, x, y - (height - pivot) * unit, z, width * unit, height * unit, footed(x, z, y + 0.044));
  return cell;
}

// Every shot a soldier takes is announced along its own line, as the Flicker's is: dashes while it follows, whole
// once it will not move. The marksman's is the longest and brightest on the field.
const inks: Readonly<Record<Rifle['class'], AimInk>> = {
  light: { width: 0.003, least: 0.0014, seeking: '#ffb35f', edge: '#d97a35', core: '#ffc98a' },
  heavy: { width: 0.004, least: 0.0021, seeking: '#ff9148', edge: '#d9582a', core: '#ffb877' },
  scout: { width: 0.006, least: 0.0029, seeking: '#ff5a4a', edge: '#ff3b36', core: '#fff0d2' },
};
/** How far past its mark a line runs, so one who has stepped aside still sees it, metres. */
const PAST = 5;

/** The warning before a soldier's shot, held until the last round of the burst has gone. */
export function rifleAim(g: G, from: Point, e: Host, gun: Rifle, t: number, steady: boolean) {
  if (e.status !== 'attack' || gun.blade || gun.suppressed || !(e.wind || e.dealt)) return;
  const way = delta(gun.aim, from),
    reach = hypot(...way);
  if (reach < 0.01) return;
  const shown = ahead(g, from, along(gun.aim, way, PAST / reach));
  if (shown) {
    const [a, b, cut] = shown,
      ink = inks[gun.class];
    // Seen down its own length a line is a point until it comes close, so it leaves the barrel at once.
    const tip = lerpPoint(a, b, e.wind ? ease(gun.charge * 5) : 1);
    aimLine(g, a, tip, ink, gun.locked, cut, steady ? 0 : t * 0.84);
  }
  if (!e.wind) return;
  // The glint on the barrel holds its size at any distance, and swells to the shot.
  const focus = ease(0.25 + gun.charge * 0.75),
    size = 0.2 + reach * (gun.class === 'scout' ? 0.024 : 0.014);
  const { edge, core } = inks[gun.class];
  g.glow(...from, size * (0.6 + 0.6 * focus), edge, focus * (steady ? 0.7 : 1.4));
  g.glow(...from, size * 0.45 * focus, core, steady ? 0.8 : 1.6);
}

// Only the already visible shot can light a nearby body. The last two metres fade the
// source before it leaves the budget so an army firing on the far ridge costs no extra pass.
function muzzleLight(g: G, tip: Point, tint: string, age: number) {
  const d2 = (tip[0] - g.cam.x) ** 2 + (tip[1] - g.cam.y) ** 2 + (tip[2] - g.cam.z) ** 2;
  if (d2 < 144) g.light(...tip, tint, 0.37 * (1 - age / 0.055) ** 2 * clamp((144 - d2) / 44), 3.8, 'muzzle');
}

export function rifleTrail(
  g: G,
  origin: Point,
  end: Point,
  age: number,
  steady: boolean,
  flash = origin,
  ink = '#ffc66d',
) {
  if (age < 0 || age >= 0.19) return;
  if (age < 0.09) g.glow(...flash, steady ? 0.36 : 0.94, '#ffb251', (1 - age / 0.09) * (steady ? 0.48 : 1.35));
  const length = hypot(origin[0] - end[0], origin[1] - end[1], origin[2] - end[2]);
  if (length < 0.02) return;
  if (!steady && age < 0.055) muzzleLight(g, flash, ink, age);
  const travel = rifleTravel(length);
  const from = clamp((age - 0.035) / travel),
    to = clamp(age / travel);
  if (to <= from) return;
  const tip = lerpPoint(origin, end, to);
  const near = hypot(tip[0] - g.cam.x, tip[1] - g.cam.y, tip[2] - g.cam.z);
  const thick = clamp(near * 0.0016, 0.003, 0.022);
  g.rod(lerpPoint(origin, end, from), tip, thick, ink, 3);
  if (!steady && near > 1.2) g.glow(...tip, 0.18, ink, 0.48);
}

/** The colour of each army's rounds in the air: Dorset's burn as they always have, the others' as their guns do. */
export const tracers: Readonly<Record<Army, string>> = { ...accents, Dorset: '#ffc66d' };

export function drawSoldier(
  g: G,
  e: Host,
  gun: Rifle,
  t: number,
  y: number,
  steady: boolean,
  sites?: Cut[],
  patrol?: ReturnType<typeof patrolApproach>,
  socket: Socket = painted,
): Point | undefined {
  const look = soldierLook(e.id, gun),
    army = dressed(gun.faction);
  if (patrol) {
    const pose: Pose = patrol.frame === null ? soldierPose(e, gun, t) : ['Walk', patrol.frame];
    body(g, [patrol.x, y, patrol.z], [army, look], pose, patrol.yaw, 0.018, rising(patrol.x, patrol.z, foot));
    return;
  }
  const recoil = !steady && e.hurt > 0 ? sin(pi * clamp(e.hurt / 0.16)) : 0;
  const yaw = sites?.at(-1)?.yaw ?? g.cam.yaw;
  const pos: Point = [e.x + 0.064 * recoil * sin(yaw), y - 0.065 * recoil, e.z - 0.064 * recoil * cos(yaw)];
  const attack = e.hp > 0 && !e.climb ? e.assault : undefined;
  const drill = attack && drillPose(attack, e.x, e.z);
  const pose = drill?.pose ?? soldierPose(e, gun, t);
  const moving = pose[0] === 'Walk' || pose[0] === 'Sprint';
  const heading =
    drill && attack
      ? drillHeading(attack, e.x, e.z) + drill.turn
      : (e.climb?.yaw ?? (moving ? (gun.heading ?? gun.facing) : gun.facing));
  const [ground, rise] = beneath(e.x, y, e.z, foot);
  const cell = body(g, pos, [army, look], pose, heading, ground, rise, sites, t, drill, gun.straggler);
  const tip = barrelPoint(pos, g.cam.yaw, unit, socket(cell, army));
  if (drill) return [tip[0], tip[1] - unit * Math.round(drill.duck * 60), tip[2]];
  if (gun.blade) {
    // The raised blade lights as the blow comes on, and its edge flares as he commits.
    const warn = e.status === 'attack' && e.age < STRIKE ? ease(e.age / STRIKE) : 0;
    if (warn > 0) g.glow(...tip, 0.16 + 0.3 * warn, accents[army], warn * (steady ? 0.42 : 0.95));
    return;
  }
  // Conquest draws the flight independently of this body, even if the shooter is behind us or has fallen.
  if (gun.launch && gun.fired !== null) {
    const age = t - gun.fired;
    if (age >= 0 && age < 0.08 && pose[0] === 'AimFire') {
      const light = (1 - age / 0.08) * (steady ? 0.44 : 1);
      const size = !gun.drill ? 0.82 : gun.class === 'scout' ? 1.12 : gun.class === 'heavy' ? 0.92 : 0.73;
      g.glow(...tip, steady ? 0.34 : size, tracers[gun.faction], light * 1.5);
      if (!steady) {
        g.glow(...tip, 0.22, '#fff6d7', light * 1.9);
        if (age < 0.055) muzzleLight(g, tip, tracers[gun.faction], age);
      }
    }
  } else if (gun.fired !== null && t - gun.fired < 0.19) {
    // The feet can change course 140 ms after discharge, while the tracer
    // is still in flight. Its launch direction is the room's locked aim.
    const bearing = facing(gun.aim[0] - e.x, gun.aim[2] - e.z, sideFrom(g.cam, e.x, e.z));
    const origin = barrelPoint([e.x, y, e.z], g.cam.yaw, unit, socket(cellOf(look, ['AimFire', 1], bearing), army));
    const flash = pose[0] === 'AimFire' && t - gun.fired < 0.09 ? tip : origin;
    rifleTrail(g, origin, gun.tracer, t - gun.fired, steady, flash, tracers[army]);
  }
  if (pose[0] === 'Raise' || pose[0] === 'AimFire') rifleAim(g, tip, e, gun, t, steady);
  return undefined;
}

// Two patrols screen the relay approaches in the opening aerial shot.
export function surveySoldier(g: G, x: number, y: number, z: number, yaw: number, t: number, id: number) {
  const frame = Math.floor((t + id * 0.13) / 0.08) % 12;
  body(g, [x, y, z], ['Dorset', soldierLook(id)], ['Walk', frame], yaw, y);
}

/** Reserve sections seen beyond the fully simulated line. Their men use the very same
 * poses, colours and footprint as when the room hands them off to an individual rifle. */
export function reservist(
  g: G,
  at: Point,
  army: Army,
  yaw: number,
  id: number,
  t: number,
  walking: boolean,
  shot: number,
) {
  const uniform = dressed(army);
  if (!sheets[uniform]?.cells) return false;
  const phase = t + id * 0.13;
  const pose: Pose =
    shot >= 0 && shot < 0.21
      ? ['AimFire', Math.min(9, Math.floor(shot * 46))]
      : walking
        ? stride(phase * 3.9, false, id)
        : ['Idle', Math.floor(phase / 0.08) % 24];
  body(g, at, [uniform, soldierLook(id)], pose, yaw, at[1]);
  return true;
}

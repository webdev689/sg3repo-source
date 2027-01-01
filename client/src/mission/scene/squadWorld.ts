// The player's squad where they are on a mission's ground: on their feet, on one knee over somebody, on the ground
// themselves, and in one another's arms, with what they fire. The rules say where each is and what they do.
import { memberIdentity } from '../../platform/uniformIdentity.ts';
import type { Squadmate } from '../../rules/squad.ts';
import { actor } from '../crew/body.ts';
import { rig } from '../crew/atlas.ts';
import { fieldActor, socketPoint } from '../crew/fieldPlayer.ts';
import type { FieldCell } from '../crew/fieldAtlas.ts';
import { barrelWay, Rotor } from '../crew/ordnanceView.ts';
import type { Nozzle } from '../ordnance/stream.ts';
import { plantedFeet, scale } from '../crew/fieldPose.ts';
import { height, pivot, width } from '../crew/native.ts';
import { recovery } from '../crew/recovery.ts';
import { carryPose, drawPair, pronePose } from '../crew/rescueCarry.ts';
import { sideFrom } from '../field/fronts.ts';
import { rifleTrail } from '../hostiles/soldier.ts';
import type { Treatment } from '../recovery.ts';
import type { Picture } from '../render/g.ts';
import type { Look, Run } from '../run.ts';
import { carries, type Carry } from '../squad.ts';
import { g, outsideView, prefs, run } from './frame.ts';
import { beneath, boots, floorUnder, footed, groundDig, relief } from './level.ts';
import { clamp, ease, max } from './shared.ts';

/** The seconds one of them takes to go down, and to get up again: the rules keep them where they are meanwhile. */
const falls = 0.55;
const rises = 0.85;
/** Under this much of the way up they lie. The wake-up takes them from the ground to their feet from there. */
const flat = 0.16;
const upright = 1.94;
const sole = 21 * scale;
/** The squad's rounds are cold light: what comes the other way burns amber. */
const tracer = '#a9efe4';

/** One soldier's own pictures, and when they last went down or got up. */
class Figure {
  readonly rotor = new Rotor();
  cell: FieldCell | undefined;
  readonly stands = fieldActor((cell) => {
    this.cell = cell;
  });
  private readonly lies = actor();
  private shown = '';
  private risingPicture: Picture | undefined;
  private wearer = '';
  private down = false;
  private turned = -Infinity;
  private seen = -Infinity;

  hidden() {
    this.seen = -Infinity;
  }

  /** How far they are up, 0 on the ground and 1 on their feet. */
  up(wearer: string, down: boolean, t: number, steady: boolean) {
    if (this.wearer !== wearer || t < this.seen || this.seen < t - 1 || steady)
      [this.down, this.turned] = [down, -Infinity];
    this.wearer = wearer;
    this.seen = t;
    if (down !== this.down) [this.down, this.turned] = [down, t];
    const f = clamp((t - this.turned) / (down ? falls : rises));
    return down ? 1 - ease(f) : ease(f);
  }

  /** Their picture on the way to the ground, or from it. */
  rising(look: Look, up: number) {
    // The wake-up was drawn at 16 frames a second.
    const at = Math.round(((up - flat) / (1 - flat)) * upright * 16) / 16;
    const key = JSON.stringify([look, at]);
    if (this.risingPicture && key === this.shown) return this.risingPicture;
    const picture = this.lies(look, 'idle', 0, 0, recovery(rig.bones.idle[0]![0]!, at));
    this.risingPicture = picture;
    g.dirty(picture);
    this.shown = key;
    return picture;
  }
}
const figures = new Map<number, Figure>();
function figureOf(slot: number) {
  let figure = figures.get(slot);
  if (!figure) figures.set(slot, (figure = new Figure()));
  return figure;
}

const lookOf = (slot: number) => {
  const member = run.members?.[slot] ?? (slot === run.squad?.me ? run.profile.pilot : undefined);
  return member && memberIdentity(member).look;
};

/** How high somebody's boots are, on the floor that they themselves are on: a house's, a bridge's or the ground. */
const feetOf = ({ x, z, motion }: Pick<Run['p'], 'x' | 'z' | 'motion'>) =>
  boots({ x, z, lift: motion?.height ?? -Infinity });

/** A picture of the crew's rig with its boots at `x`, `base`, `z`, and the dark under them on what is at `floor`. */
function place(picture: Picture, x: number, base: number, z: number, afoot: boolean, floor = base) {
  const fine = picture.width / width;
  const wide = width * scale,
    tall = height * scale,
    y = base + (pivot[1] - height + 1) * scale;
  const [ground, rise] = beneath(x, floor, z, afoot ? sole : 0.54);
  if (afoot) g.contact(x, ground, z, sole, 0.29, 1, [picture, pivot[0] * fine, pivot[1] * fine], rise);
  else g.contact(x, ground, z, 0.54, 0.3, 0.6, undefined, rise);
  g.cast(picture, x, y, z, wide, tall);
  g.sprite(picture, x, y, z, wide, tall, footed(x, z, base + 0.026));
}

/** What moves the player's own soldier moves a squadmate's picture as well. */
function asRun(mate: Squadmate, rotor: Rotor): Run {
  const { blade, melee, meleeTier, meleePlus, heavy, ...rest } = run;
  void [blade, melee, meleeTier, meleePlus, heavy];
  const { p, gun, armory, action, act, aim, sprint, trace } = mate;
  const own = {
    ...(mate.melee && { melee: mate.melee, meleeTier: mate.meleeTier ?? 0 }),
    ...(mate.blade && { blade: mate.blade }),
    ...(mate.heavy && { heavy: mate.heavy }),
  };
  const { most, ...body } = p;
  void most;
  const phase = rotor.sample(mate, run.t);
  const ammo = gun === 'Gatling' ? { ...run.ammo, Gatling: phase } : run.ammo;
  const soldier = { p: { ...run.p, ...body }, gun, armory, action, act, aim, sprint, trace, ammo };
  return { ...rest, ...own, ...soldier } as Run;
}

const jets = new Map<number, Nozzle>();

function standing(mate: Squadmate, look: Look, aid: Treatment | undefined) {
  const figure = figureOf(mate.slot);
  const state = asRun(mate, figure.rotor),
    { p, trace } = state,
    { steady } = prefs;
  const { x, z } = plantedFeet(state, aid);
  const feet = p.motion?.height,
    above = feet === undefined ? relief(p.x, p.z) : feet - groundDig(p.x, p.z, feet);
  const kind = p.motion?.kind ?? 'ground';
  const afoot = kind === 'ground' || kind === 'slide';
  const base = afoot ? max(relief(x, z, feet), above) : above;
  const floor = afoot ? base : floorUnder(x, base, z);
  const angle = sideFrom(g.cam, x, z);
  const picture = figure.stands(state, look, steady, !!mate.boostPack, angle, g, aid);
  place(picture, x, base + 0.018, z, afoot, floor + 0.018);
  const { cell } = figure;
  if (!cell) return;
  const press = mate.heavy?.press ?? 0;
  const socket = (pixel: readonly [number, number]) => socketPoint({ x, z }, base + 0.018, g.cam.yaw, pixel);
  const muzzle = socket(cell.muzzle);
  if (mate.gun === 'Flamethrower' && mate.seat !== undefined && press > 0.05 && mate.action !== 'reload') {
    const way = barrelWay(g.cam.yaw, angle, p, muzzle, cell.breech && socket(cell.breech));
    jets.set(mate.seat, { at: muzzle, way, press });
  }
  const age = trace ? run.t - trace.born : Infinity;
  if (!trace || trace.kind !== mate.gun || age < 0 || age >= 0.19) return;
  rifleTrail(g, muzzle, [trace.x, trace.y, trace.z], age, steady, muzzle, tracer);
}

function pair({ by, slot, action, carrier, lying: at }: Carry) {
  // The lens can still be inside the patient as a lift starts, a set-down ends, or a wall closes in.
  if (slot === run.squad!.me && !outsideView) return;
  const look = lookOf(by),
    patient = lookOf(slot);
  // Whoever is in the player's own arms is out of their sight until the lens stands back.
  const paired = !!look && (by !== run.squad!.me || outsideView);
  const pose = carryPose(action, carrier, at, sideFrom(g.cam, carrier.x, carrier.z), paired);
  if (!patient || !pose) return;
  const { x, z } = pose,
    feet = feetOf({ ...at, x, z });
  // With no carrier record only the grounded end poses are visible.
  drawPair(g, by, pose, look ?? patient, feet, 0, patient, beneath(x, feet, z, 1.14)[1]);
}

/** Whether somebody is far enough behind the lens that not even their shadow shows. */
const behind = (p: Parameters<typeof feetOf>[0]) => g.project(p.x, feetOf(p) + 1, p.z).depth < -10;

/** The squad, but for the player's own soldier, whom only a carry shows. */
export function drawSquad() {
  const { squad, t } = run;
  jets.clear();
  if (!squad) return jets;
  // A slot can return to the squad after the player has been controlling it.
  figures.get(squad.me)?.hidden();
  // Whoever is in a vehicle is inside it.
  const held = carries(run),
    aboard = [...(run.conquest?.armour.crews ?? []).map(({ pad }) => pad), ...(run.seated ?? [])],
    busy = new Set([...held.flatMap(({ by, slot }) => [by, slot]), ...aboard]);
  for (const carry of held) if (!behind(carry.carrier)) pair(carry);
  const lain = [{ fall: squad.fall, p: run.p }, ...squad.mates];
  for (const mate of squad.mates) {
    const { slot, p, fall } = mate,
      member = run.members?.[slot];
    if (!member) {
      figures.get(slot)?.hidden();
      continue;
    }
    const up = figureOf(slot).up(`${member.faction}/${member.seed}`, !!fall, t, prefs.steady);
    if (mate.aboard !== undefined || busy.has(slot) || behind(p)) continue;
    const { look } = memberIdentity(member);
    if (up < flat) {
      const feet = feetOf(p);
      drawPair(g, slot, pronePose(p, t + slot), look, feet, 0, look, beneath(p.x, feet, p.z, 1)[1]);
      continue;
    }
    if (up < 1) {
      place(figureOf(slot).rising(look, up), p.x, feetOf(p) + 0.018, p.z, false);
      continue;
    }
    const patient = lain.find((one) => one.fall?.by === slot && one.fall.state === 'revive');
    standing(mate, look, patient && { target: patient.p, age: patient.fall!.age });
  }
  return jets;
}

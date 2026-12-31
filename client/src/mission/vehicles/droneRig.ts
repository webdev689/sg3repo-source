// One set of airframes for the whole squad. The two counter-rotating impellers and the
// payload each turn on their own bearings. Nothing on the airframe is rebuilt as it flies.
import { dronePaint } from '../../platform/droneArt.ts';
import { gradeInk, supplyTier } from '../../platform/supplyGrades.ts';
import type { DroneState } from '../../rules/mission.ts';
import { cos, sin, tau } from '../field/kit.ts';
import { bank, compose, move, place, tilt, turn, type Axes } from '../field/pantherRig.ts';
import type { G, Model, Point } from '../render/g.ts';
import { amber, lens, mastiffSkin, metal } from './mastiffMetal.ts';

type Kind = DroneState['kind'];
const pigment = (ink: string) => parseInt(ink.slice(1), 16);
const bearing = (s: number): Point => [s * 0.233, 0.036, 0.018];
const sides = [-1, 1];
const tint: Point = [1, 1, 1];

function airframe(kind: Kind) {
  const medical = kind === 'medDrone';
  const paint = dronePaint(kind);
  const skin = pigment(paint.caseInk),
    trim = pigment(paint.trim),
    steel = pigment(paint.iron);
  const dark = pigment(paint.dark),
    black = pigment(paint.edge),
    edge = pigment(paint.light);
  const lamp = medical ? lens : amber;
  const { panel, tube, finish } = metal(mastiffSkin(), true);
  // The black gasket shows between two armoured end caps. Repeat the identification
  // marks on the back so they read from the shoulder as well as from the squad.
  panel(dark, 0, 0, 0, 0.213, 0.158, 0.248, 0.042);
  panel(steel, 0, 0.015, 0.005, 0.29, 0.069, 0.105, 0.012);
  panel(skin, 0, 0.069, 0, 0.159, 0.048, 0.245, 0.017);
  panel(black, 0, 0.094, 0.023, 0.103, 0.008, 0.126);
  for (let i = 0; i < 5; i++) panel(steel, 0, 0.1, 0.022 * i - 0.02, 0.097, 0.01, 0.012);
  tube(steel, [0, -0.052, 0], [0, -0.118, 0], 0.05, 8, 0.03);
  for (const s of sides) {
    const z = s * 0.148;
    panel(skin, 0, 0, s * 0.107, 0.22, 0.18, 0.083, 0.04);
    panel(trim, 0, 0, s * 0.108, 0.224, 0.041, 0.091, 0.007);
    if (medical) {
      panel(trim, 0, 0, z, 0.124, 0.127, 0.018, 0.017);
      panel(0xf2fff9, 0, 0, z * 1.07, 0.094, 0.03, 0.009);
      panel(0xf2fff9, 0, 0, z * 1.08, 0.03, 0.094, 0.009);
    } else {
      panel(black, 0, 0, z, 0.127, 0.113, 0.024, 0.013);
      panel(trim, 0, 0.02, z * 1.09, 0.097, 0.029, 0.015);
      panel(lamp, 0, 0.02, z * 1.16, 0.053, 0.015, 0.011);
      for (let i = -1; i <= 1; i++) panel(steel, 0.026 * i, -0.024, z * 1.08, 0.012, 0.031, 0.013);
    }
    // The segmented rim leaves a real opening, with the spindle on two transverse struts.
    const [x, y, h] = bearing(s);
    panel(dark, x, y - 0.025, h, 0.19, 0.014, 0.014);
    panel(dark, x, y - 0.025, h, 0.014, 0.014, 0.19);
    tube(black, [x, y - 0.043, h], [x, y + 0.031, h], 0.029);
    tube(lamp, [x, y - 0.052, h], [x, y - 0.043, h], 0.017, 8, 0.024);
    tube(edge, [x, y + 0.031, h], [x, y + 0.045, h], 0.027, 8, 0.02);
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12;
      const u = x - 0.095 * sin(a),
        v = h + 0.095 * cos(a);
      panel(i % 3 ? skin : trim, u, y + 0.014, v, 0.059, 0.065, 0.026, 0, turn(a));
      panel(dark, u, y - 0.028, v, 0.058, 0.025, 0.021, 0, turn(a));
    }
    // A pair of splayed rear fins on the gunship keeps the two silhouettes distinct.
    if (!medical) {
      panel(steel, s * 0.102, 0.06, 0.109, 0.022, 0.13, 0.096, 0.007, bank(-s * 0.36));
      panel(trim, s * 0.124, 0.12, 0.109, 0.024, 0.017, 0.096, 0, bank(-s * 0.36));
    }
  }
  return finish();
}

function impeller() {
  const { panel, finish } = metal(mastiffSkin(), true);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    panel(0x52616c, -0.049 * sin(a), 0, 0.049 * cos(a), 0.022, 0.006, 0.056, 0, compose(turn(a), bank(0.38)));
  }
  return finish();
}

const mouth = { medDrone: 0.071, supportDrone: 0.296 };

function payload(kind: Kind) {
  const paint = dronePaint(kind);
  const { panel, tube, finish } = metal(mastiffSkin(), true);
  const steel = pigment(paint.iron),
    dark = pigment(paint.dark),
    trim = pigment(paint.trim);
  if (kind === 'medDrone') {
    panel(steel, 0, 0, 0, 0.109, 0.089, 0.096, 0.026);
    tube(dark, [0, 0, -0.04], [0, 0, -0.063], 0.047, 10, 0.039);
    tube(lens, [0, 0, -0.063], [0, 0, -mouth[kind]], 0.03, 10);
    panel(trim, 0, 0, 0.013, 0.112, 0.035, 0.032);
  } else {
    panel(dark, 0, 0, -0.024, 0.082, 0.071, 0.18, 0.012);
    panel(steel, 0, 0, -0.083, 0.089, 0.07, 0.068, 0.012);
    tube(steel, [-0.059, 0, 0], [0.059, 0, 0], 0.047, 10);
    tube(dark, [0, 0, -0.11], [0, 0, -0.265], 0.02, 8, 0.014);
    for (const z of [-0.14, -0.17, -0.2]) tube(steel, [0, 0, z], [0, 0, z - 0.013], 0.023);
    tube(steel, [0, 0, -0.25], [0, 0, -mouth[kind]], 0.028);
    tube(trim, [0, 0, -0.26], [0, 0, -0.273], 0.029);
    tube(pigment(paint.edge), [0, 0, -mouth[kind]], [0, 0, -0.297], 0.016);
  }
  return finish();
}

let fan: Model | undefined;
const bodies: Partial<Record<Kind, Model>> = {};
const tools: Partial<Record<Kind, Model>> = {};

/** Place the lift fans and the airframe in the field's instanced pass, with the same grade marks as the icon. */
export function drawAirframe(g: G, drone: DroneState, body: Axes, at: Point, spin: number) {
  const { kind } = drone;
  place(g, (bodies[kind] ??= airframe(kind)), body, at, tint);
  const glow = dronePaint(kind).glow;
  for (const s of sides) {
    const pivot = move(body, bearing(s), at);
    place(g, (fan ??= impeller()), compose(body, turn(s * spin)), pivot, tint);
    g.glow(...move(body, [0, -0.055, 0], pivot), 0.09, glow, 0.45);
  }
  const grade = supplyTier(drone.grade);
  for (let i = 0; i <= grade; i++) {
    const x = 0.019 * (i - grade / 2);
    g.rod(move(body, [x, 0.062, 0.15], at), move(body, [x, 0.079, 0.15], at), 0.005, gradeInk[grade], 4);
  }
}

export const trunnion = (body: Axes, at: Point) => move(body, [0, -0.132, 0], at);

/** The flash, link and last tracer all leave the actual socket, including on the tick the battery goes. */
export function drawPayload(g: G, kind: Kind, pivot: Point, yaw: number, pitch: number, kick: number, spent: boolean) {
  const aim = compose(turn(yaw), tilt(pitch));
  const origin = move(aim, [0, 0, kick], pivot);
  if (!spent) place(g, (tools[kind] ??= payload(kind)), aim, origin, tint);
  return move(aim, [0, 0, -mouth[kind]], origin);
}

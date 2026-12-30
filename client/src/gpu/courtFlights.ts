import type { CourtPulse } from '../platform/courtPulse.ts';
import { position, shuttleName, type Part, type Rect } from './raumData.ts';
import { drive } from './raumWake.ts';
import { districtPoint } from './districtMesh.ts';
import { plus, scaled, type Pose, type V, type View } from './raumPath.ts';

export const incoming = 'Relief / Kestrel';
export const reliefSlots = [
  { lane: shuttleName, id: incoming },
  { lane: 'Flight / Dart 16', id: 'Relief / Port' },
  { lane: 'Flight / Dart 31', id: 'Relief / Starboard' },
];

/** Steer a slow banking circuit above the north channel. The transfer Keel
 * points down local -Z. Align it with the derivative, including the descent
 * towards the observation deck. No hidden jump at the end of the circuit. */
export function inbound(t: number): Pose {
  const angle = t * ((2 * Math.PI) / 52);
  const sine = Math.sin(angle),
    cosine = Math.cos(angle);
  const deltaX = 107 * cosine,
    deltaZ = -108 * sine;
  return [
    107 * sine,
    107 - 15 * cosine,
    -172 + 108 * cosine,
    Math.atan2(-deltaX, -deltaZ),
    Math.atan2(15 * sine, Math.hypot(deltaX, deltaZ)),
    -0.16,
  ];
}

/** Instances reference the uploaded flight geometry by index. No aircraft is
 * cloned into the static city, the shadow map, or a second city walk mesh. */
export function airLane(parts: readonly Part[]) {
  const craft = reliefSlots.map(({ lane }) => parts.findIndex((part) => part.id === lane));
  return (
    state: CourtPulse | undefined,
    t: number,
    steady: boolean,
    draw: (index: number, slot: number, pose: Pose, damage: number) => void,
  ) => {
    if (t < 52.5 || !state || steady || craft[0]! < 0) return;
    const pose = inbound(t);
    // A medical or salvage flight is a response to a verified dispatch.
    if (state.damage > 0 || state.wounded || state.refugees || state.victory || state.alert) {
      draw(craft[0]!, 0, pose, state.damage);
    }
    if (!state.alert && !state.victory) return;
    for (let i = 1; i < 3; i++) {
      const index = craft[i]!;
      if (index < 0) continue;
      const point = position(pose, [i === 1 ? -21 : 21, 6, 26]);
      draw(index, i, [...point, pose[3], pose[4], pose[5]], 0);
    }
  };
}

type Card = (centre: V, across: V, up: V, region: Rect, mat: number, tint: V, normal?: V) => void;
type Glow = (centre: V, radius: number, colour: V, ratio?: number) => void;
type Frame = (x: number, y: number, z: number, radius: number, rise: number) => boolean;
const full: Rect = [-1, -1, 2, 2];
function plume(card: Card, cam: View, point: V, radius: number, color: V, alpha: number) {
  card(point, scaled(cam.right, radius), scaled(cam.up, radius * 0.84), full, 48, color, [0, alpha, 0]);
}

/** Physical origins for exhaust, welding, mist and casting smoke. These all
 * blend before the existing additive pass and occlude against building depth. */
export function vapour(cam: View, t: number, state: CourtPulse, ret: Pose | undefined, inFrame: Frame, card: Card) {
  const wind = state.wind;
  if (ret && state.damage > 0) {
    for (let j = 24; j >= 0; j--) {
      const age = (j + ((t * 6) % 1)) * 0.156;
      const plumeOrigin = position(inbound(t - age), drive(-1));
      const spot = plus(plumeOrigin, [age * wind * 2.1, age * 2.8 + 0.47 * Math.sin(age * 13), age * wind * 0.73]);
      const size = 1.54 + age * 1.35;
      if (inFrame(...spot, size, size))
        plume(card, cam, spot, size, [0.11, 0.098, 0.14], (0.25 + state.damage * 0.61) * (1 - age / 4));
    }
  }
  for (const side of [-1, 1]) {
    const loc = districtPoint(0, 8.79 * side, 15.8, side < 0 ? 18.63 : 30.8);
    if (!inFrame(loc[0], loc[1] + 9, loc[2], 18, 14)) continue;
    for (let i = 0; i < 15; i++) {
      const age = (t * 0.116 + i / 15) % 1;
      const target = plus(loc, [age * (4 + wind * 13) + Math.sin(t * 1.7 + i) * age, age * 19, age * wind * 7]);
      plume(card, cam, target, 0.84 + age * 5.9, [0.26, 0.208, 0.26], (0.47 + 0.16 * state.wards[0]!) * (1 - age));
    }
  }
  // Fine condensate escapes the pressure valves. The grow lights mist only at
  // the top of the frame, so directions and the service desks remain legible.
  for (const [ward, x, z, h] of [
    [1, 5.32, 12.07, 5.89],
    [1, -5.32, 20.98, 5.89],
    [2, 6.91, 13.63, 3.11],
    [2, -6.85, 22.43, 3.13],
  ] as const) {
    const origin = districtPoint(ward, x, h, z);
    if (!inFrame(...origin, 2.1, 2.5)) continue;
    for (let j = 0; j < 7; j++) {
      const age = (j / 7 + t * 0.71) % 1;
      const particle = plus(origin, [
        0.43 * Math.sin(j * 0.87 + t) * age,
        ward === 1 ? age * 1.12 : -age * 1.68,
        age * 0.24,
      ]);
      plume(
        card,
        cam,
        particle,
        0.14 + age * 0.72,
        ward === 1 ? [0.68, 0.84, 0.98] : [0.56, 0.94, 0.73],
        0.39 * (1 - age),
      );
    }
  }
}
export function shiftLights(
  cam: View,
  t: number,
  state: CourtPulse,
  ret: Pose | undefined,
  inFrame: Frame,
  card: Card,
  glow: Glow,
  steady: boolean,
) {
  if (ret && state.damage > 0) {
    const jet = position(ret, drive(-1));
    const load = (0.88 + 0.08 * Math.sin(t * 8)) * state.damage;
    glow(jet, 3.9, scaled([1, 0.18, 0.025], load));
    glow(jet, 1.32, scaled([1, 0.74, 0.25], load));
  }
  for (let ward = 0; ward < 4; ward++) {
    const signal = districtPoint(ward, 0, 6.18, 0.24);
    const loss = Math.max(0, -(state.wards[ward] ?? 0));
    if (state.alert || loss > 0.1) {
      const level = steady ? 0.65 : 0.63 + 0.29 * Math.sin(t * 2.4);
      for (const side of [-1, 1])
        glow(
          plus(signal, [side * 3.27, 0, 0]),
          1.47,
          scaled([1, 0.15, 0.04], level * Math.max(loss, Number(state.alert))),
        );
    }
    if (!state.victory) continue;
    const origin = plus(signal, [0, 10, 0]);
    if (!inFrame(...origin, 13, 16)) continue;
    // A quiet flare and a spray of stars above the gate. In reduced motion
    // the existing gate lights alone take on the ceremonial colours.
    const tint: V = (
      [
        [1, 0.4, 0.09],
        [0.22, 0.82, 1],
        [0.52, 1, 0.68],
        [0.84, 0.66, 1],
      ] as V[]
    )[ward]!;
    glow(signal, 3, scaled(tint, 0.58), 1.5);
    if (steady) continue;
    const phase = (t * 0.16 + ward * 0.281) % 1;
    for (let i = 0; i < 26; i++) {
      const offset = phase * (4 + (i % 4));
      const particle = plus(origin, [
        offset * Math.cos(i * 2.4),
        phase * (8 + (i % 6)) - 17 * phase * phase,
        offset * Math.sin(i * 2.4),
      ]);
      glow(particle, 0.21 + 0.18 * phase, scaled(tint, Math.sin(Math.PI * phase)));
    }
  }
  if (steady) return;
  // Electrodes on the two casting lines, plus the Panther fitter's torch.
  for (const [ward, x, y, z] of [
    [0, 3.78, 1.59, 30.8],
    [0, -3.78, 1.59, 18.63],
    [3, 8.14, 1.37, 26.41],
  ] as const) {
    const weld = districtPoint(ward, x, y, z);
    if (!inFrame(...weld, 1.5, 1.9)) continue;
    const gain = Math.max(0, Math.sin(t * 2.1 + x));
    if (gain === 0) continue;
    glow(weld, 0.44, scaled([0.65, 0.88, 1], gain));
    for (let i = 0; i < 12; i++) {
      const ageFraction = (t * 1.6 + i * 0.077) % 1;
      const particle = plus(weld, [
        ageFraction * Math.cos(2.4 * i) * 0.62,
        ageFraction * (0.42 + 0.06 * i) - 1.77 * ageFraction * ageFraction,
        ageFraction * Math.sin(2.4 * i) * 0.5,
      ]);
      card(
        particle,
        scaled(cam.right, 0.017),
        [0, 0.023 + 0.061 * ageFraction, 0],
        full,
        20,
        scaled([1, 0.54, 0.11], gain * (1 - ageFraction)),
      );
    }
  }
  // The enclosed demonstrator and target share the exact same pulse.
  const strength = Math.max(0, (Math.sin(t * 2.8) - 0.93) / 0.07);
  if (strength > 0) {
    const head = districtPoint(3, -6.42, 3.61, 22.77);
    const target = districtPoint(3, -7.66, 1.89, 22.77);
    glow(target, 0.6, scaled([1, 0.46, 0.19], strength));
    card(
      scaled(plus(head, target), 0.5),
      [0, 0, 0.019],
      [0.62, -0.86, 0],
      full,
      20,
      scaled([1, 0.28, 0.056], strength),
    );
  }
}

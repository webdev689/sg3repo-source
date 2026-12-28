// The shoulder remains on the tracked thorax. Reach with the elbow first, then
// roll the palm through the stroke. Coordinates below are in the sculpt's units,
// measured outwards, up and forwards. Both arms use the same signed wrist frame.
import type { BossForm } from '../../rules/enemies.ts';
import type { V } from './guardianSculpt.ts';

const { sin } = Math;
const buckle = { bulwark: 4, ravager: 7, amalgamation: 11, tyrant: 5 };
function ease(from: number, to: number, at: number) {
  const v = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return v * v * (3 - 2 * v);
}

export function gesture(
  form: BossForm,
  action: string,
  t: number,
  phase: number,
  mask: number,
  s: number,
  elbow: V,
  wrist: V,
  opening: number,
  leadingSide = 0,
) {
  const hand = { opening, spread: 0, twist: 0 };
  if (action === 'walk' || action === 'death' || action === 'deathR') return hand;
  const broken = mask === (s < 0 ? 1 : 2);
  const lead = mask === 1 || mask === 2 ? !broken : s === (leadingSide || -1);
  const swinging = action === 'windup' || action === 'attack';
  // Signed frames make the last warning sample coincide with attack frame zero.
  const f = action === 'windup' ? -15 * (1 - t) : t * 24;
  const arc = (a: number, b: number, c: number, d: number) => ease(a, b, f) * (1 - ease(c, d, f));
  const beat = (a: number, b: number, c: number) => arc(a, b, b, c);
  const blend = (w: number, at: V, x: number, y: number, z: number) => {
    at[0] += w * (s * x - at[0]);
    at[1] += w * (y - at[1]);
    at[2] += w * (z - at[2]);
  };
  // Flex is the palm pitch on the authored opening scale. Twist is the added
  // forearm roll in radians. Fan releases the last joints ahead of a catch.
  const reach = (w: number, arm: V, palm: V, flex: number, twist: number, fan: number) => {
    blend(w, elbow, ...arm);
    blend(w, wrist, ...palm);
    hand.opening += w * (flex - hand.opening);
    hand.twist += w * (twist - hand.twist);
    hand.spread += w * (fan - hand.spread);
  };

  // A surviving arm can take the lead from either side. The wounded paw props
  // the body up and the elbow buckles above it. Both arms work once the core opens.
  if (broken) {
    const brace = swinging ? arc(-15, -10, 14, 24) : action === 'rage' ? arc(0, 5, 18, 24) : 0;
    const sag = buckle[form];
    const give = swinging ? beat(4, 9, 16) : beat(0, 10, 23);
    reach(brace, [79 + 8 * give, 60 - sag * give, -8 - 3 * give], [76.74, 22.12, 10.5], 0, 0, -0.55);
    return hand;
  }

  if (action === 'idle') {
    // Lift only one support at a time. Leave both ends of the loop in the
    // imported rest pose so replay and the first shot begin identically.
    switch (form) {
      case 'bulwark': {
        const press = lead ? beat(1, 7, 14) : beat(10, 16, 23);
        blend(press, elbow, 86, 61, -10);
        hand.spread = 0.7 * press;
        break;
      }
      case 'ravager': {
        const test = lead ? beat(1, 5, 12) : beat(13, 17, 22);
        reach(test, [82, 64, -13], [67, 42, 33], 0.23, -0.53, -0.7);
        reach(lead ? beat(6, 9, 13) : beat(18, 21, 24), [78, 66, -16], [81, 33, 6], 0.05, 0.2, 0.9);
        break;
      }
      case 'amalgamation': {
        const twitch = lead ? beat(2, 4, 9) + beat(8, 9, 12) * 0.61 : beat(13, 18, 22);
        reach(twitch, [87, 76, 2], [83 + 9 * sin(f), 49, 27], 0.36, 0.71, 1.48);
        break;
      }
      case 'tyrant': {
        const arcOfHand = lead ? arc(0, 5, 7, 12) : arc(12, 17, 19, 24);
        const bow = lead ? ease(2, 10, f) : ease(14, 22, f);
        reach(arcOfHand, [83, 68, 3], [84 - 21 * bow, 52, 46], 0.36, 0.71 - 1.31 * bow, 1.12);
        break;
      }
    }
    return hand;
  }

  if (action === 'hit') {
    const kick = lead ? beat(0, 7, 20) : beat(2, 12, 24);
    switch (form) {
      case 'bulwark':
        blend(kick, elbow, 88, 58, -13);
        hand.spread = kick;
        break;
      case 'ravager':
        reach(kick, [82, 77, -15], [98, 41, 9], 0.15, 0.72, 1.24);
        break;
      case 'amalgamation':
        reach(kick, [79, 62, 8], [60, 49, 49], 0.43, -0.65, -1.2);
        break;
      case 'tyrant':
        reach(kick, [80, 72, 0], [75, 54, 40], 0.44, -0.43, -0.36);
        break;
    }
    return hand;
  }

  if (action === 'rage') {
    switch (form) {
      case 'bulwark':
        // Two deliberate beats against the breastplate. The other fist supports it.
        reach(lead ? beat(1, 6, 13) : beat(9, 14, 22), [72, 84, 19], [29, 79, 49], 0.52, -0.51, -1.35);
        break;
      case 'ravager':
        reach(arc(0, 6, 16, 24), [84, 83, -14], [111, 99, 21], 0.65, 0.73, 1.55);
        reach(lead ? beat(6, 10, 15) : beat(10, 14, 19), [78, 70, 14], [51, 68, 62], 0.37, -0.77, -0.7);
        break;
      case 'amalgamation': {
        const pull = sin(1.21 * f + s);
        reach(
          lead ? arc(0, 4, 14, 23) : arc(2, 9, 18, 24),
          [82 + 5 * pull, 72, 21],
          [72 + 14 * pull, 92 + 11 * sin(f - s), 68],
          0.49 + 0.24 * pull,
          -0.66 * pull,
          1.45 * pull,
        );
        break;
      }
      case 'tyrant':
        reach(arc(0, 7, 17, 24), [84, 96, -6], [98, 134, 28], 0.95, 0.48, 1.85);
        wrist[2] += 11 * (beat(0, 3, 7) + beat(17, 21, 24));
        reach(beat(7, 13, 19), [88, 86, -8], [117, 96, 20], 0.64, 0.81, 1.68);
        break;
    }
    return hand;
  }

  // All casts release their override at frame nine. The three hooks, contact
  // shadows and damage on that exact frame belong to the authored rig.
  if (!swinging || f === 9) return hand;
  const low = phase === 3,
    rush = phase === 4,
    cross = phase === 5;
  switch (form) {
    case 'bulwark': {
      // Guard, lock the shoulders, then drop both hammer fists. The charge
      // retains the guard and the pulse flares out flat along the floor.
      reach(arc(-15, -8, rush ? 1 : -5, rush ? 8 : 3), [68, 76, 19], [29, 73, 54], 0.47, -0.69, -1.28);
      const raise = arc(-6, 0, 2, 9);
      if (low) reach(raise, [85, 66, 0], [111, 54, 31], 0.25, 0.7, 1.13);
      else if (rush) reach(raise, [76, 76, 18], [60, 77, 62], 0.51, -0.24, -1.04);
      else {
        const width = phase === 1 ? 74 : phase === 2 ? 99 : 81;
        reach(raise, [82, 96, 3], [width, 138, 22], 0.99, 0.16, -0.97);
      }
      // Carry the fists around the shoulder pods, well in front of the face.
      if (!low && !rush) {
        const around = arc(-6, -3, -2, 0);
        elbow[2] += 15 * around;
        wrist[2] += 29 * around;
        wrist[0] += 7 * s * beat(3, 6, 9);
      }
      if (cross) {
        reach(beat(0, 5, 9), [71, 72, 25], [32, 73, 65], 0.48, -0.76, -0.82);
        elbow[2] += 13 * beat(0, 2.5, 5);
        wrist[2] += 23 * beat(0, 2.5, 5);
      }
      reach(beat(12, 16, 23), [81, 68, 2], [69, 37, 34], 0.15, 0.26, -0.57);
      break;
    }
    case 'ravager': {
      // Wind one scythe behind its shoulder. The other hand measures the gap.
      // A pincer sweeps both inward, a rush folds the blades alongside the ribs.
      const draw = arc(-15, -5, 0, 8);
      if (rush) {
        reach(draw, [80, 72, -24], [lead ? 101 : 86, lead ? 55 : 41, -1], 0.17, 0.55, -0.78);
      } else if (lead || cross) {
        reach(draw, [84, 85, -13], [108, cross ? 82 : 65, 21], 0.36, 0.78, 1.28);
      } else {
        reach(draw, [71, 78, 14], [56, 61, 61], 0.41, -0.4, 0.72);
      }
      const rake = beat(-1, lead ? 5 : 4, 9);
      if (lead || cross) reach(rake, [69, 68, 25], [cross ? 36 : 28, 56, 60], 0.3, -0.78, -0.59);
      else reach(rake, [80, 61, -15], [91, 46, 26], 0.31, 0.72, -0.88);
      reach(lead ? beat(9, 14, 22) : beat(13, 17, 24), [83, 66, -5], [99, 48, 27], 0.17, 0.65, 1.21);
      break;
    }
    case 'amalgamation': {
      // Different hands gather and release at opposite points in a travelling
      // contraction. The embrace encloses its mark, the bloom opens along the deck.
      const coil = lead ? arc(-15, -9, -4, 4) : arc(-11, -4, 0, 6);
      const bend = sin(0.61 * f + s * 1.88);
      reach(
        coil,
        [83 + 4 * bend, 77 + 9 * bend, 9],
        [83 + 18 * bend, 96 + 21 * bend, 49],
        0.65 + 0.24 * bend,
        0.55 * bend,
        1.61 * bend,
      );
      const pull = lead ? arc(-5, 0, 3, 9) : arc(-2, 2.75, 3.5, 9);
      if (low) reach(pull, [78, 64, 16], [95, 51, 53], 0.26, 0.68, 1.38);
      else if (cross) reach(pull, [72, 79, 20], [38, 73, 59], 0.44, -0.79, -0.98);
      else reach(pull, [76, 86, 23], [67, 105 + 11 * bend, 61], 0.52 + 0.16 * bend, -0.31, 1.71);
      reach(lead ? beat(10, 14, 22) : beat(12, 17, 24), [85, 67, 9], [103, 58, 43], 0.25, 0.56, 1.87);
      break;
    }
    case 'tyrant': {
      // Rise from a horizontal span. Three lanes send both palms forward,
      // the crown closes high, and a low sweep is directed to the sides.
      reach(arc(-15, -6, -1, 8), [88, 82, -4], [118, 82, 23], 0.56, 0.83, 1.83);
      const decree = arc(-4, 1, 2, 9);
      if (cross) reach(decree, [83, 96, 18], [68, 127, 54], 0.97, -0.61, 1.71);
      else if (low) reach(decree, [85, 67, 9], [113, 51, 44], 0.28, 0.8, 1.17);
      else reach(decree, [78, 91, 18], [67, 101, 62], 0.53, -0.25, 1.62);
      reach(arc(10, 15, 17, 24), [83, 68, 5], [93, 59, 41], 0.26, 0.63, 1.16);
      break;
    }
  }
  // Keep the bend visible when an elevated arm passes its elbow.
  const short = 35 - Math.hypot(elbow[0] - wrist[0], elbow[1] - wrist[1], elbow[2] - wrist[2]);
  if (short > 0) wrist[2] += short * arc(-15, -10, 7, 9);
  return hand;
}

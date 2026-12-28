// Keep the two authored falls and their shoulder/core markers. The first
// side gives way at the break. Secondary weight and reaching follow it.
import type { BossForm } from '../../rules/enemies.ts';
import type { V } from './guardianSculpt.ts';
import type { motion } from './guardianMotion.ts';

type Spine = ReturnType<typeof motion>;
type Ramp = (start: number, end: number) => number;
type Beat = (start: number, peak: number, end: number) => number;

export function collapse(form: BossForm, side: number, f: number, m: Spine, ramp: Ramp, beat: Beat) {
  const { sin } = Math;
  const landed = ramp(44, 60);
  const stagger = beat(2, 10, 21);
  const curl = beat(23, 32, 45);
  const drop = beat(37, 45, 57);
  const heave = beat(45, 50, 59);
  const kick = beat(58, 62, 69);
  switch (form) {
    case 'bulwark':
      // Tries to catch the plates with both elbows. The second brace fails.
      m.y = -5 * stagger - 4 * curl + 5 * heave - 1.4 * kick;
      m.pitch = 0.095 * stagger - 0.102 * heave;
      m.bank = side * (0.116 * stagger - 0.054 * drop);
      m.nod = 0.21 * stagger + 0.3 * curl - 0.14 * heave;
      m.raise = -3 * curl;
      m.gape = -0.55 * stagger - 0.24 * landed;
      break;
    case 'ravager':
      // Reach for one last cut. The head reaches the floor turned into it.
      m.turn = side * (0.21 * stagger - 0.18 * curl + 0.156 * landed);
      m.x = side * (6.4 * stagger - 4.2 * curl + 2.9 * drop);
      m.bank = side * (0.116 * stagger - 0.107 * curl);
      m.pitch += 0.12 * curl - 0.115 * drop;
      m.look = side * (0.33 * stagger - 0.49 * curl + 0.195 * landed);
      m.tilt = side * (0.12 * curl + 0.26 * landed);
      m.thrust += 6.4 * curl + 2.1 * drop;
      m.gape = -0.69 * curl + 0.18 * landed;
      break;
    case 'amalgamation': {
      // Movement passes down the spine, then repeats in a single extremity.
      const writhe = beat(3, 19, 46),
        echo = beat(22, 36, 56);
      m.x = 4.1 * writhe * sin(f * 0.61);
      m.y = 2.7 * echo * sin(f * 0.64);
      m.bank = side * 0.151 * writhe * sin(f * 0.45);
      m.turn = 0.161 * echo * sin(f * 0.55);
      m.tilt = 0.37 * writhe * sin(f * 0.38) + side * 0.27 * landed;
      m.nod = 0.29 * echo * sin(f * 0.57);
      m.thrust = 5 * (stagger + curl + heave + kick);
      m.gape = 0.3 * landed - 0.78 * (beat(4, 9, 16) + beat(22, 27, 39));
      break;
    }
    case 'tyrant': {
      // Hold the crown high, lose the arms, fold into a bow.
      const stand = ramp(1, 9) * (1 - ramp(24, 37));
      m.y += 6 * stand - 3 * drop;
      m.pitch += -0.146 * stand + 0.11 * drop;
      m.nod += -0.25 * stand + 0.48 * curl + 0.27 * drop;
      m.raise += 3.8 * stand - 4.6 * curl;
      m.turn = side * 0.13 * curl;
      m.look = -side * (0.39 * curl + 0.12 * landed);
      m.tilt = -side * 0.13 * landed;
      m.gape = -0.65 * stand;
      break;
    }
  }
  function arm(s: number, elbow: V, wrist: V) {
    const first = s === side;
    const dropArm = first ? ramp(32, 46) : ramp(47, 60);
    const pull = first ? beat(11, 19, 35) : beat(25, 38, 53);
    switch (form) {
      case 'bulwark': {
        const brace = first ? beat(13, 24, 37) : beat(26, 42, 58);
        elbow[0] += s * (11 * brace + 6 * dropArm);
        elbow[1] -= 9 * brace;
        wrist[0] -= s * (14 * brace + 6 * dropArm);
        wrist[2] += 10 * brace;
        break;
      }
      case 'ravager': {
        const rake = first ? beat(4, 14, 27) : beat(18, 32, 50);
        elbow[2] += 16 * rake;
        wrist[0] += s * (12 * pull - 25 * rake + 10 * dropArm);
        wrist[1] += 21 * rake;
        wrist[2] += 24 * rake + 9 * dropArm;
        break;
      }
      case 'amalgamation': {
        const wave = first ? beat(0, 18, 41) : beat(6, 28, 55);
        const twitch = beat(59, first ? 64 : 71, 77);
        wrist[1] += wave * (14 + 11 * sin(0.56 * f + s)) + 4 * twitch;
        wrist[2] += 11 * wave * sin(0.52 * f + s) + twitch * 5;
        wrist[0] += s * (8 * wave * sin(0.56 * f + s) + (first ? -9 : 8) * dropArm);
        elbow[1] += 8 * wave * sin(0.63 * f + s);
        break;
      }
      case 'tyrant': {
        const span = ramp(1, 13) * (1 - ramp(first ? 19 : 24, first ? 31 : 43));
        elbow[0] += s * (7 * span + 3 * dropArm);
        elbow[1] += 15 * span;
        wrist[0] += s * (29 * span - 17 * dropArm);
        wrist[1] += 54 * span;
        wrist[2] += 6 * dropArm;
        break;
      }
    }
  }
  function leg(s: number, i: number, knee: V, ankle: V) {
    const late = s === side ? 0 : 5;
    const spread = beat(19 + late, 29 + late, 39 + late);
    const stretch = ramp(28 + late, 48 + late);
    const rear = i === 1;
    switch (form) {
      case 'bulwark':
        knee[0] += s * (5 * spread + 3 * stretch);
        knee[1] -= 5 * spread;
        ankle[0] += s * 4 * stretch;
        break;
      case 'ravager': {
        const kick = beat(7 + late, 15 + late, 24 + late) + 0.75 * beat(26 + late, 31 + late, 42 + late);
        knee[2] += kick * (rear ? 9 : -5);
        ankle[1] += 9 * kick;
        ankle[2] -= kick * (rear ? 14 : 8) + stretch * (rear ? 10 : 3);
        break;
      }
      case 'amalgamation': {
        const pulse = beat(20, 35, 55) * sin(f * 0.56 + i * 2 + s);
        ankle[0] += s * (4 * pulse + (s === side ? 8 : -4) * stretch);
        ankle[1] += 6 * Math.abs(pulse);
        knee[0] += s * 4 * pulse;
        break;
      }
      case 'tyrant':
        knee[0] -= s * 5 * stretch;
        ankle[0] -= s * 6 * stretch;
        ankle[2] += 6 * stretch;
        break;
    }
  }
  return { arm, leg };
}

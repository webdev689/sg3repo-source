// One period covers exactly the distance advanced by the simulation. Landing
// times are in the original 32 walking cels. A row names the two contacts
// (left, right), then flight duration, lift, outward arc and swing bias.
import type { BossForm } from '../../rules/enemies.ts';
import type { V } from './guardianSculpt.ts';

type Beat = readonly [left: number, right: number, airborne: number, height: number, arc: number, bias: number];
type Rhythm = { hand: Beat; front: Beat; rear: Beat };
const rhythms: Record<BossForm, Rhythm> = {
  // Two heavy tripod plants. The knuckles catch the chest before the feet.
  bulwark: {
    hand: [0, 16, 11, 15, 3, -0.26],
    front: [3, 19, 11, 13, 3.4, -0.28],
    rear: [21, 5, 12, 10, 3.8, -0.16],
  },
  // Hind feet coil under the body, then the forelegs and wrists reach past.
  ravager: {
    hand: [8, 22, 15, 10, -6.4, 0.32],
    front: [3, 17, 14, 11, 1.7, 0.33],
    // Keep the right hind foot down until the left lands on cel 25.
    rear: [25, 7, 14, 16, 2.8, -0.16],
  },
  // The right rear leg carries the graft. It plants early and hangs back.
  amalgamation: {
    hand: [22, 5, 13, 19, 6.1, -0.14],
    front: [27, 9, 12, 15, 4.4, 0.2],
    rear: [14, 1, 12, 13, 4, -0.27],
  },
  // Each procession begins at a hind foot and ripples up that flank.
  tyrant: {
    hand: [8, 24, 14, 26, -3.1, 0.1],
    front: [3, 19, 14, 20, 4, 0.02],
    rear: [29, 13, 13, 16, 3.1, 0.2],
  },
};

const { abs, sin, cos, PI, max } = Math;
const loop = (n: number) => n - 32 * Math.floor(n / 32);

export function strideFor(form: BossForm, t: number, gait: number) {
  const frame = loop(32 * t);
  const distance = (2 * 172 * (1 - 0.64 * abs(sin(gait)))) / 4.6;
  const rhythm = rhythms[form];
  const lurch = form === 'amalgamation';
  function step(s: number, beat: Beat) {
    const [left, right, duration, height, arc, bias] = beat;
    const age = loop(frame - (s < 0 ? left : right));
    const heavy = lurch && s === 1;
    const stance = 32 - duration + (heavy ? 2 : 0);
    const u = max(0, age - stance) / (32 - stance);
    const skew = u + (bias + (heavy ? 0.21 : 0)) * u * (1 - u);
    // Transfer only while in flight. The derivative at each end is zero,
    // so the linear part cancels world velocity throughout ground contact.
    let advance = skew * skew * (3 - 2 * skew);
    let flight = sin(PI * u);
    if (form === 'tyrant') {
      // Draw up, hesitate with the knee raised, then set down deliberately.
      flight *= 1 + 0.45 * (1 - flight);
      advance += 0.062 * sin(2 * PI * u) * flight;
    } else if (lurch) {
      // The two sides recoil at different points in the recovery arc.
      const catchAt = heavy ? 0.41 : 0.63;
      const snag = max(0, 1 - ((u - catchAt) / 0.23) ** 2);
      advance -= 0.071 * snag * snag;
      flight *= 1 - 0.52 * snag * snag;
    } else if (form === 'bulwark') {
      flight *= 1 - 0.48 * (1 - u) * (1 - flight);
    }
    return {
      travel: distance * ((stance * 0.5 - age) / 32 + advance),
      flight,
      lift: height * flight * (heavy ? 0.63 : 1),
      out: arc * flight * (heavy ? 1.41 : 1),
    };
  }

  const cycle = (2 * PI * frame) / 32;
  // Shoulder compression follows contact, including the asymmetric catch.
  const load = (landing: number, spread: number) => {
    const d = (loop(frame - landing + 16) - 16) / spread;
    const w = max(0, 1 - d * d);
    return w * w;
  };
  let sway: number, bob: number;
  switch (form) {
    case 'bulwark':
      sway = -5.45 * sin(cycle + 0.04) - 0.9 * sin(3 * cycle);
      bob = 0.8 - 3.83 * (load(2, 4.4) + load(18, 4.4));
      break;
    case 'ravager':
      sway = 2.81 * cos(cycle + 0.8) - 0.83 * sin(2 * cycle);
      bob = -3.8 + 3.65 * (load(4, 6.4) + load(18, 6.4)) - 1.3 * load(11, 4.1);
      break;
    case 'amalgamation':
      sway = 5.7 * cos(cycle - 1.55) + 2 * sin(2 * cycle) + 0.64 * sin(5 * cycle);
      bob = -0.72 - 4.61 * load(7, 4.3) + 2.56 * load(17, 3.6) - 2.3 * load(24, 3.2) + 0.6 * sin(5 * cycle);
      break;
    case 'tyrant':
      sway = 3.9 * cos(cycle + 0.5);
      bob = 2.3 + 2.8 * cos(2 * cycle - 0.55) - 1.64 * (load(9, 3.4) + load(25, 3.4));
      break;
  }
  function leg(s: number, i: number) {
    const foot = step(s, i ? rhythm.rear : rhythm.front);
    // Keep separate lanes for the deep inboard and outboard tracks. A
    // reverse diagonal otherwise puts a hind toe through the passing heel.
    // These offsets are constant throughout stance and the recovery arc.
    const dx = sin(gait),
      dz = cos(gait);
    const burden = lurch && i && s === 1 ? 1 : 0;
    const bias = (i ? -7.1 - 3.2 * burden : 4.9) * dz;
    foot.travel += bias;
    foot.out += (i ? 4.5 + 5.4 * burden : 3.35 * dx * dx) - s * dx * bias;
    return foot;
  }
  return {
    leg,
    arm: (s: number) => step(s, rhythm.hand),
    sway,
    bob,
  };
}

// The room advances a rush in real time. The upper attack runs on an eased
// clock, so it can hold one cel while the creature is still travelling.
// Release the support hand and draw the feet up until the body has stopped.
export function rushFor(form: BossForm, rush: number) {
  if (!(rush > 0 && rush < 1)) return null;
  const fast = form === 'ravager';
  const arc = 4 * rush * (1 - rush);
  function leg(s: number, i: number) {
    // Drive the hind pair back at launch, then reach for the deck with the
    // forefeet first. The Ravager springs off one flank, the Bulwark both.
    const rear = i === 1;
    const u = rush + ((rear ? -0.37 : 0.44) + (fast ? 0.18 * s : 0)) * arc * 0.25;
    const flight = 4 * u * (1 - u);
    const reach = (fast ? 33 : 23) * (u - 0.37);
    return {
      flight,
      lift: flight * ((fast ? 17 : 13) + (rear ? 1 : 3)),
      travel: flight * (reach + (rear ? -11 : 4)),
      out: flight * (rear ? 5 : 2),
    };
  }
  function release(s: number, elbow: V, wrist: V) {
    // Draw the damaged paw alongside the ribs instead of dragging its tips.
    elbow[1] += 8 * arc;
    elbow[2] -= 7 * arc;
    wrist[0] += s * 3 * arc;
    wrist[1] += (fast ? 24 : 19) * arc;
    wrist[2] += (24 * rush - 15) * arc;
    return arc;
  }
  return { leg, release };
}

// Follow the Bulwark's existing world-space rig. Do not move sockets away from
// the authoritative contact cel, or let a broken shoulder bear the full load.
import type { Assault } from '../../rules/enemies.ts';
import { clamp, ease, pi, sin } from '../scene/shared.ts';
import { attackClock } from './assaultPose.ts';
import type { Anatomy } from './guardianPose.ts';

export function gestureAssault(a: Assault, m: Anatomy) {
  if (m.dead) return;
  const { cock, kick, sustain, release, settle, load } = attackClock(a);
  const gather = sin(pi * load) ** 2,
    pulse = sin(pi * release);
  const signal = sustain * sin(a.age * 12),
    slam = kick + gather * 0.23;
  // Changes to the jaw and neck persist through a hold. Side motion always
  // crosses zero at rest, even with alternate leading arms and damaged limbs.
  const liftHead = (rise: number, tilt: number, open: number) => {
    m.head[1] += rise;
    m.head[0] += tilt;
    m.jaw = clamp(m.jaw + open);
  };
  if (a.move === 'throw') {
    liftHead(-4 * gather + 9 * pulse, 4 * signal, 0.5 * sustain);
  } else if (a.move === 'stomp') {
    liftHead(9 * gather - 7 * slam, 0, 0.3 * kick);
  } else if (a.move === 'debris') {
    liftHead(-7 * gather + 5 * cock, -6 * gather, 0.38 * cock);
  } else if (a.move === 'chainRush') {
    liftHead(-8 * sustain, 5 * (a.beat % 2 ? -1 : 1) * kick, 0.46 * kick);
  } else if (a.move === 'wallRebound') {
    liftHead(-4 * cock + 8 * slam, 9 * (gather - kick), 0.34 * sustain);
  } else if (a.move === 'execution') {
    liftHead(12 * gather - 6 * kick, 0, 0.72 * cock);
  } else if (a.move === 'tendril') {
    liftHead(6 * signal, 7 * pulse, 0.52 * sustain);
  } else if (a.move === 'detonate') {
    liftHead(-10 * gather + 7 * slam, 4 * signal, 0.64 * kick);
  } else if (a.move === 'corruption') {
    liftHead(-10 * sustain, 5 * signal, 0.83 * sustain);
  } else if (a.move === 'order') {
    liftHead(8 * sustain, 4 * signal, 0.74 * cock + 0.25 * signal);
  } else if (a.move === 'barrage') {
    liftHead(5 * cock - 6 * slam, 0, 0.23 * sustain);
  } else if (a.move === 'guard') {
    liftHead(-6 * sustain, 0, -0.65 * sustain);
  } else return;
  for (const arm of m.arms) {
    const s = arm.s,
      strength = m.damage(s) ? 0.27 : 1;
    const reach = (across: number, rise: number, forward: number, twist: number, spread: number) => {
      arm.elbow[0] += strength * s * across * 0.76;
      arm.elbow[1] += strength * (rise * 0.43 + 3 * gather);
      arm.elbow[2] += strength * (forward * 0.48 - 2 * gather);
      arm.wrist[0] += strength * s * across;
      arm.wrist[1] = Math.max(7, arm.wrist[1] + strength * rise);
      arm.wrist[2] += strength * forward;
      arm.twist += s * strength * twist;
      arm.spread += strength * spread;
      arm.opening = clamp(arm.opening + strength * spread * 0.42);
    };
    switch (a.move) {
      case 'throw':
        // Palms close in, scoop and release at the top.
        reach(7 * gather - 18 * sustain, 19 * pulse, 14 * sustain, 0.67 * sustain - 1.3 * pulse, gather - 0.64 * pulse);
        break;
      case 'stomp':
        reach(10 * cock, 19 * gather - 5 * kick, -7 * gather, 0.24 * cock, 0.37 * cock);
        break;
      case 'debris': {
        const lead = s === (m.damage(1) ? -1 : 1);
        const arc = ease((load - 0.16) / 0.27) * (1 - ease((load - 0.54) / 0.35));
        if (lead) reach(-14 * gather, 31 * arc, 20 * (cock - arc), -0.6 * arc, 0.3 * cock);
        else reach(-4 * cock, -6 * gather, 8 * cock, 0.28 * gather, 0.1 * cock);
        break;
      }
      case 'chainRush': {
        const lead = s === (a.beat % 2 ? 1 : -1);
        reach(6 * sustain, lead ? 9 * kick : -4 * kick, (lead ? 19 : -11) * kick + 6 * cock, 0.33 * slam, 0.4 * kick);
        break;
      }
      case 'wallRebound':
        reach(14 * sustain, 11 * slam, 16 * s * (gather - pulse), s * 1.18 * slam, 0.37 * kick);
        break;
      case 'execution':
        reach(-14 * cock, 26 * gather - 6 * slam, 14 * slam, -0.68 * cock, 0.56 * gather);
        break;
      case 'tendril':
        reach(10 * signal - 9 * sustain, 9 * sustain, 13 * (sustain + s * signal), s * 0.6 * signal, 0.37 * sustain);
        break;
      case 'detonate':
        reach(-17 * gather + 12 * slam, 12 * slam, 9 * gather, -0.52 * slam, 0.5 * (kick - gather));
        break;
      case 'corruption':
        reach(12 * sustain, 5 * (s * signal - sustain), 14 * sustain, 0.23 * signal, 0.38 * sustain);
        break;
      case 'order':
        reach(-7 * cock, (s < 0 ? 24 : 9) * sustain, 8 * sustain + 6 * signal, 0.35 * sustain, 0.55 * sustain);
        break;
      case 'barrage':
        reach(10 * sustain, 16 * cock + 11 * kick, 8 * (gather - kick), 0.53 * cock, 0.5 * kick);
        break;
      case 'guard':
        reach(
          -22 * sustain,
          (s < 0 ? 14 : 23) * sustain,
          11 * sustain,
          0.96 * sustain,
          -0.62 * ease(load) * (1 - settle),
        );
        break;
    }
  }
}

// What the drawing shares with the rules, copied from `logic.js` as ChatGPT wrote it: the maths helpers, the step
// tables, the stores and the lost team, and the few functions both sides read the run with.
import type { Host, Spot, Step } from '../run.ts';

export const pi = Math.PI;
export const { sin, cos, hypot, atan2, abs, min, max } = Math;
/** `x` held between `l` and `h`. */
export const clamp = (x: number, l = 0, h = 1) => max(l, min(x, h));
/** From `a` to `b` by `t`. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** An angle wrapped into [-π, π]. */
export const angle = (x: number) => atan2(sin(x), cos(x));
/** Smoothstep over [0, 1]. */
export const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

/** The four starter guns, by faction. */
export const factionKeys = ['Crimson', 'Jovian', 'Saturnian', 'Dorset'] as const;

/** The music cue of each step. */
export const phases: Record<Step, string> = {
  title: 'title',
  crossing: 'title',
  account: 'title',
  survey: 'survey',
  descent: 'wreck',
  wake: 'wreck',
  create: 'identity',
  eyes: 'identity',
  history: 'identity',
  radio: 'signal',
  search: 'signal',
  throw: 'signal',
  inbound: 'signal',
  heavy: 'signal',
  breach: 'hunt',
  survivors: 'hunt',
  vault: 'hunt',
  awaken: 'bulwark',
  boss: 'bulwark',
  exit: 'release',
  emerge: 'sky',
  pad: 'sky',
  siege: 'siege',
  strafe: 'siege',
  extract: 'sky',
  transit: 'arrival',
  meeting: 'aftermath',
  orbit: 'arrival',
};

/** The steps the player moves in. */
export const manual =
  'search throw inbound heavy breach survivors vault boss exit pad siege strafe extract orbit'.split(' ') as Step[];

/** The films' lengths, seconds. */
export const reels: Partial<Record<Step, number>> = {
  awaken: 4.1,
  survey: 18,
  descent: 11,
  wake: 5,
  eyes: 1.9,
  radio: 13,
  emerge: 6,
  meeting: 10,
};

/** Each kind's height, metres. */
export const enemySize = { soldier: 1.85, skitter: 1.2, husk: 2.35, bulwark: 4.6, fallen: 1.5 };

// Attack contacts remain on the mission clock across all six swings.
// Death cues use the sprite's 20 Hz clock.
/** The Bulwark's strike and death timings, seconds. */
export const bulwarkTime = {
  lock: 0.96,
  windup: 0.8,
  contact: 0.45,
  recover: 1.22,
  rupture: 17 / 20,
  brace: 32 / 20,
  shoulder: 44 / 20,
  skull: 58 / 20,
};

/** The trail a part's health leaves on the meter after a hit. */
export function vitalEcho(e: Host, j: number, t: number) {
  const recent = e.echo?.[j];
  return recent ? mix(recent.was, e.parts[j]!, ease((t - recent.born - 0.09) / 0.36)) : e.parts[j]!;
}

/** The Bulwark's sprite pose at `t`: its action and the seconds into it. */
export function bulwarkPose(e: Host, t: number): [string, number] {
  if (e.hp <= 0) return [e.firstBreak === 1 ? 'deathR' : 'death', e.age];
  if (e.status === 'attack') {
    // Mirror attack_clock in foes.rs. The damage volume and the painted sockets must keep the same cel.
    const phase = e.volley?.phase ?? 0,
      d = bulwarkTime.contact;
    if (phase < 3 || e.age >= d) return ['attack', e.age];
    const u = clamp(e.age / d);
    return ['attack', d * (phase === 3 ? u * u : phase === 4 ? u * (2 - u) : ease(u))];
  }
  if (e.wind && e.volley) {
    const lock = e.volley.finish - e.volley.start - bulwarkTime.contact;
    return ['windup', bulwarkTime.windup * clamp((t - e.volley.start) / max(0.001, lock))];
  }
  // Spend only the available recovery time on rage. The lock, strike and
  // lethal clip always take priority, including kills in mid-roar.
  if (e.rage && t < e.rage.end) return ['rage', 1.6 * clamp((t - e.rage.born) / (e.rage.end - e.rage.born))];
  if (e.hurt > 0) return ['hit', 0.28 * (1 - e.hurt / 0.16)];
  return [e.status, e.age];
}

/** A lost team member: where their body lies, their tag's id, and what it plays. */
export interface Lost {
  x: number;
  z: number;
  id: number;
  name: string;
  role: string;
  line: string;
}

// Baseline fields copied from the room. The caption director supplies the performed takes.
const tagLines = [
  'I marked the way back in yellow. Keep the stripes on your left.',
  'I took the headset off. I can still hear it in my teeth.',
  'I left a charge in the ring outside. You’ll need both relays.',
] as const;

// The tags belong to the present expedition. None identify Deep Reach's original crew.
/** The three lost team members. */
export const lostTeam: Lost[] = [
  {
    x: 10.1,
    z: 238,
    id: 1,
    name: 'N. ILES',
    role: 'Scout',
    line: tagLines[0],
  },
  {
    x: 10.8,
    z: 144,
    id: 2,
    name: 'S. OKAFOR',
    role: 'Signals',
    line: tagLines[1],
  },
  {
    x: -17,
    z: 9,
    id: 3,
    name: 'A. REYES',
    role: 'Medic',
    line: tagLines[2],
  },
];

/** How many tags the mask holds. */
export function stampMask(n: number) {
  return (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
}

/** The distance from `p` to the segment from `a` to `b`, on the floor. */
export function areaDist(p: Spot, a: Spot, b: Spot) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    h = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1));
  return hypot(p.x - a.x - h * dx, p.z - a.z - h * dz);
}

/** A store: a pressure cell or a trauma kit. `out` is outside the wreck. */
export interface Store {
  x: number;
  z: number;
  id: number;
  type: 'cell' | 'aid';
  out: boolean;
}

// The deck and the firing range share one table. Unused medical cartridges
// remain on their bases. The pressure cells vent away from the person firing.
/** The stores, by id. */
export const stores: Store[] = (
  [
    [-1.89, 200, 'cell'],
    [1.94, 74, 'cell'],
    [-5.88, -64, 'cell'],
    [5.73, -69.6, 'cell'],
    [-7.4, -107.85, 'cell'],
    [6.14, -106.5, 'cell'],
    [1.78, -49.4, 'aid'],
    [-5.05, -56.2, 'aid'],
    [5.3, -57.8, 'aid'],
    [-4.32, -98.75, 'aid'],
    [4.32, -98.75, 'aid'],
  ] as const
).map(([x, z, type], id) => ({ x, z, id, type, out: z < -85 }));

/** The steps with fighting. */
export const combatSteps: Step[] = [
  'breach',
  'survivors',
  'vault',
  'boss',
  'exit',
  'pad',
  'siege',
  'strafe',
  'extract',
];
/** The steps a frag may be thrown in. */
export const fragSteps: Step[] = ['breach', 'survivors', 'vault', 'boss', 'pad', 'siege'];
/** A frag's clock, seconds: the release from the hand, the hand's recovery, the fuse after release, and its end. */
export const fragClock = { release: 0.62, recover: 1.12, fuse: 1.48, end: 3.68 };

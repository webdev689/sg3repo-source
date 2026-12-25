// The films aboard the vessel, after Raum: it hangs over the world with the Axis's strike burning on it as the
// commander names the dead, the commander comes out of the dark to be known, the two of them talk the Foundries over,
// and the last order. Between them the forms open on the picture that the film before ended on.
import type { Role, Roles } from '../crew/meet.ts';
import { facing } from '../crew/native.ts';
import { rig } from '../crew/atlas.ts';
import type { Camera, Point } from '../render/g.ts';
import { reels, stageOf } from '../../platform/introStage.ts';
import { clamp, ease, hypot, mix, pi } from './shared.ts';
import { shoot, type Shot } from './shots.ts';
import { ABOARD, KNOWN, MARKS, SALUTE, WALKS } from './vesselClock.ts';

/** Where the two of them stand to talk, and where the commander stands at the windows before that. */
const MARK = 1.16,
  TABLE = -9.82;
const WINDOW = [3.15, -12.7] as const;
/** Metres the recruit walks in. */
const IN = 2.23;
/** When each film comes aboard. */
const deck: Readonly<Record<string, number>> = ABOARD;

/** The film whose picture `step` shows, and how far into it, for a file of the first drop or an older one. */
export function aboard(step: string, age: number, intro: boolean): { film: string; u: number } | undefined {
  const stage = stageOf(step);
  if (stage.inPerson) return { film: step, u: age };
  if (stage.form === 'pledge') return { film: 'foundries', u: reels['foundries']! };
  if (intro && (stage.form === 'create' || stage.form === 'history'))
    return { film: 'boarding', u: reels['boarding']! };
  return undefined;
}

/** Whether the film shows the vessel from space `u` seconds in. */
export const fromSpace = (film: string, u: number) => u < (deck[film] ?? 0);

const films: Readonly<Record<string, readonly Shot<Point>[]>> = {
  boarding: [
    // The vessel, small over the world.
    {
      until: 9.6,
      from: [
        [9, 8, 62],
        [5.5, 5.4, 43],
      ],
      to: [
        [0.5, 0.4, 0],
        [0.8, -0.4, 0],
      ],
      fov: 0.56,
    },
    // Along its flank, up to the lit windows of the bridge.
    {
      until: ABOARD.boarding,
      from: [
        [11.5, 4.4, 11.5],
        [3.4, 3.4, 7.8],
      ],
      to: [
        [3.5, 0.7, 0],
        [0.4, 1.7, 0],
      ],
      fov: 0.66,
    },
    // Down out of the dark under the roof. The commander is at the windows, and the recruit reports.
    {
      until: 23.2,
      from: [
        [-0.5, 3.35, -6.85],
        [-0.95, 1.7, -7],
      ],
      to: [
        [0.9, 1.3, -14],
        [1.05, 1.2, -12],
      ],
      fov: 0.98,
      still: 1,
    },
    // The commander, against the burning world.
    {
      until: 28.8,
      from: [
        [1.35, 1.62, -9.6],
        [1.6, 1.6, -10],
      ],
      to: [
        [3.2, 1.5, -13],
        [3.2, 1.5, -13],
      ],
      fov: 0.82,
    },
    // The one who is left.
    {
      until: 35.6,
      from: [
        [0.7, 1.72, -12.3],
        [0.3, 1.66, -11.7],
      ],
      to: [
        [-1.2, 1.32, -9.8],
        [-1.2, 1.36, -9.8],
      ],
      fov: 0.8,
    },
    // They come into the light.
    {
      until: reels['boarding']!,
      from: [
        [1.45, 1.4, -7.5],
        [2, 1.36, -6.9],
      ],
      to: [
        [2.2, 1.2, -11],
        [2.237, 0.922, -9.89],
      ],
      fov: 0.895,
      still: 1,
    },
  ],
  foundries: [
    // The name that was just given to the vessel.
    {
      until: ABOARD.foundries,
      from: [
        [-1.2, 0.9, 10.5],
        [-6.2, 0.45, 9.2],
      ],
      to: [
        [-3.4, -0.3, 0],
        [-5.4, -0.5, 0],
      ],
      fov: 0.62,
    },
    // The marks of the four over the chart table.
    {
      until: 12.7,
      from: [
        [-0.2, 1.62, -6.75],
        [-0.05, 1.56, -7.25],
      ],
      to: [
        [0, 1.42, -11],
        [0, 1.46, -11],
      ],
      fov: 0.96,
    },
    // Over the recruit's shoulder, to the commander.
    {
      until: 17.2,
      from: [
        [-2.35, 1.62, -8.6],
        [-2.2, 1.6, -8.75],
      ],
      to: [
        [0.4, 1.4, -10.4],
        [0.45, 1.4, -10.4],
      ],
      fov: 0.92,
    },
    // And back.
    {
      until: 23.4,
      from: [
        [2.3, 1.64, -8.65],
        [2.15, 1.62, -8.8],
      ],
      to: [
        [-0.4, 1.4, -10.4],
        [-0.45, 1.4, -10.4],
      ],
      fov: 0.92,
    },
    // On to the marks.
    {
      until: reels['foundries']!,
      from: [
        [0, 1.6, -7.05],
        [0, 1.72, -8.2],
      ],
      to: [
        [0, 1.5, -11],
        [0, 1.78, -11],
      ],
      fov: 0.92,
      still: 1,
    },
  ],
  meeting: [
    {
      until: reels['meeting']!,
      from: [
        [-0.12, 1.4, -6.75],
        [0.05, 1.38, -7.1],
      ],
      to: [
        [0, 0.95, -9.82],
        [0, 1, -9.82],
      ],
      fov: 0.86,
    },
  ],
};

/** The camera of the film `u` seconds in: about the vessel's own middle while seen from space, on its deck after. */
export const vesselCamera = (film: string, u: number, steady: boolean): Camera =>
  shoot(films[film]!, u, steady, (place) => place);

/** The walk of `metres` that began `t` seconds ago: the clip's clock, how far along it is, and whether it is over. */
function walked(t: number, metres: number) {
  const { frames, ms, travelPx } = rig.timing.walk;
  const pace = (travelPx! * 0.031 * 1000) / (frames * ms),
    long = metres / pace;
  return { share: clamp(t / long), going: t > 0 && t < long, t };
}

/** The line being said: whose it is, how long ago it began, and whether their mouth is open. */
export interface Said {
  readonly who: string;
  readonly t: number;
  readonly open: boolean;
}

/** What the two of them do `u` seconds into the film. `form` turns the commander to the player's hand, for their look
 *  to be chosen. */
export function vesselCast(film: string, u: number, said: Said | undefined, form: boolean): Roles {
  const at = (x: number, who: string, faces: Role['faces']): Role => {
    const theirs = said?.who === who;
    return {
      x,
      z: TABLE,
      faces,
      clip: theirs ? 'talk' : 'idle',
      t: theirs ? said.t : 0,
      speaking: theirs && said.open,
    };
  };
  // At their marks, each half turned to the other.
  const [commander, recruit] = [at(MARK, 'Venn', -pi / 4), at(-MARK, 'You', pi / 4)];
  if (film === 'meeting') {
    const salute = (at: number, role: Role): Role => (u < at ? role : { ...role, clip: 'salute', t: u - at });
    return [salute(SALUTE.at, commander), salute(SALUTE.at + SALUTE.after, recruit)];
  }
  if (film !== 'boarding') {
    // They look to the marks over the table but for the middle of it, which they say to each other.
    const between = u > 9.2 && u < 25.6;
    return [
      { ...commander, faces: between ? -pi / 2 : (-3 * pi) / 4 },
      { ...recruit, faces: between ? pi / 2 : (3 * pi) / 4 },
    ];
  }
  const came = walked(u - WALKS.recruit, IN);
  const reports: Role =
    came.share < 1
      ? { ...recruit, x: -MARK - IN * (1 - came.share), faces: pi / 2, ...(came.going && { clip: 'walk', t: came.t }) }
      : u < WALKS.commander
        ? { ...recruit, faces: (3 * pi) / 4 }
        : recruit;
  if (form) return [{ ...commander, faces: { turned: facing } }, recruit];
  const [wx, wz] = WINDOW,
    [dx, dz] = [MARK - wx, TABLE - wz];
  const out = walked(u - WALKS.commander, hypot(dx, dz));
  const there = { x: mix(wx, MARK, out.share), z: mix(wz, TABLE, out.share) };
  const shade = 1 - ease((u - KNOWN) / 0.9);
  if (out.going) return [{ ...commander, ...there, shade, faces: Math.atan2(dx, dz), clip: 'walk', t: out.t }, reports];
  // Their back is to the room until the recruit has reported, and then they turn from the glass.
  const turns = u < WALKS.commander ? pi * (1 - 0.25 * Math.round(2 * clamp((u - 25.2) / 0.4))) : 0;
  return [{ ...commander, ...there, shade, faces: -turns }, reports];
}

/** How hard the Axis's strike burns on the world below while each film runs. */
export const woundOf = (film: string) => ({ boarding: 1, foundries: 0.75 })[film] ?? 0.55;

/** How dark the frame is: up from the black that Raum left, and through black from space to the deck. */
export function vesselFade(film: string, u: number) {
  const cut = deck[film];
  if (cut === undefined) return 1 - ease(u / 0.32);
  const into = film === 'boarding' ? 1 - ease((u - 0.25) / 1.9) : 1 - ease(u / 0.5);
  const through = film === 'boarding' ? 0.55 : 0.3;
  return Math.max(into, 1 - ease(Math.abs(u - cut) / through));
}

/** The four Foundries' marks over the table, from port to starboard as the list of them runs, how solid each is as
 *  the talk comes to it: Dorset, Crimson, the Syndicate, the Collective, then all of them for the player to choose. */
export function marksLit(u: number): readonly number[] {
  const shown = ease((u - MARKS.up) / 0.9);
  const named = (from: number, to: number) => ease((u - from) / 0.35) * (1 - ease((u - to) / 0.5));
  const all = ease((u - MARKS.all) / 0.8);
  const called = [named(14, 15.9), named(15.8, 17.4), named(17.4, 23.4), named(9.3, 14.1)];
  return called.map((k) => shown * Math.max(0.34, k, all));
}

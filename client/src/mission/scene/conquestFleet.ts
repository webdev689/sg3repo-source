// A duel over the line of command posts. The fleets keep their places in the world when the
// player moves or turns. Only the room can bring one down, at its own time and impact point.
import { factions } from '../../../../shared/crew/portrait.ts';
import { capitalHull } from '../../gpu/capitalHulls.ts';
import { fleetfall as impact } from '../../platform/battle.ts';
import type { ConquestState } from '../../rules/operation.ts';
import { accents } from '../arms/bladeAtlas.ts';
import { skyVessel } from '../field/airTraffic.ts';
import { burst } from '../field/conflict.ts';
import { cl, cos, hypot, lerpPoint, max, sin, sm, type V } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import type { Place } from '../field/strike.ts';
import { placed } from '../ordnance/jet.ts';
import { dot, heading } from '../ordnance/kit.ts';
import { cruiserAt, screenAt } from '../operations/battleAir.ts';
import { shining } from '../operations/siteKit.ts';
import type { FieldG, G, Point } from '../render/g.ts';
import type { Floor } from '../vehicles/vehicle.ts';
import { column, fragments, pressure, type BattleView } from './conquestEffects.ts';
import { perimeter } from './conquestFire.ts';

type Fleet = Pick<ConquestState<unknown>, 'theater' | 'posts' | 't' | 'ours' | 'theirs' | 'won'>;

/** The cruiser faces along its keel. Bank its wings around that axis. */
function hull(at: V, nose: V, roll: number, scale: number): Place {
  const p = placed({ at, axes: heading(nose, roll) });
  return (a, b, c) => p(-scale * c, scale * b, scale * a);
}

function line(at: V, way: number, t: number, phase: number, team: Fleet['ours']) {
  const { x, y, z, heading, salvo } = cruiserAt(t, way, phase);
  const centre: V = [at[0] + x, at[1] + y, at[2] + z];
  const scale = way > 0 ? 2.7 : 3.35;
  const nose: V = [-way, -0.08, heading];
  const p = hull(centre, nose, 0.11 * way + 0.04 * sin(t * 0.27), scale);
  return { centre, scale, p, paint: accents[team], faction: factions.indexOf(team), salvo };
}

// Anchor the six flashes to the fixed plating closest to the original battery and impact
// positions. Use the same contacts through detail changes and a turn of the habitat drums.
const stations: Point[] = [
  [10, -2, 0],
  [7, -2, 0],
  [4, -2, 0],
  [-9, -1.9, -1],
  [-2, -1.9, -1],
  [5, -1.9, -1],
  [-10, 0, 2],
  [-12, 0, -3],
];
const batteries: Point[][] = [];
function station(faction: number, slot: number): Point {
  const points = (batteries[faction] ??= []);
  const known = points[slot];
  if (known) return known;
  const [x, y, z] = stations[slot]!;
  let best = Infinity,
    contact: Point = [x, y, z];
  for (const face of capitalHull(faction, true).faces) {
    if (face.drum || face.lit) continue;
    for (const p of [face.a, face.b, face.c]) {
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2;
      if (d < best) {
        best = d;
        contact = p;
      }
    }
  }
  return (points[slot] = contact);
}

function salvo(
  g: G,
  attacker: ReturnType<typeof line>,
  defender: ReturnType<typeof line>,
  age: number,
  see: BattleView,
) {
  if (age >= 1.95) return;
  const ink = attacker.paint;
  for (let i = 0; i < 3; i++) {
    const u = (age - i * 0.19) / 1.17;
    if (u < 0 || u > 1.3) continue;
    const a = attacker.p(...station(attacker.faction, i));
    const b = defender.p(...station(defender.faction, i + 3));
    if (u < 1) {
      const head = lerpPoint(a, b, u);
      if (!see(head, 60, 850)) continue;
      if (u > 0) g.rod(lerpPoint(a, b, max(0, u - 0.09)), head, 0.37, shining(parseInt(ink.slice(1), 16)), 4);
      g.glow(...head, 3.9, ink, 0.95);
      if (u < 0.12) g.glow(...a, 8.3, ink, 1.5 - 10 * u);
    } else {
      if (!see(b, 19, 850)) continue;
      const f = cl(1 - (u - 1) / 0.3);
      g.glow(...b, 16 - 7 * f, '#ff7d36', f * 1.5);
      g.glow(...b, 6, '#ffeabd', f * 1.6);
    }
  }
}

/** The low screen flies in echelon. Each ship's line continues beyond the planet's
 * visibility distance before coming back from the other side. */
function screen(g: G, at: V, t: number, see: BattleView, ours: number, theirs: number) {
  const { x, y, z, side: s } = screenAt(t);
  const faction = s > 0 ? ours : theirs;
  for (let i = 0; i < 3; i++) {
    const centre: V = [at[0] + x - s * 31 * i, at[1] + y + i * 5, at[2] + z - s * 19 * i];
    if (!see(centre, 50, 750)) continue;
    const size = i ? 0.51 : 0.69;
    skyVessel(g, g.cam, 'commander', faction, hull(centre, [s, 0.02, 0], s * 0.22, size), size, t);
  }
}

export const touchdown = impact.delay;

/** A diving path with a constant lateral velocity and increasing vertical speed. The bow reaches
 * the announced point at touchdown. A short-lived piece of flying debris leaves no phantom cover. */
export function approach([x, y, z]: Point, age: number, serial: number) {
  const left = max(0, touchdown - age);
  const angle = 0.64 + serial * 2.4;
  const nose: V = [cos(angle), -0.12 - 0.083 * (touchdown - left), sin(angle)];
  const k = 0.88;
  const aft = (16 * k) / hypot(...nose);
  const at: V = [
    x - nose[0] * (left * 36 + aft),
    y + left * (34.2 - 1.494 * left) - nose[1] * aft,
    z - nose[2] * (left * 36 + aft),
  ];
  return { at, nose, k };
}

const bank = (age: number, steady: boolean) => (steady ? 0.5 : -0.28 + age * 0.17);

// At the final angle, the plate that strikes first can lie over a metre below the
// nominal end of the keel. Yaw never changes its height. Find it once per hull and bank.
const contacts: Point[] = [];
function contact(faction: number, steady: boolean): Point {
  const key = faction * 2 + Number(steady);
  const known = contacts[key];
  if (known) return known;
  const zero: V = [0, 0, 0];
  const { nose } = approach(zero, touchdown, 0);
  const p = hull(zero, nose, bank(touchdown, steady), 1);
  const vertical: Point = [p(1, 0, 0)[1], p(0, 1, 0)[1], p(0, 0, 1)[1]];
  let tip: Point = [16, 0, 0],
    height = Infinity;
  for (const { a, b, c, drum } of capitalHull(faction).faces) {
    if (drum) continue;
    for (const v of [a, b, c]) {
      const h = dot(v, vertical);
      if (h < height) {
        height = h;
        tip = v;
      }
    }
  }
  return (contacts[key] = tip);
}

function fleetfall(g: FieldG, state: Fleet, steady: boolean, see: BattleView, floor: Floor) {
  const { x, z, started, serial } = state.theater!;
  const age = state.t - started;
  if (age < 0) return;
  const goal: Point = [x, floor(x, z), z];
  const elapsed = age - touchdown;
  if (elapsed < 0 && see(goal, 36, 340))
    perimeter(g, { x, z, side: 'theirs', progress: cl(age / touchdown), radius: impact.radius }, floor, steady);
  // The bow hits first. Carry the stern down through the crater, and let
  // the contrail already in the sky disperse after the hull has disappeared.
  if (elapsed < 1.9) {
    const { at, nose, k } = approach(goal, age, serial);
    if (see(at, 120, 710)) {
      if (elapsed < 0.88) {
        const faction = factions.indexOf(state.theirs);
        const momentum = max(0, elapsed) * 36;
        const centre: V = [at[0] + nose[0] * momentum, at[1] + nose[1] * momentum, at[2] + nose[2] * momentum];
        const pose = hull(centre, nose, bank(age, steady), k);
        // Ease the contact plate onto the existing dive line in the last two seconds.
        const [fore, up, across] = lerpPoint([16, 0, 0], contact(faction, steady), sm(1 + elapsed / 2));
        const p: Place = (a, b, c) => pose(a + 16 - fore, b - up, c - across);
        skyVessel(g, g.cam, 'capital', faction, p, k, steady ? 0 : age, false);
        g.glow(...p(...station(faction, 6)), 12, '#f76e2c', steady ? 0.61 : 1.29);
        if (!steady) fragments(g, p(...station(faction, 7)), age % 0.88, serial, true);
      }
      const samples = steady ? 5 : 13;
      for (let i = 0; i < samples; i++) {
        const u = i / samples;
        const when = age - 1.68 * u - 0.21;
        if (when >= touchdown) continue;
        const trail = approach(goal, when, serial).at;
        const size = (7 + 14 * u) * sm((1 - u) * 3);
        g.sprite(wisp(i < 2 ? 3 : 4), trail[0], trail[1] - size * 0.37, trail[2], size * 1.6, size);
      }
    }
  }
  if (elapsed < 0 || !see(goal, 50, 520)) return;
  if (!steady && elapsed < 1.4) {
    pressure(g, goal, elapsed * 0.69, impact.radius, serial, floor);
    if (hypot(x - g.cam.x, z - g.cam.z) > 6) {
      burst(g, ...goal, 9.5, elapsed / 1.4, age, 0.87);
      fragments(g, goal, elapsed, serial, true);
    }
  }
  column(g, goal, state.t, 48, steady, elapsed);
}

export function fleet(g: FieldG, state: Fleet, steady: boolean, see: BattleView, floor: Floor) {
  const { theater, t, posts, won } = state;
  if (!theater) return;
  if (theater.event === 2) fleetfall(g, state, steady, see, floor);
  const focus = posts[Math.floor(posts.length / 2)];
  if (!focus) return;
  const centre: V = [focus.x, floor(focus.x, focus.z), focus.z];
  const clock = steady ? 0 : t;
  const ours = line(centre, -1, clock, theater.phase, state.ours);
  const theirs = line(centre, 1, clock, theater.phase, state.theirs);
  for (const ship of [ours, theirs]) {
    if (!see(ship.centre, 120, 850)) continue;
    skyVessel(g, g.cam, 'capital', ship.faction, ship.p, ship.scale, clock);
  }
  if (steady || won !== null || theater.event === 5) return;
  salvo(g, ours, theirs, ours.salvo, see);
  salvo(g, theirs, ours, theirs.salvo, see);
  screen(g, centre, t, see, ours.faction, theirs.faction);
}

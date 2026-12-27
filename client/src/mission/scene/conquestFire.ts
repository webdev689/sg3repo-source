// World-space cues for the army observers. The ground shader still draws the strike's full footprint.
// These marks stand above grass and debris, on the same edge and clock the driver reads on the HUD.
import { sideInk } from '../../platform/postMark.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import { burst } from '../field/conflict.ts';
import { cos, hypot, lerpPoint, max, min, sin, sm, tau } from '../field/kit.ts';
import { wisp } from '../field/paint.ts';
import { airframe } from '../field/strike.ts';
import { shining } from '../operations/siteKit.ts';
import { BOMB, FALL, PIECE } from '../ordnance/clock.ts';
import { aircraft, bomb, drawBomb, placed, wake, flightFade } from '../ordnance/jet.ts';
import { enemyOver, falling, vesselOver } from '../ordnance/sky.ts';
import type { FieldG, G, Point } from '../render/g.ts';
import type { Floor } from '../vehicles/vehicle.ts';
import { fragments, pressure, type BattleView } from './conquestEffects.ts';
import type { Position } from '../ordnance/observer.ts';
import { fireMission } from './strikeCue.ts';

type Mark = NonNullable<ReturnType<typeof fireMission>>;
export function perimeter(
  g: G,
  mark: Pick<Mark, 'x' | 'z' | 'side' | 'progress' | 'radius'>,
  floor: Floor,
  steady: boolean,
) {
  const { x, z, side, progress, radius: r } = mark;
  const colour = sideInk[side],
    ink = shining(parseInt(colour.slice(1), 16));
  const danger = side === 'theirs';
  const size = max(0.052, min(0.19, hypot(g.cam.x - x, g.cam.z - z) * 0.00165));
  const lift = 0.33 + progress * 0.68;
  const at = (a: number): Point => {
    const px = x + cos(a) * r,
      pz = z + sin(a) * r;
    return [px, floor(px, pz) + 0.14, pz];
  };
  // Enemy markers form arrowheads. Allied ones stay flat, even when seen without colour.
  for (let i = 0; i < 12; i++) {
    const angle = (i * tau) / 12;
    const [u, y, w] = at(angle),
      top: Point = [u, y + (danger ? lift : 0), w];
    g.rod(at(angle - 0.15), top, size, ink, 3);
    g.rod(top, at(angle + 0.15), size, ink, 3);
    if (i % 3 === 0) g.glow(...top, 0.78 + progress * 0.86, colour, steady ? 0.38 : 0.64 + progress * 0.45);
  }
  if (hypot(g.cam.x - x, g.cam.z - z) < 2.4) return;
  const y = floor(x, z);
  // A single closing bracket moves down to the impact point. It never changes the danger radius.
  const height = steady ? 1.9 : 1.1 + 6.6 * (1 - progress);
  g.glow(x, y + height, z, 1.6, colour, steady ? 0.45 : 1.24);
  for (const s of [-1, 1]) {
    g.rod(
      [x, y + height, z],
      [x + s * cos(g.cam.yaw) * 0.61, y + height + 0.53, z + s * sin(g.cam.yaw) * 0.61],
      size,
      ink,
      3,
    );
  }
}

/** Smoke follows actual positions of the bomb leaving the belly. The strike layer draws the aircraft and bomb;
 * in a view without that layer the same meshes and flight paths are submitted directly. */
function flyover(g: FieldG, work: StrikeWork, see: BattleView, steady: boolean) {
  const { x, y, z, age, bomber } = work;
  if (!bomber) return;
  const spot: Point = [x, y, z];
  const craft = aircraft(bomber);
  const eye: Point = [g.cam.x, g.cam.y, g.cam.z];
  const path = wake(g, work, craft);
  if (see(craft.at, 35, Infinity)) {
    const p = path[0]!;
    if (!g.strikes) airframe(g, p);
    const fade = flightFade(eye, craft.at);
    if (!steady && fade)
      for (const s of [-1, 1]) {
        g.glow(...p(s * 2.51, 0.16, -6.5), 2.7, '#7ce5ff', 1.46 * fade);
        for (let i = 1; i < path.length; i++) {
          const size = (0.41 + 0.21 * i) * fade;
          g.sprite(wisp(0), ...path[i]!(s * 8.15, 0.2, -2.6), size * 1.8, size);
        }
      }
  }
  const left = BOMB.hits - age;
  const { release } = bomber;
  if (!release || left <= 0 || left > BOMB.falls) return;
  const body = bomb(spot, release, age);
  if (!see(body.at, 32, Infinity)) return;
  if (!g.strikes) drawBomb(g, body);
  const fade = flightFade(eye, body.at);
  if (steady || !fade) return;
  g.glow(...placed(body)(0, 0, -1.25), 1.53, '#ffae53', 1.1 * fade);
  for (let i = 1; i <= 6 && left + 0.04 * i < BOMB.falls; i++) {
    const trail = bomb(spot, release, age - 0.04 * i);
    g.sprite(wisp(3), ...placed(trail)(0, 0, -1.1), (0.32 + 0.1 * i) * fade, (0.31 + 0.08 * i) * fade);
  }
}

/** Let the bright cloud break into individual arcs and a ring of thrown earth, leaving the impact centre clear. */
function detonation(
  g: FieldG,
  at: Point,
  age: number,
  seed: number,
  large: boolean,
  steady: boolean,
  see: BattleView,
  floor: Floor,
) {
  if (age < 0 || age > 2.4 || !see(at, 19, 310)) return;
  const [x, y, z] = at,
    scale = large ? 1 : 0.68;
  const off = hypot(g.cam.x - x, g.cam.z - z);
  if (steady) {
    if (age < 0.52 && off > 4) g.glow(x, y + 0.65, z, 3.6 * scale, '#ffae55', 0.52 * (1 - age / 0.52));
    return;
  }
  if (age < 0.85) {
    if (!g.strikes && off > 4) burst(g, ...at, 4.4 * scale, age / 0.85, age, 0.88);
    pressure(g, at, age, 11 * scale, seed, floor);
    if (off > 3) fragments(g, at, age, seed, true);
    const heat = sm(1 - age / 0.85);
    if (off > 4) g.glow(x, y + 1.3 + age * 4, z, scale * (3.6 + age * 4.5), '#ff662b', 1.3 * heat);
  }
  if (off < 6) return;
  const wind = g.cam.atmosphere?.weather?.wave;
  for (let i = 0; i < 6; i++) {
    const u = (age - i * 0.07) / 2;
    if (u <= 0 || u >= 1) continue;
    const a = i * 2.4 + seed,
      dx = cos(a) * 2,
      dz = sin(a) * 2;
    const size = scale * (0.9 + u * 3.3) * sm((1 - u) * 2.3);
    if (size < 0.06) continue;
    const rise = scale * u * (5 + 3 * sin(i * 5.4));
    g.sprite(
      wisp(i % 3 ? 1 : 3),
      x + u * (dx + (wind?.[0] ?? 1) * 3),
      y + 0.5 + rise,
      z + u * (dz + (wind?.[1] ?? 0) * 3),
      size * 1.3,
      size,
    );
  }
}

export function armyFire(
  g: FieldG,
  works: readonly StrikeWork[] | undefined,
  player: Position,
  steady: boolean,
  see: BattleView,
  floor: Floor,
) {
  if (!works?.length) return;
  const eye: Point = [g.cam.x, g.cam.y, g.cam.z];
  for (const work of works) {
    if (!work.army || work.age < 0) continue;
    // A later shell can endanger this player before the next one the whole army hears about.
    const mark = fireMission(work, player);
    if (mark && see([mark.x, floor(mark.x, mark.z), mark.z], mark.radius + 8, 205)) perimeter(g, mark, floor, steady);
    if (work.slot === PIECE.artillery) {
      flyover(g, work, see, steady);
      detonation(g, [work.x, work.y, work.z], work.age - BOMB.hits, work.seed, true, steady, see, floor);
      continue;
    }
    const rail = work.slot === PIECE.railcannon;
    for (const { foot, at, gun } of work.rounds ?? []) {
      if (!foot || at <= work.age || at - work.age > FALL) continue;
      const ship = (work.army === 'theirs' ? enemyOver : vesselOver)(eye);
      const [head, tail] = rail ? [foot, ship.port] : falling(ship.decks[gun % 3]!, foot, 1 - (at - work.age) / FALL);
      if (!see(head, 115, 440) || hypot(head[0] - eye[0], head[1] - eye[1], head[2] - eye[2]) < 4) continue;
      const glow = rail ? '#94efff' : '#ffae55';
      if (!g.strikes) g.rod(head, tail, rail ? 0.3 : 0.17, shining(rail ? 0x94efff : 0xffae55), 4);
      if (!steady) {
        g.glow(...head, 3.4, glow, 1.56);
        for (let j = 1; j < 6; j++)
          g.glow(...lerpPoint(head, tail, j * (rail ? 0.009 : 0.037)), 3.2 - j * 0.38, glow, 0.88 - j * 0.11);
      }
    }
    for (const { foot, at, gun } of work.landed ?? [])
      if (foot) detonation(g, foot, work.age - at, work.seed + gun, rail, steady, see, floor);
  }
}

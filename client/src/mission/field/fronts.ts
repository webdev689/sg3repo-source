// Background soldiers are the same native 96×80 cells used by the player rig. Rows are the eight
// facings of each team, columns the ready pose, ten shot cels, then twelve 80 ms walking steps.
import { RAUM_MOON } from '../../platform/skyCatalog.ts';
import type { FieldAtlas } from '../crew/fieldAtlas.ts';
import type { Camera, G, Picture, Point } from '../render/g.ts';
import { height } from './ground.ts';
import { atan2, cos, floor, lerpPoint, min, round, sin, tau, type V } from './kit.ts';

// From the sun down to the deck, in the same convention as the lens.
// Use the current stride and action viewed from here even as the camera turns.
export const lightYaw = atan2(-RAUM_MOON.sun[0], RAUM_MOON.sun[2]);

export const fronts = [
  // The survey flies low over this line. The same purple Dorset armour
  // continues on the patrols between this front and the relay apron.
  { x: 0, z: -185, spread: 21, units: 18, teams: [0, 2] },
  { x: -144, z: -245, spread: 24, units: 12, teams: [2, 3] },
  { x: 156, z: -205, spread: 22, units: 12, teams: [1, 0] },
  { x: 79, z: -367, spread: 29, units: 10, teams: [3, 0] },
] as const;
type Front = (typeof fronts)[number];
const unit = 1.84 / 60;
const shots = [
  [0, 20, 40, 60, 80, 110, 140, 180, 220, 260, 320],
  [0, 24, 52, 76, 100, 132, 164, 196, 232, 272, 320],
  [0, 20, 40, 60, 80, 110, 140, 180, 220, 260, 320],
  [0, 20, 42, 64, 88, 112, 140, 168, 200, 234, 270],
] as const;
const light = ['#ff613a', '#ffd393', '#ffab51', '#58ffc0'];
const rifles = ['Crimson', 'Jovian', null, 'Saturnian'] as const;
// Dorset fields a Bulwark here. The shared combat atlas contains the Sentry.
// HipFire/Source/live.js, Dorset/Bulwark, standing h=1, anchor[0] in facing
// order for the four Fire exposures covered by the 83 ms light.
const bulwark = [
  [41, 44, 72, 43, 87, 38, 80, 33, 61, 31, 24, 31, 9, 37, 16, 42],
  [41, 40, 69, 39, 85, 35, 78, 29, 61, 27, 27, 28, 11, 33, 18, 37],
  [41, 39, 68, 38, 84, 34, 78, 29, 61, 27, 28, 27, 12, 31, 18, 36],
  [41, 40, 69, 39, 84, 35, 78, 30, 61, 28, 27, 29, 12, 33, 18, 37],
] as const;

export function hipSocket(rig: Pick<FieldAtlas, 'socket'>, team: number, dir: number, frame: number) {
  const gun = rifles[team];
  if (gun) return rig.socket(gun, 'Fire', dir, -1, frame);
  const row = bulwark[frame - 1]!;
  return [row[2 * dir]!, row[2 * dir + 1]!] as const;
}

// Both infantry sheets place the upper-left corner 48 px left and 72 px
// above the feet. Project the centre of the socket texel on that same plane.
export function barrelPoint([x, y, z]: Point, yaw: number, scale: number, [u, v]: readonly [number, number]): Point {
  const side = (u + 0.5 - 48) * scale;
  return [x + cos(yaw) * side, y + (72 - v - 0.5) * scale, z + sin(yaw) * side];
}

export function combatant(front: Front, i: number, t: number) {
  const s = i % 2 ? 1 : -1,
    team = front.teams[i % 2]!,
    clock = shots[team];
  const local = (round(t * 1e9) / 1e6 + i * 1771 + front.spread * 79) % 7680;
  const moving = local < 1920 || (local >= 3840 && local < 5760);
  const approach = local < 3840 ? min(1, local / 1920) : 1 - min(1, (local - 3840) / 1920);
  const age = local % 1920;
  const onset = age % 960;
  const fired = onset - clock[1];
  const stride = floor(age / 80) % 12;
  // Two steps of 36 native pixels per cycle pair. Reverse through the
  // contact pose when backing out so neither boot jumps a frame at the turn.
  const cel = moving ? 11 + (local >= 3840 ? (12 - stride) % 12 : stride) : clock.findIndex((v) => v > onset);
  // A soldier returns to the held pose between volleys.
  const march = 2.7 + (approach - 0.5) * 2 * 36 * unit;
  const x = front.x + s * (front.spread + 2.16 * floor(i / 2) + sin(i * 31) * 2.18 - march);
  const z = front.z + sin(i * 21 + front.z) * 5.8 + cos(i * 4.31) * 2.2;
  return { x, z, team, cel: Math.max(0, cel), shot: moving ? -1 : fired * 0.001 };
}

/** The angle that somebody at `x`, `z` is seen from, which picks the side drawn of them: along the line from the eye to
 *  them, as far off the way the lens points as they are off the middle of the view. The plane their picture stands in,
 *  and where a barrel ends in it, go by the lens. */
export function sideFrom(eye: Pick<Camera, 'x' | 'z' | 'yaw'>, x: number, z: number) {
  const right = x - eye.x,
    ahead = eye.z - z;
  return right || ahead ? atan2(right, ahead) : eye.yaw;
}

/** The row of somebody who heads `dx`, `dz`, seen from `yaw`. The rigs' rows go S, SE, E, NE, N, NW, W, SW. */
export function facing(dx: number, dz: number, yaw: number) {
  return ((round(((atan2(dx, dz) + yaw) * 8) / tau) % 8) + 8) % 8;
}

export function firefight(g: G, atlas: Picture, t: number, rig: FieldAtlas) {
  const ca = cos(g.cam.yaw),
    sa = sin(g.cam.yaw);
  for (const front of fronts) {
    const projected = g.project(front.x, height(front.x, front.z), front.z);
    if (projected.depth < -65) continue;
    const visible = projected.k > 0.8;
    for (let i = 0; i < front.units; i++) {
      const { x, z, team, cel, shot } = combatant(front, i, t);
      const target = combatant(front, i ^ 1, t);
      const y = height(x, z);
      const dir = facing(target.x - x, target.z - z, sideFrom(g.cam, x, z));
      const row = team * 8 + dir;
      const side = (side: number, v: number): V => [x + ca * side * unit, y + v * unit, z + sa * side * unit];
      if (visible) {
        g.tile(atlas, side(-48, 72), side(48, 72), side(48, -8), side(-48, -8), [
          cel / 23,
          row / 32,
          (cel + 1) / 23,
          (row + 1) / 32,
        ]);
        const litRow = team * 8 + facing(target.x - x, target.z - z, lightYaw);
        g.cast(atlas, x, y - 8 * unit, z, 96 * unit, 80 * unit, [
          cel / 23,
          litRow / 32,
          (cel + 1) / 23,
          (litRow + 1) / 32,
        ]);
        g.contact(x, y + 0.021, z, 21 * unit, 0.29, 1, [atlas, cel * 96 + 48, row * 80 + 72]);
      }
      if (shot < 0 || shot > 0.37) continue;
      const hit: V = [target.x, height(target.x, target.z) + 0.86, target.z];
      const color = light[team]!;
      // The light rides the recoiling barrel. The tracer left on Fire cel 1.
      if (shot < 0.083) {
        const flash = barrelPoint([x, y, z], g.cam.yaw, unit, hipSocket(rig, team, dir, cel - 1));
        g.glow(...flash, 2.36, color, 1.65);
      }
      if (shot > 0 && shot < 0.244) {
        const muzzle = barrelPoint([x, y, z], g.cam.yaw, unit, hipSocket(rig, team, dir, 1));
        const head = lerpPoint(muzzle, hit, min(1, shot / 0.217));
        const tail = lerpPoint(muzzle, hit, Math.max(0, (shot - 0.027) / 0.217));
        g.rod(head, tail, 0.068, color, 3);
        g.glow(...head, 0.92, color, 0.86);
      }
      if (shot > 0.216) g.glow(...hit, 1.7, '#ffae5c', (1.39 * (0.37 - shot)) / 0.154);
    }
  }
}

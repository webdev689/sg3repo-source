// Background soldiers are the same native 96×80 cells used by the player rig. Rows are the eight
// facings of each team, columns the ready pose, ten shot cels, then twelve 80 ms walking steps.
import type { G, Picture } from '../render/g.ts';
import { height } from './ground.ts';
import { atan2, cos, floor, lerpPoint, min, round, sin, tau, type V } from './kit.ts';

export const fronts = [
  { x: 0, z: -185, spread: 21, units: 18, teams: [0, 1] },
  { x: -144, z: -245, spread: 24, units: 12, teams: [2, 3] },
  { x: 156, z: -205, spread: 22, units: 12, teams: [1, 2] },
  { x: 79, z: -367, spread: 29, units: 10, teams: [3, 0] },
] as const;
type Front = (typeof fronts)[number];
const shots = [
  [0, 20, 40, 60, 80, 110, 140, 180, 220, 260, 320],
  [0, 24, 52, 76, 100, 132, 164, 196, 232, 272, 320],
  [0, 20, 40, 60, 80, 110, 140, 180, 220, 260, 320],
  [0, 20, 42, 64, 88, 112, 140, 168, 200, 234, 270],
] as const;
const light = ['#ff613a', '#ffd393', '#ffab51', '#58ffc0'];

export function combatant(front: Front, i: number, t: number) {
  const s = i % 2 ? 1 : -1,
    team = front.teams[i % 2]!,
    clock = shots[team];
  const local = (t * 1000 + i * 1771 + front.spread * 79) % 7680;
  const moving = local < 1920 || (local >= 3840 && local < 5760);
  const approach = local < 3840 ? min(1, local / 1920) : 1 - min(1, (local - 3840) / 1920);
  const age = local % 1920;
  const onset = age % 960;
  const fired = onset - clock[1];
  const stride = floor(age / 80) % 12;
  const cel = moving ? 11 + (local >= 3840 ? 11 - stride : stride) : clock.findIndex((v) => v > onset);
  // A soldier returns to the held pose between volleys.
  const x = front.x + s * (front.spread + 2.16 * floor(i / 2) + sin(i * 31) * 2.18 - 5.4 * approach);
  const z = front.z + sin(i * 21 + front.z) * 5.8 + cos(i * 4.31) * 2.2;
  return { x, z, s, team, cel: Math.max(0, cel), shot: moving ? -1 : fired * 0.001 };
}

/** Native rig rows are ordered S, SE, E, NE, N, NW, W, SW. */
export function facing(dx: number, dz: number, yaw: number) {
  return ((round(((atan2(dx, dz) + yaw) * 8) / tau) % 8) + 8) % 8;
}

export function firefight(g: G, atlas: Picture, t: number) {
  const ca = cos(g.cam.yaw),
    sa = sin(g.cam.yaw);
  for (const front of fronts) {
    const projected = g.project(front.x, height(front.x, front.z), front.z);
    if (projected.depth < -65) continue;
    const visible = projected.k > 0.8;
    for (let i = 0; i < front.units; i++) {
      const { x, z, team, cel, shot, s } = combatant(front, i, t);
      const target = combatant(front, i ^ 1, t);
      const y = height(x, z);
      const row = team * 8 + facing(target.x - x, target.z - z, g.cam.yaw);
      const unit = 1.84 / 60;
      const side = (side: number, v: number): V => [x + ca * side * unit, y + v * unit, z + sa * side * unit];
      if (visible) {
        g.tile(atlas, side(-48, 72), side(48, 72), side(48, -8), side(-48, -8), [
          cel / 23,
          row / 32,
          (cel + 1) / 23,
          (row + 1) / 32,
        ]);
        g.quad(
          [x - 0.41, y + 0.025, z - 0.18],
          [x + 0.4, y + 0.025, z - 0.18],
          [x + 0.52, y + 0.025, z + 0.12],
          [x - 0.35, y + 0.025, z + 0.12],
          '#28252b',
        );
      }
      if (shot < 0 || shot > 0.37) continue;
      const muzzle: V = [x - s * 1.03, y + 1.16, z];
      const hit: V = [target.x, height(target.x, target.z) + 0.86, target.z];
      const color = light[team]!;
      if (shot < 0.083) g.glow(...muzzle, 2.36, color, 1.65);
      if (shot > 0 && shot < 0.244) {
        const head = lerpPoint(muzzle, hit, min(1, shot / 0.217));
        const tail = lerpPoint(muzzle, hit, Math.max(0, (shot - 0.027) / 0.217));
        g.rod(head, tail, 0.068, color, 3);
        g.glow(...head, 0.92, color, 0.86);
      }
      if (shot > 0.216) g.glow(...hit, 1.7, '#ffae5c', (1.39 * (0.37 - shot)) / 0.154);
    }
  }
}

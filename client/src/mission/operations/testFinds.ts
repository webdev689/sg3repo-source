// Compare the room's local view with all the authored storage in the mission, including unvisited floors.
import type { Find } from '../../../../shared/missionPay.ts';
import { standsWhole, type FieldPart } from './fieldDamage.ts';
import { distance, type XZ } from './land.ts';
import { searchPoint } from './searchPlaces.ts';
import type { OpenGround } from './sortiePlan.ts';

export function checkSources(
  at: string,
  ground: OpenGround,
  parts: readonly FieldPart[],
  containers: readonly Find[],
  told: readonly Find[],
  player: XZ & { motion?: { height: number } },
  within: (x: number, z: number) => number = ground.within,
) {
  const actual = containers.filter((one) => one.solid !== undefined);
  // Some houses stand across a canyon or up a cliff from everything the squad can walk to.
  const walk = [...ground.room.keys()].filter((id) => ground.room[id] === 2).map((id) => ground.place(id));
  const fitted = parts.flatMap((part, solid) => {
    if (!part.storage || part.storageY === undefined || !standsWhole(part)) return [];
    const spot = searchPoint(part.x, part.z, part.yaw);
    if (within(spot.x, spot.z) <= 0.5 || ground.shut[ground.near(spot)] !== 0) return [];
    return walk.some((other) => distance(other, spot) < 9) ? [solid] : [];
  });
  if (actual.length !== fitted.length || actual.some((one, i) => one.solid !== fitted[i]))
    throw new Error(at + ' missing a standing fitting, or searches one nobody gets to');
  for (const find of actual) {
    const part = parts[find.solid!]!;
    if (
      part.storage !== find.container ||
      (part.storey ?? 0) !== find.storey ||
      find.y === undefined ||
      Math.abs(part.storageY! - find.y) >= 0.001
    )
      throw new Error(at + ' wrong floor or fitting for ' + part.id);
  }
  const shown = containers.filter(
    (one) => one.y === undefined || (Math.abs(one.y - player.motion!.height) <= 4.5 && distance(one, player) <= 96),
  );
  const sources = told.filter((one) => one.container);
  if (!sources.length || sources.length !== shown.length) throw new Error(at + ' wrong number of local sources');
  for (const [i, one] of sources.entries()) {
    const expected = shown[i]!;
    const level =
      one.y === undefined
        ? expected.y === undefined && ground.room[ground.near(one)] === 2
        : expected.y !== undefined && Math.abs(one.y - expected.y) < 0.001;
    if (
      !level ||
      one.container !== expected.container ||
      one.solid !== expected.solid ||
      one.storey !== expected.storey ||
      distance(one, expected) >= 0.01
    )
      throw new Error(at + ' wrong source at display index ' + i);
  }
}

// The mission packet around the surveyor. It moves in whole squares, keeping the soldier, the vehicle and both of
// their clocks. Only nearby solids are needed, including those the camera boom can touch behind a fast Panther.
import { partCode, solidKind, type FieldWear } from '../../client/src/mission/operations/fieldDamage.ts';
import { impassable, type Flood } from '../../client/src/mission/operations/tide.ts';
import { footing } from '../../client/src/mission/operations/footing.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import { Bytes, pitch } from '../../client/src/mission/operations/missionGround.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { Stand, Standing } from '../../client/src/mission/operations/structures.ts';

const reach = 48;
export const refresh = 24;

export function nearby(places: readonly Standing[], at: XZ, add: (part: Stand, kind: number) => void) {
  for (const place of places) {
    if (distance(at, place.at) > place.far + reach + 32) continue;
    const kind = place.of === 'deck' ? solidKind.deck : solidKind.shell;
    for (const p of place.stands) if (distance(at, p) <= reach + Math.hypot(p.w, p.d) / 2) add(p, kind);
  }
}

/** The campaign's Land::read packet. A breach in the survey remains owned by FieldDamage. Send only standing
 * geometry, as contact shells, so that moving the sample window cannot restore a breach or hide a panel. */
export function walkGround(region: Region, damage: FieldWear, places: readonly Standing[], at: XZ, pool?: Flood) {
  const bytes = new Bytes(),
    steep = footing(region),
    city = region.landmarks.find((place) => place.city)?.city,
    side = 1 + (reach * 2) / pitch,
    edge = region.radius - 2,
    first = (n: number) => Math.round(n / pitch) * pitch - reach,
    west = first(at.x),
    north = first(at.z),
    flags = new Uint8Array(side * side);
  bytes.whole(2).metres(west, north, pitch).whole(side, side);
  for (let i = 0; i < flags.length; i++) {
    const x = west + (i % side) * pitch,
      z = north + Math.floor(i / side) * pitch,
      y = damage.bed(x, z);
    bytes.centimetres(y);
    const closed =
      Math.max(Math.abs(x), Math.abs(z)) >= edge || y < -0.5 || y > 327.67 || (pool && impassable(pool, x, z, y));
    // The cutting stays paved beneath its bridges. Land reads bit 4 to let a soldier leave under a deck.
    flags[i] = (closed ? 1 : steep(x, z) ? 9 : 0) | (city?.sunk(x, z) ? 18 : region.roadDistance(x, z) < 5 ? 2 : 0);
  }
  for (const flag of flags) bytes.byte(flag);
  bytes.whole(4);
  for (let i = 0; i < 4; i++) bytes.turn((i * Math.PI) / 2).metres(edge);
  const solids: Stand[] = [],
    kinds: number[] = [];
  for (const p of damage.parts) {
    if (
      Math.abs(p.x - at.x) > reach + (p.w + p.d) / 2 ||
      Math.abs(p.z - at.z) > reach + (p.w + p.d) / 2 ||
      !damage.stands(p)
    )
      continue;
    solids.push(p);
    kinds.push(p.stair || p.kind === 'deck' ? partCode(p, true) : solidKind.shell);
  }
  nearby(places, at, (p, kind) => {
    solids.push(p);
    kinds.push(kind);
  });
  bytes.whole(solids.length);
  for (const [index, p] of solids.entries())
    bytes.whole(kinds[index]!).metres(p.x, p.y, p.z, p.w, p.h, p.d).turn(p.yaw);
  bytes.whole(0);
  return { land: bytes.done(), solids };
}

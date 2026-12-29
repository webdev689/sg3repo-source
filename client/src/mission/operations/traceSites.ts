// A glance toward the open drawer or engraved rail must come from the same floor.
// The prop and the inspection use this one point on an unused part of the bulkhead.
import { deck, wall, type ExpeditionPlan, type Room, type Side } from './expeditionPlan.ts';
import { elevation } from './shiftStrata.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { lookout } from './shiftVistas.ts';

type Trace = {
  room: Room;
  side: Side;
  type: 'trace' | 'keepsake';
  x: number;
  z: number;
  u: number;
  nx: number;
  nz: number;
  floor: number;
};

const axes = {
  N: [0, 1],
  E: [-1, 0],
  S: [0, -1],
  W: [1, 0],
} as const;

const editions = new WeakMap<ExpeditionPlan, Trace[]>();

function place(plan: ExpeditionPlan, room: Room, type: Trace['type']): Trace | undefined {
  const works = evidenceWall(room);
  const glass = lookout(room, plan);
  // Prefer blank walls. On a busy service deck the sealed panel can tuck into either
  // outer corner of the doorway, clear of its sign, three-metre opening and lintel.
  for (const side of (Object.keys(axes) as Side[]).sort(
    (a, b) => Number(room.opens.includes(a)) - Number(room.opens.includes(b)),
  )) {
    if (side === works || side === glass) continue;
    const [nx, nz] = axes[side];
    const width = nx ? room.d : room.w;
    const depth = ((nx ? room.w : room.d) - wall) * 0.5;
    const free = room.opens.includes(side) ? [] : [0, 3, -3];
    for (const u of [...free, width / 2 - 2.6, 2.6 - width / 2]) {
      if (room.opens.includes(side) && Math.abs(u) < 7.7) continue;
      const x = room.x + u * nz - depth * nx;
      const z = room.z - u * nx - depth * nz;
      if (
        room.cover.some(
          (c) => Math.abs(x + nx * 1.65 - c.x) < c.w / 2 + 1.65 && Math.abs(z + nz * 1.65 - c.z) < c.d / 2 + 1.65,
        )
      )
        continue;
      return { room, side, type, u, x, z, nx, nz, floor: deck + elevation(plan, room.z) };
    }
  }
  return undefined;
}

export function traceSites(plan: ExpeditionPlan) {
  const cached = editions.get(plan);
  if (cached) return cached;
  const sites: Trace[] = [];
  const preferred = {
    wreck: ['berths', 'ward', 'mess', 'store', 'chapel'],
    cave: ['drill', 'gallery', 'pump', 'store', 'berths'],
    derelict: ['freight', 'mess', 'store', 'berths', 'ward'],
  };
  for (const type of ['trace', 'keepsake'] as const) {
    const roles = type === 'trace' ? preferred[plan.site] : ['ward', 'berths', 'store', 'mess', 'lock', 'freight'];
    const pool = plan.rooms.filter(
      (r) =>
        !r.crossing &&
        !sites.some((s) => s.room === r) &&
        !['box', 'arrival', 'roll', 'relay', 'release'].includes(r.role),
    );
    const rank = (r: Room) => (roles.indexOf(r.role) < 0 ? 20 : roles.indexOf(r.role));
    pool.sort((a, b) => rank(a) - rank(b) || a.opens.length - b.opens.length);
    for (const room of pool) {
      const found = place(plan, room, type);
      if (found) {
        sites.push(found);
        break;
      }
    }
  }
  editions.set(plan, sites);
  return sites;
}

type Observer = { x: number; z: number; yaw?: number; pitch?: number; motion?: { kind: string; height: number } };
export function viewing(s: Pick<Trace, 'floor' | 'x' | 'z' | 'nx' | 'nz'>, p: Observer) {
  if (
    p.yaw === undefined ||
    Math.abs(p.pitch ?? 0) > 0.72 ||
    p.motion?.kind !== 'ground' ||
    Math.abs(s.floor - p.motion.height) > 0.08
  )
    return false;
  const x = p.x - s.x,
    z = p.z - s.z;
  const normal = x * s.nx + z * s.nz;
  if (normal < 0.35 || normal > 2.9 || Math.abs(x * s.nz - z * s.nx) > 1.42) return false;
  return Math.cos(p.yaw) * z - Math.sin(p.yaw) * x > Math.hypot(x, z) * 0.83;
}

export function examining(plan: ExpeditionPlan, p: Observer) {
  return traceSites(plan).find((s) => viewing(s, p));
}

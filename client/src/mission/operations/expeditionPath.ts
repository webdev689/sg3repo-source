// Interior directions go via open doorways. A bearing straight to the next console can point into a wall.
// The map and compass read this same path. The room owns all changes to the doors.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { ExpeditionPlan, Door, Hall, Room } from './expeditionPlan.ts';
import { distance, type XZ } from './land.ts';
import type { Way } from './ways.ts';

type Locks = Pick<ExpeditionState, 'powered' | 'recovered' | 'shortcut'>;
export function unsealed(door: Door, state: Locks) {
  return door.kind === 'relay' ? state.powered : door.kind === 'roll' ? state.recovered : state.shortcut;
}
const contains = (r: Room | Hall, point: XZ) =>
  Math.abs(r.x - point.x) <= r.w / 2 && Math.abs(r.z - point.z) <= r.d / 2;

// A standing soldier needs room for their shoulders. A projected floor marking only needs a clear line.
export function crosses(c: XZ & { w: number; d: number }, from: XZ, to: XZ, margin = 0) {
  let low = 0,
    high = 1;
  for (const axis of ['x', 'z'] as const) {
    const delta = to[axis] - from[axis];
    const centre = c[axis] - from[axis];
    const half = (axis === 'x' ? c.w : c.d) / 2 + margin;
    if (delta === 0) {
      if (Math.abs(centre) >= half) return false;
      continue;
    }
    const a = (centre - half) / delta,
      b = (centre + half) / delta;
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
    if (low >= high) return false;
  }
  return true;
}

function clearToCase(room: Room, from: XZ, to: XZ) {
  return !room.cover.some((c) => crosses(c, from, to, 0.38));
}

export function directions(plan: ExpeditionPlan) {
  const { halls, rooms, doors } = plan;
  const links = halls.map((h) => ({
    h,
    gate: doors.find((d) => d.x === h.x && d.z === h.z),
    cost: distance(rooms[h.a]!, rooms[h.b]!),
  }));
  const exits = rooms.map(({ id }) =>
    links
      .filter(({ h }) => h.a === id || h.b === id)
      .map(({ h, gate, cost }) => ({ next: h.a === id ? h.b : h.a, gate, cost })),
  );
  const at = (point: XZ) => rooms.find((r) => contains(r, point));
  const routes = new Map<number, { cost: number[]; step: number[] }>();
  function table(target: number, locks: Locks) {
    const key = target * 8 + Number(locks.powered) + Number(locks.recovered) * 2 + Number(locks.shortcut) * 4;
    const prior = routes.get(key);
    if (prior) return prior;
    const cost = rooms.map(() => Infinity),
      step = rooms.map(() => -1),
      remain = new Set(rooms.map((o) => o.id));
    cost[target] = 0;
    while (remain.size) {
      let best = -1;
      for (const i of remain) if (cost[i]! < (cost[best] ?? Infinity)) best = i;
      if (best < 0) break;
      remain.delete(best);
      for (const { next, gate, cost: walk } of exits[best]!) {
        if (gate && !unsealed(gate, locks)) continue;
        const via = cost[best]! + walk;
        if (cost[next]! > via) {
          cost[next] = via;
          step[next] = best;
        }
      }
    }
    const result = { cost, step };
    routes.set(key, result);
    return result;
  }
  return (from: XZ, to: XZ, locks: Locks): Way => {
    const goal = at(to),
      start = at(from);
    if (!goal) return [];
    const offset = to.x !== goal.x || to.z !== goal.z;
    if (offset && start === goal && clearToCase(goal, from, to)) return [[to.x, to.z]];
    const { cost, step } = table(goal.id, locks);
    let here = start;
    if (!here) {
      const link = links.find(({ h }) => contains(h, from));
      if (!link) return [];
      const { h, gate } = link;
      const value = (room: Room) => {
        if (gate && !unsealed(gate, locks)) {
          const side = h.alongX ? 'x' : 'z';
          if ((room[side] - gate[side]) * (from[side] - gate[side]) < 0) return Infinity;
        }
        return cost[room.id]! + distance(from, room);
      };
      const a = rooms[h.a]!,
        b = rooms[h.b]!;
      const da = value(a),
        db = value(b);
      // On the wrong side of a closed seal both candidates cost infinity. A tie
      // must not snap to the reachable room on the opposite side of the door.
      if (!Number.isFinite(Math.min(da, db))) return [];
      here = da < db ? a : b;
    }
    if (!Number.isFinite(cost[here.id]!)) return [];
    const path: Way = [];
    if (start && Math.abs(from.x - start.x) > 3 && Math.abs(from.z - start.z) > 3) {
      // Each quadrant contains at most one solid. Reach the open cross by the
      // shorter safe axis, including when the objective is in this same room.
      const c = start.cover.find(
        (o) => (o.x - start.x) * (from.x - start.x) > 0 && (o.z - start.z) * (from.z - start.z) > 0,
      );
      const dx = Math.abs(from.x - start.x),
        dz = Math.abs(from.z - start.z);
      const acrossX = !c || dx < Math.abs(c.x - start.x) - c.w / 2 || Math.abs(from.z - c.z) >= c.d / 2 + 0.4;
      const acrossZ = !c || dz < Math.abs(c.z - start.z) - c.d / 2 || Math.abs(from.x - c.x) >= c.w / 2 + 0.4;
      // A standing player may have less than the preferred 40 cm of clearance.
      // If neither margin fits, keep the axis with the larger actual gap fixed.
      const alongX = acrossX
        ? !acrossZ || dx < dz
        : !acrossZ && c && Math.abs(from.z - c.z) - c.d / 2 >= Math.abs(from.x - c.x) - c.w / 2;
      if (alongX) path.push([start.x, from.z]);
      else path.push([from.x, start.z]);
    }
    if (start && start !== goal) {
      // The cached costs start at room centres. At a fork price the first leg from
      // the soldier's actual position on the clear cross, just as in the hall.
      const [x, z] = path[0] ?? [from.x, from.z];
      let first = step[start.id]!,
        best = Infinity;
      let turn: [number, number] | undefined;
      for (const { next, gate } of exits[start.id]!) {
        if ((gate && !unsealed(gate, locks)) || step[next] === start.id) continue;
        const room = rooms[next]!;
        const alongX = room.z === start.z;
        const across = alongX ? Math.abs(z - room.z) : Math.abs(x - room.x);
        const along = alongX ? Math.abs(x - room.x) : Math.abs(z - room.z);
        const sideways = across > 2.2;
        const via = cost[next]! + (sideways ? along + across : Math.hypot(along, across));
        if (via < best || (via === best && next === step[start.id])) {
          best = via;
          first = next;
          turn = sideways ? (alongX ? [x, start.z] : [start.x, z]) : undefined;
        }
      }
      if (turn) path.push(turn);
      here = rooms[first]!;
    }
    while (here !== goal) {
      path.push([here.x, here.z]);
      here = rooms[step[here.id]!]!;
    }
    // The case and caches sit beside the station. Do not aim diagonally at
    // them through the jamb from a different room.
    const last = path.at(-1);
    if (offset && (start !== goal || !last || (last[0] !== to.x && last[1] !== to.z))) path.push([goal.x, goal.z]);
    if (!last || last[0] !== to.x || last[1] !== to.z) path.push([to.x, to.z]);
    return path;
  };
}

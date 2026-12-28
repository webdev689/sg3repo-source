// Interior directions go via open doorways. A bearing straight to the next console can point into a wall.
// The map and compass read this same path. The room owns all changes to the doors.
import type { ExpeditionState } from '../../rules/operation.ts';
import { wall, opening, type ExpeditionPlan, type Door, type Hall, type Room } from './expeditionPlan.ts';
import { distance, type XZ } from './land.ts';
import { clearAisle, crosses, footprint, type Footprint } from './shiftClearance.ts';
import { shiftStores } from './shiftStorage.ts';
import { discovered } from './shiftService.ts';
import { descend } from './shiftReturn.ts';
import { gallery } from './shiftGalleries.ts';
import type { Way } from './ways.ts';

export { crosses };

type Locks = Pick<ExpeditionState, 'powered' | 'recovered' | 'shortcut' | 'incident' | 'contract'>;
export function unsealed(door: Door, state: Locks) {
  return door.kind === 'relay'
    ? (state.incident?.intake ?? state.powered)
    : door.kind === 'roll'
      ? state.recovered
      : state.shortcut;
}
const contains = (r: Room | Hall, point: XZ) =>
  Math.abs(r.x - point.x) <= r.w / 2 && Math.abs(r.z - point.z) <= r.d / 2;

export function onCrossing(room: Room, point: XZ) {
  return !!room.crossing && (point.z - room.z) * room.crossing.side > 3 && contains(room, point);
}

// A court has several solids in one quadrant. Treat the full skirt as
// occupied even when the lift is down, since it can rise during the walk.
// Passengers and the final stair tread are handled first by descend().
const obstacles = new WeakMap<Room, Footprint[]>();
function courtAisle(plan: ExpeditionPlan, room: Room, from: XZ): Way | undefined {
  if (room.form !== 'court' || Math.abs(from.x - room.x) <= 3 || Math.abs(from.z - room.z) <= 3) return;
  let solids = obstacles.get(room);
  if (!solids) {
    solids = [...room.cover];
    for (const span of gallery(room, plan).spans) {
      if (span.top > span.h) continue;
      solids.push({ x: room.x + span.u, z: room.z + span.v, w: span.w, d: span.d });
    }
    obstacles.set(room, solids);
  }
  return clearAisle(room, from, solids, wall);
}

function clearToCase(room: Room, from: XZ, to: XZ) {
  return (
    !room.cover.some((c) => crosses(c, from, to, 0.38)) && !room.crossing?.pads.some((p) => crosses(p, from, to, 0.38))
  );
}

// The platforms share columns. If one blocks the walk back to the aisle, step
// sideways into the nearer gap before turning. Use the widest face in that
// column so a wider landing one row ahead cannot catch a shoulder. On the exact
// centerline of an odd bank both gaps are equally near. Use the east one.
function backToAisle(room: Room, from: XZ, path: Way) {
  const { pads } = room.crossing!;
  const aisle = { x: from.x, z: room.z };
  const block = pads.find((p) => crosses(p, from, aisle, 0.4));
  if (block) {
    let half = block.w / 2;
    for (const pad of pads) if (pad.x === block.x) half = Math.max(half, pad.w / 2);
    const side = Math.sign(from.x - block.x || room.x - block.x || 1);
    aisle.x = block.x + side * (half + 0.7);
    path.push([aisle.x, from.z]);
  }
  path.push([aisle.x, aisle.z]);
}

export function directions(plan: ExpeditionPlan) {
  const { halls, rooms, doors } = plan;
  const fittings = new Map<Room, Footprint | undefined>();
  function fixture(room: Room) {
    if (!fittings.has(room)) {
      const body = shiftStores(plan).find((s) => s.room === room)?.part;
      fittings.set(room, body ? footprint(body) : undefined);
    }
    return fittings.get(room);
  }
  const service = halls.find((h) => h.service);
  const links = halls.map((h) => ({
    h,
    gate: doors.find((d) => d.x === h.x && d.z === h.z),
    cost: distance(rooms[h.a]!, rooms[h.b]!),
  }));
  const exits = rooms.map(({ id }) =>
    links
      .filter(({ h }) => h.a === id || h.b === id)
      .map(({ h, gate, cost }) => ({ next: h.a === id ? h.b : h.a, gate, cost, h })),
  );
  const at = (point: XZ) => rooms.find((r) => contains(r, point));
  const routes = new Map<number, { cost: number[]; step: number[] }>();
  function table(target: number, locks: Locks) {
    const key =
      target * 16 +
      8 * Number(!!service && discovered(service)) +
      Number(locks.incident?.intake ?? locks.powered) +
      Number(locks.recovered) * 2 +
      Number(locks.shortcut) * 4;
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
      for (const { next, gate, cost: walk, h } of exits[best]!) {
        if (!discovered(h)) continue;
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
    const onCourse = start && onCrossing(start, from);
    const descent = start && (descend(plan, start, from) ?? courtAisle(plan, start, from));
    const fitting =
      start &&
      !start.crossing &&
      start.form !== 'court' &&
      ((start === goal && offset) || (Math.abs(from.x - start.x) > 3 && Math.abs(from.z - start.z) > 3))
        ? fixture(start)
        : undefined;
    if (
      !descent &&
      (offset || onCourse) &&
      start === goal &&
      clearToCase(goal, from, to) &&
      (!fitting || !crosses(fitting, from, to, 0.23))
    ) {
      // An off-axis search point can pull a soldier sideways into either
      // jamb. Enter along the safe aisle first, then turn toward the find.
      // Limit this correction to the actual opening. Beside a closed
      // wall the direct line can be clear while a crate blocks the centre.
      const dx = Math.abs(from.x - goal.x);
      const dz = Math.abs(from.z - goal.z);
      if (
        offset &&
        ((dx <= opening / 2 && dz > (goal.d - wall) / 2 - 0.38) ||
          (dz <= opening / 2 && dx > (goal.w - wall) / 2 - 0.38))
      )
        return [
          [goal.x, goal.z],
          [to.x, to.z],
        ];
      return [[to.x, to.z]];
    }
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
    if (descent) path.push(...descent);
    else if (start && onCourse) {
      backToAisle(start, from, path);
    } else if (start && Math.abs(from.x - start.x) > 3 && Math.abs(from.z - start.z) > 3) {
      // Each quadrant has at most one piece of cover. Reach the open cross by the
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
      const via = alongX ? { x: start.x, z: from.z } : { x: from.x, z: start.z };
      // A locker can stand between the back of a crate and the cross.
      // Check the extra body only on the leg that would hit it.
      const detour =
        fitting && crosses(fitting, from, via, 0.23)
          ? clearAisle(start, from, [...start.cover, fitting], wall)
          : undefined;
      if (detour) path.push(...detour);
      else path.push([via.x, via.z]);
    }
    if (start && start !== goal) {
      // The cached costs start at room centres. At a fork price the first leg from
      // the soldier's actual position on the clear cross, just as in the hall.
      const [x, z] = path.at(-1) ?? [from.x, from.z];
      let first = step[start.id]!,
        best = Infinity;
      let turn: [number, number] | undefined;
      for (const { next, gate, h } of exits[start.id]!) {
        if (!discovered(h)) continue;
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

// Looking ahead smooths the compass on a clear floor. Before skipping a
// short bend, verify that the shortcut clears the soldier's shoulders.
// The caller already shortens its stride on stairs and jumping courses.
export function routePoint(plan: ExpeditionPlan, from: XZ, route: Way | undefined, lookAhead: number) {
  if (!route?.length) return;
  const far = route.findIndex(([x, z]) => Math.hypot(from.x - x, from.z - z) > lookAhead);
  let index = far < 0 ? route.length - 1 : far;
  if (!index) return route[0];
  const room = plan.rooms.find((r) => contains(r, from));
  if (!room || room.crossing || room.form === 'court') return route[index];
  const part = shiftStores(plan).find((s) => s.room === room)?.part;
  const body = part && footprint(part);
  while (index > 0) {
    const [x, z] = route[index]!;
    const to = { x, z };
    if (!(body && crosses(body, from, to, 0.23)) && !room.cover.some((c) => crosses(c, from, to, 0.23))) break;
    index--;
  }
  return route[index];
}

// Use the same freight decision in the wrist, the compass and the return
// lights. During boarding allow eight metres to operate the release.
export function walkDistance(from: XZ, to: XZ, path: Way | undefined, required = false) {
  if (!path?.length) return required ? Infinity : Math.hypot(from.x - to.x, from.z - to.z);
  let total = 0,
    prev = from;
  for (const [x, z] of path) {
    total += Math.hypot(x - prev.x, z - prev.z);
    prev = { x, z };
  }
  return total;
}
// Compare walkable routes, even when one station is just across a sealed
// threshold. Only a caller with no route data can use the direct distance.
function closer(from: XZ, first: XZ, second: XZ, route: (a: XZ, b: XZ) => Way | undefined) {
  const metres = (point: XZ) => {
    const path = route(from, point);
    return walkDistance(from, point, path, path !== undefined);
  };
  return metres(first) <= metres(second);
}

export function orderFor(
  plan: ExpeditionPlan,
  s: Locks & Pick<ExpeditionState, 'exit'>,
  from: XZ,
  route: (a: XZ, b: XZ) => Way | undefined,
) {
  if (s.incident?.job === 1 && s.shortcut && !s.recovered) return 'roll';
  if (!s.powered) return 'relay';
  if (s.incident?.job === 3 && s.recovered && s.exit.phase === 'locked') {
    return closer(from, plan.release, plan.relay, route) ? 'release' : 'relay';
  }
  if (!s.recovered) return 'roll';
  const boarding = s.exit.phase === 'arriving' || s.exit.phase === 'closing';
  if (
    !s.shortcut &&
    (s.exit.phase === 'ready' || boarding) &&
    Math.hypot(from.x - s.exit.x, from.z - s.exit.z) > s.exit.radius
  ) {
    const toLatch = walkDistance(from, plan.release, route(from, plan.release), boarding);
    const freight = toLatch + Math.hypot(plan.release.x - plan.exit.x, plan.release.z - plan.exit.z);
    const normal = walkDistance(from, plan.exit, route(from, plan.exit), boarding);
    if (Number.isFinite(freight) && freight <= normal + (boarding ? -8 : 2)) return 'release';
  }
  return 'exit';
}

// The circuit box need not be in a dedicated room. The room returns the first
// service point it proved reachable on the sealed plan.
export function assignment(
  plan: ExpeditionPlan,
  s: Locks & Pick<ExpeditionState, 'exit'>,
  from: XZ,
  route: (a: XZ, b: XZ) => Way | undefined,
) {
  if (s.contract) {
    if (s.contract.action) return { goal: 'contract', at: s.contract.objective };
    // A transmat order names the destination. A runner on the inside may
    // still need the freight switch to get there before the ring closes.
    if (orderFor(plan, s, from, route) === 'release') return { goal: 'release', at: plan.release };
    return { goal: 'exit', at: s.contract.objective };
  }
  const c = s.incident;
  if (c?.panel && !c.isolated && (c.job === 1 || c.job === 2)) {
    // A split crew can work in parallel. The breaker stays first at the entry
    // but a soldier at the relay should never be sent back before starting it.
    if (c.job === 2 && !s.powered && !closer(from, c.panel, plan.relay, route))
      return { goal: 'relay', at: plan.relay };
    return { goal: 'panel', at: c.panel };
  }
  const key = orderFor(plan, s, from, route);
  const send = c?.job === 3 && s.recovered && s.exit.phase === 'locked';
  return { goal: send ? 'send' : key, at: plan[key] };
}

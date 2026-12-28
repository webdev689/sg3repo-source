// A paired stop bar is readable from either end of a sealed passage.
// Copying the roll turns on the return lights. Every player sees the same
// route from the same room, including after a shortcut or a late join.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G } from '../render/g.ts';
import type { ExpeditionPlan, Room, Side } from './expeditionPlan.ts';
import { directions, unsealed, assignment } from './expeditionPath.ts';
import { alarm, ice, mouth, pair } from './shiftKit.ts';
import { bulkhead } from './shiftHull.ts';
import { black, iron } from '../wreck/kit.ts';

import { discovered } from './shiftService.ts';

type Locks = Pick<ExpeditionState, 'powered' | 'recovered' | 'shortcut' | 'incident' | 'exit'>;
type Port = { side: Side; next: number; closed: boolean; home: boolean; hidden: boolean };
function wiring(plan: ExpeditionPlan) {
  const service = plan.halls.find((h) => h.service);
  const path = directions(plan);
  const links = plan.rooms.map((r) =>
    plan.halls
      .filter((h) => h.a === r.id || h.b === r.id)
      .map((h) => {
        const dest = plan.rooms[h.a === r.id ? h.b : h.a]!;
        const side: Side = h.alongX ? (h.x > r.x ? 'E' : 'W') : h.z > r.z ? 'S' : 'N';
        const door = plan.doors.find((d) => d.x === h.x && d.z === h.z);
        return { dest, side, door, h };
      }),
  );
  const cards = new Map<number, Port[]>();
  return (r: Room, state: Locks) => {
    const stage =
      state.exit.phase === 'locked' && state.recovered
        ? state.powered
          ? 4
          : 3
        : state.exit.phase === 'ready'
          ? 1
          : state.exit.phase === 'arriving' || state.exit.phase === 'closing'
            ? 2
            : 0;
    const key =
      (r.id * 5 + stage) * 16 +
      Number(!!service && discovered(service)) * 8 +
      Number(state.incident?.intake ?? state.powered) +
      2 * Number(state.recovered) +
      4 * Number(state.shortcut);
    const old = cards.get(key);
    if (old) return old;
    const exits = links[r.id]!;
    const goal = assignment(plan, state, r, (a, b) => path(a, b, state));
    const route = state.recovered ? path(r, goal.at, state) : [];
    // A crossing or an offset pickup can put a waypoint before the next room.
    // Only a connected room centre can nominate a door.
    const next = route.find(([x, z]) => exits.some(({ dest }) => dest.x === x && dest.z === z));
    const ports = exits.map(({ dest, side, door, h }) => {
      const closed = !!door && !unsealed(door, state);
      return {
        side,
        next: dest.id,
        closed,
        hidden: !discovered(h),
        home: !closed && !!next && dest.x === next[0] && dest.z === next[1],
      };
    });
    cards.set(key, ports);
    return ports;
  };
}
const circuits = new WeakMap<ExpeditionPlan, ReturnType<typeof wiring>>();
export function ports(plan: ExpeditionPlan, r: Room, state: Locks) {
  let read = circuits.get(plan);
  if (!read) {
    read = wiring(plan);
    circuits.set(plan, read);
  }
  return read(r, state);
}

export function signals(g: G, plan: ExpeditionPlan, r: Room, state: ExpeditionState, steady: boolean) {
  for (const { side, closed, home, hidden } of ports(plan, r, state)) {
    if (hidden) continue;
    const { block, bar, p } = bulkhead(g, r, side);
    for (const s of pair) {
      const u = (mouth + 0.36) * s;
      g.glow(...p((mouth + 0.12) * s, 3.39, 0.72), 2.21, closed ? alarm : ice, home ? 0.48 : 0.26);
      if (closed) {
        block(u, 3.62, 0.609, 0.615, 1.01, 0.105, black);
        for (const y of [3.45, 3.79]) block(u, y, 0.684, 0.48, 0.125, 0.06, alarm);
        g.glow(...p(u, 3.62, 0.74), 1.87, alarm, 0.41);
      } else if (home) {
        // Recessed arrows point into the aperture, above the separate floor chevrons.
        block(u, 3.64, 0.61, 0.615, 1.03, 0.1, black);
        for (const h of [3.43, 3.86])
          for (const b of pair) bar([u + s * 0.148, h + b * 0.161, 0.695], [u - s * 0.155, h, 0.695], 0.054, ice);
        for (let i = 0; i < 3; i++) {
          const v = 0.57 + i * 0.48;
          const phase = (state.t * 0.69 + i / 3) % 1;
          const strength = steady ? 0.38 : 0.16 + 0.45 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
          block(s * (mouth - 0.25), 0.027, v, 0.144, 0.013, 0.272, iron);
          block(s * (mouth - 0.25), 0.039, v, 0.116, 0.018, 0.214, ice);
          g.glow(...p(s * (mouth - 0.25), 0.086, v), 1.03, ice, strength);
        }
      }
    }
  }
}

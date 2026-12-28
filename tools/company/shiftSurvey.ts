// Run from the project root with node tools/company/shiftSurvey.ts [count] [first].
// Each survey uses both directions of the journey and the game's actual sightline culling.
// Occupied spawns, three-dimensional movement and the network are exercised in the room tests.
import { performance } from 'node:perf_hooks';
import { planExpedition, deck } from '../../client/src/mission/operations/expeditionPlan.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { directions } from '../../client/src/mission/operations/expeditionPath.ts';
import { shiftStores, cacheCover } from '../../client/src/mission/operations/shiftStorage.ts';
import { sightlines } from '../../client/src/mission/operations/shiftView.ts';
import { elevation, floors } from '../../client/src/mission/operations/shiftStrata.ts';
import type { ExpeditionState } from '../../client/src/rules/operation.ts';
import { auditArena } from './arenaSurvey.ts';

const count = Number(process.argv[2] ?? 10000);
const first = Number(process.argv[3] ?? 1);
if (
  !Number.isSafeInteger(count) ||
  !Number.isSafeInteger(first) ||
  count <= 0 ||
  first < 1 ||
  count + first > 2147483647
)
  throw new RangeError('Expected a positive survey range');
const start = performance.now(),
  samples: number[] = [];
const totals: Record<string, number> = {};
const errors: Record<string, number[]> = {};
const add = (key: string, n = 1) => {
  totals[key] = (totals[key] ?? 0) + n;
};
const maximum = (key: string, n: number) => {
  totals[key] = Math.max(totals[key] ?? 0, n);
};
const states = { intake: false, isolated: false, spent: true, job: 0 as const, age: 19 };
const open = { powered: true, recovered: true, shortcut: true };
const fresh = { powered: false, recovered: false, shortcut: false };
const outage = { ...open, incident: states };
for (let seed = first; seed < first + count; seed++) {
  const before = performance.now(),
    level = (seed - 1) % 5,
    world = provinces[(seed + level) % provinces.length]!;
  const plan = planExpedition(seed, level, world),
    route = directions(plan),
    fittings = shiftStores(plan);
  function requireCheck(condition: unknown, key: string) {
    if (condition) return;
    add('fail ' + key);
    const list = (errors[key] ??= []);
    if (list.length < 16) list.push(seed);
  }
  add(plan.site);
  add('level ' + level);
  add('floors ' + floors(plan));
  add('rooms', plan.rooms.length);
  if (plan.halls.some((h) => h.service)) add('service');
  if (plan.halls.some((h) => h.exterior)) add('exterior');
  if (cacheCover(plan) >= 0) add('secret');
  const panel = plan.rooms.find(
    (room) =>
      !['arrival', 'relay', 'roll', 'release', 'box'].includes(room.role) && route(plan.landing, room, fresh).length,
  );
  const job = Math.floor((seed - 1) / 9) % 4;
  requireCheck(panel, 'initial panel');
  requireCheck(route(plan.landing, plan.relay, fresh).length, 'first relay');
  requireCheck(!route(plan.landing, plan.roll, fresh).length, 'early register');
  requireCheck(!route(plan.landing, plan.box, fresh).length, 'early recorder');
  const ready = job === 1 ? { ...fresh, shortcut: true } : { ...fresh, powered: true };
  requireCheck(route(plan.landing, plan.roll, ready).length, 'register');
  requireCheck(!route(plan.landing, plan.box, ready).length, 'sealed case');
  requireCheck(route(plan.roll, plan.box, { ...ready, recovered: true }).length, 'recorder');
  requireCheck(route(plan.roll, plan.release, ready).length, 'freight');
  requireCheck(route(plan.roll, plan.relay, { ...ready, recovered: true }).length, 'power return');
  requireCheck(fittings.length === 6 + level, 'container count');
  requireCheck(fittings.filter((store) => store.find.cache === 'vault').length === 1, 'missing or duplicate vault');
  requireCheck(new Set(fittings.map((store) => store.find.container)).size === 6, 'container range');
  add('containers', fittings.length);
  const items = [...plan.finds, ...fittings.map((store) => store.find)];
  for (const [i, find] of items.entries()) {
    for (const locks of [open, outage]) {
      const there = route(plan.landing, find, locks).at(-1);
      const home = route(find, plan.exit, locks).at(-1);
      requireCheck(there?.[0] === find.x && there[1] === find.z, 'approach');
      requireCheck(home?.[0] === plan.exit.x && home[1] === plan.exit.z, 'return');
      add('loot routes', 2);
    }
    requireCheck(!items.some((other, j) => j < i && Math.hypot(find.x - other.x, find.z - other.z) < 4.39), 'overlap');
  }
  for (const room of plan.rooms) {
    requireCheck(route(room, plan.exit, outage).length, 'stranded');
  }
  const arena = auditArena(plan);
  add('spawn approaches', arena.approaches);
  add('rooms with no fixed spawn', arena.blocked);
  requireCheck(arena.blocked === 0, 'blocked spawn');
  add('guardian approaches', arena.guardian);
  requireCheck(arena.guardian > 0, 'no boss');
  requireCheck(arena.escorts > 0, 'no escorts');
  const sample: ExpeditionState = {
    ...outage,
    t: 200,
    finds: [],
    exit: { ...plan.exit, radius: 8, phase: 'ready', clock: 0, span: 0 },
    charge: null,
    opened: true,
    warning: null,
    use: null,
    outcome: null,
  };
  for (const location of [plan.exit, plan.box, plan.roll, plan.relay]) {
    const cam = {
      x: location.x,
      z: location.z,
      y: deck + 1.62 + elevation(plan, location.z),
      yaw: seed * 2.399,
      pitch: -0.07,
    };
    const visible = sightlines(cam, plan, sample, seed % 2 ? [852, 393] : [1920, 1080]);
    add('views');
    maximum('peak rooms', visible.rooms.size);
    maximum('peak halls', visible.halls.size);
    requireCheck(
      visible.rooms.size > 0 && visible.rooms.size <= plan.rooms.length && visible.halls.size <= plan.halls.length,
      'visibility',
    );
  }
  // Reconstruct the survey independently, as a rejoining seat would. A cache
  // populated by drawing the first view cannot influence the second ground.
  const replay = planExpedition(seed, level, world);
  requireCheck(
    JSON.stringify(plan) === JSON.stringify(replay) && JSON.stringify(fittings) === JSON.stringify(shiftStores(replay)),
    'replay',
  );
  samples.push(performance.now() - before);
  if (samples.length % 500 === 0)
    console.warn(samples.length, Math.round((performance.now() - start) / 1000), JSON.stringify(errors).slice(0, 240));
}
samples.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      first,
      count,
      totals,
      errors,
      ms: {
        total: performance.now() - start,
        median: samples[Math.floor(count / 2)],
        p95: samples[Math.floor(count * 0.95)],
      },
    },
    null,
    2,
  ),
);
if (Object.keys(errors).length) process.exitCode = 1;

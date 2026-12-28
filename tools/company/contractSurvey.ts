// Run with node tools/company/contractSurvey.ts [count] [first]. Structural survey.
// Every gate state and fixture is checked against the shipped planner. Actual
// soldier movement, fire and saves are separate room integration tests.
import { performance } from 'node:perf_hooks';
import { planExpedition } from '../../client/src/mission/operations/expeditionPlan.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { contractOf } from '../../client/src/mission/operations/shiftContract.ts';
import { directions } from '../../client/src/mission/operations/expeditionPath.ts';
import { shiftStores } from '../../client/src/mission/operations/shiftStorage.ts';
import { floors } from '../../client/src/mission/operations/shiftStrata.ts';

const count = Number(process.argv[2] ?? 100000),
  first = Number(process.argv[3] ?? 1);
if (
  !Number.isSafeInteger(count) ||
  !Number.isSafeInteger(first) ||
  count <= 0 ||
  first < 1 ||
  count + first > 2147483647
)
  throw new RangeError('Check survey range');
const totals: Record<string, number> = {},
  failures: Record<string, number[]> = {},
  start = performance.now();
function add(key: string, n = 1) {
  totals[key] = (totals[key] ?? 0) + n;
}
const open = { powered: true, shortcut: true, recovered: true };
const sealed = { powered: false, recovered: false, shortcut: false };
const intake = { ...sealed, powered: true };
const outage = { ...open, incident: { job: 0 as const, isolated: false, intake: false, spent: true } };
for (let seed = first; seed < first + count; seed++) {
  const level = (seed - 1) % 5;
  const plan = planExpedition(seed, level, provinces[(seed + Math.floor(seed / 18)) % provinces.length]);
  const route = directions(plan);
  const stores = shiftStores(plan);
  const kind = contractOf(seed);
  function check(ok: unknown, name: string) {
    if (ok) return;
    add('failed ' + name);
    const examples = (failures[name] ??= []);
    if (examples.length < 15) examples.push(seed);
  }
  add('job ' + kind);
  add('level ' + level);
  add(plan.site);
  add('floors ' + floors(plan));
  add('rooms', plan.rooms.length);
  add('containers', stores.length);
  add('landmarks', plan.rooms.filter((room) => room.landmark).length);
  check(plan.rooms.length >= 9 && plan.rooms.length <= 24 && plan.doors.length === 3, 'bounds');
  check(
    plan.rooms.every(
      (room) => Number.isFinite(room.x + room.z + room.h + room.w + room.d) && room.w > 0 && room.d > 0 && room.h > 0,
    ),
    'room',
  );
  check(stores.length === 6 + level && stores.filter((store) => store.find.cache === 'vault').length === 1, 'cargo');
  check(
    route(plan.landing, plan.relay, sealed).length &&
      !route(plan.landing, plan.roll, sealed).length &&
      !route(plan.landing, plan.box, sealed).length,
    'sealed',
  );
  check(
    route(plan.relay, plan.roll, intake).length &&
      route(plan.relay, plan.release, intake).length &&
      !route(plan.roll, plan.box, intake).length,
    'intake',
  );
  check(
    plan.rooms.some(
      (room) =>
        !['arrival', 'roll', 'box', 'relay', 'release'].includes(room.role) && route(plan.landing, room, sealed).length,
    ),
    'panel',
  );
  check(route(plan.roll, plan.box, open).length, 'case');
  for (const point of [plan.roll, plan.release, plan.relay, plan.box]) {
    const end = route(point, plan.exit, outage).at(-1);
    check(end?.[0] === plan.exit.x && end[1] === plan.exit.z, 'escape');
  }
  if ((seed - first) % 1000 === 999) console.error(seed, Math.round(performance.now() - start));
}
console.log(
  JSON.stringify({
    count,
    first,
    totals,
    failures,
    ms: performance.now() - start,
    peak: process.resourceUsage().maxRSS,
  }),
);
if (Object.keys(failures).length) process.exitCode = 1;

// The map of the ground a mission is flown on, as its planning shows it, and where on it a squad lands that asks for a
// point.
import { contractBrief } from './contractBrief.ts';
import { arrivals } from '../platform/difficulty.ts';
import { siteAt, type Planned } from '../../../shared/rooms/rally.ts';
import { groundChart, type GroundChart } from '../mission/operations/groundChart.ts';
import { stepOf } from '../platform/operationOrders.ts';
import { battleVariant } from '../platform/battle.ts';
import { landsBy } from '../mission/operations/conquestPlan.ts';
import { serviceChart } from '../mission/operations/shiftService.ts';
import { boundsOf, interior, shiftArrival } from '../mission/operations/expeditionGround.ts';
import { floors, locality, tier } from '../mission/operations/shiftStrata.ts';
import { siteNames, siteTypes, wall } from '../mission/operations/expeditionPlan.ts';
import { holdWithin } from '../mission/operations/holdGround.ts';
import type { XZ } from '../mission/operations/land.ts';
import type { Surveyed } from '../mission/operations/missionAt.ts';
import { campRadius, dropAt, edge, firstDrop } from '../mission/operations/sortiePlan.ts';
import type { BriefDrop, BriefMap, BriefJob } from '../platform/briefing.ts';
import { letters } from '../platform/postMark.ts';
import { missionNames } from '../platform/warWords.ts';

type Mapped = Omit<BriefMap, 'picture'>;

/** How far round a walled place its map shows, metres past the mission's edge. */
const rim = 14;

const heldName = ({ nests }: { nests: readonly XZ[] }) => (nests.length === 1 ? '1 nest' : nests.length + ' nests');

function openMap({ plan, level }: Extract<Surveyed, { kind: 'open' }>): [Mapped, GroundChart] {
  const { ground, parts, centre, camps, jobs, exit } = plan,
    chart = groundChart(ground, ground.within, parts),
    places = jobs.flatMap((job) => (job.task === 'nest' ? [] : job.task === 'carry' ? [job, job.to] : [job])),
    holds = ({ x, z }: XZ) => places.some((place) => place.x === x && place.z === z);
  return [
    {
      ...(plan.order && { operation: plan.order }),
      ...{ kind: 'open', level, field: plan.field, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: centre, reach: edge, gates: [], posts: [], exit, arrival: arrivals[level]! },
      camps: camps.map(({ x, z, size }) => ({ x, z, size: holds({ x, z }) ? 'job' : size, reach: campRadius[size] })),
      jobs: jobs.map((job, index): BriefJob => {
        const step = stepOf(plan.order, index);
        if (job.task === 'station' || (step && job.task !== 'carry')) {
          const below = job.task === 'nest' && job.camp === plan.bunker?.camp;
          const { x, z } = below ? plan.bunker!.entry : job;
          const name =
            job.task === 'nest'
              ? below
                ? 'Ramp entrance'
                : heldName(camps[job.camp]!)
              : index === 0 && (plan.order === 2 || plan.order === 6)
                ? 'Check the radio at landing'
                : job.name;
          return { task: 'contract', action: step?.[1] ?? 'Check the signal', name, x, z };
        }
        if (job.task !== 'nest') return job;
        const { nests, size } = camps[job.camp]!,
          { task, x, z } = job;
        return { task, x, z, nests: nests.length, size };
      }),
    },
    chart,
  ];
}

function conquestMap({ plan, level }: Extract<Surveyed, { kind: 'conquest' }>): [Mapped, GroundChart] {
  const { ground, parts, centre, posts, exit } = plan,
    chart = groundChart(ground, ground.within, parts);
  return [
    {
      ...{ kind: 'conquest', level, west: chart.west, north: chart.north, metres: chart.metres },
      variant: battleVariant(plan.seed, level, plan.sides.after),
      ...(level && plan.sides.after && { after: plan.sides.after }),
      ...(plan.sides.scars && { scars: plan.sides.scars }),
      sides: { ours: plan.sides.ours, theirs: plan.sides.theirs },
      ...(plan.sides.fleet && { fleet: plan.sides.fleet }),
      ...(plan.sides.blockade && { blockade: plan.sides.blockade }),
      ...{ middle: centre, reach: edge, gates: [], camps: [], jobs: [], exit, arrival: arrivals[level]! },
      ...(plan.sides.supply && { supply: siteAt(plan.sides.supply).site }),
      ...(plan.flank && { flank: plan.flank }),
      posts: posts.map(({ x, z, name, holder }, n) => ({ x, z, name, holder, letter: letters[n]! })),
    },
    chart,
  ];
}

function holdMap({ ground, level }: Extract<Surveyed, { kind: 'hold' }>): [Mapped, GroundChart] {
  const { samples, parts, hold, place } = ground,
    chart = groundChart(samples, holdWithin(hold), parts);
  return [
    {
      ...{ kind: 'hold', level, field: ground.field, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: { x: place.x, z: place.z }, camps: [], gates: hold.gates, posts: [], exit: hold.exit },
      reach: Math.max(...hold.gates.map(({ x, z }) => Math.hypot(x - place.x, z - place.z))) + rim,
      jobs: [{ task: 'hold', name: missionNames.hold, ...hold.core }],
      arrival: arrivals[level]!,
    },
    chart,
  ];
}

function shiftMap({ ground, level }: Extract<Surveyed, { kind: 'expedition' }>): [Mapped, GroundChart] {
  const { samples, parts, shift } = ground;
  // Briefing begins with the original survey. Do not stamp the service
  // trunk, or the two walls beside it, onto the fixed deployment image.
  const cut = shift.halls.find((h) => h.service);
  const survey = cut ? { ...shift, halls: shift.halls.filter((h) => h !== cut) } : shift;
  const chart = groundChart(samples, interior(survey), cut ? serviceChart(cut, parts, wall) : parts),
    { x, z, w, d } = boundsOf(shift);
  const label = ({ x, z }: XZ) => {
    const room = shift.rooms.find((room) => room.x === x && room.z === z)!;
    return `${room.name} · Floor\u00a0${tier(shift, z)}`;
  };
  // A forecast only. Once deployed every seat reads its orders from the room.
  const forecast = contractBrief(shift, label);
  const sequence = forecast ? 0 : Math.floor(Math.max(0, (shift.seed >>> 0) - 1) / 9) % 4;
  const relay: BriefJob = { ...shift.relay, task: 'relay', name: label(shift.relay) };
  const roll: BriefJob = { ...shift.roll, task: 'roll', name: label(shift.roll) };
  const { x: panelX, z: panelZ } = shift.rooms[1]!;
  const box: BriefJob = {
    x: panelX,
    z: panelZ,
    task: sequence === 1 ? 'feed' : 'circuit',
    name: label({ x: panelX, z: panelZ }),
  };
  const orders: BriefJob[] = sequence === 1 ? [box, roll, relay] : sequence === 2 ? [box, relay, roll] : [relay, roll];
  if (sequence === 3) orders.push({ ...shift.release, task: 'transmit', name: 'Freight or relay' });
  return [
    {
      kind: 'expedition',
      ...(ground.after && { after: ground.after }),
      level,
      west: chart.west,
      north: chart.north,
      metres: chart.metres,
      interior: {
        name: siteNames[shift.site],
        site: siteTypes[shift.site],
        rooms: shift.rooms.length,
        district: locality(shift),
        sequence,
        ...(forecast && { contract: forecast.contract }),
        floors: floors(shift),
      },
      middle: { x, z },
      reach: Math.max(w, d) / 2 + rim,
      exit: shift.exit,
      arrival: shiftArrival(level, ground.after),
      camps: [],
      posts: [],
      gates: [],
      jobs: forecast?.jobs ?? [...orders, { ...shift.box, task: 'recorder', name: label(shift.box) }],
    },
    chart,
  ];
}

/** The map of the ground `made`, and its picture. */
export const mapOf = (made: Surveyed) =>
  made.kind === 'expedition'
    ? shiftMap(made)
    : made.kind === 'open'
      ? openMap(made)
      : made.kind === 'hold'
        ? holdMap(made)
        : conquestMap(made);

/** Where a squad lands that asked for a point, or for none. A walled place has a landing of its own, by its machine,
 *  and in a fight for posts they land by one their side has. */
export function landsAt(made: Surveyed, asked: Planned['drop']): BriefDrop {
  if (made.kind === 'open') return asked ? dropAt(made.plan, asked) : firstDrop(made.plan);
  if ('ground' in made) {
    const { x, z } = made.kind === 'hold' ? made.ground.hold.landing : made.ground.shift.landing;
    return { x, z, asked: { x, z }, moved: 0, fixed: true };
  }
  const chosen = landsBy(made.plan, asked),
    { x, z, post } = chosen,
    moved = asked ? Math.hypot(asked.x - x, asked.z - z) : 0;
  if (chosen === made.plan.flank && asked)
    return { x, z, post, asked, moved, flank: true, why: 'The flank uses a surveyed landing' };
  return { x, z, post, asked: asked ?? { x, z }, moved, why: 'You land by a post your side holds' };
}
